/**
 * 信念层：只读公开信息，把「对手手里可能有张桃/闪/无懈」变成决策可直接读取的显式数值。
 *
 * 记忆层（ai-memory）给出的是「这名角色手里大概有什么」的分布（`guessHand`）；
 * 信念层在其上补齐规则层与特征层真正要用的三个口径，集中定义、只此一份：
 *
 * 1. `seatBelief`：单座位关键牌后验（明牌直接为 1）；
 * 2. `saveChance`：目标濒死时其阵营（含本人）能出【桃】救回的概率——按同一未知牌池的
 *    无放回联合估计（`groupAtLeastOne`），不是各自独立连乘（残局牌池收缩时连乘会低估）；
 * 3. `likelyPeachHolders`：按「手握桃的后验概率」给敌人排队，供拆/顺选目标与搜索先验使用；
 *    `enemyTeamPeachChance`：敌方阵营合起来至少一张桃的概率。
 *
 * 约定：所有函数只接收局面、观察者 playerId 与座位下标，绝不读取暗牌或牌堆顺序；
 * 传入 `guessByIndex`（出牌候选生成时已经算好的 `guessHand` 表）可以避免重复重建分布。
 */
import { type GameState } from 'sgsoffline-shared'
import { groupAtLeastOne, guessHand, teamResource, type HandGuess } from './ai-memory'
import { isPeachCard } from './card-utils'
import { experimentOn, noteExperiment } from './ai-variant'

/** 一名角色的关键牌后验（0..1，明牌确定值直接为 1） */
export interface SeatBelief {
    index: number
    handSize: number
    /** 未知（背面）手牌张数 */
    unknown: number
    /** 明牌占手牌比例：越高越确定 */
    knownRatio: number
    /** P(手里至少一张基本牌/类牌) */
    pSlash: number
    pDodge: number
    pPeach: number
    pNegate: number
    pWine: number
    /** 期望桃张数（明牌张数 + 未知部分） */
    expectedPeach: number
    /** 明牌里已看到【桃】 */
    knownPeach: boolean
}

/** 单座位的信念：直接读 `guessHand`，不重新推分布 */
export function seatBelief(
    state: GameState,
    playerId: string,
    index: number,
    guess?: HandGuess,
): SeatBelief {
    const g = guess ?? guessHand(state, playerId, index)
    const general = state.generals[index]
    const knownPeach = g.known.some(isPeachCard)
    const rawPPeach = g.atLeastOneKey('peach')
    const belief: SeatBelief = {
        index,
        handSize: general?.hand.length ?? g.size,
        unknown: g.unknown,
        knownRatio: g.knownRatio,
        pSlash: g.atLeastOne('slash'),
        pDodge: g.atLeastOne('dodge'),
        pPeach: rawPPeach,
        pNegate: g.atLeastOne('negate'),
        pWine: g.atLeastOneKey('wine'),
        expectedPeach: g.expected.peach,
        knownPeach,
    }
    // 实验 `belief_ml_calib`：离线 300 局快照拟合的小型逻辑回归，只校准「未知手牌里是否有桃」。
    // 基线 pPeach 在低概率段明显偏低（均值 0.118 的桶实际 0.288），这里用公开量
    // （pPeach、明牌桃、敌营桃概率、敌方手牌总数、行动者手牌/体力、目标体力、牌堆数）重标定。
    const faction = state.players[playerId]?.faction
    if (rawPPeach > 0 && rawPPeach < 1 && g.unknown > 0 && experimentOn(faction, 'belief_ml_calib')) {
        noteExperiment('belief_ml_calib')
        const activeGeneral = state.generals[state.activeGeneralIndex]
        const actor = activeGeneral && activeGeneral.faction === faction
            ? activeGeneral
            : state.generals.find((x) => x.playerId === playerId && x.alive) ?? state.generals.find((x) => x.playerId === playerId)
        let enemyHands = 0
        for (const other of state.generals) {
            if (other.alive && other.faction !== faction) enemyHands += other.hand.length
        }
        const teamPeach = teamResource(state, playerId, 'peach').atLeastOne
        const values = [
            rawPPeach,
            knownPeach ? 1 : 0,
            teamPeach,
            enemyHands,
            actor?.hand.length ?? 0,
            state.deck?.length ?? 0,
            general?.hp ?? 0,
            actor?.hp ?? 0,
        ]
        const mean = [0.223335, 0.003921, 0.482886, 7.249155, 4.209949, 89.949068, 3.214445, 2.968312]
        const std = [0.13266, 0.062492, 0.191861, 2.876977, 1.674157, 35.898189, 1.030041, 1.110846]
        const weights = [0.507674, 2.495512, 0.342383, -0.220316, -0.068538, -0.050845, 0.15668, -0.085065]
        let z = 0
        for (let i = 0; i < values.length; i++) {
            const normalized = Math.max(-4, Math.min(4, (values[i] - mean[i]) / std[i]))
            z += weights[i] * normalized
        }
        belief.pPeach = 1 / (1 + Math.exp(-z))
    }
    return belief
}

/**
 * 目标濒死时，其阵营（含目标本人）能打出【桃】救回的概率。
 *
 * 只看存活且手里有牌的同阵营角色：空手牌的人不可能有桃，不参与联合估计。
 * 明牌有桃时 `groupAtLeastOne` 直接返回 1；所有「已使用/已弃置的桃」由 `poolView` 扣减。
 */
export function saveChance(
    state: GameState,
    playerId: string,
    targetIndex: number,
    guessByIndex?: ReadonlyMap<number, HandGuess>,
): number {
    const target = state.generals[targetIndex]
    if (!target?.alive) return 0
    const members: number[] = []
    for (let index = 0; index < state.generals.length; index++) {
        const g = state.generals[index]
        if (!g?.alive || g.faction !== target.faction || g.hand.length === 0) continue
        members.push(index)
    }
    if (members.length === 0) return 0
    const raw = groupAtLeastOne(state, playerId, members, 'peach', guessByIndex)
    return calibrateTeamPeach(state, playerId, raw, members, guessByIndex)
}

/**
 * 实验 `belief_ml_calib` 的阵营级校准：离线 200 局快照拟合的逻辑回归。
 * 基线 teamResource / groupAtLeastOne 在中间概率段明显偏低（均值 0.500 的桶实际 0.796），
 * 这里只用公开量重标定。未知手牌为 0（全明牌）或已有明牌桃时保持确定值，不校准。
 */
function calibrateTeamPeach(
    state: GameState,
    playerId: string,
    raw: number,
    members: number[],
    guessByIndex?: ReadonlyMap<number, HandGuess>,
): number {
    const faction = state.players[playerId]?.faction
    if (!(raw > 0 && raw < 1) || !experimentOn(faction, 'belief_ml_calib')) return raw
    let hands = 0
    let unknownTotal = 0
    let knownPeach = false
    for (const index of members) {
        const g = state.generals[index]
        const guess = guessByIndex?.get(index) ?? guessHand(state, playerId, index)
        hands += g?.hand.length ?? guess.size
        unknownTotal += guess.unknown
        if (guess.known.some(isPeachCard)) knownPeach = true
    }
    if (unknownTotal <= 0 || knownPeach) return raw
    noteExperiment('belief_ml_calib')
    const activeGeneral = state.generals[state.activeGeneralIndex]
    const actor = activeGeneral && activeGeneral.faction === faction
        ? activeGeneral
        : state.generals.find((g) => g.playerId === playerId && g.alive) ?? state.generals.find((g) => g.playerId === playerId)
    const values = [
        raw,
        knownPeach ? 1 : 0,
        hands,
        unknownTotal,
        members.length,
        actor?.hand.length ?? 0,
        state.deck?.length ?? 0,
        actor?.hp ?? 0,
    ]
    const mean = [0.446896, 0.01372, 6.685884, 6.571372, 2.443404, 4.217546, 86.288391, 2.926385]
    const std = [0.203414, 0.116327, 2.978575, 2.993449, 0.700237, 1.650868, 36.172348, 1.09538]
    const weights = [1.052647, -0.644274, 0.174616, -0.565284, 0.365552, 0.037153, -0.106657, 0.018544]
    let z = 0
    for (let i = 0; i < values.length; i++) {
        const normalized = Math.max(-4, Math.min(4, (values[i] - mean[i]) / std[i]))
        z += weights[i] * normalized
    }
    return 1 / (1 + Math.exp(-z))
}

/** 敌方阵营（相对 playerId）手里至少一张【桃】的概率：桃是全队共享资源 */
export function enemyTeamPeachChance(state: GameState, playerId: string): number {
    const resource = teamResource(state, playerId, 'peach')
    const faction = state.players[playerId]?.faction
    const members: number[] = []
    for (let index = 0; index < state.generals.length; index++) {
        const g = state.generals[index]
        if (!g?.alive || g.faction === faction || g.hand.length === 0) continue
        members.push(index)
    }
    return calibrateTeamPeach(state, playerId, resource.atLeastOne, members)
}

export interface PeachHolder {
    index: number
    /** P(该座位手里至少一张【桃】)；明牌桃 = 1 */
    pPeach: number
    handSize: number
    knownPeach: boolean
}

/**
 * 敌人按「手握桃的后验概率」降序排队（同分按座位号，保证确定性）。
 * 没有手牌的人不进榜——除非他明牌区里有桃（不可能，桃在手牌区），空手直接跳过。
 */
export function likelyPeachHolders(
    state: GameState,
    playerId: string,
    guessByIndex?: ReadonlyMap<number, HandGuess>,
): PeachHolder[] {
    const faction = state.players[playerId]?.faction
    const out: PeachHolder[] = []
    for (let index = 0; index < state.generals.length; index++) {
        const g = state.generals[index]
        if (!g?.alive || g.faction === faction || g.hand.length === 0) continue
        const belief = seatBelief(state, playerId, index, guessByIndex?.get(index))
        out.push({ index, pPeach: belief.pPeach, handSize: belief.handSize, knownPeach: belief.knownPeach })
    }
    return out.sort((a, b) => b.pPeach - a.pPeach || a.index - b.index)
}

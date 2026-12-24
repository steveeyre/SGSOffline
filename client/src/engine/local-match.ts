import {
    Faction,
    GameMode,
    GamePhase,
    GameState,
    GeneralDefinition,
    PICK_SEQUENCE,
    Player,
    SeatRole,
    SkillLimitRule,
    TurnPhase,
} from 'sgsoffline-shared'
import { createDeck, shuffleDeck } from './cards'
import { deckMetaFromDeck } from './deck-meta'
import { addLog, createGeneralInstance } from './game-state'
import { applyLordSkillModeRule } from './lord-skill-rules'
import { initGameActions } from './game-actions/lifecycle'
import { triggerDingfurenFudaoStart } from './game-actions/brawl-state-skills'
import { triggerLuxunMouJunmouChoose } from './game-actions/luxun-mou-skills'
import { triggerKingdomChoose, triggerQiaojiChoose, triggerShuzhiChoose, triggerXianfuChooseAll, refillYingmenVisitors, triggerZhugeliangSpGameStart, triggerHongyanChoose } from './game-actions/setup'
import { initDongzhaoMiaolueState } from './game-actions/dongzhao-skills'
import { initCangzhuoRecordsState } from './game-actions/wangyun-zu-skills'
import { initXujingShangyuState } from './game-actions/xujing-sp-skills'
import { initChengfanMarksState } from './game-actions/sunquan-zhi-skills'
import { initQianlongState } from './game-actions/caomao-sp-skills'
import { getGeneralById, getGeneralPool, getPoolPreference, type GeneralPoolVersion } from './generals'
import { drawCards } from './deck'
import { newRandomSeed, randomInt, setRandomSeed, shuffleInPlace } from './rng'
import { hasDefinedSkill } from './skill-state'

export const HUMAN_PLAYER_ID = 'human'
export const AI_PLAYER_ID = 'ai'
/** 左右手对弈时冷方（第二个本地玩家）的 id */
export const HUMAN2_PLAYER_ID = 'human2'

/**
 * 创建单机对局：同一种子可完整复现本局。
 * hotseat = true 时两边都是本地玩家（暖方 HUMAN_PLAYER_ID、冷方 HUMAN2_PLAYER_ID），不跑 AI。
 */
export function createLocalMatch(
    humanFaction: Faction,
    seed: number = newRandomSeed(),
    hotseat = false,
    poolVersion?: GeneralPoolVersion,
    skillLimitRule?: SkillLimitRule,
    weaponEnhance?: boolean,
): GameState {
    // 两段式装配：所有表 / 包模块求值完之后再登记一次（见 docs/log/2026-12-09-index-wiring.md §12）
    initGameActions()
    setRandomSeed(seed)
    const humanSide = hotseat ? Faction.WARM : humanFaction
    const aiFaction = humanSide === Faction.WARM ? Faction.COOL : Faction.WARM
    const human: Player = { id: HUMAN_PLAYER_ID, nickname: hotseat ? '暖方' : '我', faction: humanSide }
    const ai: Player = hotseat
        ? { id: HUMAN2_PLAYER_ID, nickname: '冷方', faction: Faction.COOL }
        : { id: AI_PLAYER_ID, nickname: 'AI', faction: aiFaction }
    const state: GameState = {
        variant: 'standard',
        phase: GamePhase.GENERAL_PICK,
        mode: GameMode.CLASSIC,
        poolVersion: poolVersion ?? getPoolPreference(),
        skillLimitRule,
        weaponEnhance,
        players: { [HUMAN_PLAYER_ID]: human, [ai.id]: ai },
        factionPlayerIds: {
            [Faction.WARM]: humanSide === Faction.WARM ? HUMAN_PLAYER_ID : AI_PLAYER_ID,
            [Faction.COOL]: humanSide === Faction.COOL ? HUMAN_PLAYER_ID : (hotseat ? HUMAN2_PLAYER_ID : AI_PLAYER_ID),
        },
        pickState: {
            pool: shuffleInPlace([...getGeneralPool(poolVersion)]).slice(0, 16),
            pickStep: 0,
            warmPicked: [],
            coolPicked: [],
            // 暖色方先决定先选/让先（让先→冷色方先选将）
            waitingForPickYield: true,
        },
        generals: [],
        deck: [],
        discard: [],
        turnPhase: TurnPhase.TURN_START,
        activePlayerFaction: Faction.COOL,
        activeGeneralIndex: -1,
        attackUsedThisTurn: 0,
        pendingResponseQueue: [],
        roundState: { roundNumber: 0, firstMover: Faction.COOL, currentActionStep: 0 },
        log: [],
    }
    addLog(state, `随机种子 ${seed}（出现异常时可用此种子复现本局）`)
    return state
}

/** 选将顺序（暖色方让先时冷暖对调） */
export function pickSequenceFor(state: { pickState?: { yieldedPick?: boolean } }): Faction[] {
    if (!state.pickState?.yieldedPick) return PICK_SEQUENCE
    return PICK_SEQUENCE.map((f) => (f === Faction.WARM ? Faction.COOL : Faction.WARM))
}

/**
 * 点将（自对弈 / 复现用）：跳过选将阶段，把指定武将直接塞进某一方的已选武将。
 * 被点满三个的一方直接沿用点将结果，没点满的席位与另一方仍按种子随机，
 * 这样即使只想测一名武将，也能保证它一定出现在阵容里。
 *
 * @param generals 要点名的武将 id（重复自动去重，单方超过 3 个按前 3 个算）
 * @param side 只点名某一方（warm / cool），both 时先塞暖色再塞冷色
 */
export function applyPointGenerals(
    state: GameState,
    generals: string[],
    side: 'warm' | 'cool' | 'both' = 'both',
): { error: string } | void {
    const pick = state.pickState
    if (!pick || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在选将阶段' }
    const pool = getGeneralPool(state.poolVersion)
    const wanted: GeneralDefinition[] = []
    for (const id of [...new Set(generals)]) {
        if (!id) continue
        const def = pool.find((g) => g.id === id)
        if (!def) return { error: `点将失败：武将 ${id} 不在当前武将池` }
        wanted.push(def)
    }

    const taken = new Set<string>()
    const fill = (count: number, seedPool: GeneralDefinition[]): GeneralDefinition[] => {
        const rest = seedPool.filter((g) => !taken.has(g.id))
        const picked: GeneralDefinition[] = []
        while (picked.length < count && rest.length > 0) {
            const def = rest.splice(randomInt(rest.length), 1)[0]
            picked.push(def)
            taken.add(def.id)
        }
        return picked
    }

    const sides: Array<{ faction: Faction; bucket: GeneralDefinition[] }> = []
    if (side === 'warm' || side === 'both') sides.push({ faction: Faction.WARM, bucket: pick.warmPicked })
    if (side === 'cool' || side === 'both') sides.push({ faction: Faction.COOL, bucket: pick.coolPicked })
    if (sides.length === 0) return { error: `点将失败：--generals-side 只能是 warm / cool / both` }

    let cursor = 0
    for (const entry of sides) {
        const designated = wanted.slice(cursor, cursor + 3)
        cursor += designated.length
        for (const def of designated) taken.add(def.id)
        entry.bucket.length = 0
        entry.bucket.push(...designated)
        entry.bucket.push(...fill(3 - designated.length, pool))
    }
    // 另一方的已选武将也要避开被点走的武将（双方不能重复）
    for (const bucket of [pick.warmPicked, pick.coolPicked]) {
        if (sides.some((entry) => entry.bucket === bucket)) continue
        bucket.length = 0
        bucket.push(...fill(3, pool))
    }

    pick.waitingForPickYield = false
    pick.yieldedPick = false
    pick.pickStep = PICK_SEQUENCE.length
    state.phase = GamePhase.DEPLOY
    state.deployState = { warmDeployed: false, coolDeployed: false }
}

/** 本地对战：冷方也是本地玩家（冷方 id 为 HUMAN2_PLAYER_ID） */
export function isHotseatState(state: GameState): boolean {
    return !!state.players[HUMAN2_PLAYER_ID]
}

/** 暖色方选择先选/让先（选将开始前） */
export function handlePickYield(
    state: GameState,
    faction: Faction,
    yieldPick: boolean,
): { error: string } | void {
    const pick = state.pickState
    if (!pick || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在选将阶段' }
    if (!pick.waitingForPickYield) return { error: '当前不是选择先选/让先的时机' }
    if (faction !== Faction.WARM) return { error: '只有暖色方可以选择先选/让先' }
    pick.waitingForPickYield = false
    pick.yieldedPick = yieldPick
    addLog(state, yieldPick
        ? '暖色方选择【让先】，冷色方先选将'
        : '暖色方选择【先选】，暖色方先选将')
}

/** 按选将顺序轮到谁选将 */
export function currentPickFaction(state: GameState): Faction | undefined {
    const pick = state.pickState
    if (!pick || state.phase !== GamePhase.GENERAL_PICK) return undefined
    if (pick.waitingForPickYield) return undefined
    return pickSequenceFor(state)[pick.pickStep]
}

/** 单机选将（只校验阵营轮次） */
export function localPickGeneral(state: GameState, faction: Faction, generalId: string): { error: string } | { done: boolean } {
    const pick = state.pickState
    if (!pick || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在选将阶段' }
    if (pick.waitingForPickYield) return { error: '等待暖色方选择先选/让先' }
    if (pickSequenceFor(state)[pick.pickStep] !== faction) return { error: '还没到该阵营选将' }
    const general = pick.pool.find((g) => g.id === generalId)
    if (!general) return { error: '武将不在可选池中' }
    const taken = [...pick.warmPicked, ...pick.coolPicked].some((g) => g.id === generalId)
    if (taken) return { error: '武将已被选走' }
    if (faction === Faction.WARM) pick.warmPicked.push(general)
    else pick.coolPicked.push(general)
    pick.pickStep++
    if (pick.pickStep >= PICK_SEQUENCE.length) {
        state.phase = GamePhase.DEPLOY
        state.deployState = { warmDeployed: false, coolDeployed: false }
        return { done: true }
    }
    return { done: false }
}

/** 单机部署：双方齐后同时亮出，随后由冷色方选择先手/让先 */
export function localDeployGenerals(
    state: GameState,
    faction: Faction,
    commanderId: string,
    flankAId: string,
    flankBId: string,
): { error: string } | { allDeployed: boolean } {
    const deployState = state.deployState
    const pick = state.pickState
    if (!deployState || !pick || state.phase !== GamePhase.DEPLOY) return { error: '不在部署阶段' }
    const playerId = state.factionPlayerIds[faction]
    const picked = faction === Faction.WARM ? pick.warmPicked : pick.coolPicked
    const ids = [commanderId, flankAId, flankBId]
    for (const id of ids) {
        if (!picked.find((g) => g.id === id)) return { error: `武将 ${id} 不在己方已选武将中` }
    }
    if (new Set(ids).size !== 3) return { error: '不能重复部署同一武将' }
    if (state.generals.some((g) => g.faction === faction)) return { error: '已经部署过了' }

    const roles: Array<{ id: string; role: SeatRole }> = [
        { id: commanderId, role: SeatRole.COMMANDER },
        { id: flankAId, role: SeatRole.FLANK_A },
        { id: flankBId, role: SeatRole.FLANK_B },
    ]
    for (const { id, role } of roles) {
        const def = picked.find((g) => g.id === id) as GeneralDefinition
        const g = createGeneralInstance(def, playerId, faction, role)
        applyLordSkillModeRule(g, GameMode.CLASSIC)
        state.generals.push(g)
    }
    if (faction === Faction.WARM) deployState.warmDeployed = true
    else deployState.coolDeployed = true

    const allDeployed = deployState.warmDeployed && deployState.coolDeployed
    if (allDeployed) {
        state.generals = sortGeneralsBySeat(state.generals)
        for (const g of state.generals) {
            if (g.seatRole === SeatRole.COMMANDER) {
                g.maxHp += 1
                g.hp += 1
            }
        }
        const deck = createDeck('tongshuai161', state.weaponEnhance === true)
        state.deckMeta = { size: deck.length, counts: { ...deckMetaFromDeck(deck).counts } }
        state.deck = shuffleDeck(deck)
        // 怀橘（陆绩）：游戏开始时获得3个“橘”
        for (const general of state.generals) {
            const def = getGeneralById(general.generalId)
            if (!def) continue
            if (hasDefinedSkill(def, 'luji_huaiyu')) {
                general.orangeMarks = 3
                addLog(state, `【${def.name}】发动【怀橘】，获得3个“橘”`)
            }
            // 袭爵（张虎乐綝）：游戏开始时获得4个“爵”
            if (hasDefinedSkill(def, 'zhanghuyuechen_xijue')) {
                general.jueMarks = 4
                addLog(state, `【${def.name}】发动【袭爵】，获得4个“爵”`)
            }
            // 结营（神刘备）：游戏开始时横置自己（手牌上限+2 的标记一并打上）
            if (hasDefinedSkill(def, 'liubei_shen_jieying')) {
                general.chained = true
                general.jieyingBonus = true
                addLog(state, `【${def.name}】发动【结营】，游戏开始时横置自己`)
            }
        }
        for (const general of state.generals) {
            const isWarmCommander = general.faction === Faction.WARM && general.seatRole === SeatRole.COMMANDER
            general.hand = drawCards(state, isWarmCommander ? 5 : 4)
        }
        // 怀远（羊祜）：“绥”为你的初始手牌
        for (const general of state.generals) {
            const def = getGeneralById(general.generalId)
            if (!def || !hasDefinedSkill(def, 'yanghu_huaiyuan')) continue
            general.huaiyuanSui = general.hand.map((c) => c.id)
            addLog(state, `【${def.name}】的初始手牌成为“绥”（${general.huaiyuanSui.length}张）`)
        }
        // 巨贾（糜竺）：游戏开始时多摸 X 张牌（X 为体力上限）
        for (const general of state.generals) {
            const def = getGeneralById(general.generalId)
            if (!def || !hasDefinedSkill(def, 'mizhu_jujia')) continue
            if (general.jujiaDrawn) continue
            const jujiaCards = drawCards(state, general.maxHp)
            general.hand.push(...jujiaCards)
            general.jujiaDrawn = true
            addLog(state, `【${def.name}】发动【巨贾】，游戏开始时多摸${jujiaCards.length}张牌`)
        }
        // 巧变（张郃-竞）：游戏开始时额外摸两张牌
        for (const general of state.generals) {
            const def = getGeneralById(general.generalId)
            if (!def || !hasDefinedSkill(def, 'zhanghe_jing_qiaobian')) continue
            const qiaobianCards = drawCards(state, 2)
            general.hand.push(...qiaobianCards)
            addLog(state, `【${def.name}】发动【巧变】，游戏开始时额外摸${qiaobianCards.length}张牌`)
        }
        // 抚悼（丁夫人）：游戏开始时选择同伴
        triggerDingfurenFudaoStart(state)
        state.phase = GamePhase.PLAYING
        state.turnPhase = TurnPhase.TURN_START
        state.activePlayerFaction = Faction.COOL
        state.activeGeneralIndex = -1
        // 等待冷色方选择先手/让先，之后再开第 1 大回合
        state.roundState = {
            roundNumber: 0,
            firstMover: Faction.COOL,
            waitingForYield: true,
            currentActionStep: 0,
        }
        triggerShuzhiChoose(state)
        // 巧计（界貂蝉）：游戏开始时从【离间】【离魂】中选择一个获得
        triggerQiaojiChoose(state)
        // 隽谋（谋陆逊）：游戏开始时选择阴阳状态
        triggerLuxunMouJunmouChoose(state)
        // 先辅（戏志才）：游戏开始时选择一名其他角色
        triggerXianfuChooseAll(state)
        // 技能实现：燔心（SP诸葛亮）指定对象、役魂（界左慈）选择花色
        triggerZhugeliangSpGameStart(state)
        // 势力技武将（闪张辽 / 闪张郃 / SP许攸）：开局选定势力
        triggerKingdomChoose(state)
        // 藏拙（界卧龙诸葛）：游戏开始时记录牌名
        initCangzhuoRecordsState(state)
        // 盈门（界许劭）：游戏开始时将四张武将牌置于武将牌上，称为“访客”
        for (const general of state.generals) refillYingmenVisitors(state, general)
        // 赏誉（SP许靖）：游戏开始时获得并标记一张【杀】，然后交给一名角色
        initXujingShangyuState(state)
        // 承帆（志孙权）：游戏开始时获得2个“志”
        initChengfanMarksState(state)
        // 潜龙（SP曹髦）：游戏开始时获得2个“决”
        initQianlongState(state)
        // 红颜（界小乔）：游戏开始时选择获得其他男性角色的一个含颜色或花色的技能
        triggerHongyanChoose(state)
        // 妙略①（董昭）：游戏开始时获得两张【瞒天过海】
        initDongzhaoMiaolueState(state)
    }
    return { allDeployed }
}

function sortGeneralsBySeat(generals: GameState['generals']) {
    const seatOrder: Array<{ faction: Faction; role: SeatRole }> = [
        { faction: Faction.COOL, role: SeatRole.FLANK_A },
        { faction: Faction.COOL, role: SeatRole.COMMANDER },
        { faction: Faction.COOL, role: SeatRole.FLANK_B },
        { faction: Faction.WARM, role: SeatRole.FLANK_B },
        { faction: Faction.WARM, role: SeatRole.COMMANDER },
        { faction: Faction.WARM, role: SeatRole.FLANK_A },
    ]
    return seatOrder
        .map(({ faction, role }) => generals.find((g) => g.faction === faction && g.seatRole === role))
        .filter((g): g is NonNullable<typeof g> => g !== undefined)
}


/**
 * 斩杀线：本回合从手牌出发，对一个目标能兑现多少伤害、有没有直接打死的路径。
 *
 * 旧口径（local-ai 里的 damagePotential）只看「手里的杀 + 酒」，于是决斗、南蛮/万箭、
 * 火攻造成的致死一律不算数：AI 会把「已经能打死却去打别人」当成正常选择，
 * missed-kill 失误统计也跟着失真。所有伤害源汇总到这里，以后改口径只改这一处。
 */
import {
    BasicCardName, Card, EquipmentCardName, Faction, GameMode, GameState, SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { getActiveGeneral, getAttackRange } from './game-state'
import { groupAtLeastOne, guessHand, knownSuits } from './ai-memory'
import { predictDuel, evaluateAoe, aoeImmune } from './ai-forecast'
import { isBlackCard, isSlashCard } from './card-utils'
import { canCardTarget } from './legal-actions'
import { armorIgnoredAgainst } from './ai-respond-helpers'

export interface LethalLine {
    /** 本回合手牌能兑现的最大单点伤害（含【酒】加成） */
    maxDamage: number
    /** 已存在一条能直接打死的路径 */
    lethal: boolean
    /** 走通的具体路径，写进决策说明便于复核 */
    sources: string[]
}

export interface LethalOptions {
    /** 手里还有【酒】可用，一张【杀】按 2 点算 */
    wineReady?: boolean
    /** 本回合还能不能使用【杀】（配额、天义落败等） */
    canSlash?: boolean
    /** 一张【杀】的实际伤害，技能加成由调用方给出 */
    slashDamage?: number
}

/** 本回合对该目标的致死路径；非自己回合或目标已阵亡时返回空 */
export function lethalLine(
    state: GameState,
    playerId: string,
    targetIndex: number,
    opts: LethalOptions = {},
): LethalLine {
    const target = state.generals[targetIndex]
    const active = getActiveGeneral(state)
    if (!target?.alive || !active || active.playerId !== playerId) {
        return { maxDamage: 0, lethal: false, sources: [] }
    }
    const hand = active.hand ?? []
    const slashes = hand.filter(isSlashCard)
    const sources: string[] = []
    // 目标限制统一走引擎的 canCardTarget（帷幕/空城/謇谔/问计隐身/调虎离山/智迟/自限目标…），
    // 与候选生成、结算层同一份口径；不再在这里另写第二套。
    const canTarget = (card: Card): boolean => canCardTarget(state, active, card, targetIndex)
    let maxDamage = 0
    const lethalIf = (label: string, damage: number): void => {
        maxDamage = Math.max(maxDamage, damage)
        if (target.hp <= damage) sources.push(label)
    }

    // 防具能让整张【杀】打不出去：仁王盾挡黑杀、藤甲挡普通杀。口径必须与候选生成侧的
    // slashCandidates / slashTargetValue 完全一致，否则斩杀线会宣称一条根本报不出来的路径，
    // AI 在「已进入斩杀线」下却只剩摸牌可选（自对弈 seed 0 step 241、seed 5 step 195）。
    const armorIgnored = armorIgnoredAgainst(state, active, target)
    const slashLands = (card: Card): boolean => {
        const armor = target.equip.armor?.name
        const weapon = active.equip.weapon?.name
        if (armor === EquipmentCardName.VINE && !armorIgnored) {
            const matches = card.name === BasicCardName.FIRE_SLASH
                || card.name === BasicCardName.THUNDER_SLASH
                || weapon === EquipmentCardName.ZHUQUE_FAN
            if (!matches) return false
        }
        // 无视防具（青釭剑/陷阵/无前钩子）时，黑【杀】仍可命中仁王盾目标
        if (armor === EquipmentCardName.NIOH_SHIELD && isBlackCard(card) && !armorIgnored) return false
        return true
    }
    const slashCard = slashes.find(slashLands)
    if ((opts.canSlash ?? true) && slashCard && canTarget(slashCard)
        && getAttackRange(active, target, state.generals).inRange) {
        let slashDamage = (opts.slashDamage ?? 1) + (opts.wineReady ? 1 : 0)
        // 白银狮子把大于 1 点的伤害压到 1；青釭剑无视防具时不压
        if (target.equip.armor?.name === EquipmentCardName.SILVER_LION && slashDamage > 1
            && !armorIgnored) slashDamage = 1
        // 藤甲被火【杀】命中时火焰伤害 +1；无视防具时不加
        if (target.equip.armor?.name === EquipmentCardName.VINE
            && slashCard.name === BasicCardName.FIRE_SLASH
            && !armorIgnored) slashDamage += 1
        lethalIf('杀', slashDamage)
    }
    // 决斗比的是双方手里的杀：赢面够大才算一条能兑现的路径
    const duel = hand.find((c) => c.name === TrickCardName.DUEL && canTarget(c))
    if (duel && predictDuel(state, playerId, slashes.length, target).winChance >= 0.6) {
        lethalIf('决斗', 1)
    }
    // 藤甲免疫南蛮/万箭的普通伤害；火攻是火焰伤害，穿藤甲反而更痛，单独判断
    if (target.equip.armor?.name !== EquipmentCardName.VINE) {
        const aoe: Array<[string, string, 'slash' | 'dodge']> = [
            [TrickCardName.BARBARIANS, '南蛮入侵', 'slash'],
            [TrickCardName.ARROWS, '万箭齐发', 'dodge'],
        ]
        for (const [name, label, answer] of aoe) {
            const aoeKind = answer === 'slash' ? 'barbarians' : 'arrows'
            // 与 evaluateAoe/aoeImmune 同口径：藤甲、祝融巨象、黑色 AOE 遇帷幕、智迟免疫等；
            // 同名多副本时逐张挑合法的那张，不能让第一张黑牌遮蔽红牌
            const card = hand.find((c) => c.name === name && !aoeImmune(state, target, aoeKind, c))
            if (!card) continue
            if (1 - guessHand(state, playerId, targetIndex).atLeastOne(answer) < 0.5) continue
            // 群体牌会连自己人一起打：己方主帅也接不住时，这一发先把自家主帅送掉，
            // 主帅阵亡直接判负，不是能走的斩杀路径。接不接得住交给 evaluateAoe 判
            // （含卫境/龙胆/武圣/帷幕/八卦/藤甲），自己数手牌会把带转化技能的队友误判成接不住
            // （自对弈 seed 59 step 129：吕布的南蛮打得到庞德，但自家 1 血刘备同样接不住）。
            if (evaluateAoe(state, playerId, aoeKind, card).ownCommanderLethal >= 0.5) continue
            lethalIf(label, 1)
        }
    }
    // 火攻要目标有手牌可展示，代价是随后弃一张同花色牌。命中率与手牌数门槛必须与候选侧
    // 的火攻分支一致（手牌 ≥3 且命中 ≥0.5），否则斩杀线会算出一条报不出来的路径
    // （自对弈 seed 14 step 485：姜维只剩 2 张手牌，火攻整条不报价）。
    const fireAttack = hand.find((c) => c.name === TrickCardName.FIRE_ATTACK && canTarget(c))
    if (fireAttack && target.hand.length > 0 && hand.length >= 3) {
        const mySuits = new Set(hand.filter((c) => c.id !== fireAttack.id).map((c) => c.suit))
        const suitCover = mySuits.size / 4
        const guess = guessHand(state, playerId, targetIndex)
        const guaranteed = [...knownSuits(state, targetIndex)].some((suit) => mySuits.has(suit))
        const chance = guaranteed ? 1 : guess.unknown === 0 ? 0 : 1 - Math.pow(1 - suitCover, guess.unknown)
        if (chance >= 0.5) lethalIf('火攻', target.equip.armor?.name === EquipmentCardName.VINE ? 2 : 1)
    }
    return { maxDamage, lethal: sources.length > 0, sources }
}

/**
 * 打死这名角色是否直接结束对局。
 *
 * 汇总层原来只算「这一击打出多少伤害」，于是能把敌方主帅打死的【万箭齐发】会
 * 因为「己方也要掉血、净收益不为正」被当成亏牌丢掉 —— 而三 3v3 是主帅阵亡即结束，
 * 这一发是赢下整局的一击，不是一次普通伤害。判定口径与 game-state 的 checkGameOver 一致。
 */
export function killEndsGame(state: GameState, targetIndex: number, killerFaction?: Faction): boolean {
    const target = state.generals[targetIndex]
    if (!target?.alive) return false
    // 血战到底：累计第 6 次阵亡才结束对局，单个角色阵亡不决定胜负
    if (state.mode === GameMode.BLOODY_BATTLE) {
        const deaths = state.bloodyBattle?.deaths?.[target.faction] ?? 0
        return deaths + 1 >= 6
    }
    // 4v4：主公阵亡且己方无存活【造王】继位者才结束；造王指定的敌方忠臣被该方击杀也直接获胜
    if (state.mode === GameMode.FOUR_VS_FOUR) {
        const hasLivingSuccessor = state.generals.some((g) =>
            g.alive && g !== target && g.faction === target.faction
            && !!target.faction && g.zaowangSuccessorFaction === target.faction)
        if (target.seatRole === SeatRole.FOUR_LORD && !hasLivingSuccessor) return true
        return !!target.zaowangRewardFaction && !!killerFaction
            && String(target.zaowangRewardFaction) === String(killerFaction)
    }
    // 欢乐成双：某方全员阵亡才结束，单个角色阵亡不决定胜负
    if (state.mode === GameMode.HUANLE_SHUANG) {
        return state.generals.every((g) => g.faction !== target.faction || g === target || !g.alive)
    }
    if (state.mode === GameMode.DOUDIZHU) {
        // 地主（暖色）阵亡即农民胜；农民要全部阵亡才算地主胜
        if (target.faction === Faction.WARM) return true
        return state.generals.every((g) => g.faction !== Faction.COOL || g === target || !g.alive)
    }
    return target.seatRole === SeatRole.COMMANDER
}

export interface ResponseOdds {
    /** 闪 / 防具挡下 */
    block: number
    /** 打死后被桃救回（含自救与队友） */
    rescue: number
    /** 锦囊伤害被无懈 */
    negate: number
    /** 三层响应都没发生：这一击真的兑现 */
    land: number
}

/**
 * 三类响应按独立近似连乘：任一环节挡下，这一击就不兑现。
 * 斩杀窗口用它把「能杀」折成「真能杀掉」，而不是把一次命中当成一次击杀。
 */
export function landChance(block: number, rescue: number, negate: number): number {
    const miss = (p: number): number => (Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0)
    const land = (1 - miss(block)) * (1 - miss(rescue)) * (1 - miss(negate))
    return Math.round(land * 10000) / 10000
}

/**
 * 打死之后的桃救援概率：同阵营任一存活者手里有桃就算救回。
 *
 * 这群人的手牌是从同一个未知牌池里一次性抽出来的，不是各自独立抽样，
 * 所以按「共 N 张牌里至少一张桃」做无放回联合估计（`groupAtLeastOne`），
 * 而不是把各人的概率连乘——连乘在牌池收缩的残局会明显低估。
 */
export function rescueChance(state: GameState, playerId: string, targetIndex: number): number {
    const target = state.generals[targetIndex]
    if (!target?.alive) return 0
    const members: number[] = []
    for (let index = 0; index < state.generals.length; index++) {
        const g = state.generals[index]
        if (!g?.alive || g.faction !== target.faction || g.hand.length === 0) continue
        members.push(index)
    }
    if (members.length === 0) return 0
    return Math.round(groupAtLeastOne(state, playerId, members, 'peach') * 10000) / 10000
}

/**
 * 敌方阵营还能拿出无懈的概率：任何一名存活敌人挡住，锦囊伤害就落空。
 * 与救援同理，按整个敌方阵营的总手牌数做一次无放回估计。
 */
export function enemyNegateChance(state: GameState, playerId: string): number {
    const myFaction = state.players[playerId]?.faction
    const members: number[] = []
    for (let index = 0; index < state.generals.length; index++) {
        const g = state.generals[index]
        if (!g?.alive || g.faction === myFaction || g.hand.length === 0) continue
        members.push(index)
    }
    if (members.length === 0) return 0
    return Math.round(groupAtLeastOne(state, playerId, members, 'negate') * 10000) / 10000
}

/** 一击的兑现概率：闪/防具 → 桃救 → 无懈，逐层折算到同一个分数上 */
export function responseOdds(
    state: GameState,
    playerId: string,
    targetIndex: number,
    opts: { block?: number; trick?: boolean } = {},
): ResponseOdds {
    const block = opts.block ?? 0
    const rescue = rescueChance(state, playerId, targetIndex)
    const negate = opts.trick ? enemyNegateChance(state, playerId) : 0
    return { block, rescue, negate, land: landChance(block, rescue, negate) }
}

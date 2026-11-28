/**
 * 从自对弈轨迹蒸馏出来的极小价值先验。
 *
 * 只读公开信息（存活、血量、手牌/装备/判定区张数、当前行动方），
 * 输出「某阵营最终获胜」的线性逻辑回归概率。它不做完整搜索，
 * 只用于候选排序时的局面价值差，权重由 _value-train.ts 离线拟合。
 */
import { BasicCardName, Card, EquipSlot, Faction, GameState, SeatRole, TrickCardName } from 'sgsoffline-shared'

export const VALUE_FEATURES = [
    'bias',
    'alive_diff',
    'hp_diff',
    'commander_hp_diff',
    'hand_diff',
    'equip_diff',
    'delayed_diff',
    'tempo',
] as const

/** 与 VALUE_FEATURES 对应；由 _value-train.ts 在 300 局自对弈（31490 样本）上拟合 */
export const VALUE_WEIGHTS: readonly number[] = [0.1226, 0.2901, 0.2758, 0.0041, 0.1374, 0.0073, 0.0084, -0.0864]

function clampUnit(value: number): number {
    return Math.max(-1, Math.min(1, value))
}

/** 以 faction 视角提取局面特征；顺序与 VALUE_WEIGHTS 一致 */
export function valueFeatures(state: GameState, faction: Faction): number[] {
    let myAlive = 0
    let foeAlive = 0
    let myHp = 0
    let foeHp = 0
    let myHand = 0
    let foeHand = 0
    let myEquip = 0
    let foeEquip = 0
    let myDelayed = 0
    let foeDelayed = 0
    let myCommanderHp = 0
    let foeCommanderHp = 0
    for (const g of state.generals) {
        if (!g.alive) continue
        const mine = g.faction === faction
        if (mine) myAlive++
        else foeAlive++
        if (g.seatRole === SeatRole.COMMANDER) {
            if (mine) myCommanderHp += g.hp
            else foeCommanderHp += g.hp
        }
        const equips = Object.values(g.equip).filter(Boolean).length
        const delayed = g.judgeZone.length
        if (mine) {
            myHp += g.hp
            myHand += g.hand.length
            myEquip += equips
            myDelayed += delayed
        } else {
            foeHp += g.hp
            foeHand += g.hand.length
            foeEquip += equips
            foeDelayed += delayed
        }
    }
    return [
        1,
        clampUnit((myAlive - foeAlive) / 3),
        clampUnit((myHp - foeHp) / 12),
        clampUnit((myCommanderHp - foeCommanderHp) / 4),
        clampUnit((myHand - foeHand) / 10),
        clampUnit((myEquip - foeEquip) / 8),
        clampUnit((foeDelayed - myDelayed) / 4),
        state.activePlayerFaction === faction ? 0.5 : -0.5,
    ]
}

export function logistic(z: number): number {
    return 1 / (1 + Math.exp(-z))
}

/** faction 最终获胜的概率估计（0..1） */
export function valueOf(
    state: GameState,
    faction: Faction,
    weights: readonly number[] = VALUE_WEIGHTS,
): number {
    const features = valueFeatures(state, faction)
    let z = 0
    for (let i = 0; i < features.length && i < weights.length; i++) {
        z += features[i] * weights[i]
    }
    return logistic(z)
}

// ─────────────────────────────────────────────────────────────
// 叶节点评估：推演终点与 value_prior 共用同一套量纲
// ─────────────────────────────────────────────────────────────

export interface LeafContext {
    /** 手牌保留价值（local-ai 的 keepValue）：区分「留杀」与「留决斗」 */
    keepValue: (card: Card) => number
    /** 装备牌价值（local-ai 的 equipCardValue）：八卦/仁王比普通坐骑更值钱 */
    equipValue: (card: Card) => number
}

function isDelayedInJudgeZone(card: Card): boolean {
    return card.name === TrickCardName.OVERINDULGENCE
        || card.name === TrickCardName.SUPPLY_SHORTAGE
        || card.name === TrickCardName.LIGHTNING
}

/**
 * 防御资源牌：【闪】【桃】【无懈可击】。它们不作普通手牌计——
 * 留着是下一轮的生存能力，出手就是消耗。
 */
const DEFENSIVE_CARDS = new Set<string>([
    BasicCardName.DODGE,
    BasicCardName.PEACH,
    TrickCardName.NEGATE,
])

/**
 * 单张防御牌的叶分价值（约等于 1 点体力）。
 *
 * 只按手牌张数估值时，「用一张无懈换回两张牌」会被算成净赚，推演因此高估反制：
 * 自对弈 seed 1009 #150 关羽的无懈价值 40 < 门槛 45，规则层选保留，搜索边际 16
 * （叶分）反制，最终拿一次翻盘换掉一张无懈。这张牌分给出约 16 叶分的防守权重，
 * 让「花掉无懈」在推演里明显有代价。
 */
export const DEFENSIVE_CARD_VALUE = 12

export interface LeafOptions {
    /** 残局人数与行动方附加项；默认关闭，保持与旧 evaluateRollout 完全一致 */
    endgame?: boolean
    tempo?: boolean
}

/**
 * 叶节点分数：以 faction 视角的结构差（血量、手牌数量与质量、装备价值、
 * 主帅威胁、延时锦囊；`options` 打开时再加残局人数与行动方）。
 *
 * 终局由调用方判定（胜负是 ±10000），这里只负责非终局局面；
 * 量纲通过 scoreToWinProb 换算成胜率差，不再让推演与 value_prior 各用一套。
 */
export function leafScore(
    state: GameState,
    faction: Faction,
    ctx: LeafContext,
    options: LeafOptions = {},
): number {
    let score = 0
    for (const g of state.generals) {
        const ally = g.faction === faction
        if (!g.alive) {
            score += ally ? -140 : 140
            continue
        }
        const sign = ally ? 1 : -1
        score += sign * g.hp * 12
        score += sign * Math.min(g.hand.length, 8) * 4
        // 只数张数会把「留杀」和「留决斗」视为等价；按保留价值给手牌质量一点权重
        score += sign * g.hand.reduce((sum, card) => sum + ctx.keepValue(card), 0) * 0.12
        // 防御资源是跨回合的生存缓冲，单算张数会把「花无懈/闪/桃」当成普通出牌
        score += sign * g.hand.filter((card) => DEFENSIVE_CARDS.has(card.name)).length * DEFENSIVE_CARD_VALUE
        for (const slot of Object.values(EquipSlot)) {
            const card = g.equip[slot]
            if (card) score += sign * ctx.equipValue(card) * 0.06
        }
        // 残血角色既是对手的斩杀窗口，也是己方随时会掉人的风险点
        if (g.hp <= 1) score += ally ? -8 : 8
        if (g.seatRole === SeatRole.COMMANDER) {
            score += sign * g.hp * 10
            // 主帅的手牌就是下一轮的保命资源；裸装主帅更脆弱
            score += sign * Math.min(g.hand.length, 8) * 2
            if (!g.equip.armor) score -= sign * 3
        }
        score -= sign * g.judgeZone.filter(isDelayedInJudgeZone).length * 12
    }
    if (options.endgame) {
        // 3v3 里掉人比掉血严重得多：人数领先不该只靠单卡血量体现
        let myAlive = 0
        let foeAlive = 0
        for (const g of state.generals) {
            if (!g.alive) continue
            if (g.faction === faction) myAlive++
            else foeAlive++
        }
        if (myAlive !== foeAlive) score += (myAlive > foeAlive ? 1 : -1) * 20
    }
    if (options.tempo && state.activePlayerFaction) {
        // 行动方决定这几十点结构差能不能兑现
        score += state.activePlayerFaction === faction ? 6 : -6
    }
    return score
}

/**
 * 叶节点分数量纲：LEAF_SCALE 分对应 1 个 logit。
 *
 * 取 400 的依据：一次典型推演的结构分差在 40–200 之间，对应 2–12 个百分点；
 * 而 MACRO_MARGIN=8 与 macroScore 的 ±20 钳制只折合约 0.5–1.3 个百分点，
 * 与「搜索只做微调、不能凭有偏采样翻盘」的设计定位一致。
 * 数值变化属于行为改动，改这里要按补丁 A/B 验证。
 */
export const LEAF_SCALE = 400

export function scoreToWinProb(score: number): number {
    return logistic(score / LEAF_SCALE)
}

export function winProbToScore(prob: number): number {
    const p = Math.max(0.001, Math.min(0.999, prob))
    return LEAF_SCALE * Math.log(p / (1 - p))
}


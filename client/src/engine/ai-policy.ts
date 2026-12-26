/**
 * 出牌决策表：基础分 + 动态修正分。
 *
 * 基础分只表示同一回合内的相对优先级，不是绝对数值。所有修正都按类别
 * 封顶，避免某一类修正把层次顺序整个翻转；执行一个动作后由 aiPlayOne
 * 的调用方重新进入本函数，用最新的手牌与公开信息重新评分。
 */
import {
    BasicCardName, Card, EquipmentCardName, EquipSlot, GameState,
    SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { deckMetaOf, KEY_CARD_COUNTS } from './deck-meta'
import { isDodgeCard as isDodge, isPeachCard as isPeach, isSlashCard } from './card-utils'
import { spendCostOf } from './ai-keep'
import { isLordRole } from './lord-role'

export type GeneralView = GameState['generals'][number]
export type PlanKind = 'value' | 'control' | 'burst' | 'defense'

/** 低于此分的动作视为“不如留牌”，直接结束出牌阶段 */
export const PASS_SCORE = 20
/** 无懈可击响应的分数门槛，低于此分宁可留着这张牌 */
export const NEGATE_THRESHOLD = 45
/** 计划胜出时给该计划内动作的加成，只用来打破同分，不改变层次顺序 */
export const PLAN_BONUS = 4
/** §4 目标公式的缩放：让目标修正与基础分同量级 */
const TARGET_SCALE = 0.15
/** 嘲讽总分进入目标公式的系数：保持与原 20×(0..3 威胁度) 相近的绝对量级 */
const TARGET_TAUNT_WEIGHT = 0.4
/** 嘲讽总分进入敌方排序分的系数：让失血/斩杀/集火等回合内修正仍有区分度 */
export const RANK_TAUNT_WEIGHT = 0.18

/** §1 主动牌基础分 */
export const BASE_SCORE = {
    peach: 10,
    draw_two: 90,
    harvest: 40,
    peach_garden: 30,
    overindulgence: 70,
    supply_shortage: 65,
    dismantle: 60,
    steal: 65,
    iron_chain: 20,
    iron_chain_ready: 50,
    iron_chain_recast: 78,
    wine: 15,
    slash: 50,
    duel: 55,
    fire_attack: 50,
    barbarians: 45,
    arrows: 45,
    borrow_sword: 40,
    diaohu_lishan: 62,
    yiyi_dailao: 50,
    // 爬塔模式专属锦囊（加牌池）
    binglin: 58,
    chuyi: 46,
    shushang: 34,
    shuiyan: 52,
    chenhuo: 48,
    tuixin: 50,
    mantian_guohai: 48,
    skill: 60,
} as const

/** §2 装备基础分 */
export const EQUIP_BASE: Record<string, number> = {
    // +1 马是慢速防御件，70 分压过拆/杀/伤害锦囊，多个错手都是先上马错过进攻节奏；
    // 防御价值仍由 equipmentScore 的 tempo.defense 按局势补，不在这里给满。
    [EquipmentCardName.PLUS_HORSE]: 45,
    [EquipmentCardName.MINUS_HORSE]: 40,
    [EquipmentCardName.EIGHT_TRIGRAMS]: 55,
    [EquipmentCardName.NIOH_SHIELD]: 55,
    [EquipmentCardName.VINE]: 45,
    [EquipmentCardName.SILVER_LION]: 60,
    [EquipmentCardName.CROSSBOW]: 30,
    [EquipmentCardName.ICE_SWORD]: 35,
    [EquipmentCardName.QINGGANG_SWORD]: 40,
    [EquipmentCardName.GUDING_BLADE]: 35,
    // 双剑的拆迁收益依赖命中【杀】后才触发，裸装备价值低于同档武器；
    // 先装双剑压过南蛮等即时进攻牌属于高估。
    [EquipmentCardName.DOUBLE_SWORDS]: 20,
    [EquipmentCardName.GREEN_DRAGON]: 35,
    [EquipmentCardName.STONE_AXE]: 40,
    [EquipmentCardName.ZHANGBA_SPEAR]: 30,
    [EquipmentCardName.FANGTIAN_HALBERD]: 30,
    [EquipmentCardName.ZHUQUE_FAN]: 40,
    [EquipmentCardName.KYLIN_BOW]: 30,
}

// ─────────────────────────────────────────────────────────────
// §5 节奏修正
// ─────────────────────────────────────────────────────────────

export interface Tempo {
    aggressive: boolean
    /** 铁索/酒/属性杀/诸葛连弩计划 */
    burst: number
    /** 延时控制与保留计划 */
    control: number
    /** 常规输出 */
    output: number
    /** 防具/+1 马 */
    defense: number
    /** 保留牌惩罚增量 */
    hold: number
}

export function matchTempo(
    state: GameState,
    playerId: string,
    flags: { killWindow: boolean; commanderKill: boolean },
): Tempo {
    const faction = state.players[playerId]?.faction
    const aggressive = !!faction && state.roundState?.firstMover === faction
    const commander = state.generals.find((g) => g.playerId === playerId && isLordRole(g.seatRole))
    const tempo: Tempo = {
        aggressive,
        burst: aggressive ? 30 : 0,
        control: aggressive ? 15 : 20,
        output: aggressive ? 5 : -10,
        defense: aggressive ? 20 : 0,
        hold: aggressive ? 0 : 10,
    }
    if ((commander?.hp ?? 9) <= 2) {
        tempo.defense += 30
        tempo.burst -= 20
        tempo.hold += 30
    }
    if (flags.killWindow) tempo.burst += 10
    if (flags.commanderKill) {
        tempo.burst += 30
        tempo.output += 10
    }
    if (faction) {
        // 敌方出现虚弱目标就是收人窗口；己方有人虚弱则先留牌兜底
        if (state.generals.some((g) => g.alive && g.faction !== faction && isWeak(g))) tempo.burst += 6
        if (state.generals.some((g) => g.alive && g.faction === faction && isWeak(g))) tempo.defense += 6
    }
    return tempo
}

// ─────────────────────────────────────────────────────────────
// 信息修正：只用公开信息 + 自己的手牌估计牌堆密度
// ─────────────────────────────────────────────────────────────

export interface DeckInfo {
    dodgeThin: boolean
    slashThin: boolean
}

export function deckInfo(state: GameState, own: GeneralView): DeckInfo {
    const publicCards: Card[] = [...state.discard]
    for (const g of state.generals) {
        for (const slot of Object.values(EquipSlot)) {
            const card = g.equip[slot]
            if (card) publicCards.push(card)
        }
        publicCards.push(...g.judgeZone)
    }
    const visible = publicCards.length + own.hand.length
    const meta = deckMetaOf(state)
    const unseen = Math.max(1, meta.size - visible)
    const seenDodge = publicCards.filter(isDodge).length + own.hand.filter(isDodge).length
    const seenSlash = publicCards.filter(isSlashCard).length + own.hand.filter(isSlashCard).length
    const dodgeDensity = Math.max(0, meta.counts.dodge - seenDodge) / unseen
    const slashDensity = Math.max(0, meta.counts.slash - seenSlash) / unseen
    return {
        dodgeThin: dodgeDensity < (meta.counts.dodge / meta.size) * 0.8,
        slashThin: slashDensity < (meta.counts.slash / meta.size) * 0.8,
    }
}

// ─────────────────────────────────────────────────────────────
// §4 目标评分
// ─────────────────────────────────────────────────────────────

export interface TargetTerms {
    ally?: boolean
    allyRisk?: number
    chained?: boolean
    armorMatch?: boolean
    /** 这次动作直接致死的概率 0..1 */
    killChance?: number
    /** 目标还能防住这次动作的期望 0..1 */
    defense?: number
    /** 击杀边锋的人数差收益 0..1 */
    edgeGain?: number
    /** 完整嘲讽值（含主帅/主公身份），由 ai-taunt.tauntScore 给出 */
    taunt?: number
}

export function targetScore(g: GeneralView, terms: TargetTerms): number {
    const isKing = isLordRole(g.seatRole)
    const raw =
        30 * (isKing ? 0 : (terms.edgeGain ?? 0)) +
        TARGET_TAUNT_WEIGHT * (terms.taunt ?? 0) +
        12 * Math.max(0, 3 - g.hp) +
        10 * Math.max(0, 4 - g.hand.length) +
        10 * (terms.chained ? 1 : 0) +
        15 * (terms.armorMatch ? 1 : 0) +
        25 * (terms.killChance ?? 0) -
        20 * (terms.defense ?? 0) -
        30 * (terms.ally ? (terms.allyRisk ?? 1) : 0)
    return Math.max(-10, Math.min(28, raw * TARGET_SCALE))
}

// ─────────────────────────────────────────────────────────────
// §4b 敌方排序分：战略层与出牌层共用同一口径
// ─────────────────────────────────────────────────────────────

export interface EnemyRankTerms {
    /** 完整嘲讽值（含主帅/主公身份），来源 ai-taunt.tauntScore(tauntVector(...)) */
    taunt?: number
    /** 卖血反击的期望惩罚，由 ai-synergy.damageBackfire 提供 */
    backfire?: number
    /** 本大回合我们已经打在他身上的次数 */
    hits?: number
    /** 本回合的集火目标 */
    focus?: boolean
    /** 策略层实验：1 血敌将优先于主帅身份加权，先收人头再谈主帅 */
    finishFirst?: boolean
}

/**
 * “打谁”的排序分：核心是完整嘲讽值（主帅/主公身份已并入 tauntScore），
 * 再叠加失血 / 空手 / 已投入火力 / 卖血反击这些回合内动态项。
 * ai-strategy 的集火目标与 local-ai 的敌人排序都从这里出发，各自只再加动作特有项。
 */
export function enemyRankScore(g: GeneralView, t: EnemyRankTerms = {}): number {
    let score = RANK_TAUNT_WEIGHT * (t.taunt ?? 0)
    score += 6 * Math.max(0, g.maxHp - g.hp)
    // 一击必杀的窗口比“威胁”更值钱：先减员，威胁自然消失
    if (g.hp <= 1) score += 35 + (t.finishFirst ? 25 : 0)
    score += 4 * Math.max(0, 3 - g.hand.length)
    score += 4 * (t.hits ?? 0)
    score -= t.backfire ?? 0
    if (t.focus) score += 10
    return score
}

/**
 * 集火首选必须够得着：首选不在可达名单里时退到名单首位（调用方已按威胁排好序）。
 * 够不着的目标继续吃集火加权，只会把伤害摊薄到打不到的人身上。
 */
export function reachableFocus(preferred: number, inRange: number[]): number {
    if (preferred >= 0 && inRange.includes(preferred)) return preferred
    return inRange[0] ?? -1
}

/** 虚弱（学自 QSanguosha 的 isWeak）：体力≤1，或体力≤2 且手牌≤2 */
export function isWeak(g: GeneralView): boolean {
    return g.alive && (g.hp <= 1 || (g.hp <= 2 && g.hand.length <= 2))
}

// ─────────────────────────────────────────────────────────────
// 风险 / 保留 / 组合修正
// ─────────────────────────────────────────────────────────────

/**
 * 消耗关键牌的机会成本（作为负分使用）。
 *
 * 口径统一到 `ai-keep.spendCostOf`：保留值 − 使用值 才算机会成本。
 * 不要在这里自带常数（桃 20 / 闪 12 / 无懈 20 / 酒 8 那套与保留值表脱钩）：
 * 否则换掉一张火杀和换掉一张桃扣一样多，转化类技能（龙胆/武圣/活墨/龙怒）就没有代价感。
 */
export function holdPenalty(
    card: Card,
    ctx: { peaches: number; dodges: number; danger: boolean },
): number {
    return spendCostOf(card, ctx)
}

export interface EquipContext {
    active: GeneralView
    tempo: Tempo
    slashes: number
    reachGain: boolean
    burst: boolean
    /** 敌方有火伤威胁（火杀/火攻/朱雀羽扇） */
    enemyFire: boolean
    /** 敌方群伤与普通杀密集 */
    aoeHeavy: boolean
    /** 我方能打出火伤且敌方可能穿藤甲 */
    needFire: boolean
    targetArmor: boolean
    targetHorse: boolean
    targetBare: boolean
    targetOppositeGender: boolean
}

export function equipmentScore(card: Card, ctx: EquipContext): number {
    let score = EQUIP_BASE[card.name] ?? 30
    switch (card.name) {
        case EquipmentCardName.CROSSBOW:
            if (ctx.slashes >= 2 && (ctx.burst || ctx.reachGain)) score += 50
            break
        case EquipmentCardName.QINGGANG_SWORD:
            if (ctx.targetArmor) score += 30
            break
        case EquipmentCardName.GUDING_BLADE:
            if (ctx.targetBare) score += 30
            break
        case EquipmentCardName.DOUBLE_SWORDS:
            if (ctx.targetOppositeGender) score += 15
            break
        case EquipmentCardName.KYLIN_BOW:
            if (ctx.targetHorse) score += 15
            break
        case EquipmentCardName.ZHUQUE_FAN:
            if (ctx.needFire) score += 15
            break
        case EquipmentCardName.VINE:
            score += ctx.aoeHeavy ? 15 : 0
            score -= ctx.enemyFire ? 15 : 0
            break
        case EquipmentCardName.EIGHT_TRIGRAMS:
        case EquipmentCardName.NIOH_SHIELD:
        case EquipmentCardName.SILVER_LION:
            score += ctx.tempo.defense
            // 谋刘璋【据土】①：手牌数大于体力值时，受到伤害可弃一张红色牌防止伤害。
            // 手里红牌足够时防具的保命价值被技能大幅替代，不能再按满额防御节奏压过即时伤害牌。
            if (ctx.active.generalId === 'liuzhang_mou'
                && ctx.active.hand.length > ctx.active.hp
                && ctx.active.hand.some((c) => c.suit === 'heart' || c.suit === 'diamond')) {
                score -= Math.min(35, ctx.tempo.defense)
            }
            break
        case EquipmentCardName.PLUS_HORSE:
            // +1 马只是慢速防御件，进攻回合不该按防具全额吃 defense 节奏分，
            // 否则会压过南蛮/万箭这类立刻改变场面的进攻牌。
            score += Math.round(ctx.tempo.defense * 0.5)
            if (ctx.active.generalId === 'liuzhang_mou'
                && ctx.active.hand.length > ctx.active.hp
                && ctx.active.hand.some((c) => c.suit === 'heart' || c.suit === 'diamond')) {
                score -= Math.min(20, Math.round(ctx.tempo.defense * 0.5))
            }
            break
    }
    if (card.equipSlot === EquipSlot.WEAPON) {
        if (ctx.reachGain) score += 20
        if (ctx.burst) score += 30
    }
    if (card.equipSlot === EquipSlot.MINUS_HORSE && ctx.reachGain) score += 20
    return score
}

// ─────────────────────────────────────────────────────────────
// §3 无懈可击响应评分
// ─────────────────────────────────────────────────────────────

export interface NegateEvent {
    ownTrick: boolean
    allyTarget: boolean
    isCurrentlyNegated: boolean
    allyKeyDelayed: boolean
    lethalOnAlly: boolean
    allyLosingKeyCard: boolean
    mediumOnAlly: boolean
    /** 敌方手牌见底时使用无中生有/五谷 */
    enemyLowHandDraw: boolean
    enemyGreedyValue: boolean
    aoeNonLethal: boolean
    myNegates: number
    /** 己方关键延时未贴、爆发未启动、主帅低血 */
    savingNegate: boolean
}

/**
 * 无懈「反制方向」：`isCurrentlyNegated` 为真时锦囊此刻已被抵消，再打一张会让它重新生效，
 * 方向取决于这张锦囊原本对谁有利。
 *   - `favorable` 己方锦囊被敌方无懈掉，反制回来对我方有利；
 *   - `backfire`  敌方锦囊已被挡下，反制会让它重新生效，等于把收益还回去。
 * 规则评分与自对弈失误判定共用这一处口径，避免两边各写一套。
 */
export type NegateCounterDirection = 'none' | 'favorable' | 'backfire'

export function negateCounterDirection(
    ownTrick: boolean,
    negatedBefore: boolean,
): NegateCounterDirection {
    if (!negatedBefore) return 'none'
    return ownTrick ? 'favorable' : 'backfire'
}

export function negateScore(e: NegateEvent): number {
    // isCurrentlyNegated 表示「锦囊此刻已被抵消」，每打一张无懈就翻转一次。
    // 所以这里再打是无懈「反制」，效果是让锦囊重新生效：
    //   - 己方锦囊被敌方无懈掉 → 反制回来是有利的，值得打；
    //   - 敌方锦囊已经被挡下 → 反制等于把它放回去，纯自伤。
    // 旧值写成 `e.ownTrick || e.allyTarget`，把 allyTarget 当成「值得保护」的正向信号，
    // 于是「敌方锦囊打在队友身上、已被挡下」也判 95 分（阈值 45），AI 会主动反向自伤。
    if (e.isCurrentlyNegated) return e.ownTrick ? 95 : 0
    if (e.ownTrick) return 0
    let score = 0
    if (e.allyKeyDelayed) score = 100
    else if (e.lethalOnAlly) score = 90
    else if (e.allyLosingKeyCard) score = 75
    else if (e.mediumOnAlly) score = 70
    else if (e.enemyLowHandDraw) score = 40
    // 无中生有摸两张：单无懈折扣后仍应越过门槛并避开阈值附近的推演改判（90-25=65；考题26）。
    else if (e.enemyGreedyValue) score = 90
    else if (e.aoeNonLethal) score = 10
    if (score === 0) return 0
    if (e.myNegates >= 2) score += 10
    // 只剩一张无懈时留给乐/兵粮/致死一击，别为拆顺掉一张牌用掉
    if (e.savingNegate) score -= 25
    return score
}

/**
 * 无懈的「后验版」取值（P5 模型层）：把分级常数换成「这发锦囊落地的概率 × 落地后的后果价值」。
 *
 * 分级口径（`negateScore`）的毛病是同一档里所有情况同分：一张被队友轻松挡下的【万箭】
 * 和一张队友接不住的【万箭】都是 `aoeNonLethal = 10`。后验口径把「接不接得住」交给
 * `landChance`（由 `guessHand` 的后验给出），再乘上后果价值，于是同档内部能分出高低。
 *
 * 返回值刻意对齐 `negateScore` 的 0–100 量纲：这样门槛（`NEGATE_THRESHOLD`）不用跟着改，
 * 模型改动与门槛改动可以分开做 A/B。
 */
export function negatePosteriorScore(
    land: number,
    impact: number,
    myNegates: number,
    savingNegate: boolean,
): number {
    const p = Number.isFinite(land) ? Math.min(1, Math.max(0, land)) : 0
    let score = Math.round(p * impact)
    if (score <= 0) return 0
    if (myNegates >= 2) score += 10
    if (savingNegate) score -= 25
    return score
}

// ─────────────────────────────────────────────────────────────
// 计划评分
// ─────────────────────────────────────────────────────────────

export interface ScoredAction {
    score: number
    plans: PlanKind[]
}

export function choosePlan(actions: ScoredAction[]): PlanKind {
    const order: PlanKind[] = ['burst', 'control', 'value', 'defense']
    let best: PlanKind = 'value'
    let bestScore = -Infinity
    for (const plan of order) {
        const scores = actions
            .filter((a) => a.plans.includes(plan))
            .map((a) => a.score)
            .sort((a, b) => b - a)
        if (scores.length === 0) continue
        const total = scores[0] + 0.85 * (scores[1] ?? 0) + 0.7 * (scores[2] ?? 0)
        if (total > bestScore) {
            bestScore = total
            best = plan
        }
    }
    return best
}

// ─────────────────────────────────────────────────────────────
// 动作评分：预设优先级 + 收益 - 风险 + 战略权重
// ─────────────────────────────────────────────────────────────

export interface ActionEstimate {
    /** 预设优先级：这张牌/技能在同类动作里的基础地位 */
    preset: number
    /** 收益：执行后目标状态变化（掉血、弃牌、失去装备、被控制） */
    gain: number
    /** 风险：自身暴露、手牌消耗、关键牌机会成本 */
    risk: number
    /** 战略权重：集火、保核、斩杀窗口、节奏 */
    strategic: number
    /** 即时价值 = preset + gain - risk + strategic */
    immediate: number
}

export function estimateAction(parts: Omit<ActionEstimate, 'immediate'>): ActionEstimate {
    return { ...parts, immediate: parts.preset + parts.gain - parts.risk + parts.strategic }
}

/**
 * 预设优先级：只回答“这张牌本身值多少”，不含任何局面修正。
 * 与 `offer` 的 key 对齐；技能和特殊牌沿用通用技能分。
 */
export function presetPriority(key: string): number {
    const alias: Record<string, keyof typeof BASE_SCORE> = {
        dismantle_ally: 'dismantle',
        steal_ally: 'steal',
        longdan: 'slash',
        wusheng: 'slash',
        huomo_slash: 'slash',
        lihuo: 'slash',
        slash_conduit: 'slash',
        slash_ally: 'slash',
    }
    const name = alias[key] ?? key
    if (name.startsWith('skill:')) return BASE_SCORE.skill
    if (name.startsWith('jiaozhao:')) {
        const inner = name.slice('jiaozhao:'.length) as keyof typeof BASE_SCORE
        return BASE_SCORE[inner] ?? BASE_SCORE.skill
    }
    if (name.startsWith('equip_')) return 30
    return (BASE_SCORE as Record<string, number>)[name] ?? BASE_SCORE.skill
}

/**
 * 回合总收益期望：本动作的即时价值 + 同计划后续动作的折算价值。
 * 同一条计划内按 0.85 / 0.7 / 0.55 递减，跨计划只取最高一项的 0.5；
 * 后续收益整体再乘 0.35，只用于在接近的候选之间排先后，不让低分动作靠后续高分反超。
 */
const TURN_FOLLOW_SCALE = 0.35

export function turnValueOf(
    immediate: number,
    plans: PlanKind[],
    peers: Array<{ immediate: number; plans: PlanKind[] }>,
): number {
    const shares = (peer: { plans: PlanKind[] }) =>
        peer.plans.some((plan) => plans.includes(plan))
    // 只有比当前动作更低的同伴才算“后续”：高分同伴是前置，会在自己那一轮计价，
    // 否则两个候选互相把对方当后续，分数一起被抬高。
    const same = peers
        .filter(shares)
        .map((peer) => peer.immediate)
        .filter((value) => value < immediate)
        .sort((a, b) => b - a)
    const cross = peers.filter((peer) => !shares(peer)).map((peer) => peer.immediate).sort((a, b) => b - a)
    const follow = 0.85 * (same[0] ?? 0) + 0.7 * (same[1] ?? 0) + 0.55 * (same[2] ?? 0) +
        0.5 * (cross[0] ?? 0)
    return immediate + TURN_FOLLOW_SCALE * follow
}

/** 候选门槛：低于门槛的动作不参与计划评分，也不参与后续折算 */
export function viableActions<T extends { score: number }>(candidates: T[], threshold: number): T[] {
    return candidates.filter((candidate) => candidate.score >= threshold)
}








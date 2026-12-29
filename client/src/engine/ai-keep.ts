/**
 * 牌值模型：同一张牌的两个头——**保留值**（留着它值多少）与**使用值**（打出去换回多少）。
 *
 * 两者都是 0..100 量纲，理由：出牌决策本质是「花掉一张牌的保留值，换回它的使用值」，
 * 只有同量纲才能直接相减。保留值只写在 `staticKeepValue`，使用值只写在 `BASE_SCORE`
 * 与 `EQUIP_BASE`：同一张牌在这两处必须给出同一个排序，否则「值得留」和「值得打」会互相打架。
 *
 * 分工：
 * - `BASE_SCORE`（ai-policy）是**动作**预设分，带目标/风险修正，仍是出牌评分的主口径；
 * - 本表的 `useValueOf` 是**牌**的使用值，只用于机会成本、弃牌与诊断，
 *   数值必须与 `BASE_SCORE` 同名动作一致（`checks/engine/_checks-ai.ts` 里有对偶断言）。
 *
 * 只服务 AI 的判断，不参与引擎结算。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, EquipSlot,
    GameState, TrickCardName,
} from 'sgsoffline-shared'
import { generalHasSkillMaybe } from './skill-state'
import { isBlackCard, isDodgeCard, isPeachCard, isRedCard as isRed, isSlashCard } from './card-utils'

export type GeneralView = GameState['generals'][number]

// ─────────────────────────────────────────────────────────────
// 保留值：牌本身值多少
// ─────────────────────────────────────────────────────────────

/** 基本牌保留值（桃 > 闪 > 杀 > 酒），与旧 `staticKeepValue` 数值一致 */
export const KEEP_BASE = {
    peach: 100,
    dodge: 90,
    slash: 80,
    wine: 55,
} as const

/**
 * 属性杀的保留值加成。
 *
 * 火杀/雷杀能穿藤甲、能给铁索传导点火，普通杀不能，所以保留值要高出一档：
 * 不区分就会在弃牌时把火杀当普通杀先弃掉。刺【杀】/冰【杀】只在扩充牌堆出现，给同样的加成。
 */
export const ATTRIBUTE_SLASH_BONUS = 6

export function isAttributeSlash(card: Card): boolean {
    return isSlashCard(card) && card.name !== BasicCardName.ATTACK
}

/** 装备牌价值：武器看攻击范围，防具按强度，坐骑按类型（数值沿用旧 `equipCardValue`） */
export function equipKeepValue(card: Card): number {
    if (card.category !== CardCategory.EQUIPMENT) return 0
    if (card.equipSlot === EquipSlot.WEAPON) return 40 + (card.attackRange ?? 1) * 8
    switch (card.name) {
        case EquipmentCardName.EIGHT_TRIGRAMS:
            return 95
        case EquipmentCardName.NIOH_SHIELD:
            return 90
        case EquipmentCardName.VINE:
            return 72
        case EquipmentCardName.SILVER_LION:
            return 66
        default:
            break
    }
    if (card.equipSlot === EquipSlot.MINUS_HORSE) return 70
    if (card.equipSlot === EquipSlot.PLUS_HORSE) return 68
    return 60
}

/** 锦囊保留值：能直接换来节奏的牌留得更紧，需要配合的牌相对可弃（数值沿用旧 `trickValue`） */
export function trickKeepValue(card: Card): number {
    switch (card.name) {
        case TrickCardName.NEGATE: return 92
        case TrickCardName.DRAW_TWO: return 90
        case TrickCardName.CANDLE: return 92
        case TrickCardName.STEAL: return 78
        case TrickCardName.DISMANTLE: return 76
        case TrickCardName.NEAR_FAR: return 80
        case TrickCardName.OVERINDULGENCE: return 76
        case TrickCardName.SUPPLY_SHORTAGE: return 74
        case TrickCardName.DUEL: return 72
        case TrickCardName.BARBARIANS:
        case TrickCardName.ARROWS: return 70
        case TrickCardName.HARVEST:
        case TrickCardName.PEACH_GARDEN: return 66
        case TrickCardName.FIRE_ATTACK: return 64
        case TrickCardName.BORROW_SWORD: return 58
        case TrickCardName.DIAOHU_LISHAN: return 82
        case TrickCardName.YIYI_DAILAO: return 70
        case TrickCardName.IRON_CHAIN: return 64
        case TrickCardName.LIGHTNING: return 56
        default: return 70
    }
}

/** 保留值的静态底价：只由牌本身决定，不含局面修正 */
export function keepBaseOf(card: Card): number {
    if (isPeachCard(card)) return KEEP_BASE.peach
    if (isDodgeCard(card)) return KEEP_BASE.dodge
    if (isSlashCard(card)) return KEEP_BASE.slash + (isAttributeSlash(card) ? ATTRIBUTE_SLASH_BONUS : 0)
    if (card.name === BasicCardName.WINE) return KEEP_BASE.wine
    // 毒（加强版牌堆）：留在手里不触发任何效果；离手（自己使用除外）会给 1 枚“毒”标记
    // → 与 base.cardKeepValue 同口径取 45（比普通废牌 30 略高），主动使用值 0（纯自伤）
    if (card.name === BasicCardName.POISON) return 45
    if (card.category === CardCategory.EQUIPMENT) return equipKeepValue(card)
    if (card.category === CardCategory.TRICK) return trickKeepValue(card)
    return 70
}

// ─────────────────────────────────────────────────────────────
// 使用值：打出去换回多少（与 BASE_SCORE 同名动作一致）
// ─────────────────────────────────────────────────────────────

/**
 * 牌的使用值。
 *
 * 口径 = 「这张牌按本分使用一次，当回合能换回的收益」：
 * - 杀 50、无中 90、拆 60、顺 65、决斗 55 取自 BASE_SCORE 同名动作；
 * - 闪 0：只在回合外响应时才有价值，主动无法使用；
 * - 桃 10：只有残血才真能兑现，普通局面打出去是纯亏（由 applyKeepContext 的局面修正处理）；
 * - 无懈 45 = NEGATE_THRESHOLD，低于它的场景本就不该打；
 * - 装备 0：装备的使用价值体现在「穿上之后的保留值」，不作为转化料计价。
 */
export const USE_VALUE: Record<string, number> = {
    [BasicCardName.ATTACK]: 50,
    [BasicCardName.FIRE_SLASH]: 50,
    [BasicCardName.THUNDER_SLASH]: 50,
    [BasicCardName.ICE_SLASH]: 50,
    [BasicCardName.ASSASSINATE]: 50,
    [BasicCardName.DODGE]: 0,
    [BasicCardName.PEACH]: 10,
    [BasicCardName.WINE]: 15,
    // 毒：主动使用是纯自伤（获得 1 枚“毒”标记），AI 不出
    [BasicCardName.POISON]: 0,
    [TrickCardName.DRAW_TWO]: 90,
    [TrickCardName.DISMANTLE]: 60,
    [TrickCardName.STEAL]: 65,
    [TrickCardName.DUEL]: 55,
    [TrickCardName.FIRE_ATTACK]: 50,
    [TrickCardName.BARBARIANS]: 45,
    [TrickCardName.ARROWS]: 45,
    [TrickCardName.HARVEST]: 40,
    [TrickCardName.PEACH_GARDEN]: 30,
    [TrickCardName.OVERINDULGENCE]: 70,
    [TrickCardName.SUPPLY_SHORTAGE]: 65,
    [TrickCardName.BORROW_SWORD]: 40,
    [TrickCardName.DIAOHU_LISHAN]: 62,
    [TrickCardName.YIYI_DAILAO]: 50,
    [TrickCardName.IRON_CHAIN]: 20,
    [TrickCardName.NEGATE]: 45,
    [TrickCardName.LIGHTNING]: 40,
}

/** 未登记牌名（爬塔专属锦囊等）的使用值：按 BASE_SCORE.skill 折算 */
export const USE_VALUE_DEFAULT = 45

export function useValueOf(card: Card): number {
    if (card.category === CardCategory.EQUIPMENT) return 0
    return USE_VALUE[card.name] ?? USE_VALUE_DEFAULT
}

/**
 * 出牌的机会成本 = 保留值 − 使用值，再折算成出牌评分的量纲。
 *
 * 机会成本必须由「保留值 − 使用值」推出，不能用与保留值脱钩的常数：
 * 否则换一张火杀和换一张桃扣一样多，转化类技能（龙胆/武圣/活墨/龙怒）就没有真正的代价感。
 * 系数 0.2 让典型值落在桃 18、闪 18、酒 8 附近，并保留下限兜底。
 */
export const SPEND_RATE = 0.2

export interface SpendContext {
    peaches: number
    dodges: number
    /** 己方已进入危险窗口（残血/斩杀威胁）：救命牌的保留值可以折价换即时收益 */
    danger: boolean
}

export function spendCostOf(card: Card, ctx: SpendContext): number {
    let cost = Math.max(0, keepBaseOf(card) - useValueOf(card)) * SPEND_RATE
    if (ctx.danger) cost *= 0.5
    // 最后一张桃/闪/无懈/酒：兑现价值远低于保命，沿用旧表的下限
    if (isPeachCard(card) && ctx.peaches <= 1 && !ctx.danger) cost = Math.max(cost, 20)
    if (isDodgeCard(card) && ctx.dodges <= 1) cost = Math.max(cost, 12)
    if (card.name === TrickCardName.NEGATE) cost = Math.max(cost, 14)
    if (card.name === BasicCardName.WINE) cost = Math.max(cost, 8)
    return Math.round(cost * 10) / 10
}

// ─────────────────────────────────────────────────────────────
// 技能带来的额外保留价值
// ─────────────────────────────────────────────────────────────

/**
 * 技能带来的额外保留价值。
 *
 * 只登记“这张牌本身因为技能而更值钱”的牌型/花色偏好；
 * 花色偏好（急救红牌、倾国黑牌等）仍由 ai-synergy 的 suitAffinity 负责，
 * 避免同一收益被计算两次。
 */
export function skillKeepDelta(card: Card, g: GeneralView | undefined): number {
    if (!g) return 0
    const has = (id: string) => generalHasSkillMaybe(g, id)
    let delta = 0

    // 集智：每张锦囊都能直接换成牌，锦囊密度就是回合上限。
    if (card.category === CardCategory.TRICK
        && (has('huangyueying_jizhi') || has('huangyueying_jie_jizhi') || has('simayi_shen_jizhi'))) {
        delta += 5
    }
    // 枭姬：拿到较多装备可实现爆发（换掉旧装备即摸两张）；
    // 被乐不思蜀跳过出牌阶段时，弃牌阶段也要优先留住装备等下一回合。
    if (card.category === CardCategory.EQUIPMENT
        && (has('sunshangxiang_xiaoji') || has('sunshangxiang_jie_xiaoji'))) {
        delta += 5
    }
    // 苦肉：酒既能配合卖血后的斩杀，也能在濒死时当桃；桃是卖血将的命。
    if (has('huanggai_kurou') || has('huanggai_jiangji_zhaxiang') || has('huanggai_jie_kurou')) {
        if (card.name === BasicCardName.WINE) delta += 7
        if (card.name === BasicCardName.PEACH) delta += 3
    }
    // 武圣：闪不仅能闪，还能当杀打出去 —— 比普通武将更该留。
    if (has('guanyu_wusheng') && isDodgeCard(card)) delta += 5
    // 龙胆（赵云/SP赵云/赵云-竞）：任意【杀】与【闪】等价（杀当闪、闪当杀），
    // 把【杀】抬到与闪同档；属性杀基础分更高，只补差额。
    if (has('zhaoyun_longdan') && isSlashCard(card)) {
        delta += Math.max(0, KEEP_BASE.dodge
            - (KEEP_BASE.slash + (isAttributeSlash(card) ? ATTRIBUTE_SLASH_BONUS : 0)))
    }
    // 龙魂：四花色分别可当桃/闪/杀/无懈，非基本牌也变成了响应资源。
    if (has('zhaoyun_shen_longhun') && card.category !== CardCategory.BASIC) delta += 4
    // 火计/看破：红牌可当火攻，黑牌可当无懈；摸到的散牌不是废牌。
    if (has('wolong_huoji') && isRed(card) && card.category !== CardCategory.BASIC) delta += 4
    if (has('wolong_kanpo') && isBlackCard(card) && card.name !== TrickCardName.NEGATE) delta += 4
    // 激昂（孙策 / 界孙策）：红杀、决斗触发摸牌，桃酒支撑卖血觉醒与续航，留牌时权重上升。
    if (has('sunce_jiang') || has('sunce_jie_jiang')) {
        if (isSlashCard(card) && isRed(card)) delta += 9
        if (card.name === TrickCardName.DUEL) delta += 8
        if (isPeachCard(card)) delta += 6
        if (card.name === BasicCardName.WINE) delta += 6
    }
    return delta
}

function duplicateKey(card: Card): string {
    if (isSlashCard(card)) return 'slash'
    if (isDodgeCard(card)) return 'dodge'
    if (isPeachCard(card)) return 'peach'
    if (card.name === BasicCardName.WINE) return 'wine'
    return ''
}

/**
 * 重复牌的边际衰减。
 *
 * 第一张【闪】/【杀】是保命与输出，第二张仍然有用，第三张开始大多是弃牌。
 * 桃衰减更慢：团队求桃时每一张都可能救命。
 */
export function duplicateKeepDelta(card: Card, hand: readonly Card[]): number {
    const key = duplicateKey(card)
    if (!key) return 0
    const count = hand.filter((c) => duplicateKey(c) === key).length
    if (count <= 1) return 0
    const per = key === 'peach' ? -5 : key === 'wine' ? -6 : -9
    return Math.max(-24, per * (count - 1))
}

/**
 * 同一装备栏已经穿着更强（或同级）装备时，手里这件只剩「换装料」价值。
 *
 * 只看装备本身强弱、不看同栏重复时，手里同时留着八卦阵×2 与仁王盾会被算成 90+，
 * 弃牌阶段就会先把【闪】丢掉。这里只在下调，不改变「栏位是空的」时的原值。
 */
export const DUPLICATE_EQUIP_PENALTY = 22

export function duplicateEquipPenalty(card: Card, g: GeneralView | undefined): number {
    if (!g || card.category !== CardCategory.EQUIPMENT || !card.equipSlot) return 0
    const equipped = g.equip[card.equipSlot]
    if (!equipped) return 0
    return equipKeepValue(equipped) >= equipKeepValue(card) ? -DUPLICATE_EQUIP_PENALTY : 0
}

/**
 * 相同保留价值时的稳定排序：花色优先保红桃，其次方块、黑桃、梅花；
 * 同花色再按点数略高的先留。只影响“分值完全一样”的弃牌选择。
 */
export function keepTieBreak(card: Card): number {
    const suitRank = card.suit === CardSuit.HEART ? 0.04
        : card.suit === CardSuit.DIAMOND ? 0.03
            : card.suit === CardSuit.SPADE ? 0.02 : 0.01
    const value = Math.max(1, Math.min(13, card.value ?? 1))
    return suitRank + value * 0.001
}

export interface KeepSituation {
    /** 己方有人被延时锦囊压着，且队里没有无懈可击 */
    allyJudgeNeedsNegate: boolean
    /** 相邻的敌方马岱可能发动潜袭，封掉一种颜色 */
    qianxiPressure: boolean
    /** 敌方整体更想要【杀】(>0) 还是更想要【闪】(<0)：按敌人手牌倾向的 slash − dodge 求和 */
    theftBias?: number
}

/** 公开威胁带来的额外保留价值：只作用于自己手里的牌 */
export function situationalKeepDelta(card: Card, sit: KeepSituation): number {
    let delta = 0
    if (sit.allyJudgeNeedsNegate && card.name === TrickCardName.NEGATE) delta += 12
    if (sit.qianxiPressure && isDodgeCard(card)) delta += 6
    return delta
}

/**
 * 龙胆：任意【杀】与【闪】在赵云手里效果一样（互转）。
 * 若不想让手里的某一张被敌人拿走利用，可相应留另一种——
 * 敌人整体更想要【杀】（theftBias > 0，如菜刀/武圣）就压低杀、抬闪；
 * 敌人更想要【闪】（theftBias < 0，如倾国/防御）就压低闪、抬杀。
 */
export function longdanTheftDelta(
    card: Card,
    g: GeneralView | undefined,
    sit: { theftBias?: number },
): number {
    if (!g || !generalHasSkillMaybe(g, 'zhaoyun_longdan')) return 0
    const bias = sit.theftBias ?? 0
    if (bias === 0) return 0
    const isSlash = isSlashCard(card)
    const isDodge = card.name === BasicCardName.DODGE
    if (!isSlash && !isDodge) return 0
    if (bias > 0) return isSlash ? -8 : 8
    return isSlash ? 8 : -8
}

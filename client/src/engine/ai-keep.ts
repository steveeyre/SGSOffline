/**
 * 留牌模型：技能偏好、重复牌衰减与公开威胁对保留价值的影响。
 * 只服务 AI 的打分与弃牌，不参与引擎结算。
 *
 * 每条偏好都必须对应引擎里真实可用的转化/联动，否则 AI 会为了
 * 一个不存在的收益把关键牌留在手里。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, TrickCardName,
} from 'sgsoffline-shared'
import { hasSkillOf } from './ai-synergy'
import { isBlackCard, isSlashCard } from './card-utils'

export type GeneralView = GameState['generals'][number]

function isDodgeCard(card: Card): boolean {
    return card.category === CardCategory.BASIC && card.name === BasicCardName.DODGE
}

function isPeachCard(card: Card): boolean {
    return card.category === CardCategory.BASIC && card.name === BasicCardName.PEACH
}

function isRed(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/**
 * 技能带来的额外保留价值。
 *
 * 只登记“这张牌本身因为技能而更值钱”的牌型/花色偏好；
 * 花色偏好（急救红牌、倾国黑牌等）仍由 ai-synergy 的 suitAffinity 负责，
 * 避免同一收益被计算两次。
 */
export function skillKeepDelta(card: Card, g: GeneralView | undefined): number {
    if (!g) return 0
    const has = (id: string) => hasSkillOf(g, id)
    let delta = 0

    // 集智：每张锦囊都能直接换成牌，锦囊密度就是回合上限。
    if (card.category === CardCategory.TRICK
        && (has('huangyueying_jizhi') || has('huangyueying_jie_jizhi') || has('simayi_shen_jizhi'))) {
        delta += 5
    }
    // 苦肉：酒既能配合卖血后的斩杀，也能在濒死时当桃；桃是卖血将的命。
    if (has('huanggai_kurou') || has('huanggai_jie_kurou')) {
        if (card.name === BasicCardName.WINE) delta += 7
        if (card.name === BasicCardName.PEACH) delta += 3
    }
    // 龙魂：四花色分别可当桃/闪/杀/无懈，非基本牌也变成了响应资源。
    if (has('shenzhaoyun_longhun') && card.category !== CardCategory.BASIC) delta += 4
    // 火计/看破：红牌可当火攻，黑牌可当无懈；摸到的散牌不是废牌。
    if (has('wolong_huoji') && isRed(card) && card.category !== CardCategory.BASIC) delta += 4
    if (has('wolong_kanpo') && isBlackCard(card) && card.name !== TrickCardName.NEGATE) delta += 4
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
}

/** 公开威胁带来的额外保留价值：只作用于自己手里的牌 */
export function situationalKeepDelta(card: Card, sit: KeepSituation): number {
    let delta = 0
    if (sit.allyJudgeNeedsNegate && card.name === TrickCardName.NEGATE) delta += 12
    if (sit.qianxiPressure && isDodgeCard(card)) delta += 6
    return delta
}

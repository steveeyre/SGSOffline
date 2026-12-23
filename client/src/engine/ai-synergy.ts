/**
 * 武将技能与联动：把“这名武将能拿这张牌做什么”“失去牌/挨打会不会反而帮他””武将甲与武将乙组队发生意想不到的化学反应“”武将获得一个额外技能时与现有技能发生联动获取额外收益“
 * 变成可打分的修正，供出牌、给牌、选目标共用。按技能 id 判断，扩展武将时自动生效。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { getGeneralById } from './generals'
import { generalHasSkillMaybe } from './skill-state'
import { isSlashCard, isSlashName } from './card-utils'

import { synergyWeight } from './general-meta'
import { isLordRole } from './lord-role'

export type GeneralView = GameState['generals'][number]

/** 这张牌在这名角色手里的边际价值 0..3：能转化、能联动、能补缺口 */
export function cardFit(g: GeneralView | undefined, card: Card | undefined): number {
    if (!g || !card) return 0
    const has = (id: string) => generalHasSkillMaybe(g, id)
    const red = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    let fit = 0
    if (isSlashName(card.name)) {
        if (has('zhangfei_paoxiao') || has('guanyu_wusheng') || has('lvbu_wushuang') ||
            has('machao_tieqi') || has('machao_jie_tieqi') || has('machao_mou_tieqi') || has('xuchu_jie_luoyi') ||
            has('dianwei_jie_qiangxi') || has('fuwan_moukui')) fit += 2
    }
    if (card.name === BasicCardName.DODGE) {
        if (has('zhaoyun_longdan') || has('zhenji_qingguo') || has('xiaoqiao_hongyan')) fit += 2
    }
    if (red && (has('guanyu_wusheng') || has('huatuo_jijiu'))) fit += 1
    if (!red && has('zhenji_qingguo')) fit += 1
    if (card.category === CardCategory.TRICK) {
        if (has('huangyueying_jizhi') || has('xunyou_qice')) fit += 1
        if (card.name === TrickCardName.NEGATE && has('zhugeliang_kongcheng')) fit += 1
    }
    if (card.category === CardCategory.EQUIPMENT) {
        if (has('sunshangxiang_xiaoji') || has('sunshangxiang_jie_xiaoji')
            || has('lingtong_xuanfeng') || has('caifuren_xianzhou')) fit += 1
    }
    if (card.name === BasicCardName.PEACH) fit += 1
    return Math.min(3, fit)
}

/**
 * 花色偏好（学自 QSanguosha 的 suit_value）：某些武将留住特定花色更有价值，
 * 弃牌与给牌时把这一点算进保留价值。
 */
export function suitAffinity(g: GeneralView | undefined, card: Card): number {
    if (!g) return 0
    const has = (id: string) => generalHasSkillMaybe(g, id)
    const suit = card.suit
    const red = suit === CardSuit.HEART || suit === CardSuit.DIAMOND
    const black = suit === CardSuit.SPADE || suit === CardSuit.CLUB
    let bonus = 0
    if (red && has('huatuo_jijiu')) bonus += 8
    if (black && has('zhenji_qingguo')) {
        bonus += 6
        // 倾国：黑锦囊/黑装备留着既能当闪，也是未来可能的转化燃料（黑杀另有杀+闪双用）
        if (card.category !== CardCategory.BASIC) bonus += 4
    }
    if (black && (has('zhangjiao_guidao') || has('zhangjiao_leiji'))) bonus += 6
    if (has('zhaoyun_shen_longhun') && (suit === CardSuit.HEART || suit === CardSuit.CLUB || suit === CardSuit.SPADE)) bonus += 4
    if (black && has('ganning_qixi')) bonus += 3
    if (red && has('guanyu_wusheng')) bonus += 3
    return bonus
}

/** 失去牌 / 失去装备时的联动收益 0..3 */
export function lossBenefit(g: GeneralView | undefined): number {
    if (!g) return 0
    const has = (id: string) => generalHasSkillMaybe(g, id)
    let value = 0
    if (has('lingtong_xuanfeng')) value += 3
    if (has('sunshangxiang_xiaoji') || has('sunshangxiang_jie_xiaoji')) value += 3
    if (has('luxun_jie_lianying')) value += 2
    if (has('dengai_tuntian')) value += 2
    return Math.min(3, value)
}

/** 打他反而给他收益（卖血 / 反击），非致死时压低目标优先级 */
export function damageBackfire(g: GeneralView | undefined): number {
    if (!g) return 0
    const has = (id: string) => generalHasSkillMaybe(g, id)
    let backfire = 0
    if (has('guojia_yiji') || has('guojia_jie_yiji')) backfire += 10
    if (has('caocao_jianxiong') || has('caocao_jie_jianxiong')) backfire += 8
    if (has('simayi_fankui')) backfire += 8
    if (has('xiahoudun_ganglie') || has('xiahoudun_jing_ganglie')) backfire += 10
    if (has('sunce_jiang') || has('sunce_jie_jiang')) backfire += 4
    return backfire
}

/** 给牌对象：牌型匹配 × 配合权重 × 手牌缺口 */
export function bestGiftTarget(
    allies: { g: GeneralView; index: number }[],
    card: Card | undefined,
    giverId: string,
) {
    const value = (a: { g: GeneralView; index: number }) =>
        (card ? cardFit(a.g, card) * 3 : lossBenefit(a.g) * 2) +
        synergyWeight(giverId, a.g.generalId) +
        (a.g.hand.length === 0 ? 4 : 0) - a.g.hand.length * 0.5
    return [...allies].sort((a, b) => value(b) - value(a) || a.index - b.index)[0]
}

/**
 * 一名队友对“这张牌（或任意一张牌）”的需求分。
 * 除了手牌缺口，还看体力、主帅身份、缺哪个装备位，以及空城这类“给牌反而害他”的技能。
 */
export function cardNeedScore(g: GeneralView | undefined, card?: Card): number {
    if (!g?.alive) return -100
    const has = (id: string) => generalHasSkillMaybe(g, id)
    // 空城：手里有牌才安全；给他一张牌等于亲手拆掉防线
    if (has('zhugeliang_kongcheng') && g.hand.length === 0) return -80

    let need = (isLordRole(g.seatRole) ? 12 : 0)
        + Math.max(0, 3 - g.hand.length) * 6
        + Math.max(0, g.maxHp - g.hp) * 4
        + cardFit(g, card) * 3
    if (!card) return need

    const red = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) {
        if (g.hp <= 2) need += 20
        if (g.hp <= 1) need += 10
    }
    if (card.name === BasicCardName.DODGE) {
        if (g.hp <= 2) need += 10
        if (g.hand.length === 0) need += 8
        if (has('zhaoyun_longdan') || has('zhenji_qingguo') || has('xiaoqiao_hongyan')) need += 5
    }
    if (isSlashName(card.name)) {
        if (g.hand.length === 0) need += 6
        if (has('zhangfei_paoxiao') || has('lvbu_wushuang') || has('machao_tieqi')
            || has('machao_jie_tieqi') || has('machao_mou_tieqi')) need += 5
    }
    if (card.category === CardCategory.EQUIPMENT) {
        const slot = card.equipSlot
        // 枭姬（孙尚香/界孙尚香）：拿到较多装备可爆发——换掉旧装备也会失去装备区的牌触发摸两张，
        // 所以同栏已有装备时反而不是减分项。
        if (has('sunshangxiang_xiaoji') || has('sunshangxiang_jie_xiaoji')) {
            need += slot ? (g.equip[slot] ? 12 : 10) : 10
        } else if (slot) {
            need += g.equip[slot] ? -6 : 10
        }
        if (card.name === EquipmentCardName.CROSSBOW
            && g.hand.filter(isSlashCard).length >= 2) need += 12
        if (card.equipSlot === 'armor' && g.hp <= 2) need += 10
        if (card.equipSlot === 'plus_horse' && g.hp <= 2) need += 8
        if (card.equipSlot === 'minus_horse' && !g.equip.weapon) need += 6
    }
    // 集智（黄月英）：锦囊直接换来摸牌，锦囊越多越能爆发（五谷选牌 / 队友给牌都应偏好锦囊）
    if (card.category === CardCategory.TRICK
        && (has('huangyueying_jizhi') || has('huangyueying_jie_jizhi') || has('simayi_shen_jizhi'))) {
        need += 8
    }
    if (red && has('huatuo_jijiu')) need += 8
    need += Math.min(6, suitAffinity(g, card) / 2)
    return need
}

/** 与 bestGiftTarget 同样的接口，但按“队友真正缺什么”排序；牌给不出去时返回 undefined */
export function bestGiftTargetByNeed(
    allies: { g: GeneralView; index: number }[],
    card: Card | undefined,
    giverId: string,
) {
    const value = (a: { g: GeneralView; index: number }) =>
        cardNeedScore(a.g, card) +
        synergyWeight(giverId, a.g.generalId) +
        (a.g.hand.length === 0 ? 4 : 0) - a.g.hand.length * 0.5
    const best = [...allies].sort((a, b) => value(b) - value(a) || a.index - b.index)[0]
    return best && value(best) > -50 ? best : undefined
}

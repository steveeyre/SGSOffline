/**
 * 乐綝【共护】/ 张虎【同援】的纯状态判据（不依赖结算层，避免与卡牌结算互相 import）。
 */
import { CardSuit, type Card, type GeneralInstance } from 'sgsoffline-shared'

export const LECHEN_PORUI = 'lechen_porui'
export const LECHEN_GONGHU = 'lechen_gonghu'
export const ZHANGHU_CUIJIAN = 'zhanghu_cuijian'
export const ZHANGHU_TONGYUAN = 'zhanghu_tongyuan'

export function isRedSuit(suit: CardSuit | undefined): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

export function isRedCard(card: Card): boolean {
    return isRedSuit(card.suit)
}

/** 共护双效果均已触发：红基本不能被响应、红普通锦囊可额外指定一个目标 */
export function lechenGonghuEmpowered(g: GeneralInstance): boolean {
    return g.lechenGonghuBasicDone === true && g.lechenGonghuDamageDone === true
}

/** 同援双效果均已触发：红普通锦囊不能被响应、红基本可额外指定一个目标 */
export function zhanghuTongyuanEmpowered(g: GeneralInstance): boolean {
    return g.zhanghuTongyuanTrickDone === true && g.zhanghuTongyuanBasicDone === true
}
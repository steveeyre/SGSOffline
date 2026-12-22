/**
 * 【影】牌与暴喝响应记账。
 * 影：无效果的牌，属于基本牌，花色均为 ♠A；只能从游戏外获得，且游戏外无限量供应；
 * 进入弃牌堆后销毁（由 skill-core.ts 的 syncCardState 统一清理）。
 */
import { BasicCardName, CardCategory, CardSuit, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'

let shadowSeq = 0

export function createShadowCard(): Card {
    shadowSeq += 1
    return {
        id: `shadow_${stateSerial()}_${shadowSeq}`,
        suit: CardSuit.SPADE,
        value: 1,
        category: CardCategory.BASIC,
        name: BasicCardName.SHADOW,
        isShadow: true,
    }
}

let serialCounter = 0
function stateSerial(): number {
    serialCounter += 1
    return serialCounter
}

export function gainShadowCards(state: GameState, general: GeneralInstance, count: number): Card[] {
    if (count <= 0) return []
    const cards = Array.from({ length: count }, () => createShadowCard())
    general.hand.push(...cards)
    addLog(state, `【${getGeneralName(general)}】获得${count}张【影】`)
    return cards
}

/** 暴喝：记录某张【杀】已被响应（闪避）的目标下标，用于对其余目标加伤 */
const baoheDodged = new Map<string, number[]>()

export function noteBaoheSlashDodged(cardId: string, targetIdx: number): void {
    const arr = baoheDodged.get(cardId) ?? []
    if (!arr.includes(targetIdx)) arr.push(targetIdx)
    baoheDodged.set(cardId, arr)
}

/** 此【杀】对其他目标是否因某目标响应过而 +1 伤害 */
export function baoheBonusAgainst(cardId: string, targetIdx: number): boolean {
    const arr = baoheDodged.get(cardId)
    if (!arr || arr.length === 0) return false
    return arr.some(idx => idx !== targetIdx)
}

export function clearBaoheCard(cardId: string): void {
    baoheDodged.delete(cardId)
}
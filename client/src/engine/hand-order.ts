/**
 * 手牌顺序：玩家在界面上拖动手牌整理顺序时同步回引擎。
 *
 * 引擎的手牌数组顺序是「最中间的牌」等按位取牌的口径（联诛），
 * 所以界面拖动不能只改客户端展示快照，必须把新顺序写回引擎。
 * 联诛（吴匡）发动的本回合内禁止整理手牌，这里做同一道校验。
 */
import { GameState } from 'sgsoffline-shared'

export function reorderGeneralHand(
    state: GameState,
    generalIndex: number,
    cardIds: string[],
): { error: string } | void {
    const general = state.generals[generalIndex]
    if (!general) return { error: '目标武将不存在' }
    if (general.wukuangTurn !== undefined && general.wukuangTurn === (state.turnSerial ?? 0)) {
        return { error: '联诛：本回合无法整理手牌' }
    }
    const current = general.hand.map(c => c.id)
    if (cardIds.length !== current.length
        || new Set(cardIds).size !== current.length
        || !cardIds.every(id => current.includes(id))) {
        return { error: '手牌顺序无效' }
    }
    const byId = new Map(general.hand.map(c => [c.id, c]))
    const ordered = cardIds.map(id => byId.get(id)!)
    general.hand.splice(0, general.hand.length, ...ordered)
}
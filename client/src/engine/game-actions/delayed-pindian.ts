import { enterDiscardPile } from './card-loss-hooks'
/**
 * 延时拼点（拼点的子类）。
 *
 * 与普通拼点的差别只有结算时机：双方照样各选一张牌，但选完不比较、不公布，
 * 两张牌从游戏里移出（扣置在 state.delayedPindians），等到技能给出公开条件时再比较。
 * 回合结束时仍未公开的，在 finishTurnMeta 里移回弃牌堆，并且不再执行拼点后续。
 *
 * 依赖方向：本文件只依赖 pindian 的选牌流程与状态记账，不 import index.ts；
 * 各技能的后续结算通过 registerDelayedPindian 注册，避免这里反向引用技能模块。
 */
import { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addFx, addLog } from '../game-state'
import { getGeneralName } from '../generals'

export type { DelayedPindianEntry, DelayedPindianHandler } from './delayed-pindian-hooks'
export { registerDelayedPindian } from './delayed-pindian-hooks'
import { getDelayedPindianHandler, type DelayedPindianEntry } from './delayed-pindian-hooks'

/** 拼点牌点数（含技能给发起人的加成） */
function pindianValue(entry: DelayedPindianEntry, card: Card): number {
    const bonus = (entry.extra?.initiatorValueBonus as number | undefined) ?? 0
    const isInitiatorCard = card.id === entry.initiatorCard.id
    return (card.value ?? 0) + (isInitiatorCard ? bonus : 0)
}

/**
 * 公开结果并执行后续。
 * @param opponentIndex 只公开与这名角色之间的那一次（同一技能可能有多次延时拼点）
 * @returns 发起人是否赢；没有可公开的记录时返回 undefined
 */
export function revealDelayedPindian(
    state: GameState,
    skillId: string,
    opponentIndex?: number,
): boolean | undefined {
    const list = state.delayedPindians ?? []
    const idx = list.findIndex(e => e.skillId === skillId
        && (opponentIndex === undefined || e.opponentIndex === opponentIndex))
    if (idx < 0) return undefined
    const entry = list[idx]
    state.delayedPindians = list.filter((_, i) => i !== idx)
    const iVal = pindianValue(entry, entry.initiatorCard)
    const oVal = pindianValue(entry, entry.opponentCard)
    const won = iVal > oVal
    const iName = getGeneralName(state.generals[entry.initiatorIndex])
    const oName = getGeneralName(state.generals[entry.opponentIndex])
    addLog(state, `【${entry.skillName}】公开拼点：${iName}（${iVal}）对【${oName}】（${oVal}），`
        + `${won ? `${iName}赢` : `${iName}没赢`}`)
    addFx(state, {
        kind: 'pindian',
        actor: entry.initiatorIndex,
        targets: [entry.opponentIndex],
        pindianValues: [iVal, oVal],
        pindianWon: won,
    })
    getDelayedPindianHandler(skillId)?.(state, entry, won)
    return won
}

/** 回合结束：仍未公开的延时拼点作废，拼点牌移回弃牌堆 */
export function expireDelayedPindians(state: GameState): void {
    const list = state.delayedPindians ?? []
    if (list.length === 0) return
    state.delayedPindians = []
    for (const entry of list) {
        enterDiscardPile(state, entry.initiatorCard, entry.opponentCard)
        addLog(state, `【${entry.skillName}】回合结束仍未公开拼点结果，拼点牌移回弃牌堆，不再执行后续`)
    }
}

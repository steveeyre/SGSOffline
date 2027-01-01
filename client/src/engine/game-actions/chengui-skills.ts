/**
 * 陈珪 · 营图（交出牌 → 若为装备则接收者直接使用）。
 *
 * 原在 `index.ts`：`continueYingtuGive` 被响应链的 Deps 注入，`giveYingtuCard` 与它的登记写在下面。
 * 搬来后 `continueYingtuGive` 由 index 从这里取，登记随包走。见 docs/archive/log/2026-12-09-index-wiring.md §15。
 */
import { Card, CardCategory, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { skillPendingCtx } from '../pending-context'
import { detachCardFromHandOrEquip } from './base'
import { handleEquipCard } from './card-play'
import { askPickCard } from './skill-primitives'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'

export function continueYingtuGive(state: GameState, chen: GeneralInstance, recipientIdx: number): void {
    const recipient = state.generals[recipientIdx]
    if (!recipient?.alive) return
    const pool = [
        ...chen.hand.map(c => c.id),
        ...Object.values(chen.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (pool.length === 0) return
    askPickCard(state, chen, 'chengui_yingtu_give', '营图',
        `交给【${getGeneralName(recipient)}】一张牌`,
        { count: 1, mode: 'give', candidateCardIds: pool, extra: { chengui_yingtu_recipientIndex: recipientIdx, allowEquip: true, exactCount: true } })
}

const giveYingtuCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'chengui_yingtu')
    const recipientIdx = ctx.chengui_yingtu_recipientIndex
    const recipient = recipientIdx === undefined ? undefined : state.generals[recipientIdx]
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    if (action === 'decline' || !recipient?.alive) return
    const id = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    if (!id || id === 'decline') return
    const detached = detachCardFromHandOrEquip(state, general, id)
    if ('error' in detached) return
    recipient.hand.push(detached)
    addLog(state, `【${getGeneralName(general)}】【营图】将${cardFullName(detached)}交给【${getGeneralName(recipient)}】`)
    if (detached.category === CardCategory.EQUIPMENT) {
        const equipIdx = recipient.hand.indexOf(detached)
        if (equipIdx >= 0) {
            addLog(state, `【${getGeneralName(recipient)}】【营图】使用${cardFullName(detached)}`)
            handleEquipCard(state, recipient, detached, equipIdx)
        }
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chengui_yingtu_give', giveYingtuCard)

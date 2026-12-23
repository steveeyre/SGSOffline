/**
 * 孙鲁育 · 穆穆（弃置一名角色的区域牌）。
 *
 * 2026-12-09 从 `game-actions/index.ts` 迁出：登记与处理器同处一文件。
 * 走 `skill-primitives` 取区域牌，避免经 `skill-asks`（它会连成 包 → skill-asks → index 的环）。
 */
import { ResponseType } from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponseMatched, ResponseHandler } from '../skill-registry'
import { takeCardFromArea } from './skill-primitives'

const sunluyuMumuMatched: ResponseHandler = (state, general, pending, data) => {
    const action = data.action as string | undefined
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const ownerIdx = ctx.areaOwnerIndex as number
    const owner = state.generals[ownerIdx]
    if (!owner || cardIds.length === 0) return
    const taken = takeCardFromArea(state, owner, cardIds[0])
    if (!taken) return
    addLog(state, `【${getGeneralName(general)}】【穆穆】弃置【${getGeneralName(owner)}】的${cardFullName(taken)}`)
    return
}

registerSkillResponseMatched(ResponseType.SKILL_PICK_CARD, 'sunluyu_mumu',
    (pending) => skillPendingCtx(pending, 'sunluyu_mumu').sunluyu_mumu_mode === 'discard',
    sunluyuMumuMatched)

import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillQianxiPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIANXI_PICK)) return null
    const canDecline = contextCanDecline(pendingCtx(dock.pendingResponse))
    return (
    <>
        <span className="skill-confirm-label">
            潜袭：选择1张手牌展示（已选{dock.selectedCardIds.length}张）
        </span>
        <button className="btn btn-skill" disabled={dock.selectedCardIds.length !== 1}
            onClick={() => dock.handleRespond(undefined, { cardIds: dock.selectedCardIds.slice(0, 1) })}>展示</button>
        {canDecline && (
            <button className="btn" onClick={() => dock.handleRespond(undefined, { cardId: 'decline' })}>放弃</button>
        )}
    </>
    )
}
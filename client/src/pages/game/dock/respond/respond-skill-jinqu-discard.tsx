import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 进趋：选择弃置的手牌 */
export function RespondSkillJinquDiscardBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_JINQU_DISCARD)) return null
    const count = Math.max(0, pendingCtx(dock.pendingResponse).discardCount ?? 0)
    return (
    <>
        <span className="skill-confirm-label">
            进趋：选择 {count} 张手牌弃置（已选 {dock.selectedCardIds.length}/{count}）
        </span>
        <button className="btn btn-skill" disabled={dock.selectedCardIds.length !== count}
            onClick={() => dock.handleRespond(undefined, { cardIds: dock.selectedCardIds })}>确认弃牌</button>
    </>
    )
}
import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillGanglieChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_GANGLIE_CHOICE)) return null
    return (
    <>
    <span className="skill-confirm-label">刚烈发动，选择：</span>
    <button className="btn btn-skill" disabled={dock.selectedCardIds.length < 2}
        onClick={() => dock.handleRespond(undefined, { action: 'discard', cardIds: dock.selectedCardIds.slice(0, 2) })}>
        弃2张牌
    </button>
    <button className="btn btn-danger"
        onClick={() => dock.handleRespond(undefined, { action: 'damage' })}>受1伤</button>
    </>
    )
}
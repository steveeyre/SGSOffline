import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
/** 从 GamePage 的 action-dock 搬出。 说盟：选择拼点手牌 */
export function RespondSkillShuomengCardBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_SHUOMENG_CARD)) return null
    return (
    <>
    <span className="skill-confirm-label">说盟：选择一张手牌拼点（点击手牌后确认）</span>
    <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
        onClick={() => dock.handleRespond(dock.selectedCardIds[0])}>确认拼点</button>
    </>
    )
}
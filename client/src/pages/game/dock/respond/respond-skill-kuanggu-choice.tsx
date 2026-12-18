import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
/** 狂骨：回复体力或摸牌 */
export function RespondSkillKuangguChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_KUANGGU_CHOICE)) return null
    return (
    <>
        <span className="skill-confirm-label">狂骨：选择一项</span>
        <button className="btn btn-skill" onClick={() => emit.respond({ action: 'heal' })}>回复1点体力</button>
        <button className="btn btn-skill" onClick={() => emit.respond({ action: 'draw' })}>摸一张牌</button>
        <button className="btn" onClick={() => emit.respond({ action: 'decline' })}>放弃</button>
    </>
    )
}
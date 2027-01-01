import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
/** 狂骨：回复体力或摸牌 */
export function RespondSkillKuangguChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_KUANGGU_CHOICE)) return null
    const canDecline = contextCanDecline(pendingCtx(dock.pendingResponse))
    return (
    <>
        <span className="skill-confirm-label">狂骨：选择一项</span>
        <button className="btn btn-skill" onClick={() => emit.respond({ action: 'heal' })}>回复1点体力</button>
        <button className="btn btn-skill" onClick={() => emit.respond({ action: 'draw' })}>摸一张牌</button>
        {canDecline && (
            <button className="btn" onClick={() => emit.respond({ action: 'decline' })}>放弃</button>
        )}
    </>
    )
}
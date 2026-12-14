import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 突袭：选角色 */
export function RespondSkillTuxiChooseBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_TUXI_CHOOSE)) return null
    const remaining = pendingCtx(dock.pendingResponse).remainingPicks ?? 2
    return (
    <>
        <span className="skill-confirm-label">
            突袭：选择至多{remaining}名有手牌的角色（已选{dock.selectedTargets.length}名）
        </span>
        {dock.selectedTargets.length > 0 && (
            <button className="btn btn-skill"
                onClick={() => emit.respond({ targetIndices: dock.selectedTargets })}>
                确认突袭（{dock.selectedTargets.length}名）
            </button>
        )}
        <button className="btn" onClick={() => dock.handleRespond(undefined)}>结束突袭</button>
    </>
    )
}
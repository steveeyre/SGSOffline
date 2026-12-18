import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 奇谋：选择失去的体力数 */
export function RespondSkillQimouHpBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIMOU_HP)) return null
    const maxLoss = pendingCtx(dock.pendingResponse).weiyan_qimou_maxHpLoss as number ?? 1
    return (
    <>
        <span className="skill-confirm-label">奇谋：选择失去的体力数</span>
        {Array.from({ length: maxLoss }, (_, i) => i + 1).map(x => (
            <button key={x} className="btn btn-skill" onClick={() => emit.respond({ amount: x })}>
                失去{x}点（距离-{x}，杀上限+{x}）
            </button>
        ))}
    </>
    )
}
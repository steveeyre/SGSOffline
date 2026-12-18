import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 潜龙③：选择失去的“决”数 */
export function RespondSkillQianlongJueBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIANLONG_JUE)) return null
    const maxJue = pendingCtx(dock.pendingResponse).caomao_qianlong_jueMax as number ?? 1
    return (
    <>
        <span className="skill-confirm-label">潜龙：选择失去的“决”数</span>
        {Array.from({ length: maxJue }, (_, i) => i + 1).map(x => (
            <button key={x} className="btn btn-skill" onClick={() => emit.respond({ amount: x })}>
                失去{x}个（摸{Math.floor(x / 2)}张）
            </button>
        ))}
    </>
    )
}
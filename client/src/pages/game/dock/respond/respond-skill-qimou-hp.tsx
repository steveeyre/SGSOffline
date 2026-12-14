import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 奇谋：选择失去的体力数 */
export function RespondSkillQimouHpBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIMOU_HP)) return null
    const maxLoss = pendingCtx(dock.pendingResponse).weiyan_qimou_maxHpLoss as number ?? 1
    return (
    <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ffa07a' }}>奇谋 — 选择失去的体力数</div>
        {Array.from({ length: maxLoss }, (_, i) => i + 1).map(x => (
            <button key={x} className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                onClick={() => emit.respond({ amount: x })}>
                失去{x}点（距离-{x}，杀上限+{x}）
            </button>
        ))}
    </div>
    )
}
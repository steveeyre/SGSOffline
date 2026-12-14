import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 潜龙③：选择失去的“决”数 */
export function RespondSkillQianlongJueBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIANLONG_JUE)) return null
    const maxJue = pendingCtx(dock.pendingResponse).caomao_qianlong_jueMax as number ?? 1
    return (
    <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ffa07a' }}>潜龙 — 选择失去的“决”数</div>
        {Array.from({ length: maxJue }, (_, i) => i + 1).map(x => (
            <button key={x} className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                onClick={() => emit.respond({ amount: x })}>
                失去{x}个（摸{Math.floor(x / 2)}张）
            </button>
        ))}
    </div>
    )
}
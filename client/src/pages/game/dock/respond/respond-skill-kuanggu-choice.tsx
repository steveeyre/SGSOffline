import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
/** 从 GamePage 的 action-dock 搬出。 狂骨：回复体力或摸牌 */
export function RespondSkillKuangguChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_KUANGGU_CHOICE)) return null
    return (
    <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
    <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#7fffd4' }}>狂骨 — 选择一项</div>
    <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
        onClick={() => emit.respond({ action: 'heal' })}>回复1点体力</button>
    <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
        onClick={() => emit.respond({ action: 'draw' })}>摸一张牌</button>
    <button className="btn" style={{ margin: '2px', fontSize: '12px' }}
        onClick={() => emit.respond({ action: 'decline' })}>放弃</button>
    </div>
    )
}
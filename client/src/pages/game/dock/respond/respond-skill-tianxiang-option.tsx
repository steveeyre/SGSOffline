import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 天香：选择后续效果 */
export function RespondSkillTianxiangOptionBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_TIANXIANG_OPTION)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const chosen = dock.generals[ctx.chosenIndex as number]
    const chosenName = chosen ? (GENERAL_NAMES[chosen.generalId] ?? chosen.generalId) : '目标'
    return (
    <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ff69b4' }}>天香 — 对{chosenName}选择后续效果</div>
        <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
            onClick={() => emit.respond({ action: 'damage' })}>
            受到伤害来源的1点伤害，然后摸X张牌
        </button>
        <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
            onClick={() => emit.respond({ action: 'lose' })}>
            失去1点体力，然后获得该牌
        </button>
    </div>
    )
}
import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 英魂：选目标+模式 */
export function RespondSkillYinghunChooseBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_YINGHUN_CHOOSE)) return null
    const ctx = pendingCtx(dock.pendingResponse!)
    // X 可以是 0（界孙坚满血）：`|| 1` 会把「摸0弃1」显示成「摸1弃1」
    const lostHp = ctx.sunjian_yinghun_lostHp ?? 0
    const others = dock.generals.filter((g, idx) => g.alive && idx !== dock.pendingResponse!.targetGeneralIndex)
    const picked = dock.yinghunTarget !== null ? dock.generals[dock.yinghunTarget] : undefined
    const pickedName = picked ? (GENERAL_NAMES[picked.generalId] ?? picked.generalId) : ''
    const finish = (action: 'modeA' | 'modeB' | 'skip', targetIndex?: number) => {
    dock.setYinghunTarget(null)
    emit.respond({ action, ...(targetIndex !== undefined ? { targetIndex } : {}) })
    }
    return (
    <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ffd700' }}>
            英魂 — 已损失体力 X={lostHp}
        </div>
        {dock.yinghunTarget === null ? (
            <>
                <div style={{ color: '#eee', marginBottom: '6px', fontSize: '12px' }}>
                    第一步：选择一名其他角色
                </div>
                {others.map(g => {
                    const gIdx = dock.generals.indexOf(g)
                    return (
                        <button key={gIdx} className="btn btn-skill"
                            style={{ margin: '2px', fontSize: '12px' }}
                            onClick={() => dock.setYinghunTarget(gIdx)}>
                            {GENERAL_NAMES[g.generalId] ?? g.generalId}
                        </button>
                    )
                })}
            </>
        ) : (
            <>
                <div style={{ color: '#eee', marginBottom: '6px', fontSize: '12px' }}>
                    第二步：选择【{pickedName}】执行的效果
                </div>
                <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                    onClick={() => finish('modeA', dock.yinghunTarget ?? undefined)}>
                    令其摸{lostHp}张，然后弃1张
                </button>
                <button className="btn btn-secondary" style={{ margin: '2px', fontSize: '12px' }}
                    onClick={() => finish('modeB', dock.yinghunTarget ?? undefined)}>
                    令其摸1张，然后弃{lostHp}张
                </button>
                <button className="btn" style={{ margin: '2px', fontSize: '12px' }}
                    onClick={() => dock.setYinghunTarget(null)}>返回</button>
            </>
        )}
        <button className="btn" style={{ marginTop: '6px' }}
            onClick={() => finish('skip')}>放弃</button>
    </div>
    )
}
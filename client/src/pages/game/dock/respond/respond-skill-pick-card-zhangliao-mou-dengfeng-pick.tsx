import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { cardNameOf } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 登锋（谋张辽）：选择目标装备区里至多两张牌，令其获得之 */
export function RespondSkillPickCardZhangliaoMouDengfengPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'zhangliao_mou_dengfeng_pick')) return null
    const dctx = pendingCtx(dock.pendingResponse)
    const dTargetIdx = dctx.zhangliao_mou_dengfeng_targetIndex as number | undefined
    const dTarget = dTargetIdx === undefined ? undefined : dock.gameState.generals[dTargetIdx]
    const ids = (dctx.candidateCardIds ?? []) as string[]
    const choices = (dTarget ? (Object.values(dTarget.equip ?? {}).filter(Boolean) as Card[]) : [])
    .filter(c => ids.includes(c.id))
    const max = Math.max(1, Number(dctx.count ?? 1))
    const toggle = (id: string) => dock.setDengfengPicked(prev => prev.includes(id)
    ? prev.filter(x => x !== id)
    : (prev.length >= max ? prev : [...prev, id]))
    return (
    <>
        <span className="skill-confirm-label">
            登锋：选择【{dTarget ? (GENERAL_NAMES[dTarget.generalId] ?? dTarget.generalId) : '?'}】装备区里至多 {max} 张牌，令其获得之（已选 {dock.dengfengPicked.length} 张）
        </span>
        {choices.map((card: Card) => (
            <button key={card.id}
                className={`btn ${dock.dengfengPicked.includes(card.id) ? 'btn-skill' : 'btn-secondary'}`}
                style={{ margin: '2px', fontSize: '12px' }}
                onClick={() => toggle(card.id)}>
                {cardNameOf(card.name)}
            </button>
        ))}
        <button className="btn btn-skill" disabled={dock.dengfengPicked.length === 0}
            onClick={() => {
                dock.handleRespond(undefined, { cardIds: dock.dengfengPicked.slice(0, max) })
                dock.setDengfengPicked([])
            }}>确认</button>
        <button className="btn" onClick={() => {
            dock.setDengfengPicked([])
            dock.handleRespond(undefined, { action: 'decline' })
        }}>放弃</button>
    </>
    )
}
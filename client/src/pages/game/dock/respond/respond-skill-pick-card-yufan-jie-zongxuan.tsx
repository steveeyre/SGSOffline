import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 纵玄（界虞翻）：把因弃置进入弃牌堆的牌置于牌堆顶——候选铺在中央面板，可多选，确认/放弃在底栏 */
export function RespondSkillPickCardYufanJieZongxuanBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(dock.pendingResponse).skillId ?? ''))) return null
    const zctx = pendingCtx(dock.pendingResponse)
    const ids: string[] = zctx.candidateCardIds ?? []
    const choices = dock.discardPile.filter((c: Card) => ids.includes(c.id))
    const toggle = (id: string) => dock.setZongxuanPicked((prev) => prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id])
    return (
        <>
            <span className="skill-confirm-label">
                纵玄：选择置于牌堆顶的牌（已选 {dock.zongxuanPicked.length} 张）
            </span>
            <button className="btn btn-skill" disabled={dock.zongxuanPicked.length === 0}
                onClick={() => {
                    dock.handleRespond(undefined, { cardIds: dock.zongxuanPicked })
                    dock.setZongxuanPicked([])
                }}>
                置于牌堆顶
            </button>
            {contextCanDecline(zctx) && (
                <button className="btn" onClick={() => {
                    dock.setZongxuanPicked([])
                    dock.handleRespond(undefined, { action: 'decline' })
                }}>放弃</button>
            )}
            <CardPickPanel title="纵玄：选择置于牌堆顶的牌" hint={`已选 ${dock.zongxuanPicked.length} 张`}>
                {choices.map((card: Card) => (
                    <CardPickFace key={card.id} card={card}
                        selected={dock.zongxuanPicked.includes(card.id)}
                        onClick={() => toggle(card.id)} />
                ))}
            </CardPickPanel>
        </>
    )
}
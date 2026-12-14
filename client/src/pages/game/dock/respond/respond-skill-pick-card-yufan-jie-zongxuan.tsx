import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 通用：选择自己的一张牌   纵玄（界虞翻）：把因弃置进入弃牌堆的牌置于牌堆顶 */
export function RespondSkillPickCardYufanJieZongxuanBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(dock.pendingResponse).skillId ?? ''))) return null
    const ids: string[] = pendingCtx(dock.pendingResponse).candidateCardIds ?? []
    const choices = dock.discardPile.filter((c: Card) => ids.includes(c.id))
    const toggle = (id: string) => dock.setZongxuanPicked((prev) => prev.includes(id)
    ? prev.filter((x) => x !== id)
    : [...prev, id])
    return (
    <>
        <span className="skill-confirm-label">
            纵玄：选择置于牌堆顶的牌（已选 {dock.zongxuanPicked.length} 张）
        </span>
        {choices.map((card: Card) => (
            <button key={card.id}
                className={`btn ${dock.zongxuanPicked.includes(card.id) ? 'btn-skill' : 'btn-secondary'}`}
                style={{ margin: '2px', fontSize: '12px' }}
                onClick={() => toggle(card.id)}>
                {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
            </button>
        ))}
        <button className="btn btn-skill" disabled={dock.zongxuanPicked.length === 0}
            onClick={() => {
                dock.handleRespond(undefined, { cardIds: dock.zongxuanPicked })
                dock.setZongxuanPicked([])
            }}>
            置于牌堆顶
        </button>
        <button className="btn" onClick={() => {
            dock.setZongxuanPicked([])
            dock.handleRespond(undefined, { action: 'decline' })
        }}>放弃</button>
    </>
    )
}
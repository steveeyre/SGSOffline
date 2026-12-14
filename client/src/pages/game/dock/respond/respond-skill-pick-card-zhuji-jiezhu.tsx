import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 竭逐（朱绩）：弃置数量由「全场唯一手牌数」决定，弃哪几张由玩家选 */
export function RespondSkillPickCardZhujiJiezhuBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'zhuji_jiezhu')) return null
    const count = Math.max(0, Number(pendingCtx(dock.pendingResponse).count ?? 0))
    return (
    <>
        <span className="skill-confirm-label">
            竭逐：选择 {count} 张手牌弃置（已选 {dock.selectedCardIds.length}/{count}）
        </span>
        <button className="btn btn-skill" disabled={dock.selectedCardIds.length !== count}
            onClick={() => {
                dock.handleRespond(undefined, { cardIds: dock.selectedCardIds })
                dock.clearSelection()
            }}>
            确认弃牌
        </button>
    </>
    )
}
import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
/** 从 GamePage 的 action-dock 搬出。 通用：选择交给指定角色的手牌 */
export function RespondSkillGiveCardsBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_GIVE_CARDS)) return null
    const gctx = pendingCtx(dock.pendingResponse)
    const receiver = gctx?.toIndex !== undefined ? dock.generals[gctx.toIndex] : undefined
    const receiverName = receiver
    ? (GENERAL_NAMES[receiver.generalId] ?? receiver.generalId)
    : '目标'
    const need = Math.max(0, gctx?.count ?? 0)
    return (
    <>
        <span className="skill-confirm-label">
            {gctx?.skillName}：选择{need > 0 ? ` ${need} ` : '任意'}张牌交给【{receiverName}】（已选 {dock.selectedCardIds.length}）
        </span>
        <button className="btn btn-skill"
            disabled={dock.selectedCardIds.length === 0 || (need > 0 && dock.selectedCardIds.length !== need)}
            onClick={() => dock.handleRespond(undefined, { cardIds: dock.selectedCardIds })}>确认交牌</button>
        {contextCanDecline(gctx) && (
            <button className="btn"
                onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
        )}
    </>
    )
}
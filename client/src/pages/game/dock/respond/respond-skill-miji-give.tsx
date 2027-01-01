import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
/** 秘计：点武将卡选交牌对象 → 再选牌（选目标那一步统一走 board-target） */
export function RespondSkillMijiGiveBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_MIJI_GIVE)) return null
    const mctx = pendingCtx(dock.pendingResponse)
    if (mctx?.phase === 'target') {
        const prompt = boardTargetPromptOf(dock)
        return prompt ? <BoardTargetBar prompt={prompt} /> : null
    }
    const count = Math.max(0, mctx?.count ?? 0)
    const receiver = mctx?.wangyi_miji_receiverIndex !== undefined ? dock.generals[mctx.wangyi_miji_receiverIndex] : undefined
    const receiverName = receiver ? (GENERAL_NAMES[receiver.generalId] ?? receiver.generalId) : '目标'
    return (
    <>
        <span className="skill-confirm-label">
            秘计：选择 {count} 张手牌交给【{receiverName}】（已选 {dock.selectedCardIds.length}/{count}）
        </span>
        <button className="btn btn-skill" disabled={dock.selectedCardIds.length !== count}
            onClick={() => dock.handleRespond(undefined, { cardIds: dock.selectedCardIds })}>确认交牌</button>
        {contextCanDecline(mctx) && (
            <button className="btn" onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
        )}
    </>
    )
}

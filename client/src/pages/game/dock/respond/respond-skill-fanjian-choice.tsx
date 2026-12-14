import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillFanjianChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_FANJIAN_CHOICE)) return null
    const fjSuit = pendingCtx(dock.pendingResponse).zhouyu_fanjian_suit
    const fjTarget = dock.generals[dock.pendingResponse.targetGeneralIndex]
    const fjCount = fjTarget?.hand?.filter(c => c.suit === fjSuit).length ?? 0
    return (
    <>
        <span className="skill-confirm-label">
            反间：弃置所有{(fjSuit === 'heart' || fjSuit === 'diamond') ? '红桃/方块' : '黑桃/梅花'}
            同花色手牌（当前{fjCount}张，至少两张），或失去1点体力：
        </span>
        <button className="btn btn-skill" disabled={fjCount < 2}
            onClick={() => dock.handleRespond(undefined, { action: 'discard' })}>
            展示并弃同花色牌
        </button>
        <button className="btn btn-danger"
            onClick={() => dock.handleRespond(undefined, { action: 'loseHp' })}>失去1点体力</button>
    </>
    )
}
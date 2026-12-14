import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillFanjianSuitBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_FANJIAN_SUIT)) return null
    return (
    <>
    <span className="skill-confirm-label">猜花色：</span>
    <button className="btn btn-suit suit-spade" onClick={() => dock.handleRespond(undefined, { suit: 'spade' })}>♠</button>
    <button className="btn btn-suit suit-heart" onClick={() => dock.handleRespond(undefined, { suit: 'heart' })}>♥</button>
    <button className="btn btn-suit suit-club" onClick={() => dock.handleRespond(undefined, { suit: 'club' })}>♣</button>
    <button className="btn btn-suit suit-diamond" onClick={() => dock.handleRespond(undefined, { suit: 'diamond' })}>♦</button>
    </>
    )
}
import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
/** 从 GamePage 的 action-dock 搬出。 斗地主：存活农民的阵亡奖励二选一 */
export function RespondLandlordRewardBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.LANDLORD_REWARD)) return null
    return (
    <>
    <span className="skill-confirm-label">{dock.isPair ? '同阵营阵亡补偿：选择一项' : '农民阵亡奖励：选择一项'}</span>
    <button className="btn btn-skill"
        onClick={() => dock.handleRespond(undefined, { action: 'draw' })}>摸两张牌</button>
    <button className="btn btn-skill"
        onClick={() => dock.handleRespond(undefined, { action: 'recover' })}>回复1点体力</button>
    </>
    )
}
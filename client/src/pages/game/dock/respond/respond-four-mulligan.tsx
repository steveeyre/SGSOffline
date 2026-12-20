import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
/** 4v4：7/8 号位开局置换起始手牌，任意张（也可以不置换） */
export function RespondFourMulliganBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.FOUR_MULLIGAN)) return null
    const count = dock.selectedCardIds.length
    const description = String(dock.pendingResponse.context?.description ?? '可置换一次起始手牌')
    return (
    <>
    <span className="skill-confirm-label">
        {description}：已选 {count} 张
    </span>
    <button className="btn btn-primary" disabled={count === 0}
        onClick={() => dock.handleRespond(undefined, { action: 'mulligan', cardIds: dock.selectedCardIds })}>
        置换 {count} 张
    </button>
    <button className="btn"
        onClick={() => dock.handleRespond(undefined, { action: 'skip' })}>
        不置换
    </button>
    </>
    )
}

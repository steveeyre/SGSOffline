import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { getGeneralById } from '../../../../engine/generals'
import { hintProps } from '../hint-props'
/** 从 GamePage 的 action-dock 搬出。 无懈可击已迁移到独立面板   借刀杀人：出杀或交武器 */
export function RespondBorrowSwordResponseBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.BORROW_SWORD_RESPONSE)) return null
    return (
    <>
    <span className="skill-confirm-label">借刀杀人：出杀或交出武器</span>
    <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
        onClick={() => dock.handleRespond(dock.selectedCardIds[0])}>
        出杀
    </button>
    {(() => {
        const bg = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const hasXf = (getGeneralById(bg?.generalId ?? '')?.skills
            .some(s => s.id === 'pengyang_xiaofan') ?? false)
            && bg?.xiaofanDisabledTurn !== dock.gameState.turnSerial
        if (!hasXf) return null
        return (
            <button className="btn btn-skill"
                {...hintProps(dock, '观看牌堆底，取一张可用的【杀】')}
                onClick={() => dock.handleRespond(undefined, { action: 'xiaofan' })}>
                嚣翻（观看牌堆底取杀）
            </button>
        )
    })()}
    <button className="btn btn-secondary"
        onClick={() => dock.handleRespond(undefined)}>
        交出武器
    </button>
    </>
    )
}
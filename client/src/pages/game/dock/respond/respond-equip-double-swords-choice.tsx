import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
/** 从 GamePage 的 action-dock 搬出。 雌雄双股剑：目标选弃牌或让对方摸牌 */
export function RespondEquipDoubleSwordsChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE)) return null
    return (
    <>
    <span className="skill-confirm-label">雌雄双股剑：弃1张手牌或让对方摸1张牌</span>
    <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
        onClick={() => emit.respond({ cardId: dock.selectedCardIds[0], action: 'discard' })}>
        弃1手牌
    </button>
    <button className="btn btn-secondary"
        onClick={() => emit.respond({ action: 'draw' })}>
        让对方摸1牌
    </button>
    </>
    )
}
import type { DockCtx } from '../context'
import { PlayingCard } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { cardTooltipContent } from '../../../../components/Tooltip'
/** 从 GamePage 的 action-dock 搬出。 五谷丰登选牌 */
export function RespondHarvestPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.HARVEST_PICK)) return null
    return (
    <>
    <span className="skill-confirm-label">从五谷丰登中选一张牌：</span>
    <div className="harvest-pool">
        {(dock.gameState.harvestPool ?? []).map(card => (
            <PlayingCard key={card.id} card={card} selected={false}
                onClick={() => dock.handleRespond(card.id)}
                onTooltipEnter={(e) => { const c = cardTooltipContent(card.name); if (c) dock.tooltipEnter(e, c) }}
                onTooltipMove={dock.tooltipMove}
                onTooltipLeave={dock.tooltipLeave}
            />
        ))}
    </div>
    </>
    )
}
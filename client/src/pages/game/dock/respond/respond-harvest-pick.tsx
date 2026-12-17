import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { cardTooltipContent } from '../../../../components/Tooltip'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 五谷丰登：在中央牌面面板里点一张拿 */
export function RespondHarvestPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.HARVEST_PICK)) return null
    const pool = dock.gameState.harvestPool ?? []
    return (
        <CardPickPanel title="五谷丰登：选择一张牌" hint={`剩余 ${pool.length} 张`}>
            {pool.map(card => (
                <CardPickFace key={card.id} card={card}
                    onClick={() => dock.handleRespond(card.id)}
                    onTooltipEnter={(e) => { const c = cardTooltipContent(card.name); if (c) dock.tooltipEnter(e, c) }}
                    onTooltipMove={dock.tooltipMove}
                    onTooltipLeave={dock.tooltipLeave}
                />
            ))}
        </CardPickPanel>
    )
}
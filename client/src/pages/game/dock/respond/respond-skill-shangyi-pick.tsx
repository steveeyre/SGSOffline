import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 尚义：观看目标手牌并选一张获得——候选铺在中央牌面面板 */
export function RespondSkillShangyiPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_SHANGYI_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const cards = ctx.jiangqin_shangyi_cards ?? []
    return (
        <CardPickPanel title="尚义：选择获得目标的一张手牌">
            {cards.map((c) => (
                <CardPickFace key={c.id} card={c}
                    onClick={() => emit.respond({ cardId: c.id })} />
            ))}
        </CardPickPanel>
    )
}
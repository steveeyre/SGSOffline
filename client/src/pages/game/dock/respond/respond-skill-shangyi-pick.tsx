import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { cardNameOf } from '../../../../engine/card-utils'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 尚义：观看目标手牌并选一张获得 */
export function RespondSkillShangyiPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_SHANGYI_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const cards = ctx.jiangqin_shangyi_cards ?? []
    return (
    <>
        <span className="skill-confirm-label">尚义：选择获得目标的一张手牌</span>
        {cards.map((c) => (
            <button key={c.id} className="btn btn-skill"
                onClick={() => emit.respond({ cardId: c.id })}>
                {cardNameOf(c.name)}
            </button>
        ))}
    </>
    )
}
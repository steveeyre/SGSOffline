import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { pendingCtx } from '../../../../engine/pending-context'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 强识（界张松）：观看目标手牌后，在中央牌面面板里选其中一张展示 */
export function RespondSkillPickCardZhangsongQiangshiBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'zhangsong_qiangshi')) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const victim = dock.generals[ctx.zhangsong_qiangshi_victimIndex as number]
    const ids: string[] = ctx.candidateCardIds ?? []
    const shownCards = ((ctx.watchHandCards as Card[] | undefined) ?? victim?.hand ?? [])
        .filter((c: Card) => ids.length === 0 || ids.includes(c.id))
    const victimName = victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'
    return (
        <CardPickPanel title={`强识：观看【${victimName}】的手牌，选择其中一张展示`}>
            {shownCards.map((card: Card) => (
                <CardPickFace key={card.id} card={card}
                    onClick={() => dock.handleRespond(undefined, { cardIds: [card.id] })} />
            ))}
        </CardPickPanel>
    )
}
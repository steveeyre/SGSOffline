import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 强识（界张松）：观看手牌后展示其中一张 */
export function RespondSkillPickCardZhangsongQiangshiBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'zhangsong_qiangshi')) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const victim = dock.generals[ctx.zhangsong_qiangshi_victimIndex as number]
    const ids: string[] = ctx.candidateCardIds ?? []
    const shownCards = (victim?.hand ?? []).filter((c: Card) => ids.includes(c.id))
    return (
    <>
        <span className="skill-confirm-label">
            强识：观看【{victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'}】的手牌，选择其中一张展示
        </span>
        {shownCards.map((card: Card) => (
            <button key={card.id} className="btn btn-skill"
                style={{ margin: '2px', fontSize: '12px' }}
                onClick={() => dock.handleRespond(undefined, { cardIds: [card.id] })}>
                {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
            </button>
        ))}
    </>
    )
}
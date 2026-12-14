import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 铁骑（谋马超）：双黑时「你获得其一张牌」由马超挑，候选在目标手里 */
export function RespondSkillPickCardMachaoMouTieqiGainBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'machao_mou_tieqi_gain')) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const victim = dock.generals[ctx.machao_mou_tieqi_victimIndex as number]
    const ids: string[] = ctx.candidateCardIds ?? []
    const choices = (victim?.hand ?? []).filter((c: Card) => ids.includes(c.id))
    return (
    <>
        <span className="skill-confirm-label">
            铁骑：选择【{victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'}】的一张手牌获得
        </span>
        {choices.map((card: Card) => (
            <button key={card.id} className="btn btn-skill"
                style={{ margin: '2px', fontSize: '12px' }}
                onClick={() => dock.handleRespond(undefined, { cardIds: [card.id] })}>
                {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
            </button>
        ))}
    </>
    )
}
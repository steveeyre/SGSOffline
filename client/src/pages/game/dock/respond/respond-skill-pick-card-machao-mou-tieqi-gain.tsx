import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { pendingCtx } from '../../../../engine/pending-context'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 铁骑（谋马超）：双黑时「你获得其一张牌」由马超挑——候选手牌铺在中央牌面面板里 */
export function RespondSkillPickCardMachaoMouTieqiGainBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'machao_mou_tieqi_gain')) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const victim = dock.generals[ctx.machao_mou_tieqi_victimIndex as number]
    const ids: string[] = ctx.candidateCardIds ?? []
    const choices = (victim?.hand ?? []).filter((c: Card) => ids.includes(c.id))
    const victimName = victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'
    return (
        <CardPickPanel title={`铁骑：选择【${victimName}】的一张手牌获得`}>
            {choices.map((card: Card) => (
                <CardPickFace key={card.id} card={card}
                    onClick={() => dock.handleRespond(undefined, { cardIds: [card.id] })} />
            ))}
        </CardPickPanel>
    )
}
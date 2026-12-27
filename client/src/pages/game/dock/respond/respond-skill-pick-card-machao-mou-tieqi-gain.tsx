import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { pendingCtx } from '../../../../engine/pending-context'
import { CardPickHiddenFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 铁骑（谋马超）：双黑时「你获得其一张牌」由马超随机挑一张——只显示背面暗牌，不观看手牌 */
export function RespondSkillPickCardMachaoMouTieqiGainBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'machao_mou_tieqi_gain')) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const victim = dock.generals[ctx.machao_mou_tieqi_victimIndex as number]
    const ids: string[] = ctx.candidateCardIds ?? []
    const victimName = victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'
    return (
        <CardPickPanel title={`铁骑：随机获得【${victimName}】的一张手牌`}
            hint={`背面朝上 · 共 ${ids.length} 张`}>
            {ids.map((id: string, idx: number) => (
                <CardPickHiddenFace key={id} no={idx + 1} tag={`第 ${idx + 1} 张`}
                    onClick={() => dock.handleRespond(undefined, { cardIds: [id] })} />
            ))}
        </CardPickPanel>
    )
}
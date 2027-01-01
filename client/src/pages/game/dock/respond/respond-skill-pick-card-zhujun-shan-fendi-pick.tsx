import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickHiddenFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 分敌（闪朱儁）：展示目标手牌——统一中央面板里一摞背面朝上的牌背，点选后回底栏确认 */
export function RespondSkillPickCardZhujunShanFendiPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'zhujun_shan_fendi_pick')) return null
    const fctx = pendingCtx(dock.pendingResponse)
    const fIdx = fctx.zhujun_shan_fendi_targetIndex as number | undefined
    const fTarget = fIdx === undefined ? undefined : dock.gameState.generals[fIdx]
    const fIds = (fctx.candidateCardIds ?? []) as string[]
    const fMax = Math.max(1, Math.min(Number(fctx.count ?? 1), fIds.length))
    const fPicked = dock.selectedCardIds.filter(id => fIds.includes(id))
    const fName = fTarget ? (GENERAL_NAMES[fTarget.generalId] ?? fTarget.generalId) : '目标'
    const toggle = (id: string) => dock.setSelection({
        selectedCardIds: fPicked.includes(id)
            ? fPicked.filter(x => x !== id)
            : (fPicked.length >= fMax ? fPicked : [...fPicked, id]),
    })
    return (
        <>
            <span className="skill-confirm-label">
                分敌：展示【{fName}】的手牌（背面朝上，已选 {fPicked.length}/{fMax}）
            </span>
            <button className="btn btn-skill" disabled={fPicked.length === 0}
                onClick={() => {
                    emit.respond({ cardIds: fPicked.slice(0, fMax) })
                    dock.setSelection({ selectedCardIds: [] })
                }}>确认展示</button>
            {contextCanDecline(fctx) && (
                <button className="btn btn-secondary"
                    onClick={() => {
                        dock.setSelection({ selectedCardIds: [] })
                        emit.respond({ action: 'decline' })
                    }}>不展示</button>
            )}
            <CardPickPanel title={`分敌：展示【${fName}】的手牌`}
                hint={`背面朝上 · 已选 ${fPicked.length}/${fMax}`}>
                {fIds.map((id, idx) => (
                    <CardPickHiddenFace key={id} no={idx + 1} tag={`第 ${idx + 1} 张`}
                        selected={fPicked.includes(id)}
                        onClick={() => toggle(id)} />
                ))}
            </CardPickPanel>
        </>
    )
}
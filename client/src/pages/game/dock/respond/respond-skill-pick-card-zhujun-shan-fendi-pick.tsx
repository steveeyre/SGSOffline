import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { createPortal } from 'react-dom'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 分敌（闪朱儁）：展示目标手牌，以背面朝上的悬浮窗呈现，点选后确认 */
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
    // 面板挂在行动坞里会被 backdrop-filter 压成行动坞大小，浮层挂到 body
    return createPortal(
    <div className="arrange-overlay">
        <div className="arrange-board fendi-board">
            <div className="arrange-title">
                分敌：展示【{fName}】的手牌（背面朝上，已选 {fPicked.length}/{fMax}）
            </div>
            <div className="fendi-cards">
                {fIds.map((id, idx) => (
                    <button key={id}
                        className={`fendi-card ${fPicked.includes(id) ? 'picked' : ''}`}
                        title="点选这张（背面朝上，看不到牌面）"
                        onClick={() => toggle(id)}>
                        <span className="fendi-card-mark">杀</span>
                        <span className="fendi-card-no">{idx + 1}</span>
                    </button>
                ))}
            </div>
            <div className="fendi-foot">
                <button className="btn btn-secondary"
                    onClick={() => {
                        dock.setSelection({ selectedCardIds: [] })
                        emit.respond({ action: 'decline' })
                    }}>不展示</button>
                <button className="btn btn-skill" disabled={fPicked.length === 0}
                    onClick={() => {
                        emit.respond({ cardIds: fPicked.slice(0, fMax) })
                        dock.setSelection({ selectedCardIds: [] })
                    }}>确认展示</button>
            </div>
        </div>
    </div>,
    document.body,
    )
}
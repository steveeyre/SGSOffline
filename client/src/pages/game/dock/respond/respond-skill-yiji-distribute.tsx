import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondSkillYijiDistributeBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_YIJI_DISTRIBUTE)) return null
    const remaining = pendingCtx(dock.pendingResponse).remaining ?? 0
    const guojia_yiji_cardIds = pendingCtx(dock.pendingResponse).guojia_yiji_cardIds as string[] ?? []
    // 界郭嘉遗计是「至多两张手牌」，任意手牌都能给；经典郭嘉只能给刚观看的两张
    const anyHand = pendingCtx(dock.pendingResponse).guojia_yiji_anyHand === true
    const validSelected = anyHand
    ? dock.selectedCardIds
    : dock.selectedCardIds.filter(id => guojia_yiji_cardIds.includes(id))
    return (
    <>
        <span className="skill-confirm-label">
            遗计：选择手牌分给一名角色（剩余{remaining}张，已选{validSelected.length}张）
        </span>
        <button className="btn btn-skill"
            disabled={validSelected.length === 0 || validSelected.length > remaining
                || dock.selectedTargets.length === 0}
            onClick={() => emit.respond({
                cardIds: validSelected,
                targetIndex: dock.selectedTargets[0],
            })}>
            分配{validSelected.length}张给选定角色
        </button>
        <button className="btn"
            onClick={() => dock.handleRespond(undefined)}>跳过（保留剩余牌）</button>
    </>
    )
}
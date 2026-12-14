import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
/** 从 GamePage 的 action-dock 搬出。 神速二：选弃装备 */
export function RespondSkillShensuEquipBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_SHENSU_EQUIP)) return null
    const myGen = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    return (
    <>
        <span className="skill-confirm-label">神速二：选择弃一张装备牌（已装备或手牌）</span>
        {myGen?.equip?.weapon && (
            <button className="btn btn-skill" onClick={() => emit.respond({ action: 'weapon' })}>武器</button>
        )}
        {myGen?.equip?.armor && (
            <button className="btn btn-skill" onClick={() => emit.respond({ action: 'armor' })}>防具</button>
        )}
        {myGen?.equip?.plus_horse && (
            <button className="btn btn-skill" onClick={() => emit.respond({ action: 'plus_horse' })}>+1马</button>
        )}
        {myGen?.equip?.minus_horse && (
            <button className="btn btn-skill" onClick={() => emit.respond({ action: 'minus_horse' })}>-1马</button>
        )}
        <button className="btn btn-secondary"
            disabled={dock.selectedCardIds.length === 0}
            onClick={() => emit.respond({ cardId: dock.selectedCardIds[0] })}>
            弃选中的手牌装备
        </button>
    </>
    )
}
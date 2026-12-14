import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 英魂弃牌：选手牌/装备 */
export function RespondSkillYinghunDiscardBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_YINGHUN_DISCARD)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const discardCount = ctx.discardCount ?? 1
    const myGen = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    const totalSelected = dock.selectedCardIds.length + dock.selectedEquipSlots.length
    const toggleEquip = (slot: string) => {
    dock.setSelectedEquipSlots(prev =>
        prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot]
    )
    }
    return (
    <>
        <span className="skill-confirm-label">英魂弃牌：选{discardCount}张（已选{totalSelected}）</span>
        {myGen?.equip?.weapon && (
            <button className={`btn ${dock.selectedEquipSlots.includes('weapon') ? 'btn-skill' : 'btn-secondary'}`}
                onClick={() => toggleEquip('weapon')}>武器</button>
        )}
        {myGen?.equip?.armor && (
            <button className={`btn ${dock.selectedEquipSlots.includes('armor') ? 'btn-skill' : 'btn-secondary'}`}
                onClick={() => toggleEquip('armor')}>防具</button>
        )}
        {myGen?.equip?.plus_horse && (
            <button className={`btn ${dock.selectedEquipSlots.includes('plus_horse') ? 'btn-skill' : 'btn-secondary'}`}
                onClick={() => toggleEquip('plus_horse')}>+1马</button>
        )}
        {myGen?.equip?.minus_horse && (
            <button className={`btn ${dock.selectedEquipSlots.includes('minus_horse') ? 'btn-skill' : 'btn-secondary'}`}
                onClick={() => toggleEquip('minus_horse')}>-1马</button>
        )}
        <button className="btn btn-skill" disabled={totalSelected !== discardCount}
            onClick={() => {
                emit.respond({ cardIds: dock.selectedCardIds, equipSlots: dock.selectedEquipSlots })
                dock.setSelectedEquipSlots([])
            }}>
            确认弃牌
        </button>
    </>
    )
}
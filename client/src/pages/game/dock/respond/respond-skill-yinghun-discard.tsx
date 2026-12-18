import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 英魂弃牌：手牌在下方手牌区点选，装备区的候选铺在中央牌面面板里（可多选，与手牌合计满额后确认） */
export function RespondSkillYinghunDiscardBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_YINGHUN_DISCARD)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const discardCount = ctx.discardCount ?? 1
    const myGen = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    const totalSelected = dock.selectedCardIds.length + dock.selectedEquipSlots.length
    const equip = myGen?.equip
    const equipFaces: { slot: string; label: string; card: Card }[] = []
    if (equip?.weapon) equipFaces.push({ slot: 'weapon', label: '武器', card: equip.weapon })
    if (equip?.armor) equipFaces.push({ slot: 'armor', label: '防具', card: equip.armor })
    if (equip?.plus_horse) equipFaces.push({ slot: 'plus_horse', label: '+1马', card: equip.plus_horse })
    if (equip?.minus_horse) equipFaces.push({ slot: 'minus_horse', label: '-1马', card: equip.minus_horse })
    const toggleEquip = (slot: string) => {
        dock.setSelectedEquipSlots(prev =>
            prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot]
        )
    }
    return (
        <>
            <span className="skill-confirm-label">英魂弃牌：选{discardCount}张（已选{totalSelected}）</span>
            <button className="btn btn-skill" disabled={totalSelected !== discardCount}
                onClick={() => {
                    emit.respond({ cardIds: dock.selectedCardIds, equipSlots: dock.selectedEquipSlots })
                    dock.setSelectedEquipSlots([])
                }}>
                确认弃牌
            </button>
            {equipFaces.length > 0 && (
                <CardPickPanel title="英魂：选择要弃置的装备牌" hint={`已选 ${totalSelected} / ${discardCount}`}>
                    {equipFaces.map(({ slot, label, card }) => (
                        <CardPickFace key={slot} card={card} tag={label}
                            selected={dock.selectedEquipSlots.includes(slot)}
                            onClick={() => toggleEquip(slot)} />
                    ))}
                </CardPickPanel>
            )}
        </>
    )
}
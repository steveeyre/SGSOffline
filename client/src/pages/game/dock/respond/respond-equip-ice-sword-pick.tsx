import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { CardPickBacks, CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 寒冰剑：选择弃置目标的一张牌——候选铺在中央牌面面板（手牌暗置为一摞牌背，装备逐张可点） */
export function RespondEquipIceSwordPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.EQUIP_ICE_SWORD_PICK)) return null
    const iceCtx = pendingCtx(dock.pendingResponse)
    const iceTarget = dock.gameState.generals[iceCtx.iceTargetIndex ?? -1]
    const remaining = iceCtx.remainingPicks ?? 0
    const iceTargetName = iceTarget ? (GENERAL_NAMES[iceTarget.generalId] ?? iceTarget.generalId) : '目标'
    const equip = iceTarget?.equip
    const faces: { action: string; card: Card; tag: string }[] = []
    if (equip?.weapon) faces.push({ action: 'weapon', card: equip.weapon, tag: '武器' })
    if (equip?.armor) faces.push({ action: 'armor', card: equip.armor, tag: '防具' })
    if (equip?.plus_horse) faces.push({ action: 'plus_horse', card: equip.plus_horse, tag: '+1马' })
    if (equip?.minus_horse) faces.push({ action: 'minus_horse', card: equip.minus_horse, tag: '-1马' })
    const handLen = Math.max(iceTarget?.hand?.length ?? 0, iceTarget?.handCount ?? 0)
    return (
        <CardPickPanel title={`寒冰剑：选择弃【${iceTargetName}】的牌`} hint={`剩余 ${remaining} 次`}>
            {handLen > 0 && (
                <CardPickBacks count={handLen} tag={`手牌 ×${handLen}（随机）`}
                    onClick={() => emit.respond({ action: 'hand' })} />
            )}
            {faces.map(({ action, card, tag }) => (
                <CardPickFace key={action} card={card} tag={tag}
                    onClick={() => emit.respond({ action })} />
            ))}
        </CardPickPanel>
    )
}
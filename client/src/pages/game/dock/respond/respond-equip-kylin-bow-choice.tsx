import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

type Slot = 'weapon' | 'armor' | 'plus_horse' | 'minus_horse' | 'treasure'
const SLOT_LABEL: Record<Slot, string> = { weapon: '武器', armor: '防具', plus_horse: '+1马', minus_horse: '-1马', treasure: '宝物' }

/** 麒麟弓：选择弃哪匹马 / 加强版伤害后弃手牌拆同花色装备——候选铺在中央牌面面板 */
export function RespondEquipKylinBowChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.EQUIP_KYLIN_BOW_CHOICE)) return null
    const kbCtx = pendingCtx(dock.pendingResponse)
    const canDecline = contextCanDecline(kbCtx)
    const kbTarget = dock.generals[kbCtx.targetIndex ?? -1]
    const targetName = kbTarget ? (GENERAL_NAMES[kbTarget.generalId] ?? kbTarget.generalId) : '目标'
    const equip = kbTarget?.equip
    const slots: Array<[Slot, Card | undefined]> = [
        ['weapon', equip?.weapon],
        ['armor', equip?.armor],
        ['plus_horse', equip?.plus_horse],
        ['minus_horse', equip?.minus_horse],
        ['treasure', equip?.treasure],
    ]
    if (kbCtx.equip_kylin_bow_afterDamage) {
        // 加强版：先在自己的手牌里点一张（手牌区），再在面板里选目标装备区里同花色的那张
        const self = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const chosen = dock.selectedCardIds.length === 1
            ? self?.hand?.find((c) => c.id === dock.selectedCardIds[0])
            : undefined
        const candidates = kbCtx.equipSlots as string[] | undefined
        const matched = slots.filter(([slot, c]) =>
            !!c && !!chosen && c.suit === chosen.suit
            && (!candidates || candidates.includes(slot)))
        return (
            <>
                <CardPickPanel title={`麒麟弓：弃置【${targetName}】同花色的装备`}>
                    {chosen && matched.map(([slot, c]) => (
                        <CardPickFace key={slot} card={c!} tag={SLOT_LABEL[slot]}
                            onClick={() => emit.respond({ cardId: chosen.id, action: slot })} />
                    ))}
                </CardPickPanel>
                {!chosen && (
                    <span className="skill-confirm-label">麒麟弓：先点一张要弃置的手牌</span>
                )}
                {canDecline && (
                    <button className="btn btn-secondary" onClick={() => emit.respond({ action: 'cancel' })}>
                        放弃
                    </button>
                )}
            </>
        )
    }
    if (kbCtx.anyEquip) {
        return (
            <CardPickPanel title={`麒麟弓：选择弃【${targetName}】装备区的一张牌`}>
                {slots.filter(([, c]) => !!c).map(([action, c]) => (
                    <CardPickFace key={action} card={c!} tag={SLOT_LABEL[action]}
                        onClick={() => emit.respond({ action })} />
                ))}
            </CardPickPanel>
        )
    }
    const horses = slots.filter(([slot, c]) => !!c && (slot === 'plus_horse' || slot === 'minus_horse'))
    return (
        <>
            {horses.length > 0 ? (
                <CardPickPanel title={`麒麟弓：选择弃【${targetName}】的坐骑牌`}>
                    {horses.map(([action, c]) => (
                        <CardPickFace key={action} card={c!} tag={SLOT_LABEL[action]}
                            onClick={() => emit.respond({ action: action === 'plus_horse' ? 'plus' : 'minus' })} />
                    ))}
                </CardPickPanel>
            ) : (
                <span className="skill-confirm-label">
                    麒麟弓：{targetName}没有可弃置的坐骑牌，伤害照常结算
                </span>
            )}
            {canDecline && (
                <button className="btn" onClick={() => emit.respond({ action: 'decline' })}>放弃</button>
            )}
        </>
    )
}
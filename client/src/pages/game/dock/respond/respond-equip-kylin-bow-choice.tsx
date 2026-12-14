import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { cardNameOf } from '../../../../engine/card-utils'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 麒麟弓：选择弃哪匹马 / 加强版伤害后弃手牌拆同花色装备 */
export function RespondEquipKylinBowChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.EQUIP_KYLIN_BOW_CHOICE)) return null
    const kbCtx = pendingCtx(dock.pendingResponse)
    const kbTarget = dock.generals[kbCtx.targetIndex ?? -1]
    if (kbCtx.equip_kylin_bow_afterDamage) {
        // 加强版：先在自己的手牌里点一张，再选目标装备区里同花色的那张
        const self = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const chosen = dock.selectedCardIds.length === 1
            ? self?.hand?.find((c) => c.id === dock.selectedCardIds[0])
            : undefined
        const slots: Array<[string, string, any]> = [
            ['weapon', '武器', kbTarget?.equip?.weapon],
            ['armor', '防具', kbTarget?.equip?.armor],
            ['plus_horse', '+1马', kbTarget?.equip?.plus_horse],
            ['minus_horse', '-1马', kbTarget?.equip?.minus_horse],
        ]
        const candidates = kbCtx.equipSlots as string[] | undefined
        const matched = slots.filter(([slot, , c]) =>
            !!c && !!chosen && c.suit === chosen.suit
            && (!candidates || candidates.includes(slot)))
        return (
            <>
                <span className="skill-confirm-label">
                    {chosen
                        ? `麒麟弓：弃${cardNameOf(chosen.name)}，弃置目标同花色的：`
                        : '麒麟弓：先点一张要弃置的手牌'}
                </span>
                {matched.map(([slot, label, c]) => (
                    <button key={slot} className="btn btn-skill"
                        onClick={() => emit.respond({ cardId: chosen!.id, action: slot })}>
                        {label}：{cardNameOf(c.name)}
                    </button>
                ))}
                <button className="btn btn-secondary" onClick={() => emit.respond({ action: 'cancel' })}>
                    放弃
                </button>
            </>
        )
    }
    if (kbCtx.anyEquip) {
    const slots: Array<[string, string, any]> = [
        ['weapon', '武器', kbTarget?.equip?.weapon],
        ['armor', '防具', kbTarget?.equip?.armor],
        ['plus_horse', '+1马', kbTarget?.equip?.plus_horse],
        ['minus_horse', '-1马', kbTarget?.equip?.minus_horse],
    ]
    return (
        <>
            <span className="skill-confirm-label">麒麟弓：选择弃目标装备区的一张牌</span>
            {slots.filter(([, , c]) => c).map(([action, label, c]) => (
                <button key={action} className="btn btn-skill"
                    onClick={() => emit.respond({ action })}>
                    {label}：{cardNameOf(c.name)}
                </button>
            ))}
        </>
    )
    }
    return (
    <>
        <span className="skill-confirm-label">麒麟弓：选择弃目标哪匹马</span>
        <button className="btn btn-skill"
            onClick={() => emit.respond({ action: 'plus' })}>
            弃+1马
        </button>
        <button className="btn btn-skill"
            onClick={() => emit.respond({ action: 'minus' })}>
            弃-1马
        </button>
    </>
    )
}

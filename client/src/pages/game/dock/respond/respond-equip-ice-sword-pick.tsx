import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { cardNameOf } from '../../../../engine/card-utils'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 寒冰剑：选择弃目标的牌 */
export function RespondEquipIceSwordPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.EQUIP_ICE_SWORD_PICK)) return null
    const iceCtx = pendingCtx(dock.pendingResponse)
    const iceTarget = dock.gameState.generals[iceCtx.iceTargetIndex ?? -1]
    const remaining = iceCtx.remainingPicks ?? 0
    const iceTargetName = iceTarget ? (GENERAL_NAMES[iceTarget.generalId] ?? iceTarget.generalId) : '目标'
    return (
    <>
        <span className="skill-confirm-label">
            寒冰剑：选择弃【{iceTargetName}】的牌（剩余{remaining}次）
        </span>
        {(iceTarget?.handCount > 0 || (iceTarget?.hand && iceTarget.hand.length > 0)) && (
            <button className="btn btn-skill"
                onClick={() => emit.respond({ action: 'hand' })}>
                手牌（随机）
            </button>
        )}
        {iceTarget?.equip?.weapon && (
            <button className="btn btn-skill"
                onClick={() => emit.respond({ action: 'weapon' })}>
                武器：{cardNameOf(iceTarget.equip.weapon.name)}
            </button>
        )}
        {iceTarget?.equip?.armor && (
            <button className="btn btn-skill"
                onClick={() => emit.respond({ action: 'armor' })}>
                防具：{cardNameOf(iceTarget.equip.armor.name)}
            </button>
        )}
        {iceTarget?.equip?.plus_horse && (
            <button className="btn btn-skill"
                onClick={() => emit.respond({ action: 'plus_horse' })}>
                +1马：{cardNameOf(iceTarget.equip.plus_horse.name)}
            </button>
        )}
        {iceTarget?.equip?.minus_horse && (
            <button className="btn btn-skill"
                onClick={() => emit.respond({ action: 'minus_horse' })}>
                -1马：{cardNameOf(iceTarget.equip.minus_horse.name)}
            </button>
        )}
    </>
    )
}
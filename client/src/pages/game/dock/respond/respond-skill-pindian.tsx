import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { isRedSuit } from '../../display-parts'

/**
 * 拼点的专属操作条（专对 / 纵适 / 天义 / 驱虎 …共用）。
 *
 * 引擎下发的是通用 SKILL_PICK_CARD（skillId = 'pindian'），原来落到通用块里只剩一句
 * 「与【X】拼点：选择一张手牌」+ 确认/放弃：拼点是强制出的牌，没有放弃分支，
 * 玩家也看不到自己已选的牌。这里换成一条拼点条：拼点标记 + 发动技能 + 对方名 +
 * 已选牌面 + 「确认拼点」/「重选」。
 */
export function RespondSkillPindianBlock({ ctx: dock }: { ctx: DockCtx }) {
    if (!(dock.myPendingResponse && dock.isViewingResponding
        && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(dock.pendingResponse).skillId === 'pindian')) return null
    const pctx = pendingCtx(dock.pendingResponse)
    const responderIdx = dock.pendingResponse.targetGeneralIndex
    const me = dock.gameState.generals[responderIdx]
    const candidates = pctx?.candidateCardIds ?? []
    const pool: Card[] = [
        ...(me?.hand ?? []),
        ...Object.values(me?.equip ?? {}).filter((c): c is Card => !!c),
    ]
    const validIds = candidates.length > 0 ? candidates : pool.map((c) => c.id)
    const pickedId = dock.selectedCardIds.find((id) => validIds.includes(id))
    const pickedCard = pickedId ? pool.find((c) => c.id === pickedId) : undefined
    const equipSlot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
        .find((slot) => dock.selectedEquipSlots.includes(slot) && !!me?.equip?.[slot])
    const pickedEquip = equipSlot ? me?.equip?.[equipSlot] : undefined
    const pickedIds = [...(pickedCard ? [pickedCard.id] : []), ...(pickedEquip ? [pickedEquip.id] : [])]
    // 袖被：装备区的牌也能拼点，牌面按装备名显示
    const shown = pickedCard ?? pickedEquip
    const shownRed = !!pickedCard && isRedSuit(pickedCard.suit)
    return (
        <div className="pindian-dock">
            <span className="pindian-tag">拼点</span>
            <span className="pindian-desc">
                {pctx?.skillName ? `【${pctx.skillName}】` : ''}{pctx?.description ?? '选择一张牌'}
            </span>
            {shown ? (
                <span className={`pindian-picked ${shownRed ? 'red' : 'black'}`}>
                    {pickedCard ? `${suitSymbol(pickedCard.suit)}${valueName(pickedCard.value)} ` : ''}{cardNameOf(shown.name)}
                </span>
            ) : (
                <span className="pindian-empty">点击手牌选一张</span>
            )}
            <button type="button" className="btn btn-skill" disabled={pickedIds.length === 0}
                onClick={() => {
                    dock.handleRespond(undefined, { cardIds: pickedIds.slice(0, 1) })
                    dock.setSelectedEquipSlots([])
                }}>确认拼点</button>
            {pickedIds.length > 0 && (
                <button type="button" className="btn"
                    onClick={() => {
                        dock.setSelection({ selectedCardIds: [] })
                        dock.setSelectedEquipSlots([])
                    }}>重选</button>
            )}
        </div>
    )
}
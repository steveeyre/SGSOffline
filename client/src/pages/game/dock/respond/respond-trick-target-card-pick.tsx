import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 过河拆桥/顺手牵羊：选目标的牌 */
export function RespondTrickTargetCardPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.TRICK_TARGET_CARD_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const pickTarget = dock.gameState.generals[ctx.targetIndex ?? -1]
    const isXuanbei = ctx.trickType === 'xuanbei'
    const trickLabel = isXuanbei ? '选备' : (ctx.label as string | undefined)
    ?? (ctx.trickType === 'dismantle' ? '过河拆桥' : '顺手牵羊')
    const actionLabel = ctx.trickType === 'dismantle' ? '弃' : '拿'
    // 敌方手牌不可见时 hand 是空数组（不是 null），必须回落到 handCount
    const handLen = Math.max(pickTarget?.hand?.length ?? 0, pickTarget?.handCount ?? 0)
    return (
    <>
        <span className="skill-confirm-label">{isXuanbei
            ? `${trickLabel}：选择令其当【杀】对你使用的牌`
            : `${trickLabel}：选择${actionLabel}目标的哪张牌`}</span>
        <div className="trick-pick-grid">
            {pickTarget && handLen > 0 && (
                pickTarget.faction === dock.myFaction ? (
                    (pickTarget.hand ?? []).map((card: Card) => (
                        <button key={card.id} className="btn btn-skill"
                            onClick={() => emit.respond({ action: 'hand', cardId: card.id })}>
                            {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                        </button>
                    ))
                ) : (
                    <button className="btn btn-secondary"
                        onClick={() => emit.respond({ action: 'hand' })}>
                        手牌(随机)
                    </button>
                )
            )}
            {pickTarget?.equip?.weapon && (
                <button className="btn btn-skill"
                    onClick={() => emit.respond({ action: 'weapon' })}>
                    武器：{cardNameOf(pickTarget.equip.weapon.name)}
                </button>
            )}
            {pickTarget?.equip?.armor && (
                <button className="btn btn-skill"
                    onClick={() => emit.respond({ action: 'armor' })}>
                    防具：{cardNameOf(pickTarget.equip.armor.name)}
                </button>
            )}
            {pickTarget?.equip?.plus_horse && (
                <button className="btn btn-skill"
                    onClick={() => emit.respond({ action: 'plus_horse' })}>
                    +1马
                </button>
            )}
            {pickTarget?.equip?.minus_horse && (
                <button className="btn btn-skill"
                    onClick={() => emit.respond({ action: 'minus_horse' })}>
                    -1马
                </button>
            )}
            {pickTarget?.judgeZone && pickTarget.judgeZone.length > 0 && pickTarget.judgeZone.map((jc: any) => (
                <button key={jc.id} className="btn btn-secondary"
                    onClick={() => emit.respond({ action: 'judge', cardId: jc.id })}>
                    判定区：{jc.name === 'overindulgence' ? '乐不思蜀' : jc.name === 'lightning' ? '闪电' : '兵粮寸断'}
                </button>
            ))}
        </div>
    </>
    )
}
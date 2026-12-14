import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 火攻：目标展示手牌 → 使用者弃同花色牌（缺了这块，人类响应时没有任何按钮可点） */
export function RespondFireAttackShowBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.pendingResponse?.type === ResponseType.FIRE_ATTACK_SHOW)) return null
    const faCtx = pendingCtx(dock.pendingResponse)
    const hand = dock.generals[dock.pendingResponse.targetGeneralIndex]?.hand ?? []
    const shownCard = faCtx.shownCard as Card | undefined
    const isShow = faCtx.stage === 'show'
    const picked = dock.selectedCardIds.length === 1
    ? hand.find((c) => c.id === dock.selectedCardIds[0])
    : undefined
    // 展示阶段任意手牌都行；弃置阶段只能弃与展示牌同花色的手牌
    const pickedOk = !!picked && (isShow || picked.suit === shownCard?.suit)
    return (
    <>
        <span className="skill-confirm-label">
            {isShow
                ? '火攻：点击一张手牌后点“展示”'
                : `火攻：点击一张${shownCard ? suitSymbol(shownCard.suit) : ''}同花色手牌后点“弃置”，对目标造成1点火焰伤害`}
        </span>
        <button className="btn btn-skill" disabled={!pickedOk}
            onClick={() => { if (picked) dock.handleRespond(picked.id) }}>
            {isShow ? '展示' : '弃置'}
            {picked && pickedOk ? ` ${suitSymbol(picked.suit)}${valueName(picked.value)}【${cardNameOf(picked.name)}】` : '所选手牌'}
        </button>
        {!isShow && (
            <button className="btn" onClick={() => dock.handleRespond(undefined)}>放弃</button>
        )}
    </>
    )
}
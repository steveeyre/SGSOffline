import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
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
    // 同三国杀 OL：弃牌阶段不再写提示文案，不同花色手牌直接置灰不可选（GamePage 处理），
    // 没有同花色手牌时“弃牌造成伤害”保持禁用，只留“取消”可点。
    return (
    <>
        {isShow && (
            <span className="skill-confirm-label">火攻：点击一张手牌后点“展示”</span>
        )}
        {isShow ? (
            <button className="btn btn-skill" disabled={!pickedOk}
                onClick={() => { if (picked) dock.handleRespond(picked.id) }}>
                展示
                {picked && pickedOk ? ` ${suitSymbol(picked.suit)}${valueName(picked.value)}【${cardNameOf(picked.name)}】` : '所选手牌'}
            </button>
        ) : (
            <>
                <button className="btn btn-skill" disabled={!pickedOk}
                    onClick={() => { if (picked) dock.handleRespond(picked.id) }}>
                    弃牌造成伤害
                </button>
                {contextCanDecline(faCtx) && (
                    <button className="btn" onClick={() => dock.handleRespond(undefined)}>取消</button>
                )}
            </>
        )}
    </>
    )
}
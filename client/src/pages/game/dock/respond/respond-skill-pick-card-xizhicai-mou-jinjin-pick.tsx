import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 金烬（谋戏志才）：从本回合弃牌堆移出不同花色的牌 */
export function RespondSkillPickCardXizhicaiMouJinjinPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'xizhicai_mou_jinjin_pick')) return null
    const jctx = pendingCtx(dock.pendingResponse)
    const ids: string[] = jctx.candidateCardIds ?? []
    const choices = dock.discardPile.filter((c: Card) => ids.includes(c.id))
    const maxPicks = Math.max(1, Number(jctx.maxPicks ?? 1))
    const selectedCards = choices.filter((c: Card) => dock.jinjinPicked.includes(c.id))
    const toggle = (card: Card) => dock.setJinjinPicked((prev) => {
    if (prev.includes(card.id)) return prev.filter((x) => x !== card.id)
    if (prev.length >= maxPicks) return prev
    const chosen = choices.filter((c: Card) => prev.includes(c.id))
    if (chosen.some((c: Card) => c.suit === card.suit)) return prev
    return [...prev, card.id]
    })
    return (
    <>
        <span className="skill-confirm-label">
            金烬：移出本回合弃牌堆中不同花色的牌
            {jctx.xizhicai_mou_jinjin_name ? `（视为【${jctx.xizhicai_mou_jinjin_name}】）` : ''}
            （已选 {dock.jinjinPicked.length}/{maxPicks} 张）
        </span>
        {choices.map((card: Card) => {
            const selected = dock.jinjinPicked.includes(card.id)
            const suitTaken = !selected
                && selectedCards.some((c: Card) => c.suit === card.suit)
            return (
                <button key={card.id}
                    className={`btn ${selected ? 'btn-skill' : 'btn-secondary'}`}
                    style={{ margin: '2px', fontSize: '12px' }}
                    disabled={suitTaken || (!selected && dock.jinjinPicked.length >= maxPicks)}
                    onClick={() => toggle(card)}>
                    {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                </button>
            )
        })}
        <button className="btn btn-skill" disabled={dock.jinjinPicked.length === 0}
            onClick={() => {
                dock.handleRespond(undefined, { cardIds: dock.jinjinPicked })
                dock.setJinjinPicked([])
            }}>
            移出并视为使用
        </button>
        <button className="btn" onClick={() => {
            dock.setJinjinPicked([])
            dock.handleRespond(undefined, { action: 'decline' })
        }}>放弃</button>
    </>
    )
}
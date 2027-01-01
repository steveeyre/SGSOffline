import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 金烬（谋戏志才）：从本回合弃牌堆移出不同花色的牌——候选铺在中央牌面面板，同花色已占/达上限的压暗不可点 */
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
    const jinjinName = jctx.xizhicai_mou_jinjin_name
    return (
        <>
            <span className="skill-confirm-label">
                金烬：移出本回合弃牌堆中不同花色的牌
                {jinjinName ? `（视为【${jinjinName}】）` : ''}
                （已选 {dock.jinjinPicked.length}/{maxPicks} 张）
            </span>
            <button className="btn btn-skill" disabled={dock.jinjinPicked.length === 0}
                onClick={() => {
                    dock.handleRespond(undefined, { cardIds: dock.jinjinPicked })
                    dock.setJinjinPicked([])
                }}>
                移出并视为使用
            </button>
            {contextCanDecline(jctx) && (
                <button className="btn" onClick={() => {
                    dock.setJinjinPicked([])
                    dock.handleRespond(undefined, { action: 'decline' })
                }}>放弃</button>
            )}
            <CardPickPanel title="金烬：选择回合内进入弃牌堆的牌"
                hint={`不同花色 · 已选 ${dock.jinjinPicked.length}/${maxPicks}${jinjinName ? ` · 视为【${jinjinName}】` : ''}`}>
                {choices.map((card: Card) => {
                    const selected = dock.jinjinPicked.includes(card.id)
                    const suitTaken = !selected && selectedCards.some((c: Card) => c.suit === card.suit)
                    return (
                        <CardPickFace key={card.id} card={card}
                            selected={selected}
                            disabled={suitTaken || (!selected && dock.jinjinPicked.length >= maxPicks)}
                            onClick={() => toggle(card)} />
                    )
                })}
            </CardPickPanel>
        </>
    )
}
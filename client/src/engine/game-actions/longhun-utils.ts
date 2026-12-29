import { Card, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral,
} from './base'
import { askPickCard } from './skill-primitives'
import { randomInt } from '../rng'

const LONGHUN_SUIT_LABEL: Record<CardSuit, string> = {
    [CardSuit.HEART]: '♥',
    [CardSuit.DIAMOND]: '♦',
    [CardSuit.CLUB]: '♣',
    [CardSuit.SPADE]: '♠',
    [CardSuit.NONE]: '',
}

export const LONGHUN_DISCARD_PICK = 'zhaoyun_shen_longhun_discard'

/** 校验【龙魂】的双牌响应：必须是神赵云持有的两张同花色手牌。 */
export function resolveLonghunPairCards(
    general: GeneralInstance,
    rawIds: string[] | undefined,
    suit: CardSuit,
): { cards: Card[] } | { error: string } {
    if (!hasSkill(general, 'zhaoyun_shen_longhun')) return { error: '你没有【龙魂】' }
    if (!rawIds || rawIds.length !== 2) return { error: '【龙魂】需选择两张花色相同的牌' }
    if (rawIds[0] === rawIds[1]) return { error: '【龙魂】不能重复选择同一张牌' }
    const cards: Card[] = []
    for (const id of rawIds) {
        const card = general.hand.find(c => c.id === id)
        if (!card) return { error: '手牌中找不到此牌' }
        if (card.suit !== suit) {
            return { error: `【龙魂】需选择两张${LONGHUN_SUIT_LABEL[suit]}牌` }
        }
        cards.push(card)
    }
    return { cards }
}

/**
 * 【龙魂】双牌转化后：令技能发动者从当前回合角色的手牌/装备区中人工选择一张弃置。
 *
 * 不能由引擎按“优先装备区、否则随机手牌”代选：弃牌者是神赵云本人，目标手牌在
 * 非己方视角下暗置（前端展示牌背，点牌背即明确选择“手牌”后随机取一张），
 * 装备区则逐张明置可选。真正的选牌结算见下方 SKILL_PICK_CARD 响应。
 */
export function beginLonghunDiscardPick(
    state: GameState,
    user: GeneralInstance,
    targetIdx: number = state.activeGeneralIndex,
): boolean {
    if (!user?.alive || !hasSkill(user, 'zhaoyun_shen_longhun')) return false
    const activeIdx = targetIdx
    const active = state.generals[activeIdx]
    if (!active?.alive) return false
    const pool: Card[] = [
        ...active.hand,
        ...Object.values(active.equip).filter((c): c is Card => !!c),
    ]
    if (pool.length === 0) return false
    askPickCard(state, user, LONGHUN_DISCARD_PICK, '龙魂',
        `弃置当前回合角色【${getGeneralName(active)}】的一张牌`, {
            count: 1,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            extra: {
                allowEquip: true,
                zhaoyun_shen_longhun_discard_targetIndex: activeIdx,
                zhaoyun_shen_longhun_discard_ownerIndex: indexOfGeneral(state, user),
            },
            immediate: true,
        })
    return true
}

/**
 * 双♠当【无懈可击】时：无懈窗口仍未关闭，选牌询问会被响应层以“等待无懈可击结算”拒绝。
 * 先记在无懈窗口上，等窗口最终结算（`resolveNegateWindow`）后再由技能发动者人工选牌。
 */
export function deferLonghunDiscardPick(
    state: GameState,
    user: GeneralInstance,
): boolean {
    if (!user?.alive || !hasSkill(user, 'zhaoyun_shen_longhun')) return false
    const nw = state.negateWindow
    if (!nw) return beginLonghunDiscardPick(state, user)
    const activeIdx = state.activeGeneralIndex
    const active = state.generals[activeIdx]
    if (!active?.alive) return false
    if (active.hand.length === 0 && Object.values(active.equip).every(c => !c)) return false
    const ownerIndex = indexOfGeneral(state, user)
    nw.longhunDiscardPending = [
        ...(nw.longhunDiscardPending ?? []),
        { userIndex: ownerIndex, targetIndex: activeIdx },
    ]
    return true
}

/** 无懈窗口关闭后按记录顺序把待决的龙魂弃牌选牌询问排到队首。 */
export function flushLonghunDiscardPrompts(
    state: GameState,
    pending: Array<{ userIndex: number; targetIndex: number }> | undefined,
): void {
    if (!pending || pending.length === 0) return
    for (let i = pending.length - 1; i >= 0; i--) {
        const item = pending[i]
        const user = state.generals[item.userIndex]
        if (!user?.alive || !hasSkill(user, 'zhaoyun_shen_longhun')) continue
        beginLonghunDiscardPick(state, user, item.targetIndex)
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LONGHUN_DISCARD_PICK, ((
    state: GameState,
    general: GeneralInstance,
    pending: any,
    data: any,
) => {
    const ctx = skillPendingCtx(pending, LONGHUN_DISCARD_PICK)
    if (!general?.alive || !hasSkill(general, 'zhaoyun_shen_longhun')) {
        return { error: '你没有【龙魂】' }
    }
    const target = state.generals[ctx.zhaoyun_shen_longhun_discard_targetIndex ?? -1]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const rawIds: string[] = Array.isArray(data.cardIds) && data.cardIds.length > 0
        ? data.cardIds
        : data.cardId ? [String(data.cardId)] : []
    let cardId = rawIds[0]
    // 敌方手牌在客户端是暗置牌背，玩家点选的是“手牌”这一区域（牌背），
    // 由引擎在该角色的手牌中等概率取一张；同阵营/己方手牌则是具体牌 id。
    if (!cardId && data.action === 'longhun_hand') {
        if (target.hand.length === 0) return { error: '当前回合角色没有手牌' }
        cardId = target.hand[randomInt(target.hand.length)].id
    }
    if (!cardId) return { error: '请选择要弃置的一张牌' }
    const inHand = target.hand.some(c => c.id === cardId)
    const inEquip = Object.values(target.equip).some(c => c?.id === cardId)
    if (!inHand && !inEquip) return { error: '请选择当前回合角色的手牌或装备牌' }
    const detached = detachCardFromHandOrEquip(state, target, cardId)
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, target, [detached])
    addLog(
        state,
        `【${getGeneralName(general)}】【龙魂】弃置当前回合角色【${getGeneralName(target)}】的一张牌【${detached.name}】`,
    )
}) as ResponseHandler)
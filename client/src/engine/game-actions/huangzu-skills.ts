import { enterDiscardPile } from './card-loss-hooks'
/**
 * 黄祖（群 · 4 体力）
 * 精弓：你可以将装备牌当无距离限制的【杀】使用；此【杀】伤害改为 X（计算与目标的距离，至多 3）。
 * 骁隽：你使用牌指定唯一目标后，可弃置其一半手牌（向下取整）；若弃牌中有与此牌花色相同的牌，
 *       你弃置自己一半手牌（向下取整）。
 */
import {
    Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { askChooseTarget } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearCentralMark, detachCardFromHandOrEquip, discardCardsOf, findCardInHandOrEquip,
    hasSkill, indexOfGeneral, markCentralCard,
} from './base'
import { engineDeps } from './generals-shared'
import { registerSlashTargetsHook } from './card-used-hooks'
import { randomInt } from '../rng'

export const HUANGZU_JINGGONG = 'huangzu_jinggong'
export const HUANGZU_XIAOJUN = 'huangzu_xiaojun'
const JINGGONG_PICK = `${HUANGZU_JINGGONG}_pick`
const JINGGONG_TARGET = `${HUANGZU_JINGGONG}_target`
const XIAOJUN_SELF_PICK = `${HUANGZU_XIAOJUN}_self_pick`

function suitLabel(suit: CardSuit | undefined): string {
    switch (suit) {
        case CardSuit.SPADE: return '♠'
        case CardSuit.HEART: return '♥'
        case CardSuit.CLUB: return '♣'
        case CardSuit.DIAMOND: return '♦'
        default: return '无色'
    }
}

function readIds(data: Record<string, unknown>): string[] {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    return ids.filter((id, i) => typeof id === 'string' && ids.indexOf(id) === i)
}

// ── 精弓：装备牌当无距离【杀】 ────────────────────────────────

registerSkillHandler(HUANGZU_JINGGONG, (state, general) => {
    if (!hasSkill(general, HUANGZU_JINGGONG)) return { error: '你没有【精弓】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '【精弓】只能在出牌阶段使用' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '现在不是你的出牌阶段' }
    const equipCards = [
        ...general.hand.filter(c => c.category === CardCategory.EQUIPMENT),
        ...Object.values(general.equip).filter((c): c is Card => !!c && c.category === CardCategory.EQUIPMENT),
    ]
    if (equipCards.length === 0) return { error: '没有可作为【杀】使用的装备牌' }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有合法目标' }
    askPickCard(state, general, JINGGONG_PICK, '精弓',
        '选择一张装备牌当作无距离限制的【杀】使用', {
            count: 1, minCount: 1, mode: 'use',
            candidateCardIds: equipCards.map(c => c.id),
            immediate: true,
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, JINGGONG_PICK, (state, general, pending, data) => {
    const ids = readIds(data as Record<string, unknown>)
    const card = ids[0] ? findCardInHandOrEquip(general, ids[0]) : undefined
    if (!card || card.category !== CardCategory.EQUIPMENT) return { error: '请选择一张装备牌' }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有合法目标' }
    state.pendingResponseQueue.shift()
    askChooseTarget(state, general, JINGGONG_TARGET, '精弓',
        '选择【杀】的目标（无距离限制）', candidates, {
            huangzu_jinggong_cardId: card.id,
        })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, JINGGONG_TARGET, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices as number[] | undefined)?.[0]
        ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    const card = ctx.huangzu_jinggong_cardId
        ? findCardInHandOrEquip(general, ctx.huangzu_jinggong_cardId)
        : undefined
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    if (!card || card.category !== CardCategory.EQUIPMENT) return { error: '装备牌已不在手牌或装备区中' }
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, card.id)
    if ('error' in detached) return detached
    const usedCard = detached
    enterDiscardPile(state, usedCard)
    markCentralCard(state, usedCard)
    const distance = getAttackRange(general, target, state.generals).distance
    const x = Math.min(3, Math.max(0, distance))
    const outcome = engineDeps().useVirtualSlash(state, general, indexOfGeneral(state, target), {
        noRange: true,
        label: '【精弓】',
        suit: usedCard.suit,
        onCreated: (vc: Card) => { vc.huangzuJinggongDamage = x },
    })
    if (outcome && 'error' in outcome) {
        clearCentralMark(usedCard)
        const di = state.discard.findIndex(c => c.id === usedCard.id)
        if (di >= 0) state.discard.splice(di, 1)
        general.hand.push(usedCard)
        return outcome
    }
    addLog(state, `【${getGeneralName(general)}】【精弓】将${cardFullName(usedCard)}当无距离【杀】使用，距离${distance}，伤害改为${x}`)
})

// ── 骁隽：使用牌指定唯一目标后 ──────────────────────────────

export function maybeHuangzuXiaojun(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, HUANGZU_XIAOJUN)) return
    if (card.__huangzuXiaojunAsked) return
    if (card.category === CardCategory.EQUIPMENT) return
    if (targets.length !== 1) return
    const target = targets[0]
    if (!target?.alive) return
    const n = Math.floor(target.hand.length / 2)
    if (n <= 0) return
    card.__huangzuXiaojunAsked = true
    const suit = card.suitOverride ?? card.suit
    const selfN = Math.floor(general.hand.length / 2)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: HUANGZU_XIAOJUN,
            skillName: '骁隽',
            description: `弃置【${getGeneralName(target)}】${n}张手牌；若其中有${suitLabel(suit)}牌，你弃置${selfN}张手牌`,
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            huangzu_xiaojun_cardId: card.id,
            huangzu_xiaojun_targetIndex: indexOfGeneral(state, target),
            huangzu_xiaojun_suit: suit,
        },
    })
}

registerSlashTargetsHook((state, general, card, targets) => {
    maybeHuangzuXiaojun(state, general, card, targets)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUANGZU_XIAOJUN, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    if (!general.alive || !hasSkill(general, HUANGZU_XIAOJUN)) return
    const ctx = pendingCtx(pending)
    const target = state.generals[ctx.huangzu_xiaojun_targetIndex ?? -1]
    if (!target?.alive) return
    const n = Math.floor(target.hand.length / 2)
    if (n <= 0) return
    const discarded: Card[] = []
    for (let i = 0; i < n && target.hand.length > 0; i++) {
        const pick = randomInt(target.hand.length)
        discarded.push(target.hand.splice(pick, 1)[0])
    }
    discardCardsOf(state, target, discarded)
    addLog(state, `【${getGeneralName(general)}】【骁隽】弃置【${getGeneralName(target)}】${discarded.length}张手牌${discarded.map(cardFullName).join('、')}`)
    const suit = ctx.huangzu_xiaojun_suit
    if (suit === undefined || !discarded.some(c => c.suit === suit)) return
    // 此牌此刻可能仍在手牌中（挂起的询问先于用牌结算），计算“一半手牌”时排除它
    const selfHand = general.hand.filter(c => c.id !== ctx.huangzu_xiaojun_cardId)
    const m = Math.floor(selfHand.length / 2)
    if (m <= 0) return
    askPickCard(state, general, XIAOJUN_SELF_PICK, '骁隽',
        `弃置${m}张手牌`, {
            count: m, minCount: m, mode: 'discard',
            candidateCardIds: selfHand.map(c => c.id),
            extra: { huangzu_xiaojun_selfCount: m },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIAOJUN_SELF_PICK, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data as Record<string, unknown>)
    const expect = ctx.huangzu_xiaojun_selfCount ?? 0
    if (ids.length !== expect) return { error: `请选择${expect}张手牌` }
    const cards: Card[] = []
    for (const id of ids) {
        const c = general.hand.find(h => h.id === id)
        if (!c) return { error: '所选牌已不在手牌中' }
        cards.push(c)
    }
    state.pendingResponseQueue.shift()
    const removed: Card[] = []
    for (const c of cards) {
        const idx = general.hand.findIndex(h => h.id === c.id)
        if (idx >= 0) removed.push(general.hand.splice(idx, 1)[0])
    }
    discardCardsOf(state, general, removed)
    addLog(state, `【${getGeneralName(general)}】【骁隽】弃置自己的${removed.length}张手牌${removed.map(cardFullName).join('、')}`)
})

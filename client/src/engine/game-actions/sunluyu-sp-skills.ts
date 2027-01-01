/**
 * SP孙鲁育（乱斗池）：
 *   魅步：其他角色的出牌阶段开始时，若你在其攻击范围内，可弃置一张牌，
 *         令该角色本阶段视为拥有“止息”；其因“止息”弃牌且花色与本次弃置牌相同，你获得之。
 *   穆穆：出牌阶段开始时，可弃置/获得一名其他角色装备区里的一张牌，本阶段出【杀】次数上限 +1/-1。
 *   ☆止息：锁定技，当你于出牌阶段使用【杀】或普通锦囊牌时，弃置一张手牌。
 */
import { Card, CardCategory, CardSuit, ResponseType, TrickType, TurnPhase, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardDeclaredHook } from './card-used-hooks'
import { askPickCard, takeCardFromArea } from './skill-primitives'
import { askSkill, removeCardFromHandOrEquip } from './damage'
import { currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral } from './base'

export const SUNLUYU_SP_MEIBU = 'sunluyu_sp_meibu'
export const SUNLUYU_SP_MUMU = 'sunluyu_sp_mumu'
export const SUNLUYU_SP_ZHIXI = 'sunluyu_sp_zhixi'
const MEIBU_PICK = 'sunluyu_sp_meibu_pick'
const MUMU_PICK = 'sunluyu_sp_mumu_pick'
const ZHIXI_PICK = 'sunluyu_sp_zhixi_pick'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

function readTargets(data: object): number[] {
    const d = data as Record<string, unknown>
    const raw = (d.targetIndices as number[] | undefined) ?? d.targetIndex
    const list = Array.isArray(raw) ? raw : typeof raw === 'number' ? [raw] : []
    return list.map(Number).filter((n) => Number.isInteger(n))
}

function allCardsOf(general: GeneralInstance): string[] {
    return [
        ...general.hand.map((c) => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id),
    ]
}

function equipCountOf(general: GeneralInstance): number {
    return Object.values(general.equip).filter(Boolean).length
}

/**
 * 出牌阶段开始时：
 *   - 其他角色的 SP孙鲁育可对其发动【魅步】；
 *   - 当前回合角色的 SP孙鲁育可发动【穆穆】。
 * 由 turn-action-phase 在出牌阶段开始时调用。
 */
export function maybeSunluyuSpActionStart(
    state: GameState,
    active: GeneralInstance,
): void {
    const activeIdx = indexOfGeneral(state, active)
    // 魅步：其他存活角色的出牌阶段开始时
    for (const owner of state.generals) {
        if (!owner.alive || owner === active) continue
        if (!hasSkill(owner, SUNLUYU_SP_MEIBU)) continue
        if (allCardsOf(owner).length === 0) continue
        if (!getAttackRange(active, owner, state.generals).inRange) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const already = state.pendingResponseQueue.some((p) => {
            const ctx = pendingCtx(p)
            return p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
                && ctx.skillId === SUNLUYU_SP_MEIBU
                && p.targetGeneralIndex === ownerIdx
                && ctx.sunluyu_sp_meibu_targetIndex === activeIdx
        })
        if (already) continue
        askSkill(
            state, owner, SUNLUYU_SP_MEIBU, '魅步',
            `弃置一张牌，令【${getGeneralName(active)}】本阶段视为拥有技能“止息”（其因“止息”弃置与本次相同花色的牌时，你获得之）`,
            {
                options: [
                    { action: 'confirm', label: '发动魅步' },
                    { action: 'decline', label: '不发动' },
                ],
                sunluyu_sp_meibu_targetIndex: activeIdx,
            },
            false,
        )
        addLog(state, `【${getGeneralName(owner)}】可对【${getGeneralName(active)}】发动【魅步】`)
    }

    // 穆穆：自己的出牌阶段开始时
    if (!active.alive || !hasSkill(active, SUNLUYU_SP_MUMU)) return
    const key = currentPhaseKey(state)
    if (active.sunluyuSpMumuPhaseKey === key) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== activeIdx && equipCountOf(g) > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    active.sunluyuSpMumuPhaseKey = key
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: activeIdx,
        context: {
            skillId: SUNLUYU_SP_MUMU,
            skillName: '穆穆',
            description: '选择一项：弃置一名其他角色装备区里的一张牌（本阶段出【杀】次数上限+1），或获得其中一张（本阶段出【杀】次数上限-1）',
            options: [
                { action: 'discard', label: '弃置其装备区里的一张牌（出【杀】次数上限+1）' },
                { action: 'gain', label: '获得其装备区里的一张牌（出【杀】次数上限-1）' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(active)}】可发动【穆穆】`)
}

// ─────────────────────────── 魅步 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SUNLUYU_SP_MEIBU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.action === 'cancel') return
    if (!general.alive || !hasSkill(general, SUNLUYU_SP_MEIBU)) return
    const targetIdx = Number(ctx.sunluyu_sp_meibu_targetIndex)
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return
    if (!getAttackRange(target, general, state.generals).inRange) return
    const candidateCardIds = allCardsOf(general)
    if (candidateCardIds.length === 0) return
    askPickCard(
        state, general, MEIBU_PICK, '魅步',
        '弃置一张牌（手牌或装备区里），令目标本阶段获得“止息”',
        {
            count: 1,
            mode: 'discard',
            candidateCardIds,
            immediate: true,
            extra: { sunluyu_sp_meibu_targetIndex: targetIdx },
        },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MEIBU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '【魅步】须弃置一张牌' }
    const cardId = ids[0]
    const inHand = general.hand.some((c) => c.id === cardId)
    const inEquip = Object.values(general.equip).some((c) => c?.id === cardId)
    if (!inHand && !inEquip) return { error: '【魅步】只能弃置自己的牌' }
    const targetIdx = Number(ctx.sunluyu_sp_meibu_targetIndex)
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, cardId)
    if ('error' in removed) return { error: `【魅步】${removed.error}` }
    target.sunluyuSpZhixiPhaseKey = currentPhaseKey(state)
    target.sunluyuSpZhixiOwnerIndex = indexOfGeneral(state, general)
    target.sunluyuSpZhixiSuit = removed.suit
    addLog(state, `【${getGeneralName(general)}】【魅步】弃置${cardFullName(removed)}，令【${getGeneralName(target)}】本阶段视为拥有技能“止息”`)
}) as ResponseHandler)

// ─────────────────────────── 穆穆 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SUNLUYU_SP_MUMU, ((state, general, pending, data) => {
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (action !== 'discard' && action !== 'gain') return
    if (!general.alive || !hasSkill(general, SUNLUYU_SP_MUMU)) return
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && equipCountOf(g) > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: SUNLUYU_SP_MUMU,
            skillName: '穆穆',
            description: action === 'discard' ? '选择要弃置装备牌的一名其他角色' : '选择要获得装备牌的一名其他角色',
            candidateIndices: candidates,
            sunluyu_sp_mumu_action: action,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, SUNLUYU_SP_MUMU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = readTargets(data)[0]
    const action = (ctx.sunluyu_sp_mumu_action as string | undefined) ?? 'discard'
    if (chosenIdx === undefined) return { error: '【穆穆】请选择一名其他角色' }
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive || chosen === general) return { error: '【穆穆】目标无效' }
    const equipIds = Object.values(chosen.equip).filter((c): c is Card => !!c).map((c) => c.id)
    if (equipIds.length === 0) return { error: '【穆穆】该角色装备区里没有牌' }
    state.pendingResponseQueue.shift()
    const selfIdx = indexOfGeneral(state, general)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: MUMU_PICK,
            skillName: '穆穆',
            description: `${action === 'discard' ? '弃置' : '获得'}【${getGeneralName(chosen)}】装备区里的一张牌`,
            count: 1,
            mode: action === 'discard' ? 'discard' : 'gain',
            candidateCardIds: equipIds,
            areaOwnerIndex: chosenIdx,
            sunluyu_sp_mumu_action: action,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MUMU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '【穆穆】须选择一张装备区的牌' }
    const ownerIdx = Number(ctx.areaOwnerIndex)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return { error: '【穆穆】目标已死亡' }
    const cardId = ids[0]
    if (!Object.values(owner.equip).some((c) => c?.id === cardId)) {
        return { error: '【穆穆】只能选择该角色装备区里的牌' }
    }
    const action = (ctx.sunluyu_sp_mumu_action as string | undefined) ?? 'discard'
    state.pendingResponseQueue.shift()
    if (action === 'gain') {
        const taken = takeCardFromArea(state, owner, cardId, false)
        if (!taken) return { error: '【穆穆】未找到该装备牌' }
        general.hand.push(taken)
        general.slashLimitDelta = (general.slashLimitDelta ?? 0) - 1
        addLog(state, `【${getGeneralName(general)}】【穆穆】获得【${getGeneralName(owner)}】装备区的${cardFullName(taken)}，本阶段使用【杀】次数上限-1`)
    } else {
        const discarded = takeCardFromArea(state, owner, cardId, true)
        if (!discarded) return { error: '【穆穆】未找到该装备牌' }
        general.slashLimitDelta = (general.slashLimitDelta ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【穆穆】弃置【${getGeneralName(owner)}】装备区的${cardFullName(discarded)}，本阶段使用【杀】次数上限+1`)
    }
}) as ResponseHandler)

// ─────────────────────────── ☆止息（魅步授予） ───────────────────────────

registerCardDeclaredHook((state, user, card) => {
    if (!user.alive) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, user)) return
    const key = currentPhaseKey(state)
    if (user.sunluyuSpZhixiPhaseKey !== key) return
    const isSlash = isSlashLikeCard(card)
    const isOrdinaryTrick = isSkillOrdinaryTrickCard(card)
    if (!isSlash && !isOrdinaryTrick) return
    if (user.hand.length === 0) return
    const ownerIdx = user.sunluyuSpZhixiOwnerIndex
    if (ownerIdx === undefined) return
    const duplicated = state.pendingResponseQueue.some((p) => {
        const ctx = pendingCtx(p)
        return p.type === ResponseType.SKILL_PICK_CARD
            && ctx.skillId === ZHIXI_PICK
            && ctx.sunluyu_sp_zhixi_cardId === card.id
    })
    if (duplicated) return
    askPickCard(
        state, user, ZHIXI_PICK, '止息',
        `锁定技：使用${cardFullName(card)}时弃置一张手牌`,
        {
            count: 1,
            mode: 'discard',
            candidateCardIds: user.hand.map((c) => c.id),
            immediate: true,
            extra: {
                sunluyu_sp_zhixi_ownerIndex: ownerIdx,
                sunluyu_sp_zhixi_suit: user.sunluyuSpZhixiSuit,
                sunluyu_sp_zhixi_phaseKey: key,
                sunluyu_sp_zhixi_cardId: card.id,
            },
        },
    )
    addLog(state, `【${getGeneralName(user)}】【止息】使用${cardFullName(card)}，须弃置一张手牌`)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHIXI_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '【止息】须弃置一张手牌' }
    const cardId = ids[0]
    if (!general.hand.some((c) => c.id === cardId)) return { error: '【止息】只能弃置手牌' }
    state.pendingResponseQueue.shift()
    const idx = general.hand.findIndex((c) => c.id === cardId)
    const card = general.hand.splice(idx, 1)[0]
    const ownerIdx = Number(ctx.sunluyu_sp_zhixi_ownerIndex)
    const owner = Number.isInteger(ownerIdx) ? state.generals[ownerIdx] : undefined
    const sameSuit = card.suit === (ctx.sunluyu_sp_zhixi_suit as CardSuit | undefined)
    const phaseOk = currentPhaseKey(state) === ctx.sunluyu_sp_zhixi_phaseKey
    if (sameSuit && phaseOk && owner?.alive && hasSkill(owner, SUNLUYU_SP_MEIBU)) {
        owner.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【止息】弃置${cardFullName(card)}，其花色与【${getGeneralName(owner)}】【魅步】弃置的牌相同，被${getGeneralName(owner)}获得`)
        return
    }
    discardCardsOf(state, general, [card])
    addLog(state, `【${getGeneralName(general)}】【止息】弃置${cardFullName(card)}`)
}) as ResponseHandler)
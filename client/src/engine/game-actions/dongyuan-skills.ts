import { enterDiscardPile } from './card-loss-hooks'
/**
 * 董予安（乱斗池，群 3 体力）：
 *   和煦：锁定技，每有一个类别的非伤害牌，手牌上限 +1（见 game-state.getHandLimit）。
 *   泽光：每回合限一次，成为伤害牌的目标后，可重铸三张牌（不足则全部重铸）；
 *         若此牌对你造成伤害，可令一名角色获得重铸牌。
 *   承恩：每回合结束时，若当前回合角色手牌数不大于你，可与一名有手牌的其他角色拼点；
 *         赢则可使用拼点牌（无距离限制）；没赢则对手可对你使用一张【杀】。
 */
import {
    Card, CardCategory, ResponseType, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardTargetedHook } from '../rule-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { askPickCard } from './skill-primitives'
import { askSkill, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { engineDeps, isDamageCard } from './generals-shared'
import { hasSkill, indexOfGeneral } from './base'
import { drawAfterLoss } from './shangshi-timing'

export const DONGYUAN_HEXU = 'dongyuan_hexu'
export const DONGYUAN_ZEGUANG = 'dongyuan_zeguang'
export const DONGYUAN_CHENGEN = 'dongyuan_chengen'
const ZEGUANG_PICK = 'dongyuan_zeguang_pick'
const ZEGUANG_GIVE = 'dongyuan_zeguang_give'
const CHENGEN_USE = 'dongyuan_chengen_use'
const CHENGEN_TARGET = 'dongyuan_chengen_target'
const CHENGEN_SLASH = 'dongyuan_chengen_slash'
const CHENGEN_SLASH_PICK = 'dongyuan_chengen_slash_pick'

const NEED_TARGET_TRICKS = new Set<string>([
    String(TrickCardName.DISMANTLE), String(TrickCardName.STEAL), String(TrickCardName.DUEL),
    String(TrickCardName.FIRE_ATTACK), String(TrickCardName.IRON_CHAIN), String(TrickCardName.BORROW_SWORD),
])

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

function areaCardIds(general: import('sgsoffline-shared').GeneralInstance): string[] {
    return [
        ...general.hand.map((c) => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id),
    ]
}

// ─────────────────────────── 泽光 ───────────────────────────

registerCardTargetedHook((state, user, card, targets) => {
    if (!isDamageCard(card)) return
    for (const target of targets) {
        if (!target?.alive || target === user) continue
        if (!hasSkill(target, DONGYUAN_ZEGUANG)) continue
        if (target.dongyuanZeguangUsedTurn === state.turnSerial) continue
        const total = areaCardIds(target).length
        if (total === 0) continue
        const targetIdx = indexOfGeneral(state, target)
        const duplicated = state.pendingResponseQueue.some((p) => {
            const ctx = pendingCtx(p)
            return p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
                && ctx.skillId === DONGYUAN_ZEGUANG
                && ctx.dongyuan_zeguang_cardId === card.id
                && p.targetGeneralIndex === targetIdx
        })
        if (duplicated) continue
        const count = Math.min(3, total)
        askSkill(
            state, target, DONGYUAN_ZEGUANG, '泽光',
            `重铸${count}张牌；若${cardFullName(card)}对你造成伤害，你可令一名角色获得重铸牌`,
            {
                options: [
                    { action: 'confirm', label: '发动泽光' },
                    { action: 'decline', label: '不发动' },
                ],
                dongyuan_zeguang_cardId: card.id,
            },
            true,
        )
        addLog(state, `【${getGeneralName(target)}】可发动【泽光】（${cardFullName(card)}）`)
    }
})

function performZeguangRecast(
    state: import('sgsoffline-shared').GameState,
    general: import('sgsoffline-shared').GeneralInstance,
    ids: string[],
    cardId: string,
): void {
    const recast: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) continue
        recast.push(removed)
    }
    if (recast.length === 0) return
    general.dongyuanZeguangCardId = cardId
    const zeguangLog = `【${getGeneralName(general)}】【泽光】重铸${recast.map(cardFullName).join('、')}，摸{n}张牌`
    if (drawAfterLoss(state, general, recast.length, {
        mode: 'general',
        log: zeguangLog,
        after: (_s, _g, drawn) => { general.dongyuanZeguangRecastIds = drawn.map((c) => c.id) },
    })) return
    const drawn = drawForGeneral(state, general, recast.length)
    general.hand.push(...drawn)
    general.dongyuanZeguangRecastIds = drawn.map((c) => c.id)
    addLog(state, zeguangLog.replace('{n}', String(drawn.length)))
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DONGYUAN_ZEGUANG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (data.action === 'decline' || data.action === 'cancel') {
        state.pendingResponseQueue.shift()
        return
    }
    const cardId = String(ctx.dongyuan_zeguang_cardId ?? '')
    state.pendingResponseQueue.shift()
    if (!general.alive || !cardId) return
    const totalIds = areaCardIds(general)
    if (totalIds.length === 0) return
    general.dongyuanZeguangUsedTurn = state.turnSerial
    if (totalIds.length <= 3) {
        performZeguangRecast(state, general, totalIds, cardId)
        return
    }
    askPickCard(
        state, general, ZEGUANG_PICK, '泽光',
        '重铸三张牌（不足则全部重铸）',
        {
            count: 3,
            mode: 'recast',
            candidateCardIds: totalIds,
            immediate: true,
            extra: {
                minCount: 3,
                exactCount: true,
                mandatory: true,
                dongyuan_zeguang_cardId: cardId,
            },
        },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZEGUANG_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    const cardId = String(ctx.dongyuan_zeguang_cardId ?? '')
    if (ids.length !== 3) return { error: '【泽光】须重铸三张牌' }
    const owned = new Set(areaCardIds(general))
    if (ids.some((id) => !owned.has(id))) return { error: '【泽光】只能重铸自己的牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive || !cardId) return
    performZeguangRecast(state, general, ids, cardId)
}) as ResponseHandler)

registerDamageAftershock('afterDamageSettled', 260, ({ state, target, amount, damageCardId }) => {
    if (amount <= 0 || !damageCardId) return
    if (target.dongyuanZeguangCardId !== damageCardId) return
    const recastIds = target.dongyuanZeguangRecastIds ?? []
    target.dongyuanZeguangCardId = undefined
    target.dongyuanZeguangRecastIds = undefined
    if (!target.alive || recastIds.length === 0) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: ZEGUANG_GIVE,
            skillName: '泽光',
            description: `此牌对你造成伤害：你可令一名角色获得重铸后摸到的${recastIds.length}张牌`,
            options: [
                { action: 'confirm', label: '交给一名角色' },
                { action: 'decline', label: '不交出' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: candidates,
            dongyuan_zeguang_give_ids: recastIds,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZEGUANG_GIVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.action === 'cancel') return
    if (!general.alive) return
    const targetIdx = readTargets(data)[0]
    const chosen = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!chosen?.alive) return
    const giveIds = (ctx.dongyuan_zeguang_give_ids as string[] | undefined) ?? []
    if (chosen === general) {
        addLog(state, `【${getGeneralName(general)}】【泽光】令自己获得重铸牌`)
        return
    }
    const moved: Card[] = []
    for (const id of giveIds) {
        const idx = general.hand.findIndex((c) => c.id === id)
        if (idx < 0) continue
        const card = general.hand.splice(idx, 1)[0]
        chosen.hand.push(card)
        moved.push(card)
    }
    if (moved.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【泽光】令【${getGeneralName(chosen)}】获得重铸牌${moved.map(cardFullName).join('、')}`)
    }
}) as ResponseHandler)

// ─────────────────────────── 承恩 ───────────────────────────

/** 每回合结束时（turn-end-phase 调用） */
export function maybeDongyuanChengenTurnEnd(
    state: import('sgsoffline-shared').GameState,
    active: import('sgsoffline-shared').GeneralInstance,
): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DONGYUAN_CHENGEN)) continue
        if (owner.dongyuanChengenAskedTurn === state.turnSerial) continue
        if (active.hand.length > owner.hand.length) continue
        if (owner.hand.length === 0) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== ownerIdx && g.hand.length > 0)
            .map(({ idx }) => idx)
        if (candidates.length === 0) continue
        owner.dongyuanChengenAskedTurn = state.turnSerial
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: DONGYUAN_CHENGEN,
                skillName: '承恩',
                description: `当前回合角色手牌数不大于你，可与一名有手牌的角色拼点（赢则使用拼点牌无距离限制；没赢则其可对你使用一张【杀】）`,
                options: [
                    { action: 'confirm', label: '发动承恩' },
                    { action: 'decline', label: '不发动' },
                ],
                targetSelectOnActivate: true,
                minTargets: 1,
                maxTargets: 1,
                targetCandidates: candidates,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【承恩】`)
    }
}

/**
 * 拼点结果回调（由 pindian.ts 调用）：
 *   赢：可使用两张拼点牌（无距离限制，可依次使用）；
 *   没赢：对手可对董予安使用一张实体【杀】。
 */
export function resolveDongyuanChengenPindian(
    state: import('sgsoffline-shared').GameState,
    initiator: import('sgsoffline-shared').GeneralInstance,
    opponent: import('sgsoffline-shared').GeneralInstance,
    won: boolean,
    initiatorCard: Card | undefined,
    opponentCard: Card | undefined,
): void {
    if (won) {
        const ids = [initiatorCard?.id, opponentCard?.id]
            .filter((id): id is string => !!id && state.discard.some((c) => c.id === id))
        addLog(state, `【${getGeneralName(initiator)}】【承恩】拼点赢，可使用拼点牌${ids.map((id) => {
            const c = state.discard.find((d) => d.id === id)
            return c ? cardFullName(c) : ''
        }).filter(Boolean).join('、')}`)
        if (initiator.alive) askChengenUsePrompt(state, initiator, ids)
        return
    }
    if (!opponent.alive || !initiator.alive) return
    const slashCards = opponent.hand.filter((c) => isSlashLikeCard(c))
    if (slashCards.length === 0) {
        addLog(state, `【${getGeneralName(opponent)}】没有可用于【承恩】的【杀】`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, opponent),
        context: {
            skillId: CHENGEN_SLASH,
            skillName: '承恩',
            description: `承恩拼点没赢：是否对【${getGeneralName(initiator)}】使用一张【杀】`,
            options: [
                { action: 'confirm', label: '使用【杀】' },
                { action: 'decline', label: '不使用' },
            ],
            dongyuan_chengen_initiatorIndex: indexOfGeneral(state, initiator),
        },
    })
}

function askChengenUsePrompt(
    state: import('sgsoffline-shared').GameState,
    general: import('sgsoffline-shared').GeneralInstance,
    cardIds: string[],
): void {
    const available = cardIds.filter((id) => state.discard.some((c) => c.id === id))
    if (available.length === 0 || !general.alive) return
    const options = available.map((id) => {
        const card = state.discard.find((c) => c.id === id)!
        return { action: `use:${id}`, label: `使用${cardFullName(card)}（无距离限制）` }
    })
    options.push({ action: 'decline', label: '放弃使用' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CHENGEN_USE,
            skillName: '承恩',
            description: '拼点赢：可使用拼点牌（无距离限制，可逐张使用）',
            options,
            dongyuan_chengen_cardIds: available,
        },
    })
}

function returnCardToDiscard(
    state: import('sgsoffline-shared').GameState,
    general: import('sgsoffline-shared').GeneralInstance,
    card: Card,
    reason: string,
): void {
    const idx = general.hand.findIndex((c) => c.id === card.id)
    if (idx >= 0) general.hand.splice(idx, 1)
    if (!state.discard.some((c) => c.id === card.id)) {
        card.centralTurn = state.turnSerial ?? 0
        enterDiscardPile(state, card)
    }
    addLog(state, `【${getGeneralName(general)}】【承恩】的${cardFullName(card)}未使用：${reason}`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGEN_USE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (!action || !action.startsWith('use:')) return
    if (!general.alive) return
    const cardId = action.slice(4)
    const discardIdx = state.discard.findIndex((c) => c.id === cardId)
    if (discardIdx < 0) return
    const remaining = ((ctx.dongyuan_chengen_cardIds as string[] | undefined) ?? [])
        .filter((id) => id !== cardId && state.discard.some((c) => c.id === id))
    const card = state.discard.splice(discardIdx, 1)[0]
    general.hand.push(card)

    if (isSlashLikeCard(card)) {
        const candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ idx }) => idx)
        if (candidates.length === 0) {
            returnCardToDiscard(state, general, card, '没有合法目标')
            askChengenUsePrompt(state, general, remaining)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: CHENGEN_TARGET,
                skillName: '承恩',
                description: '选择【杀】的目标（无距离限制）',
                candidateIndices: candidates,
                dongyuan_chengen_cardId: card.id,
                dongyuan_chengen_remainingIds: remaining,
            },
        })
        return
    }

    const needsTarget = card.category === CardCategory.TRICK && (
        NEED_TARGET_TRICKS.has(String(card.name))
        || (card.trickType === TrickType.DELAYED && String(card.name) !== String(TrickCardName.LIGHTNING))
    )
    if (needsTarget) {
        const candidates = card.trickType === TrickType.DELAYED
            ? state.generals.map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive && g !== general).map(({ idx }) => idx)
            : engineDeps().trickTargetIndices(state, general, card.name as TrickCardName)
        if (candidates.length === 0) {
            returnCardToDiscard(state, general, card, '没有合法目标')
            askChengenUsePrompt(state, general, remaining)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: CHENGEN_TARGET,
                skillName: '承恩',
                description: `选择${cardFullName(card)}的目标`,
                candidateIndices: candidates,
                dongyuan_chengen_cardId: card.id,
                dongyuan_chengen_remainingIds: remaining,
            },
        })
        return
    }

    const handIdx = general.hand.findIndex((c) => c.id === card.id)
    const outcome = engineDeps().dispatchCardUse(state, general, card, handIdx, [])
    if (outcome && 'error' in outcome) {
        returnCardToDiscard(state, general, card, outcome.error)
        askChengenUsePrompt(state, general, remaining)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【承恩】使用了拼点牌${cardFullName(card)}`)
    askChengenUsePrompt(state, general, remaining)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHENGEN_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = readTargets(data)[0]
    const cardId = String(ctx.dongyuan_chengen_cardId ?? '')
    const remaining = (ctx.dongyuan_chengen_remainingIds as string[] | undefined) ?? []
    const card = general.hand.find((c) => c.id === cardId)
    if (data.action === 'decline' || data.action === 'cancel') {
        state.pendingResponseQueue.shift()
        if (card) returnCardToDiscard(state, general, card, '放弃使用')
        askChengenUsePrompt(state, general, remaining)
        return
    }
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (targetIdx === undefined || !candidates.includes(targetIdx)) {
        return { error: '【承恩】请选择合法的目标' }
    }
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '【承恩】目标已死亡' }
    if (!card) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    const handIdx = general.hand.findIndex((c) => c.id === card.id)
    const isSlash = isSlashLikeCard(card)
    const slashUsedBefore = state.attackUsedThisTurn
    const slashLimitBefore = general.slashLimitDelta ?? 0
    if (isSlash) {
        general.slashLimitDelta = slashLimitBefore + 1
        card.noRange = true
    }
    const outcome = engineDeps().dispatchCardUse(state, general, card, handIdx, [target])
    if (isSlash) {
        delete card.noRange
        general.slashLimitDelta = slashLimitBefore
        state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, slashUsedBefore)
    }
    if (outcome && 'error' in outcome) {
        returnCardToDiscard(state, general, card, outcome.error)
        askChengenUsePrompt(state, general, remaining)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【承恩】对【${getGeneralName(target)}】使用拼点牌${cardFullName(card)}`)
    askChengenUsePrompt(state, general, remaining)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGEN_SLASH, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    if (!general.alive) return
    const initiator = state.generals[Number(ctx.dongyuan_chengen_initiatorIndex)]
    if (!initiator?.alive || initiator === general) return
    const slashCards = general.hand.filter((c) => isSlashLikeCard(c))
    if (slashCards.length === 0) return
    if (slashCards.length === 1) {
        const card = slashCards[0]
        const handIdx = general.hand.findIndex((c) => c.id === card.id)
        const outcome = engineDeps().dispatchCardUse(state, general, card, handIdx, [initiator])
        if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(general)}】【承恩】的【杀】未能使用：${outcome.error}`)
        else addLog(state, `【${getGeneralName(general)}】【承恩】对【${getGeneralName(initiator)}】使用${cardFullName(card)}`)
        return
    }
    askPickCard(
        state, general, CHENGEN_SLASH_PICK, '承恩',
        `选择一张【杀】对【${getGeneralName(initiator)}】使用`,
        {
            count: 1,
            mode: 'use',
            candidateCardIds: slashCards.map((c) => c.id),
            immediate: true,
            extra: { dongyuan_chengen_initiatorIndex: indexOfGeneral(state, initiator) },
        },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHENGEN_SLASH_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '【承恩】须选择一张【杀】' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card || !isSlashLikeCard(card)) return { error: '【承恩】只能选择手牌中的【杀】' }
    const initiator = state.generals[Number(ctx.dongyuan_chengen_initiatorIndex)]
    if (!initiator?.alive) return { error: '【承恩】目标已死亡' }
    state.pendingResponseQueue.shift()
    const handIdx = general.hand.findIndex((c) => c.id === card.id)
    const outcome = engineDeps().dispatchCardUse(state, general, card, handIdx, [initiator])
    if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(general)}】【承恩】的【杀】未能使用：${outcome.error}`)
    else addLog(state, `【${getGeneralName(general)}】【承恩】对【${getGeneralName(initiator)}】使用${cardFullName(card)}`)
}) as ResponseHandler)
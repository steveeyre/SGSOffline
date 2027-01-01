import { enterDiscardPile } from './card-loss-hooks'
/**
 * 谋孟获：击虚 / 再砺。
 *
 * 击虚——每回合限一次，挂在「使用伤害牌时」的用牌拦截链上（card-use-intercept）：
 *   使用一张伤害牌（杀、决斗、南蛮、万箭、火攻等，按 isDamageCard 判定）的瞬间接管，
 *   先观看一个目标的手牌，可用一张手牌交换其中一张；交换牌中有能响应该伤害牌的牌则摸两张。
 *   询问与交换链走完后，带 `__jixuResume` 标记重新进入 dispatchCardUse，按正常流程使用这张伤害牌。
 *   使用后若造成伤害，可把若干张牌当【决斗】对等量角色使用（逐张选目标，useVirtualDuel 结算）。
 *
 * 再砺——每回合限一次。本回合进入弃牌堆的【杀】数量等于已损体力值（且大于 0）时，
 *   可把这些【杀】交给一名角色，然后【击虚】视为未发动过。
 */
import { Card, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { askChooseTarget, askSkill, drawForGeneral } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { askPickCard } from './skill-primitives'
import { clearCentralMark, hasSkill, indexOfGeneral } from './base'
import { noteSkillUsesReset } from '../rule-reconciler'
import { registerCardUseInterceptHook } from './card-use-intercept'
import {
    JIXU,
    ZAILI,
    canRespondTo,
    cardsDiscardedThisTurn,
    engineDeps,
    isDamageCard,
    othersAlive,
} from './generals-shared'

const JIXU_RESUME = '__jixuResume'

/** 从手牌（或弃牌堆/虚拟牌注册表）里定位本次被拦截的伤害牌 */
function locateCard(state: GameState, general: GeneralInstance, cardId: string): { card?: Card; handIdx: number } {
    const handIdx = general.hand.findIndex((c) => c.id === cardId)
    if (handIdx >= 0) return { card: general.hand[handIdx], handIdx }
    const discarded = state.discard.find((c) => c.id === cardId)
    if (discarded) return { card: discarded, handIdx: -1 }
    return { handIdx: -1 }
}

/** 交换链走完（或放弃交换）后，带续跑标记把原伤害牌交回正常用牌流程 */
function resumeDispatch(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    targetIdxs: number[],
    extra: Record<string, unknown> | undefined,
): void {
    const found = locateCard(state, general, cardId)
    if (!found.card) return
    const targets = targetIdxs
        .map((i) => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    const dispatch = engineDeps().dispatchCardUse as unknown as (
        s: GameState,
        g: GeneralInstance,
        c: Card,
        idx: number,
        t: GeneralInstance[],
        e?: Record<string, unknown>,
    ) => { error: string } | void
    const outcome = dispatch(state, general, found.card, found.handIdx, targets, {
        ...(extra ?? {}),
        [JIXU_RESUME]: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(general)}】重放${cardFullName(found.card)}未成立：${outcome.error}`)
}

// ── 击虚：使用伤害牌时的用牌拦截 ─────────────────────────────
registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (extra?.[JIXU_RESUME]) return false
    if (!hasSkill(general, JIXU)) return false
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (general.jixuTurn === state.turnSerial) return false
    if (!isDamageCard(card)) return false
    // 必须是自己手里实体/虚拟的那张牌（续跑与其他技能的用牌不拦）
    if (cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    const watchCandidates = targets
        .filter((t) => t.alive && t !== general)
        .map((t) => indexOfGeneral(state, t))
    const fallbacks = othersAlive(state, general).map((g) => indexOfGeneral(state, g))
    const candidates = watchCandidates.length > 0 ? watchCandidates : fallbacks
    if (candidates.length === 0) return false
    const targetIdxs = targets.map((t) => indexOfGeneral(state, t))
    askChooseTarget(state, general, `${JIXU}_target`, '击虚', '观看一名角色的手牌并可用一张手牌交换其中一张',
        candidates, {
            menghuo_mou_jixu_cardId: card.id,
            menghuo_mou_jixu_damageName: String(card.name),
            menghuo_mou_jixu_targetIndices: targetIdxs,
            menghuo_mou_jixu_extra: extra ?? {},
        })
    addLog(state, `【${getGeneralName(general)}】可发动【击虚】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIXU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIXU)
    const cardId = String(ctx.menghuo_mou_jixu_cardId ?? '')
    const damageName = String(ctx.menghuo_mou_jixu_damageName ?? '')
    const origTargetIdxs = (ctx.menghuo_mou_jixu_targetIndices as number[] | undefined) ?? []
    const extra = (ctx.menghuo_mou_jixu_extra as Record<string, unknown> | undefined) ?? {}
    const candidates = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    // 点取消/放弃：不消耗本回合次数，原伤害牌正常使用
    if (data.action === 'decline' || data.action === 'cancel' || idx === undefined || !candidates.includes(idx)) {
        state.pendingResponseQueue.shift()
        resumeDispatch(state, general, cardId, origTargetIdxs, extra)
        return
    }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    general.jixuCardId = cardId
    general.jixuTargetIndex = idx
    addLog(state, `【${getGeneralName(general)}】【击虚】观看【${getGeneralName(target)}】的手牌：`
        + `${target.hand.map((c) => cardFullName(c)).join('、') || '（无手牌）'}`)
    const ownCands = general.hand.filter((c) => c.id !== cardId).map((c) => c.id)
    if (target.hand.length === 0 || ownCands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【击虚】${target.hand.length === 0 ? '目标没有手牌' : '你没有可交换的手牌'}，跳过交换`)
        finishJixuUse(state, general, origTargetIdxs, extra)
        return
    }
    askPickCard(state, general, `${JIXU}_swap`, '击虚', '选择一张手牌用于交换（不选则放弃交换）', {
        count: 0,
        mode: 'swap',
        candidateCardIds: ownCands,
        extra: {
            minCount: 0,
            menghuo_mou_jixu_swapStage: 'self',
            menghuo_mou_jixu_targetIndex: idx,
            menghuo_mou_jixu_damageName: damageName,
            menghuo_mou_jixu_origTargets: origTargetIdxs,
            menghuo_mou_jixu_extra: extra,
            watchHandCards: target.hand.map((c) => ({ ...c })),
            watchHandOwnerIndex: idx,
        },
    })
}) as ResponseHandler)

/** 击虚的交换：先选自己的牌，再选目标手牌中的一张，完成后进入用牌 */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JIXU}_swap`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIXU)
    const stage = String(ctx.menghuo_mou_jixu_swapStage ?? 'self')
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const targetIdx = Number(ctx.menghuo_mou_jixu_targetIndex ?? general.jixuTargetIndex ?? -1)
    const target = state.generals[targetIdx]
    const damageName = String(ctx.menghuo_mou_jixu_damageName ?? '')
    const origTargetIdxs = (ctx.menghuo_mou_jixu_origTargets as number[] | undefined) ?? []
    const extra = (ctx.menghuo_mou_jixu_extra as Record<string, unknown> | undefined) ?? {}
    if (stage === 'self') {
        const card = ids.length > 0 ? general.hand.find((c) => c.id === ids[0]) : undefined
        if (!card) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(general)}】【击虚】放弃交换`)
            finishJixuUse(state, general, origTargetIdxs, extra)
            return
        }
        state.pendingResponseQueue.shift()
        general.jixuSwapCardId = card.id
        askPickCard(state, general, `${JIXU}_swap`, '击虚',
            `选择【${getGeneralName(target!)}】的一张手牌交换（不选则放弃）`, {
                count: 0,
                mode: 'swap',
                candidateCardIds: (target?.hand ?? []).map((c) => c.id),
                extra: {
                    minCount: 0,
                    menghuo_mou_jixu_swapStage: 'foe',
                    menghuo_mou_jixu_targetIndex: targetIdx,
                    menghuo_mou_jixu_damageName: damageName,
                    menghuo_mou_jixu_origTargets: origTargetIdxs,
                    menghuo_mou_jixu_extra: extra,
                    watchHandCards: (target?.hand ?? []).map((c) => ({ ...c })),
                    watchHandOwnerIndex: targetIdx,
                },
            })
        return
    }
    state.pendingResponseQueue.shift()
    const selfCard = general.hand.find((c) => c.id === general.jixuSwapCardId)
    const foeCard = target?.hand.find((c) => c.id === ids[0])
    let responded = false
    if (selfCard && foeCard && target) {
        const selfAt = general.hand.indexOf(selfCard)
        const foeAt = target.hand.indexOf(foeCard)
        general.hand.splice(selfAt, 1, foeCard)
        target.hand.splice(foeAt, 1, selfCard)
        addLog(state, `【${getGeneralName(general)}】【击虚】用${cardFullName(selfCard)}换得【${getGeneralName(target)}】的${cardFullName(foeCard)}`)
        responded = canRespondTo(selfCard, damageName) || canRespondTo(foeCard, damageName)
    }
    general.jixuSwapCardId = undefined
    if (responded) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【击虚】交换牌中有能响应此伤害牌的牌，摸${drawn.length}张牌`)
    }
    finishJixuUse(state, general, origTargetIdxs, extra)
}) as ResponseHandler)

/** 交换结算完：记次并把原伤害牌交回正常流程，挂上「造成伤害后可转决斗」的询问 */
function finishJixuUse(state: GameState, general: GeneralInstance, origTargetIdxs: number[], extra: Record<string, unknown> | undefined): void {
    const cardId = general.jixuCardId
    const cardIdx = cardId ? general.hand.findIndex((c) => c.id === cardId) : -1
    if (cardIdx < 0) {
        addLog(state, `【${getGeneralName(general)}】【击虚】那张伤害牌已不在手牌里`)
        general.jixuCardId = undefined
        return
    }
    general.jixuTurn = state.turnSerial
    general.jixuDamageCardId = cardId
    general.jixuDamageDone = false
    general.jixuCardId = undefined
    resumeDispatch(state, general, cardId!, origTargetIdxs, extra)
    askSkill(state, general, `${JIXU}_duel`, '击虚',
        '若此牌造成了伤害，可将若干张牌当【决斗】对等量角色使用',
        { options: [{ action: 'jixu_duel', label: '将若干张牌当【决斗】使用' }, { action: 'decline', label: '不发动' }] },
        false)
}

/** 击虚：这张伤害牌造成伤害后置标记 */
registerDamageHook((state, attacker, target, amount, info) => {
    void state
    void target
    if (!attacker || !info?.cardId) return amount
    if (attacker.jixuDamageCardId !== info.cardId) return amount
    attacker.jixuDamageDone = true
    return amount
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${JIXU}_duel`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'jixu_duel') {
        general.jixuDamageCardId = undefined
        return
    }
    if (!general.jixuDamageDone) {
        addLog(state, `【${getGeneralName(general)}】【击虚】此牌未造成伤害，不能转为【决斗】`)
        general.jixuDamageCardId = undefined
        return
    }
    general.jixuDamageCardId = undefined
    if (general.hand.length === 0) return
    askPickCard(state, general, `${JIXU}_duel_pick`, '击虚', '选择若干张牌当【决斗】使用（至少一张，每张对一个角色）', {
        count: general.hand.length,
        mode: 'duel',
        candidateCardIds: general.hand.map((c) => c.id),
        extra: { minCount: 1, mandatory: true },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JIXU}_duel_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length === 0) return { error: '请选择至少一张牌' }
    state.pendingResponseQueue.shift()
    general.jixuDuelCards = ids.filter((id) => general.hand.some((c) => c.id === id))
    askJixuDuelTarget(state, general)
}) as ResponseHandler)

/** 逐张选目标，每张牌结算成一次【决斗】 */
function askJixuDuelTarget(state: GameState, general: GeneralInstance): void {
    const queue = general.jixuDuelCards ?? []
    if (queue.length === 0) {
        general.jixuDuelCards = undefined
        return
    }
    const cands = othersAlive(state, general).map((g) => state.generals.indexOf(g))
    if (cands.length === 0) {
        general.jixuDuelCards = undefined
        return
    }
    const head = general.hand.find((c) => c.id === queue[0])
    askChooseTarget(state, general, `${JIXU}_duel_target`, '击虚',
        `将${head ? cardFullName(head) : '一张牌'}当【决斗】对一名角色使用`, cands)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIXU}_duel_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIXU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const queue = general.jixuDuelCards ?? []
    const cardIdx = general.hand.findIndex((c) => c.id === queue[0])
    if (cardIdx < 0) {
        general.jixuDuelCards = queue.slice(1)
        askJixuDuelTarget(state, general)
        return
    }
    const card = general.hand.splice(cardIdx, 1)[0]
    enterDiscardPile(state, card)
    general.jixuDuelCards = queue.slice(1)
    addLog(state, `【${getGeneralName(general)}】【击虚】将${cardFullName(card)}当【决斗】对【${getGeneralName(state.generals[idx])}】使用`)
    const result = engineDeps().useVirtualDuel(state, general, idx, '击虚')
    if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】【击虚】${result.error}`)
    askJixuDuelTarget(state, general)
}) as ResponseHandler)

// ── 再砺 ───────────────────────────────────────────────────
registerSkillHandler(ZAILI, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.zailiTurn === state.turnSerial) return { error: '本回合已发动过【再砺】' }
    const lost = general.maxHp - general.hp
    if (lost <= 0) return { error: '你没有已损失的体力值' }
    const slashes = cardsDiscardedThisTurn(state).filter((c) => isSlashCard(c))
    if (slashes.length !== lost) {
        return { error: `本回合弃牌堆里有${slashes.length}张【杀】，不等于已损体力值${lost}` }
    }
    // 记次与重置【击虚】都推到真正交出【杀】之后（见下面的 _target 响应）：
    // 点取消不该消耗本回合机会，也不该把【击虚】的额度白白还回去。
    askChooseTarget(state, general, `${ZAILI}_target`, '再砺',
        `把本回合弃牌堆里的${slashes.length}张【杀】交给一名角色，然后【击虚】视为未发动过`,
        state.generals.filter((g) => g.alive).map((g) => indexOfGeneral(state, g)))
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZAILI}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZAILI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    // 点「取消」= 不发动：询问直接撤掉，不记次、不动【击虚】
    if (idx === undefined) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【再砺】放弃发动`)
        return
    }
    if (!cands.includes(idx)) return { error: '请选择一名合法角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const slashes = cardsDiscardedThisTurn(state).filter((c) => isSlashCard(c))
    for (const card of slashes) {
        const at = state.discard.findIndex((c) => c.id === card.id)
        if (at >= 0) {
            state.discard.splice(at, 1)
            clearCentralMark(card)
            target.hand.push(card)
        }
    }
    // 真正交出【杀】之后才算用掉本回合这一次，并把【击虚】恢复成未发动
    general.zailiTurn = state.turnSerial
    general.jixuTurn = undefined
    noteSkillUsesReset(state, general, JIXU)
    addLog(state, `【${getGeneralName(general)}】【再砺】把${slashes.length}张【杀】交给【${getGeneralName(target)}】，【击虚】视为未发动过`)
}) as ResponseHandler)

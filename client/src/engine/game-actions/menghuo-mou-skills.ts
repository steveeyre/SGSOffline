/**
 * 谋孟获：击虚 / 再砺。
 *
 * 击虚——每回合限一次。
 *   【差异】原文是「你使用伤害牌时」拦在通用用牌流程里；中途弹询问会打断结算，
 *   这里落成出牌阶段主动入口：选一张伤害牌 → 选一个目标 → 观看其手牌（写入日志）
 *   → 自己选一张手牌、再选目标一张手牌交换 → 若两张交换牌中有能响应该伤害牌的牌，摸两张
 *   → 按正常流程使用这张伤害牌。
 *   使用后若造成伤害，可把任意张手牌当【决斗】对等量角色使用（逐张选目标，用 useVirtualDuel 结算）。
 *
 * 再砺——每回合限一次。本回合进入弃牌堆的【杀】数量等于已损体力值（且大于 0）时，
 *   可把这些【杀】交给一名角色，然后【击虚】视为未发动过。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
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
import {
    JIXU,
    ZAILI,
    canRespondTo,
    cardsDiscardedThisTurn,
    engineDeps,
    isDamageCard,
    othersAlive,
} from './generals-shared'

registerSkillHandler(JIXU, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.jixuTurn === state.turnSerial) return { error: '本回合已发动过【击虚】' }
    const damageIds = general.hand.filter((c) => isDamageCard(c)).map((c) => c.id)
    if (damageIds.length === 0) return { error: '你没有伤害牌' }
    if (othersAlive(state, general).length === 0) return { error: '没有其他角色' }
    askPickCard(state, general, `${JIXU}_pick`, '击虚', '选择一张伤害牌', {
        count: 1,
        mode: 'use',
        candidateCardIds: damageIds,
    })
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JIXU}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张伤害牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card || !isDamageCard(card)) return { error: '请选择一张伤害牌' }
    state.pendingResponseQueue.shift()
    general.jixuCardId = card.id
    askChooseTarget(state, general, `${JIXU}_target`, '击虚', '选择这张伤害牌的目标',
        othersAlive(state, general).map((g) => state.generals.indexOf(g)))
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIXU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIXU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    general.jixuTargetIndex = idx
    const card = general.hand.find((c) => c.id === general.jixuCardId)
    const cardName = String(card?.name ?? '')
    addLog(state, `【${getGeneralName(general)}】【击虚】观看【${getGeneralName(target)}】的手牌：`
        + `${target.hand.map((c) => cardFullName(c)).join('、') || '（无手牌）'}`)
    const ownCands = general.hand.filter((c) => c.id !== general.jixuCardId).map((c) => c.id)
    if (target.hand.length === 0 || ownCands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【击虚】${target.hand.length === 0 ? '目标没有手牌' : '你没有可交换的手牌'}，跳过交换`)
        finishJixuUse(state, general, idx)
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
            menghuo_mou_jixu_damageName: cardName,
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
    const cardName = String(ctx.menghuo_mou_jixu_damageName ?? '')
    if (stage === 'self') {
        const card = ids.length > 0 ? general.hand.find((c) => c.id === ids[0]) : undefined
        if (!card) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(general)}】【击虚】放弃交换`)
            finishJixuUse(state, general, targetIdx)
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
                    menghuo_mou_jixu_damageName: cardName,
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
        responded = canRespondTo(selfCard, cardName) || canRespondTo(foeCard, cardName)
    }
    general.jixuSwapCardId = undefined
    if (responded) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【击虚】交换牌中有能响应此伤害牌的牌，摸${drawn.length}张牌`)
    }
    finishJixuUse(state, general, targetIdx)
}) as ResponseHandler)

/** 交换结算完：按正常流程使用这张伤害牌，并挂上「造成伤害后可转决斗」的询问 */
function finishJixuUse(state: GameState, general: GeneralInstance, targetIdx: number): void {
    const cardId = general.jixuCardId
    const cardIdx = general.hand.findIndex((c) => c.id === cardId)
    if (cardIdx < 0) {
        addLog(state, `【${getGeneralName(general)}】【击虚】那张伤害牌已不在手牌里`)
        general.jixuCardId = undefined
        return
    }
    general.jixuTurn = state.turnSerial
    general.jixuDamageCardId = cardId
    general.jixuDamageDone = false
    general.jixuCardId = undefined
    const target = state.generals[targetIdx]
    // 交换用的「目标」只决定看谁的手牌；群体伤害牌（南蛮入侵 / 万箭齐发）按正常流程全体结算，
    // 这里传下去的单个目标会被引擎忽略，不会缩成单体。
    const result = engineDeps().dispatchCardUse(state, general, general.hand[cardIdx], cardIdx, target ? [target] : [])
    if (result && 'error' in result) {
        addLog(state, `【${getGeneralName(general)}】【击虚】${result.error}`)
        general.jixuDamageCardId = undefined
        return
    }
    askSkill(state, general, `${JIXU}_duel`, '击虚',
        '若此牌造成了伤害，可将若干张牌当【决斗】对等量角色使用',
        { options: [{ action: 'jixu_duel', label: '将若干张牌当【决斗】使用' }] },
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
    state.discard.push(card)
    general.jixuDuelCards = queue.slice(1)
    addLog(state, `【${getGeneralName(general)}】【击虚】将${cardFullName(card)}当【决斗】对【${getGeneralName(state.generals[idx])}】使用`)
    const result = engineDeps().useVirtualDuel(state, general, idx, '击虚')
    if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】【击虚】${result.error}`)
    askJixuDuelTarget(state, general)
}) as ResponseHandler)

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

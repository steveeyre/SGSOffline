/**
 * 界曹节（乱斗池）：
 *   守玺：每回合限一次，当你成为伤害牌的目标后，可弃置包含伤害牌同名牌的任意张手牌，
 *         对使用者造成 1 点伤害；然后若此牌未对你造成伤害，你摸牌至手牌上限。
 *   惠民：出牌阶段限一次，令你与任意手牌数不大于体力值的其他角色各摸一张牌，
 *         然后你的手牌上限 +X 至你的下个回合开始（X 为这些角色数，含你）。
 */
import { Card, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerCardTargetedHook } from '../rule-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerAutoExecute } from './auto-execute'
import { askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { isDamageCard } from './generals-shared'

export const CAOJIE_JIE_SHOUXI = 'caojie_jie_shouxi'
export const CAOJIE_JIE_HUIMIN = 'caojie_jie_huimin'
const SHOUXI_PICK = 'caojie_jie_shouxi_pick'
const SHOUXI_SETTLE = 'caojie_jie_shouxi_settle'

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

// ─────────────────────────── 守玺：成为伤害牌目标后 ───────────────────────────

registerCardTargetedHook((state, user, card, targets) => {
    if (!isDamageCard(card)) return
    const userIdx = indexOfGeneral(state, user)
    for (const target of targets) {
        if (!target?.alive || target === user) continue
        if (!hasSkill(target, CAOJIE_JIE_SHOUXI)) continue
        if (target.caojieJieShouxiUsedTurn === state.turnSerial) continue
        if (!target.hand.some((c) => String(c.name) === String(card.name))) continue
        const targetIdx = indexOfGeneral(state, target)
        const duplicated = state.pendingResponseQueue.some((p) => {
            const ctx = pendingCtx(p)
            return p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
                && ctx.skillId === CAOJIE_JIE_SHOUXI
                && ctx.caojie_jie_shouxi_cardId === card.id
                && p.targetGeneralIndex === targetIdx
        })
        if (duplicated) continue
        askSkill(
            state, target, CAOJIE_JIE_SHOUXI, '守玺',
            `弃置包含${cardFullName(card)}的任意张手牌，对【${getGeneralName(user)}】造成1点伤害；若此牌未对你造成伤害，你摸牌至手牌上限`,
            {
                options: [
                    { action: 'confirm', label: '发动守玺' },
                    { action: 'decline', label: '不发动' },
                ],
                caojie_jie_shouxi_cardId: card.id,
                caojie_jie_shouxi_cardName: String(card.name),
                caojie_jie_shouxi_cardLabel: cardFullName(card),
                caojie_jie_shouxi_userIndex: userIdx,
            },
            true,
        )
        addLog(state, `【${getGeneralName(target)}】可发动【守玺】（${cardFullName(card)}）`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOJIE_JIE_SHOUXI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (data.action === 'decline' || data.action === 'cancel') {
        state.pendingResponseQueue.shift()
        return
    }
    if (!general.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const cardId = String(ctx.caojie_jie_shouxi_cardId ?? '')
    const cardName = String(ctx.caojie_jie_shouxi_cardName ?? '')
    const cardLabel = String(ctx.caojie_jie_shouxi_cardLabel ?? cardName)
    const userIndex = Number(ctx.caojie_jie_shouxi_userIndex)
    const user = state.generals[userIndex]
    if (!cardId || !cardName || !user?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (!general.hand.some((c) => String(c.name) === cardName)) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    general.caojieJieShouxiUsedTurn = state.turnSerial
    askPickCard(
        state, general, SHOUXI_PICK, '守玺',
        `弃置任意张手牌（须包含至少一张${cardLabel}），对【${getGeneralName(user)}】造成1点伤害`,
        {
            count: general.hand.length,
            mode: 'discard',
            candidateCardIds: general.hand.map((c) => c.id),
            immediate: true,
            extra: {
                minCount: 1,
                exactCount: false,
                mandatory: true,
                caojie_jie_shouxi_cardId: cardId,
                caojie_jie_shouxi_cardName: cardName,
                caojie_jie_shouxi_cardLabel: cardLabel,
                caojie_jie_shouxi_userIndex: userIndex,
            },
        },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, SHOUXI_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length === 0) return { error: '【守玺】至少弃置一张手牌' }
    if (ids.some((id) => !general.hand.some((c) => c.id === id))) {
        return { error: '【守玺】只能弃置手牌' }
    }
    const cardName = String(ctx.caojie_jie_shouxi_cardName ?? '')
    const cardId = String(ctx.caojie_jie_shouxi_cardId ?? '')
    const cardLabel = String(ctx.caojie_jie_shouxi_cardLabel ?? cardName)
    const userIndex = Number(ctx.caojie_jie_shouxi_userIndex)
    const picked: Card[] = []
    for (const id of ids) {
        const idx = general.hand.findIndex((c) => c.id === id)
        if (idx >= 0) picked.push(general.hand.splice(idx, 1)[0])
    }
    if (!picked.some((c) => String(c.name) === cardName)) {
        // 校验失败：把刚拿起的牌放回手牌
        general.hand.push(...picked)
        return { error: `【守玺】弃置的牌中须包含至少一张与伤害牌同名的牌` }
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, picked)
    addLog(state, `【${getGeneralName(general)}】【守玺】弃置${picked.map(cardFullName).join('、')}`)

    const user = state.generals[userIndex]
    if (user?.alive) {
        addLog(state, `【${getGeneralName(general)}】【守玺】对【${getGeneralName(user)}】造成1点伤害`)
        dealDamage(state, general, user, 1)
    }

    general.caojieJieShouxiCardId = cardId
    general.caojieJieShouxiDamaged = false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: SHOUXI_SETTLE,
            skillName: '守玺',
            autoExecute: true,
            caojie_jie_shouxi_cardId: cardId,
            caojie_jie_shouxi_cardLabel: cardLabel,
        },
    })
}) as ResponseHandler)

registerDamageAftershock('afterDamageSettled', 240, ({ target, amount, damageCardId }) => {
    if (amount <= 0 || !damageCardId) return
    if (!hasSkill(target, CAOJIE_JIE_SHOUXI)) return
    if (target.caojieJieShouxiCardId === damageCardId) target.caojieJieShouxiDamaged = true
})

registerAutoExecute(SHOUXI_SETTLE, (state, general, _pending, ctx) => {
    const cardId = ctx.caojie_jie_shouxi_cardId as string | undefined
    const damaged = !!general.caojieJieShouxiDamaged
    const cardLabel = String(ctx.caojie_jie_shouxi_cardLabel ?? '伤害牌')
    if (!cardId || general.caojieJieShouxiCardId === cardId) {
        general.caojieJieShouxiCardId = undefined
        general.caojieJieShouxiDamaged = false
    }
    if (!general.alive) return
    if (damaged) {
        addLog(state, `【${getGeneralName(general)}】【守玺】${cardLabel}已对其造成伤害，不摸牌`)
        return
    }
    const limit = getHandLimit(general, state.generals)
    const need = Math.max(0, limit - general.hand.length)
    if (need > 0) {
        const drawn = drawForGeneral(state, general, need)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【守玺】${cardLabel}未对其造成伤害，摸${drawn.length}张牌至手牌上限（${limit}）`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【守玺】${cardLabel}未对其造成伤害，手牌已达上限（${limit}）`)
    }
})

// ─────────────────────────── 惠民：出牌阶段限一次 ───────────────────────────

registerSkillHandler(CAOJIE_JIE_HUIMIN, ((state, general, _data) => {
    if (!general.alive) return { error: '角色已死亡' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general) || state.turnPhase !== TurnPhase.ACTION) {
        return { error: '只能在你的出牌阶段发动【惠民】' }
    }
    const key = currentPhaseKey(state)
    if (general.caojieJieHuiminUsedPhase === key) return { error: '本阶段已发动过【惠民】' }
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length <= g.hp)
        .map(({ idx }) => idx)
    const extra: Record<string, unknown> = {
        options: [
            { action: 'confirm', label: '发动惠民' },
            { action: 'decline', label: '不发动' },
        ],
    }
    if (candidates.length > 0) {
        extra.targetSelectOnActivate = true
        extra.minTargets = 0
        extra.maxTargets = candidates.length
        extra.targetCandidates = candidates
    }
    askSkill(
        state, general, CAOJIE_JIE_HUIMIN, '惠民',
        '令你与任意手牌数小于等于体力值的其他角色各摸一张牌，然后你的手牌上限+X至你的下个回合开始（X为这些角色数）',
        extra,
        true,
    )
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOJIE_JIE_HUIMIN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.action === 'cancel') return
    if (!general.alive) return
    const key = currentPhaseKey(state)
    const picked = readTargets(data).filter((idx) => {
        const g = state.generals[idx]
        return !!g && g.alive && g !== general && g.hand.length <= g.hp
    })
    const targetIndices = [indexOfGeneral(state, general), ...picked.filter((idx, k, arr) => arr.indexOf(idx) === k && idx !== indexOfGeneral(state, general))]
    const targets = targetIndices.map((idx) => state.generals[idx]).filter((g): g is NonNullable<typeof g> => !!g?.alive)
    for (const g of targets) {
        const drawn = drawForGeneral(state, g, 1)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【惠民】令【${getGeneralName(g)}】摸${drawn.length}张牌`)
    }
    general.caojieJieHuiminUsedPhase = key
    general.caojieJieHuiminBonus = (general.caojieJieHuiminBonus ?? 0) + targets.length
    addLog(state, `【${getGeneralName(general)}】【惠民】手牌上限+${targets.length}至其下个回合开始`)
}) as ResponseHandler)
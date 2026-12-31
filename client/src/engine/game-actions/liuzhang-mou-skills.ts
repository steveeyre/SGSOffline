/**
 * 技能实现：谋刘璋（据土 / 仁善）。
 *
 * 据土①「受到伤害时」走伤害拦截钩子（同积善）：命中即由询问接管，放弃时把这次伤害原样
 * 结算回去（带 `skipJutu` 令牌，避免恢复结算时再问一遍）；发动后不恢复结算＝伤害被防止。
 * 据土②「每回合结束时」随 `runEndPhaseSkills`（结束阶段开头）结算，与勤慎同一落点。
 * 仁善是出牌阶段的主动技：一张手牌交给手牌数不大于自己的其他角色，每回合上限 X = 体力值。
 */
import { Card, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { askSkill, dealDamage, drawForGeneral } from './damage';
import { registerDamageInterceptHook } from './damage-hook-registry';
import { askPickCard } from './skill-primitives'
import { resolveSkillX } from './skill-x'

const JUTU = 'liuzhang_mou_jutu'
const JUTU_PICK = 'liuzhang_mou_jutu_pick'
const JUTU_DRAW = 'liuzhang_mou_jutu_draw'
const RENSHAN = 'liuzhang_mou_renshan'

/** 手牌里的红色牌（据土①的代价） */
function redHandCards(general: GeneralInstance): Card[] {
    return general.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
}

type DamageOptsLike = Record<string, unknown>

// ── 据土①：受到伤害时，手牌数大于体力值可弃一张红色牌防止此伤害 ──
registerDamageInterceptHook(({ state, attacker, target, amount, damageCardId, resumeOpts }) => {
    if (amount <= 0 || !target.alive) return false
    if (!hasSkill(target, JUTU)) return false
    if (target.hand.length <= target.hp) return false
    if ((resumeOpts as DamageOptsLike | undefined)?.skipJutu) return false
    const reds = redHandCards(target)
    if (reds.length === 0) return false
    const targetIdx = indexOfGeneral(state, target)
    askSkill(state, target, JUTU, '据土',
        `弃置一张红色牌，防止受到的 ${amount} 点伤害？`, {
            options: [
                { action: 'confirm', label: '发动：弃一张红色牌，防止此伤害' },
                { action: 'decline', label: '不发动' },
            ],
            liuzhang_mou_jutu_targetIndex: targetIdx,
            liuzhang_mou_jutu_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
            liuzhang_mou_jutu_amount: amount,
            liuzhang_mou_jutu_cardId: damageCardId,
            liuzhang_mou_jutu_opts: resumeOpts,
        })
    addLog(state, `【${getGeneralName(target)}】可发动【据土】防止 ${amount} 点伤害`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JUTU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JUTU)
    state.pendingResponseQueue.shift()
    const target = state.generals[ctx.liuzhang_mou_jutu_targetIndex ?? -1]
    const attacker = state.generals[ctx.liuzhang_mou_jutu_attackerIndex ?? -1] ?? null
    const amount = ctx.liuzhang_mou_jutu_amount ?? 1
    const resumeOpts = (ctx.liuzhang_mou_jutu_opts as DamageOptsLike | undefined) ?? {}
    const resume = () => {
        if (!target?.alive) return
        dealDamage(state, attacker, target, amount, ctx.liuzhang_mou_jutu_cardId,
            { ...resumeOpts, skipJutu: true } as any)
    }
    if (String(data.action ?? '') !== 'confirm' || !target?.alive) {
        if (target?.alive) addLog(state, `【${getGeneralName(general)}】放弃发动【据土】`)
        resume()
        return
    }
    const reds = redHandCards(target)
    if (reds.length === 0) {
        resume()
        return
    }
    askPickCard(state, target, JUTU_PICK, '据土', '弃置一张红色牌，防止此伤害', {
        count: 1,
        mode: 'discard',
        candidateCardIds: reds.map((c) => c.id),
        extra: {
            liuzhang_mou_jutu_targetIndex: ctx.liuzhang_mou_jutu_targetIndex,
            liuzhang_mou_jutu_attackerIndex: ctx.liuzhang_mou_jutu_attackerIndex,
            liuzhang_mou_jutu_amount: amount,
            liuzhang_mou_jutu_cardId: ctx.liuzhang_mou_jutu_cardId,
            liuzhang_mou_jutu_opts: resumeOpts,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, JUTU_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JUTU)
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张红色牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return { error: '【据土】只能弃置红色牌' }
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, card.id)
    if ('error' in detached) return detached
    discardCardsOf(state, general, [detached])
    addLog(state, `【${getGeneralName(general)}】【据土】弃置${cardFullName(detached)}，`
        + `防止了 ${ctx.liuzhang_mou_jutu_amount ?? 1} 点伤害`)
}) as ResponseHandler)

// ── 据土②：每回合结束时，本回合未受伤且手牌数不大于体力值 → 可摸两张 ──
export function maybeLiuzhangMouJutuEnd(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, JUTU)) continue
        if ((g.damageTakenThisTurn ?? 0) > 0) continue
        if (g.hand.length > g.hp) continue
        if (g.jutuDrawTurn === state.turnSerial) continue
        g.jutuDrawTurn = state.turnSerial
        askSkill(state, g, JUTU_DRAW, '据土',
            '本回合你未受到过伤害，且手牌数不大于体力值：摸两张牌？', {
                options: [
                    { action: 'confirm', label: '摸两张牌' },
                    { action: 'decline', label: '不摸' },
                ],
            })
        addLog(state, `【${getGeneralName(g)}】可发动【据土】摸两张牌`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JUTU_DRAW, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【据土】摸${drawn.length}张牌`)
}) as ResponseHandler)

// ── 仁善：每回合限 X 次（X = 体力值），交给手牌数不大于你的一名其他角色一张牌 ──
const runRenshan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, RENSHAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const idx = (data.targetIndices ?? [])[0]
    if (idx === undefined) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    if (target === general) return { error: '【仁善】不能选择自己' }
    if (target.hand.length > general.hand.length) {
        return { error: `【仁善】只能交给手牌数不大于你的角色（对方 ${target.hand.length} 张，你 ${general.hand.length} 张）` }
    }
    if (general.renshanTurn !== state.turnSerial) {
        general.renshanTurn = state.turnSerial
        general.renshanCount = 0
    }
    const limit = resolveSkillX(state, general, RENSHAN, 'x', Math.max(1, general.hp))
    if ((general.renshanCount ?? 0) >= limit) {
        return { error: `本回合【仁善】已发动 ${limit} 次（X 为你的体力值）` }
    }
    const cardIds = data.cardIds ?? []
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    const detached = detachCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in detached) return detached
    target.hand.push(detached)
    general.renshanCount = (general.renshanCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【仁善】将${cardFullName(detached)}交给`
        + `【${getGeneralName(target)}】（本回合第 ${general.renshanCount}/${limit} 次）`)
    return
}
registerSkillHandler(RENSHAN, runRenshan)

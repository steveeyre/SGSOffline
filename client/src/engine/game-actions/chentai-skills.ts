/**
 * 陈泰（乱斗池）：
 *   救陷：出牌阶段限一次，重铸一半手牌（向上取整），视为对一名其他角色使用【决斗】；
 *         此【决斗】造成伤害后，可令其攻击范围内的一名其他角色回复 1 点体力。
 *   沉勇：结束阶段，可摸 X 张牌（X 为本回合使用过牌的类别数）。
 */
import {
    Card, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerDamageAftershock } from './damage-aftershock'
import { askChooseTarget, askSkill, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { handleTrickCard } from './card-play-tricks'
import { currentPhaseKey, hasSkill, indexOfGeneral, recoverHp } from './base'

export const CHENTAI_JIUXIAN = 'chentai_jiuxian'
export const CHENTAI_CHENYONG = 'chentai_chenyong'
const JIUXIAN_PICK = 'chentai_jiuxian_pick'
const JIUXIAN_TARGET = 'chentai_jiuxian_target'
const JIUXIAN_HEAL = 'chentai_jiuxian_heal'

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

// ─────────────────────────── 救陷 ───────────────────────────

registerSkillHandler(CHENTAI_JIUXIAN, ((state, general) => {
    if (!general.alive) return { error: '角色已死亡' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general) || state.turnPhase !== TurnPhase.ACTION) {
        return { error: '只能在你的出牌阶段发动【救陷】' }
    }
    const key = currentPhaseKey(state)
    if (general.chentaiJiuxianUsedPhase === key) return { error: '本阶段已发动过【救陷】' }
    if (general.hand.length === 0) return { error: '没有手牌可供重铸' }
    const opponents = state.generals.filter((g) => g.alive && g !== general)
    if (opponents.length === 0) return { error: '没有可指定为【决斗】目标的其他角色' }
    const count = Math.ceil(general.hand.length / 2)
    askPickCard(
        state, general, JIUXIAN_PICK, '救陷',
        `重铸一半手牌（向上取整，共${count}张），然后视为使用一张【决斗】`,
        {
            count,
            mode: 'recast',
            candidateCardIds: general.hand.map((c) => c.id),
            immediate: true,
            extra: {
                minCount: count,
                exactCount: true,
                mandatory: true,
                chentai_jiuxian_count: count,
            },
        },
    )
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, JIUXIAN_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const count = Math.max(0, Number(ctx.chentai_jiuxian_count ?? Math.ceil(general.hand.length / 2)))
    const ids = readIds(data)
    if (ids.length !== count) return { error: `【救陷】须重铸${count}张手牌` }
    if (ids.some((id) => !general.hand.some((c) => c.id === id))) {
        return { error: '【救陷】只能重铸手牌' }
    }
    state.pendingResponseQueue.shift()
    const recast: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return { error: `【救陷】${removed.error}` }
        recast.push(removed)
    }
    const drawn = drawForGeneral(state, general, recast.length)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【救陷】重铸${recast.map(cardFullName).join('、')}，摸${drawn.length}张牌`)
    general.chentaiJiuxianUsedPhase = currentPhaseKey(state)

    if (!general.alive) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    askChooseTarget(
        state, general, JIUXIAN_TARGET, '救陷',
        '选择一名其他角色，视为对其使用一张【决斗】',
        candidates,
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, JIUXIAN_TARGET, ((state, general, pending, data) => {
    const targetIdx = readTargets(data)[0]
    if (targetIdx === undefined) return { error: '【救陷】请选择一名其他角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '【救陷】目标无效' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const duelCard: Card = {
        id: `virtual_chentai_jiuxian_${state.log.length}_${targetIdx}_${state.turnSerial ?? 0}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.TRICK,
        name: TrickCardName.DUEL,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    general.chentaiJiuxianDuelCardId = duelCard.id
    general.chentaiJiuxianDuelTargetIndex = targetIdx
    addLog(state, `【${getGeneralName(general)}】【救陷】视为对【${getGeneralName(target)}】使用一张【决斗】`)
    const result = handleTrickCard(state, general, duelCard, -1, [target]) as { error?: string } | void
    if (result && 'error' in result && result.error) {
        addLog(state, `【救陷】的【决斗】未能使用：${result.error}`)
        general.chentaiJiuxianDuelCardId = undefined
        general.chentaiJiuxianDuelTargetIndex = undefined
    }
}) as ResponseHandler)

registerDamageAftershock('afterDamageSettled', 250, ({ state, attacker, target, amount, damageCardId }) => {
    if (amount <= 0 || !attacker || !damageCardId) return
    if (!hasSkill(attacker, CHENTAI_JIUXIAN)) return
    if (attacker.chentaiJiuxianDuelCardId !== damageCardId) return
    const duelTargetIdx = attacker.chentaiJiuxianDuelTargetIndex
    const duelTarget = duelTargetIdx !== undefined ? state.generals[duelTargetIdx] : undefined
    if (!duelTarget || duelTarget !== target) return
    attacker.chentaiJiuxianDuelCardId = undefined
    attacker.chentaiJiuxianDuelTargetIndex = undefined
    if (!attacker.alive || !duelTarget.alive) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== duelTargetIdx && getAttackRange(duelTarget, g, state.generals).inRange)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: JIUXIAN_HEAL,
            skillName: '救陷',
            description: `可令【${getGeneralName(duelTarget)}】攻击范围内的一名其他角色回复1点体力`,
            candidateIndices: candidates,
            mandatory: false,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, JIUXIAN_HEAL, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (data.action === 'decline' || data.action === 'cancel') {
        state.pendingResponseQueue.shift()
        return
    }
    const targetIdx = readTargets(data)[0]
    if (targetIdx === undefined) return { error: '【救陷】请选择一名角色或放弃' }
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!candidates.includes(targetIdx)) return { error: '【救陷】只能选择目标攻击范围内的一名其他角色' }
    const chosen = state.generals[targetIdx]
    if (!chosen?.alive) return { error: '【救陷】目标已死亡' }
    state.pendingResponseQueue.shift()
    const healed = recoverHp(state, chosen, 1)
    if (healed > 0) {
        addLog(state, `【${getGeneralName(general)}】【救陷】令【${getGeneralName(chosen)}】回复${healed}点体力`)
    }
}) as ResponseHandler)

// ─────────────────────────── 沉勇 ───────────────────────────

/** 结束阶段：沉勇（陈泰） */
export function maybeChentaiChenyongEnd(state: import('sgsoffline-shared').GameState, general: import('sgsoffline-shared').GeneralInstance): void {
    if (!general.alive || !hasSkill(general, CHENTAI_CHENYONG)) return
    const key = currentPhaseKey(state)
    if (general.chentaiChenyongAskedPhase === key) return
    const x = new Set(general.usedCardCategories ?? []).size
    if (x <= 0) return
    general.chentaiChenyongAskedPhase = key
    askSkill(
        state, general, CHENTAI_CHENYONG, '沉勇',
        `结束阶段：你可以摸${x}张牌（本回合使用过${x}种类别的牌）`,
        {
            options: [
                { action: 'confirm', label: '发动沉勇' },
                { action: 'decline', label: '不发动' },
            ],
            chentai_chenyong_count: x,
            endPhaseSkill: true,
        },
        false,
    )
    addLog(state, `【${getGeneralName(general)}】可发动【沉勇】（摸${x}张牌）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENTAI_CHENYONG, ((state, general, pending, data) => {
    if (data.action === 'decline' || data.action === 'cancel') {
        state.pendingResponseQueue.shift()
        return
    }
    const ctx = pendingCtx(pending)
    const x = Math.max(0, Number(ctx.chentai_chenyong_count ?? 0))
    state.pendingResponseQueue.shift()
    if (!general.alive || x <= 0) return
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【沉勇】摸${drawn.length}张牌`)
}) as ResponseHandler)
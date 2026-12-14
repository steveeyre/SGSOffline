/**
 * 谋公孙瓒：剿狄 / 保京（乱斗池第二十一批）。
 *
 * 剿狄（锁定技）：
 * ①你的攻击范围为体力值数 —— 落在 `getAttackRange` 的基数上（`jiaodiActive` 判据）；
 * ②当你使用【杀】指定一名角色为唯一目标时（口径：两个「/」按反向配对）：
 *    - 其攻击范围不大于你 → 你对其造成的伤害 +1，然后额外指定一名角色为目标；
 *    - 其攻击范围不小于你 → 你弃置其区域内的一张牌，然后获得其一张手牌。
 *   「额外指定目标」走讲用牌挂起 + 恢复（`maybeJiaodiDefer`）：解析出的第二个目标并进同一次
 *   【杀】结算；视为使用的【杀】没有实体手牌可重新进入用牌入口，只给另外两个分句。
 *
 * 保京（出牌阶段限一次）：令一名其他角色的攻击范围 +1 或 -1，直到你的下个出牌阶段开始。
 * 口径：增减值记在被调整角色身上（`baojingMod`），施放者座位记 `baojingOwner`；
 * 施放者下一次进入出牌阶段时统一清除（`maybeBaojingExpire`）。
 */
import {
    Card, GameState, GeneralInstance, IntentUseCard, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import {
    registerSkillHandler, registerSkillResponse, type ResponseHandler,
} from '../skill-registry'
import { guardSkill } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral,
} from './base'
import { kongchengBlocksTarget } from '../target-predicates'
import { askChooseTarget, askSkill } from './damage'
import { askPickCard } from './skill-primitives'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { handleUseCardImpl } from './card-use'
import { fangzongBlocksTarget } from './huaman-skills'

export const JIAODI = 'gongsunzan_mou_jiaodi'
export const BAOJING = 'gongsunzan_mou_baojing'

function areaCardIds(g: GeneralInstance): string[] {
    return [...g.hand.map((c) => c.id),
    ...Object.values(g.equip).filter((c): c is Card => !!c).map((c) => c.id)]
}

function discardAreaCardOf(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const hi = owner.hand.findIndex((c) => c.id === cardId)
    if (hi >= 0) {
        const [card] = owner.hand.splice(hi, 1)
        discardCardsOf(state, owner, [card])
        return card
    }
    for (const slot of Object.keys(owner.equip) as Array<keyof GeneralInstance['equip']>) {
        if (owner.equip[slot]?.id !== cardId) continue
        const card = clearEquipSlot(state, owner, slot)
        if (card) discardCardsOf(state, owner, [card])
        return card
    }
    return undefined
}

/** 攻击范围的「数值」：用于剿狄②的大小比较 */
function rangeValue(state: GameState, from: GeneralInstance, toward: GeneralInstance): number {
    return getAttackRange(from, toward, state.generals).range
}

// ── 剿狄 ────────────────────────────────────────────────────

/**
 * ②【杀】的唯一目标（由 dispatchCardUse 调用）。
 * 追加过目标时，原目标由 `extra.__jiaodiOriginal` 带回；只有带这个标记的第二次进入才算「唯一目标」。
 */
export function maybeJiaodiSlash(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): void {
    if (!general.alive || !hasSkill(general, JIAODI)) return
    if (!isSlashLikeCard(card)) return
    const origIdx = extra?.__jiaodiOriginal as number | undefined
    const original = origIdx !== undefined ? state.generals[origIdx] : undefined
    if (targets.length !== 1 && !original) return
    const target = original ?? targets[0]
    if (!target?.alive || target === general) return
    const mine = rangeValue(state, general, target)
    const theirs = rangeValue(state, target, general)
    if (theirs <= mine) {
        general.jiaodiSlashIds = [...(general.jiaodiSlashIds ?? []).slice(-10), card.id]
        general.jiaodiOriginalIndex = state.generals.indexOf(target)
        addLog(state, `【${getGeneralName(general)}】【剿狄】目标攻击范围${theirs}不大于自身${mine}，此【杀】伤害+1`)
        const extraIdx = extra?.__jiaodiExtraTarget as number | undefined
        if (extraIdx !== undefined) {
            const extraTarget = state.generals[extraIdx]
            if (extraTarget?.alive) {
                addLog(state, `【${getGeneralName(general)}】【剿狄】额外指定【${getGeneralName(extraTarget)}】为目标`)
            }
        }
    }
    if (theirs >= mine) {
        const ids = areaCardIds(target)
        if (ids.length > 0) {
            askPickCard(state, general, `${JIAODI}_discard`, '剿狄',
                `弃置【${getGeneralName(target)}】区域内的一张牌，然后获得其一张手牌`, {
                    count: 1,
                    mode: 'discard',
                    candidateCardIds: ids,
                    extra: { gongsunzan_mou_jiaodi_target: state.generals.indexOf(target) },
                })
        } else {
            addLog(state, `【${getGeneralName(general)}】【剿狄】目标没有牌可弃置`)
        }
    }
}

/** 剿狄②的额外目标候选：同一次【杀】的合法目标（距离 / 空城 / 芳踪 与候选层同一判据） */
function jiaodiExtraCandidates(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): number[] {
    const noRange = caster.infiniteRangePhase || card.noRange === true
    const casterIdx = indexOfGeneral(state, caster)
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || idx === casterIdx || targets.includes(g)) return false
            if (kongchengBlocksTarget(g)) return false
            if (fangzongBlocksTarget(state, caster, card, idx)) return false
            return noRange || getAttackRange(caster, g, state.generals).inRange
        })
        .map(({ idx }) => idx)
}

/**
 * 用【杀】前的挂起：需要追加目标时返回 true（本次用牌中止，等选了目标再带标记重新进入）。
 * 只有「目标攻击范围不大于你」那一支要求额外指定目标。
 */
export function maybeJiaodiDefer(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (extra?.__jiaodiResume) return false
    if (card.virtual) return false
    if (!hasSkill(caster, JIAODI) || !isSlashLikeCard(card)) return false
    if (targets.length !== 1) return false
    const target = targets[0]
    if (!target.alive || target === caster) return false
    if (rangeValue(state, target, caster) > rangeValue(state, caster, target)) return false
    const cands = jiaodiExtraCandidates(state, caster, card, targets)
    if (cands.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, caster),
        context: {
            skillId: `${JIAODI}_extra`,
            skillName: '剿狄',
            description: '目标攻击范围不大于你：额外指定一名角色为该【杀】的目标',
            candidateIndices: cands,
            gongsunzan_mou_jiaodi_cardId: card.id,
            gongsunzan_mou_jiaodi_baseTargets: targets.map((t) => indexOfGeneral(state, t)),
            gongsunzan_mou_jiaodi_extra: { ...(extra ?? {}) },
        },
    })
    addLog(state, `【${getGeneralName(caster)}】【剿狄】额外指定一名角色为目标`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIAODI}_extra`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cardId = ctx.gongsunzan_mou_jiaodi_cardId as string | undefined
    const base = [...((ctx.gongsunzan_mou_jiaodi_baseTargets as number[] | undefined) ?? [])]
    const passthrough = { ...((ctx.gongsunzan_mou_jiaodi_extra as Record<string, unknown> | undefined) ?? {}) }
    state.pendingResponseQueue.shift()
    const card = general.hand.find((c) => c.id === cardId)
    if (!card) return
    const resume = (extraIdx?: number) => {
        try {
            if (extraIdx !== undefined) general.jiaodiExtraAllowed = true
            handleUseCardImpl(state, general.playerId, {
                cardId: card.id,
                targetIndices: extraIdx !== undefined && extraIdx >= 0 ? [...base, extraIdx] : base,
                extra: extraIdx !== undefined
                    ? { ...passthrough, __jiaodiResume: true, __jiaodiOriginal: base[0], __jiaodiExtraTarget: extraIdx }
                    : { ...passthrough, __jiaodiResume: true, __jiaodiOriginal: base[0] },
            } as IntentUseCard)
        } finally {
            general.jiaodiExtraAllowed = undefined
        }
    }
    const picked = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const chosen = picked !== undefined ? state.generals[picked] : undefined
    if (!chosen?.alive) {
        resume()
        return
    }
    resume(picked)
}) as ResponseHandler)

/** 伤害修正：剿狄②的 +1，只作用于「唯一目标」那位（追加上来的第二名目标不吃加伤） */
registerDamageModifyHook('amount', 60, (ctx) => {
    const { state, attacker, target, damageCardId } = ctx
    if (!attacker?.alive || !damageCardId) return 0
    if (!hasSkill(attacker, JIAODI)) return 0
    const list = attacker.jiaodiSlashIds ?? []
    if (!list.includes(damageCardId)) return 0
    if (attacker.jiaodiOriginalIndex === undefined) return 0
    if (indexOfGeneral(state, target) !== attacker.jiaodiOriginalIndex) return 0
    attacker.jiaodiSlashIds = list.filter((id) => id !== damageCardId)
    attacker.jiaodiOriginalIndex = undefined
    addLog(state, `【${getGeneralName(attacker)}】【剿狄】此伤害+1`)
    return 1
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JIAODI}_discard`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = Number(ctx.gongsunzan_mou_jiaodi_target ?? -1)
    const victim = state.generals[idx]
    const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    const id = picked[0]
    if (!id) return { error: '请选择一张牌' }
    state.pendingResponseQueue.shift()
    if (!victim?.alive) return
    const gone = discardAreaCardOf(state, victim, id)
    if (!gone) return
    addLog(state, `【${getGeneralName(general)}】【剿狄】弃置【${getGeneralName(victim)}】的${cardFullName(gone)}`)
    if (victim.hand.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【剿狄】目标没有手牌可获得`)
        return
    }
    askPickCard(state, general, `${JIAODI}_gain`, '剿狄',
        `获得【${getGeneralName(victim)}】的一张手牌`, {
            count: 1,
            mode: 'gain',
            candidateCardIds: victim.hand.map((c) => c.id),
            extra: { gongsunzan_mou_jiaodi_target: idx },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JIAODI}_gain`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = Number(ctx.gongsunzan_mou_jiaodi_target ?? -1)
    const victim = state.generals[idx]
    const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    const id = picked[0]
    if (!id) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    if (!victim?.alive) return
    const hi = victim.hand.findIndex((c) => c.id === id)
    if (hi < 0) return
    const [card] = victim.hand.splice(hi, 1)
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【剿狄】获得【${getGeneralName(victim)}】的${cardFullName(card)}`)
}) as ResponseHandler)

// ── 保京 ────────────────────────────────────────────────────

registerSkillHandler(BAOJING, guardSkill(BAOJING, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.baojingPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【保京】' }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有其他存活角色' }
    askChooseTarget(state, general, `${BAOJING}_target`, '保京',
        '令一名其他角色的攻击范围 +1 或 -1，直到你的下个出牌阶段开始', cands)
    return
}))

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${BAOJING}_target`, ((state, general, pending, data) => {
    const cands = (pendingCtx(pending).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    askSkill(state, general, `${BAOJING}_mode`, '保京',
        `令【${getGeneralName(state.generals[idx])}】的攻击范围 +1 还是 -1？`, {
            options: [
                { action: 'plus', label: '攻击范围 +1' },
                { action: 'minus', label: '攻击范围 -1' },
            ],
            gongsunzan_mou_baojing_target: idx,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${BAOJING}_mode`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = Number(ctx.gongsunzan_mou_baojing_target ?? -1)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const target = state.generals[idx]
    if (!target?.alive || target === general) return
    const action = String(data.action ?? '')
    if (action !== 'plus' && action !== 'minus') return
    general.baojingPhaseKey = currentPhaseKey(state)
    const delta = action === 'plus' ? 1 : -1
    target.baojingMod = delta
    target.baojingOwner = state.generals.indexOf(general)
    addLog(state, `【${getGeneralName(general)}】【保京】令【${getGeneralName(target)}】的攻击范围${delta > 0 ? '+1' : '-1'}，直到下个出牌阶段开始`)
}) as ResponseHandler)

/** 施放者进入新的出牌阶段时清除保京的调整值（由 beginActionPhase 调用） */
export function maybeBaojingExpire(state: GameState, general: GeneralInstance): void {
    const ownerIdx = state.generals.indexOf(general)
    const cleared: string[] = []
    for (const g of state.generals) {
        if (g.baojingOwner !== ownerIdx || g.baojingMod === undefined) continue
        g.baojingMod = undefined
        g.baojingOwner = undefined
        cleared.push(getGeneralName(g))
    }
    if (cleared.length > 0) addLog(state, `【${getGeneralName(general)}】【保京】效果结束：${cleared.join('、')}`)
}

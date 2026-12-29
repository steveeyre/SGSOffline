/**
 * 闪诸葛诞：坐瞻 / 摧冰 / 阑干。
 *
 * 坐瞻——游戏开始时，你选择你与两名其他角色，你的攻击范围 +X（X 为这些角色中最大的体力值
 *   且至多为 5）。当“坐瞻”角色死亡后，你与一名“坐瞻”角色从弃牌堆中各获得两张牌名各不相同的基本牌。
 *   攻击范围加值按体力实时计算（体力变化立刻见效），计算放在 getAttackRange 内。
 * 摧冰——锁定技：出牌阶段结束时，你将手牌摸或弃至与你攻击范围内的角色数相同；
 *   若你因此弃置牌，你弃置场上至多等量张牌，否则你跳过弃牌阶段。
 * 阑干——锁定技：当其他角色死亡后，你选择任意项（回复1点体力 / 摸两张牌），
 *   每选择一项你的攻击范围 -1（至多 -X，X 为坐瞻加值）。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerDeathAskHook } from './dying-hooks'
import {
    cardKeepValue, clearCentralMark, discardCardsOf, getDiscardPileCards, hasSkill, indexOfGeneral,
} from './base'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { takeCardFromArea } from './skill-primitives'

export const ZUOZHAN = 'zhugedan_shan_zuozhan'
export const CUIBING = 'zhugedan_shan_cuibing'
export const LANGAN = 'zhugedan_shan_langan'

/** 攻击范围加值的上限（坐瞻：至多 5） */
const ZUOZHAN_CAP = 5

/** 坐瞻加值：坐瞻角色当前体力值的最大者，至多 5 */
function zuozhanRangeOf(state: GameState, general: GeneralInstance): number {
    if (!hasSkill(general, ZUOZHAN)) return 0
    const seats = general.zuozhanSeats ?? []
    if (seats.length === 0) return 0
    let maxHp = 0
    for (const idx of seats) {
        const g = state.generals[idx]
        if (g) maxHp = Math.max(maxHp, g.hp)
    }
    return Math.min(ZUOZHAN_CAP, maxHp)
}

/** 攻击范围内的其他角色数（摧冰的基准值） */
function inRangeOthers(state: GameState, general: GeneralInstance): number {
    let n = 0
    for (const g of state.generals) {
        if (!g.alive || g === general) continue
        if (getAttackRange(general as any, g as any, state.generals).inRange) n += 1
    }
    return n
}

/** 坐瞻加值写入武将（供范围计算与其他模块读） */
export function refreshZuozhanRange(state: GameState, general: GeneralInstance): void {
    general.zuozhanRange = zuozhanRangeOf(state, general)
}

// ── 坐瞻：开局选择 ──────────────────────────────────────────

/** 游戏开始时（setup.ts 调用）：为每名持坐瞻的武将排队选两名其他角色 */
export function maybeZuozhanSetup(state: GameState): boolean {
    let queued = false
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, ZUOZHAN)) continue
        if (general.zuozhanSeats && general.zuozhanSeats.length > 0) continue
        const self = indexOfGeneral(state, general)
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== self)
            .map(({ i }) => i)
        if (cands.length === 0) continue
        general.zuozhanSeats = [self]
        askChooseTarget(state, general, `${ZUOZHAN}_first`, '坐瞻',
            '选择一名其他角色作为“坐瞻”角色（连同你共三人）', cands)
        queued = true
    }
    return queued
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZUOZHAN}_first`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUOZHAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    general.zuozhanSeats = [...(general.zuozhanSeats ?? []), idx]
    const rest = cands.filter((i) => i !== idx)
    if (rest.length > 0) {
        askChooseTarget(state, general, `${ZUOZHAN}_second`, '坐瞻',
            '再选择一名其他角色作为“坐瞻”角色', rest)
    } else {
        finishZuozhan(state, general)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZUOZHAN}_second`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUOZHAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    general.zuozhanSeats = [...(general.zuozhanSeats ?? []), idx]
    finishZuozhan(state, general)
}) as ResponseHandler)

function finishZuozhan(state: GameState, general: GeneralInstance): void {
    refreshZuozhanRange(state, general)
    const names = (general.zuozhanSeats ?? [])
        .map((i) => getGeneralName(state.generals[i] as any))
        .join('、')
    addLog(state, `【${getGeneralName(general)}】【坐瞻】指定${names}，攻击范围 +${general.zuozhanRange ?? 0}`)
}

/** 坐瞻角色死亡后：你与一名坐瞻角色各从弃牌堆获得两张牌名各不相同的基本牌 */
registerDeathAskHook(26, (state, dead) => {
    const deadIdx = indexOfGeneral(state, dead)
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, ZUOZHAN)) continue
        const seats = general.zuozhanSeats ?? []
        if (!seats.includes(deadIdx)) continue
        const partners = seats
            .filter((i) => i !== indexOfGeneral(state, general))
            .filter((i) => state.generals[i]?.alive)
        // 诸葛诞自己先拿两张
        const selfGot = takeTwoDifferentBasics(state, general)
        addLog(state, `【${getGeneralName(general)}】【坐瞻】${getGeneralName(dead)}阵亡，获得${selfGot}张牌`)
        if (partners.length > 0) {
            if (partners.length === 1) {
                const got = takeTwoDifferentBasics(state, state.generals[partners[0]] as any)
                addLog(state, `【${getGeneralName(state.generals[partners[0]] as any)}】【坐瞻】从弃牌堆获得${got}张牌`)
            } else {
                askChooseTarget(state, general, `${ZUOZHAN}_partner`, '坐瞻',
                    '选择一名“坐瞻”角色，与其各从弃牌堆获得两张牌名各不相同的基本牌', partners)
            }
        }
        refreshZuozhanRange(state, general)
    }
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZUOZHAN}_partner`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUOZHAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const partner = state.generals[idx]
    if (!partner?.alive) return
    const got = takeTwoDifferentBasics(state, partner)
    addLog(state, `【${getGeneralName(partner)}】【坐瞻】从弃牌堆获得${got}张牌`)
}) as ResponseHandler)

/** 从弃牌堆取两张牌名各不相同的基本牌交给目标，返回实际获得张数 */
function takeTwoDifferentBasics(state: GameState, to: GeneralInstance): number {
    const used = new Set<string>()
    const picked: Card[] = []
    for (const card of getDiscardPileCards(state)) {
        if (picked.length >= 2) break
        if (card.category !== CardCategory.BASIC) continue
        if (used.has(String(card.name))) continue
        used.add(String(card.name))
        picked.push(card)
    }
    if (picked.length === 0) return 0
    const ids = new Set(picked.map((c) => c.id))
    state.discard = state.discard.filter((c) => !ids.has(c.id))
    picked.forEach(clearCentralMark)
    to.hand.push(...picked)
    addLog(state, `【${getGeneralName(to)}】获得${picked.map((c) => cardFullName(c)).join('、')}`)
    return picked.length
}

// ── 摧冰：出牌阶段结束 ──────────────────────────────────────

const CUIBING_PICK = 'zhugedan_shan_cuibing_pick'

function cuibingHasFieldCards(g: GeneralInstance): boolean {
    return Object.values(g.equip ?? {}).some(Boolean) || (g.judgeZone?.length ?? 0) > 0
}

function askCuibingFieldPick(
    state: GameState,
    general: GeneralInstance,
    remaining: number[],
    left: number,
): void {
    if (!general.alive || left <= 0) return
    const targetIdx = remaining.find((i) => {
        const g = state.generals[i]
        return !!g?.alive && g !== general && cuibingHasFieldCards(g)
    })
    if (targetIdx === undefined) return
    const target = state.generals[targetIdx]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_AREA_PICK,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CUIBING_PICK, skillName: '摧冰',
            description: `弃置【${getGeneralName(target)}】场上一张牌（还可弃置至多${left}张，每名角色限一次）`,
            areaPickTargetIndex: targetIdx,
            areaPickAction: 'discard',
            areaPickAllowDecline: true,
            zhugedan_cuibing_remaining: remaining.filter((i) => i !== targetIdx),
            zhugedan_cuibing_left: left,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_AREA_PICK, CUIBING_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const target = state.generals[Number(ctx.areaPickTargetIndex ?? -1)]
    const remaining = [...(((ctx as Record<string, unknown>).zhugedan_cuibing_remaining as number[] | undefined) ?? [])]
    const left = Number((ctx as Record<string, unknown>).zhugedan_cuibing_left ?? 0)
    if (!general.alive || !target?.alive) return
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    const rawId = String((data as { cardId?: string; cardIds?: string[] }).cardId
        ?? (data as { cardIds?: string[] }).cardIds?.[0] ?? '')
    const removed = rawId ? takeCardFromArea(state, target, rawId, true) : undefined
    if (!removed) return { error: '请选择其场上一张牌' }
    addLog(state, `【${getGeneralName(general)}】【摧冰】弃置【${getGeneralName(target)}】的${cardFullName(removed)}`)
    askCuibingFieldPick(state, general, remaining, left - 1)
}) as ResponseHandler)

/** 出牌阶段结束检查点（turn-manager 调用）：手牌整理后，场上的牌逐名角色人工选择 */
export function maybeCuibingActionEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, CUIBING)) return
    const target = inRangeOthers(state, general)
    if (general.hand.length > target) {
        const need = general.hand.length - target
        const dropped = [...general.hand]
            .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
            .slice(0, need)
        general.hand = general.hand.filter((c) => !dropped.includes(c))
        discardCardsOf(state, general, dropped)
        addLog(state, `【${getGeneralName(general)}】【摧冰】手牌弃至${target}张`)
        const others = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && g !== general && i !== indexOfGeneral(state, general) && cuibingHasFieldCards(g))
        // 敌方场上关键牌优先作为候选，其次己方；是否弃置与弃哪张由人工窗口选择（每名角色限一次）
        const foes = others.filter(({ g }) => g.faction !== general.faction).map(({ i }) => i)
        const friends = others.filter(({ g }) => g.faction === general.faction).map(({ i }) => i)
        askCuibingFieldPick(state, general, [...foes, ...friends], dropped.length)
    } else if (general.hand.length < target) {
        const drawn = drawForGeneral(state, general, target - general.hand.length)
        general.hand.push(...drawn)
        general.skipDiscardPhase = true
        addLog(state, `【${getGeneralName(general)}】【摧冰】摸至${target}张，跳过弃牌阶段`)
    } else {
        general.skipDiscardPhase = true
        addLog(state, `【${getGeneralName(general)}】【摧冰】手牌恰为${target}张，跳过弃牌阶段`)
    }
}

// ── 阑干：其他角色死亡后 ────────────────────────────────────

/** 其余角色死亡后询问（死亡询问钩子；order 27 排在坐瞻之后） */
registerDeathAskHook(27, (state, dead) => {
    for (const general of state.generals) {
        if (!general.alive || general === dead) continue
        if (!hasSkill(general, LANGAN)) continue
        const cap = Math.min(ZUOZHAN_CAP, general.zuozhanRange ?? ZUOZHAN_CAP)
        if ((general.langanPenalty ?? 0) >= cap) {
            addLog(state, `【${getGeneralName(general)}】【阑干】攻击范围已不能再减，无法选择`)
            continue
        }
        askSkill(state, general, `${LANGAN}_choose`, '阑干',
            `【${getGeneralName(dead)}】阵亡：选择一项（攻击范围 -1）`,
            {
                options: [
                    { action: 'recover', label: '回复1点体力' },
                    { action: 'draw', label: '摸两张牌' },
                ],
            })
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${LANGAN}_choose`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const action = String(data.action ?? 'recover')
    if (action === 'recover') {
        if (general.hp < general.maxHp) {
            general.hp += 1
            addLog(state, `【${getGeneralName(general)}】【阑干】回复1点体力`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【阑干】体力已满，改为摸两张牌`)
            general.hand.push(...drawForGeneral(state, general, 2))
        }
    } else {
        general.hand.push(...drawForGeneral(state, general, 2))
        addLog(state, `【${getGeneralName(general)}】【阑干】摸两张牌`)
    }
    general.langanPenalty = (general.langanPenalty ?? 0) + 1
    refreshZuozhanRange(state, general)
    addLog(state, `【${getGeneralName(general)}】【阑干】攻击范围 -1`)
}) as ResponseHandler)

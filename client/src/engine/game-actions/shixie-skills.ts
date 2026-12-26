/**
 * 士燮（乱斗池）：
 *   避乱：锁定技，其他角色对你使用牌后，本回合其他角色计算与你的距离+1，
 *         然后若你不在当前回合角色的攻击范围内，你摸一张牌。
 *   礼下：你使用基本牌或普通锦囊牌指定目标时，可为之增加或减少一个目标（每名角色每回合限一次），
 *         然后对应角色于下次使用此类别牌指定目标时选择：1.将手牌中的花色数调整至与你相同；2.增加你为目标。
 *   修文：主公技，锁定技，任意角色对你使用牌均可触发“避乱”；你对其他群势力角色发动“礼下”无次数限制。
 *
 * 说明：士燮本身没有主公技判定入口，修文按“是否拥有该技能”直接生效（身份局主公位自然拥有）。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral, discardCardsOf } from './base'
import { drawForGeneral } from './damage'
import { registerCardUsedHook } from './card-used-hooks'
import { isZhichiImmune } from './skill-core'
import { kongchengBlocksTarget } from '../target-predicates'
import { virtualTrickTargetCandidates } from './skill-candidates'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { handleUseCardImpl } from './card-use'
import { generalHasSkill as hasSkillId, kingdomOfGeneral } from '../skill-state'

export const SHIXIE_BILI = 'shixie_bili'
export const SHIXIE_LIXIA = 'shixie_lixia'
export const SHIXIE_XIUWEN = 'shixie_xiuwen'

/** 回合开始统一清除避乱的本回合距离修正 */
export function clearShixieBili(state: GameState): void {
    for (const g of state.generals) {
        if ((g as any).shixieBiliActive) (g as any).shixieBiliActive = false
    }
}

// ─────────────────────────── 避乱 / 修文 ───────────────────────────

registerCardUsedHook((state, user, card, targets) => {
    if (!targets || targets.length === 0) return
    for (const owner of state.generals) {
        if (!owner.alive) continue
        const hasBili = hasSkill(owner, SHIXIE_BILI) || hasSkillId(owner, SHIXIE_XIUWEN)
        if (!hasBili) continue
        const ownerIdx = indexOfGeneral(state, owner)
        if (!targets.some(t => t === owner || indexOfGeneral(state, t) === ownerIdx)) continue
        const arbitrary = hasSkillId(owner, SHIXIE_XIUWEN)
        if (user === owner && !arbitrary) continue
        ;(owner as any).shixieBiliActive = true
        const active = getActiveGeneral(state)
        if (!active || !active.alive) continue
        if (active === owner) continue
        const range = getAttackRange(active, owner, state.generals)
        if (!range.inRange) {
            const drawn = drawForGeneral(state, owner, 1)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【避乱】其他角色计算与其距离+1，且不在【${getGeneralName(active)}】攻击范围内，摸${drawn.length}张牌`)
        } else {
            addLog(state, `【${getGeneralName(owner)}】【避乱】本回合其他角色计算与其距离+1`)
        }
    }
})

// ─────────────────────────── 礼下 ───────────────────────────

type LixiaCategory = 'basic' | 'trick'

interface LixiaDebt {
    ownerIdx: number
    category: LixiaCategory
}

function lixiaCategory(card: Card): LixiaCategory | undefined {
    if (card.category === CardCategory.BASIC) return 'basic'
    if (card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT) return 'trick'
    return undefined
}

const LIXIA_AOE_TRICKS: string[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
]

/** 该目标座位本回合是否已被“礼下”调整过（修文对群势力角色豁免） */
function isLixiaSeatUsed(state: GameState, caster: GeneralInstance, target: GeneralInstance): boolean {
    const turn = state.turnSerial ?? 0
    const seat = indexOfGeneral(state, target)
    const list = (caster as any).shixieLixiaUsedSeats as Array<{ seat: number; turn: number }> | undefined
    if (!list?.some(u => u.seat === seat && u.turn === turn)) return false
    if (hasSkillId(caster, SHIXIE_XIUWEN) && kingdomOfGeneral(target) === 'qun') return false
    return true
}

function markLixiaSeatUsed(state: GameState, caster: GeneralInstance, target: GeneralInstance): void {
    const list = ((caster as any).shixieLixiaUsedSeats as Array<{ seat: number; turn: number }> | undefined) ?? []
    list.push({ seat: indexOfGeneral(state, target), turn: state.turnSerial ?? 0 })
    ;(caster as any).shixieLixiaUsedSeats = list
}

function addLixiaDebt(state: GameState, target: GeneralInstance, ownerIdx: number, category: LixiaCategory): void {
    const list = ((target as any).shixieLixiaDebts as LixiaDebt[] | undefined) ?? []
    list.push({ ownerIdx, category })
    ;(target as any).shixieLixiaDebts = list
}

/** 礼下可增加的目标候选（已排除当前目标与不合法目标） */
function lixiaAddCandidates(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): number[] {
    const casterIdx = indexOfGeneral(state, caster)
    const existing = new Set(targets.map(t => indexOfGeneral(state, t)))
    if (isSlashLikeCard(card)) {
        return state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== casterIdx && !existing.has(idx)
                && !isZhichiImmune(state, g) && !kongchengBlocksTarget(g)
                && getAttackRange(caster, g, state.generals).inRange)
            .map(({ idx }) => idx)
    }
    const category = lixiaCategory(card)
    if (category !== 'trick') return []
    const trickName = String(card.name) as TrickCardName
    if (LIXIA_AOE_TRICKS.includes(trickName)) return []
    if (trickName === TrickCardName.DRAW_TWO) return []
    return virtualTrickTargetCandidates(state, caster, trickName, trickName !== TrickCardName.IRON_CHAIN)
        .filter(idx => !existing.has(idx) && !isLixiaSeatUsed(state, caster, state.generals[idx]))
}

function isLixiaSeatUsedCached(caster: GeneralInstance, target: GeneralInstance, state: GameState): boolean {
    return isLixiaSeatUsed(state, caster, target)
}

/** 将目标角色的手牌花色数调整为与士燮相同（多则按花色整组弃置，少则从牌堆补缺少花色） */
function adjustHandSuitsTo(state: GameState, target: GeneralInstance, owner: GeneralInstance): void {
    const suitsOf = (g: GeneralInstance) => new Set(g.hand.map(c => c.suit).filter(s => s !== CardSuit.NONE))
    const ownerSuits = suitsOf(owner)
    let targetSuits = suitsOf(target)
    if (ownerSuits.size === 0) return
    if (targetSuits.size > ownerSuits.size) {
        // 多：逐组弃掉某个花色的所有手牌，直到花色数相同
        while (targetSuits.size > ownerSuits.size) {
            const groups = new Map<CardSuit, Card[]>()
            for (const c of target.hand) {
                if (c.suit === CardSuit.NONE) continue
                const arr = groups.get(c.suit) ?? []
                arr.push(c)
                groups.set(c.suit, arr)
            }
            const suit = [...groups.keys()].sort((a, b) => (groups.get(a)!.length - groups.get(b)!.length))[0]
            const toDiscard = groups.get(suit)
            if (!suit || !toDiscard?.length) break
            target.hand = target.hand.filter(c => !toDiscard.includes(c))
            discardCardsOf(state, target, toDiscard)
            targetSuits = suitsOf(target)
        }
    } else if (targetSuits.size < ownerSuits.size) {
        // 少：从牌堆/弃牌堆补缺少的花色各一张
        for (const suit of ownerSuits) {
            if (targetSuits.has(suit)) continue
            const deckIdx = state.deck.findIndex(c => c.suit === suit)
            if (deckIdx >= 0) {
                const [picked] = state.deck.splice(deckIdx, 1)
                target.hand.push(picked)
            } else {
                const discIdx = state.discard.findIndex(c => c.suit === suit)
                if (discIdx >= 0) {
                    const [picked] = state.discard.splice(discIdx, 1)
                    target.hand.push(picked)
                }
            }
            targetSuits = suitsOf(target)
        }
    }
    addLog(state, `【${getGeneralName(target)}】因【礼下】将手牌花色数调整为与【${getGeneralName(owner)}】相同（${suitsOf(target).size}种）`)
}

/** 目标恢复用牌（若追加目标需要标记单目标锦囊强制额外目标/杀上限覆盖） */
function resumeLixiaUse(
    state: GameState,
    user: GeneralInstance,
    cardId: string,
    targetIndices: number[],
    extra: Record<string, unknown> | undefined,
    opts?: { addedTargetIdx?: number },
): void {
    const card = user.hand.find(c => c.id === cardId)
    if (card && opts?.addedTargetIdx !== undefined && opts.addedTargetIdx >= 0) {
        if (isSlashLikeCard(card)) {
            card.slashMaxTargetsOverride = Math.max(card.slashMaxTargetsOverride ?? 1, targetIndices.length)
        } else if (card.category === CardCategory.TRICK) {
            card.forcedExtraTargetIndex = opts.addedTargetIdx
        }
    }
    handleUseCardImpl(state, user.playerId, {
        cardId,
        targetIndices,
        extra: { ...(extra ?? {}) },
    } as any)
}

function maybeLixiaDefer(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    const hasRootLixia = hasSkill(caster, SHIXIE_LIXIA)
    // 1) 士燮自己发动“礼下”：为正在使用的牌增加或减少一个目标
    if (hasRootLixia && !extra?.__shixieLixiaCasterResume) {
        const category = lixiaCategory(card)
        if (category && targets.length > 0) {
            const casterIdx = indexOfGeneral(state, caster)
            const base = targets.map(t => indexOfGeneral(state, t))
            const canRemove = base.filter(i => state.generals[i]?.alive && !isLixiaSeatUsed(state, caster, state.generals[i]))
            const canAdd = lixiaAddCandidates(state, caster, card, targets)
                .filter(idx => !isLixiaSeatUsed(state, caster, state.generals[idx]))
            if (canAdd.length > 0 || (base.length > 1 && canRemove.length > 0)) {
                const candidates = [...new Set([...canAdd, ...(base.length > 1 ? canRemove : [])])]
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: casterIdx,
                    context: {
                        skillId: SHIXIE_LIXIA,
                        skillName: '礼下',
                        description: '选择一名角色：增加或减少一个目标（可取消跳过）',
                        candidateIndices: candidates,
                        shixie_lixia_addIndices: canAdd,
                        shixie_lixia_removeIndices: base.length > 1 ? canRemove : [],
                        shixie_lixia_cardId: card.id,
                        shixie_lixia_baseTargets: base,
                        shixie_lixia_extra: { ...(extra ?? {}) },
                    },
                } as any)
                addLog(state, `【${getGeneralName(caster)}】可发动【礼下】调整${card.name}的目标`)
                return true
            }
        }
    }
    // 2) 曾受“礼下”影响的目标：下次使用同类别牌指定目标时二选一
    if (!extra?.__shixieLixiaDebtResume) {
        const category = lixiaCategory(card)
        if (category && targets.length > 0) {
            const debts = ((caster as any).shixieLixiaDebts as LixiaDebt[] | undefined) ?? []
            const debtIdx = debts.findIndex(d => d.category === category && state.generals[d.ownerIdx]?.alive)
            if (debtIdx >= 0) {
                const [debt] = debts.splice(debtIdx, 1)
                ;(caster as any).shixieLixiaDebts = debts
                const owner = state.generals[debt.ownerIdx]
                const casterIdx = indexOfGeneral(state, caster)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: casterIdx,
                    context: {
                        skillId: `${SHIXIE_LIXIA}_debt`,
                        skillName: '礼下',
                        description: `选择：将手牌花色数调整至与【${getGeneralName(owner)}】相同，或令其成为此牌目标`,
                        options: [
                            { action: 'adjust', label: '调整手牌花色数' },
                            { action: 'add_owner', label: '增加其为目标' },
                        ],
                        shixie_lixia_debt_cardId: card.id,
                        shixie_lixia_debt_targets: targets.map(t => indexOfGeneral(state, t)),
                        shixie_lixia_debt_owner: debt.ownerIdx,
                        shixie_lixia_debt_extra: { ...(extra ?? {}) },
                    },
                } as any)
                addLog(state, `【${getGeneralName(caster)}】因【礼下】须选择：调整手牌花色数或令【${getGeneralName(owner)}】成为此牌目标`)
                return true
            }
        }
    }
    return false
}

export { maybeLixiaDefer as maybeShixieLixiaDefer }

// ─────────────────────────── 响应处理 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, SHIXIE_LIXIA, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'shixie_lixia')
    const casterIdx = indexOfGeneral(state, general)
    const caster = state.generals[casterIdx]
    if (!caster?.alive) return
    const base: number[] = [...((ctx.shixie_lixia_baseTargets as number[] | undefined) ?? [])]
    const extra = { ...((ctx.shixie_lixia_extra as Record<string, unknown> | undefined) ?? {}) }
    const cardId = String(ctx.shixie_lixia_cardId ?? '')
    const chosen = data.targetIndices?.[0] ?? data.targetIndex
    if (String(data.action ?? '') === 'decline' || chosen === undefined) {
        resumeLixiaUse(state, caster, cardId, base, { ...extra, __shixieLixiaCasterResume: true })
        return
    }
    const chosenIdx = Number(chosen)
    const addSet: number[] = (ctx.shixie_lixia_addIndices as number[] | undefined) ?? []
    const removeSet: number[] = (ctx.shixie_lixia_removeIndices as number[] | undefined) ?? []
    const card = caster.hand.find((c: Card) => c.id === cardId)
    if (!card) return
    const category = lixiaCategory(card)
    if (addSet.includes(chosenIdx)) {
        const target = state.generals[chosenIdx]
        if (!target?.alive) {
            resumeLixiaUse(state, caster, cardId, base, { ...extra, __shixieLixiaCasterResume: true })
            return
        }
        markLixiaSeatUsed(state, caster, target)
        if (category) addLixiaDebt(state, target, casterIdx, category)
        addLog(state, `【${getGeneralName(caster)}】【礼下】为${card.name}增加目标【${getGeneralName(target)}】`)
        resumeLixiaUse(state, caster, cardId, [...base, chosenIdx], { ...extra, __shixieLixiaCasterResume: true }, { addedTargetIdx: chosenIdx })
        return
    }
    if (removeSet.includes(chosenIdx) && base.length > 1) {
        const target = state.generals[chosenIdx]
        if (target) {
            markLixiaSeatUsed(state, caster, target)
            if (category) addLixiaDebt(state, target, casterIdx, category)
        }
        addLog(state, `【${getGeneralName(caster)}】【礼下】令${card.name}减少目标【${getGeneralName(target)}】`)
        resumeLixiaUse(state, caster, cardId, base.filter(i => i !== chosenIdx), { ...extra, __shixieLixiaCasterResume: true })
        return
    }
    resumeLixiaUse(state, caster, cardId, base, { ...extra, __shixieLixiaCasterResume: true })
}) as any)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${SHIXIE_LIXIA}_debt`, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'shixie_lixia_debt')
    const userIdx = indexOfGeneral(state, general)
    const user = state.generals[userIdx]
    if (!user?.alive) return
    const cardId = String(ctx.shixie_lixia_debt_cardId ?? '')
    const base: number[] = [...((ctx.shixie_lixia_debt_targets as number[] | undefined) ?? [])]
    const owner = state.generals[Number(ctx.shixie_lixia_debt_owner ?? -1)]
    const extra = { ...((ctx.shixie_lixia_debt_extra as Record<string, unknown> | undefined) ?? {}) }
    const action = String(data.action ?? '')
    if (action === 'add_owner' && owner?.alive && !base.includes(Number(ctx.shixie_lixia_debt_owner))) {
        const ownerIdx = Number(ctx.shixie_lixia_debt_owner)
        addLog(state, `【${getGeneralName(user)}】因【礼下】令【${getGeneralName(owner)}】成为此牌目标`)
        resumeLixiaUse(state, user, cardId, [...base, ownerIdx], { ...extra, __shixieLixiaDebtResume: true }, { addedTargetIdx: ownerIdx })
        return
    }
    if (owner?.alive) adjustHandSuitsTo(state, user, owner)
    resumeLixiaUse(state, user, cardId, base, { ...extra, __shixieLixiaDebtResume: true })
}) as any)
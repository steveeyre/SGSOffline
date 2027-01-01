/**
 * 乱斗池：甘夫人。
 *
 * 文本（generals.ts 为权威）：
 *   智诫：每轮限一次，一名角色的出牌阶段开始时，你可以展示其一张手牌。
 *     每当其于此阶段内使用与此牌类别相同的牌后，其摸一张牌并弃置X张牌
 *     （X为本回合其使用此类别牌的次数-1）；此阶段结束时，若其此阶段内以此法
 *     获得的牌数大于弃置的牌数，你与其各摸一张牌。
 *   淑慎：每名角色的回合各限一次，当你回复体力后，你可以令一名其他角色摸两张牌；
 *     当你一次获得至少两张牌后，你可以令一名其他角色回复1点体力。
 *
 * 口径：
 * - 智诫「展示其一张手牌」由被展示角色本人从手牌里经选牌窗口选择一张展示，
 *   记入 revealedCardIds；展示牌类别按 CardCategory（基本 / 锦囊 / 装备）。
 * - 「本回合其使用此类别牌的次数」统计该角色本回合使用该类别的全部次数
 *   （包括发动智诫之前的使用）；X = max(0, 次数 - 1)。弃牌由该角色自己选
 *   （SKILL_PICK_CARD，不足则全弃），获得 / 弃置均按实际张数记账。
 * - 智诫的「此阶段」用 currentPhaseKey 区分额外行动阶段；阶段结束条件成立时
 *   你与其各摸一张（同一角色时摸两张）。
 * - 淑慎的两条分支在每名角色的回合各限一次，分别用 heal / gain 两个回合标记；
 *   一次获得至少两张牌按手牌 + 装备增量事件（card-gain-hooks，含摸牌）判定。
 */

import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerCardUsedHook } from './card-used-hooks'
import { registerCardGainHook } from './card-gain-hooks'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import {
    currentPhaseKey,
    currentRound,
    discardCardsOf,
    hasSkill,
    indexOfGeneral,
    recoverHp,
    registerHealHook,
} from './base'

const ZHIJIE = 'ganfuren_zhijie'
const SHUSHEN = 'ganfuren_shushen'
const ASK_ZHIJIE_SHOW = 'ganfuren_zhijie_show'
const ASK_ZHIJIE_DISCARD = 'ganfuren_zhijie_discard'
const ASK_SHUSHEN_TARGET = 'ganfuren_shushen_target'

type CardMark = {
    /** 本张牌已计入「本回合类别使用次数」的回合号 */
    __ganfurenUseCountedTurn?: number
    /** 本张牌已触发过智诫的「甘夫人下标:阶段键」（【杀】可能两次通知） */
    __ganfurenZhijieDone?: string[]
}

/** 出牌阶段开始时：每名存活且有智诫的甘夫人各询问一次（每轮限一次） */
export function maybeGanfurenZhijieActionStart(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const activeIdx = indexOfGeneral(state, active)
    if (activeIdx < 0) return
    for (const gf of state.generals) {
        if (!gf.alive || !hasSkill(gf, ZHIJIE)) continue
        if (gf.ganfurenZhijieRound === currentRound(state)) continue
        if (active.hand.length === 0) continue
        if (state.pendingResponseQueue.some(p => p.context?.skillId === ZHIJIE
            && p.context?.ganfuren_zhijie_target === activeIdx)) continue
        askSkill(state, gf, ZHIJIE, '智诫',
            `展示【${getGeneralName(active)}】一张手牌；其于此阶段使用同类别牌后摸一张并弃X张牌（X为本回合同类使用次数-1）`,
            { ganfuren_zhijie_target: activeIdx }, false)
        addLog(state, `【${getGeneralName(gf)}】可发动【智诫】（目标：【${getGeneralName(active)}】）`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHIJIE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if ((data as { action?: string }).action === 'decline') return
    if (!general.alive || !hasSkill(general, ZHIJIE)) return
    const ctx = skillPendingCtx(pending, ZHIJIE)
    const idx = ctx.ganfuren_zhijie_target ?? -1
    const target = state.generals[idx]
    if (!target?.alive || target.hand.length === 0) return
    general.ganfurenZhijieRound = currentRound(state)
    askPickCard(state, target, ASK_ZHIJIE_SHOW, '智诫',
        '选择一张手牌展示', {
            count: 1,
            mode: 'reveal',
            candidateCardIds: target.hand.map(c => c.id),
            extra: { ganfuren_zhijie_target: idx, ganfuren_zhijie_owner: indexOfGeneral(state, general) },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_ZHIJIE_SHOW, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHIJIE)
    const ids = ((data as { cardIds?: string[]; cardId?: string }).cardIds
        ?? ((data as { cardId?: string }).cardId ? [(data as { cardId?: string }).cardId!] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const shown = general.hand.find(c => c.id === ids[0])
    if (!shown) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), shown.id])]
    const owner = state.generals[ctx.ganfuren_zhijie_owner ?? -1] ?? general
    owner.ganfurenZhijieTargetIndex = indexOfGeneral(state, general)
    owner.ganfurenZhijieCategory = String(shown.category)
    owner.ganfurenZhijiePhaseKey = currentPhaseKey(state)
    owner.ganfurenZhijieGainCount = 0
    owner.ganfurenZhijieDiscardCount = 0
    addLog(state, `【${getGeneralName(owner)}】发动【智诫】，展示【${getGeneralName(general)}】的${cardFullName(shown)}（类别：${cardCategoryLabel(shown.category)}）`)
}) as ResponseHandler)

function cardCategoryLabel(cat: CardCategory | string): string {
    if (cat === CardCategory.BASIC) return '基本牌'
    if (cat === CardCategory.TRICK) return '锦囊牌'
    if (cat === CardCategory.EQUIPMENT) return '装备牌'
    return String(cat)
}

/** 智诫：目标于此阶段使用同类别牌后，摸一张并弃X张 */
function triggerZhijieOnUse(
    state: GameState,
    gf: GeneralInstance,
    target: GeneralInstance,
    card: Card,
): void {
    const counts = target.ganfurenUseCounts ?? {}
    const usedThisTurn = counts[String(card.category)] ?? 1
    const x = Math.max(0, usedThisTurn - 1)
    const drawn = drawForGeneral(state, target, 1)
    if (drawn.length > 0) target.hand.push(...drawn)
    gf.ganfurenZhijieGainCount = (gf.ganfurenZhijieGainCount ?? 0) + drawn.length
    addLog(state, `【${getGeneralName(gf)}】【智诫】：【${getGeneralName(target)}】使用${cardFullName(card)}（同类第${usedThisTurn}张），摸${drawn.length}张牌${x > 0 ? `，须弃置${x}张牌` : ''}`)
    if (x <= 0 || target.hand.length === 0) return
    const count = Math.min(x, target.hand.length)
    askPickCard(state, target, ASK_ZHIJIE_DISCARD, '智诫',
        `弃置${count}张牌（本回合使用${cardCategoryLabel(card.category)}第${usedThisTurn}张）`, {
            count,
            mode: 'discard',
            candidateCardIds: target.hand.map(c => c.id),
            extra: {
                exactCount: true,
                ganfuren_zhijie_owner: indexOfGeneral(state, gf),
                ganfuren_zhijie_count: count,
            },
            immediate: true,
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_ZHIJIE_DISCARD, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHIJIE)
    const ids = ((data as { cardIds?: string[]; cardId?: string }).cardIds
        ?? ((data as { cardId?: string }).cardId ? [(data as { cardId?: string }).cardId!] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const rows = ids
        .map(id => general.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    const need = Math.min(ctx.ganfuren_zhijie_count ?? 1, general.hand.length)
    if (need > 0 && rows.length !== need) return { error: `请选择${need}张牌弃置` }
    state.pendingResponseQueue.shift()
    const dropped: Card[] = []
    for (const c of rows) {
        const pos = general.hand.findIndex(h => h.id === c.id)
        if (pos < 0) continue
        dropped.push(general.hand.splice(pos, 1)[0])
    }
    if (dropped.length > 0) {
        discardCardsOf(state, general, dropped)
        const owner = state.generals[ctx.ganfuren_zhijie_owner ?? -1]
        if (owner) {
            owner.ganfurenZhijieDiscardCount = (owner.ganfurenZhijieDiscardCount ?? 0) + dropped.length
            addLog(state, `【${getGeneralName(owner)}】【智诫】：【${getGeneralName(general)}】弃置${dropped.length}张牌`)
        }
    }
    return
}) as ResponseHandler)

/** 使用牌后：先记入本回合类别计数（每张牌只记一次），再为智诫目标触发 */
registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card) => {
    if (!user?.alive) return
    const mark = card as unknown as CardMark
    const turn = state.turnSerial ?? 0
    if (mark.__ganfurenUseCountedTurn !== turn) {
        mark.__ganfurenUseCountedTurn = turn
        if (user.ganfurenUseTurn !== turn) {
            user.ganfurenUseTurn = turn
            user.ganfurenUseCounts = {}
        }
        const key = String(card.category)
        const counts = { ...(user.ganfurenUseCounts ?? {}) }
        counts[key] = (counts[key] ?? 0) + 1
        user.ganfurenUseCounts = counts
    }
    const userIdx = indexOfGeneral(state, user)
    if (userIdx < 0) return
    for (const gf of state.generals) {
        if (!gf.alive || !hasSkill(gf, ZHIJIE)) continue
        if (gf.ganfurenZhijieTargetIndex !== userIdx) continue
        if (gf.ganfurenZhijieCategory !== String(card.category)) continue
        const phaseKey = currentPhaseKey(state)
        if (gf.ganfurenZhijiePhaseKey !== phaseKey) continue
        const doneKey = `${indexOfGeneral(state, gf)}:${phaseKey}`
        const done = mark.__ganfurenZhijieDone ?? []
        if (done.includes(doneKey)) continue
        mark.__ganfurenZhijieDone = [...done, doneKey]
        triggerZhijieOnUse(state, gf, user, card)
    }
})

/** 出牌阶段结束：智诫结算本阶段获得与弃置之比，然后清理契约 */
export function maybeGanfurenZhijiePhaseEnd(state: GameState, active: GeneralInstance): void {
    const activeIdx = indexOfGeneral(state, active)
    if (activeIdx < 0) return
    const phaseKey = currentPhaseKey(state)
    for (const gf of state.generals) {
        if (!gf.alive || !hasSkill(gf, ZHIJIE)) continue
        if (gf.ganfurenZhijieTargetIndex !== activeIdx) continue
        if (gf.ganfurenZhijiePhaseKey !== phaseKey) continue
        const gain = gf.ganfurenZhijieGainCount ?? 0
        const disc = gf.ganfurenZhijieDiscardCount ?? 0
        if (gain > disc) {
            const a = drawForGeneral(state, gf, 1)
            if (a.length > 0) gf.hand.push(...a)
            if (active.alive && active !== gf) {
                const b = drawForGeneral(state, active, 1)
                if (b.length > 0) active.hand.push(...b)
            } else if (active.alive) {
                // 目标就是甘夫人本人：「你与其」各摸一张 = 摸两张
                const b = drawForGeneral(state, active, 1)
                if (b.length > 0) active.hand.push(...b)
            }
            addLog(state, `【${getGeneralName(gf)}】【智诫】：【${getGeneralName(active)}】本阶段以此法获得${gain}张、弃置${disc}张，你与其各摸一张牌`)
        } else {
            addLog(state, `【${getGeneralName(gf)}】【智诫】：【${getGeneralName(active)}】本阶段以此法获得${gain}张、弃置${disc}张，不摸牌`)
        }
        gf.ganfurenZhijieTargetIndex = undefined
        gf.ganfurenZhijieCategory = undefined
        gf.ganfurenZhijiePhaseKey = undefined
        gf.ganfurenZhijieGainCount = 0
        gf.ganfurenZhijieDiscardCount = 0
    }
}

// ── 淑慎 ─────────────────────────────────────────────────────────────

function shushenCandidates(state: GameState, gf: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, gf)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
}

function askGanfurenShushen(state: GameState, gf: GeneralInstance, kind: 'heal' | 'gain'): void {
    if (!gf.alive || !hasSkill(gf, SHUSHEN)) return
    const turn = state.turnSerial ?? 0
    if (kind === 'heal' && gf.ganfurenShushenHealTurn === turn) return
    if (kind === 'gain' && gf.ganfurenShushenGainTurn === turn) return
    const cands = shushenCandidates(state, gf)
    if (cands.length === 0) return
    if (kind === 'heal') gf.ganfurenShushenHealTurn = turn
    else gf.ganfurenShushenGainTurn = turn
    askSkill(state, gf, SHUSHEN, '淑慎',
        kind === 'heal'
            ? '你回复体力后：令一名其他角色摸两张牌？'
            : '你一次获得至少两张牌后：令一名其他角色回复1点体力？',
        { ganfuren_shushen_kind: kind, ganfuren_shushen_candidates: cands }, false)
    addLog(state, `【${getGeneralName(gf)}】可发动【淑慎】（${kind === 'heal' ? '回复体力后' : '一次获得至少两张牌后'}）`)
}

registerHealHook((state, target, healed) => {
    if (healed <= 0 || !target?.alive || !hasSkill(target, SHUSHEN)) return
    askGanfurenShushen(state, target, 'heal')
})

registerCardGainHook((state, receiver, addedCardIds) => {
    if (!receiver?.alive || addedCardIds.length < 2 || !hasSkill(receiver, SHUSHEN)) return
    askGanfurenShushen(state, receiver, 'gain')
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SHUSHEN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if ((data as { action?: string }).action === 'decline') return
    if (!general.alive || !hasSkill(general, SHUSHEN)) return
    const ctx = skillPendingCtx(pending, SHUSHEN)
    const kind = ctx.ganfuren_shushen_kind === 'gain' ? 'gain' : 'heal'
    const rawCands = ctx.ganfuren_shushen_candidates
    const cands = rawCands?.length ? rawCands : shushenCandidates(state, general)
    const live = cands.filter(i => state.generals[i]?.alive && i !== indexOfGeneral(state, general))
    if (live.length === 0) return
    askChooseTarget(state, general, ASK_SHUSHEN_TARGET, '淑慎',
        kind === 'heal' ? '令一名其他角色摸两张牌' : '令一名其他角色回复1点体力',
        live, { ganfuren_shushen_kind: kind })
    addLog(state, `【${getGeneralName(general)}】发动【淑慎】，选择${kind === 'heal' ? '令一名其他角色摸两张牌' : '令一名其他角色回复1点体力'}`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_SHUSHEN_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SHUSHEN)
    const allowed = ctx.candidateIndices ?? []
    const raw = (data as { targetIndex?: number; targetIndices?: number[] }).targetIndex
        ?? (data as { targetIndices?: number[] }).targetIndices?.[0]
    const idx = Number(raw)
    if (!Number.isInteger(idx) || !allowed.includes(idx)) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    if (ctx.ganfuren_shushen_kind === 'gain') {
        recoverHp(state, target, 1)
        addLog(state, `【${getGeneralName(general)}】【淑慎】：令【${getGeneralName(target)}】回复1点体力`)
    } else {
        const drawn = drawForGeneral(state, target, 2)
        if (drawn.length > 0) target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【淑慎】：令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    }
}) as ResponseHandler)
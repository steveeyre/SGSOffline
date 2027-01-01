import { enterDiscardPile } from './card-loss-hooks'
/**
 * 张昌蒲（魏·3 体力·女）：严教 / 省身（乱斗池）。
 *
 * 严教：出牌阶段限一次，选择一名其他角色并亮出牌堆顶 4 + X 张牌（X 为省身累计的加牌数），
 *   令该角色将这些牌分成点数之和相等的两组并分配给你与其，剩余的牌置入弃牌堆。
 *   若未分组的牌数大于 1，你本回合的手牌上限 -1。
 *   口径：
 *   - 由目标角色在「三栏面板」中把牌分到「给张昌蒲 / 给该角色 / 未分组」；
 *     给两边的牌点数和必须相等；若亮出的牌中存在非空等和分法，则两边都必须至少有一张牌，
 *     否则只能全部未分组（无法等分时）。
 *   - 未分组牌进入弃牌堆；未分组数 > 1 时给张昌蒲记本回合手牌上限 -1（回合结束清零）。
 *   - 省身：受到伤害后，摸 1 张（若手牌数为全场最少则摸 2 张），并令下一次严教亮牌数 +1
 *     （若体力值为全场最少则 +2）；多次受伤在下次严教前可累计。
 */
import {
    Card,
    GameState,
    GeneralInstance,
    PendingResponse,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askSkill, drawForGeneral } from './damage'
import { guardSkill } from './skill-primitives'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'

export const ZHANGCHANGPU_YANJIAO = 'zhangchangpu_yanjiao'
export const ZHANGCHANGPU_SHENSHEN = 'zhangchangpu_shenshen'

function readFirstTarget(data: object): number | undefined {
    const d = data as Record<string, unknown>
    const raw = d.targetIndices ?? d.targetIndex
    if (Array.isArray(raw)) {
        const n = Number(raw[0])
        return Number.isInteger(n) ? n : undefined
    }
    if (raw === undefined) return undefined
    const n = Number(raw)
    return Number.isInteger(n) ? n : undefined
}

function readIds(data: object, key: 'topCardIds' | 'bottomCardIds'): string[] {
    const raw = (data as Record<string, unknown>)[key]
    if (!Array.isArray(raw)) return []
    return [...new Set(raw.map(String))]
}

/**
 * 判断亮出的牌里是否存在「两组非空、点数和相等、互不相交」的分法。
 * 用状态集合 DP：(sumA, sumB) 表示前若干张牌分别分给 A / B / 未分组后可达的两边点数和。
 */
export function hasEqualSumSplit(cards: Card[]): boolean {
    if (cards.length < 2) return false
    const maxSum = cards.reduce((sum, c) => sum + (c.value ?? 0), 0)
    if (maxSum <= 0) return false
    const base = maxSum + 1
    let states = new Set<number>([0])
    for (const card of cards) {
        const v = card.value ?? 0
        const next = new Set<number>(states)
        for (const key of states) {
            const a = Math.floor(key / base)
            const b = key % base
            if (a + v <= maxSum) next.add((a + v) * base + b)
            if (b + v <= maxSum) next.add(a * base + (b + v))
        }
        states = next
    }
    for (let sum = 1; sum <= maxSum; sum++) {
        if (states.has(sum * base + sum)) return true
    }
    return false
}

registerSkillHandler(ZHANGCHANGPU_YANJIAO, guardSkill(ZHANGCHANGPU_YANJIAO, (state, general) => {
    if (!general.alive) return { error: '角色已死亡' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动【严教】' }
    }
    if (general.zhangchangpuYanjiaoTurn === state.turnSerial) return { error: '本回合已发动过【严教】' }
    const candidates = state.generals
        .map((g, idx) => (g.alive && g !== general ? idx : -1))
        .filter((idx) => idx >= 0)
    if (candidates.length === 0) return { error: '没有其他角色' }
    const revealCount = 4 + (general.zhangchangpuYanjiaoBonus ?? 0)
    askSkill(state, general, ZHANGCHANGPU_YANJIAO, '严教',
        `选择一名其他角色并亮出牌堆顶${revealCount}张牌，由其分成点数之和相等的两组并分配给你与其，剩余未分组的牌置入弃牌堆`,
        {
            options: [
                { action: 'confirm', label: '发动严教' },
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: candidates,
        },
        true)
}))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGCHANGPU_YANJIAO, ((state, general, pending, data) => {
    if (data.action === 'decline' || data.action === 'cancel') {
        state.pendingResponseQueue.shift()
        return
    }
    if (!general.alive) return { error: '角色已死亡' }
    const ownerIdx = indexOfGeneral(state, general)
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== ownerIdx) {
        return { error: '只能在你的出牌阶段发动【严教】' }
    }
    if (general.zhangchangpuYanjiaoTurn === state.turnSerial) return { error: '本回合已发动过【严教】' }
    const targetIdx = readFirstTarget(data)
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (targetIdx === undefined || !target?.alive || targetIdx === ownerIdx) {
        return { error: '请选择一名其他角色' }
    }
    state.pendingResponseQueue.shift()
    general.zhangchangpuYanjiaoTurn = state.turnSerial
    const bonus = Math.max(0, general.zhangchangpuYanjiaoBonus ?? 0)
    general.zhangchangpuYanjiaoBonus = 0
    const revealCount = 4 + bonus
    const revealed = drawCards(state, revealCount).map((c: Card) => ({ ...c }))
    addLog(state, `【${getGeneralName(general)}】【严教】亮出牌堆顶${revealed.length}张牌${bonus > 0 ? `（省身加${bonus}张）` : ''}：${revealed.map((c) => cardFullName(c)).join('、')}`)
    if (revealed.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【严教】牌堆没有牌可亮`)
        return
    }
    const hasSplit = hasEqualSumSplit(revealed)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: targetIdx,
        context: {
            mode: 'yanjiao',
            guanxingCards: revealed,
            guanxingTopLabel: `给${getGeneralName(general)}`,
            guanxingBottomLabel: `给${getGeneralName(target)}`,
            zhangchangpu_yanjiao_ownerIndex: ownerIdx,
            zhangchangpu_yanjiao_hasSplit: hasSplit,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【严教】令【${getGeneralName(target)}】将这些牌分成点数之和相等的两组并分配`)
}) as ResponseHandler)

/**
 * SKILL_GUANXING_ARRANGE 的「严教」分支（由 respond-simple 调用）。
 * top = 给张昌蒲，bottom = 给目标；未提交的牌进入弃牌堆。
 */
export function resolveYanjiaoArrange(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: object,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const cards = (ctx.guanxingCards ?? []) as Card[]
    const kind = ctx.yanjiao_kind === 'xumu' ? 'xumu' : 'zhangchangpu'
    const ownerIdx = kind === 'xumu'
        ? Number(ctx.yanjiao_ownerIndex)
        : Number(ctx.zhangchangpu_yanjiao_ownerIndex)
    const owner = Number.isInteger(ownerIdx) ? state.generals[ownerIdx] : undefined
    if (!owner) return { error: '找不到严教发起者' }
    const byId = new Map(cards.map((c) => [c.id, c]))
    const topIds = readIds(data, 'topCardIds')
    const bottomIds = readIds(data, 'bottomCardIds')
    const allIds = new Set(byId.keys())
    const submitted = [...topIds, ...bottomIds]
    if (new Set(submitted).size !== submitted.length || !submitted.every((id) => allIds.has(id))) {
        return { error: '分牌结果中有无效或重复的牌' }
    }
    const topCards = topIds.map((id) => byId.get(id)!).filter(Boolean)
    const bottomCards = bottomIds.map((id) => byId.get(id)!).filter(Boolean)
    const sumTop = topCards.reduce((s, c) => s + (c.value ?? 0), 0)
    const sumBottom = bottomCards.reduce((s, c) => s + (c.value ?? 0), 0)
    if (sumTop !== sumBottom) {
        return { error: `两组牌的点数之和必须相等（当前 ${sumTop} / ${sumBottom}）` }
    }
    const hasSplit = kind === 'xumu'
        ? ctx.yanjiao_hasSplit === true
        : ctx.zhangchangpu_yanjiao_hasSplit === true
    if (hasSplit) {
        if (topCards.length === 0 || bottomCards.length === 0) {
            return { error: '这些牌存在等和分法，两组都至少需要一张牌' }
        }
    } else if (topCards.length > 0 || bottomCards.length > 0) {
        return { error: '这些牌无法分成两组点数之和相等的非空牌' }
    }
    state.pendingResponseQueue.shift()
    const used = new Set([...topIds, ...bottomIds])
    const leftover = cards.filter((c) => !used.has(c.id))
    if (topCards.length > 0) owner.hand.push(...topCards)
    if (bottomCards.length > 0) targetGeneral.hand.push(...bottomCards)
    if (leftover.length > 0) enterDiscardPile(state, ...leftover)
    addLog(state, `【${getGeneralName(targetGeneral)}】【严教】将${topCards.length}张牌（点数和${sumTop}）分给【${getGeneralName(owner)}】，将${bottomCards.length}张牌分给自己${leftover.length > 0 ? `，剩余${leftover.length}张置入弃牌堆` : ''}`)
    if (leftover.length > 1) {
        if (kind === 'xumu') {
            owner.handLimitPenalty = (owner.handLimitPenalty ?? 0) + 1
            addLog(state, `【${getGeneralName(owner)}】【严教】未分组的牌数大于1，本回合手牌上限-1`)
        } else {
            owner.zhangchangpuTurnPenalty = (owner.zhangchangpuTurnPenalty ?? 0) + 1
            addLog(state, `【${getGeneralName(owner)}】【严教】未分组的牌数大于1，本回合手牌上限-1`)
        }
    }
    // 舌耕（徐母）：若徐母因此获得的牌比目标多，下一次挑衅额外弃一张
    if (kind === 'xumu' && ctx.xumu_yanjiao_shegeng === true && topCards.length > bottomCards.length) {
        owner.xumuTiaoxinDiscard = (owner.xumuTiaoxinDiscard ?? 0) + 1
        addLog(state, `【${getGeneralName(owner)}】【舌耕】获得的牌更多，下一次挑衅额外弃置一张`)
    }
}

/** 供 AI 目标在严教分牌时挑一组等和解；ownerIds 给张昌蒲，targetIds 给目标角色 */
export function findBestYanjiaoSplit(
    cards: Card[],
    score: (ownerCards: Card[], targetCards: Card[]) => number,
): { ownerIds: string[]; targetIds: string[] } | null {
    const n = cards.length
    if (n < 2) return null
    let best: { ownerIds: string[]; targetIds: string[] } | null = null
    let bestScore = -Infinity
    const owner: Card[] = []
    const target: Card[] = []
    const visit = (i: number, sumOwner: number, sumTarget: number): void => {
        if (i === n) {
            if (owner.length === 0 || target.length === 0 || sumOwner !== sumTarget) return
            const s = score(owner, target)
            if (s > bestScore) {
                bestScore = s
                best = { ownerIds: owner.map((c) => c.id), targetIds: target.map((c) => c.id) }
            }
            return
        }
        // 未分组
        visit(i + 1, sumOwner, sumTarget)
        owner.push(cards[i])
        visit(i + 1, sumOwner + (cards[i].value ?? 0), sumTarget)
        owner.pop()
        target.push(cards[i])
        visit(i + 1, sumOwner, sumTarget + (cards[i].value ?? 0))
        target.pop()
    }
    visit(0, 0, 0)
    return best
}

// ─────────────────────────── 省身：受到伤害后（可选择是否发动） ───────────────────────────

const ASK_SHENSHEN_CONFIRM = 'zhangchangpu_shenshen_confirm'

registerDamageAftershock('afterDamageAlive', 960, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    if (!hasSkill(target, ZHANGCHANGPU_SHENSHEN)) return
    const alive = state.generals.filter((g) => g.alive)
    if (alive.length === 0) return
    const minHand = Math.min(...alive.map((g) => g.hand.length))
    const minHp = Math.min(...alive.map((g) => g.hp))
    const drawCount = target.hand.length <= minHand ? 2 : 1
    const bonus = target.hp <= minHp ? 2 : 1
    askSkill(state, target, ASK_SHENSHEN_CONFIRM, '省身',
        `你可以摸${drawCount}张牌，并令下一次【严教】亮出的牌数+${bonus}`,
        {
            options: [
                { action: 'confirm', label: `发动：摸${drawCount}张牌并令下次严教+${bonus}` },
                { action: 'decline', label: '不发动' },
            ],
            zhangchangpu_shenshen_owner: indexOfGeneral(state, target),
            zhangchangpu_shenshen_draw: drawCount,
            zhangchangpu_shenshen_bonus: bonus,
        },
        true,
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHENSHEN_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const ctx = pendingCtx(pending) as Record<string, any>
    const owner = state.generals[Number(ctx.zhangchangpu_shenshen_owner ?? -1)] ?? general
    if (!owner?.alive || !hasSkill(owner, ZHANGCHANGPU_SHENSHEN)) return
    const drawCount = Math.max(0, Number(ctx.zhangchangpu_shenshen_draw ?? 1))
    const bonus = Number(ctx.zhangchangpu_shenshen_bonus ?? 1)
    const drawn = drawForGeneral(state, owner, drawCount)
    owner.hand.push(...drawn)
    owner.zhangchangpuYanjiaoBonus = (owner.zhangchangpuYanjiaoBonus ?? 0) + bonus
    addLog(state, `【${getGeneralName(owner)}】【省身】摸${drawn.length}张牌，下一次【严教】亮出的牌数+${bonus}（当前累计+${owner.zhangchangpuYanjiaoBonus}）`)
}) as ResponseHandler)
import { enterDiscardPile } from './card-loss-hooks'
/**
 * 庞淯（魏·3 体力·男）与夏侯尚（魏·4 体力·男），乱斗池。
 *
 * 庞淯：
 *   伏剑：出牌阶段，你可以将最后一张手牌当作【无中生有】使用。你于出牌阶段使用普通锦囊牌不能被响应。
 *   感义：锁定技，所有角色摸牌阶段改为摸一张牌，然后上家与下家各摸一张牌。
 * 夏侯尚：
 *   问锋：出牌阶段限一次，你可令任意名其他角色各猜测你的手牌中是否有【杀】。
 *         然后你展示手牌，若你的手牌中：有【杀】，当你于此阶段内使用【杀】选择目标后，
 *         你令所有选择“否”的角色也成为此【杀】的目标；没有【杀】，你弃置所有选择“是”
 *         的角色的各一张牌。你摸 X 张牌（X 为猜错的角色数）。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerSkillUseCase } from './use-case-registry'
import { engineDeps } from './generals-shared'
import {
    currentPhaseKey,
    detachCardFromHandOrEquip,
    discardCardsOf,
    findCardInHandOrEquip,
    hasSkill,
    indexOfGeneral,
    markCentralCard,
} from './base'
import { drawToHand } from './damage'
import { registerSlashTargetsPreHook } from './card-used-hooks'
import { askPickCard } from './skill-primitives'
import { registerCardUseUnavoidableHook } from './card-use-unavoidable'

export const PANGYU_FUJIAN = 'pangyu_fujian'
export const PANGYU_GANYI = 'pangyu_ganyi'
export const XIAHOUSHANG_WENFENG = 'xiahoushang_wenfeng'
export const ASK_WENFENG_GUESS = 'xiahoushang_wenfeng_guess'
export const ASK_WENFENG_DISCARD = 'xiahoushang_wenfeng_discard'

// ─────────────────────────────────────────────────────────────
// 庞淯 · 伏剑
// ─────────────────────────────────────────────────────────────

export function useCasePangyuFujian(a: {
    state: GameState
    general: GeneralInstance
}): { error: string } | void {
    const { state, general } = a
    if (!hasSkill(general, PANGYU_FUJIAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (indexOfGeneral(state, general) !== state.activeGeneralIndex) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.hand.length !== 1) {
        return { error: '【伏剑】需要将最后一张手牌当作【无中生有】使用' }
    }
    const base = general.hand.pop()!
    // 实体牌进入弃牌堆，随后视为使用【无中生有】
    enterDiscardPile(state, base)
    markCentralCard(state, base)
    addLog(state, `【${getGeneralName(general)}】【伏剑】将最后一张手牌${cardFullName(base)}当【无中生有】使用`)
    engineDeps().executeVirtualTrick(
        state,
        general,
        TrickCardName.DRAW_TWO,
        base.suit,
        base.value ?? 1,
        [indexOfGeneral(state, general)],
        false,
    )
}

registerSkillUseCase(PANGYU_FUJIAN, useCasePangyuFujian)

/**
 * 伏剑：你于出牌阶段使用普通锦囊牌不能被响应。
 * 与「同援 / 共护」同一口径：给牌打上 unavoidable 标记，无懈可击窗口直接跳过；
 * 出牌阶段包含庞淯自己的出牌阶段（含额外出牌阶段）与他通过伏剑转化的无中生有。
 */
registerCardUseUnavoidableHook((state, general, card) => {
    if (!hasSkill(general, PANGYU_FUJIAN)) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (indexOfGeneral(state, general) !== state.activeGeneralIndex) return
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return
    if (card.unavoidable) return
    card.unavoidable = true
    addLog(state, `【${getGeneralName(general)}】【伏剑】此普通锦囊不能被响应`)
})

// ─────────────────────────────────────────────────────────────
// 庞淯 · 感义（锁定技）
// ─────────────────────────────────────────────────────────────

/** 场上是否有存活且拥有【感义】的角色 */
export function pangyuGanyiActive(state: GameState): boolean {
    return state.generals.some((g) => g.alive && hasSkill(g, PANGYU_GANYI))
}

/** 当前角色摸牌阶段结算后：其上家与下家各摸一张牌（跳过阵亡角色） */
export function resolvePangyuGanyiNeighborDraws(state: GameState, drawer: GeneralInstance): void {
    const owner = state.generals.find((g) => g.alive && hasSkill(g, PANGYU_GANYI))
    if (!owner) return
    const drawerIdx = indexOfGeneral(state, drawer)
    if (drawerIdx < 0) return
    const alive = state.generals.map((g, idx) => ({ g, idx })).filter(({ g }) => g.alive)
    if (alive.length <= 1) return
    const pos = alive.findIndex(({ idx }) => idx === drawerIdx)
    if (pos < 0) return
    const neighbors: Array<{ g: GeneralInstance; label: string }> = []
    const prev = alive[(pos - 1 + alive.length) % alive.length]
    const next = alive[(pos + 1) % alive.length]
    if (prev) neighbors.push({ g: prev.g, label: '上家' })
    if (next) neighbors.push({ g: next.g, label: '下家' })
    for (const { g, label } of neighbors) {
        if (!g.alive) continue
        const drawn = drawToHand(state, g, 1)
        addLog(state, `【${getGeneralName(owner)}】【感义】令${label}【${getGeneralName(g)}】摸${drawn.length}张牌`)
    }
}

// ─────────────────────────────────────────────────────────────
// 夏侯尚 · 问锋
// ─────────────────────────────────────────────────────────────

function aliveOthersOf(state: GameState, owner: GeneralInstance): number[] {
    const ownerIdx = indexOfGeneral(state, owner)
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== ownerIdx)
        .map(({ idx }) => idx)
}

function askNextWenfengGuess(
    state: GameState,
    ownerIdx: number,
    targets: number[],
    index: number,
    yes: number[],
    no: number[],
): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    let nextIndex = index
    while (nextIndex < targets.length && !state.generals[targets[nextIndex]]?.alive) nextIndex++
    if (nextIndex >= targets.length) {
        finishWenfengReveal(state, ownerIdx, yes, no)
        return
    }
    const targetIdx = targets[nextIndex]
    const target = state.generals[targetIdx]
    if (!target?.alive) {
        askNextWenfengGuess(state, ownerIdx, targets, nextIndex + 1, yes, no)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【问锋】令【${getGeneralName(target)}】猜测其手牌中是否有【杀】`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: ASK_WENFENG_GUESS,
            skillName: '问锋',
            description: `猜测【${getGeneralName(owner)}】的手牌中是否有【杀】`,
            options: [
                { action: 'yes', label: '是' },
                { action: 'no', label: '否' },
            ],
            xiahoushang_wenfeng_owner: ownerIdx,
            xiahoushang_wenfeng_targets: targets,
            xiahoushang_wenfeng_index: nextIndex + 1,
            xiahoushang_wenfeng_yes: yes,
            xiahoushang_wenfeng_no: no,
        },
    })
}

function finishWenfengReveal(state: GameState, ownerIdx: number, yes: number[], no: number[]): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const hasSlash = owner.hand.some((c) => isSlashCard(c))
    const shown = owner.hand.map((c) => cardFullName(c)).join('、') || '（无手牌）'
    addLog(state, `【${getGeneralName(owner)}】【问锋】展示手牌：${shown}（${hasSlash ? '有' : '没有'}【杀】）`)
    const phaseKey = currentPhaseKey(state)
    if (hasSlash) {
        owner.xiahoushangWenfengPhaseKey = phaseKey
        owner.xiahoushangWenfengNoTargets = no.filter((idx) => state.generals[idx]?.alive)
        if (owner.xiahoushangWenfengNoTargets.length > 0) {
            const names = owner.xiahoushangWenfengNoTargets
                .map((idx) => getGeneralName(state.generals[idx]))
                .map((n) => `【${n}】`)
                .join('、')
            addLog(state, `【${getGeneralName(owner)}】【问锋】本阶段使用【杀】时，${names}也成为目标`)
        }
        const wrong = no.length
        if (wrong > 0) {
            const drawn = drawToHand(state, owner, wrong)
            addLog(state, `【${getGeneralName(owner)}】【问锋】猜错的角色有${wrong}名，摸${drawn.length}张牌`)
        }
        return
    }
    // 没有【杀】：清掉旧的有杀状态，依次弃置所有猜“是”角色的各一张牌，然后摸猜错数（猜“是”的人数）张牌
    owner.xiahoushangWenfengPhaseKey = undefined
    owner.xiahoushangWenfengNoTargets = []
    const yesAlive = yes.filter((idx) => state.generals[idx]?.alive)
    continueWenfengDiscards(state, ownerIdx, yesAlive, yesAlive.length)
}

function continueWenfengDiscards(
    state: GameState,
    ownerIdx: number,
    pendingYes: number[],
    wrongCount: number,
): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    while (pendingYes.length > 0) {
        const targetIdx = pendingYes[0]
        const target = state.generals[targetIdx]
        if (!target?.alive) {
            pendingYes.shift()
            continue
        }
        const pool: Card[] = [
            ...target.hand,
            ...Object.values(target.equip).filter((c): c is Card => !!c),
        ]
        if (pool.length === 0) {
            pendingYes.shift()
            continue
        }
        askPickCard(state, owner, ASK_WENFENG_DISCARD, '问锋', `弃置【${getGeneralName(target)}】的一张牌`, {
            count: 1,
            minCount: 1,
            candidateCardIds: pool.map((c) => c.id),
            extra: {
                xiahoushang_wenfeng_owner: ownerIdx,
                xiahoushang_wenfeng_discard_target: targetIdx,
                xiahoushang_wenfeng_discard_rest: pendingYes.slice(1),
                xiahoushang_wenfeng_wrong_count: wrongCount,
            },
        })
        return
    }
    if (wrongCount > 0) {
        const drawn = drawToHand(state, owner, wrongCount)
        addLog(state, `【${getGeneralName(owner)}】【问锋】猜错的角色有${wrongCount}名，摸${drawn.length}张牌`)
    }
}

export function useCaseXiahoushangWenfeng(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
}): { error: string } | void {
    const { state, general, targets } = a
    if (!hasSkill(general, XIAHOUSHANG_WENFENG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (indexOfGeneral(state, general) !== state.activeGeneralIndex) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const validTargets: number[] = []
    for (const target of targets) {
        if (!target?.alive || target === general) return { error: '请选择其他角色' }
        const idx = indexOfGeneral(state, target)
        if (idx < 0) return { error: '请选择其他角色' }
        if (!validTargets.includes(idx)) validTargets.push(idx)
    }
    if (validTargets.length === 0) return { error: '请选择至少一名其他角色' }
    const ownerIdx = indexOfGeneral(state, general)
    askNextWenfengGuess(state, ownerIdx, validTargets, 0, [], [])
}

registerSkillUseCase(XIAHOUSHANG_WENFENG, useCaseXiahoushangWenfeng)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_WENFENG_GUESS, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.xiahoushang_wenfeng_owner ?? -1)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const action = String((data as Record<string, unknown>).action ?? '')
    if (action !== 'yes' && action !== 'no') return { error: '请选择“是”或“否”' }
    const targetIdx = indexOfGeneral(state, general)
    if (targetIdx < 0) return { error: '猜测者不在场' }
    const targets = Array.isArray(ctx.xiahoushang_wenfeng_targets)
        ? ctx.xiahoushang_wenfeng_targets.map((n) => Number(n)).filter((n) => Number.isInteger(n))
        : []
    const index = Number(ctx.xiahoushang_wenfeng_index ?? targets.length)
    const yes = Array.isArray(ctx.xiahoushang_wenfeng_yes)
        ? [...ctx.xiahoushang_wenfeng_yes.map((n) => Number(n))]
        : []
    const no = Array.isArray(ctx.xiahoushang_wenfeng_no)
        ? [...ctx.xiahoushang_wenfeng_no.map((n) => Number(n))]
        : []
    state.pendingResponseQueue.shift()
    if (action === 'yes') yes.push(targetIdx)
    else no.push(targetIdx)
    addLog(state, `【${getGeneralName(general)}】猜测【${getGeneralName(owner)}】的手牌中${action === 'yes' ? '有' : '没有'}【杀】`)
    askNextWenfengGuess(state, ownerIdx, targets, index, yes, no)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_WENFENG_DISCARD, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.xiahoushang_wenfeng_owner ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const targetIdx = Number(ctx.xiahoushang_wenfeng_discard_target ?? -1)
    const target = state.generals[targetIdx]
    const rawId = (data.cardIds ?? [])[0] ?? data.cardId
    const id = rawId === undefined ? '' : String(rawId)
    if (!owner?.alive || !target?.alive || !id) return { error: '请选择一张牌' }
    const card = findCardInHandOrEquip(target, id)
    if (!card) return { error: '请选择其一张牌' }
    const rest = Array.isArray(ctx.xiahoushang_wenfeng_discard_rest)
        ? ctx.xiahoushang_wenfeng_discard_rest.map((n) => Number(n))
        : []
    const wrongCount = Number(ctx.xiahoushang_wenfeng_wrong_count ?? 0)
    state.pendingResponseQueue.shift()
    const taken = detachCardFromHandOrEquip(state, target, card.id)
    if ('error' in taken) return { error: taken.error }
    discardCardsOf(state, target, [taken])
    addLog(state, `【${getGeneralName(owner)}】【问锋】弃置【${getGeneralName(target)}】的${cardFullName(taken)}`)
    continueWenfengDiscards(state, ownerIdx, rest, wrongCount)
}) as ResponseHandler)

/**
 * 问锋②（有【杀】分支）：本阶段内夏侯尚使用【杀】选择目标后，把所有选择“否”的角色追加为目标的
 * 合法目标（不因距离/目标上限排除，已阵亡/已为目标/使用者本人除外）。
 * 在 card-play.ts 的目标合法性校验之后、其他指定目标后钩子之前调用。
 */
export function maybeXiahoushangWenfengSlashTargets(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): boolean {
    if (!hasSkill(user, XIAHOUSHANG_WENFENG)) return false
    if (!isSlashCard(card)) return false
    if (user.xiahoushangWenfengPhaseKey !== currentPhaseKey(state)) return false
    const already = new Set(targets.map((t) => indexOfGeneral(state, t)))
    const extra: GeneralInstance[] = []
    for (const idx of user.xiahoushangWenfengNoTargets ?? []) {
        if (already.has(idx)) continue
        const candidate = state.generals[idx]
        if (!candidate?.alive || candidate === user) continue
        extra.push(candidate)
        already.add(idx)
    }
    if (extra.length === 0) return false
    targets.push(...extra)
    if (card.resolvedTargetIndices) {
        card.resolvedTargetIndices = targets.map((t) => indexOfGeneral(state, t))
    }
    addLog(state, `【${getGeneralName(user)}】【问锋】令选择“否”的${extra.map((t) => `【${getGeneralName(t)}】`).join('、')}也成为${cardFullName(card)}的目标`)
    return true
}

// 问锋②：本阶段使用【杀】选择目标后，把所有选择「否」的角色追加为目标（须在逐目标结算前）
registerSlashTargetsPreHook((state, general, card, targets) => {
    maybeXiahoushangWenfengSlashTargets(state, general, card, targets)
})

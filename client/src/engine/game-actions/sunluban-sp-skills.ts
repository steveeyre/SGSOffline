import { enterDiscardPile } from './card-loss-hooks'
/**
 * SP孙鲁班（党伐 / 长袖）。3 体力 · 吴 · 女。
 *
 * - 党伐：每个回合限一次，任一阶段结束时，可弃置任意名手牌数之和为 X 的角色的所有牌；
 *   回合结束时，本回合未受过伤且因此技能弃牌的角色摸两倍于其弃牌数张牌（X 为存活角色数，
 *   若已发动过长袖则使用固定后的常数）。
 * - 长袖：限定技，出牌阶段，固定所有角色当前的 X（按当前局面求值，之后不再变化）。
 *
 * 党伐的阶段结束询问与「说盟」同类：挂起时把续接标签与跳过标记留在发动者身上，
 * 响应完毕后再按阶段标签接回对应阶段流程；每个阶段只问一次，放弃不消耗本回合次数。
 */
import {
    Card, EquipSlot, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, drawForGeneral } from './damage'
import { detachCardFromHandOrEquip, hasSkill, indexOfGeneral } from './base'
import { registerSkillUseCase } from './use-case-registry'
import { registerSkillXVariable, resolveSkillX, snapshotAllSkillX } from './skill-x'
import './skill-x-builtins'
import { continueTurnFromJudge, enterDiscardPhaseOrSkip, finishTurn } from '../turn-manager'
import { finishJudgePhaseAfterDangfa, finishDrawPhaseAfterDangfa } from '../turn-phase-flow'
import { finishTurnTailAfterDangfa } from '../turn-finish'

export const SUNLUBAN_SP_DANGFA = 'sunluban_sp_dangfa'
export const SUNLUBAN_SP_CHANGXIU = 'sunluban_sp_changxiu'

const DANGFA_PICK = 'sunluban_sp_dangfa_pick'
const DANGFA_CONTINUE = 'sunluban_sp_dangfa_continue'

/** 党伐的 X：存活角色数。长袖发动时按当前值固定。 */
registerSkillXVariable({
    skillId: SUNLUBAN_SP_DANGFA,
    key: 'x',
    evaluate: (state) => state.generals.filter(g => g.alive).length,
})

function aliveCount(state: GameState): number {
    return state.generals.filter(g => g.alive).length
}

function dangfaX(state: GameState, general: GeneralInstance): number {
    return Math.max(0, resolveSkillX(state, general, SUNLUBAN_SP_DANGFA, 'x', aliveCount(state)))
}

function readAction(data: any): string {
    return String(data?.action ?? '')
}

function readTargetIndex(data: any): number | undefined {
    const raw = data?.targetIndex ?? (Array.isArray(data?.targetIndices) ? data.targetIndices[0] : undefined)
    if (raw === undefined || raw === null) return undefined
    const n = Number(raw)
    return Number.isInteger(n) ? n : undefined
}

function selectedIndices(general: GeneralInstance): number[] {
    return [...(general.dangfaSelected ?? [])]
}

function feasibleHandSum(counts: number[], target: number): boolean {
    if (target < 0) return false
    const dp = new Array<boolean>(target + 1).fill(false)
    dp[0] = true
    for (const n of counts) {
        if (n <= 0 || n > target) continue
        for (let s = target; s >= n; s--) {
            if (dp[s - n]) dp[s] = true
        }
    }
    return dp[target]
}

function pickCandidates(
    state: GameState,
    selected: number[],
    remaining: number,
    zeroOnly = false,
): number[] {
    const sel = new Set(selected)
    const alive = state.generals.map((g, i) => ({ g, i })).filter(({ g, i }) => g.alive && !sel.has(i))
    if (remaining <= 0 || zeroOnly) {
        return alive.filter(({ g }) => g.hand.length === 0).map(({ i }) => i)
    }
    const result: number[] = []
    for (const { g, i } of alive) {
        const n = g.hand.length
        if (n <= 0 || n > remaining) continue
        const others = alive.filter(o => o.i !== i).map(o => o.g.hand.length)
        if (feasibleHandSum(others, remaining - n)) result.push(i)
    }
    return result
}

function clearDangfaPromptFields(general: GeneralInstance): void {
    general.dangfaSelected = undefined
    general.dangfaRemaining = undefined
    general.dangfaResumeKey = undefined
    general.dangfaResumeSkipAction = undefined
    general.dangfaResumeSkipDraw = undefined
}

function askDangfaPick(
    state: GameState,
    general: GeneralInstance,
    selected: number[],
    remaining: number,
): void {
    const cands = pickCandidates(state, selected, remaining)
    if (cands.length === 0) {
        // 理论上不会出现（开始前已做子集和检查）；保底直接结束，避免卡死
        finishDangfaSelection(state, general)
        return
    }
    askChooseTarget(
        state, general, DANGFA_PICK, '党伐',
        `选择一名角色弃置其所有牌（还需手牌数之和 ${Math.max(0, remaining)}，已选 ${selected.length} 名）`,
        cands,
        { sunluban_sp_dangfa_selected: selected, sunluban_sp_dangfa_remaining: remaining },
        true,
    )
}

function askDangfaContinue(state: GameState, general: GeneralInstance): void {
    const selected = selectedIndices(general)
    const zeroCands = pickCandidates(state, selected, 0, true)
    if (zeroCands.length === 0) {
        finishDangfaSelection(state, general)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: DANGFA_CONTINUE,
            skillName: '党伐',
            description: '手牌数之和已达到 X：可继续选择手牌数为 0 的角色，或结束选择并弃牌',
            options: [
                { action: 'add_zero', label: '继续选择手牌数为 0 的角色' },
                { action: 'finish', label: '结束选择并弃牌' },
            ],
        },
    })
}

function discardAllZoneCards(state: GameState, target: GeneralInstance): number {
    let moved = 0
    // 手牌
    for (const id of target.hand.map(c => c.id)) {
        const detached = detachCardFromHandOrEquip(state, target, id)
        if ('error' in detached) continue
        enterDiscardPile(state, detached)
        moved += 1
    }
    // 装备区
    for (const slot of Object.values(EquipSlot)) {
        const eq = target.equip[slot]
        if (!eq) continue
        const detached = detachCardFromHandOrEquip(state, target, eq.id)
        if ('error' in detached) continue
        enterDiscardPile(state, detached)
        moved += 1
    }
    // 判定区（区域包含判定区）
    while ((target.judgeZone?.length ?? 0) > 0) {
        const card = target.judgeZone.shift()!
        enterDiscardPile(state, card)
        moved += 1
    }
    return moved
}

function finishDangfaSelection(state: GameState, owner: GeneralInstance): void {
    const selected = selectedIndices(owner)
    owner.dangfaSelected = undefined
    owner.dangfaRemaining = undefined
    let total = 0
    for (const idx of selected) {
        const target = state.generals[idx]
        if (!target?.alive) continue
        const moved = discardAllZoneCards(state, target)
        if (moved <= 0) continue
        total += moved
        const prev = target.dangfaMarkTurn === state.turnSerial ? (target.dangfaMarkCount ?? 0) : 0
        target.dangfaMarkTurn = state.turnSerial
        // 多个党伐来源在同一回合弃牌时累积到同一份延迟摸牌记录上
        target.dangfaMarkCount = prev + moved
        addLog(state, `【${getGeneralName(owner)}】【党伐】弃置【${getGeneralName(target)}】的所有牌（${moved}张）`)
    }
    addLog(state, `【${getGeneralName(owner)}】【党伐】共弃置${total}张牌`)
    resumeDangfaPhase(state, owner)
}

function startDangfaAsk(
    state: GameState,
    owner: GeneralInstance,
    resumeKey: string,
    skipAction: boolean,
    skipDraw: boolean,
): void {
    owner.dangfaSelected = undefined
    owner.dangfaRemaining = undefined
    owner.dangfaResumeKey = resumeKey
    owner.dangfaResumeSkipAction = skipAction
    owner.dangfaResumeSkipDraw = skipDraw
    const x = dangfaX(state, owner)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: SUNLUBAN_SP_DANGFA,
            skillName: '党伐',
            description: `阶段结束时可弃置任意名手牌数之和为${x}的角色所有牌（X=${x}）`,
            options: [
                { action: 'confirm', label: `发动【党伐】（手牌数之和=${x}）` },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【党伐】（X=${x}）`)
}

/**
 * 任一阶段结束时的党伐检查点：有可发动且本回合尚未发动过的 SP孙鲁班就挂起询问。
 * 返回 true 表示已挂起询问、调用方应停止当前阶段流程等待响应。
 */
export function maybeSunlubanSpDangfaPhaseEnd(
    state: GameState,
    resumeKey: string,
    extra: { skipAction?: boolean; skipDraw?: boolean } = {},
    excludeOwnerIndex?: number,
): boolean {
    if (state.pendingResponseQueue.length > 0) return false
    for (let i = 0; i < state.generals.length; i++) {
        if (i === excludeOwnerIndex) continue
        const owner = state.generals[i]
        if (!owner?.alive || !hasSkill(owner, SUNLUBAN_SP_DANGFA)) continue
        if (owner.dangfaTurn === state.turnSerial) continue
        if (owner.dangfaResumeKey) continue
        const x = dangfaX(state, owner)
        if (x <= 0) continue
        const counts = state.generals.filter(g => g.alive).map(g => g.hand.length)
        if (!feasibleHandSum(counts, x)) continue
        startDangfaAsk(state, owner, resumeKey, !!extra.skipAction, !!extra.skipDraw)
        return true
    }
    return false
}

function resumeDangfaPhase(
    state: GameState,
    owner: GeneralInstance,
    excludeOwner = true,
): void {
    const resumeKey = owner.dangfaResumeKey
    const skipAction = !!owner.dangfaResumeSkipAction
    const skipDraw = !!owner.dangfaResumeSkipDraw
    clearDangfaPromptFields(owner)
    if (!resumeKey) return
    // 同一阶段边界如果还有其他可发动的 SP孙鲁班，先让他们依次触发
    const ownerIdx = state.generals.indexOf(owner)
    if (maybeSunlubanSpDangfaPhaseEnd(state, resumeKey, { skipAction, skipDraw }, excludeOwner ? ownerIdx : undefined)) {
        return
    }
    const active = state.generals[state.activeGeneralIndex]
    switch (resumeKey) {
        case 'prep':
            continueTurnFromJudge(state, false, false, false)
            return
        case 'judge':
            if (active) finishJudgePhaseAfterDangfa(state, active, skipAction, skipDraw)
            return
        case 'draw':
            if (active) finishDrawPhaseAfterDangfa(state, active, skipAction)
            return
        case 'action':
            if (active) enterDiscardPhaseOrSkip(state, active)
            return
        case 'discard':
            finishTurn(state)
            return
        case 'end':
            finishTurnTailAfterDangfa(state)
            return
        default:
            if (active) enterDiscardPhaseOrSkip(state, active)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SUNLUBAN_SP_DANGFA, ((state, general, pending, data) => {
    const action = readAction(data)
    if (action !== 'confirm' && action !== 'decline') {
        return { error: '请选择是否发动【党伐】' }
    }
    // 第五批预选：玩家在点「发动【党伐】」前已选好一组手牌数之和为 X 的角色，直接一次结算
    const preselectedRaw = (data as any)?.targetIndices
    const preselected = Array.isArray(preselectedRaw)
        ? [...new Set(preselectedRaw.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n)))]
        : []
    if (action === 'confirm' && preselected.length > 0 && general?.alive && hasSkill(general, SUNLUBAN_SP_DANGFA)) {
        const x = dangfaX(state, general)
        if (!preselected.every(idx => state.generals[idx]?.alive)) {
            return { error: '【党伐】只能选择存活角色' }
        }
        const sum = preselected.reduce((s, idx) => s + state.generals[idx].hand.length, 0)
        if (sum !== x) {
            return { error: `【党伐】所选角色手牌数之和须为${x}` }
        }
        state.pendingResponseQueue.shift()
        general.dangfaTurn = state.turnSerial
        general.dangfaSelected = preselected
        general.dangfaRemaining = 0
        finishDangfaSelection(state, general)
        return
    }
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, SUNLUBAN_SP_DANGFA)) {
        if (general) resumeDangfaPhase(state, general, false)
        return
    }
    if (action === 'decline') {
        resumeDangfaPhase(state, general)
        return
    }
    // 确认发动：计入本回合已使用
    general.dangfaTurn = state.turnSerial
    const x = dangfaX(state, general)
    general.dangfaSelected = []
    general.dangfaRemaining = x
    askDangfaPick(state, general, [], x)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, DANGFA_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = readTargetIndex(data)
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive) {
        return { error: '请选择一名合法的角色' }
    }
    const selected = [...selectedIndices(general)]
    if (selected.includes(idx)) return { error: '不能重复选择同一名角色' }
    state.pendingResponseQueue.shift()
    selected.push(idx)
    const remaining = Math.max(0, (general.dangfaRemaining ?? 0) - state.generals[idx].hand.length)
    general.dangfaSelected = selected
    general.dangfaRemaining = remaining
    if (remaining <= 0) {
        askDangfaContinue(state, general)
    } else {
        askDangfaPick(state, general, selected, remaining)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DANGFA_CONTINUE, ((state, general, pending, data) => {
    const action = readAction(data)
    if (action !== 'add_zero' && action !== 'finish') {
        return { error: '请选择继续选择或结束选择' }
    }
    state.pendingResponseQueue.shift()
    if (action === 'finish') {
        finishDangfaSelection(state, general)
        return
    }
    general.dangfaRemaining = 0
    askDangfaPick(state, general, selectedIndices(general), 0)
}) as ResponseHandler)

/** 长袖：固定当前所有存活角色已登记的 X；未登记的技能不受影响。 */
export function applySunlubanSpChangxiu(state: GameState, general: GeneralInstance): number {
    const frozen = snapshotAllSkillX(state)
    addLog(state, `【${getGeneralName(general)}】【长袖】固定所有角色当前的X（${frozen}项）`)
    return frozen
}

registerSkillUseCase(SUNLUBAN_SP_CHANGXIU, ((a: { state: GameState; general: GeneralInstance }) => {
    const { state, general } = a
    if (!hasSkill(general, SUNLUBAN_SP_CHANGXIU)) return { error: '你没有此技能' }
    if ((general.usedLimitedSkills ?? []).includes(SUNLUBAN_SP_CHANGXIU)) {
        return { error: '此限定技已使用' }
    }
    general.usedLimitedSkills.push(SUNLUBAN_SP_CHANGXIU)
    applySunlubanSpChangxiu(state, general)
}) as any)

/** 回合结束时的党伐延迟摸牌：本回合因此技能弃过牌且未受过伤的角色摸两倍弃牌数。 */
export function resolveSunlubanSpDangfaTurnEnd(state: GameState): void {
    for (const general of state.generals) {
        if (general.dangfaMarkTurn !== state.turnSerial) continue
        const count = general.dangfaMarkCount ?? 0
        general.dangfaMarkTurn = undefined
        general.dangfaMarkCount = undefined
        if (!general.alive || count <= 0) continue
        if ((general.damageTakenThisTurn ?? 0) > 0) continue
        const drawn = drawForGeneral(state, general, count * 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】因【党伐】摸了${drawn.length}张牌`)
    }
}

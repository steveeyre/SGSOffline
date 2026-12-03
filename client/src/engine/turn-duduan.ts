/**
 * 独断（谋鲁肃）：回合开始时摸一张牌，跳过判定 / 摸牌 / 出牌 / 弃牌中的一个阶段，
 * 然后交换另外两个阶段的顺序。
 *
 * 引擎的回合流程是「判定 → 摸牌 → 出牌 → 弃牌」的链式调用（每个阶段完结时直接进入下一段），
 * 没法原地重排。这里把本回合的阶段拆成一份执行计划 `duduanPlan.order`，
 * 在四个阶段边界处插桩：
 *   - finishJudgePhaseAndContinue：判定结束，默认下一阶段是摸牌
 *   - runDrawPhase 尾部：摸牌结束，默认下一阶段是出牌
 *   - enterDiscardPhaseOrSkip：出牌结束，默认下一阶段是弃牌
 *   - finishTurn：弃牌结束，本应推进到下一名角色
 * 边界处若计划中的下一阶段与默认阶段不同，就由本模块直接执行计划里的阶段；
 * 相同则放行默认流程并推进指针。计划执行完毕（或没有计划）时一切照旧。
 *
 * 只有谋鲁肃拥有独断，插桩在不触发时是纯函数判断，不影响其他武将。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from './game-state'
import { getGeneralName } from './generals'
import { generalHasSkill as hasSkillById } from './skill-state'
import { registerSkillResponse, type ResponseHandler } from './skill-registry'
import { drawCards } from './deck'
import { finishJudgePhaseAndContinue, runDrawPhase } from './turn-phase-flow'
import { runJudgePhase, startJudgePhase } from './turn-judge-phase'
import { beginActionPhase } from './turn-action-phase'
import { enterDiscardPhaseOrSkip } from './turn-discard-phase'
import { finishTurn } from './turn-finish'

import type { TurnPlanPhase } from 'sgsoffline-shared'

/** 独断四阶段（重排范围） */
type PhaseKey = 'judge' | 'draw' | 'action' | 'discard'

const PHASES: PhaseKey[] = ['judge', 'draw', 'action', 'discard']

const PHASE_NAMES: Record<PhaseKey, string> = {
    judge: '判定', draw: '摸牌', action: '出牌', discard: '弃牌',
}

const ctxOf = (pending: unknown): Record<string, any> =>
    (pending as { context: Record<string, any> }).context

const isPhaseKey = (value: string): value is PhaseKey =>
    (PHASES as string[]).includes(value)

/** 打乱后的执行顺序：先交换两个阶段，再剔除被跳过的阶段 */
function buildOrder(skip: PhaseKey, swapA: PhaseKey, swapB: PhaseKey): PhaseKey[] {
    const order: PhaseKey[] = [...PHASES]
    const ia = order.indexOf(swapA)
    const ib = order.indexOf(swapB)
    if (ia >= 0 && ib >= 0) {
        order[ia] = swapB
        order[ib] = swapA
    }
    return order.filter(p => p !== skip)
}

/** 回合开始时询问一次：选择跳过的阶段（未发动则本回合不重排） */
export function maybeDuduanTurnStart(state: GameState): boolean {
    const general = getActiveGeneral(state)
    if (!general?.alive || !hasSkillById(general, 'lusu_mou_duduan')) return false
    if (general.duduanAskedTurn === state.turnSerial) return false
    general.duduanAskedTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lusu_mou_duduan',
            skillName: '独断',
            description: '摸一张牌，选择本回合跳过的阶段',
            options: [
                ...PHASES.map(p => ({ action: `skip:${p}`, label: `摸一张牌并跳过${PHASE_NAMES[p]}阶段` })),
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【独断】`)
    return true
}

/** 跳过阶段确定后，询问交换另外两个阶段的顺序 */
const chooseDuduanSkip: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('skip:')) {
        // 不发动：按默认顺序进入判定阶段
        startJudgePhase(state)
        return
    }
    const skip = action.slice('skip:'.length)
    if (!isPhaseKey(skip)) return
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【独断】摸${drawn.length}张牌，本回合跳过${PHASE_NAMES[skip]}阶段`)
    const rest = PHASES.filter(p => p !== skip)
    const pairs: [PhaseKey, PhaseKey][] = [
        [rest[0], rest[1]], [rest[0], rest[2]], [rest[1], rest[2]],
    ]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lusu_mou_duduan_swap',
            skillName: '独断',
            description: '选择要交换顺序的两个阶段',
            options: pairs.map(([a, b]) => ({
                action: `swap:${a}:${b}`,
                label: `交换${PHASE_NAMES[a]}与${PHASE_NAMES[b]}`,
            })),
            duduanSkip: skip,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lusu_mou_duduan', chooseDuduanSkip)

/** 交换确定后建立本回合的执行计划，并从第一个阶段开始跑 */
const chooseDuduanSwap: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const parts = String(data.action ?? '').split(':')
    if (parts[0] !== 'swap' || parts.length !== 3) return
    const [, swapA, swapB] = parts
    const skip = ctx.duduanSkip as string
    if (!isPhaseKey(skip) || !isPhaseKey(swapA) || !isPhaseKey(swapB)) return
    if (swapA === skip || swapB === skip || swapA === swapB) return
    const order = buildOrder(skip, swapA, swapB)
    general.duduanPlan = { order, idx: 0 }
    addLog(state, `【${getGeneralName(general)}】【独断】本回合阶段顺序：${order.map(p => PHASE_NAMES[p]).join(' → ')}`)
    duduanContinue(state, general)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lusu_mou_duduan_swap', chooseDuduanSwap)

/**
 * 阶段边界插桩：`defaultNext` 是默认流程接下来要进入的阶段。
 * 返回 true 表示本模块已接管（调用方必须立即 return）。
 */
export function duduanAtBoundary(
    state: GameState,
    general: GeneralInstance,
    defaultNext: PhaseKey,
): boolean {
    const plan = general.duduanPlan
    if (!plan) return false
    if (plan.idx >= plan.order.length) {
        general.duduanPlan = undefined
        finishTurn(state)
        return true
    }
    const next = plan.order[plan.idx]
    plan.idx += 1
    if (next === defaultNext) return false
    runPhase(state, general, next)
    return true
}

/** 回合收尾插桩：计划里还有阶段没跑完时继续跑，返回 true 表示不要推进到下一名角色 */
export function duduanAtTurnEnd(state: GameState, general: GeneralInstance): boolean {
    const plan = general.duduanPlan
    if (!plan) return false
    if (plan.idx >= plan.order.length) {
        general.duduanPlan = undefined
        return false
    }
    const next = plan.order[plan.idx]
    plan.idx += 1
    if (next === 'end' || next === 'prep') {
        // 结束阶段交给默认的回合收尾流程执行；准备阶段不会出现在回合尾
        if (plan.idx >= plan.order.length) general.duduanPlan = undefined
        return false
    }
    runPhase(state, general, next)
    return true
}

/** 秘会（SP貂蝉）：准备阶段结束后由六阶段计划接管，否则照常进入判定阶段 */
export function planResumeOrJudge(state: GameState): void {
    const general = getActiveGeneral(state)
    if (general?.duduanPlan?.sixPhases) {
        duduanContinue(state, general)
        return
    }
    startJudgePhase(state)
}

/** 回合已被引擎推进但计划还没跑完时的兜底（advanceAfterTurn 入口） */
export function duduanResumeTurn(state: GameState): boolean {
    const general = getActiveGeneral(state)
    if (!general?.alive) return false
    if (!general.duduanPlan) return false
    duduanContinue(state, general)
    return true
}

/** 执行计划里的下一个阶段；计划已跑完则直接收尾（跳过阶段后没有后续阶段时用） */
export function duduanContinue(state: GameState, general: GeneralInstance): void {
    const plan = general.duduanPlan
    if (!plan) return
    if (plan.idx >= plan.order.length) {
        general.duduanPlan = undefined
        finishTurn(state)
        return
    }
    const phase = plan.order[plan.idx]
    plan.idx += 1
    runPhase(state, general, phase)
}

function runPhase(state: GameState, general: GeneralInstance, phase: TurnPlanPhase): void {
    switch (phase) {
        case 'prep': {
            // 准备阶段只在回合开始时执行，计划里余下的 prep 位置直接略过
            addLog(state, `【${getGeneralName(general)}】计划中的准备阶段已过`)
            duduanContinue(state, general)
            return
        }
        case 'end': {
            // 结束阶段交给回合收尾流程；先清掉计划，避免 duduanAtTurnEnd 再次接管
            general.duduanPlan = undefined
            finishTurn(state)
            return
        }
        case 'judge': {
            state.turnPhase = TurnPhase.JUDGE
            // 判定区为空时直接续到下一阶段；有延时锦囊则走标准判定链（其内部会回到边界插桩）
            if (general.judgeZone.length === 0) {
                finishJudgePhaseAndContinue(state, general, false, false)
                return
            }
            runJudgePhase(state, general)
            return
        }
        case 'draw': {
            const plan = general.duduanPlan
            const skipDraw = plan?.skipDraw ?? false
            if (plan) plan.skipDraw = false
            runDrawPhase(state, general, false, skipDraw)
            return
        }
        case 'action': {
            const plan = general.duduanPlan
            const skipAction = plan?.skipAction ?? false
            if (plan) plan.skipAction = false
            if (skipAction) {
                addLog(state, `【${getGeneralName(general)}】的判定效果生效，跳过出牌阶段`)
                duduanContinue(state, general)
                return
            }
            beginActionPhase(state, general)
            return
        }
        case 'discard':
        default:
            enterDiscardPhaseOrSkip(state, general)
    }
}

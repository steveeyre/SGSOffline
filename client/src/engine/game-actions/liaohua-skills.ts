/**
 * 乱斗池第三十八批（2026-12-17）：廖化。
 *
 * 文本（generals.ts 为权威）：
 *   当先：锁定技，回合开始时，你选择并执行除结束阶段和准备阶段外两个不同的阶段，
 *         若你选择的阶段相邻，你失去1点体力。
 *   伏枥：准备/结束阶段，你可以与一名其他角色交换手中的【闪】/【杀】，交换完后，
 *         牌少的角色可以视为对多的角色使用一张【决斗】。
 *
 * 口径：
 * - 当先按「本回合只执行所选的两个阶段」落地：复用独断的阶段计划 `duduanPlan`，
 *   准备阶段与结束阶段照常进行；六种组合按标准阶段顺序执行，相邻按
 *   [判定, 摸牌, 出牌, 弃牌] 的相邻位置判定，相邻则失去1点体力。
 * - 伏枥按准备阶段交换双方手牌中的全部【闪】、结束阶段交换全部【杀】落地；
 *   交换后手牌数严格较少的一方可以选择是否视为对较多的一方使用一张【决斗】。
 */
import {
    BasicCardName,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
    type TurnPlanPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerAutoExecute } from './auto-execute'
import { hasSkill, indexOfGeneral } from './base'

export const DANGXIAN = 'liaohua_dangxian'
export const FUXI = 'liaohua_fuxi'
const ASK_FUXI_PREP = 'liaohua_fuxi_prep'
const ASK_FUXI_END = 'liaohua_fuxi_end'
const ASK_FUXI_DUEL = 'liaohua_fuxi_duel'
const AUTO_DANGXIAN_START = 'liaohua_dangxian_start'
const AUTO_FUXI_RESUME = 'liaohua_fuxi_resume'

type PhaseKey = 'judge' | 'draw' | 'action' | 'discard'
const PHASES: PhaseKey[] = ['judge', 'draw', 'action', 'discard']
const PHASE_NAMES: Record<PhaseKey, string> = {
    judge: '判定', draw: '摸牌', action: '出牌', discard: '弃牌',
}
const PHASE_PAIRS: [PhaseKey, PhaseKey][] = [
    ['judge', 'draw'], ['judge', 'action'], ['judge', 'discard'],
    ['draw', 'action'], ['draw', 'discard'], ['action', 'discard'],
]

export interface LiaohuaSkillDeps {
    /** 伏枥交换后接回准备阶段后续（其中会继续触发当先） */
    continueFromPrepPhase: (state: GameState, general: GeneralInstance) => void
    /** 结束阶段伏枥结束后继续本回合收尾 */
    finishTurn: (state: GameState) => void
    /** 伏枥令牌少一方视为使用【决斗】 */
    useVirtualDuel: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        label: string,
    ) => unknown
    /** 当先相邻阶段失去体力 */
    loseHp: (state: GameState, general: GeneralInstance, amount: number) => unknown
    /** 当先/伏枥继续执行阶段计划 */
    duduanContinue: (state: GameState, general: GeneralInstance) => void
}

let deps: LiaohuaSkillDeps

export function initLiaohuaSkills(d: LiaohuaSkillDeps): void {
    deps = d
}

const isPhaseKey = (v: string): v is PhaseKey => (PHASES as string[]).includes(v)

const phaseOrderSorted = (a: PhaseKey, b: PhaseKey): PhaseKey[] =>
    [...([a, b] as PhaseKey[])].sort((x, y) => PHASES.indexOf(x) - PHASES.indexOf(y))

export function liaohuaPhasesAdjacent(a: PhaseKey, b: PhaseKey): boolean {
    return Math.abs(PHASES.indexOf(a) - PHASES.indexOf(b)) === 1
}

/** 当先：回合开始（准备阶段链末尾）选择并执行两个阶段 */
export function maybeLiaohuaDangxian(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, DANGXIAN)) return false
    const turnKey = state.turnSerial ?? 0
    if (general.liaohuaDangxianTurn === turnKey) return false
    general.liaohuaDangxianTurn = turnKey
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: DANGXIAN,
            skillName: '当先',
            description: '选择本回合要执行的两个阶段（相邻则失去1点体力）',
            options: PHASE_PAIRS.map(([a, b]) => ({
                action: `pair:${a}:${b}`,
                label: `执行${PHASE_NAMES[a]}→${PHASE_NAMES[b]}${liaohuaPhasesAdjacent(a, b) ? '（相邻，失去1点体力）' : ''}`,
            })),
            mandatory: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【当先】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DANGXIAN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const parts = String(data.action ?? '').split(':')
    let order: TurnPlanPhase[] = ['draw', 'action']
    if (parts[0] === 'pair' && parts.length === 3 && isPhaseKey(parts[1]) && isPhaseKey(parts[2])
        && parts[1] !== parts[2]) {
        order = phaseOrderSorted(parts[1], parts[2])
    }
    const [a, b] = order as [PhaseKey, PhaseKey]
    const adjacent = liaohuaPhasesAdjacent(a, b)
    if (adjacent) {
        deps.loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【当先】所选阶段相邻，失去1点体力`)
    }
    if (!general.alive) return
    addLog(state, `【${getGeneralName(general)}】【当先】本回合执行阶段：${order.map(p => PHASE_NAMES[p as PhaseKey]).join(' → ')}`)
    if (general.hp <= 0) {
        // 失去体力进入濒死：等濒死结算完再开始阶段计划
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: AUTO_DANGXIAN_START,
                autoExecute: true,
                liaohua_dangxian_order: order,
            },
        })
        return
    }
    startDangxianPlan(state, general, order)
}) as ResponseHandler)

function startDangxianPlan(state: GameState, general: GeneralInstance, order: TurnPlanPhase[]): void {
    if (!general.alive || !hasSkill(general, DANGXIAN)) return
    general.duduanPlan = { order, idx: 0 }
    deps.duduanContinue(state, general)
}

registerAutoExecute(AUTO_DANGXIAN_START, (state, general, pending, ctx) => {
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({ ...pending })
        return
    }
    const autoCtx = ctx as Record<string, any>
    const order = ((autoCtx.liaohua_dangxian_order as TurnPlanPhase[] | undefined) ?? ['draw', 'action'])
    startDangxianPlan(state, general, order)
})

// ═════════════════════════════════════════════════════════════
// 伏枥：准备阶段交换【闪】 / 结束阶段交换【杀】
// ═════════════════════════════════════════════════════════════

function pushFuxiAsk(state: GameState, general: GeneralInstance, phase: 'prep' | 'end'): boolean {
    if (!general.alive || !hasSkill(general, FUXI)) return false
    const guardKey = phase === 'prep' ? 'liaohuaFuxiPrepTurn' : 'liaohuaFuxiEndTurn'
    const turnKey = state.turnSerial ?? 0
    if (general[guardKey] === turnKey) return false
    const myIdx = indexOfGeneral(state, general)
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== myIdx)
    if (others.length === 0) return false
    general[guardKey] = turnKey
    const cardName = phase === 'prep' ? '闪' : '杀'
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: myIdx,
        context: {
            skillId: phase === 'prep' ? ASK_FUXI_PREP : ASK_FUXI_END,
            skillName: '伏枥',
            description: `选择一名其他角色，交换双方手牌中的【${cardName}】`,
            options: [
                ...others.map(({ g, i }) => ({
                    action: `t:${i}`,
                    label: `与【${getGeneralName(g)}】交换【${cardName}】`,
                })),
                { action: 'decline', label: '不发动' },
            ],
            liaohua_fuxi_phase: phase,
            liaohua_fuxi_owner: myIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【伏枥】交换【${cardName}】`)
    return true
}

export function maybeLiaohuaFuxiPrep(state: GameState, general: GeneralInstance): boolean {
    if (state.turnPhase !== TurnPhase.TURN_START) return false
    return pushFuxiAsk(state, general, 'prep')
}

export function maybeLiaohuaFuxiEnd(state: GameState, general: GeneralInstance): boolean {
    return pushFuxiAsk(state, general, 'end')
}

function exchangeNamedCards(a: GeneralInstance, b: GeneralInstance, name: string): [number, number] {
    const aMatching = a.hand.filter(c => String(c.name) === name)
    const bMatching = b.hand.filter(c => String(c.name) === name)
    a.hand = [...a.hand.filter(c => String(c.name) !== name), ...bMatching]
    b.hand = [...b.hand.filter(c => String(c.name) !== name), ...aMatching]
    return [aMatching.length, bMatching.length]
}

const chooseFuxiTarget = (phase: 'prep' | 'end'): ResponseHandler => (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const myIdx = indexOfGeneral(state, general)
    const action = String(data.action ?? '')
    if (!action.startsWith('t:')) {
        resumeFuxiPhase(state, myIdx, phase)
        return
    }
    const targetIdx = Number(action.slice('t:'.length))
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) {
        resumeFuxiPhase(state, myIdx, phase)
        return
    }
    const targetName = phase === 'prep' ? BasicCardName.DODGE : BasicCardName.ATTACK
    const [mine, theirs] = exchangeNamedCards(general, target, String(targetName))
    addLog(state, `【${getGeneralName(general)}】【伏枥】与【${getGeneralName(target)}】交换【${phase === 'prep' ? '闪' : '杀'}】：${mine} 张 ↔ ${theirs} 张`)
    if (general.hand.length === target.hand.length) {
        resumeFuxiPhase(state, myIdx, phase)
        return
    }
    const fewerIdx = general.hand.length < target.hand.length ? myIdx : targetIdx
    const moreIdx = fewerIdx === myIdx ? targetIdx : myIdx
    const fewer = state.generals[fewerIdx]
    const more = state.generals[moreIdx]
    if (!fewer?.alive || !more?.alive) {
        resumeFuxiPhase(state, myIdx, phase)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: fewerIdx,
        context: {
            skillId: ASK_FUXI_DUEL,
            skillName: '伏枥',
            description: `你可以视为对【${getGeneralName(more)}】使用一张【决斗】`,
            options: [
                { action: 'confirm', label: '视为使用【决斗】' },
                { action: 'decline', label: '不发动' },
            ],
            liaohua_fuxi_duel_src: fewerIdx,
            liaohua_fuxi_duel_tgt: moreIdx,
            liaohua_fuxi_phase: phase,
            liaohua_fuxi_owner: myIdx,
        },
    })
    addLog(state, `【${getGeneralName(fewer)}】可以视为对【${getGeneralName(more)}】使用一张【决斗】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUXI_PREP, chooseFuxiTarget('prep'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUXI_END, chooseFuxiTarget('end'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUXI_DUEL, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = (pending.context ?? {}) as Record<string, any>
    const srcIdx = Number(ctx.liaohua_fuxi_duel_src)
    const tgtIdx = Number(ctx.liaohua_fuxi_duel_tgt)
    const phase = (ctx.liaohua_fuxi_phase === 'end' ? 'end' : 'prep') as 'prep' | 'end'
    const ownerIdx = Number(ctx.liaohua_fuxi_owner)
    const src = state.generals[srcIdx]
    const tgt = state.generals[tgtIdx]
    if (String(data.action ?? '') === 'confirm' && src?.alive && tgt?.alive) {
        deps.useVirtualDuel(state, src, tgtIdx, '伏枥')
    }
    scheduleFuxiResume(state, ownerIdx, phase)
}) as ResponseHandler)

function resumeFuxiPhase(state: GameState, ownerIdx: number, phase: 'prep' | 'end'): void {
    scheduleFuxiResume(state, ownerIdx, phase)
}

function scheduleFuxiResume(state: GameState, ownerIdx: number, phase: 'prep' | 'end'): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: AUTO_FUXI_RESUME,
            autoExecute: true,
            liaohua_fuxi_phase: phase,
            liaohua_fuxi_owner: ownerIdx,
        },
    })
}

registerAutoExecute(AUTO_FUXI_RESUME, (state, general, pending, ctx) => {
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({ ...pending })
        return
    }
    const autoCtx = ctx as Record<string, any>
    const ownerIdx = Number(autoCtx.liaohua_fuxi_owner ?? state.activeGeneralIndex)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (autoCtx.liaohua_fuxi_phase === 'end') {
        deps.finishTurn(state)
        return
    }
    if (maybeLiaohuaDangxian(state, owner)) return
    deps.continueFromPrepPhase(state, owner)
})
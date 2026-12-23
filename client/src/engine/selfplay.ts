import { Faction, GameState } from 'sgsoffline-shared'
import type { GeneralPoolVersion } from './generals'
import { createLocalMatch } from './local-match'
import { runSelfPlayLoop, type SelfPlayDecision, type SelfPlayLoopResult, type SelfPlayStepInfo } from './selfplay-loop'

export type SelfPlayResult = SelfPlayLoopResult
export type SelfPlayTrace = SelfPlayDecision

export interface SelfPlayGameOptions {
    maxSteps?: number
    poolVersion?: GeneralPoolVersion
    onDecision?: (trace: SelfPlayTrace) => void
    setup?: (state: GameState) => void
    onSnapshot?: (state: GameState) => void
    /** 响应/无懈决策前的局面快照（只给离线审计探针用） */
    onBeforeRespond?: (state: GameState) => void
    /** 每步推进后回调（只读观测，规则对账器等审计脚本用）；不传时零开销 */
    onStep?: (state: GameState, info: SelfPlayStepInfo) => void
    /** 额外记录每步动作的 6 维特征（训练动作条件价值模型用；会给每步多拍两张快照） */
    withActionPrior?: boolean
}

function describePending(state: GameState): string {
    const p = state.pendingResponseQueue[0]
    if (!p) return 'none'
    return `${p.type}@${p.targetGeneralIndex} ${JSON.stringify(p.context ?? {})}`
}

function dump(state: GameState, steps: number, seed: number): void {
    console.log('--- STUCK ---')
    console.log('seed', seed, 'steps', steps, 'phase', state.phase, 'turnPhase', state.turnPhase)
    console.log('round', JSON.stringify(state.roundState), 'active', state.activeGeneralIndex, 'faction', state.activePlayerFaction)
    console.log('pending', describePending(state))
    console.log('negate', state.negateWindow ? JSON.stringify(state.negateWindow) : 'none')
    console.log(
        'generals',
        state.generals
            .map(
                (g, i) =>
                    `${i}:${g.generalId}/${g.faction}/${g.seatRole}/hp${g.hp}/${g.hand.length}手/skills:${g.skillsUsedThisTurn.join(',')}`
            )
            .join(' | ')
    )
    console.log('hand', state.generals.map((g, i) => `${i}:${g.hand.map((c) => c.name).join(',')}`).join(' | '))
    console.log('equip', state.generals.map((g, i) => `${i}:${JSON.stringify(g.equip)}`).join(' | '))
    console.log('deck', state.deck.length, 'discard', state.discard.length)
    console.log('log tail:')
    for (const line of state.log.slice(-25)) console.log('  ', line)
}

/** 用固定种子跑一局全 AI 对局；同种子必须得到完全相同的过程与结果 */
export function runSelfPlayGame(
    seed: number,
    humanFaction: Faction,
    options: SelfPlayGameOptions = {},
): SelfPlayResult {
    const state = createLocalMatch(humanFaction, seed, false, options.poolVersion)
    options.setup?.(state)
    return runSelfPlayLoop(seed, state, {
        maxSteps: options.maxSteps,
        resumeStalledOnStuck: true,
        // 回合已进入 TURN_END 且无待响应时，收尾技能（如神速的杀）结算完不会自己推进，
        // 浏览器端由 local-dispatch 兜底，自对弈需要同样处理，否则会误判为卡死。
        step: {
            withPrior: true,
            withActionPrior: options.withActionPrior ?? false,
            onBeforeAct: options.onSnapshot,
            onBeforeRespond: options.onBeforeRespond,
        },
        onDecision: options.onDecision,
        onStep: options.onStep,
        onStuck: (stuck, steps) => dump(stuck, steps, seed),
    })
}

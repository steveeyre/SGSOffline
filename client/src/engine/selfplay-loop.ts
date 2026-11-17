/**
 * 三种模式共用的自对弈主循环。
 *
 * 各模式的差别只有建局、选将收尾、卡死兜底与调试输出；循环本身（判定胜负、
 * 推进单步、收集决策快照）应当只有一份，避免分模式各写一份后悄悄跑偏。
 */
import { Faction, GamePhase, GameState } from 'sgs3v3-shared'
import { checkGameOver } from './game-state'
import { takePlayTrace, type PlayTrace, type RespondTrace } from './local-ai'
import { resumeStalledTurn } from './turn-manager'
import { runSelfPlayStep, type SelfPlayStepOptions } from './selfplay-step'

/** 一步出牌决策的轻量快照，供回归 / 失误统计使用 */
export interface SelfPlayDecision {
    seed: number
    step: number
    round: number
    faction?: Faction
    activeIndex: number
    play?: PlayTrace
    respond?: RespondTrace
    /** 出牌前的公开局面特征，只在 step.withPrior 开启时有值 */
    prior?: number[]
}

export interface SelfPlayLoopOptions {
    maxSteps?: number
    /** 超过该回合数仍未分胜负按平局收场，避免双方都打不动时空转 */
    maxRounds?: number
    /** 卡死时先尝试续接停滞回合，仍推不动再判定失败 */
    resumeStalledOnStuck?: boolean
    step?: SelfPlayStepOptions
    onDecision?: (decision: SelfPlayDecision) => void
    /** 判定卡死时被调用，用于打印局面快照 */
    onStuck?: (state: GameState, steps: number) => void
}

export interface SelfPlayLoopResult {
    ok: boolean
    winner?: Faction
    steps: number
    state: GameState
    seed: number
}

export function runSelfPlayLoop(seed: number, state: GameState, opts: SelfPlayLoopOptions = {}): SelfPlayLoopResult {
    const maxSteps = opts.maxSteps ?? 60000
    let steps = 0
    for (; steps < maxSteps; steps++) {
        if (state.phase === GamePhase.PLAYING) {
            const over = checkGameOver(state)
            if (over.over) return { ok: true, winner: over.winnerFaction, steps, state, seed }
            if (opts.maxRounds !== undefined && state.roundState.roundNumber > opts.maxRounds) {
                return { ok: true, steps, state, seed }
            }
        }
        if (state.phase === GamePhase.GAME_OVER) return { ok: true, steps, state, seed }
        const step = runSelfPlayStep(state, {
            ...opts.step,
            onRespond: (respond) => opts.onDecision?.({
                seed,
                step: steps,
                round: state.roundState?.roundNumber ?? 0,
                faction: state.activePlayerFaction,
                activeIndex: state.activeGeneralIndex,
                respond,
            }),
        })
        if (step.outcome === 'stuck') {
            if (opts.resumeStalledOnStuck && resumeStalledTurn(state)) continue
            opts.onStuck?.(state, steps)
            return { ok: false, steps, state, seed }
        }
        if (step.outcome === 'continue') continue
        const play = takePlayTrace()
        if (play && opts.onDecision) {
            opts.onDecision({
                seed,
                step: steps,
                round: state.roundState?.roundNumber ?? 0,
                faction: state.activePlayerFaction,
                activeIndex: state.activeGeneralIndex,
                play,
                prior: step.prior,
            })
        }
    }
    opts.onStuck?.(state, steps)
    return { ok: false, steps, state, seed }
}

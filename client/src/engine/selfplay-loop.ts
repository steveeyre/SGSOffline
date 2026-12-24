/**
 * 三种模式共用的自对弈主循环。
 *
 * 各模式的差别只有建局、选将收尾、卡死兜底与调试输出；循环本身（判定胜负、
 * 推进单步、收集决策快照）应当只有一份，避免分模式各写一份后悄悄跑偏。
 */
import { Faction, GamePhase, GameState } from 'sgsoffline-shared'
import { actionFeaturesOf, actionSnapshot, type ActionSnapshot } from './ai-value'
import { targetFeaturesOf, targetSnapshot } from './ai-value-target'
import { checkGameOver } from './game-state'
import { takeDiscardTrace, takePlayTrace, takeSkillTrace, type DiscardTrace, type PlayTrace, type RespondTrace, type SkillTrace } from './local-ai'
import { resumeStalledTurn } from './turn-manager'
import { runSelfPlayStep, type SelfPlayStepOptions } from './selfplay-step'
import { assertStateInvariants } from './invariant-monitor'

/** 双方都打不动对方（如只剩对藤甲无解的主帅）时按平局收场，避免 60000 步空转 */
export const MAX_SELFPLAY_ROUNDS = 200

/** 一步出牌决策的轻量快照，供回归 / 失误统计使用 */
export interface SelfPlayDecision {
    seed: number
    step: number
    round: number
    faction?: Faction
    activeIndex: number
    /** 动作前的回合序号；轨迹按它聚合「回合级」样本，不依赖 round/activeIndex 猜 */
    turnSerial?: number
    play?: PlayTrace
    respond?: RespondTrace
    /** 弃牌阶段的决策；只在真正弃牌（超出上限）时记录 */
    discard?: DiscardTrace
    /** 响应决策来自待响应还是无懈窗口；出牌决策没有该字段 */
    window?: 'respond' | 'negate'
    /** 出牌动作执行前的回合阶段（turnPhase 原值），供分阶段统计归桶 */
    turnPhase?: string
    /** 技能选项决策；准备/判定/摸牌阶段多数决策只有它，没有出牌轨迹 */
    skill?: SkillTrace
    /** 出牌前的公开局面特征，只在 step.withPrior 开启时有值 */
    prior?: number[]
    /**
     * 这一次出牌动作本身的 6 维特征（消耗了什么牌、目标数、伤害与溢出），
     * 只在 `step.withActionPrior` 开启时记录。训练动作条件价值模型要用它。
     */
    actionPrior?: number[]
    /** 这一步目标侧的 9 维特征（体力比/残血/主帅/防具/手牌/最低血/击杀/伤害/同阵营），只在 withActionPrior 时记录 */
    targetPrior?: number[]
}

/**
 * 把「这一步到底做了什么」压成 6 维动作特征：动作前后各拍一张轻量快照，交给 ai-value 的差分函数。
 *
 * 只认候选里标了 `chosen` 且带 `act` 的那条——`act` 是唯一能在事后回放的结构；
 * 用闭包 `run` 执行的候选没法复原，返回空数组表示「这一步没有动作特征」，训练侧跳过这行。
 */
function targetPriorOf(
    play: PlayTrace,
    before: ReturnType<typeof targetSnapshot>,
    after: GameState,
    actorIndex: number,
): number[] {
    const chosen = play.candidates.find((entry) => entry.chosen && entry.act)
    if (!chosen?.act) return []
    return targetFeaturesOf(before, targetSnapshot(after), actorIndex, chosen.act.targetIndices ?? [])
}

function actionPriorOf(
    play: PlayTrace,
    before: ActionSnapshot,
    after: GameState,
    actorIndex: number,
): number[] {
    const chosen = play.candidates.find((entry) => entry.chosen && entry.act)
    if (!chosen?.act) return []
    return actionFeaturesOf(
        before,
        actionSnapshot(after),
        actorIndex,
        chosen.act.targetIndices ?? [],
    )
}

export interface SelfPlayLoopOptions {
    maxSteps?: number
    /** 超过该回合数仍未分胜负按平局收场，避免双方都打不动时空转 */
    maxRounds?: number
    /** 卡死时先尝试续接停滞回合，仍推不动再判定失败 */
    resumeStalledOnStuck?: boolean
    /** 外部提前终止（模式自定义胜负条件）；返回 true 时以 ok 结束，胜负由调用方判定 */
    shouldStop?: (state: GameState) => boolean
    /** 跳过引擎的主帅阵亡判定（爬塔模式按三人全灭判负） */
    ignoreGameOver?: boolean
    step?: SelfPlayStepOptions
    onDecision?: (decision: SelfPlayDecision) => void
    /**
     * 每步推进后回调一次（含被跳过、卡死的步），带本步开始前的回合/阶段与日志长度。
     * 只读观测用（规则对账器 `rule-reconciler.ts` 靠它把新日志归到对应回合），不传时零开销。
     */
    onStep?: (state: GameState, info: SelfPlayStepInfo) => void
    /** 判定卡死时被调用，用于打印局面快照 */
    onStuck?: (state: GameState, steps: number) => void
}

/** 一步开始前的上下文：本步产生的日志归到这一步起点的回合与阶段 */
export interface SelfPlayStepInfo {
    seed: number
    step: number
    turnSerialBefore: number | undefined
    turnPhaseBefore: GameState['turnPhase']
    /** 本步开始前 `state.log.length`，本步新产生的日志是 `state.log.slice(logLengthBefore)` */
    logLengthBefore: number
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
    const maxRounds = opts.maxRounds ?? MAX_SELFPLAY_ROUNDS
    let steps = 0
    for (; steps < maxSteps; steps++) {
        if (opts.shouldStop?.(state)) return { ok: true, steps, state, seed }
        if (state.phase === GamePhase.PLAYING) {
            if (!opts.ignoreGameOver) {
                const over = checkGameOver(state)
                if (over.over) return { ok: true, winner: over.winnerFaction, steps, state, seed }
            }
            if (state.roundState.roundNumber > maxRounds) {
                return { ok: true, steps, state, seed }
            }
        }
        if (state.phase === GamePhase.GAME_OVER) {
            // 濒死结算可能直接置 GAME_OVER 并写 winnerFaction；此时不能再走上面的 PLAYING 分支拿胜负
            return { ok: true, winner: state.winnerFaction ?? checkGameOver(state).winnerFaction, steps, state, seed }
        }
        // 步开始时的回合阶段：技能发动（观星/突袭/洛神…）按它归桶
        const phaseBefore = state.turnPhase
        const turnSerialBefore = state.turnSerial
        const roundBefore = state.roundState?.roundNumber ?? 0
        const factionBefore = state.activePlayerFaction
        const activeIndexBefore = state.activeGeneralIndex
        const logLengthBefore = state.log.length
        // 动作条件特征要前后对比：只在训练口径下采，避免给普通对局加开销
        const trainSample = !!opts.step?.withActionPrior
        const beforeSnap = trainSample ? actionSnapshot(state) : undefined
        const beforeTargetSnap = trainSample ? targetSnapshot(state) : undefined
        const beforeActor = state.activeGeneralIndex
        const step = runSelfPlayStep(state, {
            ...opts.step,
            onRespond: (respond, window, turnPhase) => opts.onDecision?.({
                seed,
                step: steps,
                round: roundBefore,
                faction: factionBefore,
                activeIndex: activeIndexBefore,
                turnSerial: turnSerialBefore,
                respond,
                window,
                turnPhase,
            }),
        })
        // 开发/检查构建的运行时 invariant 监控（SGS_INVARIANT_MONITOR=1 时开启；关闭时零开销）
        assertStateInvariants(state, { seed, step: steps })
        opts.onStep?.(state, { seed, step: steps, turnSerialBefore, turnPhaseBefore: phaseBefore, logLengthBefore })
        const skill = takeSkillTrace() ?? undefined
        if (step.outcome === 'stuck') {
            // 模式已自行判定胜负时，卡死只说明无行动可做，不算失败
            if (opts.shouldStop?.(state)) return { ok: true, steps, state, seed }
            if (opts.resumeStalledOnStuck && resumeStalledTurn(state)) continue
            opts.onStuck?.(state, steps)
            return { ok: false, steps, state, seed }
        }
        if (step.outcome === 'continue') {
            if (skill && opts.onDecision) {
                opts.onDecision({
                    seed,
                    step: steps,
                    round: roundBefore,
                    faction: factionBefore,
                    activeIndex: activeIndexBefore,
                    turnSerial: turnSerialBefore,
                    skill,
                    turnPhase: phaseBefore,
                })
            }
            continue
        }
        const play = takePlayTrace()
        // 弃牌阶段不产 PlayTrace；单独取一次，避免残留到下一步
        const discard = takeDiscardTrace()
        if (play && opts.onDecision) {
            opts.onDecision({
                seed,
                step: steps,
                round: roundBefore,
                faction: factionBefore,
                activeIndex: activeIndexBefore,
                turnSerial: turnSerialBefore,
                play,
                skill,
                turnPhase: step.turnPhase,
                prior: step.prior,
                ...(beforeSnap
                    ? { actionPrior: actionPriorOf(play, beforeSnap, state, beforeActor) }
                    : {}),
                ...(beforeTargetSnap
                    ? { targetPrior: targetPriorOf(play, beforeTargetSnap, state, beforeActor) }
                    : {}),
            })
        } else if (discard && opts.onDecision) {
            opts.onDecision({
                seed,
                step: steps,
                round: roundBefore,
                faction: factionBefore,
                activeIndex: activeIndexBefore,
                turnSerial: turnSerialBefore,
                discard,
                skill,
                turnPhase: step.turnPhase,
                prior: step.prior,
            })
        } else if (skill && opts.onDecision) {
            // 只有技能、没有出牌/弃牌的决策（准备/判定/摸牌阶段的主动技）
            opts.onDecision({
                seed,
                step: steps,
                round: roundBefore,
                faction: factionBefore,
                activeIndex: activeIndexBefore,
                turnSerial: turnSerialBefore,
                skill,
                turnPhase: step.turnPhase ?? phaseBefore,
            })
        }
    }
    opts.onStuck?.(state, steps)
    return { ok: false, steps, state, seed }
}

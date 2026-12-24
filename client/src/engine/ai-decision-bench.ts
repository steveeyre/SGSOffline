/**
 * 冻结决策基准集（Decision Bench）：把「单决策配对尺子」从整局重放里解耦。
 *
 * 为什么：`_decision-ab.ts` 每个点都要重放整局（2–3 秒/点），而且依赖当前版本自己的 trace
 * 里的候选与 `act`。这里改成分两步：
 *  1. **采集**（capture）：用当前 AI 快速自对弈，把若干出牌决策的「动作前局面」快照 + 当时的
 *     候选动作（带可执行 `act`）写成一个 JSONL 文件。之后只要不删它，它就固定不变。
 *  2. **评测**（evaluate）：读同一份快照，用当前 AI 在这个局面上重新选一次，再把「快照候选 ∪
 *     当前选择」放进同一批定牌世界做配对推演，算每个候选的均值与 regret。
 *
 * 同一批快照跨版本复用：状态不再由当前代码重新走一遍得到，彻底避开了「改了一步整局路径就分叉」；
 * 也不需要整局重放，单点成本从 2–3 秒降到亚秒级。
 *
 * 局限（读结论前先看）：
 *  - v1 只覆盖**出牌阶段**决策；respond / discard / skill 还需各自的快照与重放口（P4/P5）。
 *  - 裁判仍是 `withSampledWorld({ plies })` 的结构分 + N 步推进，不是终局胜负；`--plies` 默认 12
 *    （与 `_decision-ab` 同口径）。它是「单决策层」的尺子，宣布强度仍要整局成对胜率。
 *  - 候选池固定为快照里的候选 ∪ 当前 AI 的选择；当前 AI 新报价、快照里没有、自己也没选的动作
 *    不会进入比较（否则不同版本的候选池不同，regret 无法横向比较）。
 */
import { Faction, GamePhase, TurnPhase, type GameState } from 'sgsoffline-shared'
// 副作用导入：ai-sim 的依赖由 local-ai 注入，否则推演落子时会抛「deps 未初始化」
import './local-ai'
import {
    exportDeckTop, exportMemory, importDeckTop, importMemory, knownHand, type MemoryEntry,
} from './ai-memory'
import {
    exportDeclines, exportSurplus, importDeclines, importSurplus,
} from './public-events'
import { getRandomCursor, setRandomCursor } from './rng'
import {
    applyPlayAction, cloneGameState, sampleWorld, withSampledWorld, type PlayAction,
} from './ai-sim'
import { runSelfPlayGame } from './selfplay'
import { runSelfPlayLoop } from './selfplay-loop'
import type { GeneralPoolVersion } from './generals'
import type { PlayTrace } from './local-ai-play'

/** 与 `_decision-ab.ts` 同门槛：判定「明显更好」用世界级配对胜率而不是分差 */
export const BENCH_MIN_PAIR_WIN_RATE = 0.7
export const BENCH_MIN_WORLDS = 6

export interface BenchCandidate {
    key: string
    act: PlayAction
    ruleScore: number
    chosen: boolean
}

/** 公开记忆/拒牌/牌顶/随机游标不在 GameState 里，随快照一起冻结，恢复时原样装回 */
export interface BenchSideState {
    memory: MemoryEntry[]
    declines: ReturnType<typeof exportDeclines>
    surplus: ReturnType<typeof exportSurplus>
    deckTop: string[]
    randomCursor: number
}

export interface BenchState {
    schema: 1
    id: string
    pool: GeneralPoolVersion
    seed: number
    step: number
    round: number
    activeIndex: number
    activeFaction: string
    state: GameState
    side?: BenchSideState
    candidates: BenchCandidate[]
    chosenKey: string
}

export interface CaptureOptions {
    pool: GeneralPoolVersion
    from: number
    count: number
    /** 每局最多保留多少个决策快照 */
    perGame: number
    /** 每 N 个出牌决策抽 1 个（1 = 全收；按 seed/step 的稳定哈希抽，不同版本重采结果相同） */
    sampleEvery: number
}

export interface CaptureSummary {
    states: BenchState[]
    games: number
    playDecisions: number
    sampled: number
    uncomparable: number
}

/** 动作的结构指纹：与 `_decision-ab.ts` 的 actIdentity 同口径 */
export function benchActIdentity(act: PlayAction | undefined): string {
    if (!act) return 'pass'
    const targets = (act.targetIndices ?? []).join(',')
    if (act.kind === 'card') return `card:${act.cardId}:${targets}`
    return `skill:${act.skillId}:${targets}:${(act.cardIds ?? []).join(',')}`
}

function sampledStep(seed: number, step: number, every: number): boolean {
    if (every <= 1) return true
    let h = (Math.imul(seed, 0x9e3779b1) + Math.imul(step, 0x85ebca6b)) >>> 0
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35) >>> 0
    h ^= h >>> 16
    return h % every === 0
}

/**
 * v2 分层抽样：按 round 分组后均摊 `perGame` 配额，避免 v1 在开局先凑满
 * `perGame` 导致 295/296 个点全落在第 1 轮。同一轮内按记录顺序均匀取点。
 */
export function selectStratifiedBenchStates<T extends { round: number }>(items: readonly T[], perGame: number): T[] {
    if (perGame <= 0 || items.length === 0) return []
    const buckets = new Map<number, T[]>()
    for (const item of items) {
        const list = buckets.get(item.round) ?? []
        list.push(item)
        buckets.set(item.round, list)
    }
    const rounds = [...buckets.entries()].sort((a, b) => a[0] - b[0]).filter(([, list]) => list.length > 0)
    if (rounds.length === 0) return []
    // 轮次多于配额时优先覆盖整局：从首轮到尾轮等间隔选轮，而不是只取前几轮
    let selectedRounds = rounds
    if (rounds.length > perGame) {
        selectedRounds = []
        for (let i = 0; i < perGame; i++) {
            const at = perGame === 1 ? 0 : Math.round((i * (rounds.length - 1)) / (perGame - 1))
            const entry = rounds[at]
            if (entry && !selectedRounds.includes(entry)) selectedRounds.push(entry)
        }
    }
    const quotas = selectedRounds.map(() => Math.floor(perGame / selectedRounds.length))
    let remainder = perGame - quotas.reduce((sum, q) => sum + q, 0)
    for (let i = 0; i < quotas.length && remainder > 0; i++) {
        if (quotas[i] < selectedRounds[i][1].length) {
            quotas[i]++
            remainder--
        }
    }
    const picked: T[] = []
    for (let r = 0; r < selectedRounds.length; r++) {
        const list = selectedRounds[r][1]
        const take = Math.min(quotas[r], list.length)
        for (let k = 0; k < take; k++) {
            const at = take === 1 ? Math.floor(list.length / 2)
                : Math.round((k * (list.length - 1)) / (take - 1))
            picked.push(list[at])
        }
    }
    return picked
}

/**
 * 采集冻结决策快照。采的是 `onBeforeAct` 时的动作前局面（`phase=PLAYING` 且 `turnPhase=action`），
 * 只在稳定哈希命中的步克隆；每局结束后按 round 分层抽样到 `perGame` 条（v2，修复首回合偏差）。
 */
export function captureBenchStates(options: CaptureOptions): CaptureSummary {
    const states: BenchState[] = []
    let playDecisions = 0
    let sampled = 0
    let uncomparable = 0
    for (let offset = 0; offset < options.count; offset++) {
        const seed = options.from + offset
        let hookStep = -1
        let pending: { step: number; before: GameState; side: BenchSideState } | null = null
        const gameStates: BenchState[] = []
        runSelfPlayGame(seed, Faction.WARM, {
            poolVersion: options.pool,
            onSnapshot: (state) => {
                hookStep++
                const step = hookStep
                pending = null
                if (state.phase !== GamePhase.PLAYING || state.turnPhase !== TurnPhase.ACTION) return
                if (!sampledStep(seed, step, options.sampleEvery)) return
                const before = cloneGameState(state)
                if (!before) return
                pending = {
                    step,
                    before,
                    side: {
                        memory: exportMemory(state),
                        declines: exportDeclines(state),
                        surplus: exportSurplus(state),
                        deckTop: exportDeckTop(state),
                        randomCursor: getRandomCursor(),
                    },
                }
            },
            onBeforeRespond: () => {
                hookStep++
                pending = null
            },
            onDecision: (decision) => {
                if (!decision.play) return
                playDecisions++
                if (!pending || pending.step !== decision.step) return
                sampled++
                const trace: PlayTrace = decision.play
                const chosen = trace.candidates.find((candidate) => candidate.chosen)
                if (!chosen || !chosen.act) {
                    uncomparable++
                    return
                }
                const candidates: BenchCandidate[] = []
                const seen = new Set<string>()
                for (const candidate of trace.candidates) {
                    if (!candidate.act) continue
                    const identity = benchActIdentity(candidate.act)
                    if (seen.has(identity)) continue
                    seen.add(identity)
                    candidates.push({
                        key: candidate.key,
                        act: candidate.act,
                        ruleScore: Math.round(candidate.final ?? candidate.score),
                        chosen: candidate.chosen === true,
                    })
                }
                // 兜底：被选中的候选必须可重放且进候选表
                if (!candidates.some((candidate) => candidate.chosen)) {
                    uncomparable++
                    return
                }
                const active = pending.before.generals[pending.before.activeGeneralIndex]
                gameStates.push({
                    schema: 1,
                    id: `${options.pool}-${seed}-${pending.step}`,
                    pool: options.pool,
                    seed,
                    step: pending.step,
                    round: pending.before.roundState?.roundNumber ?? 0,
                    activeIndex: pending.before.activeGeneralIndex,
                    activeFaction: String(active?.faction ?? ''),
                    state: pending.before,
                    side: pending.side,
                    candidates,
                    chosenKey: candidates.find((candidate) => candidate.chosen)!.key,
                })
            },
        })
        states.push(...selectStratifiedBenchStates(gameStates, options.perGame))
    }
    return { states, games: options.count, playDecisions, sampled, uncomparable }
}

export interface BenchEvalOptions {
    worlds: number
    plies: number
    /** 快照候选的保留上限（被选中的候选始终保留） */
    limit: number
}

export interface BenchCandidateResult {
    key: string
    chosen: boolean
    mean: number | null
    diffMean: number | null
    pairWinRate: number | null
    validWorlds: number
}

export interface BenchPointResult {
    id: string
    seed: number
    step: number
    round: number
    activeFaction: string | null
    chosen: string | null
    best: string | null
    /** misplay 沿用 _decision-ab 的三条件门槛；不满足时 ok（不是「确认没错」） */
    verdict: 'ok' | 'misplay' | 'inconclusive' | 'skipped'
    /** 最优候选相对当前选择的均值差（raw 结构分，与 `_decision-ab` 的 gap 同量纲） */
    regret: number | null
    /** 最优候选相对当前选择的配对胜率 */
    pairWinRate: number | null
    worlds: number
    candidates: BenchCandidateResult[]
    skipped?: string
}

export interface StepChoice {
    chosenKey: string | null
    chosenAct: PlayAction | null
    skipped?: string
}

/** 把快照里的公开记忆/拒牌/牌顶/随机游标装回一个克隆局面（不设随机游标，由调用方统一保存恢复） */
function applySide(state: GameState, side: BenchSideState | undefined): void {
    if (!side) return
    importMemory(state, side.memory)
    importDeclines(state, side.declines)
    importSurplus(state, side.surplus)
    importDeckTop(state, side.deckTop)
}

/** 在冻结局面上让当前 AI 走一步，取出它的选择（不推进整局，只走一步） */
export function chooseOnFrozenState(state: GameState, seed: number, side?: BenchSideState): StepChoice {
    const savedCursor = getRandomCursor()
    try {
        const clone = cloneGameState(state)
        if (!clone) return { chosenKey: null, chosenAct: null, skipped: '局面无法克隆' }
        applySide(clone, side)
        if (side) setRandomCursor(side.randomCursor)
        let trace: PlayTrace | undefined
        runSelfPlayLoop(seed, clone, {
            maxSteps: 1,
            resumeStalledOnStuck: true,
            onDecision: (decision) => {
                if (decision.play) trace = decision.play
            },
        })
        if (!trace) return { chosenKey: null, chosenAct: null, skipped: '当前 AI 在该局面没有产生出牌决策' }
        const chosen = trace.candidates.find((candidate) => candidate.chosen)
        if (!chosen) return { chosenKey: null, chosenAct: null, skipped: '当前 AI 的选择没有记录候选' }
        if (!chosen.act) return { chosenKey: chosen.key, chosenAct: null, skipped: '当前 AI 的选择没有可执行 act' }
        return { chosenKey: chosen.key, chosenAct: chosen.act }
    } finally {
        setRandomCursor(savedCursor)
    }
}

/**
 * 在同一批定牌世界下比较「快照候选 ∪ 当前 AI 的选择」，返回每个候选的配对统计。
 * 同一 worldSeed 下所有候选共享世界、对手策略与随机序列，差值只来自根动作。
 */
export function evaluateFrozenState(point: BenchState, options: BenchEvalOptions): BenchPointResult {
    const base: BenchPointResult = {
        id: point.id, seed: point.seed, step: point.step, round: point.round,
        activeFaction: point.activeFaction || null,
        chosen: null, best: null, verdict: 'skipped', regret: null, pairWinRate: null,
        worlds: 0, candidates: [],
    }
    const state = cloneGameState(point.state)
    if (!state) return { ...base, skipped: '快照局面无法克隆' }
    applySide(state, point.side)
    const active = state.generals[state.activeGeneralIndex]
    const playerId = active?.playerId
    if (!playerId) return { ...base, skipped: '行动者没有 playerId' }

    const choice = chooseOnFrozenState(state, point.seed, point.side)
    if (!choice.chosenAct || !choice.chosenKey) return { ...base, skipped: choice.skipped ?? '当前 AI 选择不可重放' }

    // 候选池：快照候选（上限 limit，被选中的必须保留）∪ 当前 AI 的选择
    const chosenIdentity = benchActIdentity(choice.chosenAct)
    const picked: Array<{ key: string; act: PlayAction; chosen: boolean }> = []
    const seenIdentity = new Set<string>()
    const push = (key: string, act: PlayAction, chosen: boolean): void => {
        const identity = benchActIdentity(act)
        if (seenIdentity.has(identity)) {
            if (chosen) {
                const existing = picked.find((item) => benchActIdentity(item.act) === identity)
                if (existing) existing.chosen = true
            }
            return
        }
        seenIdentity.add(identity)
        picked.push({ key, act, chosen })
    }
    push(`current:${choice.chosenKey}`, choice.chosenAct, true)
    // 从快照候选里按规则分从高到低填，直到候选上限
    const ordered = [...point.candidates].sort((a, b) => b.ruleScore - a.ruleScore)
    for (const candidate of ordered) {
        if (picked.length >= Math.max(2, options.limit)) break
        if (benchActIdentity(candidate.act) === chosenIdentity) continue
        push(candidate.key, candidate.act, false)
    }
    for (const candidate of point.candidates) {
        if (benchActIdentity(candidate.act) !== chosenIdentity) continue
        push(candidate.key, candidate.act, true)
    }

    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((card) => card.id)))
    const perWorld: Array<Map<string, number | null>> = []
    const worldSeeds: number[] = []
    for (let w = 0; w < options.worlds; w++) {
        const worldSeed = point.seed * 131 + point.step * 17 + w
        worldSeeds.push(worldSeed)
    }
    // 同一批世界按 worldSeed 生成一次，再克隆给每个候选（与 _decision-ab 的 measure 同口径）
    const worlds = worldSeeds.map((worldSeed) => sampleWorld(state, playerId, knownIds, worldSeed, false))
    for (let w = 0; w < worldSeeds.length; w++) {
        const world = worlds[w]
        if (!world) continue
        const row = new Map<string, number | null>()
        for (const candidate of picked) {
            const score = withSampledWorld(
                state, playerId, knownIds, worldSeeds[w],
                (clone) => applyPlayAction(clone, playerId, candidate.act),
                { plies: options.plies, world },
            )
            row.set(candidate.key, score)
        }
        perWorld.push(row)
    }

    const stats: BenchCandidateResult[] = picked.map((candidate) => {
        const values = perWorld
            .map((row) => row.get(candidate.key))
            .filter((value): value is number => typeof value === 'number')
        const mean = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null
        return {
            key: candidate.key, chosen: candidate.chosen, mean, diffMean: null, pairWinRate: null,
            validWorlds: values.length,
        }
    })
    const chosenStat = stats.find((stat) => stat.chosen)
    if (!chosenStat || chosenStat.mean === null) {
        return { ...base, worlds: perWorld.length, skipped: '当前选择在所有定牌世界都不可执行' }
    }
    for (const stat of stats) {
        const diffs: number[] = []
        for (const row of perWorld) {
            const mine = row.get(stat.key)
            const baseScore = row.get(chosenStat.key)
            if (typeof mine !== 'number' || typeof baseScore !== 'number') continue
            diffs.push(mine - baseScore)
        }
        if (diffs.length === 0) continue
        stat.diffMean = diffs.reduce((a, b) => a + b, 0) / diffs.length
        const wins = diffs.reduce((sum, diff) => sum + (diff > 0 ? 1 : diff === 0 ? 0.5 : 0), 0)
        stat.pairWinRate = wins / diffs.length
    }
    const valid = stats.filter((stat) => stat.mean !== null)
    const best = valid.length > 0
        ? valid.reduce((a, b) => ((b.mean ?? 0) > (a.mean ?? 0) ? b : a))
        : null
    const misplay = !!best && best.key !== chosenStat.key
        && best.pairWinRate !== null && best.pairWinRate >= BENCH_MIN_PAIR_WIN_RATE
        && best.validWorlds >= BENCH_MIN_WORLDS && perWorld.length >= BENCH_MIN_WORLDS

    return {
        ...base,
        worlds: perWorld.length,
        chosen: chosenStat.key,
        best: best?.key ?? null,
        verdict: misplay ? 'misplay' : 'ok',
        regret: best && best.key !== chosenStat.key && chosenStat.mean !== null
            ? (best.mean ?? 0) - chosenStat.mean : 0,
        pairWinRate: best && best.key !== chosenStat.key ? best.pairWinRate : null,
        candidates: stats,
    }
}

export interface BenchSummary {
    points: number
    evaluated: number
    misplays: number
    skipped: number
    meanRegret: number
    medianRegret: number
    meanRegretNonZero: number
    byRound: Array<{ round: number; points: number; misplays: number; meanRegret: number }>
}

export function summarizeBench(results: readonly BenchPointResult[]): BenchSummary {
    const evaluated = results.filter((row) => row.verdict !== 'skipped' && row.regret !== null)
    const regrets = evaluated.map((row) => row.regret ?? 0)
    const sorted = [...regrets].sort((a, b) => a - b)
    const nonzero = regrets.filter((value) => value > 0)
    const byRoundMap = new Map<number, { points: number; misplays: number; regretSum: number }>()
    for (const row of evaluated) {
        const bucket = byRoundMap.get(row.round) ?? { points: 0, misplays: 0, regretSum: 0 }
        bucket.points++
        if (row.verdict === 'misplay') bucket.misplays++
        bucket.regretSum += row.regret ?? 0
        byRoundMap.set(row.round, bucket)
    }
    return {
        points: results.length,
        evaluated: evaluated.length,
        misplays: results.filter((row) => row.verdict === 'misplay').length,
        skipped: results.filter((row) => row.verdict === 'skipped').length,
        meanRegret: regrets.length > 0 ? regrets.reduce((a, b) => a + b, 0) / regrets.length : 0,
        medianRegret: sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 0,
        meanRegretNonZero: nonzero.length > 0 ? nonzero.reduce((a, b) => a + b, 0) / nonzero.length : 0,
        byRound: [...byRoundMap.entries()].sort((a, b) => a[0] - b[0]).map(([round, bucket]) => ({
            round, points: bucket.points, misplays: bucket.misplays,
            meanRegret: bucket.points > 0 ? bucket.regretSum / bucket.points : 0,
        })),
    }
}
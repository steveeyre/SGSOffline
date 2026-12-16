/**
 * 回合级反事实探针（S1）：把「一个回合出什么」当成一条臂，测它对胜率的增量 ΔP。
 *
 * 为什么要这样做：`probe:score-dp` 已经证明「单张候选差 40 分 ≈ 0 胜率差」。一个决策只有
 * 1/40 局的贡献，噪声把信号埋掉；而「这一回合该冲还是该苟」的差别是整回合级的。
 *
 * 口径（2026-12-14 修订：改为「宏线偏好钩子」，不再自己重放动作）：
 * - 在真实自对弈里截下**我方回合的开始**（每局每回合只取第一个出牌决策）；
 * - 每条臂都在真实 `aiPlayOne` 路径上打完整回合，只在排序上做一件事：
 *   把指定宏线（`PlanKind`）里排位最高的候选提到第一位（`setPlayPlanBias`，默认 null）；
 * - 候选自带 `plans` 宏线标注（技能动作也有），因此不需要手写牌名映射，也不会漏掉技能；
 * - 同一世界内 arm − base 作差，消掉「这局面本身好不好打」这层方差，胜负是标签。
 *
 * 为什么不自己落子：第一版用「克隆取候选 → `applyPlayAction` 重放」来强制落子，
 * 结果必须再加一条恒等臂才敢读（两次跑出 +4.8% / −7.4%，都在噪声里）。
 * 走钩子后 base 与臂共用同一条执行路径，这个隐患从结构上消失。
 *
 * 门禁（方案 S1）：
 *   A：回合级 ΔP 的 95% CI 半宽 ≤ 单决策口径（约 ±4pp）的 1/3，且至少一对宏线 ΔP ≥ 8pp；
 *   B：宏线首选与规则首选的分歧率 ≥ 20%。
 *
 * 用法：
 *   npm run probe:turn-dp -- --games=2 --turns=2 --worlds=2      # 冒烟，量成本
 *   npm run probe:turn-dp -- --games=16 --turns=6 --worlds=5 --no-pass
 */
import { Faction, GamePhase, TurnPhase, type GameState } from 'sgsoffline-shared'
import type { PlanKind } from '../../src/engine/ai-policy'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
// 副作用导入：ai-sim 的 deps（aiAct / handleUseCard / keepValue…）由 local-ai 注入
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { cloneGameState, sampleWorld } from '../../src/engine/ai-sim'
import {
    aiAct, aiOwnsPending, aiPlayOne, aiRespond, setPlayPlanBias, takePlayTrace, takeRespondTrace,
} from '../../src/engine/local-ai'
import { checkAndOpenNegateWindow, processAutoExecutePending } from '../../src/engine/game-actions/skill-core'
import { negateWindowTimeout } from '../../src/engine/game-actions/respond-tail'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import type { GeneralPoolVersion } from '../../src/engine/generals'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { runSelfPlayLoop } from '../../src/engine/selfplay-loop'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']

/** 四条宏线：与 `PlanKind`（ai-policy）同名 */
const ARMS = ['burst', 'defense', 'control', 'value'] as const
type ArmKind = (typeof ARMS)[number]

/** 一回合最多落几手；超过就当成程序写坏了，按结束回合处理 */
const MAX_ACTIONS_PER_TURN = 12
/** 挂起结算的硬保险（正常回合远小于此） */
const MAX_SETTLE_ROUNDS = 400

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((arg) => arg.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0) {
        const next = argv[at + 1]
        if (next !== undefined && !next.startsWith('--')) return next
    }
    return undefined
}

function positiveInt(name: string, fallback: number): number {
    const raw = readArg(name)
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value <= 0) {
        console.error(`--${name} 需为正整数`)
        process.exit(2)
    }
    return value
}

const poolArg = (readArg('pool') ?? 'brawl') as GeneralPoolVersion
if (!POOLS.includes(poolArg)) {
    console.error(`--pool 需在 ${POOLS.join('/')} 之内`)
    process.exit(2)
}
const games = positiveInt('games', 2)
const startSeed = Number(readArg('start-seed') ?? '2000') | 0
const turnsPerGame = positiveInt('turns', 2)
const worlds = positiveInt('worlds', 2)
const maxSteps = positiveInt('max-steps', 1200)
const jsonPath = readArg('json')
const debug = process.argv.includes('--debug')
/** 过牌臂：只在标定时需要（它量的是「整回合弃权」），大样本跑可以关掉省成本 */
const withPass = !process.argv.includes('--no-pass')

// 与 --fast 同口径：探针量的是规则层的宏线差，挂上搜索单点就是分钟级
loadPatchBank({
    warm: {
        id: 'turn-dp', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'turn-dp', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

/** 每条臂实际落了几手：臂若退化成「什么都不做」，ΔP 测的是空气，必须能看见 */
const armActionTotals: Record<string, number> = {}
/** 每条臂真正跑过的「点 × 世界」数。臂只在宏线可用的点才跑，用全局点数当分母会把均值稀释掉 */
const armSamples: Record<string, number> = {}

/**
 * 结算挂起与无懈窗口，直到回到「我方主动出牌」或局面不可推进。
 * 顺序照抄 `runSelfPlayStep`：自动结算 → 无懈窗口 → 待响应，一步只推进一件事。
 */
function settle(world: GameState): boolean {
    for (let round = 0; round < MAX_SETTLE_ROUNDS; round += 1) {
        if (world.phase !== GamePhase.PLAYING) return false
        processAutoExecutePending(world)
        if (world.phase !== GamePhase.PLAYING) return false
        checkAndOpenNegateWindow(world)
        if (world.negateWindow) {
            const first = aiAct(world, HUMAN_PLAYER_ID)
            takeRespondTrace()
            const second = aiAct(world, AI_PLAYER_ID)
            takeRespondTrace()
            if (!first && !second) negateWindowTimeout(world)
            continue
        }
        if (world.pendingResponseQueue.length > 0) {
            const acted = aiOwnsPending(world, HUMAN_PLAYER_ID)
                ? aiRespond(world, HUMAN_PLAYER_ID)
                : aiOwnsPending(world, AI_PLAYER_ID)
                    ? aiRespond(world, AI_PLAYER_ID)
                    : false
            takeRespondTrace()
            if (!acted) return false
            continue
        }
        return true
    }
    return false
}

/**
 * 打一整回合。`kind = null` 是 base 臂；否则整回合都带着该宏线偏好，
 * 该宏线打不出来时自然落回规则首选（钩子只改排序，不绕 PASS_SCORE 门槛）。
 */
function playTurn(world: GameState, playerId: string, kind: ArmKind | null): number {
    let applied = 0
    setPlayPlanBias(kind)
    try {
        for (let step = 0; step < MAX_ACTIONS_PER_TURN; step += 1) {
            if (!settle(world)) return applied
            if (world.phase !== GamePhase.PLAYING) return applied
            const active = world.generals[world.activeGeneralIndex]
            if (!active || active.playerId !== playerId) return applied
            if (world.turnPhase !== TurnPhase.ACTION) return applied
            const acted = aiPlayOne(world, playerId)
            takePlayTrace()
            if (!acted) return applied
            applied += 1
        }
        return applied
    } finally {
        setPlayPlanBias(null)
    }
}

interface Point {
    seed: number
    /** 回合键（round:turn），用于去重「同一回合只取第一个决策」 */
    turnKey: string
    step: number
    before: GameState
    playerId: string
    faction: Faction
    /** 规则在这一点上首选的候选带哪些宏线（供门禁 B 的分歧率） */
    rulePlans: ArmKind[]
    /** 该点有几条宏线真的可行动 */
    available: ArmKind[]
}

/** 候选带的宏线里，属于四条臂的那部分 */
function armPlansOf(plans: readonly PlanKind[] | undefined): ArmKind[] {
    if (!plans) return []
    return ARMS.filter((arm) => plans.includes(arm))
}

/** 截点：只取我方回合的第一个出牌决策，且这个回合至少两条宏线可选 */
function collectPoints(seed: number, faction: Faction, out: Point[]): void {
    let snapshot: GameState | null = null
    let taken = 0
    const seenTurns = new Set<string>()
    runSelfPlayGame(seed, faction, {
        poolVersion: poolArg,
        onSnapshot: (state) => { snapshot = cloneGameState(state) },
        onDecision: (decision) => {
            const before = snapshot
            snapshot = null
            const play = decision.play
            if (!play || !before) return
            if (taken >= turnsPerGame) return
            const playerId = before.generals[before.activeGeneralIndex]?.playerId
            if (!playerId) return
            const activeFaction = before.players[playerId]?.faction
            if (!activeFaction || activeFaction !== faction) return
            const turnKey = `${before.roundState.roundNumber}:${before.roundState.turnsThisRound ?? 0}`
            if (seenTurns.has(turnKey)) return
            const candidates = play.candidates.map((candidate) => ({
                key: candidate.key,
                plans: armPlansOf(candidate.plans),
                score: candidate.final ?? candidate.score,
                chosen: candidate.chosen === true,
            }))
            const kinds = new Set<ArmKind>()
            for (const entry of candidates) for (const plan of entry.plans) kinds.add(plan)
            if (kinds.size < 2) return
            // 用 chosenKey 定位规则真正挑的那条：`chosen` 标记在搜索翻盘/多候选时不一定唯一
            // （chosenKey 只挂在搜索轨迹上，纯规则轨迹没有这一栏，故按可选读）
            const chosenKey = (play as { chosenKey?: string }).chosenKey
            const ruleEntry = (chosenKey ? candidates.find((entry) => entry.key === chosenKey) : undefined)
                ?? candidates.find((entry) => entry.chosen)
                ?? candidates.slice().sort((a, b) => b.score - a.score)[0]
            seenTurns.add(turnKey)
            taken += 1
            out.push({
                seed,
                turnKey,
                step: decision.step,
                before,
                playerId,
                faction: activeFaction,
                rulePlans: ruleEntry ? ruleEntry.plans : [],
                available: ARMS.filter((arm) => kinds.has(arm)),
            })
        },
    })
}

type ArmKey = 'base' | 'pass' | ArmKind

interface ArmResult {
    wins: number
    losses: number
    unknown: number
    /** 逐世界：1 胜 / 0 负 / null 未知（未在 plies 内结束） */
    perWorld: Array<number | null>
}

function evaluatePoint(point: Point, worldSeeds: number[]): Map<ArmKey, ArmResult> {
    const knownIds = point.before.generals.map((_, index) =>
        new Set(knownHand(point.before, index).map((card) => card.id)))
    const arms: ArmKey[] = ['base', ...ARMS.filter((arm) => point.available.includes(arm))]
    if (withPass) arms.push('pass')
    const results = new Map<ArmKey, ArmResult>()
    for (const arm of arms) results.set(arm, { wins: 0, losses: 0, unknown: 0, perWorld: [] })
    for (const worldSeed of worldSeeds) {
        for (const arm of arms) {
            const result = results.get(arm)!
            const world = sampleWorld(point.before, point.playerId, knownIds, worldSeed, false)
            if (!world) {
                result.unknown += 1
                result.perWorld.push(null)
                continue
            }
            if (arm === 'pass') {
                handleEndTurn(world, point.playerId)
            } else {
                const applied = playTurn(world, point.playerId, arm === 'base' ? null : arm)
                armActionTotals[arm] = (armActionTotals[arm] ?? 0) + applied
                armSamples[arm] = (armSamples[arm] ?? 0) + 1
            }
            const loop = runSelfPlayLoop(worldSeed, world, {
                maxSteps,
                resumeStalledOnStuck: true,
            })
            if (!loop.ok || !loop.winner) {
                result.unknown += 1
                result.perWorld.push(null)
                if (debug) {
                    console.log(`  [debug] arm=${arm} ok=${loop.ok} winner=${String(loop.winner)} steps=${loop.steps}`)
                }
                continue
            }
            if (loop.winner === point.faction) {
                result.wins += 1
                result.perWorld.push(1)
            } else {
                result.losses += 1
                result.perWorld.push(0)
            }
        }
    }
    return results
}

function mean(values: number[]): number {
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

function sd(values: number[]): number {
    if (values.length < 2) return 0
    const m = mean(values)
    return Math.sqrt(values.reduce((acc, v) => acc + (v - m) ** 2, 0) / (values.length - 1))
}

/**
 * 配对差（arm − base）**逐回合点**算，再把所有点的差池化。
 *
 * 早期版本把各臂的 `perWorld` 直接拼成一个长数组、按下标配对——那是错的：
 * base 在每个点都有世界，而某条宏线只在该线可用的点才有，下标一错位，
 * 「A 点第 3 个世界」就配上「B 点第 3 个世界」，ΔP 变成两个不同局面的胜率相减。
 * 所以配对必须在点内完成（同种子、同世界），只池化差值。
 */
function pooledDiffs(
    armKey: ArmKey,
    baseKey: ArmKey,
    points: Array<{ results: Map<ArmKey, ArmResult> }>,
): number[] {
    const diffs: number[] = []
    for (const { results } of points) {
        const arm = results.get(armKey)
        const base = results.get(baseKey)
        if (!arm || !base) continue
        const length = Math.max(arm.perWorld.length, base.perWorld.length)
        for (let i = 0; i < length; i += 1) {
            const a = arm.perWorld[i]
            const b = base.perWorld[i]
            if (a === null || a === undefined || b === null || b === undefined) continue
            diffs.push(a - b)
        }
    }
    return diffs
}

/** 差值数组 → 均值（pp）与 95% CI 半宽（pp） */
function summarizeDiffs(diffs: number[]): { mean: number; halfWidth: number; pairs: number } {
    if (diffs.length === 0) return { mean: 0, halfWidth: NaN, pairs: 0 }
    const m = mean(diffs)
    // 配对样本 <3 时正态近似没有意义，宁可报「无 CI」也不报一个假宽度
    if (diffs.length < 3) return { mean: m * 100, halfWidth: NaN, pairs: diffs.length }
    const se = sd(diffs) / Math.sqrt(diffs.length)
    return { mean: m * 100, halfWidth: 1.96 * se * 100, pairs: diffs.length }
}

function pct(value: number, digits = 1): string {
    const sign = value >= 0 ? '+' : ''
    return `${sign}${value.toFixed(digits)}%`
}

const startedAt = Date.now()
const allPoints: Point[] = []
let collectMs = 0
const perGame: Array<{ seed: number; points: number; collectMs: number }> = []
for (let index = 0; index < games; index += 1) {
    const seed = startSeed + index
    const faction = index % 2 === 0 ? Faction.WARM : Faction.COOL
    const before = allPoints.length
    const t0 = Date.now()
    collectPoints(seed, faction, allPoints)
    const spent = Date.now() - t0
    collectMs += spent
    perGame.push({ seed, points: allPoints.length - before, collectMs: spent })
}

const evaluated: Array<{ point: Point; results: Map<ArmKey, ArmResult> }> = []
const evalStartedAt = Date.now()
for (const point of allPoints) {
    const worldSeeds = Array.from({ length: worlds }, (_, i) => point.seed * 1000 + i + 1)
    evaluated.push({ point, results: evaluatePoint(point, worldSeeds) })
    if (debug) {
        const base = evaluated[evaluated.length - 1].results.get('base')!
        console.log(`  [eval] seed=${point.seed} turn=${point.turnKey} base=${base.wins}胜/${base.losses}负/${base.unknown}未知`)
    }
}

const aggregate = new Map<ArmKey, ArmResult>()
for (const arm of ['base', ...ARMS, 'pass'] as ArmKey[]) {
    aggregate.set(arm, { wins: 0, losses: 0, unknown: 0, perWorld: [] })
}
for (const entry of evaluated) {
    for (const [arm, result] of entry.results) {
        const bucket = aggregate.get(arm)!
        bucket.wins += result.wins
        bucket.losses += result.losses
        bucket.unknown += result.unknown
        bucket.perWorld.push(...result.perWorld)
    }
}

const summary: Array<{ arm: ArmKey; games: number; rate: number; delta: string; ci: string; pairs: number }> = []
for (const arm of ['base', ...ARMS, 'pass'] as ArmKey[]) {
    const result = aggregate.get(arm)!
    const decided = result.wins + result.losses
    // 关掉 --no-pass 时「过牌」臂没跑过，不要留一行 0 局占位误导
    if (arm === 'pass' && !withPass) continue
    const delta = arm === 'base' ? null : summarizeDiffs(pooledDiffs(arm, 'base', evaluated))
    summary.push({
        arm,
        games: decided,
        rate: decided > 0 ? (result.wins / decided) * 100 : 0,
        delta: delta ? pct(delta.mean) : '—',
        ci: delta
            ? (Number.isFinite(delta.halfWidth) ? `±${delta.halfWidth.toFixed(1)}pp` : '样本不足')
            : '—',
        pairs: delta ? delta.pairs : 0,
    })
}

// 门禁 B：把「实测 ΔP 最好的宏线」当成新首选，看它会推翻规则多少比例的回合
const deltas = new Map<ArmKind, { mean: number; halfWidth: number; pairs: number }>()
for (const arm of ARMS) {
    const result = aggregate.get(arm)
    if (!result || result.wins + result.losses === 0) continue
    deltas.set(arm, summarizeDiffs(pooledDiffs(arm, 'base', evaluated)))
}
const bestArm = Array.from(deltas.entries())
    .filter(([arm, delta]) => delta.mean > 0 && pointHasArm(arm))
    .sort((a, b) => b[1].mean - a[1].mean)[0]?.[0] ?? null
let forkCount = 0
let forkTotal = 0
for (const { point } of evaluated) {
    if (point.rulePlans.length === 0) continue
    forkTotal += 1
    if (bestArm && !point.rulePlans.includes(bestArm) && point.available.includes(bestArm)) forkCount += 1
}

function pointHasArm(arm: ArmKind): boolean {
    return evaluated.some(({ point }) => point.available.includes(arm))
}

const evalMs = Date.now() - evalStartedAt
const totalMs = Date.now() - startedAt
const secondsPerPoint = allPoints.length > 0 ? totalMs / 1000 / allPoints.length : 0

/**
 * 宏线两两配对差。两条臂跑在同一批世界上，方差大部分被共同消掉，
 * 所以「A − B」的 CI 比「A − base」窄得多——门禁 A 的第二条应该用这个口径看。
 */
const pairRows: Array<{ high: ArmKind; low: ArmKind; mean: number; halfWidth: number; pairs: number }> = []
for (let i = 0; i < ARMS.length; i += 1) {
    for (let j = i + 1; j < ARMS.length; j += 1) {
        const a = aggregate.get(ARMS[i])
        const b = aggregate.get(ARMS[j])
        if (!a || !b || a.wins + a.losses === 0 || b.wins + b.losses === 0) continue
        const delta = summarizeDiffs(pooledDiffs(ARMS[i], ARMS[j], evaluated))
        if (delta.pairs === 0) continue
        pairRows.push(delta.mean >= 0
            ? { high: ARMS[i], low: ARMS[j], ...delta }
            : { high: ARMS[j], low: ARMS[i], mean: -delta.mean, halfWidth: delta.halfWidth, pairs: delta.pairs })
    }
}

console.log(`回合级反事实探针（S1） pool=${poolArg} games=${games} turns/局=${turnsPerGame} worlds=${worlds}`)
console.log(`截到 ${allPoints.length} 个回合点（收集 ${(collectMs / 1000).toFixed(2)} 秒，评估 ${(evalMs / 1000).toFixed(2)} 秒）`)
console.log('')
console.log('臂            局数   胜率      ΔP vs base   95% CI     配对样本')
for (const row of summary) {
    const name = row.arm.padEnd(12)
    console.log(`${name} ${String(row.games).padStart(5)}  ${row.rate.toFixed(1).padStart(5)}%  ${row.delta.padStart(10)}   ${row.ci.padStart(10)}   ${String(row.pairs).padStart(6)}`)
}
console.log('')
console.log(`每点成本：${secondsPerPoint.toFixed(2)} 秒（${worlds} 世界 × 至多 ${1 + ARMS.length + 1} 臂 + 续跑到局终）`)
const actionText = ['base', ...ARMS]
    .filter((arm) => armSamples[arm] !== undefined && armSamples[arm] > 0)
    .map((arm) => `${arm}=${((armActionTotals[arm] ?? 0) / armSamples[arm]).toFixed(1)}手/世界（${armSamples[arm]} 样本）`)
    .join(' ')
console.log(`每臂落子：${actionText || '（无）'}`)
console.log(`宏线首选 vs 规则首选的分歧率：${forkTotal > 0 ? ((forkCount / forkTotal) * 100).toFixed(1) : '0.0'}%（${forkCount}/${forkTotal}，基准臂=${bestArm ?? '无'}）`)
const strongest = pairRows.slice().sort((a, b) => b.mean - a.mean)[0]
if (strongest) {
    const ci = Number.isFinite(strongest.halfWidth) ? `±${strongest.halfWidth.toFixed(1)}pp` : '样本不足'
    console.log(`最强宏线对：${strongest.high} − ${strongest.low} = ${pct(strongest.mean)} ${ci}（配对 ${strongest.pairs}）`)
}

if (jsonPath) {
    mkdirSync(dirname(jsonPath), { recursive: true })
    writeFileSync(jsonPath, JSON.stringify({
        config: { pool: poolArg, games, turnsPerGame, worlds, startSeed, maxSteps },
        points: evaluated.map(({ point, results }) => ({
            seed: point.seed,
            turnKey: point.turnKey,
            step: point.step,
            faction: point.faction,
            playerId: point.playerId,
            rulePlans: point.rulePlans,
            available: point.available,
            arms: Array.from(results.entries()).map(([arm, result]) => ({
                arm, wins: result.wins, losses: result.losses, unknown: result.unknown,
            })),
        })),
        aggregate: summary,
        pairs: pairRows,
        fork: { bestArm, count: forkCount, total: forkTotal },
        cost: { totalMs, collectMs, evalMs, secondsPerPoint, perGame },
    }, null, 2))
    console.log(`已写入 ${jsonPath}`)
}

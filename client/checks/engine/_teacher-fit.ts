/**
 * 教师 Q → 学生价值先验（`ai-value.ts`）的离线蒸馏与门禁。
 *
 * 数据：`_teacher-trace.ts` 落盘的教师轨迹（默认取 `.batch/teacher-*` 里最新一份）。
 * 口径：
 *   1. 每行用「老师候选里有限 median 的最大值」`qBest`（叶分）当局面估值；
 *   2. 叶分 → 胜率没有校准过绝对偏移，先在**训练局**上拟合 2 参数 Platt：
 *      `p(q) = sigmoid(a + b·q/LEAF_SCALE)`（b ≥ 0），并看它在 holdout 局上对真实胜负的 log-loss；
 *   3. 以 `p(q)` 当软标签（交叉熵，见 value-fit.logLoss），训练 34 维线性价值模型 `weightsSoft`；
 *      同一批行、同一初值、同一非负约束下再训一个整局胜负标签模型 `weightsOutcome` 当对照；
 *   4. 三个模型（现值 VALUE_WEIGHTS / 胜负对照 / 教师软标签）在同一批 **holdout 局** 上比：
 *      行级 log-loss、准确率，以及「逐局判胜负」的桥接准确率（与 _value-train 同口径）。
 *
 * 用法（在 client/ 下）：
 *   node scripts/run-engine-checks.mjs checks/engine/_teacher-fit.ts
 *   node scripts/run-engine-checks.mjs checks/engine/_teacher-fit.ts --traces=.batch/teacher-4110-4115/traces,.batch/teacher-smoke/traces
 *   --traces 可重复或逗号分隔多个目录；按种子去重（同 seed 只取第一次出现）。
 *
 * 门禁：train ≥ 400 行、holdout ≥ 200 行；软标签模型 holdout log-loss 相对现值与胜负对照都改善 ≥ 2%
 * 才打印 `--- WEIGHTS JSON ---` 候选权重（不自动改写 ai-value.ts）。
 * 样本来自教师 vs 教师对局、单局约 20 行，凑够 400 行大致要 40 局（完整搜索档约 2–3 分钟/局）。
 */
import { readFileSync } from 'node:fs'
import { LEAF_SCALE, NON_NEGATIVE_VALUE_DIMS, VALUE_FEATURES, VALUE_WEIGHTS } from '../../src/engine/ai-value'
import { accuracy, fitLogistic, logLoss, type FitSample } from './value-fit'
import { listTraceFiles } from './value-trace-samples'
import {
    latestTeacherTraceDir, parseTeacherTrace, splitTeacherGames, type TeacherGame,
} from './teacher-value-samples'

const MIN_TRAIN_ROWS = 400
const MIN_HOLDOUT_ROWS = 200
const GATE = 0.02

const argv = process.argv.slice(2)
// --traces 可重复或逗号分隔多个目录/文件；省略时取 .batch 里最近一份 teacher-* 的 traces
const traceArgs = argv
    .filter((item) => item.startsWith('--traces='))
    .flatMap((item) => item.slice('--traces='.length).split(','))
    .filter(Boolean)
const numberArg = (name: string, fallback: number): number => {
    const raw = argv.filter((item) => item.startsWith(`--${name}=`)).map((item) => item.slice(name.length + 3)).pop()
    const value = raw === undefined ? Number.NaN : Number(raw)
    return Number.isFinite(value) && value >= 0 ? value : fallback
}
// 默认门禁；只在明示覆盖时降低（冒烟用），覆盖时结论不作数
const MIN_TRAIN = numberArg('min-train', MIN_TRAIN_ROWS)
const MIN_HOLDOUT = numberArg('min-holdout', MIN_HOLDOUT_ROWS)
const smokeGate = MIN_TRAIN !== MIN_TRAIN_ROWS || MIN_HOLDOUT !== MIN_HOLDOUT_ROWS
const latest = traceArgs.length ? null : latestTeacherTraceDir()
const targets = traceArgs.length ? traceArgs : (latest ? [latest] : [])
if (targets.length === 0) {
    console.error('找不到教师轨迹目录：请先跑 npm run teacher:trace，或用 --traces=<目录[,目录]> 指定')
    process.exit(1)
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z))
const clampProb = (p: number): number => Math.max(0.02, Math.min(0.98, p))

interface TeacherSample extends FitSample {
    seed: number
    q: number
}

/** 读多个轨迹目录，按种子的局面去重（同一 seed 只保留第一次出现的文件） */
function loadGames(dirs: readonly string[]): { games: TeacherGame[]; skippedRows: number; duplicates: number } {
    const bySeed = new Map<number, TeacherGame>()
    let skippedRows = 0
    let duplicates = 0
    for (const dir of dirs) {
        for (const file of listTraceFiles(dir)) {
            const parsed = parseTeacherTrace(readFileSync(file, 'utf8'))
            skippedRows += parsed.skipped
            const seedFromFile = /seed-(\d+)/.exec(file)?.[1]
            const seed = parsed.rows[0]?.seed ?? (seedFromFile ? Number(seedFromFile) : bySeed.size)
            if (bySeed.has(seed)) {
                duplicates++
                continue
            }
            bySeed.set(seed, { seed, rows: parsed.rows, winner: parsed.winner })
        }
    }
    return { games: [...bySeed.values()], skippedRows, duplicates }
}

function samplesOf(games: readonly TeacherGame[]): TeacherSample[] {
    const out: TeacherSample[] = []
    for (const game of games) {
        if (!game.winner) continue
        for (const row of game.rows) {
            if (!row.faction || row.qBest === null) continue
            if (row.x.length !== VALUE_FEATURES.length) continue
            out.push({ seed: game.seed, x: row.x, y: row.faction === game.winner ? 1 : 0, q: row.qBest })
        }
    }
    return out
}

/** 桥接：逐局按两阵营平均胜率判胜负（与 _value-train.gameAccuracy 同口径） */
function gameAccuracy(games: readonly TeacherGame[], weights: readonly number[]): { hits: number; total: number } {
    let hits = 0
    let total = 0
    for (const game of games) {
        if (!game.winner) continue
        const sum: Record<string, { s: number; n: number }> = {}
        for (const row of game.rows) {
            if (!row.faction || row.x.length !== VALUE_FEATURES.length) continue
            const p = sigmoid(row.x.reduce((acc, value, index) => acc + (weights[index] ?? 0) * value, 0))
            const slot = (sum[row.faction] ??= { s: 0, n: 0 })
            slot.s += p
            slot.n += 1
        }
        const mean = (faction: string) => (sum[faction]?.n ? sum[faction].s / sum[faction].n : 0)
        const guess = mean('warm') >= mean('cool') ? 'warm' : 'cool'
        total += 1
        if (guess === game.winner) hits += 1
    }
    return { hits, total }
}

function reportModel(label: string, data: readonly FitSample[], weights: readonly number[], holdoutGames: readonly TeacherGame[]): void {
    const bridge = gameAccuracy(holdoutGames, weights)
    const list = [...weights]
    console.log(`  ${label}：行级 log-loss ${logLoss(data, list).toFixed(4)}，准确率 ` +
        `${(accuracy(data, list) * 100).toFixed(2)}%，桥接 ${bridge.hits}/${bridge.total}`)
}

const { games, skippedRows, duplicates } = loadGames(targets)
const finished = games.filter((g) => g.winner)
const { train, holdout } = splitTeacherGames(finished)
const trainRows = samplesOf(train)
const holdoutRows = samplesOf(holdout)

console.log(`教师轨迹：${targets.join(' + ')}`)
console.log(`  对局 ${games.length}（完赛 ${finished.length}，重复跳过 ${duplicates}），丢弃行 ${skippedRows}；` +
    `训练 ${train.length} 局 / ${trainRows.length} 行，holdout ${holdout.length} 局 / ${holdoutRows.length} 行`)
if (trainRows.length === 0 || holdoutRows.length === 0) {
    console.log('结论：还没有可用的教师样本（至少需要 2 局完赛且含有限 median 的出牌决策）。')
    process.exit(0)
}

// 1) Platt：老师 Q（叶分）→ 胜率
const plattData: FitSample[] = trainRows.map((row) => ({ x: [1, row.q / LEAF_SCALE], y: row.y }))
const plattWeights = fitLogistic(plattData, { init: [0, 1], nonNegative: [1], l2: 1e-6 })
const plattHoldout: FitSample[] = holdoutRows.map((row) => ({ x: [1, row.q / LEAF_SCALE], y: row.y }))
const trainBase = trainRows.reduce((s, r) => s + r.y, 0) / trainRows.length
const holdoutBaseLoss = logLoss(plattHoldout, [Math.log(trainBase / (1 - trainBase)), 0])
const plattLoss = logLoss(plattHoldout, plattWeights)
console.log('老师 Q 校准（Platt：p = sigmoid(a + b·qBest/LEAF_SCALE)）')
console.log(`  a=${plattWeights[0].toFixed(4)} b=${plattWeights[1].toFixed(4)}；holdout 对真实胜负的 log-loss：` +
    `常数基线 ${holdoutBaseLoss.toFixed(4)} → 老师 Q ${plattLoss.toFixed(4)}` +
    `（${((holdoutBaseLoss - plattLoss) / Math.max(1e-9, holdoutBaseLoss) * 100).toFixed(2)}%）`)
const meanQ = (rows: readonly TeacherSample[], outcome: number) => {
    const pick = rows.filter((r) => r.y === outcome)
    return pick.length ? pick.reduce((s, r) => s + r.q, 0) / pick.length : Number.NaN
}
console.log(`  qBest 均值：胜方决策 ${meanQ(trainRows, 1).toFixed(1)} / 败方决策 ${meanQ(trainRows, 0).toFixed(1)}（训练集，叶分）`)

if (trainRows.length < MIN_TRAIN || holdoutRows.length < MIN_HOLDOUT) {
    console.log(`结论：样本不足（需 train ≥ ${MIN_TRAIN} 行、holdout ≥ ${MIN_HOLDOUT} 行）——` +
        '先加大 teacher:trace 的 --count，暂不拟合权重。')
    process.exit(0)
}
if (smokeGate) {
    console.log(`⚠ 冒烟阈值（覆盖默认门禁 train ${MIN_TRAIN_ROWS} / holdout ${MIN_HOLDOUT_ROWS} 行）：` +
        '下面的拟合只验证代码通路，结论不作数。')
}

// 2) 教师软标签模型 vs 整局胜负对照模型（同初值、同非负约束）
const softTrain: FitSample[] = trainRows.map((row) => ({
    x: row.x,
    y: clampProb(sigmoid(plattWeights[0] + plattWeights[1] * row.q / LEAF_SCALE)),
}))
const outcomeTrain: FitSample[] = trainRows.map((row) => ({ x: row.x, y: row.y }))
const softWeights = fitLogistic(softTrain, { init: [...VALUE_WEIGHTS], nonNegative: NON_NEGATIVE_VALUE_DIMS })
const outcomeWeights = fitLogistic(outcomeTrain, { init: [...VALUE_WEIGHTS], nonNegative: NON_NEGATIVE_VALUE_DIMS })

console.log('holdout（真实整局胜负标签）：')
reportModel('现值 VALUE_WEIGHTS', holdoutRows, [...VALUE_WEIGHTS], holdout)
reportModel('胜负标签对照模型', holdoutRows, outcomeWeights, holdout)
reportModel('教师软标签模型  ', holdoutRows, softWeights, holdout)

const currentLoss = logLoss(holdoutRows, [...VALUE_WEIGHTS])
const outcomeLoss = logLoss(holdoutRows, outcomeWeights)
const softLoss = logLoss(holdoutRows, softWeights)
const gainVsCurrent = (currentLoss - softLoss) / currentLoss
const gainVsOutcome = (outcomeLoss - softLoss) / outcomeLoss
const passed = gainVsCurrent >= GATE && gainVsOutcome >= GATE
console.log(`教师软标签相对现值 ${(gainVsCurrent * 100).toFixed(2)}%，相对胜负对照 ${(gainVsOutcome * 100).toFixed(2)}%` +
    `（门禁 ≥ ${(GATE * 100).toFixed(0)}% 两项都要过）`)
if (smokeGate) {
    console.log('结论：冒烟通路跑通（覆盖了门禁阈值，权重与增益都不作数）。')
} else if (!passed) {
    console.log('结论：未过门 —— VALUE_WEIGHTS 保持现值（不写 ai-value.ts）。')
    process.exit(0)
} else {
    console.log('结论：过门 —— 以下为候选权重，先做 --arena 成对 A/B，再人工改 VALUE_WEIGHTS。')
}
console.log('--- WEIGHTS JSON ---')
console.log(JSON.stringify(softWeights.map((w) => Number(w.toFixed(4)))))
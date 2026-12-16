/**
 * P2b 离线验收：用整局配对胜负标签拟合动作偏好模型，并按整局 5 折留出检验。
 *
 * 门禁（先于结果写定；全过才允许进入决策层 A/B）：
 *   1. 支持度：非平局点 ≥ 20 且 alt_better 点 ≥ 5；
 *   2. 方向准确率：holdout 非平局点 sign(z) == sign(ΔP) ≥ 0.70，且高于「永远选实选」基线；
 *   3. 翻转精度：预测翻转（z>0）的点里，整局标签确实 alt 更好的比例 ≥ 0.60，且预测翻转 ≥ 3；
 *   4. 翻转召回：命中 alt 更好点 / 全部 alt 更好点 ≥ 0.30；
 *   5. 与规则实选一致率：所有可评估点里 z≤0（保持实选）的比例 ≥ 0.80。
 *
 * 模型：候选特征差 x = φ(alt) − φ(chosen)（25 维公开动作特征 + 5 维规则分特征），
 * 岭回归预测 pairedDelta（alt 胜率 − chosen 胜率），λ=1.0，按整局分组 5 折。
 * 只读离线验收，不改生产 AI。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface PointRow {
    id: string
    gameKey: string
    mode: string
    seed: number
    step: number
    chosenKey: string
    altKey: string
    pairedDelta: number
    pairedN: number
    verdict: string
    chosenVec: number[] | null
    altVec: number[] | null
}
interface Dataset {
    schema: string
    featureNames: string[]
    points: PointRow[]
}

const started = Date.now()
const dataPath = arg('data', '../docs/reports/tactical-p2b-preference-dataset.json')!
const outPath = arg('out')
const FOLDS = 5
const LAMBDA = 1.0

const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as Dataset
const featureNames = dataset.featureNames
const dim = featureNames.length
const raw = dataset.points.filter((point) =>
    point.verdict !== 'unknown_skipped' && point.pairedN > 0
    && point.chosenVec !== null && point.altVec !== null
    && point.chosenVec.length === dim && point.altVec.length === dim)
const xs: number[][] = raw.map((point) => point.altVec!.map((v, i) => v - point.chosenVec![i]))
const ys: number[] = raw.map((point) => point.pairedDelta)
const ws: number[] = raw.map((point) => point.pairedN)
const games = [...new Set(raw.map((point) => point.gameKey))].sort()

function solveLinear(a: number[][], b: number[]): number[] {
    const n = b.length
    const m = a.map((row, i) => [...row, b[i]])
    for (let col = 0; col < n; col++) {
        let pivot = col
        for (let row = col + 1; row < n; row++) {
            if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row
        }
        if (Math.abs(m[pivot][col]) < 1e-12) continue
        ;[m[col], m[pivot]] = [m[pivot], m[col]]
        const div = m[col][col]
        for (let j = col; j <= n; j++) m[col][j] /= div
        for (let row = 0; row < n; row++) {
            if (row === col) continue
            const factor = m[row][col]
            if (factor === 0) continue
            for (let j = col; j <= n; j++) m[row][j] -= factor * m[col][j]
        }
    }
    return m.map((row) => row[n])
}

function fitRidge(trainIdx: number[], lambda: number): { mean: number[]; std: number[]; w: number[] } {
    const mean = new Array<number>(dim).fill(0)
    const std = new Array<number>(dim).fill(1)
    for (let d = 0; d < dim; d++) {
        let sum = 0
        let sum2 = 0
        for (const i of trainIdx) { sum += xs[i][d]; sum2 += xs[i][d] * xs[i][d] }
        const n = Math.max(1, trainIdx.length)
        const mu = sum / n
        const variance = Math.max(0, sum2 / n - mu * mu)
        mean[d] = mu
        std[d] = variance > 1e-12 ? Math.sqrt(variance) : 1
    }
    const p = dim + 1 // 最后一维是 bias
    const xtx = Array.from({ length: p }, () => new Array<number>(p).fill(0))
    const xty = new Array<number>(p).fill(0)
    for (const i of trainIdx) {
        const row = xs[i].map((v, d) => (v - mean[d]) / std[d])
        row.push(1)
        const weight = ws[i]
        const y = ys[i]
        for (let a = 0; a < p; a++) {
            xty[a] += weight * row[a] * y
            for (let b = 0; b < p; b++) xtx[a][b] += weight * row[a] * row[b]
        }
    }
    for (let d = 0; d < dim; d++) xtx[d][d] += lambda * Math.max(1, trainIdx.length)
    xtx[dim][dim] += 1e-6
    const w = solveLinear(xtx, xty)
    return { mean, std, w }
}

function predict(z: { mean: number[]; std: number[]; w: number[] }, x: number[]): number {
    let out = z.w[dim]
    for (let d = 0; d < dim; d++) out += z.w[d] * ((x[d] - z.mean[d]) / z.std[d])
    return out
}

interface OofRow {
    id: string
    gameKey: string
    fold: number
    delta: number
    pred: number
    flipped: boolean
}

interface Metrics {
    signAccuracy: number | null; baselineSignAccuracy: number | null; signAgree: number; nonTie: number;
    altBetter: number; chosenBetter: number;
    predictedFlipsOnNonTie: number; correctFlips: number; wrongFlips: number; flipPrecision: number | null;
    flipRecall: number | null; ruleAgreement: number | null; flipsOnTie: number; ties: number;
}

function metricsFor(lambda: number): Metrics {
    const rows: OofRow[] = []
    for (let fold = 0; fold < FOLDS; fold++) {
        const testGames = new Set(games.filter((_, i) => i % FOLDS === fold))
        const trainIdx = raw.map((_, i) => i).filter((i) => !testGames.has(raw[i].gameKey))
        const testIdx = raw.map((_, i) => i).filter((i) => testGames.has(raw[i].gameKey))
        if (trainIdx.length === 0 || testIdx.length === 0) continue
        const model = fitRidge(trainIdx, lambda)
        for (const i of testIdx) {
            const pred = predict(model, xs[i])
            rows.push({ id: raw[i].id, gameKey: raw[i].gameKey, fold, delta: ys[i], pred, flipped: pred > 0 })
        }
    }
    const nonTie = rows.filter((row) => row.delta !== 0)
    const altBetter = nonTie.filter((row) => row.delta > 0)
    const chosenBetter = nonTie.filter((row) => row.delta < 0)
    const signAgree = nonTie.filter((row) => Math.sign(row.pred) === Math.sign(row.delta)).length
    const correctFlips = nonTie.filter((row) => row.flipped && row.delta > 0).length
    const wrongFlips = nonTie.filter((row) => row.flipped && row.delta < 0).length
    const predictedFlipsOnNonTie = correctFlips + wrongFlips
    const ties = rows.filter((row) => row.delta === 0)
    return {
        signAccuracy: nonTie.length > 0 ? signAgree / nonTie.length : null,
        baselineSignAccuracy: nonTie.length > 0 ? chosenBetter.length / nonTie.length : null,
        signAgree, nonTie: nonTie.length,
        altBetter: altBetter.length, chosenBetter: chosenBetter.length,
        predictedFlipsOnNonTie, correctFlips, wrongFlips,
        flipPrecision: predictedFlipsOnNonTie > 0 ? correctFlips / predictedFlipsOnNonTie : null,
        flipRecall: altBetter.length > 0 ? correctFlips / altBetter.length : null,
        ruleAgreement: rows.length > 0 ? rows.filter((row) => !row.flipped).length / rows.length : null,
        flipsOnTie: ties.filter((row) => row.flipped).length,
        ties: ties.length,
    }
}

const mainMetrics = metricsFor(LAMBDA)
const supportOk = mainMetrics.nonTie >= 20 && mainMetrics.altBetter >= 5
const signOk = mainMetrics.signAccuracy !== null && mainMetrics.signAccuracy >= 0.70
    && mainMetrics.baselineSignAccuracy !== null
    && mainMetrics.signAccuracy > mainMetrics.baselineSignAccuracy
const flipPrecisionOk = mainMetrics.predictedFlipsOnNonTie >= 3
    && mainMetrics.flipPrecision !== null && mainMetrics.flipPrecision >= 0.60
const recallOk = mainMetrics.flipRecall !== null && mainMetrics.flipRecall >= 0.30
const agreementOk = mainMetrics.ruleAgreement !== null && mainMetrics.ruleAgreement >= 0.80
const gateChecks = { supportOk, signOk, flipPrecisionOk, recallOk, agreementOk }
const verdict = !supportOk
    ? 'INSUFFICIENT_SUPPORT'
    : (Object.values(gateChecks).every(Boolean) ? 'PASS_TO_DECISION_LAYER_AB' : 'REJECT_NO_GENERALIZING_PREFERENCE')

// 全量系数仅作诊断，不用于验收。
const fullModel = fitRidge(raw.map((_, i) => i), LAMBDA)
const fullWeights = featureNames.map((name, d) => ({ feature: name, weight: Number(fullModel.w[d].toFixed(4)) }))
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))

const lambdaGrid = [0.1, 1.0, 10.0].map((lambda) => ({ lambda, ...metricsFor(lambda) }))
const summary = {
    schema: 'tactical-p2b-offline-check/v1',
    phase: 'P2b',
    description: '用整局配对胜负标签训练动作偏好模型，并按整局 5 折留出检验；不改生产 AI',
    dataPath,
    samples: raw.length,
    games: games.length,
    featureCount: dim,
    featureNames,
    lambda: LAMBDA,
    folds: FOLDS,
    mainMetrics,
    gateChecks,
    verdict,
    lambdaGrid,
    topFullWeights: fullWeights.slice(0, 12),
    nonTieTargets: raw.filter((row) => row.pairedDelta !== 0).map((row) => ({
        id: row.id, chosenKey: row.chosenKey, altKey: row.altKey, pairedDelta: row.pairedDelta,
    })),
    elapsedSec: Math.round((Date.now() - started) / 1000),
}
console.log(`样本=${raw.length} 局数=${games.length} 特征=${dim}`)
console.log(`非平局=${mainMetrics.nonTie} 基线准确率=${mainMetrics.baselineSignAccuracy === null ? 'n/a' : (mainMetrics.baselineSignAccuracy * 100).toFixed(1)}% 模型准确率=${mainMetrics.signAccuracy === null ? 'n/a' : (mainMetrics.signAccuracy * 100).toFixed(1)}%`)
console.log(`预测翻转=${mainMetrics.predictedFlipsOnNonTie} 正确=${mainMetrics.correctFlips} 误翻=${mainMetrics.wrongFlips} 精度=${mainMetrics.flipPrecision === null ? 'n/a' : (mainMetrics.flipPrecision * 100).toFixed(1)}% 召回=${mainMetrics.flipRecall === null ? 'n/a' : (mainMetrics.flipRecall * 100).toFixed(1)}%`)
console.log(`规则一致率=${mainMetrics.ruleAgreement === null ? 'n/a' : (mainMetrics.ruleAgreement * 100).toFixed(1)}% 打平点误翻=${mainMetrics.flipsOnTie}/${mainMetrics.ties}`)
console.log(`门禁=${JSON.stringify(gateChecks)} -> ${verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
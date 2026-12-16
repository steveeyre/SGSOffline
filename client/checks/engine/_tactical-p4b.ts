/**
 * P4b：信念后验的离线 Platt 校准复验（只读报告，不改生产 AI）。
 * 用 seeds 1000-1019 拟合 2 参数缩放 logit(q)=a*logit(p)+b，
 * 在留出 seeds 1020-1039 上比较原始后验与校准后的 Brier / ECE / 对数损失 / 0.5 判定。
 * 门禁：留出集 Brier 与 log-loss 同时下降、ECE 下降且无显著方向恶化，才考虑接入。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}
const rawPath = arg('raw', '../docs/reports/tactical-p4a-belief-raw.json')
const outPath = arg('out', '../docs/reports/tactical-p4b-calibration-check.json')
const trainMaxSeed = Number(arg('train-max-seed', '1019'))
const source = JSON.parse(readFileSync(rawPath, 'utf8')) as {
    observations: Array<{ seed: number; step: number; index: number; kind: string; posterior: number; truth: number }>
}
const all = source.observations
const train = all.filter((o) => o.seed <= trainMaxSeed)
const test = all.filter((o) => o.seed > trainMaxSeed)

const clamp01 = (v: number) => Math.max(1e-6, Math.min(1 - 1e-6, v))
const logit = (p: number) => Math.log(clamp01(p) / (1 - clamp01(p)))
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
const brier = (list: typeof all, fn: (p: number) => number) =>
    list.reduce((s, o) => s + (fn(o.posterior) - o.truth) ** 2, 0) / list.length
const logLoss = (list: typeof all, fn: (p: number) => number) =>
    list.reduce((s, o) => {
        const p = Math.min(1 - 1e-6, Math.max(1e-6, fn(o.posterior)))
        return s - (o.truth ? Math.log(p) : Math.log(1 - p))
    }, 0) / list.length
function ece(list: typeof all, fn: (p: number) => number): number {
    const edges = [0, 0.2, 0.4, 0.6, 0.8, 1.00001]
    let total = 0
    for (let i = 0; i < edges.length - 1; i++) {
        const bucket = list.filter((o) => {
            const p = fn(o.posterior)
            return p >= edges[i] && p < edges[i + 1]
        })
        if (bucket.length === 0) continue
        const pred = bucket.reduce((s, o) => s + fn(o.posterior), 0) / bucket.length
        const actual = bucket.reduce((s, o) => s + o.truth, 0) / bucket.length
        total += (bucket.length / list.length) * Math.abs(pred - actual)
    }
    return total
}

let a = 1, b = 0
const l2 = 0.0005
for (let iter = 0; iter < 6000; iter++) {
    let ga = 0, gb = 0
    for (const o of train) {
        const p = sigmoid(a * logit(o.posterior) + b)
        const err = p - o.truth
        const x = logit(o.posterior)
        ga += err * x
        gb += err
    }
    ga = ga / train.length + l2 * (a - 1)
    gb = gb / train.length + l2 * b
    a -= 0.8 * ga
    b -= 0.8 * gb
}
const calibrated = (p: number) => sigmoid(a * logit(p) + b)

const summary = (list: typeof all) => {
    const flips = list.filter((o) => (o.posterior >= 0.5) !== (calibrated(o.posterior) >= 0.5))
    const flipsToRight = flips.filter((o) => (calibrated(o.posterior) >= 0.5) === (o.truth === 1)).length
    return {
        n: list.length,
        brierIdentity: brier(list, (p) => p),
        brierCalibrated: brier(list, calibrated),
        logLossIdentity: logLoss(list, (p) => p),
        logLossCalibrated: logLoss(list, calibrated),
        eceIdentity: ece(list, (p) => p),
        eceCalibrated: ece(list, calibrated),
        accuracyIdentity: list.filter((o) => (o.posterior >= 0.5) === (o.truth === 1)).length / list.length,
        accuracyCalibrated: list.filter((o) => (calibrated(o.posterior) >= 0.5) === (o.truth === 1)).length / list.length,
        flipsAt05: flips.length,
        flipsCorrect: flipsToRight,
    }
}
const trainResult = summary(train)
const testResult = summary(test)
const passed = testResult.brierCalibrated < testResult.brierIdentity
    && testResult.logLossCalibrated < testResult.logLossIdentity
    && testResult.eceCalibrated < testResult.eceIdentity
const report = {
    schema: 'tactical-p4b-calibration-check/v1',
    phase: 'P4b',
    description: '离线 Platt 校准信念后验；不改生产 AI',
    fit: { a, b, trainSeeds: `${Math.min(...train.map((o) => o.seed))}-${trainMaxSeed}`, testSeeds: `${Math.min(...test.map((o) => o.seed))}-${Math.max(...test.map((o) => o.seed))}` },
    train: trainResult,
    test: testResult,
    verdict: passed ? 'CALIBRATION_IMPROVES_HOLDOUT' : 'CALIBRATION_NOT_PROVEN',
}
console.log(`拟合 a=${a.toFixed(4)} b=${b.toFixed(4)}`)
console.log(`训练 Brier ${trainResult.brierIdentity.toFixed(4)}→${trainResult.brierCalibrated.toFixed(4)} ECE ${trainResult.eceIdentity.toFixed(3)}→${trainResult.eceCalibrated.toFixed(3)}`)
console.log(`留出 Brier ${testResult.brierIdentity.toFixed(4)}→${testResult.brierCalibrated.toFixed(4)} logloss ${testResult.logLossIdentity.toFixed(4)}→${testResult.logLossCalibrated.toFixed(4)} ECE ${testResult.eceIdentity.toFixed(3)}→${testResult.eceCalibrated.toFixed(3)}`)
console.log(`0.5 判定翻转 ${testResult.flipsAt05}（正确 ${testResult.flipsCorrect}） 判定=${report.verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2))
    console.log(`写入 ${outPath}`)
}
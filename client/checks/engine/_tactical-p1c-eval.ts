/**
 * P1c 离线排序校验：只用已冻结的动作级数据集，训练一个线性重排器，并按整局留一验证。
 *
 * 用法（client 目录）：
 *   npm run probe:tactical:p1c:eval -- --data=../docs/reports/tactical-p1c-dataset.json --out=../docs/reports/tactical-p1c-offline-check.json
 *
 * 口径：
 * - 只使用 label=misplay/agree 的决定性决策（inconclusive 不参与训练或评估）。
 * - 每个候选的特征全部来自决策时的公开候选结构：规则分、final、gain、risk、strategic、
 *   是否有详细分项、四类宏线 one-hot、动作大类 one-hot（PASS/杀/装备/其他）。
 * - 训练：组内 softmax（每局决策内对候选归一化），标签为深推教师首选；L2 固定 λ=0.01。
 * - 验证：留一整局（gameKey）不参与训练，在该局上测；21 局各留一次。
 * - 基线：规则实选（等价于 argmax(final ?? score)），在决定性集合上是 92/109。
 * - 不触碰生产出牌逻辑。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import type { CandidateRow, DecisionRow } from './_tactical-p1c'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface Dataset {
    counts: Record<string, number>
    decisions: DecisionRow[]
}

const NUMERIC = ['score', 'final', 'gain', 'risk', 'strategic'] as const
const FEATURES = [
    ...NUMERIC.map((name) => `z_${name}`),
    'has_features',
    'plan_burst', 'plan_value', 'plan_control', 'plan_defense',
    'kind_pass', 'kind_slash', 'kind_equip', 'kind_other',
]

function rawNumeric(candidate: CandidateRow, name: typeof NUMERIC[number]): number {
    if (candidate.key === 'PASS') return 0
    const value = candidate[name]
    return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function rawLabelFeatures(candidate: CandidateRow): number[] {
    const hasFeatures = candidate.gain !== null ? 1 : 0
    const plans = new Set(candidate.plans)
    const kind = candidate.key === 'PASS' ? 'pass'
        : candidate.key === 'slash' ? 'slash'
            : candidate.key.startsWith('equip_') ? 'equip'
                : 'other'
    return [
        hasFeatures,
        plans.has('burst') ? 1 : 0, plans.has('value') ? 1 : 0,
        plans.has('control') ? 1 : 0, plans.has('defense') ? 1 : 0,
        kind === 'pass' ? 1 : 0, kind === 'slash' ? 1 : 0,
        kind === 'equip' ? 1 : 0, kind === 'other' ? 1 : 0,
    ]
}

interface Normalizer {
    mean: number[]
    std: number[]
}

function fitNormalizer(decisions: DecisionRow[]): Normalizer {
    const values = NUMERIC.map((_, dim) => {
        const all: number[] = []
        for (const decision of decisions) {
            for (const candidate of decision.candidates) all.push(rawNumeric(candidate, NUMERIC[dim]))
        }
        const mean = all.reduce((sum, value) => sum + value, 0) / Math.max(1, all.length)
        const variance = all.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, all.length)
        return { mean, std: Math.sqrt(variance) || 1 }
    })
    return { mean: values.map((entry) => entry.mean), std: values.map((entry) => entry.std) }
}

function featurize(candidate: CandidateRow, normalizer: Normalizer): number[] {
    const z = NUMERIC.map((name, dim) => (rawNumeric(candidate, name) - normalizer.mean[dim]) / normalizer.std[dim])
    return [...z, ...rawLabelFeatures(candidate)]
}

function softmax(logits: number[]): number[] {
    const max = Math.max(...logits)
    const exps = logits.map((value) => Math.exp(value - max))
    const sum = exps.reduce((acc, value) => acc + value, 0)
    return exps.map((value) => value / sum)
}

function train(decisions: DecisionRow[], lambda: number, lr: number, iterations: number): { weights: number[]; normalizer: Normalizer } {
    const normalizer = fitNormalizer(decisions)
    const weights = new Array<number>(FEATURES.length).fill(0)
    const prepared = decisions.map((decision) => ({
        features: decision.candidates.map((candidate) => featurize(candidate, normalizer)),
        label: decision.candidates.findIndex((candidate) => candidate.isTeacherBest),
    }))
    for (let iter = 0; iter < iterations; iter++) {
        const grad = new Array<number>(weights.length).fill(0)
        for (const entry of prepared) {
            const logits = entry.features.map((feature) => feature.reduce((sum, value, dim) => sum + value * weights[dim], 0))
            const probs = softmax(logits)
            for (let i = 0; i < entry.features.length; i++) {
                const diff = probs[i] - (i === entry.label ? 1 : 0)
                for (let dim = 0; dim < weights.length; dim++) grad[dim] += diff * entry.features[i][dim]
            }
        }
        for (let dim = 0; dim < weights.length; dim++) {
            grad[dim] = grad[dim] / Math.max(1, prepared.length) + lambda * weights[dim]
            weights[dim] -= lr * grad[dim]
        }
    }
    return { weights, normalizer }
}

function predictTop(decision: DecisionRow, weights: number[], normalizer: Normalizer): number {
    let bestIndex = 0
    let bestLogit = -Infinity
    decision.candidates.forEach((candidate, index) => {
        const feature = featurize(candidate, normalizer)
        const logit = feature.reduce((sum, value, dim) => sum + value * weights[dim], 0)
        if (logit > bestLogit) { bestLogit = logit; bestIndex = index }
    })
    return bestIndex
}

const dataPath = arg('data', '../docs/reports/tactical-p1c-dataset.json')!
const outPath = arg('out', '../docs/reports/tactical-p1c-offline-check.json')!
const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as Dataset
const decisive = dataset.decisions.filter((decision) => decision.label !== 'inconclusive')
const gameKeys = [...new Set(decisive.map((decision) => decision.gameKey))].sort()
const LAMBDA = 0.01
const LR = 0.08
const ITERATIONS = 1200

let baselineCorrect = 0
let modelCorrect = 0
let misplayFixed = 0
let agreeBroken = 0
let misplayTotal = 0
let agreeTotal = 0
const predictions: Array<{ id: string; label: string; chosen: string; teacherBest: string | null; predicted: string; correct: boolean }> = []
const perRun = new Map<string, { total: number; baselineCorrect: number; modelCorrect: number; misplayFixed: number; agreeBroken: number }>()

for (const gameKey of gameKeys) {
    const trainRows = decisive.filter((decision) => decision.gameKey !== gameKey)
    const testRows = decisive.filter((decision) => decision.gameKey === gameKey)
    const { weights, normalizer } = train(trainRows, LAMBDA, LR, ITERATIONS)
    for (const decision of testRows) {
        const ruleIndex = decision.candidates.findIndex((candidate) => candidate.chosen)
        const ruleTop = decision.candidates[ruleIndex]
        const topIndex = predictTop(decision, weights, normalizer)
        const modelTop = decision.candidates[topIndex]
        const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
        const baselineRight = ruleIndex === teacherIndex
        const modelRight = topIndex === teacherIndex
        if (baselineRight) baselineCorrect += 1
        if (modelRight) modelCorrect += 1
        if (decision.label === 'misplay') {
            misplayTotal += 1
            if (modelRight) misplayFixed += 1
        }
        if (decision.label === 'agree') {
            agreeTotal += 1
            if (!modelRight) agreeBroken += 1
        }
        const run = perRun.get(decision.run) ?? { total: 0, baselineCorrect: 0, modelCorrect: 0, misplayFixed: 0, agreeBroken: 0 }
        run.total += 1
        if (baselineRight) run.baselineCorrect += 1
        if (modelRight) run.modelCorrect += 1
        if (decision.label === 'misplay' && modelRight) run.misplayFixed += 1
        if (decision.label === 'agree' && !modelRight) run.agreeBroken += 1
        perRun.set(decision.run, run)
        predictions.push({
            id: decision.id, label: decision.label, chosen: ruleTop.key,
            teacherBest: decision.teacherBest, predicted: modelTop.key, correct: modelRight,
        })
    }
}

const baselineAccuracy = baselineCorrect / Math.max(1, decisive.length)
const cvAccuracy = modelCorrect / Math.max(1, decisive.length)
const delta = cvAccuracy - baselineAccuracy
// 诊断：同一模型在同一批数据上能不能拟合；区分「特征无信号」与「只是泛化差」。
const inSampleModel = train(decisive, LAMBDA, LR, ITERATIONS)
let inSampleCorrect = 0
let inSampleMisplayFixed = 0
for (const decision of decisive) {
    const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
    if (predictTop(decision, inSampleModel.weights, inSampleModel.normalizer) === teacherIndex) {
        inSampleCorrect += 1
        if (decision.label === 'misplay') inSampleMisplayFixed += 1
    }
}
const verdict = cvAccuracy >= baselineAccuracy + 0.03 && misplayFixed >= Math.ceil(misplayTotal / 3)
    ? 'CANDIDATE_FOR_NEXT_STEP'
    : 'REJECT_NO_GENERALIZING_GAIN'
const report = {
    schema: 1,
    phase: 'P1c',
    status: 'completed',
    method: {
        description: '线性分组 softmax 重排器；只用候选自身特征，按整局留一交叉验证。',
        features: FEATURES,
        lambda: LAMBDA, lr: LR, iterations: ITERATIONS,
        decisionRule: '留出局准确率至少 +3pp 且至少纠正 1/3 的错手，才进入下一离线步骤；本批不接入默认策略。',
    },
    dataset: {
        path: dataPath,
        decisions: dataset.decisions.length,
        decisive: decisive.length,
        misplays: misplayTotal,
        agrees: agreeTotal,
        games: gameKeys.length,
    },
    baseline: { rulePickAccuracy: baselineAccuracy, rulePickCorrect: baselineCorrect },
    rerankerCv: {
        scheme: 'leave-one-game-out',
        folds: gameKeys.length,
        correct: modelCorrect,
        total: decisive.length,
        accuracy: cvAccuracy,
        deltaVsBaseline: delta,
        misplayFixed, misplayTotal,
        agreeBroken, agreeTotal,
    },
    perRun: Object.fromEntries(perRun),
    inSample: {
        correct: inSampleCorrect, total: decisive.length,
        accuracy: inSampleCorrect / Math.max(1, decisive.length),
        misplayFixed: inSampleMisplayFixed, misplayTotal,
    },
    verdict,
    boundary: [
        '教师标签是离线深推代理，不是人类专家或整局胜负。',
        '决定性样本只有 109 条、21 局；任何结果都只用于筛选，不足以支持胜率声明。',
        '本批不修改任何生产出牌策略。',
    ],
    predictions,
}
if (outPath) writeFileSync(outPath, `${JSON.stringify(report, null, 1)}\n`)
console.log(JSON.stringify({ dataset: report.dataset, baseline: report.baseline, rerankerCv: report.rerankerCv, verdict: report.verdict, perRun: report.perRun }, null, 2))
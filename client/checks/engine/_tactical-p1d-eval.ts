/**
 * P1d 离线排序校验：比较三组特征（P1c 通用特征 / 新动作条件特征 / 两者合并），
 * 仍按整局留一交叉验证，固定超参，不接入默认 AI。
 *
 * 用法（client 目录）：
 *   npm run probe:tactical:p1d:eval -- --data=../docs/reports/tactical-p1d-dataset.json --out=../docs/reports/tactical-p1d-offline-check.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import type { CandidateRow } from './_tactical-p1c'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface CandidateRowP1d extends CandidateRow {
    action: Record<string, number>
}
interface DecisionRowP1d {
    id: string
    run: string
    mode: string
    side: string | null
    seed: number
    step: number
    gameKey: string
    label: 'misplay' | 'agree' | 'inconclusive'
    chosen: string
    teacherBest: string | null
    candidates: CandidateRowP1d[]
}
interface Dataset {
    counts: Record<string, number>
    actionFeatures: string[]
    decisions: DecisionRowP1d[]
}

const dataPath = arg('data', '../docs/reports/tactical-p1d-dataset.json')!
const outPath = arg('out', '../docs/reports/tactical-p1d-offline-check.json')!
const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as Dataset
const ACTION = dataset.actionFeatures
const NUMERIC = ['score', 'final', 'gain', 'risk', 'strategic'] as const
const GENERIC_FEATURES = [
    ...NUMERIC.map((name) => `z_${name}`),
    'has_features',
    'plan_burst', 'plan_value', 'plan_control', 'plan_defense',
    'kind_pass', 'kind_slash', 'kind_equip', 'kind_other',
]
const ACTION_FEATURES = ACTION.map((name) => `z_${name}`)
type Variant = 'generic' | 'action' | 'full'
const VARIANTS: Variant[] = ['generic', 'action', 'full']
const FEATURES_OF: Record<Variant, string[]> = {
    generic: GENERIC_FEATURES,
    action: ACTION_FEATURES,
    full: [...GENERIC_FEATURES, ...ACTION_FEATURES],
}

const LAMBDA = 0.01
const LR = 0.08
const ITERATIONS = 1200

function rawNumeric(candidate: CandidateRowP1d, name: typeof NUMERIC[number]): number {
    if (candidate.key === 'PASS') return 0
    const value = candidate[name]
    return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function rawGeneric(candidate: CandidateRowP1d): number[] {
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

function rawAction(candidate: CandidateRowP1d): number[] {
    return ACTION.map((name) => {
        const value = candidate.action?.[name]
        return typeof value === 'number' && Number.isFinite(value) ? value : 0
    })
}

interface Normalizer { mean: number[]; std: number[] }

function fitNormalizer(rows: number[][]): Normalizer {
    const dims = rows[0]?.length ?? 0
    const mean: number[] = []
    const std: number[] = []
    for (let dim = 0; dim < dims; dim++) {
        const values = rows.map((row) => row[dim])
        const m = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
        const variance = values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length)
        mean.push(m)
        std.push(Math.sqrt(variance) || 1)
    }
    return { mean, std }
}

function standardize(values: number[], normalizer: Normalizer): number[] {
    return values.map((value, dim) => (value - normalizer.mean[dim]) / normalizer.std[dim])
}

interface PreparedNormalizers { numeric: Normalizer; action: Normalizer }

function fitAll(decisions: DecisionRowP1d[]): PreparedNormalizers {
    const numericRows: number[][] = []
    const actionRows: number[][] = []
    for (const decision of decisions) {
        for (const candidate of decision.candidates) {
            numericRows.push(NUMERIC.map((name) => rawNumeric(candidate, name)))
            actionRows.push(rawAction(candidate))
        }
    }
    return { numeric: fitNormalizer(numericRows), action: fitNormalizer(actionRows) }
}

function featurize(candidate: CandidateRowP1d, variant: Variant, normalizers: PreparedNormalizers): number[] {
    const generic = () => {
        const z = NUMERIC.map((name, dim) => (rawNumeric(candidate, name) - normalizers.numeric.mean[dim]) / normalizers.numeric.std[dim])
        return [...z, ...rawGeneric(candidate)]
    }
    const action = () => standardize(rawAction(candidate), normalizers.action)
    if (variant === 'generic') return generic()
    if (variant === 'action') return action()
    return [...generic(), ...action()]
}

function softmax(logits: number[]): number[] {
    const max = Math.max(...logits)
    const exps = logits.map((value) => Math.exp(value - max))
    const sum = exps.reduce((acc, value) => acc + value, 0)
    return exps.map((value) => value / sum)
}

interface TrainedModel { variant: Variant; weights: number[]; normalizers: PreparedNormalizers }

function train(decisions: DecisionRowP1d[], variant: Variant): TrainedModel {
    const normalizers = fitAll(decisions)
    const weights = new Array<number>(FEATURES_OF[variant].length).fill(0)
    const prepared = decisions.map((decision) => ({
        features: decision.candidates.map((candidate) => featurize(candidate, variant, normalizers)),
        label: decision.candidates.findIndex((candidate) => candidate.isTeacherBest),
    }))
    for (let iter = 0; iter < ITERATIONS; iter++) {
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
            grad[dim] = grad[dim] / Math.max(1, prepared.length) + LAMBDA * weights[dim]
            weights[dim] -= LR * grad[dim]
        }
    }
    return { variant, weights, normalizers }
}

function predictTop(decision: DecisionRowP1d, model: TrainedModel): number {
    let bestIndex = 0
    let bestLogit = -Infinity
    decision.candidates.forEach((candidate, index) => {
        const feature = featurize(candidate, model.variant, model.normalizers)
        const logit = feature.reduce((sum, value, dim) => sum + value * model.weights[dim], 0)
        if (logit > bestLogit) { bestLogit = logit; bestIndex = index }
    })
    return bestIndex
}

const decisive = dataset.decisions.filter((decision) => decision.label !== 'inconclusive')
const gameKeys = [...new Set(decisive.map((decision) => decision.gameKey))].sort()
const misplayTotal = decisive.filter((decision) => decision.label === 'misplay').length
const agreeTotal = decisive.filter((decision) => decision.label === 'agree').length

interface ScoreSummary {
    correct: number
    total: number
    accuracy: number
    deltaVsBaseline: number
    misplayFixed: number
    misplayTotal: number
    agreeBroken: number
    agreeTotal: number
}
interface RunSummary { total: number; baselineCorrect: number; modelCorrect: number; misplayFixed: number; agreeBroken: number }
interface VariantResult {
    features: string[]
    featureCount: number
    cv: ScoreSummary
    perRun: Record<string, RunSummary>
    inSample: { correct: number; total: number; accuracy: number; misplayFixed: number; misplayTotal: number }
    passesGate: boolean
    predictions: Array<{ id: string; label: string; chosen: string; teacherBest: string | null; predicted: string; correct: boolean }>
}

let baselineCorrect = 0
for (const decision of decisive) {
    const ruleIndex = decision.candidates.findIndex((candidate) => candidate.chosen)
    const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
    if (ruleIndex === teacherIndex) baselineCorrect += 1
}
const baselineAccuracy = baselineCorrect / Math.max(1, decisive.length)

const results: Record<Variant, VariantResult> = {} as Record<Variant, VariantResult>
for (const variant of VARIANTS) {
    let correct = 0
    let misplayFixed = 0
    let agreeBroken = 0
    const perRunMap = new Map<string, RunSummary>()
    const predictions: VariantResult['predictions'] = []
    for (const gameKey of gameKeys) {
        const trainRows = decisive.filter((decision) => decision.gameKey !== gameKey)
        const testRows = decisive.filter((decision) => decision.gameKey === gameKey)
        const model = train(trainRows, variant)
        for (const decision of testRows) {
            const ruleIndex = decision.candidates.findIndex((candidate) => candidate.chosen)
            const topIndex = predictTop(decision, model)
            const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
            const baselineRight = ruleIndex === teacherIndex
            const modelRight = topIndex === teacherIndex
            if (modelRight) correct += 1
            if (decision.label === 'misplay' && modelRight) misplayFixed += 1
            if (decision.label === 'agree' && !modelRight) agreeBroken += 1
            const run = perRunMap.get(decision.run) ?? { total: 0, baselineCorrect: 0, modelCorrect: 0, misplayFixed: 0, agreeBroken: 0 }
            run.total += 1
            if (baselineRight) run.baselineCorrect += 1
            if (modelRight) run.modelCorrect += 1
            if (decision.label === 'misplay' && modelRight) run.misplayFixed += 1
            if (decision.label === 'agree' && !modelRight) run.agreeBroken += 1
            perRunMap.set(decision.run, run)
            predictions.push({
                id: decision.id, label: decision.label,
                chosen: decision.candidates[ruleIndex]?.key ?? decision.chosen,
                teacherBest: decision.teacherBest,
                predicted: decision.candidates[topIndex].key, correct: modelRight,
            })
        }
    }
    const inSampleModel = train(decisive, variant)
    let inSampleCorrect = 0
    let inSampleMisplayFixed = 0
    for (const decision of decisive) {
        const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
        if (predictTop(decision, inSampleModel) === teacherIndex) {
            inSampleCorrect += 1
            if (decision.label === 'misplay') inSampleMisplayFixed += 1
        }
    }
    const cvAccuracy = correct / Math.max(1, decisive.length)
    results[variant] = {
        features: FEATURES_OF[variant],
        featureCount: FEATURES_OF[variant].length,
        cv: {
            correct, total: decisive.length, accuracy: cvAccuracy,
            deltaVsBaseline: cvAccuracy - baselineAccuracy,
            misplayFixed, misplayTotal, agreeBroken, agreeTotal,
        },
        perRun: Object.fromEntries(perRunMap),
        inSample: {
            correct: inSampleCorrect, total: decisive.length,
            accuracy: inSampleCorrect / Math.max(1, decisive.length),
            misplayFixed: inSampleMisplayFixed, misplayTotal,
        },
        passesGate: cvAccuracy >= baselineAccuracy + 0.03 && misplayFixed >= Math.ceil(misplayTotal / 3),
        predictions,
    }
}

const passing = VARIANTS.filter((variant) => results[variant].passesGate)
const verdict = passing.length > 0 ? 'CANDIDATE_FOR_NEXT_STEP' : 'REJECT_NO_GENERALIZING_GAIN'
const report = {
    schema: 1,
    phase: 'P1d',
    status: 'completed',
    method: {
        description: '线性分组 softmax 重排器；对比通用特征、公开信息动作条件特征及合并特征；按整局留一交叉验证。',
        variants: {
            generic: 'P1c 的 14 维通用特征（规则分/final/gain/risk/strategic、分项存在、宏线 one-hot、动作大类 one-hot）',
            action: 'P1d 公开信息一步动作效果特征（标准化后进入）',
            full: 'generic + action',
        },
        lambda: LAMBDA, lr: LR, iterations: ITERATIONS,
        decisionRule: '留出局准确率至少 +3pp 且至少纠正 1/3 的错手，才进入下一步；本批不接入默认策略。',
        fixedHyperparameters: '三组特征共用同一组冻结超参，未在验证集上调整。',
    },
    dataset: {
        path: dataPath,
        decisions: dataset.decisions.length,
        decisive: decisive.length,
        misplays: misplayTotal,
        agrees: agreeTotal,
        games: gameKeys.length,
        actionFeatureModes: ACTION,
        snapshotGap: '3 个决策点（p1b-pair:9403 两步、p1b-ddz-landlord:9504 一步）回放时位于无快照分支，9 个候选的动作条件特征全零；其余 345 个决策点完整。',
    },
    baseline: { rulePickAccuracy: baselineAccuracy, rulePickCorrect: baselineCorrect, total: decisive.length },
    models: results,
    verdict,
    passingVariants: passing,
    boundary: [
        '教师标签是离线深推代理，不是人类专家或整局胜负。',
        '决定性样本 187 条、41 局；结果为离线筛选口径，不支持胜率声明。',
        '动作条件特征只使用出牌前公开局面与动作本身，不读取敌方手牌身份；不使用模拟后验成功率。',
        '本批不修改任何生产出牌策略。',
    ],
}
if (outPath) writeFileSync(outPath, `${JSON.stringify(report, null, 1)}\n`)
console.log(JSON.stringify({
    dataset: report.dataset,
    baseline: report.baseline,
    summary: Object.fromEntries(VARIANTS.map((variant) => [variant, {
        cv: results[variant].cv, inSample: results[variant].inSample, passesGate: results[variant].passesGate,
    }])),
    verdict,
}, null, 2))
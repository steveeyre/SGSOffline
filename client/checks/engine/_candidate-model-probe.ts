/**
 * 候选级/动作级训练信号探针：用冻结决策基准（decision-bench-v2）的逐候选推演均值做标签，
 * 5 折按局（seed%5）交叉验证，比较「规则分」与「规则分 + 6 维动作特征 + 动作类别」的小线性排序模型。
 *
 * 用法（client/ 下）：
 *   node scripts/run-engine-checks.mjs checks/engine/_candidate-model-probe.ts
 *   ... --states=.batch/decision-bench-v2.jsonl --baseline=.batch/decision-bench-v2-baseline.json
 */
import { readFileSync } from 'node:fs'
import '../../src/engine/local-ai'
import '../../src/engine/game-actions/index'
import { initGameActions } from '../../src/engine/game-actions/lifecycle'
import { actionFeaturesOf, actionSnapshot } from '../../src/engine/ai-value'
import { applyPlayAction, cloneGameState } from '../../src/engine/ai-sim'
import type { PlayAction } from '../../src/engine/ai-sim'

initGameActions()

interface BenchStateLine {
    id: string
    seed: number
    step: number
    activeIndex: number
    state: Parameters<typeof cloneGameState>[0]
    candidates: Array<{ key: string; act: PlayAction; ruleScore: number; chosen?: boolean }>
}
interface BaselinePoint {
    id: string
    seed: number
    step: number
    chosen: string | null
    candidates: Array<{ key: string; chosen: boolean; mean: number | null }>
}
interface BaselineFile { results: BaselinePoint[] }

const argv = process.argv.slice(2)
const argOf = (name: string, fallback: string): string => {
    const hit = argv.filter((item) => item.startsWith(`--${name}=`)).map((item) => item.slice(name.length + 3)).pop()
    return hit ?? fallback
}
const statesPath = argOf('states', '.batch/decision-bench-v2.jsonl')
const baselinePath = argOf('baseline', '.batch/decision-bench-v2-baseline.json')
const folds = Number(argOf('folds', '5'))

const states = new Map<string, BenchStateLine>()
for (const line of readFileSync(statesPath, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const parsed = JSON.parse(line) as BenchStateLine
    if (parsed.id) states.set(parsed.id, parsed)
}
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as BaselineFile

const CATEGORIES = ['slash', 'dismantle', 'steal', 'draw', 'equip', 'heal', 'skill', 'other'] as const
function categoryOf(key: string): string {
    const bare = key.replace(/^current:/, '')
    if (bare.startsWith('skill:')) return 'skill'
    if (bare.startsWith('equip_')) return 'equip'
    if (bare === 'slash') return 'slash'
    if (bare === 'dismantle') return 'dismantle'
    if (bare === 'steal') return 'steal'
    if (bare === 'draw_two') return 'draw'
    if (bare === 'peach' || bare === 'heal') return 'heal'
    return 'other'
}

interface Row {
    seed: number
    pointId: string
    key: string
    ruleScore: number
    mean: number
    x: number[]
}

const rows: Row[] = []
let applied = 0
let actionFailed = 0
for (const point of baseline.results) {
    const bench = states.get(point.id)
    if (!bench || bench.state === null) continue
    const playerId = bench.state.generals[bench.activeIndex]?.playerId
    if (!playerId) continue
    const candidateByKey = new Map(bench.candidates.map((c) => [c.key, c]))
    let count = 0
    for (const stat of point.candidates) {
        if (stat.mean === null || !Number.isFinite(stat.mean)) continue
        const rawKey = stat.key.replace(/^current:/, '')
        const snapCandidate = candidateByKey.get(stat.key) ?? candidateByKey.get(rawKey)
        if (!snapCandidate) continue
        const state = cloneGameState(bench.state)
        if (!state) continue
        const before = actionSnapshot(state)
        const ok = applyPlayAction(state, playerId, snapCandidate.act)
        if (!ok) { actionFailed++; continue }
        applied++
        const after = actionSnapshot(state)
        const actionFeatures = actionFeaturesOf(before, after, bench.activeIndex, snapCandidate.act.targetIndices ?? [])
        const category = categoryOf(stat.key)
        const oneHot = CATEGORIES.map((name) => (name === category ? 1 : 0))
        rows.push({
            seed: point.seed, pointId: point.id, key: stat.key,
            ruleScore: snapCandidate.ruleScore, mean: stat.mean,
            x: [snapCandidate.ruleScore / 100, ...actionFeatures, ...oneHot],
        })
        count++
    }
    if (count < 2) rows.splice(rows.length - count, count)
}

const points = [...new Set(rows.map((r) => r.pointId))]
const pointSeed = new Map(points.map((id) => [id, rows.find((r) => r.pointId === id)!.seed]))
const dim = rows[0]?.x.length ?? 0

function fit(trainPoints: Set<string>, lambda: number): { w: number[]; mean: number[]; std: number[] } {
    const trainRows = rows.filter((r) => trainPoints.has(r.pointId))
    const mean = new Array<number>(dim).fill(0)
    const std = new Array<number>(dim).fill(0)
    for (const row of trainRows) row.x.forEach((v, i) => { mean[i] += v / trainRows.length })
    for (const row of trainRows) row.x.forEach((v, i) => { std[i] += (v - mean[i]) ** 2 / trainRows.length })
    for (let i = 0; i < dim; i++) std[i] = Math.sqrt(std[i]) || 1
    const norm = (x: readonly number[]) => x.map((v, i) => (v - mean[i]) / std[i])
    const byPoint = new Map<string, Row[]>()
    for (const row of trainRows) {
        const list = byPoint.get(row.pointId) ?? []
        list.push(row)
        byPoint.set(row.pointId, list)
    }
    const pairs: Array<{ d: number[]; y: number }> = []
    for (const list of byPoint.values()) {
        for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) {
            if (i === j || Math.abs(list[i].mean - list[j].mean) < 1) continue
            const a = norm(list[i].x); const b = norm(list[j].x)
            pairs.push({ d: a.map((v, k) => v - b[k]), y: list[i].mean > list[j].mean ? 1 : 0 })
        }
    }
    const w = new Array<number>(dim).fill(0)
    for (let epoch = 0; epoch < 300; epoch++) {
        const grad = new Array<number>(dim).fill(0)
        for (const { d, y } of pairs) {
            let z = 0
            for (let i = 0; i < dim; i++) z += w[i] * d[i]
            const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))))
            for (let i = 0; i < dim; i++) grad[i] += (p - y) * d[i]
        }
        for (let i = 0; i < dim; i++) w[i] -= 0.08 * (grad[i] / Math.max(1, pairs.length) + lambda * w[i])
    }
    return { w, mean, std }
}

interface Metric { mean: number; best: number; regret: number; top1: number; total: number; changed: number }
function evalFold(testPoints: string[], model?: { w: number[]; mean: number[]; std: number[] }): Metric {
    let sum = 0; let bestSum = 0; let regret = 0; let top1 = 0; let total = 0; let changed = 0
    for (const id of testPoints) {
        const list = rows.filter((r) => r.pointId === id)
        if (list.length < 2) continue
        const best = list.reduce((a, b) => (b.mean > a.mean ? b : a))
        const rule = list.reduce((a, b) => (b.ruleScore > a.ruleScore ? b : a))
        let chosen = rule
        if (model) {
            const score = (row: Row) => row.x.reduce((s, v, i) => s + model.w[i] * ((v - model.mean[i]) / model.std[i]), 0)
            chosen = list.reduce((a, b) => (score(b) > score(a) ? b : a))
        }
        if (chosen.key !== rule.key) changed++
        sum += chosen.mean; bestSum += best.mean; regret += best.mean - chosen.mean
        if (chosen.key === best.key) top1++
        total++
    }
    return { mean: sum / Math.max(1, total), best: bestSum / Math.max(1, total), regret: regret / Math.max(1, total), top1, total, changed }
}
function merge(metrics: Metric[]): Metric {
    const total = metrics.reduce((s, m) => s + m.total, 0)
    const weighted = (pick: (m: Metric) => number) => metrics.reduce((s, m) => s + pick(m) * m.total, 0) / Math.max(1, total)
    return {
        mean: weighted((m) => m.mean), best: weighted((m) => m.best), regret: weighted((m) => m.regret),
        top1: metrics.reduce((s, m) => s + m.top1, 0), total,
        changed: metrics.reduce((s, m) => s + m.changed, 0),
    }
}

const ruleMetrics: Metric[] = []
const modelMetrics = new Map<number, Metric[]>()
const lambdas = [0.001, 0.01, 0.1, 1, 10]
for (const lambda of lambdas) modelMetrics.set(lambda, [])
for (let fold = 0; fold < folds; fold++) {
    const test = points.filter((id) => pointSeed.get(id)! % folds === fold)
    const train = new Set(points.filter((id) => pointSeed.get(id)! % folds !== fold))
    ruleMetrics.push(evalFold(test))
    for (const lambda of lambdas) modelMetrics.get(lambda)!.push(evalFold(test, fit(train, lambda)))
}
const ruleAll = merge(ruleMetrics)
console.log(`points=${points.length} rows=${rows.length} applied=${applied} actionFailed=${actionFailed} folds=${folds}`)
console.log(`ruleScore: mean=${ruleAll.mean.toFixed(2)} best=${ruleAll.best.toFixed(2)} regret=${ruleAll.regret.toFixed(2)} top1=${ruleAll.top1}/${ruleAll.total}`)
for (const lambda of lambdas) {
    const m = merge(modelMetrics.get(lambda)!)
    console.log(`model λ=${String(lambda).padEnd(5)}: mean=${m.mean.toFixed(2)} regret=${m.regret.toFixed(2)} top1=${m.top1}/${m.total} changed=${m.changed}`)
}

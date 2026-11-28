/**
 * 阶段 C：从自对弈轨迹蒸馏线性价值先验。
 *
 * 采集每个出牌决策前的公开局面特征，标签是该决策方最终是否获胜，
 * 用逻辑回归（固定种子的 SGD）拟合权重，打印可直接粘回 ai-value.ts 的 JSON。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_value-train.ts [局数]
 */
import { Faction } from 'sgsoffline-shared'
import { VALUE_FEATURES } from '../../src/engine/ai-value'
import { runSelfPlayGame } from '../../src/engine/selfplay'

const games = Number(process.argv[2] ?? 200)
const FEATURE_COUNT = VALUE_FEATURES.length

type Sample = { x: number[]; y: number }

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z))
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 4294967296
    }
}

function collectSamples(count: number): Sample[] {
    const samples: Sample[] = []
    let skipped = 0
    let decisions = 0
    for (let i = 0; i < count; i++) {
        const seed = 5000 + i
        const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
        const records: Array<{ x: number[]; faction?: Faction }> = []
        const result = runSelfPlayGame(seed, humanFaction, {
            maxSteps: 60000,
            onDecision: (trace) => {
                if (trace.play && trace.prior) {
                    records.push({ x: trace.prior, faction: trace.faction })
                }
            },
        })
        if (!result.ok || !result.winner) {
            skipped++
            continue
        }
        for (const record of records) {
            if (!record.faction) continue
            samples.push({ x: record.x, y: record.faction === result.winner ? 1 : 0 })
            decisions++
        }
        if ((i + 1) % 20 === 0) {
            console.log(`自对弈 ${i + 1}/${count} 局，样本 ${decisions}，跳过 ${skipped}`)
        }
    }
    console.log(`采集完成：${samples.length} 个样本，跳过 ${skipped} 局`)
    return samples
}

function train(samples: Sample[]): number[] {
    const weights = new Array<number>(FEATURE_COUNT).fill(0)
    const rand = makeRandom(20261115)
    const order = samples.map((_, index) => index)
    const epochs = 30
    const l2 = 0.001
    let learningRate = 0.1
    for (let epoch = 0; epoch < epochs; epoch++) {
        for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1))
            const tmp = order[i]
            order[i] = order[j]
            order[j] = tmp
        }
        let loss = 0
        for (const index of order) {
            const sample = samples[index]
            let z = 0
            for (let k = 0; k < FEATURE_COUNT; k++) z += weights[k] * sample.x[k]
            const p = sigmoid(z)
            const error = p - sample.y
            loss -= sample.y * Math.log(Math.max(p, 1e-9))
                + (1 - sample.y) * Math.log(Math.max(1 - p, 1e-9))
            for (let k = 0; k < FEATURE_COUNT; k++) {
                const penalty = k === 0 ? 0 : l2 * weights[k]
                weights[k] -= learningRate * (error * sample.x[k] + penalty)
                // 领域约束：这些差分特征「越大越好」，负权重只会把先验带偏
                //（如训练出「主帅血越多越容易输」的伪相关），投影回非负象限。
                if (k >= 1 && k <= 6 && weights[k] < 0) weights[k] = 0
            }
        }
        learningRate *= 0.92
        if (epoch % 5 === 4) {
            console.log(`epoch ${epoch + 1}: 平均 logloss ${(loss / Math.max(1, samples.length)).toFixed(4)}`)
        }
    }
    return weights
}

function report(samples: Sample[], weights: number[]): void {
    let correct = 0
    let brier = 0
    const means = new Array<number>(FEATURE_COUNT).fill(0)
    for (const sample of samples) {
        let z = 0
        for (let k = 0; k < FEATURE_COUNT; k++) {
            z += weights[k] * sample.x[k]
            means[k] += sample.x[k]
        }
        const p = sigmoid(z)
        if ((p >= 0.5 ? 1 : 0) === sample.y) correct++
        brier += (p - sample.y) ** 2
    }
    console.log(`准确率 ${(correct / samples.length * 100).toFixed(2)}%，Brier ${(brier / samples.length).toFixed(4)}`)
    console.log('特征均值：' + VALUE_FEATURES.map((name, k) =>
        `${name}=${(means[k] / samples.length).toFixed(3)}`).join(' '))
    console.log('--- WEIGHTS JSON ---')
    console.log(JSON.stringify(weights.map((w) => Number(w.toFixed(4)))))
}

const samples = collectSamples(games)
if (samples.length === 0) {
    console.error('没有可用样本')
    process.exit(1)
}
const weights = train(samples)
report(samples, weights)

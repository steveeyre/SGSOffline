/**
 * 价值先验权重的离线校准（P1-5 尾项）。
 *
 * 目的不是「自动改权重」，而是把重拟合变成可复现的流程：
 *   1. 用自对弈采样 (valueFeatures, 该局是否胜)；
 *   2. 按种子奇偶切 train / holdout，避免同一局既训练又验收；
 *   3. 在 train 上拟合 logistic，在 holdout 上对比「现权重 / 新权重」的对数损失；
 *   4. 只有 holdout 明显更优且样本量够，才打印「建议改写」，否则打印「保持现值」。
 *
 * 脚本不写回源码：改数值是人工决定，这里只给证据。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_value-calibrate.ts --games 12
 */
import { Faction } from 'sgsoffline-shared'
import { VALUE_FEATURES, VALUE_WEIGHTS, valueFeatures } from '../../src/engine/ai-value'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'

const argv = process.argv.slice(2)
const gamesArg = argv.indexOf('--games')
const GAMES = gamesArg >= 0 ? Math.max(1, Number(argv[gamesArg + 1]) || 12) : 12
const FAST = argv.includes('--fast')

if (FAST) {
    // 与 selfplay:bug / arena 同一套开关：完整搜索单局数十秒起，采样凑不够样本量
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    const errors = loadPatchBank({
        warm: { id: 'calibrate-fast', rules: [], experiments },
        cool: { id: 'calibrate-fast', rules: [], experiments },
    })
    if (errors.length > 0) {
        console.error('快速模式补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
}

/** 每局最多采这么多检查点，均匀取；太多会让同一局主导损失 */
const MAX_PER_GAME = 40
const SAMPLE_EVERY_N_STEPS = 8
/** holdout 至少这么多条才谈得上「更优」 */
const MIN_HOLDOUT = 60
/** holdout 对数损失要降这么多才算值得改写 */
const RELATIVE_GAIN = 0.02

interface Sample {
    x: number[]
    y: number
    seed: number
}

const samples: Sample[] = []

for (let i = 0; i < GAMES; i++) {
    const seed = 2000 + i
    const kept: number[][] = []
    let steps = 0
    let result: ReturnType<typeof runSelfPlayGame>
    try {
        result = runSelfPlayGame(seed, Faction.WARM, {
            maxSteps: 8000,
            onSnapshot: (state) => {
                steps += 1
                if (kept.length >= MAX_PER_GAME) return
                if (steps % SAMPLE_EVERY_N_STEPS !== 0) return
                const x = valueFeatures(state, Faction.WARM)
                if (x.length === VALUE_FEATURES.length && x.every((v) => Number.isFinite(v))) kept.push(x)
            },
        })
    } catch (err) {
        console.log(`seed ${seed} 异常：${(err as Error).message}`)
        continue
    }
    if (!result.ok || !result.winner) {
        console.log(`seed ${seed} 未分胜负，丢弃`)
        continue
    }
    const y = result.winner === Faction.WARM ? 1 : 0
    for (const x of kept) samples.push({ x, y, seed })
    console.log(`seed ${seed} ${result.winner === Faction.WARM ? 'warm' : 'cool'} 采样 ${kept.length}（步数 ${result.steps}）`)
}

const train = samples.filter((s) => s.seed % 2 === 0)
const holdout = samples.filter((s) => s.seed % 2 === 1)

const dot = (w: number[], x: number[]): number => {
    let sum = 0
    for (let i = 0; i < x.length; i++) sum += (w[i] ?? 0) * x[i]
    return sum
}
const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z))
const logLoss = (data: Sample[], w: number[]): number => {
    if (data.length === 0) return Number.NaN
    let sum = 0
    for (const s of data) {
        const p = Math.min(1 - 1e-6, Math.max(1e-6, sigmoid(dot(w, s.x))))
        sum += s.y === 1 ? -Math.log(p) : -Math.log(1 - p)
    }
    return sum / data.length
}
const accuracy = (data: Sample[], w: number[]): number => {
    if (data.length === 0) return Number.NaN
    let hit = 0
    for (const s of data) {
        const p = sigmoid(dot(w, s.x))
        if ((p >= 0.5 ? 1 : 0) === s.y) hit += 1
    }
    return hit / data.length
}

/** logistic 回归：全批量梯度下降 + 轻微 L2，初值取现权重，避免跑到另一个盆地 */
function fit(data: Sample[], init: number[]): number[] {
    const w = [...init]
    const lr = 0.5
    const l2 = 1e-3
    // 领域约束：这些差分特征语义上「越大越好」，负权重只会把先验带偏
    //（2026-12-08 未加约束时拟合出「主帅有甲更容易输」，被 `己方装备优势抬高胜率` 断言抓出来）
    const nonNegative = new Set([
        'alive_diff', 'hp_diff', 'commander_hp_diff', 'hand_diff', 'equip_diff', 'delayed_diff',
        'hp_ratio_diff', 'low_hp_diff', 'commander_armor',
    ])
    const constrained = VALUE_FEATURES.map((name) => nonNegative.has(name))
    for (let epoch = 0; epoch < 1200; epoch++) {
        const grad = new Array(w.length).fill(0)
        for (const s of data) {
            const err = sigmoid(dot(w, s.x)) - s.y
            for (let i = 0; i < w.length; i++) grad[i] += err * s.x[i]
        }
        for (let i = 0; i < w.length; i++) {
            grad[i] = grad[i] / Math.max(1, data.length) + l2 * w[i]
            w[i] -= lr * grad[i]
            if (constrained[i] && w[i] < 0) w[i] = 0
        }
    }
    return w
}

const fmt = (n: number): string => (Number.isFinite(n) ? n.toFixed(4) : 'NaN')

console.log('')
console.log(`样本：train ${train.length} / holdout ${holdout.length}（共 ${samples.length}，${GAMES} 局）`)
if (train.length === 0 || holdout.length < MIN_HOLDOUT) {
    console.log(`结论：样本不足（holdout 需 ≥ ${MIN_HOLDOUT}），保持现值。加大 --games 再试。`)
    process.exit(0)
}

const baseRate = train.reduce((s, x) => s + x.y, 0) / train.length
const constantLoss = logLoss(holdout, [Math.log(baseRate / (1 - baseRate)), ...new Array(VALUE_WEIGHTS.length - 1).fill(0)])
const currentLoss = logLoss(holdout, [...VALUE_WEIGHTS])
const currentAcc = accuracy(holdout, [...VALUE_WEIGHTS])
const fitted = fit(train, [...VALUE_WEIGHTS])
const fittedLoss = logLoss(holdout, fitted)
const fittedAcc = accuracy(holdout, fitted)

console.log('特征        ' + VALUE_FEATURES.map((f) => f.padEnd(18)).join(''))
console.log('现值        ' + VALUE_WEIGHTS.map((w) => fmt(w).padEnd(18)).join(''))
console.log('拟合        ' + fitted.map((w) => fmt(w).padEnd(18)).join(''))
console.log('')
console.log(`常数基线    holdout log-loss ${fmt(constantLoss)}`)
console.log(`现权重      holdout log-loss ${fmt(currentLoss)}  准确率 ${fmt(currentAcc)}`)
console.log(`拟合权重    holdout log-loss ${fmt(fittedLoss)}  准确率 ${fmt(fittedAcc)}`)
console.log(`相对变化    ${fmt((fittedLoss - currentLoss) / currentLoss * 100)}%`)

const gain = (currentLoss - fittedLoss) / currentLoss
if (gain >= RELATIVE_GAIN) {
    console.log('结论：拟合权重在留出集上更优，可以考虑改写 VALUE_WEIGHTS（需人工确认后再改）。')
} else {
    console.log(`结论：留出集改善 ${fmt(gain * 100)}% 未达 ${fmt(RELATIVE_GAIN * 100)}%，保持现值。`)
}

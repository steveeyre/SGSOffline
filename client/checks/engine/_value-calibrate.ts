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
import { readFileSync, writeFileSync } from 'node:fs'
import { Faction } from 'sgsoffline-shared'
import { NON_NEGATIVE_VALUE_DIMS, VALUE_FEATURES, VALUE_WEIGHTS, valueFeatures } from '../../src/engine/ai-value'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { accuracy, fitLogistic, logLoss, splitByGame } from './value-fit'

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

/**
 * 按**对局**切分，并按胜负分层（见 `value-fit.ts` 的 `splitByGame`）。
 *
 * 原来按种子奇偶切，实测同一批种子出现「train 暖方 33.3% / holdout 63.4%」的 30pp 偏差：
 * 拟合先去追「暖方大概会输」这个基准率，到 holdout 上整片翻车（−41.9%）。
 * 快照标签是整局共享的，有效样本量等于局数，任何与胜负相关的切分都会把基准率搬到对面去。
 */
const { train, holdout } = splitByGame(samples)

const dot = (w: number[], x: number[]): number => {
    let sum = 0
    for (let i = 0; i < x.length; i++) sum += (w[i] ?? 0) * x[i]
    return sum
}
const fmt = (n: number): string => (Number.isFinite(n) ? n.toFixed(4) : 'NaN')

console.log('')
console.log(`样本：train ${train.length} / holdout ${holdout.length}（共 ${samples.length}，${GAMES} 局）`)
// 标签是「这一局暖方是否赢」，同一局的所有快照共享一个标签——有效样本量是**局数**而不是快照数。
// 奇偶切分若与胜负相关，拟合会去追种子规律而不是局面规律，所以两个子集的基准率必须一起看。
const rateOf = (group: Sample[]): string =>
    group.length === 0 ? '-' : `${(group.reduce((s, x) => s + x.y, 0) / group.length * 100).toFixed(1)}%`
console.log(`暖方胜率：train ${rateOf(train)} / holdout ${rateOf(holdout)}（游戏数 train ${new Set(train.map((s) => s.seed)).size} / holdout ${new Set(holdout.map((s) => s.seed)).size}）`)
if (train.length === 0 || holdout.length < MIN_HOLDOUT) {
    console.log(`结论：样本不足（holdout 需 ≥ ${MIN_HOLDOUT}），保持现值。加大 --games 再试。`)
    process.exit(0)
}

const baseRate = train.reduce((s, x) => s + x.y, 0) / train.length
const constantLoss = logLoss(holdout, [Math.log(baseRate / (1 - baseRate)), ...new Array(VALUE_WEIGHTS.length - 1).fill(0)])
const currentLoss = logLoss(holdout, [...VALUE_WEIGHTS])
const currentAcc = accuracy(holdout, [...VALUE_WEIGHTS])

/**
 * 按**局**做配对自助法：同一局的快照高度相关，按快照重采样会把置信区间算得过窄。
 * 40 局实测同一份候选在两次独立采样里的结论能反号（+3.7% / −3.3%），
 * 所以判定必须带区间：只有「改善 ≥ 门槛 且 区间不跨 0」才算过。
 */
function pairedGainByGame(
    data: readonly Sample[],
    weights: number[],
    rounds = 400,
): { gain: number; low: number; high: number } {
    const byGame = new Map<number, Sample[]>()
    for (const s of data) {
        const rows = byGame.get(s.seed) ?? []
        rows.push(s)
        byGame.set(s.seed, rows)
    }
    const groups = [...byGame.values()]
    const lossOf = (rows: Sample[], w: number[]): number => logLoss(rows, w)
    const base = groups.map((rows) => lossOf(rows, [...VALUE_WEIGHTS]))
    const cand = groups.map((rows) => lossOf(rows, weights))
    const totalBase = base.reduce((a, b) => a + b, 0)
    const totalCand = cand.reduce((a, b) => a + b, 0)
    const gain = (totalBase - totalCand) / Math.max(1e-9, totalBase)
    // 固定种子的伪随机，保证同一份数据两次跑出同一个区间
    let state = 20261211
    const rand = (): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff
        return state / 0x7fffffff
    }
    const gains: number[] = []
    for (let round = 0; round < rounds; round++) {
        let sumBase = 0
        let sumCand = 0
        for (let i = 0; i < groups.length; i++) {
            const pick = Math.floor(rand() * groups.length)
            sumBase += base[pick]
            sumCand += cand[pick]
        }
        gains.push((sumBase - sumCand) / Math.max(1e-9, sumBase))
    }
    gains.sort((a, b) => a - b)
    return {
        gain,
        low: gains[Math.floor(rounds * 0.025)],
        high: gains[Math.min(rounds - 1, Math.floor(rounds * 0.975))],
    }
}

const fitted = fitLogistic(train, {
    init: [...VALUE_WEIGHTS],
    nonNegative: NON_NEGATIVE_VALUE_DIMS,
})
const fittedLoss = logLoss(holdout, fitted)
const fittedAcc = accuracy(holdout, fitted)
const fittedPaired = pairedGainByGame(holdout, fitted)

console.log('特征        ' + VALUE_FEATURES.map((f) => f.padEnd(18)).join(''))
console.log('现值        ' + VALUE_WEIGHTS.map((w) => fmt(w).padEnd(18)).join(''))
console.log('拟合        ' + fitted.map((w) => fmt(w).padEnd(18)).join(''))
console.log('')
console.log(`常数基线    holdout log-loss ${fmt(constantLoss)}`)
console.log(`现权重      holdout log-loss ${fmt(currentLoss)}  准确率 ${fmt(currentAcc)}`)
console.log(`拟合权重    holdout log-loss ${fmt(fittedLoss)}  准确率 ${fmt(fittedAcc)}`)
console.log(`相对变化    ${fmt((fittedLoss - currentLoss) / currentLoss * 100)}%（95%CI ${fmt(fittedPaired.low * 100)}%～${fmt(fittedPaired.high * 100)}%）`)

const gain = fittedPaired.gain
if (gain >= RELATIVE_GAIN && fittedPaired.low > 0) {
    console.log('结论：拟合权重在留出集上更优且区间不跨 0，可以作为候选（需人工确认后再改）。')
} else {
    console.log(`结论：留出集改善 ${fmt(gain * 100)}% 未达 ${fmt(RELATIVE_GAIN * 100)}% 或区间跨 0，保持现值。`)
}

const emitFittedArg = argv.find((x) => x.startsWith('--emit-fitted='))
if (emitFittedArg) {
    const emitPath = emitFittedArg.slice('--emit-fitted='.length)
    writeFileSync(emitPath, JSON.stringify(fitted.map((w) => Number(w.toFixed(6))), null, 2))
    console.log(`拟合权重已写入 ${emitPath}`)
}

// --platt [--emit=<file>]：只重标定「温度 + 截距」两个参数（Platt scaling），不动 12 维方向。
// 这是回灌守门里唯一「便宜且可能真的变强」的候选来源：现权重是拟合出来的，概率刻度未必对，
// 而 value_prior 的比较用的是概率差——刻度错了，边长 0.002 的换手阈值就失去意义。
// 候选仍写成 12 维向量（截距落在 bias 维），所以能直接喂 `_value-promote.ts`。
if (argv.includes('--platt')) {
    const zs = train.map((s) => dot([...VALUE_WEIGHTS], s.x))
    const lossAt = (k: number, b: number): number => {
        let sum = 0
        for (let i = 0; i < zs.length; i++) {
            const p = Math.min(1 - 1e-9, Math.max(1e-9, 1 / (1 + Math.exp(-(k * zs[i] + b)))))
            sum += train[i].y === 1 ? -Math.log(p) : -Math.log(1 - p)
        }
        return sum / Math.max(1, zs.length)
    }
    let best = { k: 1, b: 0, loss: lossAt(1, 0) }
    for (let pass = 0; pass < 3; pass++) {
        const step = [0.1, 0.02, 0.005][pass]
        const span = [1.0, 0.12, 0.03][pass]
        for (let k = Math.max(0.05, best.k - span); k <= best.k + span; k += step) {
            for (let b = best.b - span; b <= best.b + span; b += step) {
                const loss = lossAt(k, b)
                if (loss < best.loss) best = { k, b, loss }
            }
        }
    }
    const plattWeights = VALUE_WEIGHTS.map((w, i) => (i === 0 ? best.k * w + best.b : best.k * w))
    const plattLoss = logLoss(holdout, plattWeights)
    const platt = pairedGainByGame(holdout, plattWeights)
    console.log('')
    console.log(`Platt 重标定 温度 ${fmt(best.k)}  截距 ${fmt(best.b)}（train log-loss ${fmt(best.loss)}）`)
    console.log(`重标定权重  holdout log-loss ${fmt(plattLoss)}  准确率 ${fmt(accuracy(holdout, plattWeights))}`)
    console.log(`重标定相对变化 ${fmt(platt.gain * 100)}%（95%CI ${fmt(platt.low * 100)}%～${fmt(platt.high * 100)}%，门槛 ${fmt(RELATIVE_GAIN * 100)}%）`)
    const emitArg = argv.find((x) => x.startsWith('--emit='))
    if (emitArg) {
        const emitPath = emitArg.slice('--emit='.length)
        writeFileSync(emitPath, JSON.stringify(plattWeights.map((w) => Number(w.toFixed(6))), null, 2))
        console.log(`候选权重已写入 ${emitPath}`)
    }
    console.log(platt.gain >= RELATIVE_GAIN && platt.low > 0
        ? '重标定验收：PASS（留出集改善达标且区间不跨 0，可作为候选进成对 A/B）'
        : '重标定验收：REJECT（改善没到门槛，或区间跨 0——40 局的分辨率不够）')
}

// --weights=<file>：验收一份**已有的**候选权重（P6 回灌守门的第一段，见 _value-promote.ts）。
// 与上面的「拟合」不同，这里不训练，只在同一批 holdout 上比「现行 vs 候选」的对数损失。
const weightsArg = argv.findIndex((x) => x === '--weights' || x.startsWith('--weights='))
if (weightsArg >= 0) {
    const token = argv[weightsArg]
    const path = token.includes('=') ? token.slice(token.indexOf('=') + 1) : argv[weightsArg + 1]
    const raw = JSON.parse(readFileSync(path, 'utf8')) as number[] | { weights?: number[] }
    const candidate = Array.isArray(raw) ? raw : raw.weights
    if (!Array.isArray(candidate) || candidate.length !== VALUE_WEIGHTS.length) {
        console.log(`候选验收：维度不符（需 ${VALUE_WEIGHTS.length} 维），判 REJECT。`)
        process.exit(2)
    }
    const candidateLoss = logLoss(holdout, candidate)
    const paired = pairedGainByGame(holdout, candidate)
    console.log('')
    console.log(`候选权重    holdout log-loss ${fmt(candidateLoss)}  准确率 ${fmt(accuracy(holdout, candidate))}`)
    console.log(`候选相对变化 ${fmt(paired.gain * 100)}%（95%CI ${fmt(paired.low * 100)}%～${fmt(paired.high * 100)}%，门槛 ${fmt(RELATIVE_GAIN * 100)}%）`)
    console.log(paired.gain >= RELATIVE_GAIN && paired.low > 0
        ? '候选验收：PASS（留出集改善达标且区间不跨 0，进入成对 A/B）'
        : '候选验收：REJECT（留出集没改善或区间跨 0，不铺竞技场样本）')
}

/**
 * 探针：在已采好的 300 局快速自对弈快照上比较
 *   1) 现权重线性模型（VALUE_WEIGHTS）
 *   2) 重拟合线性模型
 *   3) 小型 MLP（可选交互特征）
 * 的留出集 log-loss / AUC / 配对自助法增益。
 *
 * 不接生产；只读 `.batch/value-struct-samples.json`。
 */
import { readFileSync } from 'node:fs'
import { VALUE_WEIGHTS } from '../../src/engine/ai-value'
import { accuracy, fitLogistic, logLoss, splitByGame } from './value-fit'

const path = process.argv.find((x) => x.startsWith('--data='))?.slice(7) ?? '.batch/value-struct-samples.json'
const data = JSON.parse(readFileSync(path, 'utf8')) as {
    baseDim: number
    nonNeg: number[]
    samples: Array<{ x: number[]; y: number; seed: number }>
}

type Row = { x: number[]; y: number; seed: number }
const baseRows: Row[] = data.samples.map((s) => ({ x: s.x.slice(0, data.baseDim), y: s.y, seed: s.seed }))
const fullRows: Row[] = data.samples.map((s) => ({ x: s.x, y: s.y, seed: s.seed }))

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
const dot = (w: number[], x: number[]) => {
    let s = 0
    for (let i = 0; i < x.length; i++) s += w[i] * x[i]
    return s
}
function auc(rows: Row[], pick: (r: Row) => number): number {
    const pos = rows.filter((r) => r.y === 1).map(pick)
    const neg = rows.filter((r) => r.y === 0).map(pick)
    let wins = 0
    for (const a of pos) for (const b of neg) wins += a > b ? 1 : a < b ? 0 : 0.5
    return wins / Math.max(1, pos.length * neg.length)
}
function pairedGain(holdout: Row[], baseZ: number[], candZ: number[]): { gain: number; low: number; high: number } {
    const byGame = new Map<number, number[]>()
    holdout.forEach((r, i) => {
        const list = byGame.get(r.seed) ?? []
        list.push(i)
        byGame.set(r.seed, list)
    })
    const groups = [...byGame.values()]
    const loss = (idx: number[], z: number[]) => idx.reduce((s, i) => {
        const p = Math.min(1 - 1e-9, Math.max(1e-9, sigmoid(z[i])))
        return s - (holdout[i].y ? Math.log(p) : Math.log(1 - p))
    }, 0)
    const base = groups.map((g) => loss(g, baseZ))
    const cand = groups.map((g) => loss(g, candZ))
    const tb = base.reduce((a, b) => a + b, 0)
    const tc = cand.reduce((a, b) => a + b, 0)
    const gain = (tb - tc) / Math.max(1e-9, tb)
    let st = 20261231
    const rand = () => { st = (st * 1103515245 + 12345) & 0x7fffffff; return st / 0x7fffffff }
    const gains: number[] = []
    for (let round = 0; round < 400; round++) {
        let sb = 0, sc = 0
        for (let i = 0; i < groups.length; i++) {
            const pick = Math.floor(rand() * groups.length)
            sb += base[pick]; sc += cand[pick]
        }
        gains.push((sb - sc) / Math.max(1e-9, sb))
    }
    gains.sort((a, b) => a - b)
    return { gain, low: gains[10], high: gains[389] }
}
function standardize(train: Row[], test: Row[]): { train: Row[]; test: Row[] } {
    const dim = train[0].x.length
    const mean = new Array<number>(dim).fill(0)
    const variance = new Array<number>(dim).fill(0)
    for (const r of train) for (let i = 0; i < dim; i++) mean[i] += r.x[i]
    for (let i = 0; i < dim; i++) mean[i] /= Math.max(1, train.length)
    for (const r of train) for (let i = 0; i < dim; i++) variance[i] += (r.x[i] - mean[i]) ** 2
    for (let i = 0; i < dim; i++) variance[i] = Math.sqrt(variance[i] / Math.max(1, train.length)) || 1
    const map = (rows: Row[]) => rows.map((r) => ({
        ...r,
        x: r.x.map((v, i) => Math.max(-4, Math.min(4, (v - mean[i]) / variance[i]))),
    }))
    return { train: map(train), test: map(test) }
}

interface Config { hidden: number; epochs: number; lr: number; l2: number; activation: 'tanh' | 'relu' }
function trainMlp(train: Row[], cfg: Config, seed = 1234): { predict: (x: number[]) => number; params: number } {
    const dim = train[0].x.length
    const h = cfg.hidden
    let st = seed
    const rand = () => { st = (st * 1103515245 + 12345) & 0x7fffffff; return st / 0x7fffffff * 2 - 1 }
    const w1 = Array.from({ length: h }, () => Array.from({ length: dim }, () => rand() * Math.sqrt(2 / dim)))
    const b1 = new Array<number>(h).fill(0)
    const w2 = Array.from({ length: h }, () => rand() * Math.sqrt(1 / h))
    let b2 = 0
    // Adam state
    const params: Array<{ v: number; g: number; m: number }> = []
    const addParam = (value: number) => { const p = { v: value, g: 0, m: 0 }; params.push(p); return p }
    const pW1 = w1.map((row) => row.map(addParam))
    const pB1 = b1.map(addParam)
    const pW2 = w2.map(addParam)
    const pB2 = addParam(b2)
    const flat = [pW1, pB1, pW2, pB2]
    const all = [...pW1.flat(), ...pB1, ...pW2, pB2]
    const beta1 = 0.9, beta2 = 0.999, eps = 1e-8
    let step = 0
    const act = cfg.activation === 'tanh' ? Math.tanh : (v: number) => Math.max(0, v)
    const forward = (x: number[]) => {
        const hidden = new Array<number>(h)
        for (let j = 0; j < h; j++) {
            let z = pB1[j].v
            for (let i = 0; i < dim; i++) z += pW1[j][i].v * x[i]
            hidden[j] = act(z)
        }
        let z = pB2.v
        for (let j = 0; j < h; j++) z += pW2[j].v * hidden[j]
        return { hidden, z }
    }
    const batch = 64
    const indices = train.map((_, i) => i)
    for (let epoch = 0; epoch < cfg.epochs; epoch++) {
        for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor((rand() + 1) / 2 * (i + 1))
            ;[indices[i], indices[j]] = [indices[j], indices[i]]
        }
        for (let start = 0; start < indices.length; start += batch) {
            const part = indices.slice(start, start + batch)
            const gradW1 = pW1.map((row) => row.map(() => 0))
            const gradB1 = new Array<number>(h).fill(0)
            const gradW2 = new Array<number>(h).fill(0)
            let gradB2 = 0
            for (const idx of part) {
                const r = train[idx]
                const f = forward(r.x)
                const p = sigmoid(f.z)
                const dz = p - r.y
                gradB2 += dz
                for (let j = 0; j < h; j++) {
                    gradW2[j] += dz * f.hidden[j]
                    const dh = dz * pW2[j].v * (cfg.activation === 'tanh' ? 1 - f.hidden[j] ** 2 : (f.hidden[j] > 0 ? 1 : 0))
                    gradB1[j] += dh
                    for (let i = 0; i < dim; i++) gradW1[j][i] += dh * r.x[i]
                }
            }
            const inv = 1 / Math.max(1, part.length)
            step++
            const update = (p: { v: number; g: number; m: number }, g: number) => {
                p.g = beta1 * p.g + (1 - beta1) * g
                p.m = beta2 * p.m + (1 - beta2) * g * g
                const mh = p.g / (1 - Math.pow(beta1, step))
                const vh = p.m / (1 - Math.pow(beta2, step))
                p.v -= cfg.lr * mh / (Math.sqrt(vh) + eps)
            }
            for (let j = 0; j < h; j++) {
                for (let i = 0; i < dim; i++) update(pW1[j][i], gradW1[j][i] * inv + cfg.l2 * pW1[j][i].v)
                update(pB1[j], gradB1[j] * inv)
                update(pW2[j], gradW2[j] * inv + cfg.l2 * pW2[j].v)
            }
            update(pB2, gradB2 * inv)
        }
    }
    const predict = (x: number[]) => sigmoid(forward(x).z)
    return { predict, params: all.length }
}

function withWeights(weights: readonly number[], dim: number): number[] {
    return Array.from({ length: dim }, (_, i) => weights[i] ?? 0)
}

function evalRows(name: string, rows: Row[], cfg: Config, useExtra: boolean) {
    const { train, holdout } = splitByGame(rows)
    const std = standardize(train, holdout)
    const mlp = trainMlp(std.train, cfg)
    const mlpZ = std.test.map((r) => {
        const p = mlp.predict(r.x)
        return Math.log(p / (1 - p))
    })
    const currentZ = holdout.map((r) => dot(withWeights(VALUE_WEIGHTS, r.x.length), r.x))
    const mlpLoss = holdout.reduce((s, r, i) => {
        const p = sigmoid(mlpZ[i])
        return s - (r.y ? Math.log(Math.max(1e-9, p)) : Math.log(Math.max(1e-9, 1 - p)))
    }, 0) / holdout.length
    const mlpAuc = auc(holdout, (r) => {
        const i = holdout.indexOf(r)
        return sigmoid(mlpZ[i])
    })
    const gain = pairedGain(holdout, currentZ, mlpZ)
    console.log(`${name.padEnd(28)} dim=${rows[0].x.length} h=${cfg.hidden} ep=${cfg.epochs} lr=${cfg.lr} l2=${cfg.l2} ${cfg.activation} | holdout ll=${mlpLoss.toFixed(4)} auc=${mlpAuc.toFixed(3)} gain=${(gain.gain * 100).toFixed(2)}% CI[${(gain.low * 100).toFixed(2)},${(gain.high * 100).toFixed(2)}] params=${mlp.params}`)
}

console.log(`rows=${data.samples.length} baseDim=${data.baseDim}`)
for (const [label, rows] of [['base', baseRows], ['base+extra', fullRows]] as const) {
    const { train, holdout } = splitByGame(rows)
    const fitted = fitLogistic(train, { init: withWeights(VALUE_WEIGHTS, rows[0].x.length), nonNegative: data.nonNeg.filter((i) => i < rows[0].x.length) })
    const currentZ = holdout.map((r) => dot(withWeights(VALUE_WEIGHTS, r.x.length), r.x))
    const fittedZ = holdout.map((r) => dot(fitted, r.x))
    const g = pairedGain(holdout, currentZ, fittedZ)
    console.log(`${label} linear refit`.padEnd(28) + ` holdout ll=${logLoss(holdout, fitted).toFixed(4)} acc=${(accuracy(holdout, fitted) * 100).toFixed(1)}% currentAuc=${auc(holdout, (r) => dot(withWeights(VALUE_WEIGHTS, r.x.length), r.x)).toFixed(3)} fittedAuc=${auc(holdout, (r) => dot(fitted, r.x)).toFixed(3)} gain=${(g.gain * 100).toFixed(2)}% CI[${(g.low * 100).toFixed(2)},${(g.high * 100).toFixed(2)}]`)
}
// 先试几个小配置；强正则 + 少轮次防止 300 局样本过拟合
evalRows('mlp base 16 tanh reg', baseRows, { hidden: 16, epochs: 5, lr: 0.003, l2: 0.01, activation: 'tanh' }, false)
evalRows('mlp base 16 tanh reg2', baseRows, { hidden: 16, epochs: 12, lr: 0.003, l2: 0.02, activation: 'tanh' }, false)
evalRows('mlp base 8 tanh reg', baseRows, { hidden: 8, epochs: 8, lr: 0.003, l2: 0.01, activation: 'tanh' }, false)
evalRows('mlp full 16 tanh reg', fullRows, { hidden: 16, epochs: 5, lr: 0.003, l2: 0.01, activation: 'tanh' }, true)
evalRows('mlp full 16 tanh reg2', fullRows, { hidden: 16, epochs: 12, lr: 0.003, l2: 0.02, activation: 'tanh' }, true)

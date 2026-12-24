/**
 * 浅层梯度提升树（GBDT）价值拟合器：只用于离线对照，不回写决策权重。
 *
 * 目的：线性模型只能给特征加一个固定斜率；若胜负与特征（如血量差、主帅血量、威胁差）
 * 之间存在阈值/交互，非线性模型在 holdout 上的 log-loss 会明显下降。
 * 这里用最朴素实现（回归树拟合负梯度、深度 2–3、按分位数选切点），
 * 不依赖第三方库，训练/推理都在纯函数里完成，便于 `_value-checks.ts` 断言。
 */
import type { FitSample } from './value-fit'

interface TreeNode {
    /** 叶子：预测值；内部节点：切分特征与阈值 */
    value?: number
    feature?: number
    threshold?: number
    left?: TreeNode
    right?: TreeNode
}

export interface GbdtOptions {
    trees?: number
    depth?: number
    learningRate?: number
    minLeaf?: number
    /** 每个特征取多少个分位切点（越小越快） */
    thresholds?: number
    /** 线性基线 logit 作为初始偏移；给了就从「线性模型的残差」开始提升 */
    initLogits?: readonly number[]
}

export interface GbdtModel {
    baseLogit: number
    usesInit: boolean
    learningRate: number
    trees: TreeNode[]
    featureGains: number[]
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z))
const clampProb = (p: number): number => Math.min(1 - 1e-9, Math.max(1e-9, p))

function logitOf(rate: number): number {
    const p = clampProb(rate)
    return Math.log(p / (1 - p))
}

function buildThresholds(samples: readonly FitSample[], featureCount: number, count: number): number[][] {
    const out: number[][] = Array.from({ length: featureCount }, () => [])
    for (let f = 0; f < featureCount; f++) {
        const values = samples.map((sample) => sample.x[f] ?? 0).sort((a, b) => a - b)
        const uniq: number[] = []
        for (const value of values) if (uniq.length === 0 || value !== uniq[uniq.length - 1]) uniq.push(value)
        if (uniq.length < 2) continue
        for (let k = 1; k <= count; k++) {
            const idx = Math.min(uniq.length - 1, Math.floor((uniq.length - 1) * k / (count + 1)))
            const value = uniq[idx]
            if (out[f][out[f].length - 1] !== value) out[f].push(value)
        }
    }
    return out
}

function meanOf(residuals: readonly number[], indices: readonly number[]): number {
    if (indices.length === 0) return 0
    let sum = 0
    for (const i of indices) sum += residuals[i]
    return sum / indices.length
}

function fitNode(
    samples: readonly FitSample[],
    residuals: readonly number[],
    indices: readonly number[],
    thresholds: readonly (readonly number[])[],
    depth: number,
    minLeaf: number,
    gains: number[],
): TreeNode {
    const value = meanOf(residuals, indices)
    if (depth <= 0 || indices.length < minLeaf * 2) return { value }
    let bestGain = 0
    let bestFeature = -1
    let bestThreshold = 0
    const parentSum = indices.reduce((sum, i) => sum + residuals[i], 0)
    const parentSq = parentSum * parentSum / indices.length
    for (let f = 0; f < thresholds.length; f++) {
        for (const threshold of thresholds[f]) {
            let leftSum = 0
            let rightSum = 0
            let leftCount = 0
            let rightCount = 0
            for (const i of indices) {
                const x = samples[i].x[f] ?? 0
                if (x <= threshold) { leftSum += residuals[i]; leftCount++ }
                else { rightSum += residuals[i]; rightCount++ }
            }
            if (leftCount < minLeaf || rightCount < minLeaf) continue
            const gain = leftSum * leftSum / leftCount + rightSum * rightSum / rightCount - parentSq
            if (gain > bestGain) {
                bestGain = gain
                bestFeature = f
                bestThreshold = threshold
            }
        }
    }
    if (bestFeature < 0) return { value }
    gains[bestFeature] += bestGain
    const left: number[] = []
    const right: number[] = []
    for (const i of indices) {
        if ((samples[i].x[bestFeature] ?? 0) <= bestThreshold) left.push(i)
        else right.push(i)
    }
    return {
        feature: bestFeature,
        threshold: bestThreshold,
        left: fitNode(samples, residuals, left, thresholds, depth - 1, minLeaf, gains),
        right: fitNode(samples, residuals, right, thresholds, depth - 1, minLeaf, gains),
    }
}

function predictNode(node: TreeNode, x: readonly number[]): number {
    let current = node
    while (current.value === undefined && current.feature !== undefined && current.threshold !== undefined) {
        current = (x[current.feature] ?? 0) <= current.threshold ? current.left! : current.right!
    }
    return current.value ?? 0
}

export function fitGbdt(samples: readonly FitSample[], options: GbdtOptions = {}): GbdtModel {
    const treeCount = options.trees ?? 48
    const depth = options.depth ?? 3
    const learningRate = options.learningRate ?? 0.08
    const minLeaf = options.minLeaf ?? 40
    const thresholdCount = options.thresholds ?? 6
    const featureCount = samples[0]?.x.length ?? 0
    const baseRate = samples.reduce((sum, sample) => sum + sample.y, 0) / Math.max(1, samples.length)
    const initLogits = options.initLogits
    const baseLogit = initLogits ? 0 : logitOf(baseRate)
    const thresholds = buildThresholds(samples, featureCount, thresholdCount)
    const featureGains = new Array<number>(featureCount).fill(0)
    const trees: TreeNode[] = []
    const offsets = initLogits ?? new Array<number>(samples.length).fill(0)
    const corrections = new Array<number>(samples.length).fill(0)
    const predictions = samples.map((_, i) => sigmoid(baseLogit + offsets[i]))
    const allIndices = samples.map((_, i) => i)
    for (let t = 0; t < treeCount; t++) {
        const residuals = samples.map((sample, i) => sample.y - predictions[i])
        const tree = fitNode(samples, residuals, allIndices, thresholds, depth, minLeaf, featureGains)
        trees.push(tree)
        for (let i = 0; i < samples.length; i++) {
            corrections[i] += learningRate * predictNode(tree, samples[i].x)
            predictions[i] = sigmoid(baseLogit + offsets[i] + corrections[i])
        }
    }
    return { baseLogit, usesInit: !!initLogits, learningRate, trees, featureGains }
}

export function predictGbdt(model: GbdtModel, x: readonly number[], initialLogit = 0): number {
    let z = model.baseLogit + (model.usesInit ? initialLogit : 0)
    for (const tree of model.trees) z += model.learningRate * predictNode(tree, x)
    return sigmoid(z)
}
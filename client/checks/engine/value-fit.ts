/**
 * 价值先验的拟合器只放这一份。
 *
 * 12-08 那版是 `lr=0.5`、1200 轮的裸全批量 GD：特征在 [−1,1]、权重到 2.3，
 * 步长一大就来回震荡——从现权重（holdout 0.5325）出发拟合，出来的是 0.9582，
 * 比初值差一倍。于是「拟合不如现值」变成了优化器故障，而不是特征没有信息量。
 *
 * 现在的做法是回溯线搜索：每一步都要求训练集 log-loss 真的下降，接受不了就缩短步长，
 * 因此拟合结果**不可能**比初值差。这样 holdout 上「拟合 vs 现值」才是对特征的判断。
 * 领域非负约束（差分特征越大越好）仍在，只作用在调用方指出的下标上。
 */
export type FitSample = { x: number[]; y: number }

export interface FitOptions {
    /** 初值：缺省全 0；给现权重时不至于跑到别的盆地 */
    init?: number[]
    /** 必须非负的维度下标（首项 bias 不在其中） */
    nonNegative?: Iterable<number>
    /** 轻微 L2，压制共线性下的爆炸 */
    l2?: number
    maxRounds?: number
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z))

/**
 * 按**对局**切 train / holdout，并按胜负分层。
 *
 * 为什么不能按种子奇偶切：快照标签「这局暖方是否赢」是整局共享的，有效样本量等于局数；
 * 一旦切分与胜负相关，拟合先去追基准率，holdout 上整片翻车。实测奇偶切分出现
 * train 暖方 33.3% / holdout 63.4% 的 30pp 偏差，重拟合结果 −41.9%（假负结论）。
 * 现在同一胜负的局按种子排序后交替分配，两侧基准率天然对齐。
 */
export function splitByGame<T extends FitSample & { seed: number }>(
    samples: readonly T[],
): { train: T[]; holdout: T[] } {
    const bySeed = new Map<number, T[]>()
    for (const s of samples) {
        const rows = bySeed.get(s.seed) ?? []
        rows.push(s)
        bySeed.set(s.seed, rows)
    }
    const trainGames = new Set<number>()
    const holdoutGames = new Set<number>()
    for (const y of [0, 1]) {
        const bucket = [...bySeed.entries()]
            .filter(([, rows]) => rows[0].y === y)
            .map(([seed]) => seed)
            .sort((a, b) => a - b)
        bucket.forEach((seed, i) => (i % 2 === 0 ? trainGames : holdoutGames).add(seed))
    }
    return {
        train: samples.filter((s) => trainGames.has(s.seed)),
        holdout: samples.filter((s) => holdoutGames.has(s.seed)),
    }
}

function dot(weights: number[], x: number[]): number {
    let sum = 0
    for (let i = 0; i < x.length; i++) sum += (weights[i] ?? 0) * x[i]
    return sum
}

/**
 * 平均 log-loss。
 * `y` 允许是 [0,1] 的软标签（教师 Q 校准后的伪概率），按交叉熵 `-(y·log p + (1−y)·log(1−p))`；
 * `y∈{0,1}` 时与旧的二值写法逐位一致。数据为空时返回 NaN。
 */
export function logLoss(data: readonly FitSample[], weights: number[]): number {
    if (data.length === 0) return Number.NaN
    let sum = 0
    for (const sample of data) {
        const p = Math.min(1 - 1e-9, Math.max(1e-9, sigmoid(dot(weights, sample.x))))
        sum += -(sample.y * Math.log(p) + (1 - sample.y) * Math.log(1 - p))
    }
    return sum / data.length
}

/** 准确率（阈值 0.5；软标签按 y≥0.5 折成 1）；数据为空时返回 NaN */
export function accuracy(data: readonly FitSample[], weights: number[]): number {
    if (data.length === 0) return Number.NaN
    let hit = 0
    for (const sample of data) {
        if ((sigmoid(dot(weights, sample.x)) >= 0.5 ? 1 : 0) === (sample.y >= 0.5 ? 1 : 0)) hit += 1
    }
    return hit / data.length
}

export function fitLogistic(data: readonly FitSample[], options: FitOptions = {}): number[] {
    const dim = data[0]?.x.length ?? options.init?.length ?? 0
    const weights = options.init ? [...options.init] : new Array<number>(dim).fill(0)
    if (weights.length !== dim) {
        throw new Error(`拟合维度不一致：初值 ${weights.length} 维，样本 ${dim} 维`)
    }
    const constrained = new Set(options.nonNegative ?? [])
    const l2 = options.l2 ?? 1e-3
    const maxRounds = options.maxRounds ?? 400
    const gradOf = (current: number[]): number[] => {
        const grad = new Array<number>(dim).fill(0)
        for (const sample of data) {
            const error = sigmoid(dot(current, sample.x)) - sample.y
            for (let i = 0; i < dim; i++) grad[i] += error * sample.x[i]
        }
        for (let i = 0; i < dim; i++) {
            grad[i] = grad[i] / Math.max(1, data.length) + l2 * current[i]
        }
        return grad
    }
    let current = logLoss(data, weights)
    for (let round = 0; round < maxRounds; round++) {
        const grad = gradOf(weights)
        let step = 2
        let improved = false
        for (let attempt = 0; attempt < 24; attempt++) {
            const candidate = weights.map((value, i) => {
                const next = value - step * grad[i]
                return constrained.has(i) ? Math.max(0, next) : next
            })
            const loss = logLoss(data, candidate)
            if (loss < current - 1e-9) {
                for (let i = 0; i < dim; i++) weights[i] = candidate[i]
                current = loss
                improved = true
                break
            }
            step /= 2
        }
        if (!improved) break
    }
    return weights
}

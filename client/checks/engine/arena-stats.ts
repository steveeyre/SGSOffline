/**
 * 竞技场统计与合并的唯一口径（纯函数）。
 *
 * 为什么单独拆出来：`--jobs` 并行跑批时，多个子进程各写一份 `swing.json`，
 * 合并必须与单进程跑出来的数字**逐位一致**——否则「并行只是快一点」就变成「并行换了把尺子」。
 * 合并逻辑、p 值、Elo、Wilson 区间都放在这里，单进程与并行共用同一份实现。
 */

export function twoSidedP(z: number): number {
    const x = Math.abs(z) / Math.SQRT2
    const t = 1 / (1 + 0.3275911 * x)
    const poly = ((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592
    const erf = 1 - poly * t * Math.exp(-x * x)
    return Math.max(0, Math.min(1, 1 - erf))
}

export function wilson(success: number, total: number, z = 1.96): { rate: number; low: number; high: number } {
    if (total <= 0) return { rate: 0.5, low: 0, high: 1 }
    const p = Math.max(0, Math.min(1, success / total))
    const z2 = z * z
    const denom = 1 + z2 / total
    const center = (p + z2 / (2 * total)) / denom
    const margin = (z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total))) / denom
    return { rate: p, low: Math.max(0, center - margin), high: Math.min(1, center + margin) }
}

export function eloOf(rate: number): number {
    const p = Math.max(0.001, Math.min(0.999, rate))
    return 400 * Math.log10(p / (1 - p))
}

export interface SwingTally {
    wins: number
    losses: number
    draws: number
}

/** 可复现的 32 位随机数（配对 bootstrap 必须逐位可复现，不能每次跑出不同的区间） */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function quantile(sorted: readonly number[], q: number): number {
    if (sorted.length === 0) return 0.5
    const pos = (sorted.length - 1) * Math.max(0, Math.min(1, q))
    const lo = Math.floor(pos)
    const hi = Math.ceil(pos)
    if (lo === hi) return sorted[lo]
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/**
 * 按种子配对的统计（成对座位对调的 arena / swing 专用）。
 *
 * 为什么不能直接把两臂的对局当独立样本算 Wilson：同一个种子的两局共享发牌、选将与阵容，
 * 胜负高度相关，有效样本量是「种子数」而不是「局数」。把 2N 局按独立样本算会把区间算窄、
 * 把系统偏差（暖方单边优势可到 60%）当成信息。这里以种子为单位取配对得分
 * S_s = 该种子两臂中补丁方的胜场数 ∈ {0,1,2}（平局不计入该种子的分母），
 * 点估计仍是总胜/总有效局，区间用种子级 bootstrap（固定种子，可复现；全部分叉/全部整对同胜负时
 * bootstrap 退化为零宽，回退到按种子数算的 Wilson）；显著性用精确 McNemar（整对赢 vs 整对输）。
 */
/** 精确 McNemar（二项双尾）：比较「整对赢」与「整对输」的不一致种子对 */
export function mcnemarExact(b: number, c: number): number {
    const n = b + c
    if (n === 0) return 1
    const logFact: number[] = [0]
    for (let i = 1; i <= n; i++) logFact.push(logFact[i - 1] + Math.log(i))
    const logHalf = n * Math.log(0.5)
    let tail = 0
    for (let i = Math.max(b, c); i <= n; i++) {
        tail += Math.exp(logHalf + logFact[n] - logFact[i] - logFact[n - i])
    }
    return Math.max(0, Math.min(1, 2 * tail))
}

export interface PairedSummary {
    /** 至少有一局非平局的种子数（有效配对样本量） */
    seeds: number
    decided: number
    wins: number
    losses: number
    draws: number
    rate: number
    low: number
    high: number
    se: number
    z: number
    p: number
    /** 单种子分数都相同时 bootstrap 退化（全是一胜一负 → 方差 0），此时区间回退到按种子数算的 Wilson */
    ciSource: 'bootstrap' | 'wilson-seeds'
    elo: number
    eloLow: number
    eloHigh: number
    /** 同一 seed 的两臂都赢（patch 在暖/冷方都赢） */
    sweptWin: number
    /** 同一 seed 的两臂都输 */
    sweptLoss: number
    /** 同一 seed 一胜一负（两臂结果分叉） */
    split: number
    /** 没有有效局的种子（两局都平或缺失） */
    idle: number
    iterations: number
}

export function pairedSummary(rows: readonly SwingRow[], iterations = 2000): PairedSummary {
    const bySeed = new Map<number, { wins: number; losses: number; draws: number }>()
    for (const row of rows) {
        const tally = bySeed.get(row.seed) ?? { wins: 0, losses: 0, draws: 0 }
        if (row.outcome === 'win') tally.wins++
        else if (row.outcome === 'loss') tally.losses++
        else tally.draws++
        bySeed.set(row.seed, tally)
    }
    const seeds = [...bySeed.keys()].sort((a, b) => a - b)
    let wins = 0
    let losses = 0
    let draws = 0
    let sweptWin = 0
    let sweptLoss = 0
    let split = 0
    let idle = 0
    const usable: Array<{ wins: number; decided: number }> = []
    for (const seed of seeds) {
        const tally = bySeed.get(seed)!
        wins += tally.wins
        losses += tally.losses
        draws += tally.draws
        const decided = tally.wins + tally.losses
        if (decided === 0) {
            idle++
            continue
        }
        usable.push({ wins: tally.wins, decided })
        if (tally.wins === 2) sweptWin++
        else if (tally.losses === 2) sweptLoss++
        else if (tally.wins === 1 && tally.losses === 1) split++
    }
    const decided = wins + losses
    const rate = decided > 0 ? wins / decided : 0.5
    const boot: number[] = []
    if (usable.length > 0) {
        const rand = mulberry32(0x5eed2026)
        for (let i = 0; i < iterations; i++) {
            let w = 0
            let d = 0
            for (let k = 0; k < usable.length; k++) {
                const pick = usable[Math.floor(rand() * usable.length)]
                w += pick.wins
                d += pick.decided
            }
            boot.push(d > 0 ? w / d : 0.5)
        }
    }
    boot.sort((a, b) => a - b)
    let low = boot.length > 0 ? quantile(boot, 0.025) : 0.5
    let high = boot.length > 0 ? quantile(boot, 0.975) : 0.5
    let ciSource: PairedSummary['ciSource'] = 'bootstrap'
    // 全是一胜一负（或全整对赢/全整对输）时每个种子得分相同，bootstrap 会退化成 [rate, rate]：
    // 那不是「零不确定」而是「样本方差为 0」。回退到按种子数算的 Wilson（有效 n = 种子数），
    // 例如 100 个种子全分叉时得到 ±10pp 而不是 0。
    const degenerate = boot.length === 0 || (boot[boot.length - 1] - boot[0]) < 1e-12
    if (degenerate) {
        const fallback = wilson(rate * usable.length, usable.length)
        low = fallback.low
        high = fallback.high
        ciSource = 'wilson-seeds'
    }
    const mean = boot.length > 0 ? boot.reduce((a, b) => a + b, 0) / boot.length : rate
    let se = 0
    if (boot.length > 1 && !degenerate) {
        let sum = 0
        for (const value of boot) sum += (value - mean) * (value - mean)
        se = Math.sqrt(sum / (boot.length - 1))
    } else if (usable.length > 0) {
        // 退化区间也要给 SE 一个非零参考（Wilson 半宽反推），只用于展示
        se = Math.max(1e-9, (high - low) / (2 * 1.96))
    }
    const z = se > 0 ? (rate - 0.5) / se : 0
    // 显著性用精确 McNemar（整对赢 vs 整对输），它不依赖样本方差，退化/小样本下也成立
    const p = mcnemarExact(sweptWin, sweptLoss)
    return {
        seeds: usable.length, decided, wins, losses, draws, rate, low, high, se, z, p, ciSource,
        elo: eloOf(rate), eloLow: eloOf(low), eloHigh: eloOf(high),
        sweptWin, sweptLoss, split, idle, iterations,
    }
}

export interface PairedSegment {
    from: number
    to: number
    seeds: number
    decided: number
    wins: number
    losses: number
    draws: number
    rate: number
    low: number
    high: number
}

/**
 * 按种子连续切段（默认前/后半段），用来发现「整体为正但只靠一半种子」的假提升。
 * 分段只做稳定性观察，不参与显著性判定（切段会降低样本量，不能拿单段当结论）。
 */
export function segmentPaired(rows: readonly SwingRow[], parts = 2, iterations = 1000): PairedSegment[] {
    const seedSet = [...new Set(rows.map((row) => row.seed))].sort((a, b) => a - b)
    if (seedSet.length === 0) return []
    const count = Math.max(1, Math.min(parts, seedSet.length))
    const out: PairedSegment[] = []
    let cursor = 0
    for (let p = 0; p < count; p++) {
        const take = Math.ceil((seedSet.length - cursor) / (count - p))
        const slice = seedSet.slice(cursor, cursor + take)
        cursor += take
        if (slice.length === 0) continue
        const set = new Set(slice)
        const summary = pairedSummary(rows.filter((row) => set.has(row.seed)), iterations)
        out.push({
            from: slice[0], to: slice[slice.length - 1], seeds: summary.seeds,
            decided: summary.decided, wins: summary.wins, losses: summary.losses, draws: summary.draws,
            rate: summary.rate, low: summary.low, high: summary.high,
        })
    }
    return out
}

export interface SwingRow {
    seed: number
    side: 'warm' | 'cool'
    winner: string | null
    outcome: 'win' | 'loss' | 'draw'
    steps: number
    ok: boolean
    variantStats?: { rules?: Record<string, number>; thresholds?: Record<string, number> }
}

export interface MergedSwing {
    total: SwingTally
    bySeat: Record<'warm' | 'cool', SwingTally>
    fires: { rules: Record<string, number>; thresholds: Record<string, number> }
    failures: number
    stepsSum: number
    seeds: number[]
    diverged: number
    divergence: number
}

/**
 * 把若干批对局行合成一份统计。
 *
 * 分叉率必须按**种子**重新聚合：同一个种子在「补丁在暖方」与「补丁在冷方」两臂的胜者不同才算分叉。
 * 子进程切片是按种子连续切的，同一种子的两臂必然落在同一片里，所以合并后再算与整体算等价。
 */
export function mergeSwingRows(rows: readonly SwingRow[]): MergedSwing {
    const total: SwingTally = { wins: 0, losses: 0, draws: 0 }
    const bySeat: Record<'warm' | 'cool', SwingTally> = {
        warm: { wins: 0, losses: 0, draws: 0 },
        cool: { wins: 0, losses: 0, draws: 0 },
    }
    const fires = { rules: {} as Record<string, number>, thresholds: {} as Record<string, number> }
    let failures = 0
    let stepsSum = 0
    const winnersBySeed = new Map<number, Set<string>>()
    for (const row of rows) {
        stepsSum += row.steps
        if (!row.ok) failures++
        if (row.outcome === 'win') {
            total.wins++
            bySeat[row.side].wins++
        } else if (row.outcome === 'loss') {
            total.losses++
            bySeat[row.side].losses++
        } else {
            total.draws++
            bySeat[row.side].draws++
        }
        const stats = row.variantStats
        for (const kind of ['rules', 'thresholds'] as const) {
            for (const [key, value] of Object.entries(stats?.[kind] ?? {})) {
                fires[kind][key] = (fires[kind][key] ?? 0) + value
            }
        }
        const key = row.winner ?? 'draw'
        const seen = winnersBySeed.get(row.seed) ?? new Set<string>()
        seen.add(key)
        winnersBySeed.set(row.seed, seen)
    }
    const seeds = [...winnersBySeed.keys()].sort((a, b) => a - b)
    const diverged = [...winnersBySeed.values()].filter((set) => set.size > 1).length
    return {
        total,
        bySeat,
        fires,
        failures,
        stepsSum,
        seeds,
        diverged,
        divergence: seeds.length > 0 ? diverged / seeds.length : 0,
    }
}

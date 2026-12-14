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

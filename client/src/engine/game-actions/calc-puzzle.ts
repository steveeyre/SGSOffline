/**
 * 四则运算凑数 & 扑克牌型比较（数张梁 / 数曹冲 / 闪孙坚）。
 *
 * - `computableTargets`：给定若干点数，判断用 + - × ÷ 与括号（每张恰好一次、允许中间分数）
 *   能算出哪些目标值（2 / 10 / 24 / 36）。按子集 DP，n 最多 8 张仍很快。
 * - `pokerCategory`：按德州牌型给一组牌定级（同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 高牌）。
 *   不足 5 张时同花 / 顺子 / 葫芦不可成，按实际可成的最大牌型计。
 */
import { Card } from 'sgsoffline-shared'

/** 点数的分数表示（约分后，分母恒正） */
type Frac = { n: number; d: number }

function gcd(a: number, b: number): number {
    a = Math.abs(a); b = Math.abs(b)
    while (b) { const t = a % b; a = b; b = t }
    return a || 1
}

function frac(n: number, d: number): Frac | null {
    if (d === 0) return null
    if (d < 0) { n = -n; d = -d }
    const g = gcd(n, d)
    return { n: n / g, d: d / g }
}

const fkey = (f: Frac) => `${f.n}/${f.d}`

/** 两张牌点数能否用四则运算（每张恰好一次）凑出目标值 */
export function computableTargets(values: number[], targets: number[]): Set<number> {
    const n = values.length
    const found = new Set<number>()
    if (n === 0 || n > 10) return found
    const want = new Set(targets)
    const dp: Array<Map<string, Frac>> = Array.from({ length: 1 << n }, () => new Map())
    for (let i = 0; i < n; i++) dp[1 << i].set(`${values[i]}/1`, { n: values[i], d: 1 })
    for (let mask = 1; mask < (1 << n); mask++) {
        if ((mask & (mask - 1)) === 0) continue // 单张
        // 拆成两个不相交非空子集，固定取 mask 的最低位归属 A 侧避免重复拆分
        const low = mask & -mask
        for (let a = (mask - 1) & mask; a > 0; a = (a - 1) & mask) {
            if (!(a & low)) continue
            const b = mask ^ a
            if (b === 0) continue
            const sa = dp[a], sb = dp[b]
            if (sa.size === 0 || sb.size === 0) continue
            const out = dp[mask]
            for (const fa of sa.values()) {
                for (const fb of sb.values()) {
                    const cands: Array<Frac | null> = [
                        frac(fa.n * fb.d + fb.n * fa.d, fa.d * fb.d),
                        frac(fa.n * fb.d - fb.n * fa.d, fa.d * fb.d),
                        frac(fb.n * fa.d - fa.n * fb.d, fa.d * fb.d),
                        frac(fa.n * fb.n, fa.d * fb.d),
                        frac(fa.n * fb.d, fa.d * fb.n),
                        frac(fb.n * fa.d, fb.d * fa.n),
                    ]
                    for (const c of cands) {
                        if (!c) continue
                        out.set(fkey(c), c)
                    }
                }
            }
        }
    }
    for (const f of dp[(1 << n) - 1].values()) {
        if (f.d === 1 && want.has(f.n)) found.add(f.n)
    }
    return found
}

/** 是否存在至少 minCount 张（默认 2）的子集，其点数能四则运算凑出 target（每张恰好一次） */
export function hasComputableSubset(
    values: number[],
    target: number,
    minCount = 2,
    maxCount = 4,
): boolean {
    const n = Math.min(values.length, 12)
    const pick: number[] = []
    const dfs = (start: number): boolean => {
        if (pick.length >= minCount) {
            if (computableTargets(pick, [target]).has(target)) return true
        }
        if (pick.length >= maxCount) return false
        for (let i = start; i < n; i++) {
            pick.push(values[i])
            if (dfs(i + 1)) return true
            pick.pop()
        }
        return false
    }
    return dfs(0)
}

export const POKER_CATEGORY_NAMES = [
    '高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺',
] as const

/** 牌型等级：0 高牌 … 8 同花顺 */
export function pokerCategory(cards: Card[]): number {
    const values = cards.map(c => c.value).sort((a, b) => a - b)
    const counts = new Map<number, number>()
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
    const groups = [...counts.values()].sort((a, b) => b - a)
    const distinct = [...counts.keys()].sort((a, b) => a - b)
    const hasFlush = cards.length === 5
        && cards.every(c => c.suit === cards[0].suit && c.suit !== ('none' as Card['suit']))
    let hasStraight = false
    if (cards.length === 5 && distinct.length === 5) {
        // 常规五连张（10 J Q K A 也满足差值 4；A 2 3 4 5 单独判定）
        hasStraight = distinct[4] - distinct[0] === 4 || distinct.join(',') === '1,2,3,4,13'
    }
    if (hasFlush && hasStraight) return 8
    if (groups[0] === 4) return 7
    if (groups[0] === 3 && groups[1] === 2) return 6
    if (hasFlush) return 5
    if (hasStraight) return 4
    if (groups[0] === 3) return 3
    if (groups[0] === 2 && groups[1] === 2) return 2
    if (groups[0] === 2) return 1
    return 0
}

export function pokerCategoryName(cards: Card[]): string {
    return POKER_CATEGORY_NAMES[pokerCategory(cards)]
}
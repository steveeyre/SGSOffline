/**
 * 自对弈汇总用的统计函数：只处理比例与置信区间，不依赖引擎。
 *
 * 胜率用 Wilson 区间而不是正态近似：样本量常在 20–200 局、胜率接近 50%，
 * 正态近似在 n 小、p 偏极端时给出的区间会越界或过窄。
 */

export function wilson(success, total, z = 1.96) {
    if (!Number.isFinite(success) || !Number.isFinite(total) || total <= 0) {
        return { rate: 0, low: 0, high: 0, n: 0 }
    }
    const n = total
    const p = Math.max(0, Math.min(1, success / n))
    const z2 = z * z
    const denominator = 1 + z2 / n
    const center = (p + z2 / (2 * n)) / denominator
    const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominator
    return {
        rate: p,
        low: Math.max(0, center - margin),
        high: Math.min(1, center + margin),
        n,
    }
}

/** 百分比文本：默认保留一位小数，0/1 用整数避免出现 100.0% */
export function pct(value) {
    const scaled = Math.max(0, Math.min(1, value)) * 100
    return `${scaled === 0 || scaled === 100 ? scaled.toFixed(0) : scaled.toFixed(1)}%`
}

/** 区间文本：[low, high]，用于 summary.txt */
export function ciText(interval) {
    if (!interval || interval.n === 0) return 'CI -'
    return `95%CI [${pct(interval.low)}, ${pct(interval.high)}]`
}

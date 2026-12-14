/**
 * 稠密标签：把「这局最后谁赢」换成「这步之后若干决策，我的牌面变化趋势」。
 *
 * 动机：整局胜负是 450 步里的一个 0/1，摊到每个决策上噪声极大（1 局 ≈ 130 条样本，
 * 但每条都在猜同一个终局），这也是价值先验怎么调都测不出增益的根因之一。
 * 稠密标签让每条决策只为自己附近的走势负责，标签方差小得多。
 *
 * 标签定义（只用局面特征本身，不额外记录）：
 *   令 `material(x)` 是我方减敌方的牌面指数（活人 / 体力 / 手牌 / 装备 的加权和），
 *   对第 i 条决策取同局第 i+K 条决策的 `material`，比现在高就算 1，否则 0。
 * 若后面不足 K 条（残局末尾）就丢弃这一条，不拿「距终局还有几步」当噪声。
 *
 * 注意：特征向量都是「我方 − 敌方」口径（`valueFeatures(state, 行动方)`），所以相邻行可以直接比。
 */
export const DENSE_HORIZON = 12

/** 牌面指数：权重只需单调，不必与评分表一致——它只决定「变好 / 变差」的符号 */
const MATERIAL_WEIGHTS: ReadonlyArray<{ name: string; weight: number }> = [
    { name: 'alive_diff', weight: 3 },
    { name: 'hp_diff', weight: 1.5 },
    { name: 'hand_diff', weight: 0.8 },
    { name: 'equip_diff', weight: 0.5 },
]

/** 指数按 VALUE_FEATURES 的顺序取位；找不到的特征按 0 计（不会静默错位） */
export function materialIndex(x: readonly number[], featureNames: readonly string[]): number {
    let sum = 0
    for (const { name, weight } of MATERIAL_WEIGHTS) {
        const index = featureNames.indexOf(name)
        if (index >= 0) sum += (x[index] ?? 0) * weight
    }
    return sum
}

export interface DenseLabelResult {
    /** 与传入行一一对应；末尾不足 horizon 的行为 null */
    labels: Array<number | null>
    /** 因末尾样本不足而丢掉的条数 */
    dropped: number
    /** 牌面指数没变化（浮点相等）的条数，按「没变好」记 0 */
    ties: number
}

export function denseLabels(
    rows: ReadonlyArray<readonly number[]>,
    featureNames: readonly string[],
    horizon: number = DENSE_HORIZON,
): DenseLabelResult {
    const labels: Array<number | null> = new Array(rows.length).fill(null)
    let dropped = 0
    let ties = 0
    for (let i = 0; i < rows.length; i++) {
        const ahead = i + horizon
        if (ahead >= rows.length) {
            labels[i] = null
            dropped += 1
            continue
        }
        const now = materialIndex(rows[i], featureNames)
        const later = materialIndex(rows[ahead], featureNames)
        const delta = later - now
        if (Math.abs(delta) < 1e-9) ties += 1
        labels[i] = delta > 1e-9 ? 1 : 0
    }
    return { labels, dropped, ties }
}

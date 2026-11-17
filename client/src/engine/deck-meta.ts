/**
 * 统率三军 156 张牌堆的常见比例（社区统计），供 AI 估计“未知牌里有什么”。
 * 只做概率估计，不读取牌堆内容：AI 仍然不知道牌堆顺序。
 */
export const DECK_SIZE = 156

export const KEY_CARD_COUNTS = {
    slash: 44,
    dodge: 24,
    wine: 5,
    peach: 12,
    negate: 6,
    overindulgence: 3,
    supply_shortage: 2,
    crossbow: 2,
    barbarians: 3,
    arrows: 1,
    harvest: 2,
    peach_garden: 1,
    duel: 3,
    fire_attack: 3,
} as const

/** 从 n 张未知牌里至少摸到一张指定牌的概率（不放回抽样） */
export function atLeastOneChance(draws: number, count: number, deckSize = DECK_SIZE): number {
    if (draws <= 0 || count <= 0) return 0
    let miss = 1
    for (let i = 0; i < draws; i++) {
        miss *= Math.max(0, deckSize - count - i) / Math.max(1, deckSize - i)
    }
    return 1 - miss
}

/**
 * n 张彼此独立的抽样里，成功次数不超过 k 的概率（二项分布尾概率）。
 * 用于“对手手里至多有几张某牌”这类判断；牌堆密度已含不放回修正时，
 * 这里再用二项近似不会引入方向性偏差。
 */
export function atMostChance(draws: number, rate: number, k: number): number {
    if (k < 0) return 0
    if (k >= draws || rate <= 0) return 1
    if (rate >= 1) return k >= draws ? 1 : 0
    let sum = 0
    let term = Math.pow(1 - rate, draws)
    for (let i = 0; i <= k; i++) {
        sum += term
        term *= ((draws - i) / (i + 1)) * (rate / (1 - rate))
    }
    return Math.min(1, sum)
}

/** 对方 n 张手牌时，期望能拿出多少张【杀】 */
export function expectedSlashes(handSize: number, deckSize = DECK_SIZE): number {
    return (handSize * KEY_CARD_COUNTS.slash) / deckSize
}

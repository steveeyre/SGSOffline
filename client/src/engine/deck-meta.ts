/**
 * 牌堆比例基准：AI 用它估计“未知牌里有什么”。只做概率估计，不读取牌堆内容。
 *
 * 不同模式的牌堆构成不同，基准必须按本局牌堆取：
 * - 统率三军 163（`tongshuai161`，含 5 张宝物 + 2 张毒；关掉加强版开关是 156）
 * - 欢乐成双 / 斗地主 167（统率 163 + 闪电♠A/♥Q + 无懈♦Q + 藤甲♠2；关掉加强版开关是 160）
 * - 标准 108、肉鸽自定义牌堆
 * 对局建局时把实际牌堆交给 `deckMetaFromDeck` 算出 `state.deckMeta`；
 * 没算出来的旧存档/中间局面按模式回退（见 `deckMetaOf`）。
 */
import { BasicCardName, Card, EquipmentCardName, GameMode, GameState, TrickCardName } from 'sgsoffline-shared'

/** 统率三军 163 张牌堆（含 5 宝物 + 2 毒）的常见比例（社区统计），也是缺省回退值 */
export const DECK_SIZE = 163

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

export type KeyCardKind = keyof typeof KEY_CARD_COUNTS

/**
 * 全牌堆的黑牌占比：统率 163 是 82/163（161 的 80/161 + 两张黑桃毒）。
 *
 * 「黑牌当闪」（倾国）、「黑牌当无懈」（看破）这类技能的推断要看花色，
 * 而未知牌池里还剩多少黑牌只能由「牌堆黑牌总数 − 已公开黑牌」反推，
 * 所以这个基准必须和牌堆构成一致（`checks/repo/_deck-check.ts` 校验）。
 */
export const DECK_BLACK_RATIO = 82 / 163

/** 军争 167 张牌堆的黑牌占比：82 黑 81 红 + 藤甲♠2 黑、闪电♠A 黑、闪电♥Q/无懈♦Q 红 = 84/167 */
export const JUNZHENG_BLACK_RATIO = 84 / 167

/**
 * 每类关键牌里的黑牌占比（按统率 156 实体牌堆统计，由 `_deck-check.ts` 对着
 * `createDeck()` 逐类校验）。用它把「这张牌更可能是黑牌」折算成该类牌的权重：
 * 同一类牌里黑红混编（杀 30/44、无懈 4/6），只按牌型加权会把花色偏好摊平。
 */
export const KIND_BLACK_SHARE: Record<KeyCardKind, number> = {
    slash: 30 / 44,
    // 闪与桃在牌堆里全是红牌（24/24、12/12），任何花色偏好都不该改变它们的权重
    dodge: 0,
    peach: 0,
    wine: 4 / 5,
    negate: 4 / 6,
    overindulgence: 2 / 3,
    supply_shortage: 1,
    crossbow: 1 / 2,
    barbarians: 1,
    arrows: 0,
    harvest: 0,
    peach_garden: 0,
    duel: 2 / 3,
    fire_attack: 0,
}

export interface DeckMeta {
    /** 开局牌堆总张数 */
    size: number
    /** 牌堆里各类关键牌的张数 */
    counts: Record<KeyCardKind, number>
}

/**
 * 牌名 → 统计口径。
 *
 * 【杀】按全部杀统计（普通杀 30 + 雷杀 9 + 火杀 5 = 44）：KEY_CARD_COUNTS.slash 就是这个口径。
 * 牌池扣减、明牌统计与 `predictEnemyTurn` 都只走这一份 `keyKindOf`：另立一份「只认普通杀」
 * 的映射会让弃牌堆里的火杀/雷杀不扣减 `left('slash')`，剩余杀数被系统性高估。
 */
const KIND_BY_NAME: Record<string, KeyCardKind | undefined> = {
    [BasicCardName.ATTACK]: 'slash',
    [BasicCardName.THUNDER_SLASH]: 'slash',
    [BasicCardName.FIRE_SLASH]: 'slash',
    [BasicCardName.DODGE]: 'dodge',
    [BasicCardName.PEACH]: 'peach',
    [BasicCardName.WINE]: 'wine',
    [TrickCardName.NEGATE]: 'negate',
    [TrickCardName.OVERINDULGENCE]: 'overindulgence',
    [TrickCardName.SUPPLY_SHORTAGE]: 'supply_shortage',
    [EquipmentCardName.CROSSBOW]: 'crossbow',
    [TrickCardName.BARBARIANS]: 'barbarians',
    [TrickCardName.ARROWS]: 'arrows',
    [TrickCardName.HARVEST]: 'harvest',
    [TrickCardName.PEACH_GARDEN]: 'peach_garden',
    [TrickCardName.DUEL]: 'duel',
    [TrickCardName.FIRE_ATTACK]: 'fire_attack',
}

/** 牌名 → 关键牌类（口径唯一来源：AI 的牌池扣减与牌堆统计共用） */
export function keyKindOf(name: string): KeyCardKind | undefined {
    return KIND_BY_NAME[name]
}

function zeroCounts(): Record<KeyCardKind, number> {
    const counts = {} as Record<KeyCardKind, number>
    for (const kind of Object.keys(KEY_CARD_COUNTS) as KeyCardKind[]) counts[kind] = 0
    return counts
}

/** 统率三军 163 张（= KEY_CARD_COUNTS；毒不计入关键牌类） */
export const DECK_META_TONGSHUAI161: DeckMeta = {
    size: DECK_SIZE,
    counts: { ...KEY_CARD_COUNTS },
}

/** 军争 167 张：163 张之上多一张无懈可击♦Q（另有闪电×2、藤甲♠2 不计入关键牌类） */
export const DECK_META_JUNZHENG165: DeckMeta = {
    size: 167,
    counts: { ...KEY_CARD_COUNTS, negate: 7 },
}

/** 从实际牌堆算出基准；建局时调用，之后随对局沿用 */
export function deckMetaFromDeck(deck: Card[]): DeckMeta {
    const counts = zeroCounts()
    for (const card of deck) {
        const kind = KIND_BY_NAME[card.originalName ?? card.name]
        if (kind) counts[kind] += 1
    }
    return { size: deck.length, counts }
}

function normalizeMeta(meta: { size: number; counts: Record<string, number> }): DeckMeta {
    const counts = zeroCounts()
    for (const kind of Object.keys(KEY_CARD_COUNTS) as KeyCardKind[]) {
        counts[kind] = meta.counts[kind] ?? KEY_CARD_COUNTS[kind]
    }
    return { size: meta.size, counts }
}

/**
 * 本局基准：优先用建局时算出的 `state.deckMeta`；
 * 没有时按模式回退——欢乐成双/斗地主是军争 165，其余按统率 161。
 */
export function deckMetaOf(state?: Pick<GameState, 'mode' | 'deckMeta'> | null): DeckMeta {
    if (state?.deckMeta) return normalizeMeta(state.deckMeta)
    if (state?.mode === GameMode.HUANLE_SHUANG || state?.mode === GameMode.DOUDIZHU || state?.mode === GameMode.FOUR_VS_FOUR) return DECK_META_JUNZHENG165
    return DECK_META_TONGSHUAI161
}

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

/** 对方 handSize 张手牌里期望能拿出多少张【杀】 */
export function expectedSlashes(handSize: number, meta: DeckMeta = DECK_META_TONGSHUAI161): number {
    return (handSize * meta.counts.slash) / meta.size
}

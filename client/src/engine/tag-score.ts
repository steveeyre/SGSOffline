/**
 * 武将标签（十维能力向量）与座位权重的读取层。
 *
 * 数据在 `general-tags.ts` 里由 `npm run tags:gen` 从
 * `docs/武将标签/generals-tags.xlsx` 生成；本文件只负责取数、换算与座位映射，
 * 口径见 docs/design/data-position-score.md 第 3 节：
 *
 *   SlotScore(d, slot) = 10 × Σ w·d / Σ|w|        （0–100，表内位置分列的口径）
 *
 * 引擎内部把分母统一成 TAG_FIT_UNIT（40），让不同座位的位置分可以直接相加比较
 * （布阵要枚举「三人 × 三座位」），而排序仍与该座位内的 0–100 分完全一致。
 */
import {
    GENERAL_TAGS,
    TAG_SLOT_LABELS,
    TAG_SLOT_WEIGHTS,
    type TagSlot,
    type TagVector,
} from './general-tags'

export type { TagDim, TagSlot, TagVector } from './general-tags'
export { TAG_DIMS, TAG_SLOT_LABELS, TAG_SLOT_ORDER } from './general-tags'

/**
 * 位置分的统一分母。表里各座位权重行的 Σ|w| 在 33–44 之间，
 * 直接用 Σ|w| 当分母会让「Σ|w| 小」的座位系统性偏高，布阵的三人求和不可比。
 */
export const TAG_FIT_UNIT = 40

export interface TagAbility {
    /** 伤害输出 O */
    offense: number
    /** 控制干预 C */
    control: number
    /** 生存 S */
    survive: number
    /** 配合供给 G */
    support: number
}

export function tagsOf(id: string): TagVector | undefined {
    return GENERAL_TAGS[id]
}

export function hasTags(id: string): boolean {
    return GENERAL_TAGS[id] !== undefined
}

export function slotLabel(slot: TagSlot): string {
    return TAG_SLOT_LABELS[slot]
}

export function slotWeights(slot: TagSlot): TagVector {
    return TAG_SLOT_WEIGHTS[slot]
}

/** Σ|w|：表内位置分列的分母 */
export function slotWeightSum(slot: TagSlot): number {
    return TAG_SLOT_WEIGHTS[slot].reduce((sum, weight) => sum + Math.abs(weight), 0)
}

/** 十维向量与座位权重的点积 */
export function tagDot(tags: TagVector, slot: TagSlot): number {
    const weights = TAG_SLOT_WEIGHTS[slot]
    let dot = 0
    for (let i = 0; i < weights.length; i++) dot += weights[i] * (tags[i] ?? 0)
    return dot
}

/** 表内口径的位置分（0–100），与 xlsx 的位置分列一一对应 */
export function tagSlotScore(id: string, slot: TagSlot): number | undefined {
    const tags = GENERAL_TAGS[id]
    if (!tags) return undefined
    return 10 * tagDot(tags, slot) / slotWeightSum(slot)
}

/** 引擎口径的位置分：分母统一到 TAG_FIT_UNIT，可与其它座位相加 */
export function tagSlotFit(id: string, slot: TagSlot): number | undefined {
    const tags = GENERAL_TAGS[id]
    if (!tags) return undefined
    return 10 * tagDot(tags, slot) / TAG_FIT_UNIT
}

/**
 * 武将评分的座位口径：统率三军六个座位（冷主/冷边先/冷边后、暖主/暖边先/暖边后）。
 * 选将 base 用「六位置最高位置分」代表武将本身强度，不再用技能加权表（SKILL_SCORE）拼分。
 */
export const GENERAL_SCORE_SLOTS: readonly TagSlot[] = [
    'coldCommander', 'coldFlankA', 'coldFlankB',
    'warmCommander', 'warmFlankA', 'warmFlankB',
]

/**
 * 武将评分（标签表口径，0–100）：统率三军六个位置分里最高的那一个。
 * 表内没有标签的武将（尚未补表的批次 / 池外武将）返回 undefined，由调用方回退旧公式。
 */
export function tagGeneralScore(id: string): number | undefined {
    if (!hasTags(id)) return undefined
    let best: number | undefined
    for (const slot of GENERAL_SCORE_SLOTS) {
        const score = tagSlotScore(id, slot)
        if (score !== undefined && (best === undefined || score > best)) best = score
    }
    return best
}

/** 对位计算用的四项能力；有标签走标签，没有则回退旧八维向量（由调用方提供） */
export function tagAbilityOf(id: string): TagAbility | undefined {
    const tags = GENERAL_TAGS[id]
    if (!tags) return undefined
    // 顺序来自 TAG_DIMS：R A O C S K Q G D X
    return { offense: tags[2], control: tags[3], survive: tags[4], support: tags[7] }
}

// ── 座位映射 ────────────────────────────────────────────────────────────

/** 欢乐成双：0–3 号位与表内「欢乐成双 1–4 号位适配性」一一对应，1 号位先手 */
export function pairSlotOfSeat(seat: number): TagSlot {
    const slots: TagSlot[] = ['pairSeat1', 'pairSeat2', 'pairSeat3', 'pairSeat4']
    const slot = slots[seat]
    if (!slot) throw new Error(`欢乐成双没有 ${seat} 号位`)
    return slot
}

/** 斗地主：0 地主、1 农民先动、2 农民后动（地主先手，农民按 1→2 行动） */
export function landlordSlotOfSeat(poolIndex: number): TagSlot {
    if (poolIndex === 0) return 'landlord'
    if (poolIndex === 1) return 'farmerFirst'
    if (poolIndex === 2) return 'farmerSecond'
    throw new Error(`斗地主没有 ${poolIndex} 号池`)
}

/** 座位形态：决定对位公式用主帅式还是边锋式 */
export type SeatShape = 'commander' | 'firstFlank' | 'secondFlank'

export function seatShapeOf(slot: TagSlot): SeatShape {
    switch (slot) {
        case 'coldCommander':
        case 'warmCommander':
            return 'commander'
        case 'coldFlankA':
        case 'warmFlankB':
        case 'pairSeat1':
        case 'pairSeat3':
        case 'landlord':
        case 'farmerFirst':
            return 'firstFlank'
        default:
            return 'secondFlank'
    }
}

/** 主帅位的“守”能力：冷主吃控制，暖主吃支援 */
export function commanderGuardOf(slot: TagSlot): 'control' | 'support' {
    return slot === 'coldCommander' ? 'control' : 'support'
}

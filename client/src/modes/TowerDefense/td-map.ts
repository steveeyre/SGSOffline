/**
 * 塔防模式：10 环大地图与补给节点（设计稿 §2.1、§4.1）。
 *
 * 结构：10 环，每环 2 条分支、每分支 2 个补给站（共 4 站），玩家每环只能走一条分支。
 * 第 3 / 6 / 10 环的每个分支固定 1 个商店 + 1 个按权重抽的补给站；其余 7 环两站都从
 * 事件 / 营地 / 宝箱里抽，同一分支内不重复，跨分支允许重复。
 *
 * 随机全部来自本文件的局部 PRNG（种子 + 环号派生），不碰引擎的全局随机种子，
 * 因此同一 `seed` 必然得到同一张图，且不会影响同进程里其它模块的随机序列。
 */
import {
    EVENT_CATEGORY_WEIGHTS,
    EVENT_GOLD_BASE,
    EVENT_GOLD_STEP,
    EVENT_GOLD_TIERS,
    GOLD_BY_BATTLE,
    NODE_WEIGHTS,
    NODE_WEIGHT_TOTAL,
    SHOP_PRICES,
    isShopRing,
} from './td-tables'
import { RING_BATTLES } from './td-tables'

export type TdNodeKind = 'event' | 'chest' | 'camp' | 'shop'

/** 事件生成时公开的资源小类（只公开小类，不公开具体卡面） */
export type TdEventCategory = 'spellDeploy' | 'spellMove' | 'equipmentWeapon' | 'equipmentArmor' | 'tactic' | 'extraHand'

export const EVENT_CATEGORY_LABEL: Readonly<Record<TdEventCategory, string>> = {
    spellDeploy: '术法·部署',
    spellMove: '术法·位移',
    equipmentWeapon: '装备·武器',
    equipmentArmor: '装备·防具',
    tactic: '战法',
    extraHand: '额外手牌',
}

export type TdShopKind = 'skill' | 'tactic' | 'recruit' | 'equipment' | 'extraHand' | 'poolMod' | 'deckMod'

export interface TdShopItem {
    id: string
    kind: TdShopKind
    rarity: 'normal' | 'rare' | 'fixed'
    name: string
    price: number
    /** 每店每货位限购 1 次 */
    limit: number
}

export interface TdStation {
    kind: TdNodeKind
    /** 只有事件站有：本次事件会给哪一小类资源 */
    category?: TdEventCategory
    /** 只有商店站有：6 个货位 */
    shop?: TdShopItem[]
}

export interface TdBranch {
    stations: TdStation[]
}

export interface TdRingMap {
    ring: number
    battleKind: 'normal' | 'elite' | 'boss'
    branches: TdBranch[]
}

// ── 局部随机 ────────────────────────────────────────────

function hashSeed(seed: number, ring: number, salt: number): number {
    let h = (seed ^ (ring * 0x9e3779b1) ^ (salt * 0x85ebca6b)) >>> 0
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
    return h
}

/** mulberry32：同种子同序列，且与全局随机互不干扰 */
export function rngOf(seed: number, ring: number, salt = 0): () => number {
    let a = hashSeed(seed, ring, salt)
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

/** 按权重抽一项；权重表任意正数，内部归一 */
export function weightedPick<T extends string>(rng: () => number, weights: Record<T, number>): T {
    const total = (Object.values(weights) as number[]).reduce((s, v) => s + v, 0)
    let roll = rng() * total
    for (const key of Object.keys(weights) as T[]) {
        roll -= weights[key]
        if (roll <= 0) return key
    }
    return (Object.keys(weights) as T[])[(Object.keys(weights) as T[]).length - 1]
}

const NON_SHOP_KINDS: Record<'event' | 'camp' | 'chest', number> = {
    event: NODE_WEIGHTS.event,
    camp: NODE_WEIGHTS.camp,
    chest: NODE_WEIGHTS.chest,
}

// ── 商店 ────────────────────────────────────────────────

const GOOD_KINDS: readonly TdShopKind[] = ['skill', 'tactic', 'recruit', 'equipment', 'extraHand']

const GOOD_LABEL: Readonly<Record<TdShopKind, string>> = {
    skill: '技能',
    tactic: '战法',
    recruit: '招募',
    equipment: '装备',
    extraHand: '额外手牌',
    poolMod: '军团卡池改造',
    deckMod: '公有牌堆改造',
}

function priceOf(kind: TdShopKind, rarity: 'normal' | 'rare' | 'fixed'): number {
    switch (kind) {
        case 'skill': return rarity === 'rare' ? SHOP_PRICES.skillRare : SHOP_PRICES.skillNormal
        case 'tactic': return rarity === 'rare' ? SHOP_PRICES.tacticRare : SHOP_PRICES.tacticNormal
        case 'recruit': return rarity === 'rare' ? SHOP_PRICES.recruitRare : SHOP_PRICES.recruitNormal
        case 'equipment': return rarity === 'rare' ? SHOP_PRICES.equipmentRare : SHOP_PRICES.equipmentNormal
        case 'extraHand': return rarity === 'rare' ? SHOP_PRICES.extraHandRare : SHOP_PRICES.extraHandNormal
        case 'poolMod': return SHOP_PRICES.addGeneralCard
        case 'deckMod': return SHOP_PRICES.addDeckCard
    }
}

let shopSeq = 0

/**
 * 单店 6 个货位：随机 4 件商品（五类里抽，稀有约 1/4）+ 军团卡池改造 1 + 公有牌堆改造 1。
 *
 * 前 4 个货位按"不同类优先"铺开，避免 3 个货位全是装备这种空转；
 * 同类最多 2 个，凑不满 4 类时允许重复。
 */
export function makeShopStock(seed: number, ring: number): TdShopItem[] {
    const rng = rngOf(seed, ring, 7)
    const picked: TdShopKind[] = []
    const kinds = [...GOOD_KINDS]
    while (picked.length < 4) {
        const candidates = kinds.filter(k => picked.filter(p => p === k).length < 2)
        picked.push(candidates.length > 0 ? candidates[Math.floor(rng() * candidates.length)] : GOOD_KINDS[Math.floor(rng() * GOOD_KINDS.length)])
    }
    const goods: TdShopItem[] = picked.map(kind => {
        const rare = rng() < 0.25
        return {
            id: `td_shop_${++shopSeq}`,
            kind,
            rarity: rare ? 'rare' : 'normal',
            name: `${GOOD_LABEL[kind]}（${rare ? '稀有' : '普通'}）`,
            price: priceOf(kind, rare ? 'rare' : 'normal'),
            limit: 1,
        }
    })
    goods.push({
        id: `td_shop_${++shopSeq}`,
        kind: 'poolMod',
        rarity: 'fixed',
        name: GOOD_LABEL.poolMod,
        price: SHOP_PRICES.addGeneralCard,
        limit: 1,
    })
    goods.push({
        id: `td_shop_${++shopSeq}`,
        kind: 'deckMod',
        rarity: 'fixed',
        name: GOOD_LABEL.deckMod,
        price: SHOP_PRICES.addDeckCard,
        limit: 1,
    })
    return goods
}

// ── 地图 ────────────────────────────────────────────────

function stationOf(kind: TdNodeKind, seed: number, ring: number, salt: number): TdStation {
    if (kind === 'event') {
        // 用独立的 salt：和"这一站是哪一类"的抽取错开，否则两者共用同一个随机首值，
        // 会让事件小类分布被节点类型的选择带偏（首值小 → 既是事件又偏向权重表第一项）。
        const rng = rngOf(seed, ring, salt + 100)
        return { kind, category: weightedPick(rng, EVENT_CATEGORY_WEIGHTS) }
    }
    if (kind === 'shop') return { kind, shop: makeShopStock(seed, ring) }
    return { kind }
}

/** 一个分支的两站 */
function makeBranch(seed: number, ring: number, branchIndex: number): TdBranch {
    const salt = 10 + branchIndex
    const rng = rngOf(seed, ring, salt)
    if (isShopRing(ring)) {
        // 商店环：1 个商店 + 1 个按权重抽的补给站，商店在第 1 站还是第 2 站随机
        const shopFirst = rng() < 0.5
        const other = weightedPick(rng, NON_SHOP_KINDS)
        const stations = shopFirst
            ? [stationOf('shop', seed, ring, salt), stationOf(other, seed, ring, salt + 1)]
            : [stationOf(other, seed, ring, salt + 1), stationOf('shop', seed, ring, salt)]
        return { stations }
    }
    // 普通环：两站从事件 / 营地 / 宝箱里抽，同一分支内不重复
    const first = weightedPick(rng, NON_SHOP_KINDS)
    const rest: Record<'event' | 'camp' | 'chest', number> = { ...NON_SHOP_KINDS }
    delete rest[first as 'event' | 'camp' | 'chest']
    const second = weightedPick(rng, rest)
    return {
        stations: [
            stationOf(first, seed, ring, salt),
            stationOf(second, seed, ring, salt + 1),
        ],
    }
}

/** 某一环：两条分支、每条两站 */
export function generateRing(seed: number, ring: number): TdRingMap {
    const kind = RING_BATTLES[ring - 1] ?? 'normal'
    return {
        ring,
        battleKind: kind,
        branches: [makeBranch(seed, ring, 0), makeBranch(seed, ring, 1)],
    }
}

/** 整张 10 环地图 */
export function generateMap(seed: number): TdRingMap[] {
    return Array.from({ length: RING_BATTLES.length }, (_, i) => generateRing(seed, i + 1))
}

// ── 经济 ────────────────────────────────────────────────

/** 一场战役的金币收入 */
export function battleGold(battleKind: 'normal' | 'elite' | 'boss'): number {
    return GOLD_BY_BATTLE[battleKind]
}

/** 事件的单次金币：30–70，中位 50（区间与步长见 td-tables） */
export function eventGold(rng: () => number): number {
    return EVENT_GOLD_BASE + Math.floor(rng() * EVENT_GOLD_TIERS) * EVENT_GOLD_STEP
}

/** 一场战役里能拿到的补给站数量（玩家走一条分支，2 站） */
export const STATIONS_PER_RING = 2

/** 三条商店固定环里，非商店那一站的小类由权重决定 */
export function shopRingsOfMap(map: TdRingMap[]): number[] {
    return map.filter(r => isShopRing(r.ring)).map(r => r.ring)
}

/** 地图上某环的补给站类型，按玩家实际走的分支 */
export function stationsOfPath(map: TdRingMap[], branchIndex: number): TdStation[] {
    return map.flatMap(r => r.branches[branchIndex]?.stations ?? [])
}

/** 权重归一后的期望占比，供检查与文档核对 */
export const NODE_SHARE = {
    event: NODE_WEIGHTS.event / NODE_WEIGHT_TOTAL,
    camp: NODE_WEIGHTS.camp / NODE_WEIGHT_TOTAL,
    chest: NODE_WEIGHTS.chest / NODE_WEIGHT_TOTAL,
} as const

/**
 * 普通环"同一分支两站不重复"之后的单站边际占比（闭式解，不是简单归一）。
 *
 * 先抽第一站、第二站从剩下两类里按权重抽，于是高权重的"事件"被抬高、
 * 另外两类被压低——这是规则本身的结果，写在这里免得拿 52.8% 去对抽样。
 */
export const NODE_SHARE_NO_REPEAT = (() => {
    const p = NODE_SHARE
    const second = {
        event: p.camp * (p.event / (p.event + p.chest)) + p.chest * (p.event / (p.event + p.camp)),
        camp: p.event * (p.camp / (p.camp + p.chest)) + p.chest * (p.camp / (p.event + p.camp)),
        chest: p.event * (p.chest / (p.camp + p.chest)) + p.camp * (p.chest / (p.event + p.chest)),
    }
    return {
        event: (p.event + second.event) / 2,
        camp: (p.camp + second.camp) / 2,
        chest: (p.chest + second.chest) / 2,
    } as const
})()

/** 事件小类归一后的期望占比 */
export const EVENT_SHARE: Readonly<Record<TdEventCategory, number>> = (() => {
    const total = Object.values(EVENT_CATEGORY_WEIGHTS).reduce((s, v) => s + v, 0)
    return Object.fromEntries(
        Object.entries(EVENT_CATEGORY_WEIGHTS).map(([k, v]) => [k, v / total]),
    ) as Record<TdEventCategory, number>
})()

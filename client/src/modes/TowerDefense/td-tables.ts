/**
 * 塔防模式：常量表（数值的唯一出处）。
 *
 * 规则与数值口径见 docs/design/mode-roguelike-tower-defense.md。这里只放"取多少"，
 * 判定逻辑一律不在本文件；改数值只改这里，改规则才动 td-battle / td-run。
 */
import type { ArchetypeCategory } from '../../engine/general-archetypes'
import type { TdFloor, TdStar } from './td-types'

// ── 战场 ────────────────────────────────────────────────

/** 每层初始部署值 */
export const INITIAL_DEPLOY_VALUE = 3
/** 部署值上限（筑垒 / 犒功都不能超过它） */
export const MAX_DEPLOY_VALUE = 5
/** 帅旗耐久；≤ 0 即整场游戏失败，不是单场战斗失败 */
export const FLAG_HP = 10
/** 到达帅旗的伤害：首领直接打满，即"漏首领即输" */
export const FLAG_DAMAGE: Readonly<Record<TdStar, number>> = { 1: 1, 2: 2, 3: 10 }
/** 每层最多施加的战法数 */
export const MAX_TACTICS_PER_FLOOR = 3
/** 每名武将最多额外装载的技能数 */
export const MAX_SKILLS_PER_GENERAL = 2
/**
 * 相持上限：同一层连续这么多场战斗双方都没有阵亡，就判"破阵"——敌人在本场后强行上行一层。
 * 没有兜底时，双方都打不死的层会每轮重开一局，环内永远收不了（P6 实测 7/40 环卡死）。
 */
export const STALEMATE_LIMIT = 2

// ── 费用与抽牌 ──────────────────────────────────────────

/** 每轮部署阶段获得的基础费用 */
export const FEE_PER_ROUND = 3
/** 费用结转不设上限，只受"未用完是否值得留"的决策影响 */
export const FEE_CARRY_UNLIMITED = true
/** 每轮从军团卡池抽的手牌数 */
export const HAND_DRAW = 5

/** 非武将卡的固定费用；武将费用 = 星级 */
export const CARD_COST = {
    skill: 2,
    tactic: 1,
    spell: 1,
    equipment: 1,
    extraHand: 1,
} as const

/** 军团卡池删卡下限（= 初始张数） */
export const TD_POOL_MIN = 8

// ── 星级：费用 = 部署占用 = 星级 ────────────────────────

export function generalCost(star: TdStar): number {
    return star
}

export function deployCost(star: TdStar): number {
    return star
}

// ── 速度 ────────────────────────────────────────────────

/** 定位对速度的修正；星级越高越快，因此升星本身就有先手收益 */
export const SPEED_MODIFIER: Readonly<Record<ArchetypeCategory, number>> = {
    菜刀: 1,
    直伤: 1,
    控制: 0,
    牌差: 0,
    特殊: 0,
    防御: -1,
    回复: -1,
    辅助: -1,
}

/** 速度区间 1–7：基础 2×星级（2 / 4 / 6）再叠定位修正 */
export const SPEED_MIN = 1
export const SPEED_MAX = 7

export function speedOf(star: TdStar, category: ArchetypeCategory): number {
    const raw = star * 2 + SPEED_MODIFIER[category]
    return Math.max(SPEED_MIN, Math.min(SPEED_MAX, raw))
}

// ── 牵制值 ──────────────────────────────────────────────

/** 这些主分类为 2×星级；其余（含特殊类）一律 1×星级 */
export const CONTENTION_DOUBLE_CATEGORIES: readonly ArchetypeCategory[] = ['辅助', '控制', '防御', '回复']

export function contentionOf(star: TdStar, category: ArchetypeCategory): number {
    return star * (CONTENTION_DOUBLE_CATEGORIES.includes(category) ? 2 : 1)
}

// ── 地图 ────────────────────────────────────────────────

/** 10 环的战斗类型；第 10 环是首领战役 */
export const RING_BATTLES: readonly ('normal' | 'elite' | 'boss')[] = [
    'normal', 'normal', 'elite', 'normal', 'normal',
    'elite', 'normal', 'normal', 'elite', 'boss',
]

/** 商店固定环：这三环的每个分支各含 1 个商店 + 1 个随机补给 */
export const SHOP_RINGS: readonly number[] = [3, 6, 10]

/** 每个分支的补给站数 */
export const NODES_PER_BRANCH = 2

/** 非商店补给节点的权重（商店不参与抽取）；按三者之间归一 */
export const NODE_WEIGHTS = {
    event: 38,
    camp: 20,
    chest: 14,
} as const

export const NODE_WEIGHT_TOTAL = NODE_WEIGHTS.event + NODE_WEIGHTS.camp + NODE_WEIGHTS.chest

/** 事件收益小类权重，和为 100；选项前只公开小类，不公开具体卡面 */
export const EVENT_CATEGORY_WEIGHTS = {
    extraHand: 22,
    equipmentWeapon: 20,
    equipmentArmor: 18,
    spellDeploy: 15,
    spellMove: 13,
    tactic: 12,
} as const

/** 营地二选一：回复帅旗耐久 / 普通招募 */
export const CAMP_FLAG_REPAIR = 3

// ── 经济 ────────────────────────────────────────────────

/** 战斗金币收入 */
export const GOLD_BY_BATTLE: Readonly<Record<'normal' | 'elite' | 'boss', number>> = {
    normal: 35,
    elite: 80,
    boss: 150,
}

/**
 * 事件金币的区间与步长：30–70，中位 50。
 * P6 校准：地图"同分支不重复"会把事件边际占比压到 42.8%（全程约 7.3 次），
 * 要凑出设计稿的约 960 总金币，中位必须从 40 抬到 50（7.3×50 ≈ 364，加战斗 600 ≈ 964）。
 */
export const EVENT_GOLD_BASE = 30
export const EVENT_GOLD_STEP = 10
export const EVENT_GOLD_TIERS = 5
export const EVENT_GOLD_MEDIAN = 50

/** 商店价格；三次商店的单店预算约 320（960 金币 / 3 次） */
export const SHOP_PRICES = {
    skillNormal: 95,
    skillRare: 140,
    tacticNormal: 65,
    tacticRare: 105,
    recruitNormal: 55,
    recruitRare: 85,
    equipmentNormal: 30,
    equipmentRare: 55,
    extraHandNormal: 25,
    extraHandRare: 50,
    removeGeneralCard: 40,
    removeGeneralCardFirst: 32,
    upgradeGeneralCard: 65,
    addGeneralCard: 55,
    removeDeckCard: 60,
    removeDeckCardFirst: 48,
    upgradeDeckCard: 90,
    addDeckCard: 50,
    addDeckCardUpgraded: 90,
} as const

/** 单店货位：随机 4 件 + 军团卡池改造 1 + 公有牌堆改造 1 */
export const SHOP_SLOTS = 6

// ── 难度 ────────────────────────────────────────────────

export interface TdDifficultyModifiers {
    /** 每场战斗结束后我方全体回复的体力 */
    healAfterBattle: number
    enemyStartHand: number
    enemyDraw: number
    enemyMaxHp: number
    eliteBossExtraTactic: boolean
    sealOneSkillAtBoss: boolean
}

/** 难度名与逐级累积说明（大厅弹窗与塔防开局页共用，避免两处各写一份） */
export const TD_DIFFICULTY_LABEL = [
    '标准',
    '敌军备战',
    '敌军增量',
    '敌军坚韧',
    '敌军战法',
    '首领封技',
] as const

export const TD_DIFFICULTY_STACK = [
    '标准：每场战斗后存活武将回复 1 点体力',
    '敌人初始手牌 +1（不再回复体力）',
    '累积：敌人初始手牌 +1、摸牌 +1',
    '累积：敌人初始手牌 +1、摸牌 +1、体力上限 +1',
    '累积：再给精英 / 首领层追加一条随机敌方战法',
    '累积：再在首领战开始时封印我方一个技能',
] as const

/** 难度 0–5 累积生效：高难度包含低难度全部修正 */
export function tdDifficultyModifiers(difficulty: number): TdDifficultyModifiers {
    const d = Math.max(0, Math.min(5, difficulty))
    return {
        healAfterBattle: d === 0 ? 1 : 0,
        enemyStartHand: d >= 1 ? 1 : 0,
        enemyDraw: d >= 2 ? 1 : 0,
        enemyMaxHp: d >= 3 ? 1 : 0,
        eliteBossExtraTactic: d >= 4,
        sealOneSkillAtBoss: d >= 5,
    }
}

// ── 派生查询 ────────────────────────────────────────────

/** 某环是不是商店环 */
export function isShopRing(ring: number): boolean {
    return SHOP_RINGS.includes(ring)
}

/** 某环的战斗类型 */
export function battleKindOfRing(ring: number): 'normal' | 'elite' | 'boss' {
    return RING_BATTLES[ring - 1] ?? 'normal'
}

/** 一局的总站数（10 环 × 2 站），用于经济期望校验 */
export const TOTAL_STATIONS = 20

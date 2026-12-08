/**
 * 塔防模式（TowerDefense）：数据类型。
 *
 * 规则口径见 docs/design/mode-roguelike-tower-defense.md。本文件只描述"有什么"，
 * 不含任何结算逻辑；判定、建局与结算分别落在 td-battle / td-run（P1 起）。
 */
import { BasicCardName, EquipSlot, EquipmentCardName, TrickCardName } from 'sgsoffline-shared'

/** 战场纵深单位，由低到高：下层 → 中层 → 上层 → 帅旗 */
export type TdFloor = 'lower' | 'middle' | 'upper' | 'flag'

export const TD_FLOORS: readonly TdFloor[] = ['lower', 'middle', 'upper', 'flag']

export const TD_FLOOR_LABEL: Readonly<Record<TdFloor, string>> = {
    lower: '下层',
    middle: '中层',
    upper: '上层',
    flag: '帅旗',
}

/** 可部署武将的层；帅旗只能被敌人到达，不能驻守 */
export const TD_DEPLOY_FLOORS: readonly TdFloor[] = ['lower', 'middle', 'upper']

/** 星级：1 星普通、2 星精英、3 星首领。星级同时是费用与部署占用 */
export type TdStar = 1 | 2 | 3

export type TdCardKind = 'general' | 'spell' | 'tactic' | 'skill' | 'equipment' | 'extraHand'

/** 术法的基础版与进阶版（进阶版统一命名为「基础名+」，费用相同） */
export type TdTier = 'base' | 'plus'

/** 术法可以指定的目标 */
export type TdSpellTarget = 'unit' | 'allyUnit' | 'floor' | 'wave' | 'none'

/**
 * 术法效果的结构化描述。
 *
 * 只描述"改什么"，具体结算在 td-battle 的部署阶段执行；位移类不在部署阶段校验合法性，
 * 后果由下一个敌袭阶段的 S / C 兑现（设计稿 §2.4）。
 */
export type TdSpellEffect =
    /** 单体 / 多体上下移一层；toLower 表示跨任意层数直达下层 */
    | { type: 'move'; direction: 'up' | 'down'; maxTargets: 1 | 2 | 'all'; side: 'any' | 'ally'; toLower?: boolean }
    /** 回到手牌（只能指定己方） */
    | { type: 'recall'; maxTargets: 1 | 2; freeNextDeploy: boolean }
    /** 本层部署值 +delta，上限由 MAX_DEPLOY_VALUE 兜 */
    | { type: 'deployValue'; delta: 1 | 2 }
    /** 本层敌人 rounds 轮内不参与上行判定 */
    | { type: 'blockAscend'; rounds: 1 | 2 }
    /** 本波次敌人推迟 rounds 轮到场 */
    | { type: 'delayWave'; rounds: 1 | 2 }
    /** 本轮额外获得 delta 点费用 */
    | { type: 'fee'; delta: 2 | 3 }
    /** 本场累计：我方在本层每击杀一名敌人，本层部署值 +1（healOnKill 为进阶版附加） */
    | { type: 'killDeploy'; healOnKill: boolean }

export interface TdCardCommon {
    /** 卡实例 id，卡池内唯一；删卡 / 加卡都按它定位 */
    id: string
    /** 卡面显示名 */
    name: string
    /** 部署阶段打出所需费用 */
    cost: number
}

export interface TdGeneralCard extends TdCardCommon {
    kind: 'general'
    generalId: string
    star: TdStar
    /** 部署占用，等于星级 */
    deploy: number
    /** 主将：第一次三选一选定的武将，体力上限 +1 / 费用 0 / 战斗开始必定在手牌 */
    isMain?: boolean
}

export interface TdSpellCard extends TdCardCommon {
    kind: 'spell'
    /** 同一张术法的家族名，基础版与进阶版共用（升级时按它配对） */
    family: string
    tier: TdTier
    target: TdSpellTarget
    text: string
    effect: TdSpellEffect
}

export interface TdTacticCard extends TdCardCommon {
    kind: 'tactic'
    /** 对应爬塔 TACTICS 里的战法键 */
    tacticKey: string
    text: string
}

export interface TdSkillCard extends TdCardCommon {
    kind: 'skill'
    skillId: string
    /** 技能原属武将，用于取技能文本 */
    generalId: string
    text: string
}

export interface TdEquipmentCard extends TdCardCommon {
    kind: 'equipment'
    cardName: EquipmentCardName
    slot: EquipSlot.WEAPON | EquipSlot.ARMOR
    text: string
}

export interface TdExtraHandCard extends TdCardCommon {
    kind: 'extraHand'
    cardName: BasicCardName | TrickCardName
    text: string
}

export type TdCard =
    | TdGeneralCard
    | TdSpellCard
    | TdTacticCard
    | TdSkillCard
    | TdEquipmentCard
    | TdExtraHandCard

/** 战斗类型：普通 / 精英 / 首领，与环位固定对应 */
export type TdBattleKind = 'normal' | 'elite' | 'boss'

/** 波次表里的一个敌人 */
export interface TdWaveEntry {
    star: TdStar
    /** 同轮同星级的数量，默认 1 */
    count?: number
    /** 敌人武将 id；缺省时由 td-battle 按星级随机组配 */
    generalId?: string
    /** 敌人额外携带的战法键 */
    tacticKeys?: string[]
    /** 敌人额外携带的装备 */
    equip?: EquipmentCardName
}

/** 波次表的一行：第 round 轮到场 */
export interface TdWave {
    round: number
    entries: TdWaveEntry[]
}

/** 一场战役（= 一环的战斗节点）的建局参数 */
export interface TdBattleSpec {
    ring: number
    kind: TdBattleKind
    label: string
    waves: TdWave[]
}

/**
 * 单局状态（P0 只定形状，P1 才由 td-run 填充）。
 *
 * 军团卡池三区与设计稿 §2.3 一一对应：pool / discard / consumed，hand 是本轮抽到的 5 张。
 */
export interface TdRunState {
    seed: number
    /** 0–5，累加生效 */
    difficulty: number
    /** 当前环，1–10 */
    ring: number
    /** 帅旗耐久，≤ 0 即整场失败 */
    flagHp: number
    gold: number
    /** 本轮可用费用（含结转） */
    fee: number
    /** 当前轮次，从 1 开始 */
    round: number
    pool: TdCard[]
    discard: TdCard[]
    consumed: TdCard[]
    hand: TdCard[]
    /** 各层已部署的武将卡 id */
    deployment: Record<TdFloor, string[]>
    /** 武将卡的当前体力；武将卡回池时清空 */
    hpByCardId: Record<string, number>
    /** 各层已施加的战法键，每层最多 3 个 */
    tacticsByFloor: Record<TdFloor, string[]>
}

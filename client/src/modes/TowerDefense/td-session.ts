/**
 * 塔防：单局会话（页面与战斗之间的交接）。
 *
 * 页面在内存里持有一份 `TdSession`，同时写 localStorage 兜刷新；单层战斗交给 GamePage 驱动，
 * 打完 `settle` 回写战场后继续下一层——所以战斗期间**不能**重建 run，只能写回同一份会话。
 *
 * 存档带 `schemaVersion`：读档一律先过 `migrateSessionPayload`，缺字段补默认、版本超前直接拒绝，
 * 不要指望"结构没变"。旧 key（`.v1`）仍会兜底读一次，读到就搬到新 key 并清掉。
 */
import { readStorageItem, writeStorageItem, removeStorageItem } from '../../engine/storage-keys'
import { beginDraft, createTdRun, beginRingField, finishRingField, type TdRun } from './td-run'
import { openingDeploy, cOf, sOf, type TdFieldState } from './td-battle'
import { FLAG_HP, RING_BATTLES } from './td-tables'
import { createRoguelikeDeck } from '../Roguelike/roguelike-cards'
import { TD_FLOOR_LABEL, type TdFloor } from './td-types'

/** 存档格式版本；加字段 / 改字段都加一，并在 `migrateSessionPayload` 里补对应分支 */
export const TD_SESSION_VERSION = 3
export const TD_SESSION_KEY = 'sgsoffline.towerDefenseRun'
/** 旧存档位置（key 曾带 `.v1` 后缀）；只读不写，读到后搬到 TD_SESSION_KEY */
export const TD_SESSION_LEGACY_KEYS = ['sgsoffline.towerDefenseRun.v1'] as const

/** 一场单层战斗的记录（塔防页"战斗记录"面板的数据源） */
export interface TdFloorRecord {
    ring: number
    round: number
    floor: TdFloor
    floorLabel: string
    /** 战前本层我方单位数 */
    allies: number
    /** 战前本层敌方星级之和 */
    stars: number
    /** 打完后本层是否已无存活敌人 */
    cleared: boolean
    /** 本场结束时帅旗耐久（与战前相减即这一场掉了多少） */
    flagHp: number
}

export interface TdSession {
    /** 存档格式版本，见 TD_SESSION_VERSION */
    schemaVersion: number
    run: TdRun
    /** 当前环的战场；在补给节点阶段为 null */
    field: TdFieldState | null
    /** 本轮战斗阶段还没打的层（按从下到上的顺序） */
    pendingFloors: TdFloor[]
    /** 本局打过的单层战斗，按时间顺序；只保留最近 RECORDS_LIMIT 条 */
    records: TdFloorRecord[]
    savedAt: number
}

/** 战斗记录只留最近这么多条，避免存档无限长 */
export const TD_RECORD_LIMIT = 40

let current: TdSession | null = null

/**
 * 把任意存档内容归一成当前版本；结构不可用或版本超前时返回 null（页面按"没有存档"处理）。
 * 纯函数，不碰 localStorage，检查可以直接喂 JSON。
 */
export function migrateSessionPayload(raw: unknown): TdSession | null {
    if (!raw || typeof raw !== 'object') return null
    const data = raw as Partial<TdSession> & { run?: Partial<TdRun> }
    const run = data.run as TdRun | undefined
    if (!run || !Array.isArray(run.map) || run.map.length === 0) return null

    const version = typeof data.schemaVersion === 'number' ? data.schemaVersion : 1
    // 比当前版本新：不做降级覆盖，交给页面当作无存档（旧 key 也不动，免得丢数据）
    if (version > TD_SESSION_VERSION) return null

    // v1 → v2：宝箱 / 商店 / 公有牌堆 / 战斗记录都是后加的，缺了就补默认值
    const legacy = run as Partial<TdRun>
    run.chest = legacy.chest ?? null
    run.shop = legacy.shop ?? null
    run.shopBought = legacy.shopBought ?? []
    run.publicDeck = legacy.publicDeck ?? createRoguelikeDeck()
    if (typeof run.difficulty !== 'number') run.difficulty = 0
    run.difficulty = Math.max(0, Math.min(5, run.difficulty))
    if (!Array.isArray(run.log)) run.log = []

    // v2 → v3：战场新增 opening（开场部署标记），旧战场默认不是开场部署
    if (data.field && typeof data.field === 'object') {
        const field = data.field as Partial<TdFieldState>
        if (typeof field.opening !== 'boolean') field.opening = false
    }

    const records = Array.isArray(data.records) ? data.records.filter(isFloorRecord) : []

    return {
        schemaVersion: TD_SESSION_VERSION,
        run,
        field: data.field ?? null,
        pendingFloors: Array.isArray(data.pendingFloors) ? data.pendingFloors as TdFloor[] : [],
        records: records.slice(-TD_RECORD_LIMIT),
        savedAt: typeof data.savedAt === 'number' ? data.savedAt : Date.now(),
    }
}

function isFloorRecord(value: unknown): value is TdFloorRecord {
    if (!value || typeof value !== 'object') return false
    const r = value as Partial<TdFloorRecord>
    return typeof r.ring === 'number' && typeof r.round === 'number' && typeof r.floor === 'string'
}

/** 是否有塔防单层战斗正在 GamePage 里进行（结算页据此决定回跳哪个模式） */
let tdBattleActive = false

export function markTdBattleActive(active: boolean): void {
    tdBattleActive = active
}

export function isTdBattleActive(): boolean {
    return tdBattleActive
}

export function getTdSession(): TdSession | null {
    return current
}

/** 单层战斗顶部信息条的取数：GamePage 只负责渲染，口径留在这里好被检查覆盖 */
export interface TdBattleBarInfo {
    /** 本局难度 0–5 */
    difficulty: number
    /** 帅旗剩余耐久与上限 */
    flagHp: number
    flagMax: number
    /** 当前环 / 总环数 */
    ring: number
    ringTotal: number
    /** 本环第几轮 */
    round: number
    /** 正在打的那一层（`pendingFloors[0]`）；没有时为空 */
    floor: TdFloor | null
    floorLabel: string | null
    /** S：本层敌方上行值之和 */
    s: number | null
    /** C：本层我方牵制值之和（纯按武将定位 + 星级推导，术法不再加 C） */
    c: number | null
    /** S < C：这一层已被牵制 */
    contained: boolean
    /** 本轮部署剩余费用 */
    fee: number
}

/**
 * 取顶部信息条要显示的值；没有战场（补给节点、已收环）时返回 null，
 * 于是战斗界面只在"单层战斗进行中"出现这一条。
 */
export function tdBattleBarInfo(session: TdSession | null = current): TdBattleBarInfo | null {
    const field = session?.field
    if (!field) return null
    const floor = session?.pendingFloors[0] ?? null
    const s = floor ? sOf(field, floor) : null
    const c = floor ? cOf(field, floor) : null
    return {
        difficulty: field.difficulty,
        flagHp: field.flagHp,
        flagMax: FLAG_HP,
        ring: field.ring,
        ringTotal: RING_BATTLES.length,
        round: field.round,
        floor,
        floorLabel: floor ? TD_FLOOR_LABEL[floor] : null,
        s,
        c,
        contained: s !== null && c !== null && s < c,
        fee: field.fee,
    }
}

export function startTdSession(seed: number, difficulty: number): TdSession {
    const run = createTdRun(seed, difficulty)
    beginDraft(run)
    const session: TdSession = {
        schemaVersion: TD_SESSION_VERSION,
        run,
        field: null,
        pendingFloors: [],
        records: [],
        savedAt: Date.now(),
    }
    current = session
    saveTdSession()
    return session
}

/** 进环：建战场 + 开场部署（第 1 轮敌袭前的那一次） */
export function openRingBattle(session: TdSession): TdFieldState {
    const field = beginRingField(session.run)
    openingDeploy(field)
    session.field = field
    saveTdSession()
    return field
}

/** 收环：写回卡池 / 帅旗 / 金币，然后清掉战场 */
export function closeRingBattle(session: TdSession): void {
    if (!session.field) return
    finishRingField(session.run, session.field)
    session.field = null
    session.pendingFloors = []
    saveTdSession()
}

/** 本轮战斗阶段要从哪些层开打：双方都有存活单位的层才算 */
export function floorsToFight(field: TdFieldState): TdFloor[] {
    return (['lower', 'middle', 'upper'] as TdFloor[]).filter(floor =>
        field.units.some(u => !u.enemy && u.floor === floor && u.hp > 0)
        && field.units.some(u => u.enemy && u.floor === floor && u.hp > 0))
}

export function floorLabel(floor: TdFloor): string {
    return TD_FLOOR_LABEL[floor]
}

/** 记一场单层战斗的结果；超过 TD_RECORD_LIMIT 时丢掉最早的 */
export function recordFloorBattle(session: TdSession, record: TdFloorRecord): void {
    session.records.push(record)
    if (session.records.length > TD_RECORD_LIMIT) {
        session.records.splice(0, session.records.length - TD_RECORD_LIMIT)
    }
}

export function saveTdSession(): void {
    if (!current) return
    current.schemaVersion = TD_SESSION_VERSION
    current.savedAt = Date.now()
    const store = typeof localStorage !== 'undefined' ? localStorage : null
    if (!store) return
    writeStorageItem(store, TD_SESSION_KEY, JSON.stringify(current))
}

export function loadTdSession(): TdSession | null {
    if (current) return current
    const store = typeof localStorage !== 'undefined' ? localStorage : null
    if (!store) return null
    try {
        const raw = readStorageItem(store, TD_SESSION_KEY)
        const legacyKey = raw ? null : TD_SESSION_LEGACY_KEYS.find(key => Boolean(readStorageItem(store, key))) ?? null
        const text = raw ?? (legacyKey ? readStorageItem(store, legacyKey) : null)
        if (!text) return null
        const session = migrateSessionPayload(JSON.parse(text))
        if (!session) return null
        current = session
        saveTdSession()
        // 旧 key 只读一次；搬完就清掉，免得下次又读到旧版本
        if (legacyKey) removeStorageItem(store, legacyKey)
        return session
    } catch {
        return null
    }
}

export function clearTdSession(): void {
    current = null
    const store = typeof localStorage !== 'undefined' ? localStorage : null
    if (!store) return
    removeStorageItem(store, TD_SESSION_KEY)
    for (const key of TD_SESSION_LEGACY_KEYS) removeStorageItem(store, key)
}

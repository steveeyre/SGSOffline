import { enterDiscardPile } from '../../engine/game-actions/card-loss-hooks'
/**
 * 塔防模式：战场状态机（敌袭 / 部署 / 战斗三个阶段）。
 *
 * 规则口径见 docs/design/mode-roguelike-tower-defense.md §2.2–§2.3。
 * 本文件只负责"层"这一侧：S / C 判定、上行、帅旗伤害、费用与抽牌、部署合法性；
 * 单层里的三国杀对局由注入的 `TdFighter` 负责（正式局交给界面驱动，检查与自对弈用算法驱动）。
 */
import { Card, EquipmentCardName } from 'sgsoffline-shared'
import { getGeneralById } from '../../engine/generals'
import { archetypeOf } from '../../engine/general-archetypes'
import { randomInt, setRandomSeed, shuffleInPlace } from '../../engine/rng'
import { createRoguelikeDeck } from '../Roguelike/roguelike-cards'
import { createInitialPool, oneStarGeneralPool, TD_ENEMY_EQUIPMENT_POOL } from './td-cards'
import {
    FEE_PER_ROUND,
    FLAG_DAMAGE,
    FLAG_HP,
    HAND_DRAW,
    INITIAL_DEPLOY_VALUE,
    MAX_DEPLOY_VALUE,
    STALEMATE_LIMIT,
    contentionOf,
    speedOf,
} from './td-tables'
import { totalStarsOfRing, wavesOfRing } from './td-waves'
import {
    TD_DEPLOY_FLOORS,
    TD_FLOORS,
    TD_FLOOR_LABEL,
    type TdCard,
    type TdFloor,
    type TdStar,
    type TdWave,
} from './td-types'
import { TACTICS, rareRecruitPoolIds } from '../Roguelike/roguelike-run'
import { ENEMY_TACTICS } from '../Roguelike/roguelike-battle'
import { restoreAfterBattle } from './td-pool'

export type TdPhase = 'raid' | 'deploy' | 'battle' | 'cleared' | 'failed'

export interface TdUnit {
    uid: string
    generalId: string
    name: string
    star: TdStar
    enemy: boolean
    floor: TdFloor
    hp: number
    maxHp: number
    /** 牵制值：按主分类与星级推导（敌方不参与 C，但它自己也要算速度） */
    contention: number
    speed: number
    skillIds: string[]
    tacticKeys: string[]
    /** 由哪张军团卡部署而来；鸣金把它收回手牌时靠它对回原卡 */
    cardId?: string
    /** 已挂上的装备卡（卡 id 与名称） */
    equips?: string[]
    /** 敌方单位开局携带的装备名（由单层建局转成引擎装备，不占公有牌堆） */
    equipName?: EquipmentCardName
}

export interface TdFieldState {
    seed: number
    ring: number
    /** 单局难度 0–5；战场侧沿用难度 0 的"战后回血"与层战斗的敌人修正 */
    difficulty: number
    /** 当前轮次，1 起 */
    round: number
    /** 是否已经做过开场部署（第 1 轮敌袭前的那一次） */
    opened: boolean
    /** 当前部署阶段是不是"开场部署"（第 1 轮敌袭之前那次） */
    opening: boolean
    /** 本环的波次表 */
    waves: TdWave[]
    phase: TdPhase
    units: TdUnit[]
    flagHp: number
    fee: number
    /** 公有牌堆：敌我共用，跨层、跨轮保留（本环打完才随战役结束） */
    publicDeck: Card[]
    pool: TdCard[]
    discard: TdCard[]
    consumed: TdCard[]
    hand: TdCard[]
    /** 本环各层部署值（筑垒可加，初始 3） */
    deployValue: Record<TdFloor, number>
    /** 「疑兵」：该层到这个轮次为止都不参与上行判定（含端点） */
    blockUntil: Record<TdFloor, number>
    /** 相持计数：同一层连续几场战斗双方都没有阵亡（满 2 次即破阵，见 applyFloorResult） */
    stalemate: Record<TdFloor, number>
    /** 「犒功」：该层击杀的收益（部署值 +1 / 进阶版再回血） */
    killDeploy: Partial<Record<TdFloor, { healOnKill: boolean }>>
    /** 「缓兵」：键是波次原始轮次，值是推迟的轮数 */
    waveDelay: Record<number, number>
    /** 各层已施加的战法键，每层最多 3 个 */
    tactics: Record<TdFloor, string[]>
    /** 「鸣金+」给的免费再部署卡 id（本场有效） */
    freeNextDeploy: string[]
    /** 已挂在武将身上的装备卡本体；武将阵亡时这些卡进弃牌堆 */
    attached: TdCard[]
    log: string[]
}

export interface TdFightResult {
    /** 存活我方单位的新体力，按 uid */
    allyHp: Record<string, number>
    /** 战斗结束后仍存活的敌人 uid */
    enemyAlive: string[]
    /** 战斗结束后仍存活的我方 uid */
    allyAlive: string[]
    /** 我方是否清空了本层 */
    cleared: boolean
}

/** 单层战斗：正式局由界面驱动，检查与自对弈由算法驱动 */
export type TdFighter = (floor: TdFloor, allies: TdUnit[], enemies: TdUnit[]) => TdFightResult

let unitSeq = 0
function nextUid(): string {
    return `td_u_${++unitSeq}`
}

function categoryOf(generalId: string) {
    return archetypeOf(generalId)?.category ?? '特殊'
}

function makeUnit(generalId: string, star: TdStar, enemy: boolean, floor: TdFloor): TdUnit | null {
    const def = getGeneralById(generalId)
    if (!def) return null
    const maxHp = def.startingHp ?? def.maxHp ?? 4
    return {
        uid: nextUid(),
        generalId,
        name: def.name,
        star,
        enemy,
        floor,
        hp: maxHp,
        maxHp,
        contention: contentionOf(star, categoryOf(generalId)),
        speed: speedOf(star, categoryOf(generalId)),
        skillIds: [],
        tacticKeys: [],
    }
}

/** 敌人按星级取将：1★ 普通池、2★ 与 3★ 稀有池 */
function enemyGeneralFor(star: TdStar): string {
    const pool = star === 1 ? oneStarGeneralPool() : rareRecruitPoolIds()
    if (pool.length === 0) return 'guanyu'
    return pool[randomInt(pool.length)]
}

/** 敌方战法只从共同战法池里有实际建局修正的条目里抽，避免抽到空修正占位 */
const ENEMY_TACTIC_KEYS = TACTICS
    .filter(t => {
        const mods = ENEMY_TACTICS[t.label]
        return !!mods && Object.keys(mods).length > 0
    })
    .map(t => t.key)

function enemyPickHash(state: TdFieldState, placed: number, salt: number): number {
    return (state.seed * 31 + state.ring * 131 + state.round * 977 + placed * 37 + salt * 17) >>> 0
}

/** 2★ 精英带 1 条战法 + 1 件装备，3★ 首领导 2 条战法 + 1 件装备；确定性取自种子与波次位置 */
function equipEnemyComposition(state: TdFieldState, unit: TdUnit, placed: number): void {
    if (unit.star < 2) return
    if (unit.tacticKeys.length === 0 && ENEMY_TACTIC_KEYS.length > 0) {
        const count = Math.min(unit.star === 3 ? 2 : 1, ENEMY_TACTIC_KEYS.length)
        const hash = enemyPickHash(state, placed, 1)
        const picked: string[] = []
        for (let k = 0; k < count; k++) {
            const key = ENEMY_TACTIC_KEYS[(hash + k * 7) % ENEMY_TACTIC_KEYS.length]
            if (!picked.includes(key)) picked.push(key)
        }
        unit.tacticKeys = picked
    }
    if (!unit.equipName && TD_ENEMY_EQUIPMENT_POOL.length > 0) {
        const hash = enemyPickHash(state, placed, 2)
        unit.equipName = TD_ENEMY_EQUIPMENT_POOL[hash % TD_ENEMY_EQUIPMENT_POOL.length].name
    }
}

export interface TdFieldSeed {
    /** 从单局带进来的军团卡池；缺省时按种子新建一份初始 8 张 */
    pool?: TdCard[]
    /** 从单局带过来的公有牌堆（已被商店删 / 加 / 升级过）；缺省时新建 52 张 */
    publicDeck?: Card[]
    /** 从上一环带过来的帅旗耐久；缺省 10 */
    flagHp?: number
    /** 从单局带过来的金币与难度（只用于展示，不参与战场结算） */
    gold?: number
    difficulty?: number
}

export function createField(seed: number, ring: number, opts: TdFieldSeed = {}): TdFieldState {
    setRandomSeed(seed)
    const zero = { lower: 0, middle: 0, upper: 0, flag: 0 } as Record<TdFloor, number>
    return {
        seed,
        ring,
        round: 1,
        opened: false,
        opening: false,
        waves: wavesOfRing(ring),
        phase: 'raid',
        units: [],
        flagHp: opts.flagHp ?? FLAG_HP,
        difficulty: Math.max(0, Math.min(5, opts.difficulty ?? 0)),
        fee: 0,
        publicDeck: opts.publicDeck ? [...opts.publicDeck] : createRoguelikeDeck(),
        pool: opts.pool ? [...opts.pool] : createInitialPool(seed),
        discard: [],
        consumed: [],
        hand: [],
        deployValue: {
            lower: INITIAL_DEPLOY_VALUE,
            middle: INITIAL_DEPLOY_VALUE,
            upper: INITIAL_DEPLOY_VALUE,
            flag: 0,
        },
        blockUntil: { ...zero },
        stalemate: { ...zero },
        killDeploy: {},
        waveDelay: {},
        tactics: { lower: [], middle: [], upper: [], flag: [] },
        freeNextDeploy: [],
        attached: [],
        log: [],
    }
}

// ── 层内统计 ────────────────────────────────────────────

export function unitsOn(state: TdFieldState, floor: TdFloor, side: 'ally' | 'enemy'): TdUnit[] {
    return state.units.filter(u => u.floor === floor && u.enemy === (side === 'enemy') && u.hp > 0)
}

/** S：本层全部敌方单位的星级之和 */
export function sOf(state: TdFieldState, floor: TdFloor): number {
    return unitsOn(state, floor, 'enemy').reduce((s, u) => s + u.star, 0)
}

/** C：本层全部我方单位的牵制值之和；无我方单位的层即 0（设计稿规则 5） */
export function cOf(state: TdFieldState, floor: TdFloor): number {
    return unitsOn(state, floor, 'ally').reduce((s, u) => s + u.contention, 0)
}

export function deployUsed(state: TdFieldState, floor: TdFloor): number {
    return unitsOn(state, floor, 'ally').reduce((s, u) => s + u.star, 0)
}

export function isContained(state: TdFieldState, floor: TdFloor): boolean {
    return sOf(state, floor) < cOf(state, floor)
}

function nextFloorUp(floor: TdFloor): TdFloor | null {
    const i = TD_FLOORS.indexOf(floor)
    return i >= 0 && i < TD_FLOORS.length - 1 ? TD_FLOORS[i + 1] : null
}

// ── 敌袭阶段 ────────────────────────────────────────────

/** 把一个敌人放到下层，然后逐层判定上行；到达帅旗即结算伤害 */
export function placeEnemy(state: TdFieldState, unit: TdUnit): void {
    unit.floor = 'lower'
    state.units.push(unit)
    ascend(state, unit)
}

/** 「疑兵」：这一层在当前轮次是否被禁止上行 */
export function ascendBlocked(state: TdFieldState, floor: TdFloor): boolean {
    return state.round <= (state.blockUntil[floor] ?? 0)
}

/** 从当前层开始逐层判定：S >= C 就上移，直到被牵制或到达帅旗 */
export function ascend(state: TdFieldState, unit: TdUnit): void {
    let guard = 0
    while (guard++ < TD_FLOORS.length + 1) {
        if (unit.floor === 'flag') {
            hitFlag(state, unit)
            return
        }
        if (ascendBlocked(state, unit.floor)) return
        if (!isContained(state, unit.floor)) {
            const up = nextFloorUp(unit.floor)
            if (!up) {
                unit.floor = 'flag'
                hitFlag(state, unit)
                return
            }
            log(state, `${unit.name} 越过${TD_FLOOR_LABEL[unit.floor]}（S ${sOf(state, unit.floor)} ≥ C ${cOf(state, unit.floor)}）`)
            unit.floor = up
            continue
        }
        return
    }
}

function hitFlag(state: TdFieldState, unit: TdUnit): void {
    const dmg = FLAG_DAMAGE[unit.star]
    state.flagHp -= dmg
    unit.hp = 0
    log(state, `${unit.star}★ 敌人漏到帅旗，耐久 -${dmg}（剩 ${state.flagHp}）`)
    if (state.flagHp <= 0) {
        state.flagHp = 0
        state.phase = 'failed'
        log(state, '帅旗耐久归零，整场失败')
    }
}

/** 相持破阵：无视牵制上行一层；上层再上行即到帅旗 */
function breakthrough(state: TdFieldState, unit: TdUnit): void {
    const up = nextFloorUp(unit.floor)
    if (!up) return
    log(state, `${unit.name} 相持破阵：${TD_FLOOR_LABEL[unit.floor]} → ${TD_FLOOR_LABEL[up]}`)
    unit.floor = up
    if (up === 'flag') hitFlag(state, unit)
}

/** 某波次实际到场的轮次（「缓兵」会把整波推后） */
export function arrivalRoundOf(state: TdFieldState, wave: TdWave): number {
    return wave.round + (state.waveDelay[wave.round] ?? 0)
}

/** 本轮到场的敌人：按波次表顺序逐个入下层并判定（被缓兵推迟的波次按新轮次到场） */
export function resolveArrivals(state: TdFieldState): number {
    const waves = state.waves.filter(w => arrivalRoundOf(state, w) === state.round)
    let placed = 0
    for (const wave of waves) {
        for (const entry of wave.entries) {
            const count = entry.count ?? 1
            for (let i = 0; i < count; i++) {
                const gid = entry.generalId ?? enemyGeneralFor(entry.star)
                const unit = makeUnit(gid, entry.star, true, 'lower')
                if (!unit) continue
                unit.tacticKeys = [...(entry.tacticKeys ?? [])]
                equipEnemyComposition(state, unit, placed)
                placeEnemy(state, unit)
                placed++
                if (state.phase === 'failed') return placed
            }
        }
    }
    return placed
}

/**
 * 复核已驻留敌人：从下层到上层、层内按入场顺序。
 *
 * 只有 S ≥ C 才上行；上行后在新的层再判一次，因此一个敌人可能连续上行多层。
 */
export function recheckResident(state: TdFieldState): void {
    for (const floor of ['lower', 'middle', 'upper'] as TdFloor[]) {
        const residents = unitsOn(state, floor, 'enemy')
        for (const unit of residents) {
            if (state.phase === 'failed') return
            if (unit.floor !== floor) continue
            if (ascendBlocked(state, floor)) continue
            if (!isContained(state, floor)) {
                const up = nextFloorUp(floor)
                if (up) {
                    unit.floor = up
                    ascend(state, unit)
                }
            }
        }
    }
}

export function raidPhase(state: TdFieldState): void {
    if (state.phase === 'failed' || state.phase === 'cleared') return
    state.phase = 'raid'
    log(state, `── 第 ${state.round} 轮 · 敌袭 ──`)
    resolveArrivals(state)
    if (state.flagHp <= 0) return
    recheckResident(state)
}

// ── 部署阶段 ────────────────────────────────────────────

/** 抽 5 张：卡池不足时把弃牌堆洗回卡池，本场消耗区不参与 */
export function drawHand(state: TdFieldState): TdCard[] {
    const drawn: TdCard[] = []
    for (let i = 0; i < HAND_DRAW; i++) {
        if (state.pool.length === 0) {
            if (state.discard.length === 0) break
            state.pool = shuffleInPlace([...state.discard])
            state.discard = []
        }
        drawn.push(state.pool.shift() as TdCard)
    }
    state.hand = drawn
    ensureMainInHand(state)
    return state.hand
}

/**
 * 主将必定在手牌：抽完 5 张后，若主将卡不在手里（还在卡池或弃牌堆），
 * 用手里最后一张换进来；被换下的卡回卡池，不丢牌。
 */
function ensureMainInHand(state: TdFieldState): void {
    const main = [...state.pool, ...state.discard].find(c => c.kind === 'general' && c.isMain)
    if (!main || state.hand.some(c => c.id === main.id)) return
    state.pool = state.pool.filter(c => c.id !== main.id)
    state.discard = state.discard.filter(c => c.id !== main.id)
    const displaced = state.hand.pop()
    if (displaced) state.pool.push(displaced)
    state.hand.unshift(main)
}

export function deployPhase(state: TdFieldState): void {
    if (state.phase === 'failed' || state.phase === 'cleared') return
    state.phase = 'deploy'
    state.fee += FEE_PER_ROUND
    log(state, `── 第 ${state.round} 轮 · 部署（费用 ${state.fee}）──`)
    drawHand(state)
}

/** 部署一名武将：费用 = 星级，占用 = 星级，本层部署值不得超标 */
export function deployGeneral(state: TdFieldState, cardId: string, floor: TdFloor): { ok: boolean; error?: string } {
    const card = state.hand.find(c => c.id === cardId)
    if (!card) return { ok: false, error: '这张卡不在手牌里' }
    if (card.kind !== 'general') return { ok: false, error: '只有武将卡可以部署' }
    if (!TD_DEPLOY_FLOORS.includes(floor)) return { ok: false, error: '帅旗不能驻守' }
    // 「鸣金+」把这张武将卡的本次再部署费用降为 0
    const isFree = state.freeNextDeploy.includes(card.id)
    const payCost = isFree ? 0 : card.cost
    if (payCost > state.fee) return { ok: false, error: `费用不足（需要 ${payCost}）` }
    if (deployUsed(state, floor) + card.deploy > state.deployValue[floor]) {
        return { ok: false, error: `本层部署值不足（已用 ${deployUsed(state, floor)} / ${state.deployValue[floor]}）` }
    }
    const unit = makeUnit(card.generalId, card.star, false, floor)
    if (!unit) return { ok: false, error: '武将定义不存在' }
    unit.cardId = card.id
    // 主将：体力上限 +1，上场即满血
    if (card.kind === 'general' && card.isMain) {
        unit.maxHp += 1
        unit.hp = unit.maxHp
    }
    state.fee -= payCost
    state.hand = state.hand.filter(c => c.id !== cardId)
    state.freeNextDeploy = state.freeNextDeploy.filter(id => id !== cardId)
    // 武将卡打出即进本场消耗区：本场洗回也不会再抽到
    state.consumed.push(card)
    state.units.push(unit)
    log(state, `${unit.name} 部署到${TD_FLOOR_LABEL[floor]}`)
    return { ok: true }
}

/** 部署阶段结束：未使用的手牌进弃牌堆（洗回只洗这一区） */
export function endDeployPhase(state: TdFieldState): void {
    if (state.phase !== 'deploy') return
    enterDiscardPile(state, ...state.hand)
    state.hand = []
}

// ── 战斗阶段 ────────────────────────────────────────────

/**
 * 逐层结算：从下层到上层，只有"双方都有存活单位"的层才开打。
 *
 * 打完把存活状态写回战场：敌方全灭则该层清空，我方阵亡则移出战场。
 */
export interface TdFloorOutcome {
    allyHp: Record<string, number>
    allyAlive: string[]
    enemyAlive: string[]
    cleared: boolean
}

/**
 * 把一层对局的结果写回战场：敌方不在存活名单里的判死、我方阵亡的移除并回收装备。
 *
 * `battlePhase`（算法驱动）与页面（玩家驱动）都走这一个函数，避免两套回写口径。
 */
/**
 * 把我方武将身上的装备放回弃牌堆（阵亡 / 鸣金收手共用）。
 * 装备卡本体挂在 `state.attached`，只清 `unit.equips` 不清 `state.attached` 会让整张牌消失。
 */
export function releaseUnitEquipment(state: TdFieldState, unit: TdUnit): void {
    if (!unit.equips?.length) return
    const ids = new Set(unit.equips)
    const gone = state.attached.filter(c => ids.has(c.id))
    if (gone.length > 0) enterDiscardPile(state, ...gone)
    state.attached = state.attached.filter(c => !ids.has(c.id))
    unit.equips = []
}

export function applyFloorResult(state: TdFieldState, floor: TdFloor, out: TdFloorOutcome): void {
    const aliveBefore = {
        ally: state.units.filter(u => !u.enemy && u.floor === floor && u.hp > 0).length,
        enemy: state.units.filter(u => u.enemy && u.floor === floor && u.hp > 0).length,
    }
    for (const unit of state.units) {
        if (unit.floor !== floor) continue
        if (unit.enemy) {
            if (!out.enemyAlive.includes(unit.uid)) unit.hp = 0
        } else if (!out.allyAlive.includes(unit.uid)) {
            unit.hp = 0
            releaseUnitEquipment(state, unit)
        } else if (out.allyHp[unit.uid] !== undefined) {
            unit.hp = Math.max(1, Math.min(unit.maxHp, out.allyHp[unit.uid]))
        }
    }
    if (out.cleared) log(state, `${TD_FLOOR_LABEL[floor]}已清空`)

    // 难度 0 的唯一修正：每场战斗结束后，己方所有存活武将回复 1 点体力（不超上限）
    if (state.difficulty === 0) {
        let healed = 0
        for (const unit of state.units) {
            if (unit.enemy || unit.hp <= 0 || unit.hp >= unit.maxHp) continue
            unit.hp += 1
            healed++
        }
        if (healed > 0) log(state, `难度 0：战后回复 1 点体力（${healed} 名）`)
    }

    // 相持：双方都没人阵亡就算一次；连续 STALEMATE_LIMIT 次，敌人在本场战斗后强行上行一层。
    // 没有这条兜底时，双方都打不死的层会每轮重开一场 40 轮对局，环内永远收不了（P6 里 7/40 环如此）。
    const aliveAfter = {
        ally: state.units.filter(u => !u.enemy && u.floor === floor && u.hp > 0).length,
        enemy: state.units.filter(u => u.enemy && u.floor === floor && u.hp > 0).length,
    }
    const noLoss = aliveBefore.ally > 0 && aliveBefore.enemy > 0
        && aliveBefore.ally === aliveAfter.ally && aliveBefore.enemy === aliveAfter.enemy
    state.stalemate[floor] = noLoss ? state.stalemate[floor] + 1 : 0
    if (state.stalemate[floor] >= STALEMATE_LIMIT) {
        state.stalemate[floor] = 0
        log(state, `相持 ${STALEMATE_LIMIT} 场仍未分胜负：${TD_FLOOR_LABEL[floor]}敌军破阵`)
        for (const unit of unitsOn(state, floor, 'enemy')) {
            if (unit.hp > 0) breakthrough(state, unit)
        }
    }
}

export function battlePhase(state: TdFieldState, fight: TdFighter): void {
    if (state.phase === 'failed' || state.phase === 'cleared') return
    state.phase = 'battle'
    for (const floor of ['lower', 'middle', 'upper'] as TdFloor[]) {
        const allies = unitsOn(state, floor, 'ally')
        const enemies = unitsOn(state, floor, 'enemy')
        if (allies.length === 0 || enemies.length === 0) continue
        log(state, `── 第 ${state.round} 轮 · ${TD_FLOOR_LABEL[floor]}战斗 ──`)
        const result = fight(floor, allies, enemies)
        applyFloorResult(state, floor, result)
        // 相持破阵 / 敌人突入可能已让帅旗归零：后面的层不再继续打
        if ((state.phase as TdPhase) === 'failed') return

        // 「犒功」：本场累计——本层每击杀一名敌人，部署值 +1（进阶版再让存活武将回 1 点）
        const killed = enemies.filter(u => !result.enemyAlive.includes(u.uid)).length
        const killBonus = state.killDeploy[floor]
        if (killBonus && killed > 0) {
            state.deployValue[floor] = Math.min(MAX_DEPLOY_VALUE, state.deployValue[floor] + killed)
            log(state, `犒功：${TD_FLOOR_LABEL[floor]}部署值 +${killed}（${state.deployValue[floor]}）`)
            if (killBonus.healOnKill) {
                for (const unit of allies) {
                    if (unit.hp > 0) unit.hp = Math.min(unit.maxHp, unit.hp + 1)
                }
            }
        }
    }
}

// ── 轮推进 ──────────────────────────────────────────────

/** 本环是否已经打完：所有波次都已到场（含被缓兵推迟的），且场上没有存活敌人 */
export function ringIsCleared(state: TdFieldState): boolean {
    const lastRound = state.waves.reduce((m, w) => Math.max(m, arrivalRoundOf(state, w)), 0)
    if (state.round <= lastRound) return false
    return state.units.every(u => u.enemy === false || u.hp <= 0)
}

/** 走完一轮（不含部署阶段的操作） */
export function endRound(state: TdFieldState): void {
    if (state.phase === 'failed') return
    state.round++
    if (ringIsCleared(state)) {
        state.phase = 'cleared'
        log(state, '本环敌人全部清空')
    }
}

function log(state: TdFieldState, text: string): void {
    state.log.push(text)
}

/** 调试与自对弈用：本环总星（不依赖战场） */
export function ringStarTotal(ring: number): number {
    return totalStarsOfRing(ring)
}

// ── 轮推进编排 ──────────────────────────────────────────

/**
 * 自动部署（仅自对弈 / 检查用）：每次挑当前 C 最弱的层放一张武将卡。
 *
 * 正式局由玩家自己决定放哪层，这里只是一个能跑通的启发式。
 */
export function autoDeploy(state: TdFieldState): number {
    let placed = 0
    let guard = 0
    while (guard++ < 20) {
        const generals = state.hand.filter(c => c.kind === 'general')
        if (generals.length === 0) break
        const floors = [...TD_DEPLOY_FLOORS].sort((a, b) => (cOf(state, a) - sOf(state, a)) - (cOf(state, b) - sOf(state, b)))
        let done = false
        for (const card of generals) {
            for (const floor of floors) {
                if (deployGeneral(state, card.id, floor).ok) {
                    placed++
                    done = true
                    break
                }
            }
            if (done) break
        }
        if (!done) break
    }
    return placed
}

/**
 * 开场部署：第 1 轮敌袭之前的一次部署。
 *
 * 没有这一步，第一波敌人会在玩家还没放人时直接判定上行——那不是难度，是顺序错误。
 */
export function openingDeploy(state: TdFieldState, deploy?: (state: TdFieldState) => void): void {
    if (state.opened || state.phase === 'failed' || state.phase === 'cleared') return
    state.opened = true
    state.opening = true
    state.phase = 'deploy'
    state.fee += FEE_PER_ROUND
    log(state, `── 开场部署（费用 ${state.fee}）──`)
    drawHand(state)
    // 交互式路径停在开场部署等玩家落子；自动路径由调用方紧接着 finishOpeningDeploy
    deploy?.(state)
}

/** 结束开场部署：未用手牌进弃牌堆并退出 opening 标记（之后才进第 1 轮敌袭） */
export function finishOpeningDeploy(state: TdFieldState): void {
    if (!state.opening) return
    endDeployPhase(state)
    state.opening = false
}

/**
 * 下一批还会到场的波次所在轮次。
 *
 * 开场部署发生在第 1 轮敌袭之前，本轮波次尚未到场，所以就是 state.round；
 * 正常部署发生在本轮敌袭之后，下一批到场的是下一轮（state.round + 1）。
 * 「疑兵」「缓兵」都以这个轮次为起点，不能直接写 state.round。
 */
export function nextRaidRound(state: TdFieldState): number {
    return state.opening ? state.round : state.round + 1
}

/** 走完一轮：敌袭 → 部署（含可选自动部署）→ 战斗 → 进入下一轮 */
export function advanceRound(state: TdFieldState, fight: TdFighter, deploy?: (state: TdFieldState) => void): void {
    raidPhase(state)
    if (state.phase === 'failed') return
    deployPhase(state)
    deploy?.(state)
    endDeployPhase(state)
    battlePhase(state, fight)
    endRound(state)
}

/** 跑完一整环；返回实际推进的轮数 */
export function runRing(state: TdFieldState, fight: TdFighter, deploy?: (state: TdFieldState) => void): number {
    let advanced = 0
    openingDeploy(state, deploy)
    finishOpeningDeploy(state)
    while (state.phase !== 'failed' && state.phase !== 'cleared') {
        if (state.round > state.waves.length + 30) break
        advanceRound(state, fight, deploy)
        advanced++
    }
    // 一场战役（= 一环）打完：卡池三区并回卡池，武将与技能的临时挂载清空
    if (state.phase === 'cleared') restoreAfterBattle(state)
    return advanced
}

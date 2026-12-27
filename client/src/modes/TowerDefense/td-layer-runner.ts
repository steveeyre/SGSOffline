/**
 * 塔防：单层战斗的建局与回收。
 *
 * 每层独立建一局（设计稿 §2.3）：只放该层的我方与敌人，打到分出胜负，
 * 然后把体力与公有牌堆写回。正式局里 `fight` 由界面驱动；这里提供的是
 * 算法驱动版（双方都交给 AI），供检查与自对弈复用。
 */
import { Card, Faction, GameState } from 'sgsoffline-shared'
import {
    ENEMY_TACTICS,
    KILL_VICTORY,
    beginRoguelikeBattle,
    victoryLabel,
    type BattleResult,
    type BattleSession,
} from '../Roguelike/roguelike-battle'
import { TACTICS, makeConsumableCard, tacticEffects } from '../Roguelike/roguelike-run'
import { runSelfPlayStep } from '../../engine/selfplay-step'
import { attachTdSeats, markTdBattle } from './td-turn'
import { tdDifficultyModifiers } from './td-tables'
import { TD_ENEMY_EQUIPMENT_POOL } from './td-cards'
import { TD_FLOOR_LABEL, type TdBattleKind, type TdFloor } from './td-types'
import type { TdUnit, TdFighter } from './td-battle'

export interface TdLayerInput {
    /** 公有牌堆（本层独占一份拷贝，打完回写） */
    deck: Card[]
    allies: TdUnit[]
    enemies: TdUnit[]
    seed: number
    label: string
    /** 单局难度 0–5；敌人手牌 / 摸牌 / 体力上限 / 额外战法 / 首领封技能都在这里落地 */
    difficulty?: number
    /** 本层属于哪一种战役；难度 4 的额外敌方战法只给精英与首领 */
    kind?: TdBattleKind
    /** 本层已施加的战法键（`state.tactics[floor]`），按持有者视角转成我方战法 */
    tactics?: string[]
}

export interface TdLayerOutput {
    result: BattleResult
    /** 战后公有牌堆（牌堆 + 弃牌堆 + 离场单位手里的牌 + 装备 + 判定区） */
    deck: Card[]
    /** 按 uid 回写的我方体力 */
    allyHp: Record<string, number>
    /** 仍然存活的我方 / 敌方 uid */
    allyAlive: string[]
    enemyAlive: string[]
    cleared: boolean
    /** 本次跑了多少步，便于排查卡死 */
    steps: number
}

const MAX_STEPS = 20000

/** 速度降序 → 星级降序 → 我方先 → 登场顺序；站位不参与 */
export function orderSeatsBySpeed(units: TdUnit[]): TdUnit[] {
    return units
        .map((u, i) => ({ u, i }))
        .sort((a, b) =>
            b.u.speed - a.u.speed
            || b.u.star - a.u.star
            || Number(a.u.enemy) - Number(b.u.enemy)
            || a.i - b.i)
        .map(x => x.u)
}

/** 把这场对局里所有还没回到牌堆的牌收回来，保证层间张数守恒 */
export function collectTdBattleDeck(state: GameState, excludeIds: Set<string> = new Set()): Card[] {
    const out: Card[] = []
    const pushCard = (card: Card | undefined) => {
        if (!card || excludeIds.has(card.id)) return
        // 木牛流马等宝物下面压着的牌也是公有牌堆的一部分：收回来时拆成独立牌，避免丢牌或重复计数
        const under = card.underCards ?? []
        if (under.length > 0) {
            for (const c of under) pushCard(c)
            card.underCards = []
        }
        out.push(card)
    }
    for (const card of [...state.deck, ...state.discard]) pushCard(card)
    for (const g of state.generals) {
        for (const card of [...g.hand, ...g.judgeZone]) pushCard(card)
        const equip = g.equip as unknown as Record<string, Card | undefined>
        for (const slot of ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const) {
            pushCard(equip[slot])
        }
    }
    return out
}

function drive(session: BattleSession): number {
    let steps = 0
    while (steps < MAX_STEPS) {
        if (session.finished()) break
        session.beforeAct()
        const step = runSelfPlayStep(session.state)
        steps++
        if (step.outcome === 'stuck') break
    }
    return steps
}

export interface TdLayerHandoff {
    session: BattleSession
    /** 界面打完一局后调用：把体力、存活状态与牌堆回收成层结算结果 */
    settle: (result: BattleResult) => TdLayerOutput
    /** 本场实际生效的敌方战法（难度 4 追加的那条也在这里，供界面提示） */
    enemyTactics: string[]
}

/** 难度 4 的额外敌方战法：只从有真实结算效果的条目里抽，按种子取稳定结果 */
function extraEnemyTactic(seed: number): string {
    const pool = Object.entries(ENEMY_TACTICS)
        .filter(([, mods]) => Object.keys(mods).length > 0)
        .map(([label]) => label)
    if (pool.length === 0) return ''
    return pool[Math.abs(seed) % pool.length]
}

/**
 * 难度 5：首领战斗开始时封印我方一个技能。
 *
 * 规则写的是"玩家选取"，但塔防的单层战斗没有战前选技界面（且技能在战斗开始时才装载），
 * 这里按"技能最多者优先、同数按 uid 靠前"确定地封印一个，保证批量可复现；
 * 界面要接管选技时只需把这里换成入参。
 */
function sealOneSkill(allies: TdUnit[]): { uid: string; removed: string } | null {
    const holder = allies
        .filter(u => u.skillIds.length > 0)
        .sort((a, b) => b.skillIds.length - a.skillIds.length || a.uid.localeCompare(b.uid))[0]
    if (!holder) return null
    return { uid: holder.uid, removed: holder.skillIds[0] }
}

/**
 * 交互式单层战斗：建局 + 座次 + 结算回写，一次给全。
 *
 * 与 `fightTdLayer` 共用同一套建局参数——正式局由 GamePage 逐步驱动 `session`，
 * 检查与自对弈直接 `drive(session)`；两条路径的胜负口径只此一份。
 */
export function beginTdLayerBattle(input: TdLayerInput): TdLayerHandoff {
    const seated = orderSeatsBySpeed([...input.allies, ...input.enemies])
    const allyOrder = seated.filter(u => !u.enemy)
    const enemyOrder = seated.filter(u => u.enemy)
    const mods = tdDifficultyModifiers(input.difficulty ?? 0)
    const kind: TdBattleKind = input.kind ?? 'normal'

    // 我方战法：塔防按 key 记账，战斗层按 label 认账
    const tacticLabels = (input.tactics ?? [])
        .map(key => TACTICS.find(t => t.key === key)?.label)
        .filter((label): label is string => !!label)

    // 难度 4：精英 / 首领层多给敌方一条随机战法
    const extra = mods.eliteBossExtraTactic && kind !== 'normal' ? extraEnemyTactic(input.seed) : ''

    // 敌人构筑：精英 / 首领单位自带的战法与开局装备落到引擎参数
    // 引擎的敌方战法是全场共享修正（不分座次），这里只取本层最高星级敌人的战法，最多 2 条，
    // 避免多只精英各自带战法时叠成远超单体设计的全局强度。
    const maxEnemyStar = enemyOrder.reduce((m, u) => Math.max(m, u.star), 0)
    const enemyTacticLabels: string[] = []
    for (const u of enemyOrder) {
        if (u.star < maxEnemyStar) continue
        for (const key of u.tacticKeys) {
            if (enemyTacticLabels.length >= 2) break
            const label = TACTICS.find(t => t.key === key)?.label
            if (label && ENEMY_TACTICS[label] && !enemyTacticLabels.includes(label)) enemyTacticLabels.push(label)
        }
    }
    if (extra && !enemyTacticLabels.includes(extra)) enemyTacticLabels.push(extra)
    const enemyEquip: { index: number; card: Card }[] = []
    const tempEquipIds = new Set<string>()
    for (const [i, u] of enemyOrder.entries()) {
        if (!u.equipName) continue
        const poolEntry = TD_ENEMY_EQUIPMENT_POOL.find(e => e.name === u.equipName)
        const card = poolEntry ? makeConsumableCard(poolEntry.key) : undefined
        if (!card) continue
        enemyEquip.push({ index: i, card })
        tempEquipIds.add(card.id)
    }

    // 难度 5：首领战封印我方一个技能（只影响本场，不改战场上的记录）
    const sealed = mods.sealOneSkillAtBoss && kind === 'boss' ? sealOneSkill(allyOrder) : null
    const allySkills = allyOrder.map(u =>
        sealed && u.uid === sealed.uid ? u.skillIds.filter(id => id !== sealed.removed) : u.skillIds)

    const session = beginRoguelikeBattle({
        seed: input.seed,
        deck: input.deck,
        allyIds: allyOrder.map(u => u.generalId),
        allyStartHp: allyOrder.map(u => u.hp),
        allyMaxHp: allyOrder.map(u => u.maxHp),
        allySkills,
        coolIds: enemyOrder.map(u => u.generalId),
        enemyExtraHand: mods.enemyStartHand,
        enemyExtraDraw: mods.enemyDraw,
        enemyExtraMaxHp: mods.enemyMaxHp,
        enemyTactics: enemyTacticLabels,
        enemyEquip,
        maxRounds: 40,
        victory: KILL_VICTORY,
        tactic: tacticEffects(tacticLabels),
        brief: {
            label: input.label,
            env: sealed ? '难度 5：首领战封印我方 1 个技能' : undefined,
            victory: victoryLabel(KILL_VICTORY),
            allyTactics: tacticLabels,
        },
    })

    const state = session.state
    markTdBattle(state)
    attachTdSeats(state, [
        ...allyOrder.map((u, i) => ({ index: i, star: u.star, speed: u.speed })),
        ...enemyOrder.map((u, i) => ({ index: allyOrder.length + i, star: u.star, speed: u.speed })),
    ])

    return {
        session,
        enemyTactics: enemyTacticLabels,
        settle: (result: BattleResult) => {
            const allyHp: Record<string, number> = {}
            allyOrder.forEach((u, i) => {
                allyHp[u.uid] = result.allyHp[i] ?? 0
            })
            const allyAlive = allyOrder.filter((u, i) => (result.allyHp[i] ?? 0) > 0).map(u => u.uid)
            const enemyGenerals = state.generals.filter(g => g.faction === Faction.COOL)
            const enemyAlive = enemyOrder.filter((u, i) => enemyGenerals[i]?.alive).map(u => u.uid)
            return {
                result,
                deck: collectTdBattleDeck(state, tempEquipIds),
                allyHp,
                allyAlive,
                enemyAlive,
                cleared: enemyAlive.length === 0,
                steps: 0,
            }
        },
    }
}

export function fightTdLayer(input: TdLayerInput): TdLayerOutput {
    const handoff = beginTdLayerBattle(input)
    const steps = drive(handoff.session)
    const result = handoff.session.finish()
    return { ...handoff.settle(result), steps }
}

const FLOOR_INDEX: Record<TdFloor, number> = { lower: 0, middle: 1, upper: 2, flag: 3 }

export interface TdFightSource {
    getDeck: () => Card[]
    setDeck: (deck: Card[]) => void
    seed: number
    round: () => number
    label: string
    /** 单局难度；缺省 0 */
    difficulty?: number
    /** 本环战役类型；难度 4 的额外敌方战法据此判断 */
    kind?: TdBattleKind
    /** 本层已施加的战法键；缺省不生效 */
    tactics?: (floor: TdFloor) => string[]
}

/**
 * 把 `fightTdLayer` 包成状态机要的 `TdFighter`：每次调用前取当前公有牌堆，
 * 打完写回。种子按"环 · 轮 · 层"派生，保证同一开局可复现。
 */
export function createTdFighter(src: TdFightSource): TdFighter {
    return (floor, allies, enemies) => {
        const out = fightTdLayer({
            deck: src.getDeck(),
            allies,
            enemies,
            seed: src.seed + src.round() * 100 + FLOOR_INDEX[floor],
            label: `${src.label}·${TD_FLOOR_LABEL[floor]}`,
            difficulty: src.difficulty,
            kind: src.kind,
            tactics: src.tactics?.(floor) ?? [],
        })
        src.setDeck(out.deck)
        return {
            allyHp: out.allyHp,
            allyAlive: out.allyAlive,
            enemyAlive: out.enemyAlive,
            cleared: out.cleared,
        }
    }
}

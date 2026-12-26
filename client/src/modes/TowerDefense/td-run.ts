/**
 * 塔防模式：单局（10 环）的进度状态机。
 *
 * 只负责"走到哪一环、哪一站、金币与帅旗耐久、军团卡池怎么带回下一环"，
 * 战斗本身在 td-battle / td-layer-runner，节点奖励的发放留给页面层。
 * 口径见设计稿 §2.5 单局核心循环、§2.1 大地图。
 */
import { FLAG_HP, battleKindOfRing } from './td-tables'
import { GOLD_BY_BATTLE } from './td-tables'
import {
    TD_BASE_SPELLS,
    TD_EQUIPMENT_POOL,
    TD_EXTRA_HAND_POOL,
    copyCardInstance,
    createInitialPool,
    makeEquipmentCard,
    makeExtraHandCard,
    makeGeneralCard,
    makeSkillCard,
    makeTacticCard,
    oneStarGeneralPool,
    skillChoices,
    tacticChoices,
} from './td-cards'
import {
    EVENT_CATEGORY_LABEL,
    eventGold,
    generateMap,
    rngOf,
    type TdEventCategory,
    type TdRingMap,
    type TdStation,
} from './td-map'
import { createField, type TdFieldState } from './td-battle'
import { restoreAfterBattle } from './td-pool'
import { createRoguelikeDeck } from '../Roguelike/roguelike-cards'
import { rareRecruitPoolIds } from '../Roguelike/roguelike-run'
import { EquipSlot, type Card } from 'sgsoffline-shared'
import type { TdCard, TdSkillCard, TdSpellCard } from './td-types'
import type { TdShop } from './td-shop'

export interface TdDraft {
    /** 三次三选一的候选（每次 3 名 1★ 武将 id），互不重复 */
    rounds: string[][]
    /** 已选定的武将 id，顺序即第 1/2/3 次 */
    picks: string[]
    done: boolean
}

export interface TdRun {
    seed: number
    /** 0–5 */
    difficulty: number
    map: TdRingMap[]
    /** 当前环 1–10 */
    ring: number
    /** 本环选的分支；null = 还没选 */
    branch: 0 | 1 | null
    /** 本环已走完的站数（0–2），走满 2 站才能进战斗 */
    stationIndex: number
    gold: number
    flagHp: number
    pool: TdCard[]
    /** 公有牌堆：敌我共用，跨环携带；商店的删 / 升 / 加牌都落在它上面 */
    publicDeck: Card[]
    /** 开局三选一；没做完时不能进地图 */
    draft: TdDraft | null
    /** 宝箱待选的 3 张技能卡；null = 当前没有开着的宝箱 */
    chest: TdSkillCard[] | null
    /** 当前打开的商店；null = 没在店里 */
    shop: TdShop | null
    /** 已购货位 id：造商店时每店货位 id 唯一，离开再回也不能重复购买 */
    shopBought: string[]
    /** 已经打过并清空的环 */
    clearedRings: number[]
    /** 单局结束（通关或帅旗归零） */
    over: boolean
    won: boolean
    log: string[]
}

export function createTdRun(seed: number, difficulty = 1): TdRun {
    return {
        seed,
        difficulty,
        map: generateMap(seed),
        ring: 1,
        branch: null,
        stationIndex: 0,
        gold: 0,
        flagHp: FLAG_HP,
        pool: createInitialPool(seed),
        publicDeck: createRoguelikeDeck(),
        draft: null,
        chest: null,
        shop: null,
        shopBought: [],
        clearedRings: [],
        over: false,
        won: false,
        log: [],
    }
}

export function currentRingMap(run: TdRun): TdRingMap {
    return run.map[run.ring - 1]
}

export function currentBattleKind(run: TdRun): 'normal' | 'elite' | 'boss' {
    return battleKindOfRing(run.ring)
}

export function branchStations(run: TdRun): TdStation[] {
    if (run.branch === null) return []
    return currentRingMap(run).branches[run.branch]?.stations ?? []
}

export function chooseBranch(run: TdRun, branch: 0 | 1): boolean {
    if (run.over || run.branch !== null) return false
    run.branch = branch
    run.stationIndex = 0
    return true
}

export function currentStation(run: TdRun): TdStation | null {
    if (run.branch === null) return null
    return branchStations(run)[run.stationIndex] ?? null
}

/** 走完当前一站：只推进指针，奖励发放由页面按 station.kind 结算 */
export function advanceStation(run: TdRun): boolean {
    if (run.branch === null) return false
    if (run.stationIndex >= 2) return false
    run.stationIndex++
    return true
}

/** 本环补给站是否已走完（可以进战斗） */
export function ringReadyForBattle(run: TdRun): boolean {
    return run.branch !== null && run.stationIndex >= 2
}

/**
 * 进入本环战斗：把单局的卡池与帅旗耐久带进战场。
 *
 * 种子按"单局种子 + 环号"派生，同一单局的第 N 环每次重开都一致。
 */
export function beginRingField(run: TdRun): TdFieldState {
    const field = createField(run.seed + run.ring * 997, run.ring, {
        pool: run.pool,
        publicDeck: run.publicDeck,
        flagHp: run.flagHp,
        difficulty: run.difficulty,
    })
    run.log.push(`进入第 ${run.ring} 环（${currentBattleKind(run)}）`)
    return field
}

/**
 * 收下本环战斗的结果：卡池三区并回、帅旗耐久带走、金币按战斗类型结算。
 *
 * `restoreAfterBattle` 在 `runRing` 里已经执行过一次，这里再调用是幂等的：
 * 第二遍时弃牌堆 / 消耗区 / 手牌都已清空，并回去的只是空集合。
 */
export interface TdRingFinishResult {
    cleared: boolean
    gold: number
    /** 普通 / 精英战斗清空后发的构筑奖励；首领或未清空为 null */
    reward: TdCard | null
}

export function finishRingField(run: TdRun, field: TdFieldState): TdRingFinishResult {
    restoreAfterBattle(field)
    const cleared = field.phase === 'cleared'
    const gold = cleared ? GOLD_BY_BATTLE[currentBattleKind(run)] : 0
    run.pool = field.pool
    run.flagHp = field.flagHp
    // 公有牌堆跨环携带：这一环打出去的牌留在弃牌区，商店的改造下一环继续生效
    run.publicDeck = field.publicDeck
    run.gold += gold
    run.log.push(`第 ${run.ring} 环${cleared ? '清空' : '未清空'}，金币 +${gold}（共 ${run.gold}）`)

    if (run.flagHp <= 0) {
        run.over = true
        run.won = false
        run.log.push('帅旗耐久归零，单局失败')
        return { cleared, gold, reward: null }
    }
    if (!cleared) return { cleared, gold, reward: null }

    run.clearedRings.push(run.ring)
    const reward = grantBattleReward(run, currentBattleKind(run))
    if (run.ring >= 10) {
        run.over = true
        run.won = true
        run.log.push('第 10 环首领已清空，单局通关')
        return { cleared, gold, reward }
    }
    run.ring++
    run.branch = null
    run.stationIndex = 0
    // 跨环清掉没选完的宝箱与还没离开的商店，免得下一环复用到上一环的状态
    run.chest = null
    run.shop = null
    return { cleared, gold, reward }
}

function pickFrom<T>(items: readonly T[], rng: () => number): T | undefined {
    if (items.length === 0) return undefined
    return items[Math.floor(rng() * items.length)]
}

function equipmentReward(rng: () => number): TdCard | null {
    const entry = pickFrom(TD_EQUIPMENT_POOL, rng)
    return entry ? makeEquipmentCard(entry) : null
}

function extraHandReward(rng: () => number): TdCard | null {
    const name = pickFrom(TD_EXTRA_HAND_POOL, rng)
    return name ? makeExtraHandCard(name) : null
}

function tacticReward(rng: () => number, rareOnly: boolean): TdCard | null {
    const all = tacticChoices()
    const rare = all.filter(t => t.rarity === 'rare')
    const entry = pickFrom(rareOnly && rare.length > 0 ? rare : all, rng)
    return entry ? makeTacticCard(entry.key) : null
}

function generalReward(rng: () => number, rare: boolean): TdCard | null {
    const pool = rare ? rareRecruitPoolIds() : oneStarGeneralPool()
    const id = pickFrom(pool, rng)
    return id ? makeGeneralCard(id, 1) : null
}

function skillReward(rng: () => number): TdCard | null {
    const choices = skillChoices()
    const entry = pickFrom(choices, rng)
    return entry ? makeSkillCard(entry.generalId, entry.skillId) : null
}

/** 普通 / 精英战斗清空后的构筑奖励（设计稿 §4.1 节点类型；首领不给） */
function grantBattleReward(run: TdRun, kind: 'normal' | 'elite' | 'boss'): TdCard | null {
    if (kind === 'boss') return null
    const rng = rngOf(run.seed, run.ring, 95)
    let card: TdCard | null
    if (kind === 'normal') {
        const roll = Math.floor(rng() * 4)
        card = roll === 0
            ? generalReward(rng, false)
            : roll === 1
                ? tacticReward(rng, false)
                : roll === 2
                    ? equipmentReward(rng)
                    : extraHandReward(rng)
    } else {
        const roll = Math.floor(rng() * 5)
        card = roll === 0
            ? skillReward(rng)
            : roll === 1
                ? generalReward(rng, true)
                : roll === 2
                    ? tacticReward(rng, true)
                    : roll === 3
                        ? equipmentReward(rng)
                        : extraHandReward(rng)
    }
    if (card) {
        run.pool.push(card)
        run.log.push(`战斗奖励：获得「${card.name}」`)
    }
    return card
}

/** 事件 / 商店等处的金币收支；不允许把金币花成负数 */
export function addGold(run: TdRun, delta: number): boolean {
    if (run.gold + delta < 0) return false
    run.gold += delta
    return true
}

/** 回复帅旗耐久，不超过上限 */
export function repairFlag(run: TdRun, amount: number): void {
    run.flagHp = Math.min(FLAG_HP, run.flagHp + amount)
}

// ── 补给节点（已接：事件金币 / 营地二选一）────────────────

/** 事件按中位预算给金币（30–70 的中位 50）；金额口径只由 td-map.eventGold 决定 */
export function takeEventGold(run: TdRun, rng: () => number = rngOf(run.seed, run.ring, 91)): number {
    const gold = eventGold(rng)
    addGold(run, gold)
    run.log.push(`事件：金币 +${gold}（共 ${run.gold}）`)
    return gold
}

/** 按事件公开的六类资源小类发一张对应卡；与金币选项并存，不替换事件金币 */
export function takeEventReward(
    run: TdRun,
    category: TdEventCategory,
    rng: () => number = rngOf(run.seed, run.ring, 94)
): TdCard | null {
    let card: TdCard | null = null
    const moveFamilies = new Set(['yiying', 'tuizhu', 'chefang', 'mingjin'])
    if (category === 'spellDeploy' || category === 'spellMove') {
        const spells = TD_BASE_SPELLS.filter(s => moveFamilies.has(s.family) === (category === 'spellMove'))
        const spell: TdSpellCard | undefined = pickFrom(spells, rng)
        card = spell ? copyCardInstance(spell) : null
    } else if (category === 'equipmentWeapon' || category === 'equipmentArmor') {
        const slot = category === 'equipmentWeapon' ? EquipSlot.WEAPON : EquipSlot.ARMOR
        const entry = pickFrom(TD_EQUIPMENT_POOL.filter(e => e.slot === slot), rng)
        card = entry ? makeEquipmentCard(entry) : null
    } else if (category === 'tactic') {
        card = tacticReward(rng, false)
    } else if (category === 'extraHand') {
        card = extraHandReward(rng)
    }
    if (!card) return null
    run.pool.push(card)
    run.log.push(`事件：获得「${card.name}」（${EVENT_CATEGORY_LABEL[category]}）`)
    return card
}

/** 普通招募：随机 1★ 武将进卡池（同名可重复） */
export function recruitOneStar(run: TdRun, generalId?: string): string {
    const rng = rngOf(run.seed, run.ring, 92)
    const pool = oneStarGeneralPool()
    const id = generalId ?? pool[Math.floor(rng() * pool.length)]
    const card = makeGeneralCard(id, 1)
    run.pool.push(card)
    run.log.push(`普通招募：${card.name} 加入军团卡池`)
    return id
}

/** 营地二选一：回帅旗耐久，或普通招募 */
export function useCamp(run: TdRun, choice: 'repair' | 'recruit'): void {
    if (choice === 'repair') {
        repairFlag(run, 3)
        run.log.push(`营地：帅旗回复 3 点（剩 ${run.flagHp}）`)
        return
    }
    recruitOneStar(run)
}

/**
 * 宝箱：抽 3 张互不相同的技能卡作候选，等玩家选 1。
 *
 * 已经开着的宝箱直接返回同一批（刷新页面不重抽）；候选只按本环种子派生，
 * 与 `skillChoices()` 的池序一起决定结果。选中的卡进卡池，装载上限仍由 `attachSkill` 兜。
 */
export function beginChest(run: TdRun): TdSkillCard[] {
    if (run.chest && run.chest.length > 0) return run.chest
    const picked = shuffled(skillChoices(), rngOf(run.seed, run.ring, 93)).slice(0, 3)
    run.chest = picked
        .map(c => makeSkillCard(c.generalId, c.skillId))
        .filter((c): c is TdSkillCard => c !== null)
    run.log.push(`宝箱：技能三选一（${run.chest.map(c => c.name).join(' / ')}）`)
    return run.chest
}

/** 选定一张候选技能卡，进军团卡池；宝箱只能选一次 */
export function chooseChest(run: TdRun, cardId: string): { ok: boolean; error?: string } {
    if (!run.chest || run.chest.length === 0) return { ok: false, error: '当前没有待选的宝箱' }
    const card = run.chest.find(c => c.id === cardId)
    if (!card) return { ok: false, error: '这张技能不在本次候选中' }
    run.pool.push(card)
    run.chest = null
    run.log.push(`宝箱：选定技能「${card.name}」`)
    return { ok: true }
}

// ── 开局三次三选一 ──────────────────────────────────────

function shuffled<T>(items: T[], rng: () => number): T[] {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
}

/**
 * 开新局后立刻开三选一：初始卡池里的 3 名武将被收回，改成"抽 3 选 1"重复三次。
 *
 * 三次候选合起来不重复（避免同一武将占两次候选），但选中的结果会直接进卡池，
 * 于是"同名武将可重复获取"仍由招募提供，不靠这里刷。
 */
export function beginDraft(run: TdRun): TdDraft {
    if (run.draft) return run.draft
    run.pool = run.pool.filter(c => c.kind !== 'general')
    const all = shuffled(oneStarGeneralPool(), rngOf(run.seed, 77, 1))
    const rounds = [0, 1, 2].map(i => all.slice(i * 3, i * 3 + 3))
    run.draft = { rounds, picks: [], done: false }
    return run.draft
}

/** 当前这一次三选一的候选；已选完返回空表 */
export function draftCandidates(run: TdRun): string[] {
    if (!run.draft || run.draft.done) return []
    return run.draft.rounds[run.draft.picks.length] ?? []
}

/** 选定一名候选：第 1 名即主将（费用 0、体力上限 +1、必定在手牌） */
export function pickDraftGeneral(run: TdRun, generalId: string): { ok: boolean; error?: string; main?: boolean } {
    const candidates = draftCandidates(run)
    if (candidates.length === 0) return { ok: false, error: '三选一已经结束' }
    if (!candidates.includes(generalId)) return { ok: false, error: '这名武将不在本次候选中' }

    const isMain = run.draft!.picks.length === 0
    const card = makeGeneralCard(generalId, 1)
    card.isMain = isMain
    if (isMain) card.cost = 0
    run.pool.push(card)
    run.draft!.picks.push(generalId)
    if (run.draft!.picks.length >= 3) run.draft!.done = true
    run.log.push(`选定${isMain ? '主将' : '武将'}「${card.name}」`)
    return { ok: true, main: isMain }
}

export function draftFinished(run: TdRun): boolean {
    return run.draft === null || run.draft.done
}

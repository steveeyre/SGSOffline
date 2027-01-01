/**
 * 记忆层：记住公开亮出过的牌，据此推测对手手牌、未知牌池密度与对手下一步行动。
 * 只用公开信息（明牌、弃牌堆、装备区、判定区、手牌数），不读取暗牌与牌堆顺序。
 */
import {
    BasicCardName, Card, CardSuit, EquipmentCardName, GameState, SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { deckMetaOf, DECK_BLACK_RATIO, DECK_SUIT_RATIO, KEY_CARD_COUNTS, KIND_BLACK_SHARE, keyKindOf } from './deck-meta'
import { getAttackRange } from './game-state'
import { dodgeAliasOf, handTendencyOf, type HandTendency } from './hand-tendency'
import { focusMargin, tauntVector } from './ai-taunt'
import { declineOf, surplusWeightOf, type DeclinedKind } from './public-events'
import { SURPLUS_BOOST } from './hand-tendency'
import { generalHasSkill as hasSkill } from './skill-state'
import { experimentOn, noteExperiment } from './ai-variant'
import { aiArmorName, aiHasWeapon, aiWeaponCard } from './ai-equip'
import { slashDamageBonus } from './general-playbook'
import { isBlackCard, isRedCard, isSlashCard } from './card-utils'
import { isLordRole } from './lord-role'

export type GeneralView = GameState['generals'][number]
export type HandKind = 'slash' | 'dodge' | 'peach' | 'negate'

interface Remembered {
    card: Card
    ownerIndex: number
    source: string
    round: number
}

/** 一局一份记忆；state 对象在对局中就地更新，故用 WeakMap 挂靠 */
const memories = new WeakMap<GameState, Map<string, Remembered>>()

/** 记忆内容的变化计数：poolView 的缓存键靠它感知“又亮出了一张牌” */
let memoryStamp = 0

function memoryOf(state: GameState): Map<string, Remembered> {
    let map = memories.get(state)
    if (!map) {
        map = new Map()
        memories.set(state, map)
    }
    return map
}

/** 记录公开亮出的牌：火攻展示、五谷挑选、智愚/反间/裸衣亮牌等 */
export function rememberCards(state: GameState, generalIndex: number, cards: Card[], source: string): void {
    if (generalIndex < 0 || cards.length === 0) return
    const map = memoryOf(state)
    const round = state.roundState?.roundNumber ?? 0
    for (const card of cards) map.set(card.id, { card, ownerIndex: generalIndex, source, round })
    memoryStamp++
}

/** 记忆里的明牌中，此刻仍在指定角色手上的那些（牌一旦离手记忆即作废） */
export function knownHand(state: GameState, generalIndex: number): Card[] {    const map = memories.get(state)
    const g = state.generals[generalIndex]
    if (!map || !g) return []
    const ids = new Set(g.hand.map((c) => c.id))
    const out: Card[] = []
    for (const [id, rec] of [...map]) {
        if (rec.ownerIndex !== generalIndex) continue
        if (ids.has(id)) out.push(rec.card)
        else map.delete(id)
    }
    return out
}

/** 记忆快照：断点续局时随局面一起落盘，恢复后 AI 不会忘记之前亮过的牌 */
export interface MemoryEntry {
    id: string
    card: Card
    ownerIndex: number
    source: string
    round: number
}

export function exportMemory(state: GameState): MemoryEntry[] {
    const map = memories.get(state)
    if (!map) return []
    return [...map].map(([id, rec]) => ({ id, ...rec }))
}

export function importMemory(state: GameState, snapshot: MemoryEntry[] | null | undefined): void {
    if (!snapshot || snapshot.length === 0) return
    const map = new Map<string, Remembered>()
    for (const entry of snapshot) {
        map.set(entry.id, {
            card: entry.card,
            ownerIndex: entry.ownerIndex,
            source: entry.source,
            round: entry.round,
        })
    }
    memories.set(state, map)
    memoryStamp++
}

/**
 * 牌名 → 关键牌类的唯一来源在 deck-meta（`keyKindOf`）。
 * 这里不另立映射：只认普通杀会让火杀/雷杀进弃牌堆时不扣 `left('slash')`，
 * 剩余杀数被系统性高估。
 */
const kindOfName = keyKindOf

const CORE_KINDS: HandKind[] = ['slash', 'dodge', 'peach', 'negate']
const CORE_KIND_SET = new Set<string>(CORE_KINDS)

/** 转化牌（国色、断粮等）按原始牌名计数，否则会把方块闪误记成乐不思蜀 */
function actualName(card: Card): string {
    return card.originalName ?? card.name
}

function coreWeight(tendency: HandTendency, kind: keyof typeof KEY_CARD_COUNTS): number {
    return CORE_KIND_SET.has(kind) ? tendency[kind as HandKind] : tendency.other
}

// ─────────────────────────────────────────────────────────────
// 无放回概率：带权重的「至少一张」
// ─────────────────────────────────────────────────────────────

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value))

function logChoose(n: number, k: number): number {
    if (k < 0 || k > n) return Number.NEGATIVE_INFINITY
    const m = Math.min(k, n - k)
    let sum = 0
    for (let i = 1; i <= m; i++) sum += Math.log(n - m + i) - Math.log(i)
    return sum
}

/**
 * 「n 张未知牌里至少有一张目标牌」的概率（不放回，带留牌倾向权重）。
 *
 * 用 Fisher 非中心超几何：P(X=x) ∝ C(L,x)·C(U−L,n−x)·ω^x，
 * ω 是「一张目标牌相对一张其它牌」的权重比。ω=1 时与普通超几何完全一致
 * （`atLeastOneChance`），所以没有留牌倾向的武将仍走同一条口径。
 *
 * 旧实现把整座未知牌池折算成一个 `deckSize` 与四舍五入的 `count`，
 * 在牌池较大时会把「手牌里至少一张」算成独立同分布，与真实无放回抽样偏离；
 * 这里改成精确解（U ≤ 160、n ≤ 15，代价可忽略）。
 */
export function weightedAtLeastOne(unseen: number, left: number, draws: number, odds: number): number {
    const U = Math.max(1, unseen)
    const L = Math.max(0, Math.min(left, U))
    const n = Math.max(0, Math.min(draws, U))
    if (n === 0 || L === 0) return 0
    if (L >= U) return 1
    const w = odds > 0 ? odds : 1e-6
    const logW = Math.log(w)
    let logZ = Number.NEGATIVE_INFINITY
    const xMax = Math.min(L, n)
    for (let x = 0; x <= xMax; x++) {
        if (n - x > U - L) continue
        const term = logChoose(L, x) + logChoose(U - L, n - x) + x * logW
        logZ = logZ === Number.NEGATIVE_INFINITY ? term : Math.max(logZ, term) + Math.log1p(Math.exp(-Math.abs(term - logZ)))
    }
    const logMiss = logChoose(U - L, n) - logZ
    return clamp01(1 - Math.exp(logMiss))
}

export interface PoolView {
    /** 尚未被任何人看到的实体牌数（牌堆 + 敌方暗牌 + 未知隐藏牌） */
    unseen: number
    /** 一张未知牌属于某类牌的概率 */
    rate: (kind: keyof typeof KEY_CARD_COUNTS) => number
    /** 某类牌还剩几张没露面 */
    left: (kind: keyof typeof KEY_CARD_COUNTS) => number
    /** 已公开、按牌名可数的实体牌数（按 id 去重） */
    seenCount: number
    /** 已离开未知区域、但牌名不公开的牌数（伏兵等） */
    hiddenCount: number
    /** 弃牌堆里已使用/已弃置的关键牌数量 */
    played: (kind: HandKind) => number
    /** 未知牌里还剩多少张黑牌（倾国/看破这类「黑牌当牌打」的技能要用） */
    blackLeft: number
    /** 未知牌里的黑牌占比（花色推断的基准） */
    blackRatio: number
    /** 某花色在未知牌池里还剩几张：牌堆四色均分（`DECK_SUIT_RATIO`）× 大小 − 已公开的同花色牌；扣置牌不知道花色，按均分折 */
    suitLeft: (suit: CardSuit) => number
    /** 一张未知牌属于某花色的概率；乐♥/兵♣解除、八卦红牌生效这类判定概率按它折算 */
    suitRate: (suit: CardSuit) => number
}

/**
 * 未知牌池：用弃牌堆、装备区、判定区、将牌、己方手牌和记忆中的明牌，
 * 反推“牌堆与敌方暗牌里还剩多少张杀/闪/桃/无懈”。
 *
 * 同一张牌可能同时出现在弃牌堆和某个公开区域，按 id 只扣一次；
 * 伏兵/粮只公开张数、不公开牌名，因此只减少 unseen，不进入按牌名的计数。
 */
export function buildPoolView(state: GameState, playerId: string): PoolView {
    const meta = deckMetaOf(state)
    const faction = state.players[playerId]?.faction
    const known = new Map<string, Card>()
    const hidden = new Set<string>()
    const claimed = new Set<string>()

    const addKnown = (card: Card | undefined): void => {
        if (!card || card.virtual || claimed.has(card.id)) return
        claimed.add(card.id)
        known.set(card.id, card)
    }
    const addHidden = (card: Card | undefined): void => {
        if (!card || card.virtual || claimed.has(card.id)) return
        claimed.add(card.id)
        hidden.add(card.id)
    }

    for (const card of state.discard) addKnown(card)
    for (const card of state.harvestPool ?? []) addKnown(card)

    state.generals.forEach((g, index) => {
        for (const slot of Object.keys(g.equip) as (keyof typeof g.equip)[]) {
            addKnown(g.equip[slot])
        }
        for (const card of g.judgeZone) addKnown(card)
        for (const card of g.generalPile ?? []) addKnown(card)
        for (const card of g.zhongyiCards ?? []) addKnown(card)
        if (g.faction === faction) {
            for (const card of g.hand) addKnown(card)
        } else {
            for (const card of knownHand(state, index)) addKnown(card)
        }
        // 扣置牌只公开张数，不读牌面（程昱版伏兵只是牌名记录，虚拟占位牌不算实体牌）
        for (const entry of g.fubing ?? []) if (!entry.card.virtual) addHidden(entry.card)
        for (const card of g.liangCards ?? []) addHidden(card)
    })

    const unseen = Math.max(1, meta.size - known.size - hidden.size)
    const counted = new Map<string, number>()
    let knownBlack = 0
    for (const card of known.values()) {
        const kind = kindOfName(actualName(card))
        if (kind) counted.set(kind, (counted.get(kind) ?? 0) + 1)
        if (isBlackCard(card)) knownBlack += 1
    }
    const left = (kind: keyof typeof KEY_CARD_COUNTS) =>
        Math.max(0, meta.counts[kind] - (counted.get(kind) ?? 0))
    // 黑牌总数按牌堆构成（156/160 都是一半），扣掉已经露面的黑牌；
    // 伏兵/粮这类扣置牌不知道花色，按基准比例折半估计。
    const blackTotal = Math.round(meta.size * DECK_BLACK_RATIO)
    const blackLeft = Math.max(0, Math.min(unseen,
        Math.round(blackTotal - knownBlack - hidden.size * DECK_BLACK_RATIO)))
    const blackRatio = blackLeft / unseen
    // 花色密度（取法同 blackLeft）：牌堆四色均分，扣掉已经露面的同花色牌；
    // 伏兵/粮这类扣置牌不知道花色，按均分折算。供判定类概率（乐/兵解除、八卦红牌）使用。
    const suitCounted = new Map<CardSuit, number>()
    for (const card of known.values()) {
        suitCounted.set(card.suit, (suitCounted.get(card.suit) ?? 0) + 1)
    }
    const suitTotal = meta.size * DECK_SUIT_RATIO
    const suitLeft = (suit: CardSuit): number => Math.max(0, Math.min(unseen,
        Math.round(suitTotal - (suitCounted.get(suit) ?? 0) - hidden.size * DECK_SUIT_RATIO)))
    const suitRate = (suit: CardSuit): number => suitLeft(suit) / unseen

    const playedCounts = new Map<HandKind, number>()
    const playedIds = new Set<string>()
    for (const card of state.discard) {
        if (playedIds.has(card.id)) continue
        playedIds.add(card.id)
        const kind = kindOfName(actualName(card))
        if (kind === 'slash' || kind === 'dodge' || kind === 'peach' || kind === 'negate') {
            playedCounts.set(kind, (playedCounts.get(kind) ?? 0) + 1)
        }
    }

    return {
        unseen,
        left,
        rate: (kind) => Math.min(0.9, left(kind) / unseen),
        seenCount: known.size,
        hiddenCount: hidden.size,
        played: (kind) => playedCounts.get(kind) ?? 0,
        blackLeft,
        blackRatio,
        suitLeft,
        suitRate,
    }
}

/**
 * poolView 的缓存键。
 *
 * 一次出牌决策里“对手还剩几张闪”会被问十几次，而重建一次要扫弃牌堆、装备区、
 * 判定区以及全部明牌。键覆盖 poolView 读到的每一个区域，局面一变键就变，
 * 因此不会拿到过期结果。
 */
function poolKey(state: GameState, playerId: string): string {
    // 拼串而不是「先 push 进数组再 join」：这里每次要串四十来个 id，中间那几次
    // `map().join(',')` 每局要建几十万个临时数组（剖面里 GC 2% 的一部分）。
    // 覆盖面与原实现完全一致（全量 card id 一起串，局面一变键就变），只是少了中间对象。
    let key = `${playerId}|${memoryStamp}|${state.discard.length}`
    const last = state.discard[state.discard.length - 1]
    if (last) key += `|${last.id}`
    for (const card of state.harvestPool ?? []) key += `|${card.id}`
    for (const g of state.generals) {
        const equip = g.equip
        key += `|${equip.weapon?.id ?? '-'}|${equip.armor?.id ?? '-'}`
            + `|${equip.plus_horse?.id ?? '-'}|${equip.minus_horse?.id ?? '-'}`
            + `|${equip.treasure?.id ?? '-'}`
        key += '|'
        for (const c of g.judgeZone) key += `${c.id},`
        key += '|'
        for (const c of g.hand) key += `${c.id},`
        key += `|${(g.generalPile ?? []).length}/${(g.fubing ?? []).length}/${(g.liangCards ?? []).length}|`
        for (const c of g.zhongyiCards ?? []) key += `${c.id},`
    }
    return key
}

const viewCache = new Map<string, { key: string; view: PoolView }>()

export function poolView(state: GameState, playerId: string): PoolView {
    const key = poolKey(state, playerId)
    const cached = viewCache.get(playerId)
    if (cached?.key === key) return cached.view
    const view = buildPoolView(state, playerId)
    viewCache.set(playerId, { key, view })
    return view
}

export interface HandGuess {
    size: number
    known: Card[]
    unknown: number
    /** 整手牌里各类牌的期望张数 */
    expected: Record<HandKind, number>
    /** 整手牌里至少有一张某类牌的概率（明牌直接算 1） */
    atLeastOne: (kind: HandKind) => number
    /** 关键牌名的期望张数（明牌 + 未知部分） */
    keyCardOdds: Record<keyof typeof KEY_CARD_COUNTS, number>
    /** 关键牌名至少一张的概率（明牌直接算 1） */
    atLeastOneKey: (kind: keyof typeof KEY_CARD_COUNTS) => number
    /** 明牌占手牌的比例，越高越确定 */
    knownRatio: number
    /** 估计置信度：明牌越多越确定；空手牌视为完全确定 */
    confidence: number
    /** 本次使用的留牌权重，便于复盘 */
    tendency: HandTendency
    /** 该类牌“单张权重 / 其它牌单张权重”，供全队联合概率按人数加权合并 */
    odds: (kind: keyof typeof KEY_CARD_COUNTS) => number
    /** 公开证据（没出牌、弃牌阶段超量弃置）对该类权重的乘子 */
    evidence: (kind: keyof typeof KEY_CARD_COUNTS) => number
}

/**
 * 有公开“没出牌”证据、可据此折减的牌型。
 * 闪/杀/桃之外，无懈的“放弃”同样是无人不知的观察（引擎在无懈窗口记入）。
 */
const EVIDENCE_KINDS: ReadonlySet<DeclinedKind> = new Set<DeclinedKind>(['dodge', 'slash', 'peach', 'negate'])

/** 跨回合的旧证据按轮减半；超过 3 轮不再使用（摸过两轮牌，旧观察已经说明不了什么） */
const DECLINE_ROUND_DECAY = 0.5

/**
 * 猜一名角色的手牌：明牌固定，未知部分按剩余牌池密度 × 武将留牌倾向（牌型 × 花色）折算。
 *
 * 至少一张用 Fisher 非中心超几何（不放回 + 留牌权重），而不是独立同分布；
 * 公开证据（没出牌 → 折减，弃牌阶段弃掉关键牌 → 抬高）直接乘在该类的权重上，
 * 因此概率始终留在 [0,1] 内，不需要事后截断。
 */
export function guessHand(state: GameState, playerId: string, generalIndex: number): HandGuess {
    const g = state.generals[generalIndex]
    // 己方手牌是公开的（对 AI 自己而言），按明牌处理；只有敌人才需要推断
    const allyPerspective = !!g && g.faction === state.players[playerId]?.faction
    const known = allyPerspective && g ? [...g.hand] : knownHand(state, generalIndex)
    const size = g?.hand.length ?? 0
    const unknown = Math.max(0, size - known.length)
    const pool = poolView(state, playerId)
    // 队内集火余量参与留牌倾向：空城诸葛这类「留牌即自毁」的技能，要看他是被集火还是躲在后面
    const tendency = handTendencyOf(g, { focus: focusMargin(state, generalIndex) })

    /** 花色权重：闪/桃在牌堆里全是红牌，颜色对它不构成偏好证据 */
    const colorOddsOf = (kind: keyof typeof KEY_CARD_COUNTS): number => {
        if (kind === 'dodge' || kind === 'peach') return 1
        const share = KIND_BLACK_SHARE[kind] ?? pool.blackRatio
        return share * tendency.black + (1 - share) * tendency.red
    }
    const otherColorOdds = pool.blackRatio * tendency.black + (1 - pool.blackRatio) * tendency.red
    const kindWeight = (kind: keyof typeof KEY_CARD_COUNTS): number =>
        coreWeight(tendency, kind) * colorOddsOf(kind)

    const weightedLeft = (kind: keyof typeof KEY_CARD_COUNTS): number =>
        pool.left(kind) * kindWeight(kind)
    const keyLeftSum = (Object.keys(KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[])
        .reduce((sum, kind) => sum + pool.left(kind), 0)
    const restLeft = Math.max(0, pool.unseen - keyLeftSum)
    const totalWeighted = Math.max(1, (Object.keys(KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[])
        .reduce((sum, kind) => sum + weightedLeft(kind), 0) + restLeft * tendency.other * otherColorOdds)

    const rateOf = (kind: keyof typeof KEY_CARD_COUNTS): number =>
        Math.min(0.95, weightedLeft(kind) / totalWeighted)
    const knownCountOf = (kind: keyof typeof KEY_CARD_COUNTS): number =>
        known.filter((c) => kindOfName(actualName(c)) === kind).length

    // 公开的“没出牌”观察：同回合内有效（此后手牌变多说明补过新牌，证据作废）；
    // 跨回合则按轮衰减：他没摸到这类牌这件事不会隔一轮就变假，只是可信度减半。
    const roundNumber = state.roundState?.roundNumber ?? 0
    const declineFactor = (kind: keyof typeof KEY_CARD_COUNTS): number => {
        if (unknown <= 0) return 1
        if (!EVIDENCE_KINDS.has(kind as DeclinedKind)) return 1
        const evidence = declineOf(state, generalIndex, kind as DeclinedKind)
        if (!evidence) return 1
        const age = roundNumber - evidence.round
        if (age < 0 || age > 3) return 1
        if (age === 0) {
            if (size > evidence.handSize) return 1
            return Math.max(0.05, 1 - evidence.weight)
        }
        // 跨回合沿用旧证据是实验项（`evidence_decay`，默认关）：默认口径仍是「隔一轮就作废」
        if (!experimentOn(state.players[playerId]?.faction, 'evidence_decay')) return 1
        const retained = size > 0 ? Math.min(1, evidence.handSize / size) : 0
        if (retained <= 0) return 1
        noteExperiment('evidence_decay')
        return Math.max(0.05, 1 - evidence.weight * Math.pow(DECLINE_ROUND_DECAY, age) * retained)
    }
    /** 弃牌阶段超量弃置：他被迫弃掉过这类牌 ⇒ 手里大概率还有 */
    const surplusFactor = (kind: keyof typeof KEY_CARD_COUNTS): number => {
        if (unknown <= 0) return 1
        const bucket = (CORE_KIND_SET.has(kind) ? kind : 'other') as keyof HandTendency
        let factor = 1
        for (const key of ['peach', 'negate', 'dodge'] as const) {
            const boost = SURPLUS_BOOST[key][bucket]
            if (!boost) continue
            factor += surplusWeightOf(state, generalIndex, key) * boost
        }
        return factor
    }
    const evidenceFactor = (kind: keyof typeof KEY_CARD_COUNTS): number =>
        declineFactor(kind) * surplusFactor(kind)

    /** 单张该类牌相对其它牌的权重比；公开证据直接乘上去 */
    const oddsOf = (kind: keyof typeof KEY_CARD_COUNTS): number => {
        const left = pool.left(kind)
        if (left <= 0) return 0
        const perCard = kindWeight(kind)
        const rest = Math.max(1, pool.unseen - left)
        const otherPerCard = (totalWeighted - left * perCard) / rest
        if (otherPerCard <= 0) return 1
        return perCard / otherPerCard
    }

    /**
     * 多类可替代的牌并成一类后的“至少一张”概率（倾国黑牌、龙胆杀）。
     * 等效张数相加、等效权重取张数加权平均，再走同一套无放回模型。
     */
    const unionChance = (
        members: Array<{ count: number; weight: number }>,
        factor: number,
    ): number => {
        const live = members.filter((m) => m.count > 0)
        const count = live.reduce((sum, m) => sum + m.count, 0)
        if (count <= 0 || unknown <= 0) return 0
        const capped = Math.min(pool.unseen, count)
        const weight = live.reduce((sum, m) => sum + m.count * m.weight, 0) / count
        const rest = Math.max(1, pool.unseen - capped)
        const otherPerCard = Math.max(1e-6, (totalWeighted - capped * weight) / rest)
        return weightedAtLeastOne(pool.unseen, capped, unknown, (weight / otherPerCard) * factor)
    }

    const alias = dodgeAliasOf(g)
    const aliasLeft = alias
        ? (alias.source === 'black' ? pool.blackLeft : pool.left('slash'))
        : 0
    const aliasWeight = alias
        ? (alias.source === 'black' ? tendency.other * tendency.black : kindWeight('slash'))
        : 0
    /** 明牌里有没有“可当闪”的替代牌（倾国黑牌 / 龙胆杀） */
    const knownAlias = !!alias && known.some((c) => {
        if (kindOfName(actualName(c)) === 'dodge') return false
        return alias.source === 'black' ? isBlackCard(c) : kindOfName(actualName(c)) === 'slash'
    })

    const chanceOf = (kind: keyof typeof KEY_CARD_COUNTS): number => {
        if (knownCountOf(kind) > 0) return 1
        if (kind === 'dodge' && alias && knownAlias) return 1
        if (unknown <= 0) return 0
        const factor = evidenceFactor(kind)
        const physical = weightedAtLeastOne(pool.unseen, pool.left(kind), unknown, oddsOf(kind) * factor)
        if (kind !== 'dodge' || !alias || aliasLeft <= 0) return physical
        // 替代牌只在“他愿意打掉”的那部分里兑现，其余仍是普通资源
        const union = unionChance([
            { count: pool.left('dodge'), weight: kindWeight('dodge') },
            { count: aliasLeft, weight: aliasWeight },
        ], factor)
        return clamp01(physical + (union - physical) * alias.willingness)
    }

    const expected = {
        slash: 0,
        dodge: 0,
        peach: 0,
        negate: 0,
    } as Record<HandKind, number>
    for (const kind of CORE_KINDS) {
        expected[kind] = knownCountOf(kind) + unknown * rateOf(kind) * evidenceFactor(kind)
    }

    const keyCardOdds = {} as Record<keyof typeof KEY_CARD_COUNTS, number>
    for (const kind of Object.keys(KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[]) {
        keyCardOdds[kind] = knownCountOf(kind) + unknown * rateOf(kind) * evidenceFactor(kind)
    }

    /**
     * P4b 离线 Platt 校准参数：seeds 1000-1019 拟合，1020-1039 留出集通过 Brier /
     * 对数损失 / ECE 三项门禁。只把单目标猜牌概率向 0.5 收缩，不把 0/1 的明牌确定值拉走。
     * 默认关（experiment `belief_calibrate`），未做对局 A/B 前不改默认决策。
     */
    const BELIEF_CALIBRATION_A = 0.6074
    const BELIEF_CALIBRATION_B = 0.0506
    const calibrateBelief = (p: number): number => {
        if (!(p > 0 && p < 1)) return p
        if (!experimentOn(state.players[playerId]?.faction, 'belief_calibrate')) return p
        const clamped = Math.max(1e-6, Math.min(1 - 1e-6, p))
        const z = BELIEF_CALIBRATION_A * Math.log(clamped / (1 - clamped)) + BELIEF_CALIBRATION_B
        const out = 1 / (1 + Math.exp(-z))
        noteExperiment('belief_calibrate')
        return out
    }

    // 实验 `belief_ml_calib` 的闪后验校准：离线 150 局（种子 7000–7149）拟合的 7 维逻辑回归。
    // 基线 pDodge 明显失准（holdout logloss 0.7277→0.6414、Brier 0.2585→0.2256、acc 55.4%→62.7%）；
    // 特征全部来自 guessHand 当下已有的公开量，不读取暗牌、不递归调用 guessHand。
    // 未知牌为 0 或已经是确定值 0/1 时保持原值。
    const calibrateDodge = (raw: number): number => {
        if (!(raw > 0 && raw < 1) || unknown <= 0) return raw
        const faction = state.players[playerId]?.faction
        if (!faction || !experimentOn(faction, 'belief_ml_calib')) return raw
        noteExperiment('belief_ml_calib')
        let enemyHands = 0
        for (const other of state.generals) {
            if (other.alive && other.faction !== faction) enemyHands += other.hand.length
        }
        const values = [
            size, unknown, size > 0 ? known.length / size : 0, raw,
            enemyHands, state.deck?.length ?? 0, g?.hp ?? 0,
        ]
        const mean = [2.732923, 2.687189, 0.02114, 0.348318, 7.35526, 94.084983, 3.188411]
        const std = [1.236537, 1.251302, 0.113878, 0.189906, 2.851907, 32.706623, 1.060914]
        const weights = [0.342202, -0.159353, -0.150998, 0.558288, -0.169442, -0.241859, 0.064281]
        let z = 0
        for (let i = 0; i < values.length; i++) {
            const normalized = Math.max(-4, Math.min(4, (values[i] - mean[i]) / std[i]))
            z += weights[i] * normalized
        }
        return 1 / (1 + Math.exp(-z))
    }

    return {
        size,
        known,
        unknown,
        expected,
        atLeastOne: (kind) => {
            const p = calibrateBelief(chanceOf(kind))
            return kind === 'dodge' ? calibrateDodge(p) : p
        },
        keyCardOdds,
        atLeastOneKey: (kind) => {
            const p = calibrateBelief(chanceOf(kind))
            return kind === 'dodge' ? calibrateDodge(p) : p
        },
        knownRatio: size > 0 ? known.length / size : 0,
        confidence: size > 0 ? known.length / size : 1,
        tendency,
        odds: oddsOf,
        evidence: evidenceFactor,
    }
}

/** 一名角色手里“闪得开”的概率：明牌有闪即 1，否则按未知牌密度（含转化牌）估 */
export function handDodgeChance(state: GameState, playerId: string, generalIndex: number): number {
    return guessHand(state, playerId, generalIndex).atLeastOne('dodge')
}

/**
 * 一组角色“合起来至少有一张某类牌”的概率。
 *
 * 关键点：这组人的手牌是**从同一个未知牌池里一次性抽出来的一把牌**，
 * 不是各自独立地抽同一个池子。按互补概率连乘会把「A 没有就说明 B 更可能有」
 * 这部分信息丢掉。牌堆密度低（12 张桃 / 156 张）时两种算法差别不到 1 个百分点，
 * 但残局牌池收缩到二三十张时连乘会明显低估，所以这里按总未知张数做一次
 * 无放回抽样，权重取各人的加权平均。
 *
 * 这就是「暖二连时冷色方共 N 张牌，多大概率有桃」的口径。
 */
export function groupAtLeastOne(
    state: GameState,
    playerId: string,
    indexes: readonly number[],
    kind: keyof typeof KEY_CARD_COUNTS,
    predicted?: ReadonlyMap<number, HandGuess>,
): number {
    const pool = poolView(state, playerId)
    let unknownTotal = 0
    let oddsSum = 0
    let factorSum = 0
    for (const index of indexes) {
        const g = state.generals[index]
        if (!g?.alive) continue
        const guess = predicted?.get(index) ?? guessHand(state, playerId, index)
        if (guess.known.some((c) => kindOfName(actualName(c)) === kind)) return 1
        if (guess.unknown <= 0) continue
        unknownTotal += guess.unknown
        oddsSum += guess.unknown * guess.odds(kind)
        factorSum += guess.unknown * guess.evidence(kind)
    }
    if (unknownTotal <= 0) return 0
    const factor = factorSum / unknownTotal
    return weightedAtLeastOne(pool.unseen, pool.left(kind), unknownTotal, oddsSum / unknownTotal * factor)
}

export type TeamSharedKind = 'peach' | 'negate'

export interface TeamResource {
    kind: TeamSharedKind
    /** 参与统计的存活队友数 */
    members: number
    /** 明牌（仍在手）里的张数 */
    known: number
    /** 全队未知手牌里的期望张数 */
    expected: number
    /** 全队至少一张的概率：任一队友有就成立，按互补概率合并 */
    atLeastOne: number
    /** 全队手牌总数 */
    hands: number
}

/**
 * 桃与无懈是全队共享资源：濒死救援、无懈响应都可由任一存活队友打出。
 * `guessHand` 只回答“这个人手里有多少”，团队决策必须看这里。
 *
 * `atLeastOne` 走 `groupAtLeastOne`（同一牌池里一次性抽 N 张的联合概率），
 * 不是各自独立连乘；已使用/已弃置的桃与无懈由 `poolView` 扣减，会同时压低 `expected`。
 */
export function teamResource(
    state: GameState, playerId: string, kind: TeamSharedKind,
): TeamResource {
    const faction = state.players[playerId]?.faction
    const members = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction !== faction)

    let known = 0
    let expected = 0
    let hands = 0
    const predicted = new Map<number, HandGuess>()
    for (const { index } of members) {
        const guess = guessHand(state, playerId, index)
        predicted.set(index, guess)
        known += guess.known.filter((c) => kindOfName(actualName(c)) === kind).length
        expected += guess.expected[kind]
        hands += guess.size
    }
    const atLeastOne = groupAtLeastOne(state, playerId, members.map((m) => m.index), kind, predicted)
    return { kind, members: members.length, known, expected, atLeastOne, hands }
}

// ─────────────────────────────────────────────────────────────
// 对手的后几个回合
// ─────────────────────────────────────────────────────────────

export interface EnemyTurnPlan {
    index: number
    /** 不受延时干扰时，下一回合能造成的伤害 */
    rawDamage: number
    /** 现有延时锦囊折算后的实际伤害 */
    damage: number
    /** 其中来自直伤技能与决斗/火攻的部分（调试与复盘用） */
    skillDamage: number
    /** 攻击范围能否够到我们主帅 */
    reachesCommander: boolean
    /** 本大回合还没行动（马上就要动） */
    actsThisRound: boolean
    /** 综合威胁（下回合预测）：先贴延时、先集火都看这个值 */
    threat: number
}

/**
 * 除【杀】之外，敌方下一回合还能造成的伤害。
 *
 * 只按公开信息估算：技能是否可用、体力与装备、手牌数、我方明牌；
 * 拼点按均势折算，锦囊命中再扣掉我方【无懈】。
 */
function extraThreatDamage(
    state: GameState,
    attacker: GeneralView,
    target: GeneralView | undefined,
    reachesTarget: boolean,
    guess: HandGuess,
    targetSlashes: number,
    negateChance: number,
): { damage: number; reasons: string[] } {
    let damage = 0
    const reasons: string[] = []
    const has = (id: string) => hasSkill(attacker, id)

    // 强袭（界典韦）：每阶段两次，直伤不经过闪；没有武器时每次自损 1 点体力。
    // 没有武器且只剩 1 点体力时无法支付；目标濒死窗口里才会连发两次。
    if (has('dianwei_jie_qiangxi')) {
        const canPay = attacker.hp >= 2 || !!aiWeaponCard(state, attacker)
        const uses = canPay ? (target && target.hp <= 2 ? 2 : 1) : 0
        if (uses > 0) {
            damage += uses
            reasons.push('强袭')
        }
    }
    // 虎啸（关银屏）：出牌阶段限一次，对体力值不小于你的角色造成 1 点火焰伤害
    if (has('guanyinping_huxiao') && target && target.hp >= attacker.hp) {
        damage += 1
        reasons.push('虎啸')
    }
    if (!target || !reachesTarget) return { damage, reasons }

    // 决斗：目标（我方）先出杀；目标手里的杀是明牌，敌人估出的杀数不少于目标就会赢
    const duelChance = guess.atLeastOneKey('duel') * (1 - negateChance)
    if (duelChance > 0 && targetSlashes <= guess.expected.slash) {
        damage += duelChance
        reasons.push('决斗')
    }
    // 火攻：敌人需要有一张与展示牌同花色的牌；目标明牌的花色是已知的
    const fireChance = guess.atLeastOneKey('fire_attack') * (1 - negateChance)
    if (fireChance > 0 && target.hand.length > 0 && guess.unknown > 0) {
        const suits = new Set(target.hand.map((c) => c.suit)).size
        const match = 1 - Math.pow(1 - suits / 4, guess.unknown)
        if (match > 0) {
            damage += fireChance * match
            reasons.push('火攻')
        }
    }
    return { damage, reasons }
}

/**
 * 预测敌方下一回合的行动：手里还估得出多少张杀、有没有诸葛连弩/咆哮，
 * 加上直伤技能与决斗火攻，以及判定区里已有的乐/兵会削弱多少。
 * 连续多回合的威胁按同一套估计外推。
 */
export function predictEnemyTurn(
    state: GameState,
    playerId: string,
    index: number,
    commanderIndex: number,
): EnemyTurnPlan {
    const g = state.generals[index]
    const guess = guessHand(state, playerId, index)
    const commander = commanderIndex >= 0 ? state.generals[commanderIndex] : undefined
    const commanderGuess = commander ? guessHand(state, playerId, commanderIndex) : null
    const crossbow = aiHasWeapon(state, g, EquipmentCardName.CROSSBOW)
    const paoxiao = hasSkill(g, 'zhangfei_paoxiao')
    const reachesCommander = !!commander &&
        getAttackRange(g, commander, state.generals).inRange
    const has = (id: string) => hasSkill(g, id)
    // 诸葛连弩默认不限次数（按 99 估算）；开启“限五次”规则时按 5 张；咆哮同样不限；否则 1 张。
    // 加强版诸葛连弩是「上限改为体力上限」的锁定技，遇到咆哮这类无限制技能时不生效。
    const unlimitedCap = state.skillLimitRule === 'limited' ? 5 : 99
    const slashCap = paoxiao ? unlimitedCap
        : crossbow ? (state.weaponEnhance === true ? Math.max(1, g.maxHp) : unlimitedCap)
        : 1
    let slashAttempts = reachesCommander ? Math.min(guess.expected.slash, slashCap) : 0
    // 侵陵/长标：任意手牌当杀；长标不受距离限制
    if (g.hand.length > 0 &&
        (has('zhurong_changbiao') || (has('liufeng_qinling') && reachesCommander))) {
        slashAttempts = Math.min(slashCap, Math.max(slashAttempts, 1))
    }
    // 天义：拼点赢了本回合多一张杀且无距离，均势按一半折算
    if (has('taishici_tianyi') && g.hand.length > 0 && (commander?.hand.length ?? 0) > 0) {
        slashAttempts = Math.min(slashCap, slashAttempts + 0.5)
    }
    // 主帅手里的闪是明牌：每张闪恰好抵消一刀；防具按期望折算
    const dodgeCards = commanderGuess
        ? commanderGuess.known.filter((c) => c.name === BasicCardName.DODGE).length : 0
    let hitFactor = 1
    const armor = aiArmorName(state, commander)
    if (armor === EquipmentCardName.VINE) hitFactor = 0
    else if (armor === EquipmentCardName.EIGHT_TRIGRAMS) hitFactor = 0.5
    const slashHits = Math.max(0, slashAttempts - dodgeCards) * hitFactor
    const perHit = commander
        ? 1 + slashDamageBonus(state, g, commander, 'future').amount +
            (has('xuchu_jie_luoyi') && !g.luoyiActive ? 1 : 0)
        : 1
    // 酒只加成紧跟着的一张杀
    const wineExtra = Math.min(1, slashHits) * guess.atLeastOneKey('wine')
    const negateChance = teamResource(state, playerId, 'negate').atLeastOne
    const burst = extraThreatDamage(
        state, g, commander, reachesCommander, guess,
        commanderGuess
            ? commanderGuess.known.filter((c) => isSlashCard(c)).length
            : 0,
        negateChance,
    )
    const rawDamage = slashHits * perHit + wineExtra + burst.damage
    let tempoScale = 1
    if (g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE)) tempoScale = 0.25
    if (g.judgeZone.some((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)) tempoScale *= 0.5
    const damage = rawDamage * tempoScale
    const actsThisRound = !g.hasActed
    // 有主帅（斗地主地主 / 统率三军 / 4v4）：伤害预测能对上主帅，威胁看技能主动能力，
    // 手牌数权重从 1.5 降到 1.0——更多手牌既可能是杀，也可能是闪/桃（防御）。
    // 没有主帅（欢乐成双边锋对边锋）：damage 恒为 0，继续沿用原来的手牌数代理口径，避免破坏既有排序。
    const taunt = tauntVector(state, g)
    const threat = commander
        ? Math.round(
            (damage * 10 + guess.size * 1.0 + (crossbow || paoxiao ? 4 : 0) +
                (isLordRole(g.seatRole) ? 3 : 0) + (actsThisRound ? 4 : 0) +
                taunt.active * 0.04) * 10,
        ) / 10
        : Math.round(
            (damage * 10 + guess.size * 1.5 + (crossbow || paoxiao ? 4 : 0) +
                (isLordRole(g.seatRole) ? 3 : 0) + (actsThisRound ? 4 : 0)) * 10,
        ) / 10
    return {
        index, rawDamage, damage, skillDamage: burst.damage,
        reachesCommander, actsThisRound, threat,
    }
}

/** 敌方全部座位的下一回合预测，按威胁从高到低 */
export function enemyPlans(state: GameState, playerId: string): EnemyTurnPlan[] {
    const faction = state.players[playerId]?.faction
    const commanderIndex = state.generals.findIndex(
        (g) => g.alive && g.faction === faction && isLordRole(g.seatRole),
    )
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction !== faction)
        .map(({ index }) => predictEnemyTurn(state, playerId, index, commanderIndex))
        .sort((a, b) => b.threat - a.threat || a.index - b.index)
}

/** 我方主帅在下一轮预计要吃的伤害 */
export function incomingDamage(state: GameState, playerId: string): number {
    return enemyPlans(state, playerId).reduce((sum, plan) => sum + plan.damage, 0)
}

/** 记忆里某名角色明牌含有的花色集合，用于火攻这类“按花色”结算的牌 */
export function knownSuits(state: GameState, generalIndex: number): Set<CardSuit> {
    return new Set(knownHand(state, generalIndex).map((c) => c.suit))
}

// ─────────────────────────────────────────────────────────────
// 已知牌堆顶：观星/恂恂这类“自己把牌排到堆顶”的技能，牌序对 AI 是公开信息
// ─────────────────────────────────────────────────────────────

const deckTopLedger = new WeakMap<GameState, string[]>()

/** 记录自己排到牌堆顶的牌（按堆顶从前到后的顺序） */
export function rememberDeckTop(state: GameState, ids: readonly string[]): void {
    if (ids.length === 0) return
    deckTopLedger.set(state, [...ids])
}

/** 仍然可确定的牌堆顶：牌一旦离开牌堆（被摸走/弃置）就作废 */
export function knownDeckTop(state: GameState): string[] {
    const ids = deckTopLedger.get(state)
    if (!ids || ids.length === 0) return []
    const deckIds = new Set(state.deck.map((card) => card.id))
    return ids.filter((id) => deckIds.has(id))
}

export function exportDeckTop(state: GameState): string[] {
    return [...(deckTopLedger.get(state) ?? [])]
}

export function importDeckTop(state: GameState, snapshot: readonly string[] | null | undefined): void {
    if (!snapshot || snapshot.length === 0) return
    deckTopLedger.set(state, [...snapshot])
}

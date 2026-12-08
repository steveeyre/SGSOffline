/**
 * 确定化：把未知牌局采样成若干与公开历史一致的具体世界。
 *
 * 采样只使用公开信息：己方手牌与亮出过的明牌不动，敌方暗牌与牌堆合成一个未知池重发。
 * 发牌权重按武将留牌倾向与「没出闪/杀/桃」的证据折减，拒绝采样负责把与公开历史矛盾的
 * 世界重发掉。这里只有纯函数与一个统计计数，推演调度仍在 local-ai 的调度层里。
 */
import { BasicCardName, Card, GameState, TrickCardName } from 'sgsoffline-shared'
import { isSlashCard } from './card-utils'
import { experimentOn } from './ai-variant'
import { knownDeckTop } from './ai-memory'
import { focusMargin } from './ai-taunt'
import { declineOf, surplusWeightOf } from './public-events'
import { cardTendencyKind, cardTendencyWeight, handTendencyOf, NEUTRAL_HAND_TENDENCY, SURPLUS_BOOST, type HandTendency } from './hand-tendency'

function localRandom(seed: number): () => number {
    let cursor = seed | 0
    return () => {
        cursor = (cursor + 0x6d2b79f5) | 0
        let t = Math.imul(cursor ^ (cursor >>> 15), 1 | cursor)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

/**
 * 采样未知世界：己方手牌与公开明牌保持不动，把敌方暗牌和牌堆合在一起重洗后重新发牌。
 * 牌池的构成只来自“没见过的牌”这一公开事实，具体归属与牌堆顺序仍是暗的。
 *
 * 开启 belief_determinize 后，发牌权重按该武将的留牌倾向调整：
 * 菜刀将手里的暗牌更可能是杀，卖血将更可能留闪桃。权重只作用于“发到谁手里”，
 * 不改变牌池构成，因此仍然只使用公开信息。
 */
export function determinizeUnknown(
    state: GameState,
    perspective: string,
    knownIds: Set<string>[],
    seed: number,
    forceBelief = false,
): void {
    const ownFaction = state.players[perspective]?.faction
    if (!ownFaction) return
    const evidenceEnabled = experimentOn(ownFaction, 'decline_determinize', true)
    // 已知牌堆顶（观星/恂恂）与拒绝采样都是行为改动，默认关闭，按补丁 A/B 打开
    const knownTop = experimentOn(ownFaction, 'known_top_determinize') ? knownDeckTop(state) : []
    const rejection = experimentOn(ownFaction, 'rejection_determinize')
    const pool: Card[] = [...state.deck]
    const refill: Array<{ index: number; count: number; evidence: DeclineEvidence }> = []
    state.generals.forEach((g, index) => {
        if (!g.alive || g.faction === ownFaction) return
        const handSize = g.hand.length
        const known = knownIds[index] ?? new Set<string>()
        const hidden = g.hand.filter((c) => !known.has(c.id))
        g.hand = g.hand.filter((c) => known.has(c.id))
        pool.push(...hidden)
        refill.push({
            index,
            count: hidden.length,
            evidence: evidenceEnabled
                ? declineEvidenceOf(state, index, handSize)
                : NEUTRAL_DECLINE_EVIDENCE,
        })
    })
    // 已知牌先从牌池里取出：它们不能出现在对手暗牌里，最后按原顺序放回堆顶
    const hoisted: Card[] = []
    for (const id of knownTop) {
        const at = pool.findIndex((card) => card.id === id)
        if (at >= 0) hoisted.push(pool.splice(at, 1)[0])
    }
    const rand = localRandom(seed)
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        const tmp = pool[i]
        pool[i] = pool[j]
        pool[j] = tmp
    }
    const belief = forceBelief || experimentOn(ownFaction, 'belief_determinize')
    if (belief) {
        // 公开历史一致性：除「没出闪/杀/桃」之外，还包括火攻展示、五谷挑选、反间、
        // 裸衣、智慧、伪溃、破竹等亮出过的明牌归属
        const knownForRefill = refill.map(({ index }) => knownIds[index] ?? new Set<string>())
        const evidenceForRefill = refill.map(({ evidence }) => evidence)
        // 同一份洗好的牌池最多重发 REJECTION_ATTEMPTS 次，直到不再出现
        // 「公开证据说几乎不可能有、却仍发到手里」的牌；次数固定，保证同种子确定性
        const dealOnce = (): { hands: Card[][]; deck: Card[]; violations: PublicViolations } => {
            const working = [...pool]
            const hands: Card[][] = refill.map(() => [])
            refill.forEach(({ index, count, evidence }, i) => {
                // 与 guessHand 用同一套上下文：估计与采样不能对同一个人用两份留牌倾向
                const tendency = handTendencyOf(state.generals[index], { focus: focusMargin(state, index) })
                for (let n = 0; n < count && working.length > 0; n++) {
                    hands[i].push(drawByTendency(state, index, working, tendency, evidence, rand, hands[i]))
                }
            })
            return { hands, deck: working, violations: publicViolations(hands, knownForRefill, evidenceForRefill) }
        }
        let dealt = dealOnce()
        let attempts = 1
        if (rejection) {
            while (attempts < REJECTION_ATTEMPTS && dealt.violations.total > 0) {
                dealt = dealOnce()
                attempts++
            }
            determinizeStats.worlds++
            determinizeStats.attempts += attempts
            determinizeStats.violations += dealt.violations.total
            if (attempts > 1) determinizeStats.repaired++
        }
        refill.forEach(({ index }, i) => state.generals[index].hand.push(...dealt.hands[i]))
        state.deck = [...hoisted, ...dealt.deck]
        return
    }
    if (refill.some(({ evidence }) => hasDeclineEvidence(evidence))) {
        for (const { index, count, evidence } of refill) {
            if (!hasDeclineEvidence(evidence)) {
                state.generals[index].hand.push(...pool.splice(0, count))
                continue
            }
            for (let n = 0; n < count && pool.length > 0; n++) {
                state.generals[index].hand.push(
                    drawByTendency(state, index, pool, NEUTRAL_HAND_TENDENCY, evidence, rand))
            }
        }
        state.deck = [...hoisted, ...pool]
        return
    }
    let at = 0
    for (const { index, count } of refill) {
        const cards = pool.slice(at, at + count)
        state.generals[index].hand.push(...cards)
        at += cards.length
    }
    state.deck = [...hoisted, ...pool.slice(at)]
}

type DeclineEvidence = { slash: number; dodge: number; peach: number }

/** 拒绝采样：证据里出现概率 ≤ 该值视为矛盾，触发重发 */
const REJECTION_EVIDENCE_CUTOFF = 0.3
/** 最多重发次数（固定值，保证同种子确定性） */
const REJECTION_ATTEMPTS = 3

const NEUTRAL_DECLINE_EVIDENCE: DeclineEvidence = { slash: 1, dodge: 1, peach: 1 }

/** 中性留牌倾向由 hand-tendency 统一维护（新增维度时这里不用再抄一份） */

function hasDeclineEvidence(evidence: DeclineEvidence): boolean {
    return evidence.slash < 1 || evidence.dodge < 1 || evidence.peach < 1
}

/**
 * 公开的“没出闪/杀/桃”会折减对应牌的发牌权重。
 * 只在该回合内、且手牌没有变多时有效；与 guessHand 的失效规则保持一致。
 */
function declineEvidenceOf(state: GameState, index: number, handSize: number): DeclineEvidence {
    const round = state.roundState?.roundNumber ?? 0
    const factorOf = (kind: keyof DeclineEvidence): number => {
        const event = declineOf(state, index, kind)
        if (!event || event.round !== round || handSize > event.handSize) return 1
        return Math.max(0.05, 1 - Math.max(0, Math.min(1, event.weight)))
    }
    return { slash: factorOf('slash'), dodge: factorOf('dodge'), peach: factorOf('peach') }
}

function declineKindOf(card: Card): keyof DeclineEvidence | null {
    const name = card.originalName ?? card.name
    if (isSlashCard(card)) return 'slash'
    if (name === BasicCardName.DODGE) return 'dodge'
    if (name === BasicCardName.PEACH) return 'peach'
    return null
}

export interface PublicViolations {
    /** 公开证据说几乎不可能、却仍发到手里 */
    decline: number
    /** 公开记录说这张牌在别人手里，却被发到了这里 */
    misplaced: number
    /** 同一张牌被发进两只手（牌池重复计入） */
    duplicate: number
    total: number
}

/** 确定性采样世界的统计：拒绝采样是否真的在修东西 */
export interface DeterminizeStats {
    /** 进入拒绝采样的世界数 */
    worlds: number
    /** 实际发牌次数（含重发） */
    attempts: number
    /** 最后一次发牌仍存在的违规数 */
    violations: number
    /** 至少重发过一次的世界数 */
    repaired: number
}

let determinizeStats: DeterminizeStats = { worlds: 0, attempts: 0, violations: 0, repaired: 0 }

/** 取走累计的确定化统计（供批量复盘写入单局记录） */
export function takeDeterminizeStats(): DeterminizeStats {
    const snapshot = determinizeStats
    determinizeStats = { worlds: 0, attempts: 0, violations: 0, repaired: 0 }
    return snapshot
}

/**
 * 采样世界与公开历史的一致性检查。
 *
 * 公开历史包括两类：
 * 1. 「没出闪/杀/桃」的证据（decline）；
 * 2. 火攻展示、五谷挑选、反间、裸衣、智慧、伪溃、破竹等亮出过的明牌归属（known）。
 * 任何一条被违反都说明采样世界与已知事实矛盾，调用方据此重发（rejection_determinize）。
 */
export function publicViolations(
    hands: ReadonlyArray<readonly Card[]>,
    known: ReadonlyArray<ReadonlySet<string>>,
    evidence: ReadonlyArray<DeclineEvidence>,
): PublicViolations {
    const owner = new Map<string, number>()
    known.forEach((set, index) => {
        for (const id of set) if (!owner.has(id)) owner.set(id, index)
    })
    const seen = new Set<string>()
    let decline = 0
    let misplaced = 0
    let duplicate = 0
    hands.forEach((hand, i) => {
        for (const card of hand) {
            if (seen.has(card.id)) duplicate++
            seen.add(card.id)
            const kind = declineKindOf(card)
            const item = evidence[i]
            if (kind && item && item[kind] <= REJECTION_EVIDENCE_CUTOFF) decline++
            const at = owner.get(card.id)
            if (at !== undefined && at !== i) misplaced++
        }
    })
    return { decline, misplaced, duplicate, total: decline + misplaced + duplicate }
}

/**
 * 按留牌倾向与公开证据从未知牌池里抽一张；权重只影响归属，不改变牌池构成。
 *
 * 证据有两类：公开的「没出闪/杀/桃」（折减）与弃牌阶段的超量弃置（抬高）。
 * 抬高同样乘在发牌权重上，所以采出来的世界与 `guessHand` 的估计是同一个模型。
 *
 * `siblings` 是这一手**已经抽到**的牌：成组偏好（渐营/兵略/坚白）需要同伴才算得出来，
 * 逐张抽的时候把已有牌传进去，采出来的手牌才会呈现「同花色/同名成组」的结构。
 */
function drawByTendency(
    state: GameState,
    index: number,
    pool: Card[],
    tendency: HandTendency,
    evidence: DeclineEvidence,
    rand: () => number,
    siblings: readonly Card[] = [],
): Card {
    const surplus = surplusWeightsOf(state, index)
    const weights = pool.map((card) => {
        let weight = cardTendencyWeight(card, tendency, siblings)
        const kind = cardTendencyKind(card)
        const boost = surplus[kind]
        if (boost) weight *= boost
        const declineKind = declineKindOf(card)
        return declineKind ? weight * evidence[declineKind] : weight
    })
    let total = 0
    for (const weight of weights) total += weight
    let roll = rand() * total
    let at = pool.length - 1
    for (let i = 0; i < pool.length; i++) {
        if (roll < weights[i]) {
            at = i
            break
        }
        roll -= weights[i]
    }
    return pool.splice(at, 1)[0]
}

/**
 * 该角色各类牌因“弃牌阶段超量弃置”而获得的权重乘子。
 * 没有事件时返回空表，避免在热路径上反复算乘子。
 */
function surplusWeightsOf(state: GameState, index: number): Partial<Record<keyof HandTendency, number>> {
    const g = state.generals[index]
    if (!g?.alive || g.hand.length === 0) return {}
    const out: Partial<Record<keyof HandTendency, number>> = {}
    for (const key of ['peach', 'negate', 'dodge'] as const) {
        const weight = surplusWeightOf(state, index, key)
        if (weight <= 0) continue
        for (const kind of Object.keys(SURPLUS_BOOST[key]) as (keyof HandTendency)[]) {
            const boost = SURPLUS_BOOST[key][kind]
            if (!boost) continue
            out[kind] = (out[kind] ?? 1) + weight * boost
        }
    }
    return out
}

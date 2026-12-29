/**
 * 确定化：把未知牌局采样成若干与公开历史一致的具体世界。
 *
 * 采样只使用公开信息：己方手牌与亮出过的明牌不动，敌方暗牌与牌堆合成一个未知池重发。
 * 发牌权重按武将留牌倾向与「没出闪/杀/桃」的证据折减，拒绝采样负责把与公开历史矛盾的
 * 世界重发掉。这里只有纯函数与一个统计计数，推演调度仍在 local-ai 的调度层里。
 */
import { BasicCardName, Card, GameState, TrickCardName } from 'sgsoffline-shared'
import { isSlashCard } from './card-utils'
import { experimentOn, noteExperiment } from './ai-variant'
import { guessHand } from './ai-memory'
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
    // 教师视角（特权信息）：跳过确定化，牌堆顺序与敌方暗牌保持真实，
    // 让搜索在「看得到牌堆与对方手牌」的前提下估值（蒸馏用的老师，默认关闭）。
    // 只影响被采样的推演世界：拆/顺等「从背面手牌里挑一张」的候选仍由 knownHand 的
    // 明牌生成，教师照样只能盲选，学不到人类/学生拿不到的信息。
    if (experimentOn(ownFaction, 'teacher_vision', false)) {
        noteExperiment('teacher_vision')
        return
    }
    const evidenceEnabled = experimentOn(ownFaction, 'decline_determinize', true)
    // 已知牌堆顶与拒绝采样两个开关从没有 A/B 证据，已删除；定牌只按“无已知顶牌”口径走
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
    const rand = localRandom(seed)
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        const tmp = pool[i]
        pool[i] = pool[j]
        pool[j] = tmp
    }
    const belief = forceBelief
    if (belief) {
        // 公开历史一致性：除「没出闪/杀/桃」之外，还包括火攻展示、五谷挑选、反间、
        // 裸衣、智慧、伪溃、破竹等亮出过的明牌归属
        const knownForRefill = refill.map(({ index }) => knownIds[index] ?? new Set<string>())
        const evidenceForRefill = refill.map(({ evidence }) => evidence)
        // 按公开证据的一份洗好的牌池重发一次；重发（拒绝采样）从没有 A/B 证据，已删除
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
        const dealt = dealOnce()
        beliefAudit.calls += 1
        beliefAudit.decline += dealt.violations.decline
        beliefAudit.misplaced += dealt.violations.misplaced
        beliefAudit.duplicate += dealt.violations.duplicate
        for (const hand of dealt.hands) beliefAudit.cards += hand.length
        refill.forEach(({ index }, i) => state.generals[index].hand.push(...dealt.hands[i]))
        state.deck = [...dealt.deck]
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
        state.deck = [...pool]
        return
    }
    let at = 0
    for (const { index, count } of refill) {
        const cards = pool.slice(at, at + count)
        state.generals[index].hand.push(...cards)
        at += cards.length
    }
    state.deck = [...pool.slice(at)]
}

type DeclineEvidence = { slash: number; dodge: number; peach: number }

/** 证据里出现概率 ≤ 该值视为矛盾（留牌倾向估计用它判「几乎不会有」） */
const REJECTION_EVIDENCE_CUTOFF = 0.3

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

/**
 * 采样世界与公开历史的一致性检查。
 *
 * 公开历史包括两类：
 * 1. 「没出闪/杀/桃」的证据（decline）；
 * 2. 火攻展示、五谷挑选、反间、裸衣、智慧、伪溃、破竹等亮出过的明牌归属（known）。
 * 任何一条被违反都说明采样世界与已知事实矛盾，publicViolations 只做诊断，不再触发重发。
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
    const weightOf = (card: Card): number => {
        let weight = cardTendencyWeight(card, tendency, siblings)
        const kind = cardTendencyKind(card)
        const boost = surplus[kind]
        if (boost) weight *= boost
        const declineKind = declineKindOf(card)
        return declineKind ? weight * evidence[declineKind] : weight
    }
    // 公开证据说「几乎不可能有」的牌，只要池里还有别的选择就一张也不发：
    // 把可行世界（与公开历史不矛盾）当成条件集，在集内按留牌倾向重新归一，
    // 而不是给矛盾牌留一个 0.05 的尾巴（那样采出来的世界根本不可能存在，PIMC 是在假世界上推演）。
    // 整池都被排除时才退回全池——宁可发一张矛盾牌，也不能少发一张把牌弄丢。
    const usable = pool.filter((card) => {
        const declineKind = declineKindOf(card)
        return !(declineKind && evidence[declineKind] <= REJECTION_EVIDENCE_CUTOFF)
    })
    const source = usable.length > 0 ? usable : pool
    const weights = source.map(weightOf)
    let total = 0
    for (const weight of weights) total += weight
    let roll = rand() * total
    let at = source.length - 1
    for (let i = 0; i < source.length; i++) {
        if (roll < weights[i]) {
            at = i
            break
        }
        roll -= weights[i]
    }
    const picked = source[at]
    return pool.splice(pool.indexOf(picked), 1)[0]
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

/**
 * 信念采样的运行期账目：只统计 `forceBelief` 分支（真正按留牌倾向重发的那一次）。
 *
 * `publicViolations` 以前算完就丢，采样世界是否与公开历史矛盾没有任何出口可查；
 * P4 的门禁「定牌不违反公开信息」因此无法度量。这里把它累积起来，由检查侧读取。
 * 计数只在采样路径上做整数加法，不进决策，也不影响采样结果。
 */
export interface BeliefAudit {
    /** 采样次数 */
    calls: number
    /** 公开证据说几乎不可能、却仍发到手里的牌数 */
    decline: number
    /** 公开记录说这张牌在别人手里、却被发到这里 */
    misplaced: number
    /** 同一张牌被发进两只手 */
    duplicate: number
    /** 一共发出去的牌数（decline 的分母） */
    cards: number
}

const beliefAudit: BeliefAudit = { calls: 0, decline: 0, misplaced: 0, duplicate: 0, cards: 0 }

/** 读取并清零采样账目；返回的是清零前的快照 */
export function takeBeliefAudit(): BeliefAudit {
    const snapshot = { ...beliefAudit }
    beliefAudit.calls = 0
    beliefAudit.decline = 0
    beliefAudit.misplaced = 0
    beliefAudit.duplicate = 0
    beliefAudit.cards = 0
    return snapshot
}

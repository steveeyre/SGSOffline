/**
 * 观星类“观看牌堆顶若干张牌并分配顶/底”的排列模型。
 * 顺序假设：本人判定区（后放先判）→ 本人摸牌 → 下家判定区 → 下家摸牌 → 其余置底。
 * 只做排列建议，不参与引擎结算。
 */
import { Card, CardSuit, GameState, TrickCardName } from 'sgsoffline-shared'
import { generalHasSkillMaybe as hasSkill } from './skill-state'

export type GeneralView = GameState['generals'][number]

export interface GuanxingPlan {
    top: Card[]
    bottom: Card[]
}

export interface GuanxingInput {
    state: GameState
    selfIndex: number
    cards: readonly Card[]
    /** 保留价值：越高越舍不得牺牲；判定牌会进弃牌堆，因此取最低分的符合牌 */
    score: (card: Card) => number
    /** 摸到手里的价值：默认同 score */
    drawScore?: (card: Card) => number
    /** 下家摸到这张牌的价值（越高越适合给下家）；默认同 score */
    nextDrawScore?: (card: Card, nextIndex: number) => number
    /** 结束阶段再次观星：本人本回合不会再判定或摸牌 */
    endPhase?: boolean
}

/** 判定结果是否对判定者有利 */
export function judgeFavorable(delayedName: string, judged: Card): boolean {
    if (delayedName === TrickCardName.OVERINDULGENCE) return judged.suit === CardSuit.HEART
    if (delayedName === TrickCardName.SUPPLY_SHORTAGE) return judged.suit === CardSuit.CLUB
    if (delayedName === TrickCardName.LIGHTNING) {
        return !(judged.suit === CardSuit.SPADE && judged.value >= 2 && judged.value <= 9)
    }
    return true
}

function isLightning(card: Card): boolean {
    return card.name === TrickCardName.LIGHTNING
}

function nextAlive(state: GameState, idx: number): GeneralView | undefined {
    const n = state.generals.length
    for (let step = 1; step < n; step++) {
        const g = state.generals[(idx + step) % n]
        if (g?.alive) return g
    }
    return undefined
}

/** 摸牌阶段预计摸几张（跳过摸牌记 0） */
export function estimateDrawCount(self: GeneralView, skipDraw: boolean): number {
    if (skipDraw) return 0
    let count = 2
    if (hasSkill(self, 'zhouyu_yingzi') || hasSkill(self, 'zhouyu_jie_yingzi')) {
        count = 3
    }
    if (self.yingMark) count += 1
    if (self.duliangDrawBonusCount) count += self.duliangDrawBonusCount
    return count
}

export function planGuanxing(input: GuanxingInput): GuanxingPlan {
    const { state, selfIndex, score } = input
    const drawScore = input.drawScore ?? score
    const self = state.generals[selfIndex]
    const pool = [...input.cards]
    const top: Card[] = []
    const taken = new Set<string>()

    const take = (want: (card: Card) => boolean): Card | undefined => {
        let best: Card | undefined
        for (const card of pool) {
            if (taken.has(card.id) || !want(card)) continue
            if (!best || score(card) < score(best)) best = card
        }
        if (best) taken.add(best.id)
        return best
    }

    let skipDraw = false
    let lightningTransfers = false

    if (self && !input.endPhase) {
        for (const delayed of [...self.judgeZone].reverse()) {
            const chosen = take((c) => judgeFavorable(delayed.name, c)) ?? take(() => true)
            if (!chosen) break
            top.push(chosen)
            if (delayed.name === TrickCardName.SUPPLY_SHORTAGE && !judgeFavorable(delayed.name, chosen)) {
                skipDraw = true
            }
            if (isLightning(delayed) && !judgeFavorable(delayed.name, chosen)) {
                lightningTransfers = true
            }
        }
    }

    if (self && !input.endPhase) {
        const draws = estimateDrawCount(self, skipDraw)
        const ranked = pool
            .filter((c) => !taken.has(c.id))
            .map((c) => ({ c, v: drawScore(c) }))
            .sort((a, b) => b.v - a.v)
        for (let i = 0; i < draws && i < ranked.length; i++) {
            taken.add(ranked[i].c.id)
            top.push(ranked[i].c)
        }
    }

    const next = nextAlive(state, selfIndex)
    if (next) {
        const friendly = !!self && next.faction === self.faction
        const slots: string[] = []
        if (lightningTransfers) slots.push(TrickCardName.LIGHTNING)
        for (const delayed of [...next.judgeZone].reverse()) slots.push(delayed.name)
        let nextSkipDraw = false
        for (const name of slots) {
            const chosen = take((c) => judgeFavorable(name, c) === friendly) ?? take(() => true)
            if (!chosen) break
            top.push(chosen)
            if (name === TrickCardName.SUPPLY_SHORTAGE && !judgeFavorable(name, chosen)) {
                nextSkipDraw = true
            }
        }
        // 下家摸牌也在观星控制范围内：队友给需要的牌，敌人塞废牌。
        const nextIndex = state.generals.indexOf(next)
        const nextScore = input.nextDrawScore ?? ((c: Card) => score(c))
        const nextDraws = estimateDrawCount(next, nextSkipDraw)
        const rankedNext = pool
            .filter((c) => !taken.has(c.id))
            .map((c) => ({ c, v: nextScore(c, nextIndex) }))
            .sort((a, b) => (friendly ? b.v - a.v : a.v - b.v))
        for (let i = 0; i < nextDraws && i < rankedNext.length; i++) {
            taken.add(rankedNext[i].c.id)
            top.push(rankedNext[i].c)
        }
    }

    const bottom = pool
        .filter((c) => !taken.has(c.id))
        .sort((a, b) => score(a) - score(b))
    return { top, bottom }
}

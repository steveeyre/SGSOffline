/**
 * 公开响应事件：只记录牌桌上人人可见的“某人没出牌”，供 AI 推断手牌。
 *
 * 一次“没出闪/没出杀/没救桃/没打无懈”既可能是手里真没有，也可能是故意留着。
 * 这里只存事件本身与一个 0..1 的“像真没有”权重，由记录方按公开局面给出；
 * 读取方还要检查“该角色此后是否又摸了牌”，摸过就作废。
 */
import { BasicCardName, Card, GameState, TrickCardName } from 'sgsoffline-shared'

export type DeclinedKind = 'dodge' | 'slash' | 'peach' | 'negate'

export interface DeclineEvent {
    kind: DeclinedKind
    round: number
    /** 记录时的手牌数：之后手牌变多说明又进过新牌，证据作废 */
    handSize: number
    /** 0..1，越大越像“手里确实没有这类牌” */
    weight: number
}

export interface DeclineSnapshot {
    generalIndex: number
    event: DeclineEvent
}

type PlayerDeclines = Partial<Record<DeclinedKind, DeclineEvent>>

const ledger = new WeakMap<GameState, Map<number, PlayerDeclines>>()

/** 引擎在公开的“放弃响应”分支调用；权重由调用方按公开局面估算 */
export function noteDecline(
    state: GameState,
    generalIndex: number,
    kind: DeclinedKind,
    weight: number,
): void {
    const g = state.generals[generalIndex]
    if (!g?.alive || weight <= 0) return
    const round = state.roundState?.roundNumber ?? 0
    let byPlayer = ledger.get(state)
    if (!byPlayer) {
        byPlayer = new Map()
        ledger.set(state, byPlayer)
    }
    const entries = byPlayer.get(generalIndex) ?? {}
    const prev = entries[kind]
    if (prev && prev.round > round) return
    // 同一回合内多次同款放弃，取“最像真没有”的一次
    if (prev && prev.round === round && prev.weight >= weight) return
    entries[kind] = { kind, round, handSize: g.hand.length, weight }
    byPlayer.set(generalIndex, entries)
}

export function declineOf(
    state: GameState,
    generalIndex: number,
    kind: DeclinedKind,
): DeclineEvent | undefined {
    return ledger.get(state)?.get(generalIndex)?.[kind]
}

export function exportDeclines(state: GameState): DeclineSnapshot[] {
    const byPlayer = ledger.get(state)
    if (!byPlayer) return []
    const out: DeclineSnapshot[] = []
    for (const [generalIndex, entries] of byPlayer) {
        for (const event of Object.values(entries)) {
            if (event) out.push({ generalIndex, event: { ...event } })
        }
    }
    return out
}

export function importDeclines(
    state: GameState,
    snapshot: DeclineSnapshot[] | null | undefined,
): void {
    if (!snapshot || snapshot.length === 0) return
    const byPlayer = new Map<number, PlayerDeclines>()
    for (const { generalIndex, event } of snapshot) {
        const entries = byPlayer.get(generalIndex) ?? {}
        entries[event.kind] = { ...event }
        byPlayer.set(generalIndex, entries)
    }
    ledger.set(state, byPlayer)
}

// ─────────────────────────────────────────────────────────────
// 弃牌阶段的“超量弃置”：弃掉的牌说明他手里还有更好的
// ─────────────────────────────────────────────────────────────

/**
 * 只能由「弃牌阶段因超出手牌上限而弃置」产生的事件。
 *
 * 规则依据（用户口径）：弃桃则大概率还有桃，弃无懈说明牌很好。
 * 推理是单向的：被迫弃掉一张高价值牌，说明这类牌原本不止一张（或者手里有更值钱的牌），
 * 所以它只抬高「仍有这类牌」的概率，不做任何反向推断。主动使用/被拆顺掉的牌不在此列
 * ——那些是「已经用掉了」，只会让剩余张数变少（那由 poolView 的牌池扣减负责）。
 */
export type SurplusKind = 'peach' | 'negate' | 'dodge'

export interface SurplusEvent {
    kind: SurplusKind
    round: number
    /** 记录时弃置后的手牌数：为 0 说明已经空手，这条证据立即作废 */
    handSize: number
    /** 0..1，越大越像「他还有这类牌」 */
    weight: number
}

type PlayerSurplus = Partial<Record<SurplusKind, SurplusEvent>>

const surplusLedger = new WeakMap<GameState, Map<number, PlayerSurplus>>()

/** 引擎在弃牌阶段结算后调用：记录「谁被迫弃掉了哪类关键牌」 */
export function noteSurplusDiscard(
    state: GameState,
    generalIndex: number,
    kind: SurplusKind,
    weight: number,
): void {
    const g = state.generals[generalIndex]
    if (!g?.alive || weight <= 0) return
    let byPlayer = surplusLedger.get(state)
    if (!byPlayer) {
        byPlayer = new Map()
        surplusLedger.set(state, byPlayer)
    }
    const entries = byPlayer.get(generalIndex) ?? {}
    const prev = entries[kind]
    // 同一类牌反复出现时取更强的一次；换了回合就覆盖，避免旧回合的结论被无限沿用
    const round = state.roundState?.roundNumber ?? 0
    if (prev && prev.round === round && prev.weight >= weight) return
    entries[kind] = { kind, round, handSize: g.hand.length, weight }
    byPlayer.set(generalIndex, entries)
}

export function surplusOf(state: GameState, generalIndex: number): PlayerSurplus | undefined {
    return surplusLedger.get(state)?.get(generalIndex)
}

/** 这张牌属不属于「被迫弃掉反而说明手里还有」的三类牌 */
export function surplusKindOf(card: Card): SurplusKind | null {
    const name = card.originalName ?? card.name
    if (name === BasicCardName.PEACH) return 'peach'
    if (name === TrickCardName.NEGATE) return 'negate'
    if (name === BasicCardName.DODGE) return 'dodge'
    return null
}

/**
 * 一条弃牌证据的有效性：只能在「本回合或下一回合」内使用，且目标还有手牌。
 *
 * 再往后他的牌大概率已经被用掉/换掉，继续沿用旧结论就会把「弃过桃」当成「永远有桃」。
 */
export const SURPLUS_ROUND_WINDOW = 1

export function surplusWeightOf(
    state: GameState,
    generalIndex: number,
    kind: SurplusKind,
): number {
    const event = surplusOf(state, generalIndex)?.[kind]
    if (!event) return 0
    const g = state.generals[generalIndex]
    if (!g?.alive || g.hand.length === 0) return 0
    const round = state.roundState?.roundNumber ?? 0
    if (round - event.round > SURPLUS_ROUND_WINDOW) return 0
    return event.weight
}

export interface SurplusSnapshot {
    generalIndex: number
    event: SurplusEvent
}

export function exportSurplus(state: GameState): SurplusSnapshot[] {
    const byPlayer = surplusLedger.get(state)
    if (!byPlayer) return []
    const out: SurplusSnapshot[] = []
    for (const [generalIndex, entries] of byPlayer) {
        for (const event of Object.values(entries)) {
            if (event) out.push({ generalIndex, event: { ...event } })
        }
    }
    return out
}

export function importSurplus(
    state: GameState,
    snapshot: SurplusSnapshot[] | null | undefined,
): void {
    if (!snapshot || snapshot.length === 0) return
    const byPlayer = new Map<number, PlayerSurplus>()
    for (const { generalIndex, event } of snapshot) {
        const entries = byPlayer.get(generalIndex) ?? {}
        entries[event.kind] = { ...event }
        byPlayer.set(generalIndex, entries)
    }
    surplusLedger.set(state, byPlayer)
}

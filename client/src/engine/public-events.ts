/**
 * 公开响应事件：只记录牌桌上人人可见的“某人没出牌”，供 AI 推断手牌。
 *
 * 一次“没出闪/没出杀/没救桃/没打无懈”既可能是手里真没有，也可能是故意留着。
 * 这里只存事件本身与一个 0..1 的“像真没有”权重，由记录方按公开局面给出；
 * 读取方还要检查“该角色此后是否又摸了牌”，摸过就作废。
 */
import type { GameState } from 'sgsoffline-shared'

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

/**
 * 留牌倾向「强度」对手牌预测的边际影响（纯测量，不改生产代码）。
 *
 * 生产里 `TENDENCY_CLAMP = { min: 0.75, max: 1.6 }`，权重最多 1.6 倍倾斜。
 * 这里把 `handTendencyOf` 的结果按 `1 + (v - 1) × stretch` 拉伸，模拟「更宽的 clamp」，
 * 用同一批真实手牌算 L1，看倾斜变大到底有没有让采样更准。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_belief-stretch.ts -- --seeds=1000 --step=120 --rounds=40
 */
import { BasicCardName, Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { declineOf, exportDeclines, exportSurplus, importDeclines, importSurplus, surplusWeightOf } from '../../src/engine/public-events'
import {
    SURPLUS_BOOST, TENDENCY_KEYS, cardTendencyKind, cardTendencyWeight, handTendencyOf, type HandTendency,
} from '../../src/engine/hand-tendency'
import { focusMargin } from '../../src/engine/ai-taunt'
import { isSlashCard } from '../../src/engine/card-utils'

const KIND = ['slash', 'dodge', 'peach', 'other'] as const
type Kind = (typeof KIND)[number]
const CUTOFF = 0.3

const kindOf = (c: any): Kind => {
    if (isSlashCard(c)) return 'slash'
    if (c.name === BasicCardName.DODGE) return 'dodge'
    if (c.name === BasicCardName.PEACH) return 'peach'
    return 'other'
}
const declineKindOf = (c: any): 'slash' | 'dodge' | 'peach' | null => {
    const k = kindOf(c)
    return k === 'other' ? null : k
}

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const step = Number(arg('step', '120'))
const rounds = Number(arg('rounds', '40'))
const stretches = arg('stretch', '1,2,3').split(',').map(Number)

function randOf(seed: number): () => number {
    let cursor = seed | 0
    return () => {
        cursor = (cursor + 0x6d2b79f5) | 0
        let t = Math.imul(cursor ^ (cursor >>> 15), 1 | cursor)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

const stretchOf = (t: HandTendency, k: number): HandTendency => {
    const out = { ...t }
    for (const key of TENDENCY_KEYS) out[key] = 1 + (out[key] - 1) * k
    return out
}

function boostOf(state: GameState, index: number): Partial<Record<keyof HandTendency, number>> {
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

/** 按给定倾向强度，从「未知池」重发一次敌方手牌 */
function dealOnce(state: GameState, owner: string, seed: number, stretch: number): void {
    const own = state.players[owner]?.faction
    const rand = randOf(seed)
    const pool: any[] = [...state.deck]
    const slots: Array<{ index: number; count: number; evidence: Record<'slash' | 'dodge' | 'peach', number> }> = []
    const round = state.roundState?.roundNumber ?? 0
    state.generals.forEach((g: any, index: number) => {
        if (!g.alive || g.faction === own) return
        const handSize = g.hand.length
        const factor = (k: 'slash' | 'dodge' | 'peach') => {
            const ev = declineOf(state, index, k)
            if (!ev || ev.round !== round || handSize > ev.handSize) return 1
            return Math.max(0.05, 1 - Math.max(0, Math.min(1, ev.weight)))
        }
        pool.push(...g.hand)
        g.hand = []
        slots.push({ index, count: handSize, evidence: { slash: factor('slash'), dodge: factor('dodge'), peach: factor('peach') } })
    })
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        const tmp = pool[i]
        pool[i] = pool[j]
        pool[j] = tmp
    }
    for (const { index, count, evidence } of slots) {
        const g = state.generals[index]
        const tendency = stretchOf(handTendencyOf(g, { focus: focusMargin(state, index) }), stretch)
        const boost = boostOf(state, index)
        const hand: any[] = []
        for (let n = 0; n < count && pool.length > 0; n++) {
            const usable = pool.filter((c) => {
                const dk = declineKindOf(c)
                return !(dk && evidence[dk] <= CUTOFF)
            })
            const src = usable.length > 0 ? usable : pool
            const weights = src.map((c) => {
                let w = cardTendencyWeight(c, tendency, hand)
                const kind = cardTendencyKind(c)
                if (boost[kind]) w *= boost[kind]!
                const dk = declineKindOf(c)
                return dk ? w * evidence[dk] : w
            })
            let total = 0
            for (const w of weights) total += w
            let roll = rand() * total
            let at = src.length - 1
            for (let i = 0; i < src.length; i++) {
                if (roll < weights[i]) { at = i; break }
                roll -= weights[i]
            }
            const picked = src[at]
            pool.splice(pool.indexOf(picked), 1)
            hand.push(picked)
        }
        g.hand = hand
    }
}

function measure(seed: number): void {
    let n = 0
    let done = false
    runSelfPlayGame(seed, Faction.WARM, {
        onSnapshot: (s: GameState) => {
            n++
            if (n !== step || done) return
            done = true
            const warmIndex = s.generals
                .map((g: any, i: number) => (g.faction === Faction.WARM ? i : -1))
                .filter((i: number) => i >= 0)
            const sizes = warmIndex.map((i: number) => s.generals[i].hand.length)
            if (sizes.reduce((a: number, b: number) => a + b, 0) === 0) return
            const truth = warmIndex.map((i: number) => {
                const c = { slash: 0, dodge: 0, peach: 0, other: 0 }
                for (const card of s.generals[i].hand) c[kindOf(card)]++
                return c
            })
            const owner = Object.entries(s.players as Record<string, { faction: Faction }>)
                .find(([, p]) => p.faction === Faction.COOL)?.[0]
            if (!owner) return
            console.log(`seed=${seed} 步${step} 暖方手牌[${sizes.join(',')}]`)
            for (const stretch of stretches) {
                const sum = warmIndex.map(() => ({ slash: 0, dodge: 0, peach: 0, other: 0 }))
                for (let r = 0; r < rounds; r++) {
                    const w = structuredClone(s)
                    w.log = []
                    importDeclines(w, exportDeclines(s))
                    importSurplus(w, exportSurplus(s))
                    dealOnce(w, owner, 7000 + r, stretch)
                    warmIndex.forEach((gi: number, slot: number) => {
                        for (const card of w.generals[gi].hand) sum[slot][kindOf(card)]++
                    })
                }
                let l1 = 0
                warmIndex.forEach((gi: number, slot: number) => {
                    for (const k of KIND) l1 += Math.abs(sum[slot][k] / rounds - truth[slot][k])
                })
                console.log(`  stretch=${stretch}  L1=${l1.toFixed(2)}`)
            }
        },
    })
}

for (const seed of seeds) measure(seed)

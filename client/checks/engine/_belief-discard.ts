/**
 * 「弃牌阶段弃了什么」的强信号频率（P5 前置测量）。
 *
 * F-350 证明单局弃牌只有 2–3 张，做统计学习不够；但「一次弃 2+ 张同类牌」是确定性信号：
 * 他这类牌多到用不完，剩下还多；弃掉的那张已经不在手里。
 *
 * 这里量三件事：
 *   1. 每次弃牌事件弃几张（单次分布）
 *   2. 单次弃 2+ 张同类牌的次数（强信号频率）
 *   3. 被弃牌名 top（看哪些牌最常被丢掉）
 *
 * 用快照手牌差集反推弃掉的牌：只在 `discardedHandThisPhase` 增长的瞬间取差，
 * 避免把响应/打出算进来。注意 `Card.id` 是 string。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_belief-discard.ts -- --seeds=1000,... --max=150
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const maxSteps = Number(arg('max', '150'))

type Burst = { seed: number; general: string; cards: string[] }
const bursts: Burst[] = []

function scan(seed: number) {
    const last = new Map<number, number>()
    const handSnap = new Map<number, string[]>()
    const handName = new Map<number, Map<string, string>>()
    let rounds = 0
    let lastRound = -1
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: (s: GameState) => {
            const round = s.roundState?.roundNumber ?? 0
            if (round !== lastRound) { rounds = Math.max(rounds, round); lastRound = round }
            s.generals.forEach((g: any, i: number) => {
                if (g.faction !== Faction.WARM) return
                const now = g.discardedHandThisPhase ?? 0
                const before = last.get(i) ?? 0
                const hand: any[] = Array.isArray(g.hand) ? g.hand : []
                const ids: string[] = hand.map((c: any) => String(c?.id ?? ''))
                const nameOf = new Map<string, string>()
                hand.forEach((c: any) => nameOf.set(String(c?.id ?? ''), String(c?.name ?? '?')))

                if (now > before && ids.length > 0) {
                    const d = now - before
                    const prevIds = handSnap.get(i) ?? []
                    const prevNames = handName.get(i) ?? new Map<string, string>()
                    const goneIds = prevIds.filter((x) => !ids.includes(x))
                    const gone = goneIds.map((x) => prevNames.get(x) ?? '?')
                    const picked = gone.slice(-d)
                    if (picked.length > 0) {
                        bursts.push({ seed, general: String(g.generalId ?? `#${i}`), cards: picked })
                    }
                }
                last.set(i, now)
                handSnap.set(i, ids)
                handName.set(i, nameOf)
            })
        },
    })
    return rounds
}

const rounds = seeds.map(scan)

const bySize = new Map<number, number>()
let total = 0
for (const b of bursts) { bySize.set(b.cards.length, (bySize.get(b.cards.length) ?? 0) + 1); total += b.cards.length }

const strong = bursts.filter((b) => {
    const m = new Map<string, number>()
    b.cards.forEach((c) => m.set(c, (m.get(c) ?? 0) + 1))
    return [...m.values()].some((v) => v >= 2)
})

const nameCount = new Map<string, number>()
bursts.forEach((b) => b.cards.forEach((c) => nameCount.set(c, (nameCount.get(c) ?? 0) + 1)))
const top = [...nameCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)

console.log(`跑了 ${seeds.length} 局（每局上限 ${maxSteps} 步，实际 2–${Math.max(...rounds)} 轮）`)
console.log(`弃牌事件 ${bursts.length} 次，共 ${total} 张`)
console.log('单次弃牌张数分布：' + [...bySize.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}张×${v}次`).join('  '))
console.log(`强信号（单次弃 2+ 张同类）：${strong.length} 次 / ${bursts.length} 次事件（${bursts.length ? ((strong.length / bursts.length) * 100).toFixed(0) : 0}%）`)
for (const b of strong) console.log(`  seed=${b.seed} ${b.general} → ${b.cards.join(' ')}`)
console.log('被弃牌名 top：' + top.map(([n, c]) => `${n}×${c}`).join('  '))
console.log('---')
console.log('口径：只统计敌方（Faction.WARM）弃牌阶段，用快照手牌差集反推具体牌；差集不足 d 张时不补。')

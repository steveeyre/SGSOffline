/**
 * P4e：对 P4d 中被 `belief_respond` 改判的关键响应点做独立高采样复核。
 * 复现 seed 1003 / 1015 / 1028 的关键响应局面，取出原「出牌」动作，
 * 用一批全新的 fixed seeds、完整后验采样跑 32 个世界，成对比较「出牌 vs 放弃」的推演值。
 * 若新世界上放弃并不优于出牌，说明 P4d 的改判更像少量世界下的噪声，不应默认开启。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { aiRespond, takeRespondTrace } from '../../src/engine/local-ai'
import { cloneGameState, rolloutRespond } from '../../src/engine/ai-sim'
import { knownHand } from '../../src/engine/ai-memory'
import { setRandomCursor } from '../../src/engine/rng'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}
const seeds = arg('seeds', '1015,1018').split(',').map(Number).filter(Number.isFinite)
const worlds = Number(arg('worlds', '32'))
const outPath = arg('out', '../docs/reports/tactical-p4e-belief-respond-confirm.json')

function bank(mode: 'collect' | 'control' | 'treatment') {
    const searchOn = mode !== 'collect'
    const base = {
        rules: [] as never[],
        experiments: {
            belief_calibrate: false,
            belief_respond: false,
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: searchOn, negate_rollout: searchOn, peach_rollout: false,
        },
    }
    return {
        warm: { ...base, id: 'p4e-belief-respond', experiments: { ...base.experiments, belief_respond: mode === 'treatment' } },
        cool: { ...base, id: 'p4e-belief-respond' },
    }
}

interface Point { seed: number; step: number; pendingType: string; targetIndex: number; ownerId: string; state: GameState }
function collectPoint(seed: number): Point | null {
    loadPatchBank(bank('collect'))
    let point: Point | null = null
    let stepNo = 0
    runSelfPlayGame(seed, Faction.WARM, {
        onSnapshot: () => { stepNo += 1 },
        onBeforeRespond: (s: GameState) => {
            if (point) return
            const pending = s.pendingResponseQueue?.[0]
            if (!pending) return
            const targetIndex = pending.targetGeneralIndex
            const g = s.generals[targetIndex]
            if (!g?.alive || g.faction !== Faction.WARM || !g.playerId) return
            const critical = g.hp <= 2 || g.seatRole === 'commander' || g.hand.length <= 2
            if (!critical) return
            const clone = cloneGameState(s)
            if (!clone) return
            point = { seed, step: stepNo, pendingType: pending.type, targetIndex, ownerId: g.playerId, state: clone }
        },
    })
    return point
}

const clamp = (v: number) => Math.max(-10000, Math.min(10000, v))
const mean = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : Number.NaN
const median = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b)
    return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : Number.NaN
}

const rows: Array<Record<string, unknown>> = []
let confirmedTreatment = 0
let validCount = 0
for (const seed of seeds) {
    const point = collectPoint(seed)
    if (!point) {
        rows.push({ seed, error: 'NO_POINT' })
        continue
    }
    const cursor = (0x51ed2701 ^ Math.imul(seed, 2654435761) ^ Math.imul(point.step + 1, 0x9e3779b9)) >>> 0
    const chosenBy: Record<'control' | 'treatment', string> = { control: '?', treatment: '?' }
    let cardId: string | null = null
    for (const mode of ['control', 'treatment'] as const) {
        loadPatchBank(bank(mode))
        const clone = cloneGameState(point.state)
        if (!clone) continue
        setRandomCursor(cursor)
        const beforeIds = new Set(clone.generals[point.targetIndex].hand.map((c: any) => c.id))
        takeRespondTrace()
        aiRespond(clone, point.ownerId)
        const trace = takeRespondTrace()
        chosenBy[mode] = trace?.chosen ?? 'NO_ACTION'
        const afterIds = new Set(clone.generals[point.targetIndex].hand.map((c: any) => c.id))
        const removed = [...beforeIds].filter((id) => !afterIds.has(id))
        if (!cardId && chosenBy[mode] !== 'decline' && removed.length === 1) cardId = removed[0]
    }
    if (!cardId) {
        rows.push({
            seed, pendingType: point.pendingType, targetIndex: point.targetIndex,
            error: 'CARD_PAYLOAD_UNAVAILABLE', chosenBy,
        })
        continue
    }
    const cardPayload = { cardId }
    const declinePayload = { action: 'decline' }
    const knownIds = point.state.generals.map((_, index) =>
        new Set(knownHand(point.state, index).map((c: any) => c.id)))
    const cardValues: number[] = []
    const declineValues: number[] = []
    let nulls = 0
    const seedBase = (0x51ed2701 ^ Math.imul(seed, 2654435761)) >>> 0
    for (let i = 0; i < worlds; i++) {
        const s = (seedBase + Math.imul(i, 0x9e3779b9)) >>> 0
        const cv = rolloutRespond(point.state, point.ownerId, cardPayload, knownIds, s,
            { plies: 32, belief: true })
        const dv = rolloutRespond(point.state, point.ownerId, declinePayload, knownIds, s,
            { plies: 32, belief: true })
        if (cv === null || dv === null) { nulls += 1; continue }
        cardValues.push(cv)
        declineValues.push(dv)
    }
    const diffs = cardValues.map((v, i) => v - declineValues[i])
    const declineMedian = median(declineValues)
    const cardMedian = median(cardValues)
    const declineBetterWorlds = diffs.filter((d) => d < 0).length
    const bestChoice = declineMedian > cardMedian ? 'decline' : 'card'
    const treatmentMatches = chosenBy.treatment.includes(`:${bestChoice}`)
    if (treatmentMatches) confirmedTreatment += 1
    validCount += 1
    rows.push({
        seed, pendingType: point.pendingType, targetIndex: point.targetIndex,
        hand: point.state.generals[point.targetIndex].hand.length,
        hp: point.state.generals[point.targetIndex].hp,
        chosenBy, treatmentMatchesBest: treatmentMatches,
        cardPayload, worlds: cardValues.length, nulls,
        cardMedian, declineMedian,
        meanCardMinusDecline: mean(diffs),
        declineBetterWorlds, cardBetterWorlds: diffs.filter((d) => d > 0).length, ties: diffs.filter((d) => d === 0).length,
        sampleDiffs: diffs.slice(0, 8),
    })
}

const report = {
    schema: 'tactical-p4e-belief-respond-confirm/v1',
    phase: 'P4e',
    description: 'P4d 改判点的独立 fixed-world 高采样复核（32 世界，完整后验）',
    seeds, worlds,
    validPoints: validCount,
    confirmedTreatment: confirmedTreatment,
    verdict: validCount === 0 ? 'NO_VALID_POINTS'
        : (confirmedTreatment === validCount ? 'TREATMENT_CONFIRMED_ALL'
            : (confirmedTreatment === 0 ? 'TREATMENT_NOT_CONFIRMED' : 'TREATMENT_CONFIRMED_PARTIAL')),
    rows,
}
console.log(`有效点=${validCount}/${seeds.length} 处理选择被中位数确认=${confirmedTreatment}`)
for (const r of rows.filter((x) => typeof x.meanCardMinusDecline === 'number')) {
    const chosenBy = r.chosenBy as { control: string; treatment: string }
    console.log(`seed ${r.seed} ${r.pendingType}: 对照=${chosenBy.control} 处理=${chosenBy.treatment} | card中位=${(r.cardMedian as number).toFixed(1)} decline中位=${(r.declineMedian as number).toFixed(1)} 均值差(card-decline)=${(r.meanCardMinusDecline as number).toFixed(2)} 放弃更优世界=${r.declineBetterWorlds}/${r.worlds} 处理匹配=${r.treatmentMatchesBest}`)
}
console.log(`判定=${report.verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2))
    console.log(`写入 ${outPath}`)
}
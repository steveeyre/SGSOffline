/**
 * P4d：响应/无懈推演采样统一到后验（experiment `belief_respond`，默认关）的决策点审计。
 *
 * 先从快速自对弈（关闭重推演与响应搜索）里收集「WARM 为目标、且目标处于关键响应条件」的局面，
 * 再在同一局面上分别用关闭/打开 belief_respond 调 aiRespond，比较响应轨迹最终选择。
 * 这样只对关键响应点付推演成本，不用整局跑带搜索的成对自对弈。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, variantStats } from '../../src/engine/ai-variant'
import { aiRespond, takeRespondTrace } from '../../src/engine/local-ai'
import { cloneGameState } from '../../src/engine/ai-sim'
import { setRandomCursor } from '../../src/engine/rng'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}
function parseSeeds(raw: string): number[] {
    return raw.split(',').flatMap((part) => {
        const [a, b] = part.split('-').map(Number)
        if (Number.isFinite(b)) return Array.from({ length: b - a + 1 }, (_, i) => a + i)
        return Number.isFinite(a) ? [a] : []
    })
}
const seeds = parseSeeds(arg('seeds', '1000-1019'))
const maxPerGame = Number(arg('max-per-game', '1'))
const outPath = arg('out', '../docs/reports/tactical-p4d-belief-respond.json')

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
        warm: { ...base, id: 'p4d-belief-respond', experiments: { ...base.experiments, belief_respond: mode === 'treatment' } },
        cool: { ...base, id: 'p4d-belief-respond' },
    }
}

interface Point { seed: number; step: number; pendingType: string; targetIndex: number; ownerId: string; state: GameState }
const points: Point[] = []
loadPatchBank(bank('collect'))
for (const seed of seeds) {
    let stepNo = 0
    let taken = 0
    runSelfPlayGame(seed, Faction.WARM, {
        onSnapshot: () => { stepNo += 1 },
        onBeforeRespond: (s: GameState) => {
            if (taken >= maxPerGame) return
            const pending = s.pendingResponseQueue?.[0]
            if (!pending) return
            const targetIndex = pending.targetGeneralIndex
            const g = s.generals[targetIndex]
            if (!g?.alive || g.faction !== Faction.WARM || !g.playerId) return
            const critical = g.hp <= 2 || g.seatRole === 'commander' || g.hand.length <= 2
            if (!critical) return
            const clone = cloneGameState(s)
            if (!clone) return
            points.push({ seed, step: stepNo, pendingType: pending.type, targetIndex, ownerId: g.playerId, state: clone })
            taken += 1
        },
    })
}
console.log(`收集到 ${points.length} 个关键响应点（seeds=${seeds.length}）`)

interface Outcome { chosen: string; traceChosen?: string; hits: number }
function evaluate(point: Point, mode: 'control' | 'treatment'): Outcome {
    loadPatchBank(bank(mode))
    const clone = cloneGameState(point.state)
    if (!clone) return { chosen: 'CLONE_FAIL', hits: 0 }
    // 必须固定随机游标：控制/处理共用同一批推演世界，否则「改写」可能只是换了种子。
    setRandomCursor((0x51ed2701 ^ Math.imul(point.seed, 2654435761) ^ Math.imul(point.step + 1, 0x9e3779b9)) >>> 0)
    takeRespondTrace()
    const ok = aiRespond(clone, point.ownerId)
    const trace = takeRespondTrace()
    const hits = variantStats().rules['exp:belief_respond'] ?? 0
    return { chosen: ok ? (trace?.chosen ?? trace?.pendingType ?? 'ok') : 'NO_ACTION', traceChosen: trace?.chosen, hits }
}

const rows: Array<Record<string, unknown>> = []
let flips = 0
let controlHits = 0
let treatmentHits = 0
const started = Date.now()
for (const point of points) {
    const control = evaluate(point, 'control')
    const treatment = evaluate(point, 'treatment')
    controlHits += control.hits
    treatmentHits += treatment.hits
    const flipped = control.chosen !== treatment.chosen
    if (flipped) flips += 1
    rows.push({
        seed: point.seed, step: point.step, pendingType: point.pendingType,
        targetIndex: point.targetIndex, hand: point.state.generals[point.targetIndex].hand.length,
        hp: point.state.generals[point.targetIndex].hp,
        control: control.chosen, treatment: treatment.chosen, flipped,
        hits: { control: control.hits, treatment: treatment.hits },
    })
}
const report = {
    schema: 'tactical-p4d-belief-respond/v1',
    phase: 'P4d',
    description: '关键响应点同局面对照：响应/无懈推演采样关闭/打开完整后验',
    seeds: seeds.length,
    points: points.length,
    flips,
    flipRate: points.length ? flips / points.length : 0,
    controlHits,
    treatmentHits,
    elapsedMs: Date.now() - started,
    verdict: treatmentHits === 0 ? 'SWITCH_NOT_HIT'
        : (flips === 0 ? 'NO_DECISION_CHANGE' : 'DECISION_CHANGES_OBSERVED'),
    rows,
}
console.log(`关键响应点=${points.length} 改写=${flips} (${(report.flipRate * 100).toFixed(1)}%) 开关命中 对照 ${controlHits} / 处理 ${treatmentHits}`)
for (const row of rows.filter((r) => r.flipped).slice(0, 10)) {
    console.log(`seed ${row.seed} step ${row.step} ${row.pendingType}: ${row.control} → ${row.treatment}`)
}
console.log(`判定=${report.verdict} 耗时=${(report.elapsedMs / 1000).toFixed(1)}s`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2))
    console.log(`写入 ${outPath}`)
}
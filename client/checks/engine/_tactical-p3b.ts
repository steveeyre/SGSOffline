/**
 * P3b：在 P3a 找出的「先验差 ≤12、仅靠替代线满额 +20 就可能改写」的决策点上，
 * 直接用当前 `rolloutAction`（macro_pimc 同款推演路径）测实际推演信号。
 *
 * 目的：P3a 证明候选空间理论上够改写，但 F-377 实测完整搜索 0 改写。
 * 本探针在每局最多取 1 个这样的点、每个点 8 个定牌世界，分别测实选/替代两条线的
 * 中位叶分，按现公式 macroScore(prior, median) 合成后，数实际能否达到 MACRO_MARGIN 改写。
 * 只读离线，不改生产 AI，不跑完整 macro_pimc（省掉无关候选/响应分支）。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { cloneGameState, rolloutAction } from '../../src/engine/ai-sim'
import type { PlayAction } from '../../src/engine/ai-sim'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import type { SelfPlayDecision } from '../../src/engine/selfplay-loop'
import { runPairSelfPlay } from '../../src/modes/HappyPair/selfplay-pair'
import { runDdzSelfPlay } from '../../src/modes/FightTheLandlord/selfplay-ddz'
import { MACRO_CLAMP, MACRO_MARGIN, macroOf, macroScore } from '../../src/engine/ai-pimc'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface DatasetDecision { run: string; mode: string; side: string | null; seed: number }
interface GameSpec {
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side: 'landlord' | 'farmers' | null
    seed: number
}

loadPatchBank({
    warm: {
        id: 'p3b-rollout-signal', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p3b-rollout-signal', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

const dataPath = arg('data', '../docs/reports/tactical-p1f-dataset.json')!
const outPath = arg('out', '../docs/reports/tactical-p3b-rollout-signal.json')
const maxGames = Math.max(1, Number(arg('max-games', '60')) | 0)
const worlds = Math.max(1, Number(arg('worlds', '8')) | 0)
const plies = Math.max(1, Number(arg('plies', '14')) | 0)
const maxPoints = Math.max(1, Number(arg('max-points', '48')) | 0)

const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as { decisions: DatasetDecision[] }
const groups = new Map<string, GameSpec[]>()
const seenGames = new Set<string>()
for (const decision of dataset.decisions) {
    const gameKey = `${decision.run}:${decision.seed}`
    if (seenGames.has(gameKey)) continue
    seenGames.add(gameKey)
    const groupKey = decision.mode === 'ddz' ? `ddz-${decision.side ?? 'landlord'}` : decision.mode
    if (!groups.has(groupKey)) groups.set(groupKey, [])
    groups.get(groupKey)!.push({
        run: decision.run,
        mode: decision.mode as GameSpec['mode'],
        side: decision.side as GameSpec['side'],
        seed: decision.seed,
    })
}
const gameSpecs: GameSpec[] = []
const cursors = new Map([...groups.keys()].map((key) => [key, 0]))
while (gameSpecs.length < maxGames) {
    let added = false
    for (const [key, list] of groups) {
        const cursor = cursors.get(key)!
        if (cursor < list.length) {
            gameSpecs.push(list[cursor])
            cursors.set(key, cursor + 1)
            added = true
            if (gameSpecs.length >= maxGames) break
        }
    }
    if (!added) break
}

interface Point {
    id: string
    gameKey: string
    mode: string
    seed: number
    step: number
    before: GameState
    playerId: string
    faction: Faction
    baseKey: string
    baseMacro: string
    baseScore: number
    baseAct: PlayAction
    altKey: string
    altMacro: string
    altScore: number
    altAct: PlayAction
    gap: number
}

function replayGame(spec: GameSpec, hooks: {
    onSnapshot: (state: GameState) => void
    onDecision: (decision: SelfPlayDecision) => void
}): void {
    if (spec.mode === 'classic') {
        runSelfPlayGame(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision: hooks.onDecision, onSnapshot: hooks.onSnapshot })
    } else if (spec.mode === 'pair') {
        runPairSelfPlay(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision: hooks.onDecision, onSnapshot: hooks.onSnapshot })
    } else {
        runDdzSelfPlay(spec.side === 'farmers' ? 'farmers' : 'landlord', spec.seed, { poolVersion: 'brawl', onDecision: hooks.onDecision, onSnapshot: hooks.onSnapshot })
    }
}

const points: Point[] = []
for (const spec of gameSpecs) {
    if (points.length >= maxPoints) break
    const gameKey = `${spec.run}:${spec.seed}`
    let snapshot: GameState | null = null
    let taken = false
    replayGame(spec, {
        onSnapshot: (state) => {
            snapshot = taken ? null : cloneGameState(state)
        },
        onDecision: (decision) => {
            const before = snapshot
            snapshot = null
            if (taken || !before) return
            const play = decision.play
            if (!play) return
            const actionable = play.candidates
                .filter((candidate) => candidate.act !== undefined)
                .map((candidate) => ({
                    key: candidate.key,
                    score: candidate.final ?? candidate.score,
                    macro: macroOf(candidate.plans ?? []),
                    act: candidate.act!,
                }))
            if (actionable.length < 2) return
            const sorted = [...actionable].sort((a, b) => b.score - a.score)
            const base = sorted[0]
            const alt = sorted.find((entry) => entry.macro !== base.macro)
            if (!alt) return
            const gap = base.score - alt.score
            if (gap > MACRO_CLAMP - MACRO_MARGIN) return
            const active = before.generals[before.activeGeneralIndex]
            const playerId = active?.playerId
            const faction = playerId ? before.players[playerId]?.faction : undefined
            if (!playerId || !faction) return
            taken = true
            points.push({
                id: `${gameKey}:${decision.step}`,
                gameKey, mode: spec.mode, seed: spec.seed, step: decision.step,
                before, playerId, faction,
                baseKey: base.key, baseMacro: base.macro, baseScore: base.score, baseAct: base.act,
                altKey: alt.key, altMacro: alt.macro, altScore: alt.score, altAct: alt.act,
                gap,
            })
        },
    })
}
console.log(`采集低先验差决策点：${points.length} 个（来自 ${new Set(points.map((p) => p.gameKey)).size} 局）`)

function median(values: number[]): number | null {
    if (values.length === 0) return null
    const sorted = [...values].sort((a, b) => a - b)
    const mid = sorted.length >> 1
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

interface PointResult {
    id: string
    mode: string
    baseKey: string
    baseMacro: string
    altKey: string
    altMacro: string
    gap: number
    baseMedian: number | null
    altMedian: number | null
    baseFinal: number
    altFinal: number
    finalMargin: number
    rewrite: boolean
    samples: number
}

const results: PointResult[] = []
const started = Date.now()
for (const point of points) {
    const knownIds = point.before.generals.map((_, index) =>
        new Set(knownHand(point.before, index).map((card) => card.id)))
    const baseValues: number[] = []
    const altValues: number[] = []
    for (let w = 0; w < worlds; w++) {
        const seed = (point.seed * 131 + point.step * 17 + w) >>> 0
        const baseVal = rolloutAction(point.before, point.playerId, point.baseAct, knownIds, seed, { plies, belief: true })
        const altVal = rolloutAction(point.before, point.playerId, point.altAct, knownIds, seed, { plies, belief: true })
        if (baseVal !== null) baseValues.push(baseVal)
        if (altVal !== null) altValues.push(altVal)
    }
    const baseMedian = median(baseValues)
    const altMedian = median(altValues)
    const baseFinal = macroScore(point.baseScore, baseMedian)
    const altFinal = macroScore(point.altScore, altMedian)
    const finalMargin = altFinal - baseFinal
    results.push({
        id: point.id, mode: point.mode,
        baseKey: point.baseKey, baseMacro: point.baseMacro,
        altKey: point.altKey, altMacro: point.altMacro, gap: point.gap,
        baseMedian, altMedian, baseFinal, altFinal, finalMargin,
        rewrite: finalMargin >= MACRO_MARGIN,
        samples: Math.min(baseValues.length, altValues.length),
    })
    console.log(`  ${point.id} ${point.baseKey}(${Math.round(point.baseScore)}) vs ${point.altKey}(${Math.round(point.altScore)}) gap=${point.gap} 中位=${baseMedian ?? 'n/a'}/${altMedian ?? 'n/a'} 合成差=${finalMargin.toFixed(1)} ${finalMargin >= MACRO_MARGIN ? 'REWRITE' : ''}`)
}

const evaluated = results.filter((r) => r.baseMedian !== null && r.altMedian !== null)
const rewrites = evaluated.filter((r) => r.rewrite)
const margins = evaluated.map((r) => r.finalMargin).sort((a, b) => a - b)
const medianMargin = margins.length ? margins[Math.floor(margins.length / 2)] : null
const summary = {
    schema: 'tactical-p3b-rollout-signal/v1',
    phase: 'P3b',
    description: '在低先验差决策点上用真实 rolloutAction 测推演信号与改写率；不改生产 AI',
    dataPath,
    worlds, plies, maxPoints, maxGames,
    sampledPoints: points.length,
    evaluatedPoints: evaluated.length,
    rewrites: rewrites.length,
    rewriteRate: evaluated.length > 0 ? rewrites.length / evaluated.length : 0,
    medianFinalMargin: medianMargin,
    p90FinalMargin: margins.length ? margins[Math.floor(margins.length * 0.9)] : null,
    maxFinalMargin: margins.length ? margins[margins.length - 1] : null,
    medianAltBonus: evaluated.length ? median(evaluated.map((r) => (r.altMedian ?? 0) / 10)) : null,
    medianBaseBonus: evaluated.length ? median(evaluated.map((r) => (r.baseMedian ?? 0) / 10)) : null,
    verdict: evaluated.length === 0
        ? 'NO_EVALUABLE_POINTS'
        : (rewrites.length === 0 ? 'ROLLOUT_SIGNAL_FAILS_TO_REWRITE' : 'ROLLOUT_SIGNAL_CAN_REWRITE'),
    results,
    elapsedSec: Math.round((Date.now() - started) / 1000),
}
console.log(`汇总：可评估=${evaluated.length} 改写=${rewrites.length} (${(summary.rewriteRate * 100).toFixed(1)}%) 中位合成差=${medianMargin === null ? 'n/a' : medianMargin.toFixed(1)} max=${summary.maxFinalMargin === null ? 'n/a' : summary.maxFinalMargin.toFixed(1)} 判定=${summary.verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
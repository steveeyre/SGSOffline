/**
 * P3a：宏线搜索改写上限探针（只读离线，不跑完整 PIMC、不改生产 AI）。
 *
 * 完整档 `macro_pimc` 的最终排序分是：
 *   score = 规则先验 + clamp(推演中位叶分 / 10, -20, +20)
 * 且替代线必须再领先规则首选 ≥ MACRO_MARGIN(8) 才允许改写。
 * 因此单看规则候选的先验分差，就能给出「理想推演最多能改写多少决策」的上限：
 *   - 宽松上限：替代线吃到 +20、实选线吃到 0，先验差 ≤ 12 才可能改写；
 *   - 极端上限：替代线 +20、实选线 -20，先验差 ≤ 32 才可能改写。
 * 如果连极端上限的潜在改写率都远低于 P3 门禁 15%～30%，说明在不改评分融合口径的前提下，
 * 宏线搜索即使推演完全理想也翻不动决策，P3 不应继续在现状上加预算。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import type { SelfPlayDecision } from '../../src/engine/selfplay-loop'
import { runPairSelfPlay } from '../../src/modes/HappyPair/selfplay-pair'
import { runDdzSelfPlay } from '../../src/modes/FightTheLandlord/selfplay-ddz'
import { MACRO_CLAMP, MACRO_MARGIN, macroOf } from '../../src/engine/ai-pimc'
import { PASS_SCORE } from '../../src/engine/ai-policy'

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
        id: 'p3a-macro-ceiling', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p3a-macro-ceiling', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

const dataPath = arg('data', '../docs/reports/tactical-p1f-dataset.json')!
const outPath = arg('out', '../docs/reports/tactical-p3a-macro-ceiling.json')
const maxGames = Math.max(1, Number(arg('max-games', '60')) | 0)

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
console.log(`扫描对局：${gameSpecs.length} 局`)

interface DecisionPoint {
    id: string
    gameKey: string
    mode: string
    step: number
    baseKey: string
    baseMacro: string
    baseScore: number
    altKey: string
    altMacro: string
    altScore: number
    gap: number
    bucketCount: number
    abovePassCandidates: number
    baseAbovePass: boolean
}

function replayGame(spec: GameSpec, onDecision: (decision: SelfPlayDecision) => void): void {
    if (spec.mode === 'classic') {
        runSelfPlayGame(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision })
    } else if (spec.mode === 'pair') {
        runPairSelfPlay(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision })
    } else {
        runDdzSelfPlay(spec.side === 'farmers' ? 'farmers' : 'landlord', spec.seed, { poolVersion: 'brawl', onDecision })
    }
}

const points: DecisionPoint[] = []
for (const spec of gameSpecs) {
    const gameKey = `${spec.run}:${spec.seed}`
    let decisions = 0
    replayGame(spec, (decision) => {
        const play = decision.play
        if (!play) return
        const actionable = play.candidates
            .filter((candidate) => candidate.act !== undefined)
            .map((candidate) => ({
                key: candidate.key,
                score: candidate.final ?? candidate.score,
                chosen: candidate.chosen === true,
                macro: macroOf(candidate.plans ?? []),
            }))
        if (actionable.length === 0) return
        decisions += 1
        const sorted = [...actionable].sort((a, b) => b.score - a.score)
        // 与 macro_pimc 的 baseTop 同口径：规则排序第一（final/scores 最高），不是 trace 事后 chosen 槽位
        const base = sorted[0]
        const alt = sorted.find((entry) => entry.macro !== base.macro && entry !== base)
        points.push({
            id: `${gameKey}:${decision.step}`,
            gameKey,
            mode: spec.mode,
            step: decision.step,
            baseKey: base.key,
            baseMacro: base.macro,
            baseScore: base.score,
            altKey: alt?.key ?? '',
            altMacro: alt?.macro ?? '',
            altScore: alt?.score ?? Number.NaN,
            gap: alt ? base.score - alt.score : Number.NaN,
            bucketCount: new Set(actionable.map((entry) => entry.macro)).size,
            abovePassCandidates: actionable.filter((entry) => entry.score >= PASS_SCORE).length,
            baseAbovePass: base.score >= PASS_SCORE,
        })
    })
    console.log(`回放 ${gameKey}：${decisions} 个出牌决策`)
}

const evaluated = points.filter((point) => Number.isFinite(point.gap))
const multiBucket = evaluated.filter((point) => point.bucketCount >= 2)
const altOnlyPotential = evaluated.filter((point) => point.gap <= MACRO_CLAMP - MACRO_MARGIN)
const extremePotential = evaluated.filter((point) =>
    point.gap <= 2 * MACRO_CLAMP - MACRO_MARGIN)
const altOnlyMulti = multiBucket.filter((point) => point.gap <= MACRO_CLAMP - MACRO_MARGIN)
const extremeMulti = multiBucket.filter((point) => point.gap <= 2 * MACRO_CLAMP - MACRO_MARGIN)
const rate = (num: number, den: number): number => (den > 0 ? num / den : 0)

function summaryOf(items: DecisionPoint[]): {
    decisions: number; multiBucket: number; altOnlyPotential: number; extremePotential: number;
    altOnlyRate: number; extremeRate: number; medianGap: number | null; p10Gap: number | null;
    altOnlyExamples: string[];
} {
    const gaps = items.map((point) => point.gap).sort((a, b) => a - b)
    const altOnly = items.filter((point) => point.gap <= MACRO_CLAMP - MACRO_MARGIN)
    const extreme = items.filter((point) => point.gap <= 2 * MACRO_CLAMP - MACRO_MARGIN)
    return {
        decisions: items.length,
        multiBucket: items.filter((point) => point.bucketCount >= 2).length,
        altOnlyPotential: altOnly.length,
        extremePotential: extreme.length,
        altOnlyRate: rate(altOnly.length, items.length),
        extremeRate: rate(extreme.length, items.length),
        medianGap: gaps.length ? gaps[Math.floor(gaps.length / 2)] : null,
        p10Gap: gaps.length ? gaps[Math.floor(gaps.length * 0.1)] : null,
        altOnlyExamples: altOnly.slice(0, 8).map((point) =>
            `${point.id} ${point.baseKey}(${point.baseMacro},${Math.round(point.baseScore)}) vs ${point.altKey}(${point.altMacro},${Math.round(point.altScore)}) gap=${point.gap.toFixed(1)}`),
    }
}

const summary = {
    schema: 'tactical-p3a-macro-ceiling/v1',
    phase: 'P3a',
    description: '按规则先验差估算 macro_pimc 理想推演下的改写率上限；不改生产 AI',
    dataPath,
    macroClamp: MACRO_CLAMP,
    macroMargin: MACRO_MARGIN,
    passScore: PASS_SCORE,
    games: gameSpecs.length,
    totalPlayDecisions: points.length,
    evaluatable: evaluated.length,
    multiBucket: multiBucket.length,
    altOnlyPotential: altOnlyPotential.length,
    extremePotential: extremePotential.length,
    altOnlyRate: rate(altOnlyPotential.length, evaluated.length),
    extremeRate: rate(extremePotential.length, evaluated.length),
    altOnlyRateMultiBucket: rate(altOnlyMulti.length, multiBucket.length),
    extremeRateMultiBucket: rate(extremeMulti.length, multiBucket.length),
    byMode: Object.fromEntries([...new Set(evaluated.map((point) => point.mode))].map((mode) =>
        [mode, summaryOf(evaluated.filter((point) => point.mode === mode))])),
    gate: {
        p3RewriteGateLow: 0.15,
        p3RewriteGateHigh: 0.30,
        altOnlyUpperBoundMeetsLow: rate(altOnlyPotential.length, evaluated.length) >= 0.15,
        extremeUpperBoundMeetsLow: rate(extremePotential.length, evaluated.length) >= 0.15,
    },
    verdict: rate(extremePotential.length, evaluated.length) < 0.15
        ? 'CEILING_BELOW_P3_GATE'
        : (rate(altOnlyPotential.length, evaluated.length) >= 0.15
            ? 'CANDIDATE_SPACE_EXISTS_FOR_P3'
            : 'ONLY_EXTREME_BONUS_CAN_REACH_GATE'),
    examples: evaluated
        .filter((point) => point.gap <= MACRO_CLAMP - MACRO_MARGIN)
        .slice(0, 12)
        .map((point) => `${point.id} ${point.baseKey}(${point.baseMacro},${Math.round(point.baseScore)}) vs ${point.altKey}(${point.altMacro},${Math.round(point.altScore)}) gap=${point.gap.toFixed(1)}`),
}
console.log(`总出牌决策=${points.length} 可评估=${evaluated.length} 多宏线=${multiBucket.length}`)
console.log(`仅替代线满额 +20 时潜在改写=${altOnlyPotential.length} (${(summary.altOnlyRate * 100).toFixed(1)}%)`)
console.log(`极端上限（替代+20、实选-20）潜在改写=${extremePotential.length} (${(summary.extremeRate * 100).toFixed(1)}%)`)
console.log(`判定=${summary.verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
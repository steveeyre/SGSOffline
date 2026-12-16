/**
 * P2a：用整局配对胜负作为外部标签，检验当前价值评估层在决策层是否排得对。
 *
 * 在 P1j 的「实选 vs 最高分替代候选」扫描基础上，每个定牌世界在动作执行前后各算一次
 * `valueLogit(state, faction)`，得到两条分支的价值增量。若现价值模型有决策信号，
 * 价值增量差应与整局配对胜负差同向；若二者无关，则 P2 的线性叶评估在决策层没有可用信号，
 * 不应把 `value_prior` 接入默认流程。只读探针，不改生产 AI。
 *
 * 用法（在 client 目录）：
 *   node scripts/run-engine-checks.mjs checks/engine/_tactical-p2a.ts \
 *     --data=../docs/reports/tactical-p1f-dataset.json \
 *     --out=../docs/reports/tactical-p2a-value-probe.json \
 *     --worlds=6 --max-games=24 --max-points=2
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { applyPlayAction, cloneGameState, sampleWorld } from '../../src/engine/ai-sim'
import type { PlayAction } from '../../src/engine/ai-sim'
import { actionFeaturesOf, actionLogit, actionSnapshot, logistic, valueLogit } from '../../src/engine/ai-value'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { runSelfPlayLoop, type SelfPlayDecision } from '../../src/engine/selfplay-loop'
import { runPairSelfPlay } from '../../src/modes/HappyPair/selfplay-pair'
import { runDdzSelfPlay } from '../../src/modes/FightTheLandlord/selfplay-ddz'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface DatasetDecision {
    run: string
    mode: string
    side: string | null
    seed: number
}

interface GameSpec {
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side: 'landlord' | 'farmers' | null
    seed: number
}

interface PlannedTarget {
    step: number
    snapOrdinal: number
    sig: string
    chosenKey: string
    altKey: string
    chosenScore: number
    altScore: number
}

interface TargetPoint extends PlannedTarget {
    id: string
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side: 'landlord' | 'farmers' | null
    seed: number
    before: GameState
    playerId: string
    faction: Faction
    chosenAct: PlayAction
    altAct: PlayAction
}

interface ArmOutcome {
    key: string
    wins: number
    losses: number
    unknown: number
    perWorld: Array<number | null>
    valueDeltaSum: number
    valueDeltaN: number
}

interface PointResult extends PlannedTarget {
    id: string
    run: string
    mode: string
    seed: number
    step: number
    categoryPair: string
    chosen: ArmOutcome
    alt: ArmOutcome
    chosenValueDelta: number | null
    altValueDelta: number | null
    /** 替代分支价值增量 − 实选分支价值增量；符号与 pairedDelta 同口径才叫对齐 */
    valueDeltaDiff: number | null
    pairedDelta: number
    pairedN: number
    verdict: 'alt_better' | 'chosen_better' | 'tie_or_unknown' | 'unknown_skipped'
}

function categoryOf(key: string): string {
    if (key.startsWith('skill:')) return 'skill'
    if (key.startsWith('equip_')) return 'equip'
    if (['slash', 'duel', 'fire_attack', 'barbarians', 'arrows', 'borrow_sword'].includes(key)) return 'damage'
    if (['draw_two', 'harvest', 'iron_chain_recast'].includes(key)) return 'draw'
    if (['steal', 'dismantle'].includes(key)) return 'disrupt'
    if (key === 'peach') return 'heal'
    if (['overindulgence', 'supply_shortage', 'lightning'].includes(key)) return 'delayed'
    return 'other'
}

loadPatchBank({
    warm: {
        id: 'p1j-top2-whole-game', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p1j-top2-whole-game', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

const dataPath = arg('data', '../docs/reports/tactical-p1f-dataset.json')!
const outPath = arg('out')
const worlds = Math.max(1, Number(arg('worlds', '6')) | 0)
const maxSteps = Math.max(100, Number(arg('max-steps', '1200')) | 0)
const maxPoints = Math.max(1, Number(arg('max-points', '2')) | 0)
const maxGames = Math.max(1, Number(arg('max-games', '12')) | 0)
const focusKey = arg('focus')
const modeFilter = arg('mode')

const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as { decisions: DatasetDecision[] }
const groups = new Map<string, GameSpec[]>()
const seenGames = new Set<string>()
for (const decision of dataset.decisions) {
    if (modeFilter && decision.mode !== modeFilter) continue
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
const groupKeys = [...groups.keys()]
const cursors = new Map(groupKeys.map((key) => [key, 0]))
while (gameSpecs.length < maxGames) {
    let added = false
    for (const key of groupKeys) {
        const list = groups.get(key)!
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
console.log(`扫描对局：${gameSpecs.length} 局（${groupKeys.join('/')} 轮流取样）`)

function replayGame<T>(spec: GameSpec, hooks: {
    onSnapshot: (snapOrdinal: number, state: GameState) => T | null
    onDecision: (decision: SelfPlayDecision, snapOrdinal: number, snapshot: T | null) => void
}): void {
    let snapOrdinal = 0
    let pending: { ordinal: number; value: T | null } | null = null
    const onSnapshot = (state: GameState) => {
        snapOrdinal += 1
        const value = hooks.onSnapshot(snapOrdinal, state)
        pending = value === null ? { ordinal: snapOrdinal, value: null } : { ordinal: snapOrdinal, value }
    }
    const onDecision = (decision: SelfPlayDecision) => {
        const snapshot = pending && pending.ordinal === snapOrdinal ? pending.value : null
        pending = null
        hooks.onDecision(decision, snapOrdinal, snapshot)
    }
    if (spec.mode === 'classic') {
        runSelfPlayGame(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision, onSnapshot })
    } else if (spec.mode === 'pair') {
        runPairSelfPlay(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision, onSnapshot })
    } else {
        runDdzSelfPlay(spec.side === 'farmers' ? 'farmers' : 'landlord', spec.seed, { poolVersion: 'brawl', onDecision, onSnapshot })
    }
}

function stateSig(state: GameState): string {
    const active = state.generals[state.activeGeneralIndex]
    if (!active) return ''
    return [
        state.activeGeneralIndex,
        active.playerId,
        active.hp,
        active.hand.map((card) => card.id).join(','),
        state.turnPhase,
    ].join('|')
}

function planTargets(spec: GameSpec, limit: number): PlannedTarget[] {
    const candidates: PlannedTarget[] = []
    let lastSig = ''
    replayGame(spec, {
        onSnapshot: (_snapOrdinal, state) => {
            lastSig = stateSig(state)
            return null
        },
        onDecision: (decision, snapOrdinal) => {
            const play = decision.play
            if (!play) return
            const actionable = play.candidates
                .filter((candidate) => candidate.act !== undefined)
                .map((candidate) => ({
                    key: candidate.key,
                    score: candidate.final ?? candidate.score,
                    chosen: candidate.chosen === true,
                }))
            const chosen = actionable.find((candidate) => candidate.chosen)
            if (!chosen) return
            const otherTop = actionable
                .filter((candidate) => !candidate.chosen && candidate.key !== chosen.key)
                .sort((a, b) => b.score - a.score)[0]
            let alt: { key: string; score: number; chosen: boolean } | undefined = otherTop
            if (focusKey) {
                if (chosen.key === focusKey) {
                    alt = otherTop
                } else {
                    alt = actionable.find((candidate) => !candidate.chosen && candidate.key === focusKey)
                }
            }
            if (!alt) return
            candidates.push({
                step: decision.step,
                snapOrdinal,
                sig: lastSig,
                chosenKey: chosen.key,
                altKey: alt.key,
                chosenScore: chosen.score,
                altScore: alt.score,
            })
        },
    })
    if (candidates.length <= limit) return candidates
    // 均匀取样，覆盖对局前中后段，避免只看到开局。
    const picked: PlannedTarget[] = []
    for (let i = 0; i < limit; i++) {
        const index = Math.round((i + 0.5) * candidates.length / limit - 0.5)
        picked.push(candidates[Math.max(0, Math.min(candidates.length - 1, index))])
    }
    return picked
}

function captureTargets(spec: GameSpec, planned: PlannedTarget[]): TargetPoint[] {
    const byStep = new Map(planned.map((target) => [target.step, target]))
    const bySig = new Set(planned.map((target) => target.sig))
    const captured: TargetPoint[] = []
    let pendingBefore: { sig: string; before: GameState; playerId: string; faction: Faction } | null = null
    replayGame(spec, {
        onSnapshot: (_snapOrdinal, state) => {
            const sig = stateSig(state)
            if (!bySig.has(sig)) {
                pendingBefore = null
                return null
            }
            const active = state.generals[state.activeGeneralIndex]
            const playerId = active?.playerId
            const faction = playerId ? state.players[playerId]?.faction : undefined
            if (!playerId || !faction) {
                pendingBefore = null
                return null
            }
            const cloned = cloneGameState(state)
            if (!cloned) {
                pendingBefore = null
                return null
            }
            pendingBefore = { sig, before: cloned, playerId, faction }
            return state
        },
        onDecision: (decision) => {
            const target = byStep.get(decision.step)
            const pending = target && pendingBefore && pendingBefore.sig === target.sig
                ? pendingBefore
                : null
            if (!target) return
            const play = decision.play
            if (!play) return
            const chosen = play.candidates.find((candidate) => candidate.chosen === true && candidate.key === target.chosenKey)
            const alt = play.candidates.find((candidate) => !candidate.chosen && candidate.key === target.altKey && candidate.act !== undefined)
            if (!pending || !chosen?.act || !alt?.act) return
            // onSnapshot 是「本步开始前」而非一定是「摸牌/技能后、出牌前」：若实选/替代的实体牌不在
            // 该快照手牌里，无法在该快照上重放，直接跳过该点（不产出未知世界）。
            const handIds = new Set(pending.before.generals[pending.before.activeGeneralIndex]?.hand.map((card) => card.id) ?? [])
            const cardActionOk = (act: PlayAction): boolean => act.kind !== 'card' || handIds.has(act.cardId)
            if (!cardActionOk(chosen.act) || !cardActionOk(alt.act)) return
            captured.push({
                ...target,
                id: `${spec.run}:${spec.seed}:${decision.step}`,
                run: spec.run,
                mode: spec.mode,
                side: spec.side,
                seed: spec.seed,
                before: pending.before,
                playerId: pending.playerId,
                faction: pending.faction,
                chosenAct: chosen.act,
                altAct: alt.act,
            })
        },
    })
    return captured
}

function emptyOutcome(key: string): ArmOutcome {
    return { key, wins: 0, losses: 0, unknown: 0, perWorld: [], valueDeltaSum: 0, valueDeltaN: 0 }
}

function evaluateTarget(point: TargetPoint): PointResult {
    const knownIds = point.before.generals.map((_, index) =>
        new Set(knownHand(point.before, index).map((card) => card.id)))
    const chosen = emptyOutcome(point.chosenKey)
    const alt = emptyOutcome(point.altKey)
    const worldSeeds = Array.from({ length: worlds }, (_, w) => point.seed * 131 + point.step * 17 + w)
    const actorIndex = point.before.activeGeneralIndex
    for (const worldSeed of worldSeeds) {
        for (const [arm, act] of [[chosen, point.chosenAct], [alt, point.altAct]] as const) {
            const world = sampleWorld(point.before, point.playerId, knownIds, worldSeed, false)
            if (!world) {
                arm.unknown += 1
                arm.perWorld.push(null)
                continue
            }
            const beforeLogit = valueLogit(world, point.faction)
            const beforeSnap = actionSnapshot(world)
            if (!applyPlayAction(world, point.playerId, act)) {
                arm.unknown += 1
                arm.perWorld.push(null)
                continue
            }
            const targets = act.targetIndices ?? []
            const afterLogit = valueLogit(world, point.faction)
                + actionLogit(actionFeaturesOf(beforeSnap, actionSnapshot(world), actorIndex, targets))
            arm.valueDeltaSum += afterLogit - beforeLogit
            arm.valueDeltaN += 1
            const loop = runSelfPlayLoop(worldSeed, world, { maxSteps, resumeStalledOnStuck: true })
            if (!loop.ok || !loop.winner) {
                arm.unknown += 1
                arm.perWorld.push(null)
                continue
            }
            if (loop.winner === point.faction) { arm.wins += 1; arm.perWorld.push(1) }
            else { arm.losses += 1; arm.perWorld.push(0) }
        }
    }
    const chosenValueDelta = chosen.valueDeltaN > 0 ? chosen.valueDeltaSum / chosen.valueDeltaN : null
    const altValueDelta = alt.valueDeltaN > 0 ? alt.valueDeltaSum / alt.valueDeltaN : null
    const valueDeltaDiff = chosenValueDelta !== null && altValueDelta !== null ? altValueDelta - chosenValueDelta : null
    let pairedDeltaSum = 0
    let pairedN = 0
    for (let i = 0; i < worldSeeds.length; i++) {
        const c = chosen.perWorld[i]
        const a = alt.perWorld[i]
        if (c === null || c === undefined || a === null || a === undefined) continue
        pairedDeltaSum += a - c
        pairedN += 1
    }
    const pairedDelta = pairedN > 0 ? pairedDeltaSum / pairedN : 0
    const verdict: PointResult['verdict'] = pairedN === 0
        ? 'unknown_skipped'
        : (pairedDelta > 0 ? 'alt_better' : (pairedDelta < 0 ? 'chosen_better' : 'tie_or_unknown'))
    const categoryPair = `${categoryOf(point.chosenKey)}>${categoryOf(point.altKey)}`
    return {
        id: point.id,
        run: point.run,
        mode: point.mode,
        seed: point.seed,
        step: point.step,
        snapOrdinal: point.snapOrdinal,
        sig: point.sig,
        chosenKey: point.chosenKey,
        altKey: point.altKey,
        chosenScore: point.chosenScore,
        altScore: point.altScore,
        categoryPair,
        chosen,
        alt,
        chosenValueDelta,
        altValueDelta,
        valueDeltaDiff,
        pairedDelta,
        pairedN,
        verdict,
    }
}

const started = Date.now()
const allResults: PointResult[] = []
let plannedTotal = 0
let capturedTotal = 0
for (const spec of gameSpecs) {
    const gameKey = `${spec.run}:${spec.seed}`
    const planned = planTargets(spec, maxPoints)
    plannedTotal += planned.length
    const points = captureTargets(spec, planned)
    capturedTotal += points.length
    console.log(`回放 ${gameKey}：计划 ${planned.length} 个，捕获 ${points.length} 个`)
    for (const point of points) {
        const result = evaluateTarget(point)
        allResults.push(result)
        console.log(`  ${result.id} 实选=${result.chosenKey}(${Math.round(result.chosenScore)}) 替代=${result.altKey}(${Math.round(result.altScore)}) 实选胜率=${result.chosen.wins}/${result.chosen.wins + result.chosen.losses} 替代胜率=${result.alt.wins}/${result.alt.wins + result.alt.losses} ΔP(替代-实选)=${result.pairedDelta.toFixed(3)} ΔV(替代-实选)=${result.valueDeltaDiff === null ? 'n/a' : result.valueDeltaDiff.toFixed(3)} -> ${result.verdict}`)
    }
}

const evaluated = allResults.filter((result) => result.verdict !== 'unknown_skipped')
const byCategory: Record<string, { total: number; altBetter: number; chosenBetter: number; ties: number; sumDelta: number }> = {}
for (const result of evaluated) {
    const bucket = byCategory[result.categoryPair] ?? { total: 0, altBetter: 0, chosenBetter: 0, ties: 0, sumDelta: 0 }
    bucket.total += 1
    bucket.sumDelta += result.pairedDelta
    if (result.verdict === 'alt_better') bucket.altBetter += 1
    else if (result.verdict === 'chosen_better') bucket.chosenBetter += 1
    else bucket.ties += 1
    byCategory[result.categoryPair] = bucket
}

const valueSamples = evaluated.filter((result) =>
    result.valueDeltaDiff !== null && Number.isFinite(result.valueDeltaDiff))
const nonTieSamples = valueSamples.filter((result) => result.pairedDelta !== 0)
const valueSignAgree = nonTieSamples.filter((result) =>
    Math.sign(result.valueDeltaDiff!) === Math.sign(result.pairedDelta)).length
const valueSignAgreement = nonTieSamples.length > 0 ? valueSignAgree / nonTieSamples.length : null
function pearson(xs: number[], ys: number[]): number | null {
    if (xs.length < 3) return null
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length
    const my = ys.reduce((a, b) => a + b, 0) / ys.length
    let num = 0; let dx = 0; let dy = 0
    for (let i = 0; i < xs.length; i++) {
        num += (xs[i] - mx) * (ys[i] - my)
        dx += (xs[i] - mx) ** 2
        dy += (ys[i] - my) ** 2
    }
    return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null
}
const valueDeltaCorrelation = pearson(
    nonTieSamples.map((result) => result.valueDeltaDiff!),
    nonTieSamples.map((result) => result.pairedDelta),
)
const valueNonZeroOnOutcomeTie = valueSamples.filter((result) =>
    result.pairedDelta === 0 && result.valueDeltaDiff !== 0).length
const valueVerdict = nonTieSamples.length < 4
    ? 'INSUFFICIENT_NON_TIE_SAMPLES'
    : (valueSignAgreement !== null && valueSignAgreement >= 0.7
        && valueDeltaCorrelation !== null && valueDeltaCorrelation > 0.2
        ? 'VALUE_ALIGNED_WITH_WHOLE_GAME'
        : (valueSignAgreement !== null && valueSignAgreement <= 0.3
            && valueDeltaCorrelation !== null && valueDeltaCorrelation < -0.2
            ? 'VALUE_INVERTED_AGAINST_WHOLE_GAME'
            : 'VALUE_NO_CONSISTENT_DECISION_SIGNAL'))

const summary = {
    schema: 'tactical-p2a-value-probe/v1',
    phase: 'P2a',
    description: '用整局配对胜负作外部标签检验现价值评估层的决策方向；不改生产 AI',
    dataPath,
    focusKey: focusKey ?? null,
    modeFilter: modeFilter ?? null,
    worlds,
    maxSteps,
    maxPoints,
    maxGames,
    games: gameSpecs.map((spec) => `${spec.run}:${spec.seed}`),
    planned: plannedTotal,
    captured: capturedTotal,
    results: allResults,
    byCategory,
    altBetter: evaluated.filter((result) => result.verdict === 'alt_better').length,
    chosenBetter: evaluated.filter((result) => result.verdict === 'chosen_better').length,
    ties: evaluated.filter((result) => result.verdict === 'tie_or_unknown').length,
    skipped: allResults.filter((result) => result.verdict === 'unknown_skipped').length,
    verdict: evaluated.length === 0
        ? 'NO_EVALUABLE_TARGETS'
        : (evaluated.every((result) => result.verdict === 'tie_or_unknown')
            ? 'NO_WHOLE_GAME_SIGNAL'
            : (evaluated.every((result) => result.verdict === 'chosen_better')
                ? 'RULE_SUPPORTED_BY_WHOLE_GAME'
                : (evaluated.every((result) => result.verdict === 'alt_better')
                    ? 'RULE_CONTRADICTED_BY_WHOLE_GAME'
                    : 'MIXED/NON_CONSISTENT'))),
    valueSamples: valueSamples.length,
    valueNonTieSamples: nonTieSamples.length,
    valueSignAgree,
    valueSignAgreement,
    valueDeltaCorrelation,
    valueNonZeroOnOutcomeTie,
    valueVerdict,
    elapsedSec: Math.round((Date.now() - started) / 1000),
}
console.log(`汇总：${summary.verdict} altBetter=${summary.altBetter} chosenBetter=${summary.chosenBetter} ties=${summary.ties} skipped=${summary.skipped} elapsed=${summary.elapsedSec}s`)
console.log(`价值层：${valueVerdict} 非平局=${nonTieSamples.length} 同向=${valueSignAgree}/${nonTieSamples.length} 相关=${valueDeltaCorrelation === null ? 'n/a' : valueDeltaCorrelation.toFixed(3)} 局面打平但价值分叉=${valueNonZeroOnOutcomeTie}`)
console.log(`类别：${JSON.stringify(byCategory)}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
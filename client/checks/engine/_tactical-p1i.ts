/**
 * P1i：用「整局胜负」标签直接复核当前 AI 的「可击杀 vs 装备」冲突决策（只读探针）。
 *
 * 背景：P1 的深推教师在多条错手里首选装备牌，甚至与公开可击杀动作相反；教师标签本身是
 * 有限深度代理。这里不再采信教师，而是在当前代码的真实自对弈里抓取「规则实选可击杀动作，
 * 同时存在装备候选」的决策点，对两个动作在同一批采样世界里各续跑到局终，用整局胜负比较。
 *
 * 用法（在 client 目录）：
 *   node scripts/run-engine-checks.mjs checks/engine/_tactical-p1i.ts --data=../docs/reports/tactical-p1f-dataset.json --out=../docs/reports/tactical-p1i-kill-vs-equip.json --worlds=4 --max-points=6
 *
 * 不修改任何生产 AI。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { applyPlayAction, cloneGameState, sampleWorld } from '../../src/engine/ai-sim'
import type { PlayAction } from '../../src/engine/ai-sim'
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

const SLASH_NAMES = new Set(['slash', 'attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate'])
const SINGLE_DAMAGE_NAMES = new Set(['duel', 'fire_attack'])
const AOE_NAMES = new Set(['barbarians', 'arrows'])

interface TargetPoint {
    id: string
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side: 'landlord' | 'farmers' | null
    seed: number
    step: number
    chosenKey: string
    equipKey: string
    before: GameState
    playerId: string
    faction: Faction
    chosenAct: PlayAction
    equipAct: PlayAction
}

interface ArmOutcome {
    key: string
    wins: number
    losses: number
    unknown: number
    perWorld: Array<number | null>
}

interface PointResult {
    id: string
    run: string
    seed: number
    step: number
    chosenKey: string
    equipKey: string
    chosen: ArmOutcome
    equip: ArmOutcome
    pairedDelta: number
    pairedN: number
    verdict: 'equip_better' | 'kill_better' | 'tie_or_unknown'
}

loadPatchBank({
    warm: {
        id: 'p1i-kill-vs-equip', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p1i-kill-vs-equip', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

const dataPath = arg('data', '../docs/reports/tactical-p1f-dataset.json')!
const outPath = arg('out')
const worlds = Math.max(1, Number(arg('worlds', '4')) | 0)
const maxSteps = Math.max(100, Number(arg('max-steps', '1200')) | 0)
const maxPoints = Math.max(1, Number(arg('max-points', '6')) | 0)
const maxGames = Math.max(1, Number(arg('max-games', '24')) | 0)

const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as { decisions: DatasetDecision[] }
const specs = new Map<string, DatasetDecision>()
for (const decision of dataset.decisions) {
    const key = `${decision.run}:${decision.seed}`
    if (specs.has(key)) continue
    specs.set(key, decision)
    if (specs.size >= maxGames) break
}
const gameSpecs = [...specs.values()]

function killEstimate(state: GameState, key: string, act: PlayAction): number {
    const selfIndex = state.activeGeneralIndex
    const self = state.generals[selfIndex]
    if (!self) return 0
    const card = act.kind === 'card' ? self.hand.find((entry) => entry.id === act.cardId) : undefined
    let name = key.includes(':') ? key.split(':')[1] : key
    if (card) name = card.name
    else if (key === 'slash') name = 'slash'
    const enemies = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== selfIndex && g.faction !== self.faction)
    const targets = act.targetIndices ?? []
    const affected = AOE_NAMES.has(name)
        ? enemies
        : enemies.filter(({ index }) => targets.includes(index))
    if (AOE_NAMES.has(name)) return affected.filter(({ g }) => g.hp <= 1).length
    if (SLASH_NAMES.has(name) || SINGLE_DAMAGE_NAMES.has(name) || name === 'borrow_sword') {
        return affected.filter(({ g }) => g.hp <= 1).length
    }
    return 0
}

function captureTargets(spec: DatasetDecision, limit: number): TargetPoint[] {
    const captured: TargetPoint[] = []
    let snapshot: GameState | null = null
    let snapshotPlayerId: string | null = null
    let snapshotFaction: Faction | null = null
    const onSnapshot = (state: GameState) => {
        const active = state.generals[state.activeGeneralIndex]
        if (!active) return
        const enemyHps = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g, index }) => g.alive && index !== state.activeGeneralIndex && g.faction !== active.faction)
            .map(({ g }) => g.hp)
        const lethalTarget = enemyHps.some((hp) => hp <= 1)
        const hasDamage = active.hand.some((card) =>
            SLASH_NAMES.has(card.name) || SINGLE_DAMAGE_NAMES.has(card.name) || AOE_NAMES.has(card.name))
        const hasEquip = active.hand.some((card) =>
            (card as unknown as { equipSlot?: string }).equipSlot !== undefined || card.name.startsWith('equip_'))
        if (!lethalTarget || !hasDamage || !hasEquip) {
            snapshot = null
            snapshotPlayerId = null
            snapshotFaction = null
            return
        }
        const playerId = active.playerId
        if (!playerId) return
        const faction = state.players[playerId]?.faction
        if (!faction) return
        snapshot = cloneGameState(state)
        snapshotPlayerId = playerId
        snapshotFaction = faction
    }
    const onDecision = (decision: SelfPlayDecision) => {
        const play = decision.play
        const before = snapshot
        const playerId = snapshotPlayerId
        const faction = snapshotFaction
        snapshot = null
        snapshotPlayerId = null
        snapshotFaction = null
        if (!play) return
        if (!before || !playerId || faction === null) return
        if (captured.length >= limit) return
        const chosenTrace = play.candidates.find((candidate) => candidate.chosen === true && candidate.act)
        if (!chosenTrace?.act) return
        if (killEstimate(before, chosenTrace.key, chosenTrace.act) < 1) return
        const equipTrace = play.candidates.find((candidate) =>
            candidate.key.startsWith('equip_') && candidate.act !== undefined && !candidate.chosen)
        if (!equipTrace?.act) return
        captured.push({
            id: `${spec.run}:${spec.seed}:${decision.step}`,
            run: spec.run,
            mode: spec.mode as TargetPoint['mode'],
            side: spec.side as TargetPoint['side'],
            seed: spec.seed,
            step: decision.step,
            chosenKey: chosenTrace.key,
            equipKey: equipTrace.key,
            before,
            playerId,
            faction,
            chosenAct: chosenTrace.act,
            equipAct: equipTrace.act,
        })
    }
    if (spec.mode === 'classic') {
        runSelfPlayGame(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision, onSnapshot })
    } else if (spec.mode === 'pair') {
        runPairSelfPlay(spec.seed, Faction.WARM, { poolVersion: 'brawl', onDecision, onSnapshot })
    } else {
        runDdzSelfPlay(spec.side === 'farmers' ? 'farmers' : 'landlord', spec.seed, { poolVersion: 'brawl', onDecision, onSnapshot })
    }
    return captured
}

function emptyOutcome(key: string): ArmOutcome {
    return { key, wins: 0, losses: 0, unknown: 0, perWorld: [] }
}

function evaluateTarget(point: TargetPoint): PointResult {
    const knownIds = point.before.generals.map((_, index) =>
        new Set(knownHand(point.before, index).map((card) => card.id)))
    const chosen = emptyOutcome(point.chosenKey)
    const equip = emptyOutcome(point.equipKey)
    const worldSeeds = Array.from({ length: worlds }, (_, w) => point.seed * 131 + point.step * 17 + w)
    for (const worldSeed of worldSeeds) {
        for (const [arm, act] of [[chosen, point.chosenAct], [equip, point.equipAct]] as const) {
            const world = sampleWorld(point.before, point.playerId, knownIds, worldSeed, false)
            if (!world || !applyPlayAction(world, point.playerId, act)) {
                arm.unknown += 1
                arm.perWorld.push(null)
                continue
            }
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
    let pairedDeltaSum = 0
    let pairedN = 0
    for (let i = 0; i < worldSeeds.length; i++) {
        const c = chosen.perWorld[i]
        const k = equip.perWorld[i]
        if (c === null || c === undefined || k === null || k === undefined) continue
        pairedDeltaSum += k - c
        pairedN += 1
    }
    const pairedDelta = pairedN > 0 ? pairedDeltaSum / pairedN : 0
    const verdict: PointResult['verdict'] = pairedN === 0
        ? 'tie_or_unknown'
        : (pairedDelta > 0 ? 'equip_better' : (pairedDelta < 0 ? 'kill_better' : 'tie_or_unknown'))
    return {
        id: point.id, run: point.run, seed: point.seed, step: point.step,
        chosenKey: point.chosenKey, equipKey: point.equipKey,
        chosen, equip, pairedDelta, pairedN, verdict,
    }
}

const started = Date.now()
const allResults: PointResult[] = []
let capturedTotal = 0
for (const spec of gameSpecs) {
    const key = `${spec.run}:${spec.seed}`
    const points = captureTargets(spec, maxPoints)
    capturedTotal += points.length
    console.log(`回放 ${key}：捕获「可击杀 vs 装备」决策 ${points.length} 个`)
    for (const point of points) {
        console.log(`  评估 ${point.id} ${point.chosenKey} vs ${point.equipKey}（${worlds} 世界）`)
        const result = evaluateTarget(point)
        allResults.push(result)
        console.log(`    ${result.id} 实选胜率=${result.chosen.wins}/${result.chosen.wins + result.chosen.losses} 装备胜率=${result.equip.wins}/${result.equip.wins + result.equip.losses} ΔP(装备-击杀)=${result.pairedDelta.toFixed(3)} n=${result.pairedN} -> ${result.verdict}`)
    }
}

const summary = {
    schema: 'tactical-p1i-kill-vs-equip/v1',
    phase: 'P1i',
    description: '用整局胜负标签直接复核当前 AI 的「可击杀 vs 装备」冲突决策；不改生产 AI',
    dataPath,
    worlds,
    maxSteps,
    maxPoints,
    captured: capturedTotal,
    results: allResults,
    equipBetter: allResults.filter((result) => result.verdict === 'equip_better').length,
    killBetter: allResults.filter((result) => result.verdict === 'kill_better').length,
    ties: allResults.filter((result) => result.verdict === 'tie_or_unknown').length,
    verdict: allResults.length === 0
        ? 'NO_TARGETS_CAPTURED'
        : (allResults.every((result) => result.verdict === 'tie_or_unknown')
            ? 'NO_WHOLE_GAME_SIGNAL'
            : (allResults.every((result) => result.verdict === 'kill_better')
                ? 'KILL_SUPPORTED_BY_WHOLE_GAME'
                : (allResults.every((result) => result.verdict === 'equip_better')
                    ? 'EQUIP_SUPPORTED_BY_WHOLE_GAME'
                    : 'MIXED'))),
    elapsedSec: Math.round((Date.now() - started) / 1000),
}
console.log(`汇总：${summary.verdict} equipBetter=${summary.equipBetter} killBetter=${summary.killBetter} ties=${summary.ties} elapsed=${summary.elapsedSec}s`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
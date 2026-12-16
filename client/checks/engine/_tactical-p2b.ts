/**
 * P2b：用整局配对胜负作标签，生成「动作偏好模型」训练/验收数据集（只读探针）。
 *
 * 每个目标点抓取实选动作与规则最高分的另一动作，在每个定牌世界下分别续跑到终局；
 * 同时记录两个候选的公开动作特征（25 维）与规则分特征（5 维），供 _tactical-p2b-eval.ts
 * 按整局做交叉验证。标签不是教师首选，而是配对世界的整局胜负差 ΔP(替代-实选)。
 *
 * 用法（在 client 目录）：
 *   node scripts/run-engine-checks.mjs checks/engine/_tactical-p2b.ts \
 *     --data=../docs/reports/tactical-p1f-dataset.json \
 *     --out=../docs/reports/tactical-p2b-preference-dataset.json \
 *     --worlds=4 --max-games=60 --max-points=2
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

interface GameSpec {
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side: 'landlord' | 'farmers' | null
    seed: number
}

// ── 与 _tactical-p1d.ts 同口径的公开动作特征（不读敌方手牌身份） ──────────────────
interface PublicEquip { name: string; attackRange?: number }
interface PublicGeneral {
    index: number
    faction: string
    hp: number
    maxHp: number
    alive: boolean
    handCount: number
    equip: Record<string, PublicEquip>
}
interface PublicHandCard { id: string; name: string; equipSlot?: string; attackRange?: number; trickType?: string }
interface PublicView { activeIndex: number; selfHand: PublicHandCard[]; generals: PublicGeneral[] }

function capturePublic(state: GameState): PublicView {
    const generals = state.generals.map((g, index): PublicGeneral => {
        const equip: Record<string, PublicEquip> = {}
        for (const [slot, card] of Object.entries(g.equip ?? {})) {
            if (card) equip[slot] = { name: String(card.name), attackRange: (card as { attackRange?: number }).attackRange }
        }
        return {
            index, faction: String(g.faction), hp: g.hp, maxHp: g.maxHp, alive: g.alive !== false,
            handCount: g.hand?.length ?? 0, equip,
        }
    })
    const self = state.generals[state.activeGeneralIndex]
    const selfHand: PublicHandCard[] = (self?.hand ?? []).map((card) => ({
        id: card.id, name: String(card.name),
        equipSlot: card.equipSlot ? String(card.equipSlot) : undefined,
        attackRange: (card as { attackRange?: number }).attackRange,
        trickType: (card as { trickType?: string }).trickType,
    }))
    return { activeIndex: state.activeGeneralIndex, selfHand, generals }
}

const ACTION_FEATURES = [
    'a_is_pass', 'a_is_skill',
    'a_enemy_targets', 'a_ally_targets', 'a_dmg_potential', 'a_kill_est', 'a_heal_potential',
    'a_draw_gain', 'a_enemy_card_loss', 'a_own_hand_delta',
    'a_equip_gain', 'a_equip_slot_weapon', 'a_equip_slot_armor', 'a_equip_slot_plus_horse',
    'a_equip_slot_minus_horse', 'a_equip_slot_treasure', 'a_equip_range_delta', 'a_equip_replaces',
    'a_target_has_equip', 'a_target_has_hand', 'a_target_min_hp', 'a_target_wounded',
    'a_is_aoe', 'a_is_delayed', 'a_is_recast',
] as const
const RULE_FEATURES = ['rule_score', 'rule_final', 'rule_gain', 'rule_risk', 'rule_strategic'] as const
const FEATURE_NAMES = [...ACTION_FEATURES, ...RULE_FEATURES]

function actionFeatureVector(view: PublicView | null, key: string, act: PlayAction | undefined): number[] {
    const out: Record<string, number> = {}
    for (const name of ACTION_FEATURES) out[name] = 0
    if (key === 'PASS' || !act || !view) {
        out.a_is_pass = 1
    } else {
        const self = view.generals[view.activeIndex] ?? view.generals.find((g) => g.index === view.activeIndex)
        if (self) {
            const enemies = view.generals.filter((g) => g.alive && g.index !== view.activeIndex && g.faction !== self.faction)
            const allies = view.generals.filter((g) => g.alive && g.index !== view.activeIndex && g.faction === self.faction)
            const targets = act.targetIndices ?? []
            const card = act.kind === 'card' ? view.selfHand.find((entry) => entry.id === act.cardId) : undefined
            let name = key.includes(':') ? key.split(':')[1] : key
            if (card) name = card.name
            else if (key === 'slash') name = 'slash'
            else if (key === 'equip_weapon') name = 'equip_weapon'
            else if (key === 'equip_armor') name = 'equip_armor'
            else if (key === 'equip_plus_horse') name = 'equip_plus_horse'
            else if (key === 'equip_minus_horse') name = 'equip_minus_horse'
            else if (key === 'equip_treasure') name = 'equip_treasure'

            const SLASH_NAMES = new Set(['slash', 'attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate'])
            const SINGLE_DAMAGE_NAMES = new Set(['duel', 'fire_attack'])
            const AOE_NAMES = new Set(['barbarians', 'arrows'])
            const DELAYED_NAMES = new Set(['overindulgence', 'supply_shortage', 'lightning'])
            const DISRUPT_NAMES = new Set(['steal', 'dismantle'])
            const DRAW_NAMES: Record<string, number> = { draw_two: 2, harvest: 1, iron_chain_recast: 1, candle: 2, shushang: 1 }
            const isSkill = act.kind === 'skill'
            const isSlash = SLASH_NAMES.has(name)
            const isSingleDmg = isSlash || SINGLE_DAMAGE_NAMES.has(name)
            const isAoe = AOE_NAMES.has(name)
            const isHealSingle = name === 'peach'
            const isHealAll = name === 'peach_garden'
            const isDisrupt = DISRUPT_NAMES.has(name)
            const isEquipKey = key.startsWith('equip_')

            let affectedEnemies = enemies.filter((g) => targets.includes(g.index))
            if (isAoe) affectedEnemies = enemies
            if (isHealAll) affectedEnemies = []
            const affectedAllies = allies.filter((g) => targets.includes(g.index))

            out.a_is_skill = isSkill ? 1 : 0
            out.a_enemy_targets = affectedEnemies.length
            out.a_ally_targets = affectedAllies.length
            out.a_is_aoe = isAoe ? 1 : 0
            out.a_is_delayed = card?.trickType === 'delayed' || DELAYED_NAMES.has(name) ? 1 : 0
            out.a_is_recast = key.includes('recast') || name === 'iron_chain_recast' ? 1 : 0

            if (isAoe) out.a_dmg_potential = affectedEnemies.length
            else if (isSingleDmg) out.a_dmg_potential = affectedEnemies.length
            else if (name === 'borrow_sword' && targets.length >= 2) out.a_dmg_potential = 1
            if (isAoe) out.a_kill_est = affectedEnemies.filter((g) => g.hp <= 1).length
            else if (isSingleDmg || name === 'borrow_sword') out.a_kill_est = affectedEnemies.filter((g) => g.hp <= 1).length

            if (isHealSingle) {
                const healTargets = targets.length ? targets : [self.index]
                out.a_heal_potential = healTargets.filter((index) => {
                    const g = view.generals[index]
                    return !!g && g.alive && g.hp < g.maxHp
                }).length
            }
            if (isHealAll) out.a_heal_potential = view.generals.filter((g) => g.alive && g.hp < g.maxHp).length

            const draw = DRAW_NAMES[name] ?? 0
            out.a_draw_gain = draw
            if (act.kind === 'card') out.a_own_hand_delta -= 1
            out.a_own_hand_delta += draw
            if (name === 'steal' || name === 'dismantle' && key === 'steal') out.a_own_hand_delta += 1

            if (isDisrupt && affectedEnemies.length > 0) {
                out.a_enemy_card_loss = affectedEnemies.length
                out.a_target_has_equip = affectedEnemies.some((g) => Object.keys(g.equip).length > 0) ? 1 : 0
                out.a_target_has_hand = affectedEnemies.some((g) => g.handCount > 0) ? 1 : 0
            }
            if (affectedEnemies.length > 0) {
                out.a_target_min_hp = Math.min(...affectedEnemies.map((g) => g.hp))
                out.a_target_wounded = affectedEnemies.filter((g) => g.hp < g.maxHp).length
            }

            if (isEquipKey) {
                const slot = card?.equipSlot ?? key.slice('equip_'.length)
                out.a_equip_gain = 1
                if (slot === 'weapon') out.a_equip_slot_weapon = 1
                else if (slot === 'armor') out.a_equip_slot_armor = 1
                else if (slot === 'plus_horse') out.a_equip_slot_plus_horse = 1
                else if (slot === 'minus_horse') out.a_equip_slot_minus_horse = 1
                else if (slot === 'treasure') out.a_equip_slot_treasure = 1
                out.a_equip_replaces = self.equip[slot] ? 1 : 0
                if (slot === 'weapon') {
                    const oldRange = self.equip.weapon?.attackRange ?? 1
                    const newRange = card?.attackRange
                    if (typeof newRange === 'number') out.a_equip_range_delta = newRange - oldRange
                }
            }
        }
    }
    return ACTION_FEATURES.map((name) => out[name])
}

function candidateVector(
    view: PublicView | null,
    key: string,
    act: PlayAction | undefined,
    rule: { score: number; final: number | null; gain: number | null; risk: number | null; strategic: number | null },
): number[] {
    return [
        ...actionFeatureVector(view, key, act),
        rule.score / 100,
        (rule.final ?? rule.score) / 100,
        rule.gain ?? 0,
        rule.risk ?? 0,
        rule.strategic ?? 0,
    ]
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
    gameKey: string
    before: GameState
    playerId: string
    faction: Faction
    chosenAct: PlayAction
    altAct: PlayAction
    chosenVec: number[]
    altVec: number[]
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
    mode: string
    side: string | null
    seed: number
    gameKey: string
    step: number
    categoryPair: string
    chosenKey: string
    altKey: string
    chosenScore: number
    altScore: number
    chosenWins: number
    chosenLosses: number
    altWins: number
    altLosses: number
    pairedDelta: number
    pairedN: number
    verdict: 'alt_better' | 'chosen_better' | 'tie_or_unknown' | 'unknown_skipped'
    chosenVec: number[] | null
    altVec: number[] | null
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
    let pendingBefore: { sig: string; before: GameState; view: PublicView; playerId: string; faction: Faction } | null = null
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
            pendingBefore = { sig, before: cloned, view: capturePublic(state), playerId, faction }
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
            const chosenVec = candidateVector(pending.view, chosen.key, chosen.act, {
                score: chosen.score, final: chosen.final ?? null, gain: chosen.gain ?? null,
                risk: chosen.risk ?? null, strategic: chosen.strategic ?? null,
            })
            const altVec = candidateVector(pending.view, alt.key, alt.act, {
                score: alt.score, final: alt.final ?? null, gain: alt.gain ?? null,
                risk: alt.risk ?? null, strategic: alt.strategic ?? null,
            })
            captured.push({
                ...target,
                id: `${spec.run}:${spec.seed}:${decision.step}`,
                run: spec.run,
                mode: spec.mode,
                side: spec.side,
                seed: spec.seed,
                gameKey: `${spec.run}:${spec.seed}`,
                before: pending.before,
                playerId: pending.playerId,
                faction: pending.faction,
                chosenAct: chosen.act,
                altAct: alt.act,
                chosenVec,
                altVec,
            })
        },
    })
    return captured
}

function emptyOutcome(key: string): ArmOutcome {
    return { key, wins: 0, losses: 0, unknown: 0, perWorld: [] }
}

function evaluateTarget(point: TargetPoint): PointResult {
    const knownIds = point.before.generals.map((_, index) =>
        new Set(knownHand(point.before, index).map((card) => card.id)))
    const chosen = emptyOutcome(point.chosenKey)
    const alt = emptyOutcome(point.altKey)
    const worldSeeds = Array.from({ length: worlds }, (_, w) => point.seed * 131 + point.step * 17 + w)
    for (const worldSeed of worldSeeds) {
        for (const [arm, act] of [[chosen, point.chosenAct], [alt, point.altAct]] as const) {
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
        side: point.side,
        seed: point.seed,
        gameKey: point.gameKey,
        step: point.step,
        categoryPair,
        chosenKey: point.chosenKey,
        altKey: point.altKey,
        chosenScore: point.chosenScore,
        altScore: point.altScore,
        chosenWins: chosen.wins,
        chosenLosses: chosen.losses,
        altWins: alt.wins,
        altLosses: alt.losses,
        pairedDelta,
        pairedN,
        verdict,
        chosenVec: point.chosenVec,
        altVec: point.altVec,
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
        console.log(`  ${result.id} 实选=${result.chosenKey}(${Math.round(result.chosenScore)}) 替代=${result.altKey}(${Math.round(result.altScore)}) 实选胜率=${result.chosenWins}/${result.chosenWins + result.chosenLosses} 替代胜率=${result.altWins}/${result.altWins + result.altLosses} ΔP(替代-实选)=${result.pairedDelta.toFixed(3)} -> ${result.verdict}`)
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

const summary = {
    schema: 'tactical-p2b-preference-dataset/v1',
    phase: 'P2b',
    description: '整局配对胜负为标签的动作偏好数据集（公开动作特征 25 维 + 规则分特征 5 维）',
    dataPath,
    focusKey: focusKey ?? null,
    modeFilter: modeFilter ?? null,
    featureNames: FEATURE_NAMES,
    worlds,
    maxSteps,
    maxPoints,
    maxGames,
    games: gameSpecs.map((spec) => `${spec.run}:${spec.seed}`),
    planned: plannedTotal,
    captured: capturedTotal,
    altBetter: evaluated.filter((result) => result.verdict === 'alt_better').length,
    chosenBetter: evaluated.filter((result) => result.verdict === 'chosen_better').length,
    ties: evaluated.filter((result) => result.verdict === 'tie_or_unknown').length,
    skipped: allResults.filter((result) => result.verdict === 'unknown_skipped').length,
    byCategory,
    points: allResults,
    elapsedSec: Math.round((Date.now() - started) / 1000),
}
console.log(`汇总：points=${evaluated.length} altBetter=${summary.altBetter} chosenBetter=${summary.chosenBetter} ties=${summary.ties} skipped=${summary.skipped} elapsed=${summary.elapsedSec}s`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
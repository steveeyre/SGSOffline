/**
 * P1d：在 P1c 动作级数据集基础上补充「公开信息下的一步动作效果特征」，并纳入新增种子。
 *
 * 用法（client 目录）：
 *   npm run probe:tactical:p1d -- --out=../docs/reports/tactical-p1d-dataset.json
 *
 * 输入：P1a/P1b 深推报告 + P1d 新种子深推报告（classic 9600-9604、pair 9700-9704、
 *       ddz 地主 9800-9804、ddz 农民 9800/9802/9803/9804/9805；9801 浅层会卡死，跳过并记录）。
 *
 * 新增特征全部来自「出牌前的公开局面 + 候选动作本身」，不读取敌方手牌身份：
 *   受影响敌/友数量、潜在伤害、按公开血线的可击杀估计、回复量、摸牌数、拆牌对象、
 *   自身手牌变化、装备槽与武器距离变化、目标是否有装备/手牌、是否技能/AOE/延时/重铸。
 * 回合同步在 onSnapshot（出牌前）抓取公开视图，不修改任何生产策略。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { Faction, type GameState } from 'sgsoffline-shared'
import '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import type { SelfPlayDecision } from '../../src/engine/selfplay-loop'
import { runPairSelfPlay } from '../../src/modes/HappyPair/selfplay-pair'
import { runDdzSelfPlay } from '../../src/modes/FightTheLandlord/selfplay-ddz'
import type { PlayTrace } from '../../src/engine/local-ai-play'
import type { PlayAction } from '../../src/engine/ai-sim'
import type { CandidateRow, DecisionRow } from './_tactical-p1c'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface DeepReport {
    seed: number
    step: number
    chosen: string
    best: string | null
    verdict: 'ok' | 'misplay'
    activeIndex: number
    activeFaction: string | null
    worlds: number
    plies: number
    candidates: Array<{ key: string; ruleScore: number; chosen: boolean; mean: number | null }>
}

interface RunSpec {
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side?: 'landlord' | 'farmers'
    seeds: number[]
    reportPaths: string[]
}

const RUNS: RunSpec[] = [
    { run: 'p1a-classic', mode: 'classic', seeds: [9000], reportPaths: ['.batch/p1-rank-classic-deep.json'] },
    { run: 'p1b-classic', mode: 'classic', seeds: [9300, 9301, 9302, 9303, 9304], reportPaths: ['.batch/p1b-classic-deep.json'] },
    { run: 'p1b-pair', mode: 'pair', seeds: [9400, 9401, 9402, 9403, 9404], reportPaths: ['.batch/p1b-pair-deep.json'] },
    { run: 'p1b-ddz-landlord', mode: 'ddz', side: 'landlord', seeds: [9500, 9501, 9502, 9503, 9504], reportPaths: ['.batch/p1b-ddz-landlord-deep.json'] },
    { run: 'p1b-ddz-farmers', mode: 'ddz', side: 'farmers', seeds: [9500, 9501, 9502, 9503, 9504], reportPaths: ['.batch/p1b-ddz-farmers-deep.json'] },
    { run: 'p1d-classic', mode: 'classic', seeds: [9600, 9601, 9602, 9603, 9604], reportPaths: ['.batch/p1d-classic-deep.json'] },
    { run: 'p1d-pair', mode: 'pair', seeds: [9700, 9701, 9702, 9703, 9704], reportPaths: ['.batch/p1d-pair-deep.json'] },
    { run: 'p1d-ddz-landlord', mode: 'ddz', side: 'landlord', seeds: [9800, 9801, 9802, 9803, 9804], reportPaths: ['.batch/p1d-ddz-landlord-deep.json'] },
    {
        run: 'p1d-ddz-farmers', mode: 'ddz', side: 'farmers', seeds: [9800, 9802, 9803, 9804, 9805],
        reportPaths: ['.batch/p1d-farmers-deep-9800.json', '.batch/p1d-farmers-deep-9802.json', '.batch/p1d-farmers-deep-9803.json', '.batch/p1d-farmers-deep-9804.json', '.batch/p1d-farmers-deep-9805.json'],
    },
]

function readDeep(path: string): DeepReport[] {
    const raw = readFileSync(path, 'utf8')
    let text = raw
    try {
        JSON.parse(raw)
    } catch {
        const lines = raw.split(/\r?\n/)
        const jsonLine = [...lines].reverse().find((line) => line.trimStart().startsWith('{"schema"'))
        if (!jsonLine) throw new Error(`无法从 ${path} 解析 JSON`)
        text = jsonLine
    }
    return (JSON.parse(text) as { reports: DeepReport[] }).reports
}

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

export const ACTION_FEATURES = [
    'a_is_pass', 'a_is_skill',
    'a_enemy_targets', 'a_ally_targets', 'a_dmg_potential', 'a_kill_est', 'a_heal_potential',
    'a_draw_gain', 'a_enemy_card_loss', 'a_own_hand_delta',
    'a_equip_gain', 'a_equip_slot_weapon', 'a_equip_slot_armor', 'a_equip_slot_plus_horse',
    'a_equip_slot_minus_horse', 'a_equip_slot_treasure', 'a_equip_range_delta', 'a_equip_replaces',
    'a_target_has_equip', 'a_target_has_hand', 'a_target_min_hp', 'a_target_wounded',
    'a_is_aoe', 'a_is_delayed', 'a_is_recast',
] as const

type ActionFeatureMap = Record<typeof ACTION_FEATURES[number], number>

function blankAction(): ActionFeatureMap {
    const out = {} as ActionFeatureMap
    for (const name of ACTION_FEATURES) out[name] = 0
    return out
}

const SLASH_NAMES = new Set(['slash', 'attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate'])
const SINGLE_DAMAGE_NAMES = new Set(['duel', 'fire_attack'])
const AOE_NAMES = new Set(['barbarians', 'arrows'])
const DELAYED_NAMES = new Set(['overindulgence', 'supply_shortage', 'lightning'])
const DISRUPT_NAMES = new Set(['steal', 'dismantle'])
const DRAW_NAMES: Record<string, number> = { draw_two: 2, harvest: 1, iron_chain_recast: 1, candle: 2, shushang: 1 }

function actionFeatures(view: PublicView | null, key: string, act: PlayAction | undefined): ActionFeatureMap {
    const out = blankAction()
    if (key === 'PASS' || !act || !view) {
        out.a_is_pass = 1
        return out
    }
    const self = view.generals[view.activeIndex] ?? view.generals.find((g) => g.index === view.activeIndex)
    if (!self) return out
    const enemies = view.generals.filter((g) => g.alive && g.index !== view.activeIndex && g.faction !== self.faction)
    const allies = view.generals.filter((g) => g.alive && g.index !== view.activeIndex && g.faction === self.faction)
    const targets = act.targetIndices ?? []
    const card = act.kind === 'card' ? view.selfHand.find((entry) => entry.id === act.cardId) : undefined
    // 牌的规范名：有实体牌用牌名（attack 等），否则按候选 key 推断（slash / equip_* / 锦囊 key）。
    let name = key.includes(':') ? key.split(':')[1] : key
    if (card) name = card.name
    else if (key === 'slash') name = 'slash'
    else if (key === 'equip_weapon') name = 'equip_weapon'
    else if (key === 'equip_armor') name = 'equip_armor'
    else if (key === 'equip_plus_horse') name = 'equip_plus_horse'
    else if (key === 'equip_minus_horse') name = 'equip_minus_horse'
    else if (key === 'equip_treasure') name = 'equip_treasure'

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
    if (name === 'steal' || name === 'dismantle' && key === 'steal') out.a_own_hand_delta += 1 // 顺手牵羊获得 1 张，与出牌 -1 抵消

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
    return out
}

export interface CandidateRowP1d extends CandidateRow {
    action: ActionFeatureMap
}
export interface DecisionRowP1d extends Omit<DecisionRow, 'candidates'> {
    candidates: CandidateRowP1d[]
}

function captureRun(spec: RunSpec): { rows: DecisionRowP1d[]; mismatches: string[]; missing: string[] } {
    const reports: DeepReport[] = []
    for (const path of spec.reportPaths) reports.push(...readDeep(path))
    const bySeed = new Map<number, Map<number, DeepReport>>()
    for (const report of reports) {
        if (!bySeed.has(report.seed)) bySeed.set(report.seed, new Map())
        bySeed.get(report.seed)!.set(report.step, report)
    }
    const rows: DecisionRowP1d[] = []
    const mismatches: string[] = []
    const missing: string[] = []
    const seen = new Set<string>()
    let lastView: PublicView | null = null
    const onSnapshot = (state: GameState) => { lastView = capturePublic(state) }

    const faction = Faction.WARM
    for (const seed of spec.seeds) {
        const targets = bySeed.get(seed)
        if (!targets || targets.size === 0) continue
        const onDecision = (decision: SelfPlayDecision) => {
            const view = lastView
            lastView = null
            const play = decision.play
            const report = targets.get(decision.step)
            if (!play || !report) return
            const seenKey = `${seed}:${decision.step}`
            if (seen.has(seenKey)) return
            // 与 ai-decision-probe.pickProbes 同口径：有 act、按 final??score 降序、取前 3，
            // 补实选与 PASS。保留原候选引用，才能拿到 gain/risk/strategic/plans 和 act。
            const ranked = play.candidates
                .map((candidate) => ({ candidate, ruleScore: candidate.final ?? candidate.score }))
                .filter((entry) => entry.candidate.act !== undefined)
                .sort((a, b) => b.ruleScore - a.ruleScore)
            const probes: Array<{ key: string; ruleScore: number; chosen: boolean; candidate?: PlayTrace['candidates'][number] }> =
                ranked.slice(0, 3).map((entry) => ({
                    key: entry.candidate.key, ruleScore: entry.ruleScore,
                    chosen: entry.candidate.chosen === true, candidate: entry.candidate,
                }))
            const rankedChosen = ranked.find((entry) => entry.candidate.chosen === true)
            if (rankedChosen && !probes.some((probe) => probe.candidate === rankedChosen.candidate)) {
                probes.push({
                    key: rankedChosen.candidate.key, ruleScore: rankedChosen.ruleScore,
                    chosen: true, candidate: rankedChosen.candidate,
                })
            }
            probes.push({ key: 'PASS', ruleScore: 0, chosen: false })
            const sameShape = probes.length === report.candidates.length
                && probes.every((probe, index) =>
                    probe.key === report.candidates[index].key
                    && Math.round(probe.ruleScore) === report.candidates[index].ruleScore)
            if (!sameShape) {
                mismatches.push(`${seenKey} trace=${probes.map((p) => `${p.key}:${Math.round(p.ruleScore)}`).join(',')} report=${report.candidates.map((c) => `${c.key}:${c.ruleScore}`).join(',')}`)
                return
            }
            seen.add(seenKey)
            const label: DecisionRowP1d['label'] = report.verdict === 'misplay'
                ? 'misplay'
                : (report.best === report.chosen ? 'agree' : 'inconclusive')
            const teacherBest = label === 'misplay' ? report.best : (label === 'agree' ? report.chosen : null)
            const teacherBestIndex = teacherBest === null ? -1 : report.candidates.findIndex((entry) => entry.key === teacherBest)
            const chosenIndex = report.candidates.findIndex((entry) => entry.chosen)
            rows.push({
                id: `${spec.run}:${seed}:${decision.step}`,
                run: spec.run,
                mode: spec.mode,
                side: spec.side ?? null,
                seed,
                step: decision.step,
                gameKey: `${spec.run}:${seed}`,
                label,
                chosen: report.chosen,
                teacherBest,
                activeIndex: report.activeIndex,
                activeFaction: report.activeFaction,
                candidates: probes.map((probe, index) => {
                    const candidate = probe.candidate
                    const base: CandidateRow = {
                        key: probe.key,
                        score: candidate ? candidate.score : 0,
                        gain: candidate?.gain ?? null,
                        risk: candidate?.risk ?? null,
                        strategic: candidate?.strategic ?? null,
                        final: candidate?.final ?? null,
                        plans: candidate?.plans ?? [],
                        chosen: index === chosenIndex,
                        isTeacherBest: index === teacherBestIndex,
                    }
                    return { ...base, action: actionFeatures(view, probe.key, candidate?.act) }
                }),
            })
        }
        if (spec.mode === 'classic') {
            runSelfPlayGame(seed, faction, { poolVersion: 'brawl', onDecision, onSnapshot })
        } else if (spec.mode === 'pair') {
            runPairSelfPlay(seed, faction, { poolVersion: 'brawl', onDecision, onSnapshot })
        } else {
            runDdzSelfPlay(spec.side ?? 'landlord', seed, { poolVersion: 'brawl', onDecision, onSnapshot })
        }
        for (const step of targets.keys()) {
            if (!seen.has(`${seed}:${step}`)) missing.push(`${spec.run}:${seed}:${step}`)
        }
    }
    return { rows, mismatches, missing }
}

// 与秩审计 / P1c 同一规则档。
loadPatchBank({
    warm: {
        id: 'p1d-dataset', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p1d-dataset', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

const allRows: DecisionRowP1d[] = []
const allMismatches: string[] = []
const allMissing: string[] = []
const perRun: Array<{ run: string; captured: number; misplay: number; agree: number; inconclusive: number }> = []
for (const spec of RUNS) {
    const captured = captureRun(spec)
    allRows.push(...captured.rows)
    allMismatches.push(...captured.mismatches)
    allMissing.push(...captured.missing)
    perRun.push({
        run: spec.run,
        captured: captured.rows.length,
        misplay: captured.rows.filter((row) => row.label === 'misplay').length,
        agree: captured.rows.filter((row) => row.label === 'agree').length,
        inconclusive: captured.rows.filter((row) => row.label === 'inconclusive').length,
    })
}

const outPath = arg('out')
const payload = {
    schema: 2,
    phase: 'P1d',
    description: '真实自对局深推教师标签的动作级数据集 + 公开信息一步动作效果特征（只读回放）',
    labels: {
        misplay: '教师首选 best 优于规则实选',
        agree: '深推首选与规则实选一致',
        inconclusive: '深推有更优候选但未达门槛，不参与训练',
    },
    actionFeatures: ACTION_FEATURES,
    excludedSeeds: [{ mode: 'ddz-farmers', seed: 9801, reason: '浅层秩审计卡死（CPU 空转超过 10 分钟），改用 9805 补位' }],
    counts: {
        decisions: allRows.length,
        misplay: allRows.filter((row) => row.label === 'misplay').length,
        agree: allRows.filter((row) => row.label === 'agree').length,
        inconclusive: allRows.filter((row) => row.label === 'inconclusive').length,
        games: new Set(allRows.map((row) => row.gameKey)).size,
        candidates: allRows.reduce((sum, row) => sum + row.candidates.length, 0),
    },
    perRun,
    mismatches: allMismatches,
    missing: allMissing,
    decisions: allRows,
}
if (outPath) writeFileSync(outPath, `${JSON.stringify(payload, null, 1)}\n`)
console.log(JSON.stringify({ counts: payload.counts, perRun, mismatches: allMismatches.slice(0, 5), missing: allMissing.slice(0, 20) }, null, 2))
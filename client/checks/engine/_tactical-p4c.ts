/**
 * P4c：`belief_calibrate` 实验开关的决策翻转审计（默认关，只给 WARM 打开做对照）。
 * 同种子跑两局：对照（两面都关）与处理（仅 WARM 开 belief_calibrate），
 * 比较逐决策选择的签名，统计第一处分叉的位置/类型，以及开关命中次数。
 * 门禁：开关能真实触发且无崩溃；若分叉率过高/过低都先不接入默认。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, variantStats } from '../../src/engine/ai-variant'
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
const outPath = arg('out', '../docs/reports/tactical-p4c-decision-flip.json')

function bank(calibrateWarm: boolean) {
    const base = {
        rules: [] as never[],
        experiments: {
            belief_calibrate: false,
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false, peach_rollout: false,
        },
    }
    return {
        warm: { ...base, id: 'p4c-belief', experiments: { ...base.experiments, belief_calibrate: calibrateWarm } },
        cool: { ...base, id: 'p4c-belief' },
    }
}
function sigOf(d: any): string {
    if (d.play) {
        const chosen = d.play.candidates?.find((c: any) => c.chosen)?.key ?? d.play.chosen ?? '?'
        return `play:${chosen}`
    }
    if (d.respond) return `respond:${d.respond.pendingType}:${d.respond.chosen}`
    if (d.discard) return `discard:${JSON.stringify(d.discard.cards ?? d.discard)}`
    if (d.skill) return `skill:${d.skill.skillId}:${d.skill.chosen}`
    return 'other'
}
interface RunSummary {
    winner?: string
    steps: number
    sigs: string[]
    turns: string[]
}
function runOne(seed: number, calibrateWarm: boolean): RunSummary {
    loadPatchBank(bank(calibrateWarm))
    const sigs: string[] = []
    const turns: string[] = []
    const result = runSelfPlayGame(seed, Faction.WARM, {
        onDecision: (d) => {
            sigs.push(sigOf(d))
            turns.push(`${d.step}:${d.window ?? ''}:${d.activeIndex}:${d.faction ?? ''}`)
        },
    })
    return { winner: result.winner, steps: result.steps, sigs, turns }
}

const rows: Array<Record<string, unknown>> = []
let anyDiverge = 0
let firstDivergeTotal = 0
let controlCalibrateHits = 0
let treatmentCalibrateHits = 0
for (const seed of seeds) {
    const control = runOne(seed, false)
    controlCalibrateHits += variantStats().rules['exp:belief_calibrate'] ?? 0
    const treatment = runOne(seed, true)
    treatmentCalibrateHits += variantStats().rules['exp:belief_calibrate'] ?? 0
    let first = -1
    const limit = Math.min(control.sigs.length, treatment.sigs.length)
    for (let i = 0; i < limit; i++) {
        if (control.sigs[i] !== treatment.sigs[i]) { first = i; break }
    }
    if (first < 0 && control.sigs.length !== treatment.sigs.length) {
        first = Math.min(control.sigs.length, treatment.sigs.length)
    }
    const diverged = first >= 0
    if (diverged) {
        anyDiverge += 1
        firstDivergeTotal += 1
    }
    rows.push({
        seed, diverged,
        firstDivergence: diverged ? {
            index: first,
            turn: control.turns[first] ?? control.turns.at(-1) ?? null,
            control: control.sigs[first] ?? null,
            treatment: treatment.sigs[first] ?? null,
        } : null,
        control: { winner: control.winner, steps: control.steps, decisions: control.sigs.length },
        treatment: { winner: treatment.winner, steps: treatment.steps, decisions: treatment.sigs.length },
        sameWinner: control.winner === treatment.winner,
    })
}
const report = {
    schema: 'tactical-p4c-decision-flip/v1',
    phase: 'P4c',
    description: 'belief_calibrate 默认关开关的决策翻转审计',
    seeds: seeds.length,
    games: rows.length * 2,
    divergeGames: anyDiverge,
    divergeRate: anyDiverge / seeds.length,
    controlCalibrateHits,
    treatmentCalibrateHits,
    verdict: treatmentCalibrateHits === 0 ? 'SWITCH_NOT_HIT'
        : (anyDiverge === 0 ? 'NO_DECISION_CHANGE' : 'DECISION_CHANGES_OBSERVED'),
    rows,
}
console.log(`seeds=${seeds.length} 分叉局=${anyDiverge}/${seeds.length} (${(report.divergeRate * 100).toFixed(1)}%)`)
console.log(`belief_calibrate 命中：对照 ${controlCalibrateHits} / 处理 ${treatmentCalibrateHits}`)
for (const row of rows.filter((r) => r.diverged).slice(0, 8)) {
    console.log(`seed ${row.seed}: ${JSON.stringify(row.firstDivergence)}`)
}
console.log(`判定=${report.verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2))
    console.log(`写入 ${outPath}`)
}
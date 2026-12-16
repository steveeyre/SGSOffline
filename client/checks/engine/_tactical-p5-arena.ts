/**
 * P5a：轻量成对竞技场（离线评测基础设施）。
 *
 * 与 `_audit.ts --arena` 同一统计口径（`arena-stats.ts`），但不启动审计录制，
 * 只跑成对自对弈并记录胜负/步数/命中，用于低成本筛方向：
 * 每种子两局（处理补丁分别装暖/冷方），默认关闭重推演（与 FAST_OFF 一致），
 * 输出胜率、95% Wilson CI、p 值、Elo、分叉率与补丁命中数。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_tactical-p5-arena.ts --games=30 --calibrate
 *   node scripts/run-engine-checks.mjs checks/engine/_tactical-p5-arena.ts --games=100 --patch=../docs/reports/x.json --out=...
 */
import { Faction } from 'sgsoffline-shared'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, variantStats, type ExperimentName, type PatchBank, type PatchSet } from '../../src/engine/ai-variant'
import { arenaVerdict } from './arena-verdict'
import { eloOf, mergeSwingRows, twoSidedP, wilson, type SwingRow } from './arena-stats'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`))
    if (!hit) return fallback
    if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
    const i = process.argv.indexOf(hit)
    return process.argv[i + 1] ?? fallback
}
const games = Number(arg('games', '30'))
const startSeed = Number(arg('start-seed', '1000'))
const skipSeeds = new Set(arg('skip-seeds', '').split(',').filter((s) => s.trim() !== '').map(Number).filter(Number.isFinite))
const explicitSeeds = arg('seeds', '').split(',').filter((s) => s.trim() !== '').map(Number).filter(Number.isFinite)
const patchPath = arg('patch', '')
const outPath = arg('out', '')
const label = arg('label', '')
const pool = arg('pool', 'brawl') as any
const baseOn = arg('base-experiments', '').split(',').filter(Boolean) as ExperimentName[]
const baseExperiments: Partial<Record<ExperimentName, boolean>> = Object.fromEntries(baseOn.map((n) => [n, true]))
const maxSteps = Number(arg('max-steps', '20000'))
const calibrate = process.argv.includes('--calibrate')

const FAST_OFF: Partial<Record<ExperimentName, boolean>> = {
    macro_pimc: false, macro_pimc_deep: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false, peach_rollout: false,
    kill_expectimax: false, opponent_expectimax: false, ismcts_root: false, macro_sequential: false,
}
function readPatch(): PatchSet {
    if (!patchPath) return { id: calibrate ? 'baseline' : 'default', rules: [] }
    const raw = JSON.parse(readFileSync(resolve(patchPath), 'utf8')) as PatchSet | PatchBank
    if ('rules' in raw) return raw as PatchSet
    return (raw.warm ?? raw.cool ?? { id: 'empty', rules: [] }) as PatchSet
}
const patch = readPatch()
const candidatePatch: PatchSet = { ...patch, experiments: { ...FAST_OFF, ...baseExperiments, ...(patch.experiments ?? {}) } }
const controlPatch: PatchSet = { id: `${patch.id}-control`, rules: [], experiments: { ...FAST_OFF, ...baseExperiments } }
const seeds = explicitSeeds.length > 0
    ? explicitSeeds
    : Array.from({ length: games }, (_, i) => startSeed + i).filter((s) => !skipSeeds.has(s))
const fastRuleBase = new Set(Object.keys(FAST_OFF).map((n) => `exp:${n}`))
const explicitKeys = new Set(Object.keys(patch.experiments ?? {}).map((n) => `exp:${n}`))
const expectedKeys = new Set<string>([
    ...patch.rules.map((r) => (r.type === 'threshold' ? r.name : r.id)),
    ...Object.keys(patch.experiments ?? {}).map((n) => `exp:${n}`),
])

const rows: SwingRow[] = []
const started = Date.now()
for (const seed of seeds) {
    for (const side of ['warm', 'cool'] as const) {
        const bank: PatchBank = side === 'warm'
            ? { warm: candidatePatch, cool: controlPatch }
            : { warm: controlPatch, cool: candidatePatch }
        const errors = loadPatchBank(bank)
        if (errors.length) throw new Error(`补丁校验失败：${errors.join('; ')}`)
        const result = runSelfPlayGame(seed, Faction.WARM, { poolVersion: pool, maxSteps })
        const winner = result.winner ?? null
        const variantFaction = side === 'warm' ? Faction.WARM : Faction.COOL
        const outcome = winner === null ? 'draw' : winner === variantFaction ? 'win' : 'loss'
        const stats = variantStats()
        rows.push({ seed, side, winner, outcome, steps: result.steps, ok: result.ok, variantStats: stats })
    }
    if (seeds.length <= 40 || (seed - startSeed + 1) % 25 === 0) {
        const done = (seed - startSeed + 1) * 2
        process.stdout.write(`  seed ${seed} (${done}/${seeds.length * 2}) ${((Date.now() - started) / 1000).toFixed(1)}s\n`)
    }
}
const merged = mergeSwingRows(rows)
const tally = merged.total
const decided = tally.wins + tally.losses
const rate = decided > 0 ? tally.wins / decided : 0.5
const z = decided > 0 ? (rate - 0.5) / Math.sqrt(0.25 / decided) : 0
const p = twoSidedP(z)
const ci = wilson(tally.wins, decided)
const fires = merged.fires
const candidateHits = Object.entries(fires.rules)
    .filter(([key]) => expectedKeys.has(key))
    .filter(([key]) => !fastRuleBase.has(key) || explicitKeys.has(key))
    .reduce((sum, [, value]) => sum + value, 0)
    + Object.entries(fires.thresholds)
        .filter(([key]) => expectedKeys.has(key))
        .reduce((sum, [, value]) => sum + value, 0)
const hasPatchContent = patch.rules.length > 0 || Object.keys(patch.experiments ?? {}).length > 0
const verdict = arenaVerdict({
    decided, failures: merged.failures, hasPatchContent, calibrate,
    candidateHits, winRate: rate, pValue: p,
})
const elapsedMs = Date.now() - started
const report = {
    schema: 'tactical-p5-arena/v1',
    phase: 'P5a',
    label: label || patch.id,
    patchId: patch.id,
    pool,
    seeds: { from: seeds[0], to: seeds.at(-1), count: seeds.length },
    games: seeds.length * 2,
    fast: true,
    elapsedMs,
    msPerGame: elapsedMs / (seeds.length * 2),
    tally,
    decided,
    draws: tally.draws,
    failures: merged.failures,
    winRate: rate,
    wilson: ci,
    z,
    p,
    elo: eloOf(rate),
    divergence: merged.divergence,
    divergedSeeds: merged.diverged,
    candidateHits,
    avgSteps: merged.stepsSum / Math.max(1, rows.length),
    verdict: verdict.kind,
    verdictText: verdict.text,
    fires,
    rows,
}
console.log(`\n补丁 ${patch.id}${label ? ` ［${label}］` : ''} 种子 ${seeds[0]}..${seeds.at(-1)}，${seeds.length * 2} 局，` +
    `耗时 ${(elapsedMs / 1000).toFixed(1)}s（${(elapsedMs / Math.max(1, seeds.length * 2) / 1000).toFixed(2)}s/局）`)
console.log(`结果 ${tally.wins}胜 ${tally.losses}负 ${tally.draws}平；胜率 ${(rate * 100).toFixed(1)}% ` +
    `95%CI [${(ci.low * 100).toFixed(1)}%, ${(ci.high * 100).toFixed(1)}%] z=${z.toFixed(2)} p=${p.toFixed(3)} Elo=${eloOf(rate) >= 0 ? '+' : ''}${eloOf(rate).toFixed(0)}`)
console.log(`分叉 ${merged.diverged}/${seeds.length} = ${(merged.divergence * 100).toFixed(1)}%；命中 ${candidateHits}；失败 ${merged.failures}`)
console.log(`判定：${verdict.kind} — ${verdict.text}`)
if (outPath) {
    const abs = resolve(outPath)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, JSON.stringify(report, null, 2))
    console.log(`写入 ${abs}`)
}
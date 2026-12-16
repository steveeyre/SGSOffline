/**
 * P5a 并行封装：把种子切片后并发跑 `_tactical-p5-arena.ts`，再按 arena-stats 同口径合并。
 * 单进程 10 种子约 38 秒；400 局级筛选需要并行，合并结果必须与单进程一致。
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { readFileSync as readText } from 'node:fs'
import type { PatchBank, PatchSet } from '../../src/engine/ai-variant'
import { arenaVerdict } from './arena-verdict'
import { eloOf, mergeSwingRows, twoSidedP, wilson } from './arena-stats'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`))
    if (!hit) return fallback
    if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
    const i = process.argv.indexOf(hit)
    return process.argv[i + 1] ?? fallback
}
const games = Number(arg('games', '100'))
const startSeed = Number(arg('start-seed', '1000'))
const skipSeeds = new Set(arg('skip-seeds', '').split(',').filter((s) => s.trim() !== '').map(Number).filter(Number.isFinite))
const jobs = Math.max(1, Number(arg('jobs', '4')))
const patchPath = arg('patch', '')
const label = arg('label', '')
const outPath = arg('out', '')
const pool = arg('pool', 'brawl')
const baseExperiments = arg('base-experiments', '')
const maxSteps = arg('max-steps', '20000')
const calibrate = process.argv.includes('--calibrate')
const cwd = process.cwd()

const seedList = Array.from({ length: games }, (_, i) => startSeed + i).filter((s) => !skipSeeds.has(s))
const perPart = Math.floor(seedList.length / jobs)
const remainder = seedList.length % jobs
const parts: Array<{ index: number; seeds: number[] }> = []
let cursor = 0
for (let i = 0; i < jobs; i++) {
    const count = perPart + (i < remainder ? 1 : 0)
    if (count <= 0) continue
    parts.push({ index: i, seeds: seedList.slice(cursor, cursor + count) })
    cursor += count
}
const root = outPath ? resolve(outPath).replace(/\.json$/i, '') + '-parts' : join(cwd, '.batch', `p5a-${Date.now()}`)
mkdirSync(root, { recursive: true })
console.log(`P5a 并行竞技场：${seedList.length} 种子 ${jobs} 片 ${parts.map((p) => `${p.seeds[0]}+${p.seeds.length}`).join('，')}`)

async function main(): Promise<void> {
    const results = await Promise.all(parts.map((part) => new Promise<{ part: typeof part; errors: string[] }>((done) => {
    const reportPath = join(root, `part-${part.index}.json`)
    const args = [
        'scripts/run-engine-checks.mjs', 'checks/engine/_tactical-p5-arena.ts',
        `--seeds=${part.seeds.join(',')}`, `--pool=${pool}`,
        `--label=${label || 'part'}-${part.index}`, `--out=${reportPath}`, `--max-steps=${maxSteps}`,
    ]
    if (patchPath) args.push(`--patch=${resolve(patchPath)}`)
    if (baseExperiments) args.push(`--base-experiments=${baseExperiments}`)
    if (calibrate) args.push('--calibrate')
    const child = spawn(process.execPath, args, {
        cwd,
        env: { ...process.env, SGS_BUNDLE_SUFFIX: `p5a-${part.index}` },
        // 子进程大量 console.warn 会填满 stdout 管道造成死锁；只收 stderr 用于报错。
        stdio: ['ignore', 'ignore', 'pipe'],
    })
    let errors = ''
    child.stderr.on('data', (chunk: Buffer) => { errors = (errors + chunk.toString()).slice(-4000) })
    child.on('close', (code) => done({ part, errors: code === 0 ? [] : [`exit ${code}: ${errors}`] }))
})))
for (const r of results) {
    if (r.errors.length) {
        console.error(`分片 ${r.part.index} 失败：${r.errors.join('\n')}`)
        process.exit(1)
    }
}

const partReports = parts.map((part) => JSON.parse(readText(join(root, `part-${part.index}.json`), 'utf8')))
const rows = partReports.flatMap((r) => r.rows)
const merged = mergeSwingRows(rows)
const tally = merged.total
const decided = tally.wins + tally.losses
const rate = decided > 0 ? tally.wins / decided : 0.5
const z = decided > 0 ? (rate - 0.5) / Math.sqrt(0.25 / decided) : 0
const p = twoSidedP(z)
const ci = wilson(tally.wins, decided)
const candidateHits = partReports.reduce((sum, r) => sum + (r.candidateHits ?? 0), 0)
let hasPatchContent = false
if (patchPath) {
    const raw = JSON.parse(readFileSync(resolve(patchPath), 'utf8')) as PatchSet | PatchBank
    const patch = 'rules' in raw ? raw as PatchSet : (raw.warm ?? raw.cool ?? { id: 'empty', rules: [] }) as PatchSet
    hasPatchContent = patch.rules.length > 0 || Object.keys(patch.experiments ?? {}).length > 0
}
const verdict = arenaVerdict({
    decided, failures: merged.failures, hasPatchContent, calibrate,
    candidateHits, winRate: rate, pValue: p,
})
const elapsedMs = partReports.reduce((max, r) => Math.max(max, r.elapsedMs ?? 0), 0)
const report = {
    schema: 'tactical-p5-arena-parallel/v1',
    phase: 'P5a',
    label: label || partReports[0].patchId,
    patchId: partReports[0].patchId,
    pool,
    jobs,
    seeds: { from: seedList[0], to: seedList.at(-1), count: seedList.length },
    games: seedList.length * 2,
    skippedSeeds: [...skipSeeds],
    tally, decided, draws: tally.draws, failures: merged.failures,
    winRate: rate, wilson: ci, z, p, elo: eloOf(rate),
    divergence: merged.divergence, divergedSeeds: merged.diverged,
    candidateHits,
    avgSteps: merged.stepsSum / Math.max(1, rows.length),
    wallMs: elapsedMs,
    verdict: verdict.kind, verdictText: verdict.text,
    parts: parts.map((part) => ({ seeds: part.seeds })),
    rows,
}
console.log(`\n结果 ${tally.wins}胜 ${tally.losses}负 ${tally.draws}平；胜率 ${(rate * 100).toFixed(1)}% ` +
    `95%CI [${(ci.low * 100).toFixed(1)}%, ${(ci.high * 100).toFixed(1)}%] z=${z.toFixed(2)} p=${p.toFixed(3)} Elo=${eloOf(rate) >= 0 ? '+' : ''}${eloOf(rate).toFixed(0)}`)
console.log(`分叉 ${merged.diverged}/${seedList.length} = ${(merged.divergence * 100).toFixed(1)}%；命中 ${candidateHits}；失败 ${merged.failures}`)
console.log(`判定：${verdict.kind} — ${verdict.text}（单进程耗时约 ${(elapsedMs / 1000).toFixed(1)}s，${jobs} 路并行）`)
if (outPath) {
    const abs = resolve(outPath)
    mkdirSync(resolve(abs, '..'), { recursive: true })
    writeFileSync(abs, JSON.stringify(report, null, 2))
    console.log(`写入 ${abs}`)
}
}
main().catch((err) => { console.error(err); process.exit(1) })
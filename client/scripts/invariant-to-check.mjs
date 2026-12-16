#!/usr/bin/env node
/**
 * 把批量自对弈抓到的运行时 invariant 违例（failing.jsonl 里的 InvariantViolationError）
 * 自动转成最小回放 checks 用例：只重放到违例发生的步数（maxSteps = step + 1），
 * 修复前会在这里抛出同一条 invariant，修复后应干净通过。
 *
 * 用法：
 *   node scripts/invariant-to-check.mjs --batch=.batch/bug-xxxx [--out=checks/engine/_checks-invariant-replay.ts]
 *   node scripts/invariant-to-check.mjs --batch=... --seed=2011
 *
 * 只采集 kind=error 且 error.message 含 `[invariant:<name>] seed=<n> step=<n>` 的记录；
 * 同一 seed+invariant 去重。生成后直接跑：
 *   node scripts/run-engine-checks.mjs checks/engine/_checks-invariant-replay.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const readArg = (name, fallback) => {
    const eq = argv.find((a) => a.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--')) return argv[at + 1]
    return fallback
}
const batch = readArg('batch')
if (!batch) {
    console.error('用法：node scripts/invariant-to-check.mjs --batch=.batch/bug-xxxx [--seed=2011] [--out=checks/engine/_checks-invariant-replay.ts]')
    process.exit(2)
}
const batchDir = isAbsolute(batch) ? batch : resolve(clientDir, batch)
const failingPath = join(batchDir, 'failing.jsonl')
if (!existsSync(failingPath)) {
    console.error(`找不到 ${failingPath}`)
    process.exit(2)
}
const seedFilter = readArg('seed')
const seedsArg = readArg('seeds')
const seedSet = seedsArg ? new Set(seedsArg.split(',').map((s) => s.trim()).filter(Boolean)) : undefined
const outArg = readArg('out', 'checks/engine/_checks-invariant-replay.ts')
const outPath = isAbsolute(outArg) ? outArg : resolve(clientDir, outArg)

const INVARIANT_RE = /\[invariant:([a-z0-9-]+)\]\s+seed=(\d+)\s+step=(\d+)/
const cases = []
const seen = new Set()
for (const line of readFileSync(failingPath, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    let row
    try { row = JSON.parse(line) } catch { continue }
    const message = String(row?.error?.message ?? row?.thrown?.message ?? '')
    const name = String(row?.error?.name ?? row?.thrown?.name ?? '')
    if (row?.kind !== 'error' && !name.includes('InvariantViolation')) continue
    const m = INVARIANT_RE.exec(message)
    if (!m) continue
    const [full, invariant, seedStr, stepStr] = m
    const seed = Number(seedStr)
    const step = Number(stepStr)
    if (seedFilter !== undefined && String(seed) !== String(seedFilter)) continue
    if (seedSet && !seedSet.has(String(seed))) continue
    const key = `${seed}:${invariant}:${step}`
    if (seen.has(key)) continue
    seen.add(key)
    cases.push({
        seed,
        invariant,
        step,
        humanFaction: row.humanFaction ?? 'warm',
        pool: row.pool ?? 'brawl',
        fast: row.fast !== false,
        message: full + message.slice(m.index + full.length),
    })
}
if (cases.length === 0) {
    console.error('failing.jsonl 里没有带 [invariant:...] seed= step= 的错误记录')
    process.exit(1)
}
cases.sort((a, b) => a.seed - b.seed || a.step - b.step || a.invariant.localeCompare(b.invariant))

const header = `/**
 * 自动生成：运行时 invariant 违例最小回放（由 scripts/invariant-to-check.mjs 生成，勿手改本清单）。
 * 来源批次：${batchDir.replace(/\\/g, '/')}
 * 每条只重放到违例发生的步数（maxSteps = step + 1），修复前会抛同一条 invariant，修复后应通过。
 */
import { Faction } from 'sgsoffline-shared'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { InvariantViolationError, setInvariantMonitorEnabled } from '../../src/engine/invariant-monitor'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { check, finishChecks } from '../harness'

console.log('[运行时 invariant 违例最小回放]')

const CASES = [
${cases.map((c) => `    { seed: ${c.seed}, invariant: '${c.invariant}', step: ${c.step}, humanFaction: '${c.humanFaction}', pool: '${c.pool}', fast: ${c.fast} }, // ${c.message.replace(/'/g, "\\\\'")}`).join('\n')}
] as const

setInvariantMonitorEnabled(true)
try {
    for (const c of CASES) {
        if (c.fast) {
            const experiments = { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false }
            loadPatchBank({
                warm: { id: 'batch-fast', rules: [], experiments },
                cool: { id: 'batch-fast', rules: [], experiments },
            })
        }
        let thrown: unknown
        let completed = false
        try {
            runSelfPlayGame(c.seed, c.humanFaction as Faction, {
                maxSteps: c.step + 1,
                poolVersion: c.pool as 'classic2013' | 'balance' | 'balance_ext' | 'brawl',
            })
            completed = true
        } catch (error) {
            thrown = error
        }
        const ok = completed && !(thrown instanceof InvariantViolationError)
        check(\`invariant 回放：seed=\${c.seed} step=\${c.step} 不再触发 \${c.invariant}\`, ok,
            thrown instanceof Error ? thrown.message : String(thrown ?? 'completed'))
    }
} finally {
    setInvariantMonitorEnabled(false)
}

finishChecks('运行时 invariant 违例最小回放')
`
writeFileSync(outPath, header, 'utf8')
console.log(`已生成 ${outPath}（${cases.length} 条 invariant 回放）`)
for (const c of cases) console.log(`  - seed=${c.seed} step=${c.step} ${c.invariant} [${c.humanFaction}/${c.pool}${c.fast ? '/fast' : ''}]`)
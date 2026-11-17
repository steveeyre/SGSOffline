#!/usr/bin/env node
/**
 * 批量自对弈调度器：逐局 spawn _batch-game，带超时与隔离，产出 summary。
 *
 *   npm run batch:bug -- --from=2000 --count=200
 *   npm run batch:strength -- --from=3000 --count=12
 *
 * 产物：summary.txt / summary.json / games.jsonl / failing.jsonl / repro-<seed>.json
 */
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const entry = join(clientDir, 'checks', 'engine', '_batch-game.ts')
const bundle = join(clientDir, 'node_modules', '.cache', '_batch-game.batch.cjs')
const VALUE_KEYS = new Set([
    'profile', 'from', 'count', 'seeds', 'pool', 'faction', 'max-steps',
    'timeout', 'out', 'repeat', 'allow-rejected', 'repro',
])
const BOOLEAN_FLAGS = new Set(['fast', 'search', 'help'])
const POOLS = new Set(['classic2013', 'balance', 'balance_ext', 'brawl'])
const MISTAKE_KINDS = [
    'missed-kill', 'focus-drift', 'landlord-passive',
    'wasted-negate', 'missed-critical-negate', 'dodge-decline-lethal',
]

function usage() {
    return [
        '批量自对弈',
        '',
        '用法：',
        '  npm run batch:bug -- --from=2000 --count=200',
        '  npm run batch:strength -- --from=3000 --count=4',
        '',
        '参数：',
        '  --from=N           起始种子（默认 1000）',
        '  --count=N          种子数（bug 默认 50，strength 默认 4）',
        '  --seeds=1,2,3      指定种子列表，优先于 --from/--count',
        '  --pool=V           classic2013（默认）/ balance / balance_ext / brawl',
        '  --faction=M        alternate（默认）/ warm / cool',
        '  --timeout=S        单局超时秒数（bug 默认 30，strength 默认 900）',
        '  --max-steps=N      单局最大步数（默认 60000）',
        '  --repeat=N         每个种子重复 N 次，用于确定性校验（默认 1）',
        '  --out=DIR          产物目录（默认 .batch/<profile>-<时间>）',
        '  --allow-rejected=N 允许的拒绝动作总数（默认 0，超过则退出码 1）',
        '  --repro=N          为前 N 个问题写 repro-<seed>.json（默认 bug 5 / strength 3）',
        '  --fast             强制关闭搜索（bug 档默认）',
        '  --search           强制开启搜索（strength 档默认）',
        '  --help             显示本帮助',
        '',
        '判定：',
        '  退出码 0 仅当没有卡死、异常、超时、崩溃、协议错误、确定性差异，',
        '  且拒绝动作数不超过 --allow-rejected。',
    ].join('\n')
}

function parseArgs(argv) {
    const values = {}
    const flags = new Set()
    for (let i = 0; i < argv.length; i++) {
        const token = argv[i]
        if (!token.startsWith('--')) throw new Error(`未知参数：${token}`)
        const body = token.slice(2)
        const eq = body.indexOf('=')
        if (eq >= 0) {
            values[body.slice(0, eq)] = body.slice(eq + 1)
            continue
        }
        if (BOOLEAN_FLAGS.has(body)) {
            flags.add(body)
            continue
        }
        if (!VALUE_KEYS.has(body)) throw new Error(`未知参数：${token}`)
        const next = argv[++i]
        if (next === undefined || next.startsWith('--')) throw new Error(`${token} 缺少取值`)
        values[body] = next
    }
    return { values, flags }
}

function integer(name, fallback) {
    const raw = values[name]
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value < 0) throw new Error(`--${name} 需为非负整数`)
    return value
}

function positive(name, fallback) {
    const value = integer(name, fallback)
    if (value <= 0) throw new Error(`--${name} 需为正整数`)
    return value
}

let parsed
try {
    parsed = parseArgs(process.argv.slice(2))
} catch (error) {
    console.error(`参数错误：${error.message}\n\n${usage()}`)
    process.exit(2)
}
const { values, flags } = parsed
if (flags.has('help')) {
    console.log(usage())
    process.exit(0)
}

const profile = values.profile ?? (flags.has('search') ? 'strength' : 'bug')
if (profile !== 'bug' && profile !== 'strength') throw new Error('--profile 只能是 bug 或 strength')
let fast = profile === 'bug'
if (flags.has('fast')) fast = true
if (flags.has('search')) fast = false

const from = integer('from', 1000)
const count = positive('count', profile === 'bug' ? 50 : 4)
const pool = values.pool ?? 'classic2013'
if (!POOLS.has(pool)) throw new Error(`未知武将池：${pool}`)
const factionMode = values.faction ?? 'alternate'
if (!['alternate', 'warm', 'cool'].includes(factionMode)) throw new Error('--faction 只能是 alternate / warm / cool')
const timeoutSec = positive('timeout', profile === 'bug' ? 30 : 900)
const maxSteps = positive('max-steps', 60000)
const repeat = positive('repeat', 1)
const allowRejected = integer('allow-rejected', 0)
const reproCount = integer('repro', profile === 'bug' ? 5 : 3)

let seeds
if (values.seeds !== undefined) {
    if (values.seeds.trim() === '') throw new Error('--seeds 不能为空')
    seeds = values.seeds.split(',').map((raw) => Number(raw.trim()))
    if (seeds.length === 0 || seeds.some((seed) => !Number.isInteger(seed) || seed < 0)) {
        throw new Error('--seeds 需为逗号分隔的非负整数')
    }
} else {
    seeds = Array.from({ length: count }, (_, index) => from + index)
}
if (seeds.length > 5000) throw new Error('单批种子过多（上限 5000）')

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-')
const outDir = resolve(process.cwd(), values.out ?? join('.batch', `${profile}-${stamp}`))
mkdirSync(outDir, { recursive: true })
const gamesPath = join(outDir, 'games.jsonl')
const failingPath = join(outDir, 'failing.jsonl')
const summaryPath = join(outDir, 'summary.txt')
const summaryJsonPath = join(outDir, 'summary.json')
writeFileSync(gamesPath, '')
writeFileSync(failingPath, '')

mkdirSync(dirname(bundle), { recursive: true })
await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    loader: { '.css': 'empty' },
    outfile: bundle,
    logLevel: 'warning',
})

const tasks = []
seeds.forEach((seed, index) => {
    const faction = factionMode === 'alternate'
        ? (index % 2 === 0 ? 'warm' : 'cool')
        : factionMode
    for (let run = 0; run < repeat; run++) tasks.push({ seed, faction, repeat: run, index })
})

const quiet = profile === 'bug' && tasks.length > 30
const records = []

function tailLines(text, limit) {
    if (!text) return []
    const lines = String(text).trimEnd().split(/\r?\n/)
    return lines.slice(-limit)
}

function parseRecord(stdout) {
    if (!stdout) return null
    const lines = stdout.trimEnd().split(/\r?\n/)
    for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim()
        if (!line.startsWith('{') || !line.endsWith('}')) continue
        try {
            return JSON.parse(line)
        } catch {
            // 继续找上一行
        }
    }
    return null
}

function findingKind(entry) {
    if (entry.kind === 'timeout') return 'timeout'
    if (entry.kind === 'crash') return 'crash'
    if (entry.kind === 'protocol') return 'protocol'
    if (entry.error) return 'error'
    if (!entry.ok) return 'stuck'
    if (entry.exitCode !== 0) return 'protocol'
    return null
}

function errorSignature(entry, kind) {
    if (kind === 'error') {
        const name = entry.error?.name ?? 'Error'
        const message = String(entry.error?.message ?? '')
            .replace(/seed\s*\d+/gi, 'seed #')
            .slice(0, 160)
        const frame = (entry.error?.stack ?? []).find((line) => /^\s*at /.test(line))
        return `${name}: ${message}${frame ? ` @ ${frame.trim().slice(0, 140)}` : ''}`
    }
    if (kind === 'stuck') {
        const final = entry.final
        const pending = String(final?.pending ?? 'none').split(/[\s@]/)[0]
        return `stuck phase=${final?.phase ?? '?'} turn=${final?.turnPhase ?? '?'} pending=${pending}`
    }
    if (kind === 'timeout') return `timeout > ${timeoutSec}s`
    if (kind === 'crash') {
        const message = entry.stderrTail?.[0] ?? entry.spawnError ?? '进程异常退出'
        return `crash exit=${entry.exitCode ?? '-'} ${String(message).slice(0, 160)}`
    }
    if (entry.seedMismatch) return `protocol seed-mismatch expected=${entry.seed} got=${entry.recordSeed}`
    return `protocol ${(entry.stderrTail?.[0] ?? 'stdout 不是合法 JSON').slice(0, 160)}`
}

function p95(values) {
    if (values.length === 0) return 0
    const sorted = [...values].sort((a, b) => a - b)
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
}

function commandPath(path) {
    return String(path).replace(/\\/g, '/')
}


const failureMap = new Map()
const rejectMap = new Map()
const mistakeSamples = []
const mistakeMap = new Map(MISTAKE_KINDS.map((kind) => [kind, 0]))
const determinismGroups = new Map()
const reproPaths = new Map()
const reproTargets = []
const reproQueued = new Set()

for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i]
    const timeoutMs = timeoutSec * 1000
    const args = [
        bundle,
        `--seed=${task.seed}`,
        `--pool=${pool}`,
        `--faction=${task.faction}`,
        `--max-steps=${maxSteps}`,
    ]
    if (fast) args.push('--fast')

    if (!quiet || i === 0 || i === tasks.length - 1 || (i + 1) % 10 === 0) {
        process.stdout.write(`[${i + 1}/${tasks.length}] seed=${task.seed} faction=${task.faction}\n`)
    }

    const startedAt = Date.now()
    let proc
    try {
        proc = spawnSync(process.execPath, args, {
            cwd: clientDir,
            encoding: 'utf8',
            timeout: timeoutMs,
            killSignal: 'SIGTERM',
            maxBuffer: 32 * 1024 * 1024,
            windowsHide: true,
        })
    } catch (error) {
        proc = { status: null, signal: null, stdout: '', stderr: String(error?.stack ?? error), error }
    }
    const wallMs = Date.now() - startedAt
    const record = parseRecord(proc.stdout)
    const timedOut = proc.error?.code === 'ETIMEDOUT' ||
        (proc.signal === 'SIGTERM' && wallMs >= timeoutMs - 2000)

    let entry
    if (record) {
        entry = {
            ...record,
            profile,
            repeat: task.repeat,
            wallMs,
            exitCode: proc.status,
            signal: proc.signal ?? null,
            seedMismatch: record.seed !== task.seed,
            recordSeed: record.seed,
        }
        if (timedOut) entry.kind = 'timeout'
    } else {
        entry = {
            schema: 1,
            profile,
            seed: task.seed,
            recordSeed: null,
            humanFaction: task.faction,
            pool,
            fast,
            repeat: task.repeat,
            ok: false,
            kind: timedOut ? 'timeout' : (proc.status === null ? 'crash' : 'protocol'),
            winner: null,
            steps: 0,
            rounds: 0,
            decisions: 0,
            rejected: [],
            mistakes: Object.fromEntries(MISTAKE_KINDS.map((kind) => [kind, 0])),
            mistakeSamples: [],
            search: { decisions: 0, evaluated: 0, samples: 0, totalElapsedMs: 0, totalCloneMs: 0, maxElapsedMs: 0, tiers: {} },
            elapsedMs: wallMs,
            hash: '',
            error: null,
            final: null,
            wallMs,
            exitCode: proc.status,
            signal: proc.signal ?? null,
            stderrTail: tailLines(proc.stderr, 30),
            stdoutTail: tailLines(proc.stdout, 10),
            spawnError: proc.error ? String(proc.error.message ?? proc.error) : undefined,
        }
    }

    const kind = findingKind(entry)
    const rejects = Array.isArray(entry.rejected) ? entry.rejected : []
    const isFailing = !!kind || rejects.length > 0
    records.push(entry)
    appendFileSync(gamesPath, `${JSON.stringify(entry)}\n`)
    if (isFailing) appendFileSync(failingPath, `${JSON.stringify(entry)}\n`)

    if (kind) {
        const signature = errorSignature(entry, kind)
        const group = failureMap.get(signature) ?? { kind, signature, count: 0, seeds: [], sample: entry }
        group.count++
        if (group.seeds.length < 30) group.seeds.push(entry.seed)
        failureMap.set(signature, group)
        const detail = kind === 'stuck'
            ? `pending=${entry.final?.pending ?? 'none'}`
            : kind === 'timeout'
                ? `>${timeoutSec}s`
                : (entry.error?.message ?? entry.stderrTail?.[0] ?? '')
        process.stdout.write(`[FAIL] seed=${entry.seed} ${kind}${detail ? ` ${String(detail).slice(0, 160)}` : ''}\n`)
        if (reproTargets.length < reproCount && entry.final && !reproQueued.has(entry.seed)) {
            reproQueued.add(entry.seed)
            reproTargets.push(entry)
        }
    } else if (rejects.length > 0) {
        process.stdout.write(`[REJECT] seed=${entry.seed} ${rejects.length} 次：${rejects[0].action}：${rejects[0].reason}\n`)
        if (reproTargets.length < reproCount && entry.final && !reproQueued.has(entry.seed)) {
            reproQueued.add(entry.seed)
            reproTargets.push(entry)
        }
    }

    for (const reject of rejects) {
        const signature = `${reject.action}：${String(reject.reason).slice(0, 240)}`
        const group = rejectMap.get(signature) ?? { signature, count: 0, seeds: [] }
        group.count++
        if (group.seeds.length < 20) group.seeds.push(entry.seed)
        rejectMap.set(signature, group)
    }

    for (const kindName of MISTAKE_KINDS) {
        mistakeMap.set(kindName, (mistakeMap.get(kindName) ?? 0) + (entry.mistakes?.[kindName] ?? 0))
    }
    for (const sample of entry.mistakeSamples ?? []) {
        if (mistakeSamples.length >= 30) break
        mistakeSamples.push({ ...sample, seed: sample.seed ?? entry.seed })
    }

    const groupKey = `${entry.seed}:${entry.faction ?? entry.humanFaction}`
    const group = determinismGroups.get(groupKey) ?? []
    group.push(entry)
    determinismGroups.set(groupKey, group)
}

function reproPathOf(entry) {
    if (reproPaths.has(entry.seed)) return reproPaths.get(entry.seed)
    return join(outDir, `repro-${entry.seed}.json`)
}

for (const entry of reproTargets) {
    const path = join(outDir, `repro-${entry.seed}.json`)
    writeFileSync(path, `${JSON.stringify(entry, null, 2)}\n`, 'utf8')
    reproPaths.set(entry.seed, path)
}

const completed = records.filter((entry) => !findingKind(entry))
const findings = records.filter((entry) => !!findingKind(entry))
const byKind = (kind) => findings.filter((entry) => findingKind(entry) === kind)
const rejects = records.reduce((sum, entry) => sum + (entry.rejected?.length ?? 0), 0)
const gamesWithRejected = records.filter((entry) => (entry.rejected?.length ?? 0) > 0).length
const winnerCounts = { warm: 0, cool: 0, draw: 0 }
for (const entry of completed) {
    if (entry.winner === 'warm' || entry.winner === 'WARM') winnerCounts.warm++
    else if (entry.winner === 'cool' || entry.winner === 'COOL') winnerCounts.cool++
    else winnerCounts.draw++
}
const steps = completed.map((entry) => entry.steps).filter((value) => Number.isFinite(value))
const walls = records.map((entry) => entry.wallMs ?? entry.elapsedMs ?? 0)
const slowest = [...records].sort((a, b) => (b.wallMs ?? 0) - (a.wallMs ?? 0)).slice(0, 3)
const searchTotals = records.reduce((total, entry) => {
    const search = entry.search ?? {}
    total.decisions += search.decisions ?? 0
    total.evaluated += search.evaluated ?? 0
    total.samples += search.samples ?? 0
    total.swaps += search.swaps ?? 0
    total.repSearches += search.repSearches ?? 0
    total.marginSum += search.marginSum ?? 0
    total.elapsedMs += search.totalElapsedMs ?? 0
    total.maxElapsedMs = Math.max(total.maxElapsedMs, search.maxElapsedMs ?? 0)
    for (const [tier, count] of Object.entries(search.tiers ?? {})) {
        total.tiers[tier] = (total.tiers[tier] ?? 0) + Number(count)
    }
    for (const [tier, count] of Object.entries(search.swapTiers ?? {})) {
        total.swapTiers[tier] = (total.swapTiers[tier] ?? 0) + Number(count)
    }
    return total
}, {
    decisions: 0, evaluated: 0, samples: 0, swaps: 0, repSearches: 0, marginSum: 0,
    elapsedMs: 0, maxElapsedMs: 0, tiers: {}, swapTiers: {},
})

const determinism = { checked: 0, mismatches: [] }
for (const [key, group] of determinismGroups) {
    if (group.length < 2) continue
    determinism.checked++
    const hashes = group.map((entry) => entry.hash)
    const outcomes = group.map((entry) => `${entry.ok}:${entry.winner ?? '-'}:${entry.steps}`)
    if (new Set(hashes).size > 1 || new Set(outcomes).size > 1) {
        determinism.mismatches.push({ key, hashes, outcomes })
    }
}

const failures = [...failureMap.values()].sort((a, b) => b.count - a.count)
const rejectGroups = [...rejectMap.values()].sort((a, b) => b.count - a.count)
const mistakeList = MISTAKE_KINDS.map((kindName) => ({ kind: kindName, count: mistakeMap.get(kindName) ?? 0 }))
const hardFailures = findings.length + determinism.mismatches.length
const rejectedOver = rejects > allowRejected

const next = []
for (const failure of failures.slice(0, 3)) {
    const seed = failure.seeds[0]
    next.push(`复现 ${failure.kind}：npm run repro -- --seed=${seed} --pool=${pool}${fast ? ' --fast' : ''} --dump=${commandPath(join(outDir, `repro-${seed}.json`))}`)
}
if (rejectGroups.length > 0) {
    next.push(`修复拒绝动作：${rejectGroups[0].signature}`)
}
if (determinism.mismatches.length > 0) {
    next.push(`确定性差异：用 --repeat=2 复跑 ${determinism.mismatches[0].key}`)
}
if (hardFailures === 0 && rejects <= allowRejected) {
    if (profile === 'bug') {
        next.push(`本轮干净：换新种子段继续扩大，npm run batch:bug -- --from=${seeds[seeds.length - 1] + 1} --count=200`)
    } else {
        next.push('选一类失误只做一个补丁，再用 npm run check:swing -- --patch=patch.json --games 20 --out=.batch/swing 做成对 A/B')
        next.push('只有胜率提升且 npm run check:regression 不漂移才保留补丁')
    }
}

const summary = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    profile,
    fast,
    pool,
    factionMode,
    timeoutSec,
    maxSteps,
    repeat,
    allowRejected,
    outDir,
    seeds,
    totals: {
        games: records.length,
        completed: completed.length,
        stuck: byKind('stuck').length,
        errors: byKind('error').length,
        timeouts: byKind('timeout').length,
        crashes: byKind('crash').length,
        protocol: byKind('protocol').length,
        rejected: rejects,
        gamesWithRejected,
        determinismChecked: determinism.checked,
        determinismMismatches: determinism.mismatches.length,
    },
    winners: winnerCounts,
    steps: {
        avg: steps.length ? Math.round(steps.reduce((sum, value) => sum + value, 0) / steps.length) : 0,
        p95: p95(steps),
        max: steps.length ? Math.max(...steps) : 0,
    },
    wallMs: {
        total: walls.reduce((sum, value) => sum + value, 0),
        avg: walls.length ? Math.round(walls.reduce((sum, value) => sum + value, 0) / walls.length) : 0,
        slowest: slowest.map((entry) => ({ seed: entry.seed, wallMs: entry.wallMs })),
    },
    search: searchTotals,
    mistakes: Object.fromEntries(mistakeList.map((item) => [item.kind, item.count])),
    mistakeSamples,
    failures: failures.map((failure) => ({
        kind: failure.kind,
        signature: failure.signature,
        count: failure.count,
        seeds: failure.seeds,
    })),
    rejects: rejectGroups.map((group) => ({
        signature: group.signature,
        count: group.count,
        seeds: group.seeds,
    })),
    determinism,
    next,
}

const lines = []
lines.push(`批量自对弈 · ${profile}`)
lines.push(`批次：${outDir}`)
lines.push(`种子：${seeds.length === 1 ? seeds[0] : `${seeds[0]}..${seeds[seeds.length - 1]}`}（${seeds.length}）×${repeat}，池 ${pool}，搜索 ${fast ? 'off' : 'full'}，超时 ${timeoutSec}s，拒绝预算 ${allowRejected}`)
lines.push(`结果：完成 ${completed.length} / 卡死 ${byKind('stuck').length} / 异常 ${byKind('error').length} / 超时 ${byKind('timeout').length} / 崩溃 ${byKind('crash').length} / 协议 ${byKind('protocol').length}`)
lines.push(`拒绝：${rejects} 次（${gamesWithRejected} 局）`)
lines.push(`胜方：warm ${winnerCounts.warm} / cool ${winnerCounts.cool} / 平 ${winnerCounts.draw}；步数 平均 ${summary.steps.avg} / p95 ${summary.steps.p95} / 最长 ${summary.steps.max}`)
lines.push(`耗时：总计 ${(summary.wallMs.total / 1000).toFixed(1)}s，平均 ${(summary.wallMs.avg / 1000).toFixed(1)}s，最慢 ${slowest.map((entry) => `seed=${entry.seed} ${((entry.wallMs ?? 0) / 1000).toFixed(1)}s`).join('，')}`)
lines.push(`确定性：${determinism.checked === 0 ? '未校验（--repeat=1）' : `${determinism.checked} 组，差异 ${determinism.mismatches.length}`}`)
if (profile === 'strength' || searchTotals.decisions > 0) {
    const avgSearch = searchTotals.decisions ? Math.round(searchTotals.elapsedMs / searchTotals.decisions) : 0
    const swapRate = searchTotals.decisions
        ? Math.round(searchTotals.swaps / searchTotals.decisions * 1000) / 10
        : 0
    const avgReps = searchTotals.decisions
        ? Math.round(searchTotals.repSearches / searchTotals.decisions * 10) / 10
        : 0
    const avgMargin = searchTotals.decisions
        ? Math.round(searchTotals.marginSum / searchTotals.decisions * 10) / 10
        : 0
    lines.push(`搜索：决策 ${searchTotals.decisions}，评估 ${searchTotals.evaluated}，采样 ${searchTotals.samples}，平均 ${avgSearch}ms，最大 ${searchTotals.maxElapsedMs}ms，档位 ${JSON.stringify(searchTotals.tiers)}`)
    lines.push(`搜索改写：${searchTotals.swaps} 次（${swapRate}%），每决策代表 ${avgReps} 条，平均分差 ${avgMargin}，按档位 ${JSON.stringify(searchTotals.swapTiers)}`)
}
if (profile === 'strength') {
    const mistakeText = mistakeList.filter((item) => item.count > 0).map((item) => `${item.kind} ${item.count}`).join('，')
    lines.push(`失误：${mistakeText || '无'}`)
}

if (failures.length > 0) {
    lines.push('--- 失败签名（最多 8）---')
    for (const failure of failures.slice(0, 8)) {
        lines.push(`[${failure.kind} ×${failure.count}] seeds=${failure.seeds.slice(0, 12).join(',')} | ${failure.signature}`)
    }
}
if (rejectGroups.length > 0) {
    lines.push('--- 拒绝样本（最多 8）---')
    for (const group of rejectGroups.slice(0, 8)) {
        lines.push(`[${group.count}] ${group.signature} | seeds=${group.seeds.slice(0, 12).join(',')}`)
    }
}
if (profile === 'strength' && mistakeSamples.length > 0) {
    lines.push('--- 失误样本（最多 8）---')
    for (const sample of mistakeSamples.slice(0, 8)) {
        lines.push(`[${sample.kind}] seed=${sample.seed} step=${sample.step}：${sample.detail}`)
        lines.push(`  单步复盘：npm run repro -- --seed=${sample.seed} --pool=${pool} --focus-step=${sample.step}`)
    }
}
lines.push('--- 复现 ---')
if (failures.length > 0) {
    const seed = failures[0].seeds[0]
    lines.push(`首个失败：npm run repro -- --seed=${seed} --pool=${pool}${fast ? ' --fast' : ''} --dump=${commandPath(reproPathOf({ seed }))}`)
} else if (rejectGroups.length > 0) {
    const seed = rejectGroups[0].seeds[0]
    lines.push(`首个拒绝：npm run repro -- --seed=${seed} --pool=${pool}${fast ? ' --fast' : ''} --dump=${commandPath(reproPathOf({ seed }))}`)
} else {
    lines.push('本轮没有失败；如需排查单个种子，直接运行 npm run repro -- --seed=<seed>')
}
lines.push('--- 下一步 ---')
for (const item of next) lines.push(`- ${item}`)
lines.push(`产物：summary.json / games.jsonl / failing.jsonl / repro-*.json`)

writeFileSync(summaryJsonPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
writeFileSync(summaryPath, `${lines.join('\n')}\n`, 'utf8')

console.log('')
console.log(lines.join('\n'))
console.log('')
process.exitCode = hardFailures > 0 || rejectedOver ? 1 : 0
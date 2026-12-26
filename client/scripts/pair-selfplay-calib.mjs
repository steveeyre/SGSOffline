#!/usr/bin/env node
/**
 * 欢乐成双「均衡出场」自对弈批量驱动（武将标签校准用）。
 *
 *   npm run selfplay:pair:calib -- --cycles=2 --fast
 *   npm run selfplay:pair:calib -- --games=80 --fast
 *
 * 与 batch-selfplay 的差别：
 *   - 没有选将环节：阵容由本脚本统一排；
 *   - 均衡不是「固定组合」，而是按“欠场次优先 + 随机抖动 + 重复搭档惩罚”逐局生成，
 *     整批结束后每名武将的出场次数、每个座位的出场次数都尽量相等；
 *   - 逐局记录逐武将的回合内/回合外净牌差、供给、控制、输出、承伤、回复，
 *     汇总成 calibration.csv，并与 docs/general-tags/generals-tags.xlsx 的 R/A/O/C/S/G 对比。
 *
 * 产物：summary.txt / summary.json / games.jsonl / failing.jsonl / lineups.jsonl /
 *       generals.json / calibration.csv / calibration.xlsx / tags-diff.md
 */
import { build } from 'esbuild'
import { writeXlsx } from './lib/xlsx-write.mjs'
import { spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readXlsx } from './lib/xlsx-read.mjs'
import { pct, wilson } from './lib/stats.mjs'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = join(clientDir, '..')
const entry = join(clientDir, 'checks', 'modes', 'HappyPair', '_pair-calib-game.ts')
const bundle = join(clientDir, 'node_modules', '.cache', '_pair-calib-game.cjs')

const DIM_BOUNDS = {
    R: [-2, 10],
    A: [-2, 10],
    O: [-2, 8],
    C: [0, 10],
    S: [-2, 8],
    G: [0, 10],
}
const DIM_LABELS = {
    R: '回合外净牌差',
    A: '回合内净牌差',
    O: '伤害输出',
    C: '控制干预',
    S: '生存能力',
    G: '配合供给',
}

function usage() {
    return [
        '欢乐成双均衡出场自对弈（武将标签校准）',
        '',
        '用法：',
        '  npm run selfplay:pair:calib -- --cycles=4 --fast',
        '  npm run selfplay:pair:calib -- --games=80 --fast',
        '',
        '参数：',
        '  --cycles=N         每名武将出场 N 次（默认 8；局数 = ceil(N × 池规模 / 4)）',
        '  --games=N          直接指定局数（优先于 --cycles）',
        '  --from=N           起始种子（默认 5000）',
        '  --lineup-seed=N    排阵容用的种子（默认同 --from；换它可换一套均衡组合）',
        '  --fast             关闭搜索（默认；重吞吐，适合大规模校准）',
        '  --search           开启完整搜索（重质量，单局数十秒）',
        '  --timeout=S        单局超时秒数（默认 60）',
        '  --max-steps=N      单局最大步数（默认 60000）',
        '  --out=DIR          产物目录（默认 .batch/pair-calib-<时间>）',
        '  --patch=FILE       把补丁集同时套在暖/冷两方（做开关类实验）',
        '  --tags=PATH        武将标签表（默认 docs/general-tags/generals-tags.xlsx）',
        '  --reuse=DIR        复用已有批次的 games.jsonl 重新汇总，不再跑对局',
        '  --xlsx=PATH        额外另存一份 xlsx 参考表（不会改动 generals-tags.xlsx）',
        '  --min-games=N      “样本充足”阈值（默认 8）',
        '  --allow-rejected=N 允许的拒绝动作总数（默认 0）',
        '  --dry-run          只排阵容并打印均衡性，不跑对局',
        '  --help             显示本帮助',
        '',
        '判定：退出码 0 仅当没有卡死、异常、超时、崩溃、协议错误，且拒绝动作不超预算。',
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
        if (['fast', 'search', 'help', 'dry-run'].includes(body)) {
            flags.add(body)
            continue
        }
        const next = argv[++i]
        if (next === undefined || next.startsWith('--')) throw new Error(`${token} 缺少取值`)
        values[body] = next
    }
    return { values, flags }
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

function integer(name, fallback) {
    if (values[name] === undefined) return fallback
    const value = Number(values[name])
    if (!Number.isInteger(value) || value < 0) throw new Error(`--${name} 需为非负整数`)
    return value
}

let from = integer('from', 5000)
const cycles = integer('cycles', 8)
const gamesArg = values.games === undefined ? undefined : integer('games', 0)
const lineupSeed = integer('lineup-seed', from)
const timeoutSec = integer('timeout', 60)
const maxSteps = integer('max-steps', 60000)
const allowRejected = integer('allow-rejected', 0)
const minGames = integer('min-games', 8)
const fast = flags.has('search') ? false : true
const patchPath = values.patch ? resolve(process.cwd(), values.patch) : undefined
const tagsPath = resolve(repoDir, values.tags ?? join('docs', 'general-tags', 'generals-tags.xlsx'))
const reuseDir = values.reuse ? resolve(process.cwd(), values.reuse) : undefined
const xlsxPath = values.xlsx ? resolve(process.cwd(), values.xlsx) : undefined
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-')
const outDir = resolve(process.cwd(), values.out ?? join('.batch', `pair-calib-${stamp}`))
mkdirSync(outDir, { recursive: true })
const traceDir = join(outDir, 'logs')
mkdirSync(traceDir, { recursive: true })

const gamesPath = join(outDir, 'games.jsonl')
const failingPath = join(outDir, 'failing.jsonl')
const lineupPath = join(outDir, 'lineups.jsonl')
if (!reuseDir) {
    for (const path of [gamesPath, failingPath, lineupPath]) writeFileSync(path, '')
}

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

// ── 池与均衡阵容 ─────────────────────────────────────────────

function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6D2B79F5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function loadPool() {
    const result = spawnSync(process.execPath, [bundle, '--pool-json'], { encoding: 'utf8', windowsHide: true })
    if (result.status !== 0) throw new Error(`读取武将池失败：${result.stderr}`)
    const data = JSON.parse(result.stdout.trim())
    if (!Array.isArray(data.pool) || data.pool.length === 0) throw new Error('武将池为空')
    return data.pool
}

/**
 * 均衡排阵：每局 4 席，要求
 *   1) 同一局 4 名武将不重复；
 *   2) 整批结束后每名武将出场次数尽量相等；
 *   3) 每名武将在每个座位的出场次数也尽量相等（避免“强将总坐 1 号位”）；
 *   4) 不出现固定组合：同一对武将反复同局会被惩罚，抖动让每局组合不同。
 */
function buildLineups(pool, games, seed) {
    const random = mulberry32(seed)
    const size = pool.length
    const seatCounts = Array.from({ length: size }, () => [0, 0, 0, 0])
    const total = new Array(size).fill(0)
    const pairCounts = new Map()
    const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`)
    const lineups = []

    for (let game = 0; game < games; game++) {
        const used = new Set()
        const seats = []
        for (let seat = 0; seat < 4; seat++) {
            let best = -1
            let bestValue = -Infinity
            for (let i = 0; i < size; i++) {
                if (used.has(i)) continue
                let pairPenalty = 0
                for (const other of seats) pairPenalty += pairCounts.get(pairKey(i, other)) ?? 0
                const value = -seatCounts[i][seat] * 120 - total[i] * 120 - pairPenalty * 6 + random() * 10
                if (value > bestValue) {
                    bestValue = value
                    best = i
                }
            }
            used.add(best)
            seats.push(best)
            seatCounts[best][seat] += 1
            total[best] += 1
        }
        for (let a = 0; a < 4; a++) {
            for (let b = a + 1; b < 4; b++) {
                const key = pairKey(seats[a], seats[b])
                pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1)
            }
        }
        lineups.push(seats.map((index) => pool[index].id))
    }

    const appearances = total
    const seatAppearances = Array.from({ length: 4 }, (_, seat) => seatCounts.map((counts) => counts[seat]))
    return { lineups, appearances, seatAppearances, pairKinds: pairCounts.size, pairMax: Math.max(0, ...pairCounts.values()) }
}

const pool = loadPool()
const poolById = new Map(pool.map((general) => [general.id, general]))
const records = []
let games
let lineups = []
let reusedFrom = null

if (reuseDir) {
    const path = join(reuseDir, 'games.jsonl')
    const raw = readFileSync(path, 'utf8').trim()
    for (const line of raw ? raw.split(/\r?\n/) : []) {
        if (!line.trim()) continue
        records.push(JSON.parse(line))
    }
    if (records.length === 0) throw new Error(`没有可复用的记录：${path}`)
    games = records.length
    from = records[0].seed ?? from
    reusedFrom = path
    lineups = records.map((record) => record.lineup ?? [])
} else {
    games = gamesArg ?? Math.ceil(cycles * pool.length / 4)
    if (games <= 0) throw new Error('局数必须大于 0')
    if (games > 5000) throw new Error('单批局数过多（上限 5000）')
    lineups = buildLineups(pool, games, lineupSeed).lineups
}

// 均衡性一律从实际阵容回算（复用旧批次时也能给出真实分布）
const appearanceMap = new Map(pool.map((general) => [general.id, 0]))
const seatMap = new Map(pool.map((general) => [general.id, [0, 0, 0, 0]]))
const pairKindsSet = new Set()
for (const lineup of lineups) {
    if (!lineup || lineup.length !== 4) continue
    lineup.forEach((id, seat) => {
        if (!appearanceMap.has(id)) return
        appearanceMap.set(id, appearanceMap.get(id) + 1)
        const seats = seatMap.get(id)
        seats[seat] += 1
    })
    for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++) {
            pairKindsSet.add(lineup[a] < lineup[b] ? `${lineup[a]}:${lineup[b]}` : `${lineup[b]}:${lineup[a]}`)
        }
    }
}
const appearances = [...appearanceMap.values()]
const seatAppearances = Array.from({ length: 4 }, (_, seat) => [...seatMap.values()].map((seats) => seats[seat]))
const pairKinds = pairKindsSet.size
const pairMax = (() => {
    const counts = new Map()
    for (const lineup of lineups) {
        if (!lineup || lineup.length !== 4) continue
        for (let a = 0; a < 4; a++) {
            for (let b = a + 1; b < 4; b++) {
                const key = lineup[a] < lineup[b] ? `${lineup[a]}:${lineup[b]}` : `${lineup[b]}:${lineup[a]}`
                counts.set(key, (counts.get(key) ?? 0) + 1)
            }
        }
    }
    return Math.max(0, ...counts.values())
})()

const minAppearance = Math.min(...appearances)
const maxAppearance = Math.max(...appearances)
const seatMin = Math.min(...seatAppearances.flat())
const seatMax = Math.max(...seatAppearances.flat())
const covered = appearances.filter((count) => count > 0).length

console.log(`欢乐成双·均衡出场自对弈 · 局数 ${games} · 池 ${pool.length} · 搜索 ${fast ? 'off' : 'full'} · 单局超时 ${timeoutSec}s`)
console.log(`出场次数 ${minAppearance}~${maxAppearance}（覆盖 ${covered}/${pool.length}），单座位 ${seatMin}~${seatMax}，组合类型 ${pairKinds}，同一对最多 ${pairMax} 次`)
if (reusedFrom) console.log(`复用记录：${reusedFrom}`)
console.log(`产物目录：${outDir}`)

if (flags.has('dry-run')) {
    for (let i = 0; i < games; i++) {
        appendFileSync(lineupPath, `${JSON.stringify({ seed: from + i, lineup: lineups[i] })}\n`)
    }
    const histogram = new Map()
    for (const count of appearances) histogram.set(count, (histogram.get(count) ?? 0) + 1)
    console.log('出场次数分布：' + [...histogram.entries()].sort((a, b) => a[0] - b[0]).map(([count, size]) => `${count}次 ${size}将`).join('，'))
    const seatHist = seatAppearances.map((counts, seat) => {
        const map = new Map()
        for (const count of counts) map.set(count, (map.get(count) ?? 0) + 1)
        return `${seat + 1}号位 ${[...map.entries()].sort((a, b) => a[0] - b[0]).map(([c, s]) => `${c}次×${s}`).join(' / ')}`
    })
    console.log(seatHist.join('\n'))
    console.log('前 5 局阵容：')
    for (let i = 0; i < Math.min(5, games); i++) {
        console.log(`  #${i + 1} seed=${from + i} ${lineups[i].map((id) => poolById.get(id)?.name ?? id).join(' / ')}`)
    }
    console.log(`阵容已写入 ${lineupPath}`)
    process.exit(0)
}

// ── 逐局执行 ─────────────────────────────────────────────

function tailLines(text, limit) {
    if (!text) return []
    return String(text).trimEnd().split(/\r?\n/).slice(-limit)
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
        const message = String(entry.error?.message ?? '').replace(/seed\s*\d+/gi, 'seed #').slice(0, 160)
        const frame = (entry.error?.stack ?? []).find((line) => /^\s*at /.test(line))
        return `${entry.error?.name ?? 'Error'}: ${message}${frame ? ` @ ${frame.trim().slice(0, 140)}` : ''}`
    }
    if (kind === 'stuck') {
        const pending = String(entry.final?.pending ?? 'none').split(/[\s@]/)[0]
        return `stuck phase=${entry.final?.phase ?? '?'} turn=${entry.final?.turnPhase ?? '?'} pending=${pending}`
    }
    if (kind === 'timeout') return `timeout > ${timeoutSec}s`
    if (kind === 'crash') return `crash exit=${entry.exitCode ?? '-'} ${String(entry.stderrTail?.[0] ?? '').slice(0, 160)}`
    return `protocol ${String(entry.stderrTail?.[0] ?? 'stdout 不是合法 JSON').slice(0, 160)}`
}

const failureMap = new Map()
const rejectMap = new Map()
const reproTargets = []
const startedAtAll = Date.now()

if (!reuseDir) for (let i = 0; i < games; i++) {
    const seed = from + i
    const lineup = lineups[i]
    const args = [bundle, `--seed=${seed}`, `--lineup=${lineup.join(',')}`, `--max-steps=${maxSteps}`]
    if (fast) args.push('--fast')
    if (patchPath) args.push(`--patch=${patchPath}`)
    if (i % 10 === 0 || i === games - 1) {
        process.stdout.write(`[${i + 1}/${games}] seed=${seed} ${lineup.join(',')}\n`)
    }
    const startedAt = Date.now()
    let proc
    try {
        proc = spawnSync(process.execPath, args, {
            cwd: clientDir,
            encoding: 'utf8',
            timeout: timeoutSec * 1000,
            killSignal: 'SIGTERM',
            maxBuffer: 32 * 1024 * 1024,
            windowsHide: true,
        })
    } catch (error) {
        proc = { status: null, signal: null, stdout: '', stderr: String(error?.stack ?? error), error }
    }
    const wallMs = Date.now() - startedAt
    const record = parseRecord(proc.stdout)
    const timedOut = proc.error?.code === 'ETIMEDOUT'
        || (proc.signal === 'SIGTERM' && wallMs >= timeoutSec * 1000 - 2000)

    const entry = record ?? {
        schema: 1,
        seed,
        mode: 'huanle_shuang',
        ok: false,
        kind: timedOut ? 'timeout' : (proc.status === null ? 'crash' : 'protocol'),
        winner: null,
        steps: 0,
        rounds: 0,
        decisions: 0,
        rejected: [],
        lineup,
        seats: [],
        generals: [],
        totals: {},
        hash: '',
        error: null,
        final: null,
        wallMs,
        exitCode: proc.status,
        stderrTail: tailLines(proc.stderr, 30),
        stdoutTail: tailLines(proc.stdout, 10),
    }
    if (record) {
        entry.wallMs = wallMs
        entry.exitCode = proc.status
        entry.seedMismatch = record.seed !== seed
        entry.recordSeed = record.seed
        if (timedOut) entry.kind = 'timeout'
    }

    const kind = findingKind(entry)
    const rejects = Array.isArray(entry.rejected) ? entry.rejected : []
    const failing = !!kind || rejects.length > 0
    records.push(entry)
    appendFileSync(gamesPath, `${JSON.stringify(entry)}\n`)
    appendFileSync(lineupPath, `${JSON.stringify({ seed, lineup, ok: entry.ok, kind: kind ?? 'ok' })}\n`)
    if (failing) appendFileSync(failingPath, `${JSON.stringify(entry)}\n`)

    if (kind) {
        const signature = errorSignature(entry, kind)
        const group = failureMap.get(signature) ?? { kind, signature, count: 0, seeds: [] }
        group.count++
        if (group.seeds.length < 30) group.seeds.push(seed)
        failureMap.set(signature, group)
        process.stdout.write(`[FAIL] seed=${seed} ${kind} ${signature.slice(0, 160)}\n`)
        if (reproTargets.length < 5) reproTargets.push(entry)
    } else if (rejects.length > 0) {
        const reject = rejects[0]
        const signature = `${reject.action}：${String(reject.reason).slice(0, 240)}`
        const group = rejectMap.get(signature) ?? { signature, count: 0, seeds: [] }
        group.count++
        if (group.seeds.length < 20) group.seeds.push(seed)
        rejectMap.set(signature, group)
        process.stdout.write(`[REJECT] seed=${seed} ${reject.action}：${reject.reason}\n`)
    }

    // 每局完整日志落盘（逐武将记录 + 日志尾部），复跑用 --dump 可拿同样结构
    if (entry.ok) {
        writeFileSync(join(traceDir, `seed-${seed}.json`), `${JSON.stringify(entry, null, 2)}\n`, 'utf8')
    }
}

// ── 汇总 ─────────────────────────────────────────────

const completed = records.filter((entry) => !findingKind(entry))
const findings = records.filter((entry) => !!findingKind(entry))
const byKind = (kind) => findings.filter((entry) => findingKind(entry) === kind)
const rejects = records.reduce((sum, entry) => sum + (entry.rejected?.length ?? 0), 0)
const gamesWithRejected = records.filter((entry) => (entry.rejected?.length ?? 0) > 0).length
let warmWins = 0
let coolWins = 0
let draws = 0
for (const entry of completed) {
    if (entry.winner === 'warm') warmWins++
    else if (entry.winner === 'cool') coolWins++
    else draws++
}

const perGeneral = new Map()
function entryOf(id) {
    let target = perGeneral.get(id)
    if (!target) {
        target = {
            id,
            name: poolById.get(id)?.name ?? id,
            games: 0,
            seats: [0, 0, 0, 0],
            wins: 0,
            decided: 0,
            survived: 0,
            turns: 0,
            rounds: 0,
            inNet: 0,
            outNet: 0,
            supply: 0,
            control: 0,
            damage: 0,
            damageTaken: 0,
            healing: 0,
            skillUses: 0,
            kills: 0,
            gainIn: 0,
            gainOut: 0,
            lostToEnemy: 0,
            spentIn: 0,
            spentOut: 0,
            discardIn: 0,
            discardOut: 0,
            hpRatio: 0,
        }
        perGeneral.set(id, target)
    }
    return target
}

for (const entry of completed) {
    for (const general of entry.generals ?? []) {
        const target = entryOf(general.id)
        target.games += 1
        target.seats[general.seat] = (target.seats[general.seat] ?? 0) + 1
        target.survived += general.survived ? 1 : 0
        target.turns += general.ownTurns ?? 0
        target.rounds += entry.rounds ?? 0
        target.inNet += general.inNet ?? 0
        target.outNet += general.outNet ?? 0
        target.supply += general.supply ?? 0
        target.control += general.control ?? 0
        target.damage += general.damage ?? 0
        target.damageTaken += (general.raw?.damageTakenIn ?? 0) + (general.raw?.damageTakenOut ?? 0)
        target.healing += general.healing ?? 0
        target.skillUses += general.skillUses ?? 0
        target.kills += general.raw?.kills ?? 0
        target.gainIn += (general.raw?.selfDrawIn ?? 0) + (general.raw?.recoverIn ?? 0) + (general.raw?.takeIn ?? 0)
        target.gainOut += (general.raw?.selfDrawOut ?? 0) + (general.raw?.recoverOut ?? 0) + (general.raw?.takeOut ?? 0)
        target.lostToEnemy += (general.raw?.lostToEnemyIn ?? 0) + (general.raw?.lostToEnemyOut ?? 0)
        target.spentIn += general.raw?.spentIn ?? 0
        target.spentOut += general.raw?.spentOut ?? 0
        target.discardIn += general.raw?.discardIn ?? 0
        target.discardOut += general.raw?.discardOut ?? 0
        target.hpRatio += general.maxHp > 0 ? general.hpAtEnd / general.maxHp : 0
        if (entry.winner === 'warm' || entry.winner === 'cool') {
            target.decided += 1
            const faction = entry.seats?.find((seat) => seat.id === general.id)?.faction
            if (faction && faction === entry.winner) target.wins += 1
        }
    }
}

const generalRows = [...perGeneral.values()]
for (const row of generalRows) {
    row.turns = row.turns || 0
    row.turnsPerGame = row.games > 0 ? row.turns / row.games : 0
    row.inPerTurn = row.turns > 0 ? row.inNet / row.turns : 0
    row.outPerTurn = row.turns > 0 ? row.outNet / row.turns : 0
    row.damagePerTurn = row.turns > 0 ? row.damage / row.turns : 0
    row.damageTakenPerTurn = row.turns > 0 ? row.damageTaken / row.turns : 0
    row.supplyPerGame = row.games > 0 ? row.supply / row.games : 0
    row.controlPerGame = row.games > 0 ? row.control / row.games : 0
    row.healingPerGame = row.games > 0 ? row.healing / row.games : 0
    row.skillPerTurn = row.turns > 0 ? row.skillUses / row.turns : 0
    row.survivalRate = row.games > 0 ? row.survived / row.games : 0
    row.winRate = row.decided > 0 ? row.wins / row.decided : 0
    row.avgRounds = row.games > 0 ? row.rounds / row.games : 0
    row.hpRatioAvg = row.games > 0 ? row.hpRatio / row.games : 0
}

// ── 读武将标签表（xlsx：自带最小 zip/xml 解析，避免额外依赖） ──────────

/** 0 基列下标 → 列字母（A=0） */
function columnLetter(index) {
    let number = index + 1
    let letters = ''
    while (number > 0) {
        const remainder = (number - 1) % 26
        letters = String.fromCharCode(65 + remainder) + letters
        number = Math.floor((number - 1) / 26)
    }
    return letters
}

/**
 * 读「武将标签」表：返回按列字母索引的单元格。
 *
 * 必须用 lib/xlsx-read 的解析器：表里大量空值单元格是自闭合的 `<c r="L3"/>`，
 * 用 `<c …>…</c>` 正则会把它们略过、把后一格的值挪到前一格，
 * 结果十维整体左移（Q 段拿到 O 段的值），校准的“现有”分全错。
 */
function readTagsTable(path) {
    const workbook = readXlsx(path)
    const matrix = workbook.readSheet('武将标签')
    const headerRow = matrix[0] ?? []
    const header = {}
    headerRow.forEach((value, index) => {
        if (value !== undefined && value !== '') header[columnLetter(index)] = String(value)
    })
    const rows = matrix.slice(1).map((cells, index) => {
        const map = {}
        cells.forEach((value, cellIndex) => {
            if (value !== undefined && value !== '') map[columnLetter(cellIndex)] = value
        })
        return { row: index + 2, cells: map }
    })

    const colOf = (name) => Object.keys(header).find((col) => {
        // 表头里有换行/空格，部分还带取值范围后缀，如「O\n（-2~8）」
        const text = String(header[col]).replace(/\s+/g, '')
        return text === name || text.startsWith(`${name}（`) || text.startsWith(`${name}(`)
    })
    const nameCol = colOf('武将名')
    if (!nameCol) throw new Error('武将标签表缺少「武将名」列')

    const result = new Map()
    for (const row of rows) {
        const nameValue = row.cells[nameCol]
        if (nameValue === undefined || nameValue === '') continue
        const name = String(nameValue).trim()
        const scores = {}
        for (const dim of Object.keys(DIM_BOUNDS)) {
            const col = colOf(dim)
            if (!col) continue
            const raw = row.cells[col]
            if (raw === undefined || raw === '') continue
            const num = Number(raw)
            if (Number.isFinite(num)) scores[dim] = num
        }
        result.set(name, scores)
    }
    return { path, header, rows: result.size, scores: result }
}

let tags = null
let tagsError = null
try {
    tags = readTagsTable(tagsPath)
} catch (error) {
    tagsError = `${tagsPath}：${error.message}`
    // 表格被 Excel 占用时退到备份快照
    const dir = dirname(tagsPath)
    if (existsSync(dir)) {
        const backups = readdirSync(dir)
            .filter((name) => /^generals-tags.*\.xlsx$/i.test(name) && name !== basename(tagsPath))
            .map((name) => ({ name, path: join(dir, name), mtime: statSync(join(dir, name)).mtimeMs }))
            .sort((a, b) => b.mtime - a.mtime)
        for (const backup of backups) {
            try {
                tags = readTagsTable(backup.path)
                tagsError = `${tagsError}（已退到备份 ${backup.name}）`
                break
            } catch {
                // 换下一个备份
            }
        }
    }
}

function basename(path) {
    return String(path).replace(/\\/g, '/').split('/').pop()
}

// ── 分位与建议分 ─────────────────────────────────────────

function mean(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
}

function stddev(values, avg) {
    if (values.length < 2) return 0
    return Math.sqrt(values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1))
}

const OBS_KEY = {
    R: 'outPerTurn',
    A: 'inPerTurn',
    O: 'damagePerTurn',
    C: 'controlPerGame',
    S: 'survivalRate',
    G: 'supplyPerGame',
}

/** 观测标准差下限：避免大量 0 值把 sd 压到极小，z 分数被放大成离谱建议 */
const SD_FLOOR = { R: 0.2, A: 0.2, O: 0.2, C: 0.5, S: 0.05, G: 0.5 }
/** 样本收缩：n 局时只采纳 n/(n+K) 的偏移 */
const SHRINK_K = 6
/** 单维度建议相对现有分最多挪动多少 */
const MAX_SHIFT = 4

function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value))
}

/** 用「池内相对位置」折算建议分：观测 z 分数 → 标签表同维度的分布，并按样本量收缩 */
function buildSuggestions(rows) {
    const stats = {}
    for (const dim of Object.keys(OBS_KEY)) {
        const values = rows.map((row) => row[OBS_KEY[dim]])
        const sorted = [...values].sort((a, b) => a - b)
        // 2%/98% 缩尾，避免单局异常值主导均值
        const lo = sorted.length ? sorted[Math.floor(sorted.length * 0.02)] : 0
        const hi = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))] : 0
        const clipped = values.map((value) => clampNumber(value, lo, hi))
        const avg = mean(clipped)
        const sd = Math.max(stddev(clipped, avg), SD_FLOOR[dim])
        const current = tags
            ? rows.map((row) => tags.scores.get(row.name)?.[dim]).filter((value) => value !== undefined)
            : []
        const currentAvg = mean(current)
        stats[dim] = {
            avg,
            sd,
            currentAvg,
            currentSd: Math.max(stddev(current, currentAvg), 0.5),
            currentCount: current.length,
        }
    }
    for (const row of rows) {
        row.suggest = {}
        row.diff = {}
        row.percentile = {}
        for (const dim of Object.keys(OBS_KEY)) {
            const value = row[OBS_KEY[dim]]
            const { avg, sd, currentAvg, currentSd, currentCount } = stats[dim]
            const all = rows.map((item) => item[OBS_KEY[dim]])
            const less = all.filter((item) => item < value).length
            const equal = all.filter((item) => item === value).length
            row.percentile[dim] = all.length ? Math.round(((less + equal / 2) / all.length) * 100) : 0
            row.suggest[dim] = null
            row.diff[dim] = null
            if (!currentCount || row.games <= 0) continue
            const current = tags?.scores.get(row.name)?.[dim]
            if (current === undefined) continue
            const [lo, hi] = DIM_BOUNDS[dim]
            const z = clampNumber((value - avg) / sd, -3, 3)
            const target = clampNumber(currentAvg + z * currentSd, lo, hi)
            const weight = row.games / (row.games + SHRINK_K)
            let suggested = current + (target - current) * weight
            suggested = clampNumber(suggested, current - MAX_SHIFT, current + MAX_SHIFT)
            suggested = clampNumber(suggested, lo, hi)
            row.suggest[dim] = Math.round(suggested * 10) / 10
            row.diff[dim] = Math.round((row.suggest[dim] - current) * 10) / 10
        }
    }
    return stats
}

const stats = buildSuggestions(generalRows)

// ── 产物 ─────────────────────────────────────────────

const summaryJson = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    mode: 'huanle_shuang',
    pool: 'brawl',
    poolSize: pool.length,
    fast,
    from,
    games,
    lineupSeed,
    timeoutSec,
    maxSteps,
    allowRejected,
    minGames,
    balance: {
        appearanceMin: minAppearance,
        appearanceMax: maxAppearance,
        seatMin,
        seatMax,
        covered,
        pairKinds,
        pairMax,
    },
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
    },
    winners: { warm: warmWins, cool: coolWins, draw: draws },
    winRate: { warm: wilson(warmWins, warmWins + coolWins), cool: wilson(coolWins, warmWins + coolWins) },
    stats,
    generals: generalRows.sort((a, b) => b.games - a.games || b.inPerTurn - a.inPerTurn),
    tags: tags ? { path: tags.path, rows: tags.rows, error: tagsError } : { path: tagsPath, rows: 0, error: tagsError },
}

const CSV_HEADER = [
    '武将', 'id', '出场', '1号位', '2号位', '3号位', '4号位', '胜率', '平均回合', '自身回合数',
    '回合内净牌差/回合', '回合外净牌差/回合', '供给/场', '控制/场', '伤害/回合', '承伤/回合', '回复/场', '技能/回合', '存活率',
    '回合内获得', '回合外获得', '被敌方拿走', '回合内消耗', '回合外消耗', '弃牌阶段弃牌',
    '现有R', '现有A', '现有O', '现有C', '现有S', '现有G',
    '建议R', '建议A', '建议O', '建议C', '建议S', '建议G',
    '差值R', '差值A', '差值O', '差值C', '差值S', '差值G',
    '观测分位R%', '观测分位A%', '观测分位O%', '观测分位C%', '观测分位S%', '观测分位G%',
    '提示',
]

function n(value, digits = 2) {
    return Math.round(value * 10 ** digits) / 10 ** digits
}

function csvCell(value) {
    const text = value === null || value === undefined ? '' : String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const csvRows = [CSV_HEADER]
const rawRows = []
for (const row of summaryJson.generals) {
    const current = tags?.scores.get(row.name) ?? {}
    const notes = []
    if (row.games < minGames) notes.push('样本不足')
    if (row.games >= minGames && row.skillPerTurn < 0.4) notes.push('技能发动少，先查 AI 是否会用')
    for (const dim of Object.keys(OBS_KEY)) {
        const diff = row.diff[dim]
        if (diff !== null && diff !== undefined && Math.abs(diff) >= 2 && row.games >= minGames) {
            notes.push(`${dim}${diff > 0 ? '偏高' : '偏低'}${Math.abs(diff)}`)
        }
    }
    const dims = ['R', 'A', 'O', 'C', 'S', 'G']
    rawRows.push([
        row.name, row.id, row.games,
        row.seats[0], row.seats[1], row.seats[2], row.seats[3],
        n(row.winRate * 100, 1) + '%', n(row.avgRounds, 1), n(row.turnsPerGame, 1),
        n(row.inPerTurn), n(row.outPerTurn), n(row.supplyPerGame), n(row.controlPerGame),
        n(row.damagePerTurn), n(row.damageTakenPerTurn), n(row.healingPerGame), n(row.skillPerTurn), n(row.survivalRate * 100, 1) + '%',
        row.gainIn, row.gainOut, row.lostToEnemy, row.spentIn, row.spentOut, row.discardIn + row.discardOut,
        ...dims.map((dim) => current[dim] ?? ''),
        ...dims.map((dim) => row.suggest[dim] ?? ''),
        ...dims.map((dim) => row.diff[dim] ?? ''),
        ...dims.map((dim) => row.percentile[dim] ?? ''),
        notes.join('；'),
    ])
    csvRows.push(rawRows[rawRows.length - 1].map(csvCell))
}
writeFileSync(join(outDir, 'calibration.csv'), `\uFEFF${csvRows.map((row) => row.join(',')).join('\r\n')}\r\n`, 'utf8')
writeFileSync(join(outDir, 'generals.json'), `${JSON.stringify(summaryJson.generals, null, 2)}\n`, 'utf8')

// 偏差清单：只列样本充足、|diff| >= 2 的项
const deviations = []
for (const row of summaryJson.generals) {
    if (row.games < minGames) continue
    for (const dim of Object.keys(OBS_KEY)) {
        const diff = row.diff[dim]
        if (diff === null || diff === undefined || Math.abs(diff) < 2) continue
        deviations.push({ name: row.name, id: row.id, dim, current: tags?.scores.get(row.name)?.[dim] ?? null, suggested: row.suggest[dim], diff, value: n(row[OBS_KEY[dim]]), games: row.games, skill: n(row.skillPerTurn) })
    }
}
deviations.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))

const diffLines = ['# 武将标签校准差异（自对弈观测 vs 现有 R/A/O/C/S/G）', '']
diffLines.push(`批次：${outDir}`)
diffLines.push(`口径：观测值的池内 z 分数映射到标签表同维度的均值/标准差；只有样本 ≥ ${minGames} 局才列入。`)
diffLines.push('')
if (!tags) {
    diffLines.push(`⚠️ 没有读到武将标签表：${tagsError}`)
} else {
    if (tagsError) diffLines.push(`⚠️ ${tagsError}`)
    diffLines.push(`| 武将 | 维度 | 现有 | 建议 | 差 | 观测值 | 技能/回合 | 样本 |`, `| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |`)
    for (const item of deviations.slice(0, 60)) {
        diffLines.push(`| ${item.name} \`${item.id}\` | ${item.dim} ${DIM_LABELS[item.dim]} | ${item.current ?? '-'} | ${item.suggested ?? '-'} | ${item.diff > 0 ? '+' : ''}${item.diff} | ${item.value} | ${item.skill} | ${item.games} |`)
    }
}
writeFileSync(join(outDir, 'tags-diff.md'), `${diffLines.join('\n')}\n`, 'utf8')

// ── summary.txt ─────────────────────────────────────────

const lines = []
lines.push('欢乐成双 · 均衡出场自对弈（武将标签校准）')
lines.push(`批次：${outDir}`)
lines.push(`局数：${games}，种子 ${from}..${from + games - 1}，池 ${pool.length}，搜索 ${fast ? 'off' : 'full'}，超时 ${timeoutSec}s`)
lines.push(`均衡：出场 ${minAppearance}~${maxAppearance} 次/将，覆盖 ${covered}/${pool.length}，单座位 ${seatMin}~${seatMax}，组合类型 ${pairKinds}（同一对最多 ${pairMax} 次）`)
lines.push(`结果：完成 ${completed.length} / 卡死 ${byKind('stuck').length} / 异常 ${byKind('error').length} / 超时 ${byKind('timeout').length} / 崩溃 ${byKind('crash').length} / 协议 ${byKind('protocol').length}`)
lines.push(`拒绝：${rejects} 次（${gamesWithRejected} 局）`)
const decided = warmWins + coolWins
lines.push(`胜方：暖 ${warmWins} / 冷 ${coolWins} / 平 ${draws}；暖方胜率 ${pct(wilson(warmWins, decided).rate)}，冷方 ${pct(wilson(coolWins, decided).rate)}（有效 ${decided} 局）`)
lines.push(`耗时：总计 ${((Date.now() - startedAtAll) / 1000).toFixed(1)}s，平均 ${(games ? (Date.now() - startedAtAll) / 1000 / games : 0).toFixed(2)}s/局`)
lines.push(`样本：≥ ${minGames} 局的武将 ${summaryJson.generals.filter((row) => row.games >= minGames).length} 名（阈值可调 --min-games）`)
lines.push('')
lines.push('池内观测（中位数 / P90）：')
const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0
}
const p90 = (values) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 0
}
const coveredRows = summaryJson.generals.filter((row) => row.games > 0)
for (const dim of Object.keys(OBS_KEY)) {
    const key = OBS_KEY[dim]
    lines.push(`  ${dim} ${DIM_LABELS[dim]}：${n(median(coveredRows.map((row) => row[key])))} / ${n(p90(coveredRows.map((row) => row[key])))}`)
}

if (tags) {
    const matched = summaryJson.generals.filter((row) => tags.scores.has(row.name)).length
    lines.push('')
    lines.push(`标签表：${basename(tags.path)}（${tags.rows} 行，匹配 ${matched}/${summaryJson.generals.length} 名武将）`)
    lines.push(`差异：${deviations.length} 项候选（|差值| ≥ 2 且样本 ≥ ${minGames}；tags-diff.md 只列前 60，按 |差值| 排序）`)
    lines.push('  先排除“技能/回合”明显偏低的项——那多半是 AI 没打出该武将，不是标签错。')
    lines.push('前 10：')
    for (const item of deviations.slice(0, 10)) {
        lines.push(`  ${item.name} ${item.dim} 现有 ${item.current ?? '-'} → 建议 ${item.suggested ?? '-'}（${item.diff > 0 ? '+' : ''}${item.diff}，观测 ${item.value}，${item.games} 局，技能/回合 ${item.skill}）`)
    }
    if (tagsError) lines.push(`  注：${tagsError}`)
} else {
    lines.push('')
    lines.push(`标签表读取失败：${tagsError}`)
}

if (failureMap.size > 0) {
    lines.push('')
    lines.push('--- 失败签名（最多 8）---')
    for (const group of [...failureMap.values()].sort((a, b) => b.count - a.count).slice(0, 8)) {
        lines.push(`[${group.kind} ×${group.count}] seeds=${group.seeds.slice(0, 12).join(',')} | ${group.signature}`)
    }
}
if (rejectMap.size > 0) {
    lines.push('')
    lines.push('--- 拒绝样本（最多 8）---')
    for (const group of [...rejectMap.values()].sort((a, b) => b.count - a.count).slice(0, 8)) {
        lines.push(`[${group.count}] ${group.signature} | seeds=${group.seeds.slice(0, 12).join(',')}`)
    }
}

lines.push('')
lines.push('--- 文件 ---')
lines.push('summary.txt / summary.json：概览与池统计')
lines.push('calibration.csv：逐武将指标 + 现有/建议 R/A/O/C/S/G + 差值（UTF-8 BOM，可直接用 Excel 打开）')
lines.push('tags-diff.md：偏差清单（|diff| ≥ 2）')
lines.push('games.jsonl：逐局逐武将明细；logs/seed-<seed>.json：单局完整记录')
lines.push('lineups.jsonl：每局阵容（复核均衡性用）')
lines.push('')
lines.push('--- 复跑单局 ---')
if (records.length > 0) {
    const sample = records[0]
    lines.push(`node scripts/run-engine-checks.mjs checks/modes/HappyPair/_pair-calib-game.ts --seed=${sample.seed} --lineup=${(sample.lineup ?? []).join(',')}${fast ? ' --fast' : ''} --format=text`)
}
lines.push('--- 下一步 ---')
lines.push('- 先看 tags-diff.md 里 |diff| ≥ 2 的项，再结合 calibration.csv 的绝对观测值判断是标签偏高/偏低还是 AI 没打好')
lines.push('- 样本不足的武将加 --cycles 或换 --lineup-seed 再跑一轮，避免同一套组合反复出现')

// ── 另存 xlsx 参考表（只写新文件，绝不改动 generals-tags.xlsx）─────────
const workbookPath = join(outDir, 'calibration.xlsx')
const seedText = records.length > 0 ? `${records[0].seed}..${records[records.length - 1].seed}` : '-'
const overviewRows = [
    ['批次目录', outDir],
    ['生成时间', summaryJson.generatedAt],
    ['模式', '欢乐成双 4 席，无选将，全池均衡轮转'],
    ['武将池', `${pool.length} 名（brawl）`],
    ['搜索', fast ? '关闭（--fast）' : '开启'],
    ['局数', games],
    ['种子区间', seedText],
    ['均衡', `出场 ${minAppearance}~${maxAppearance} 次/将，覆盖 ${covered}/${pool.length}，单座位 ${seatMin}~${seatMax}，组合 ${pairKinds} 种（同一对最多 ${pairMax} 次）`],
    ['结果', `完成 ${summaryJson.totals.completed} / 卡死 ${summaryJson.totals.stuck} / 异常 ${summaryJson.totals.errors} / 超时 ${summaryJson.totals.timeouts} / 崩溃 ${summaryJson.totals.crashes} / 协议 ${summaryJson.totals.protocol}`],
    ['拒绝动作', `${rejects} 次（${gamesWithRejected} 局）`],
    ['胜方', `暖 ${warmWins} / 冷 ${coolWins} / 平 ${draws}`],
    ['样本阈值', `--min-games=${minGames}`],
    ['标签表（只读）', tags ? `${basename(tags.path)}（${tags.rows} 行，匹配 ${summaryJson.generals.filter((row) => tags.scores.has(row.name)).length} 名）` : `读取失败：${tagsError ?? '-'}`],
    ['口径', 'A/R=自己回合内外的净牌差；G=给队友+令队友摸牌；C=从敌方获得+弃置敌方；O=实际伤害'],
    ['注意', '本表是观测参考，不是最终结论；技能/回合明显偏低的项先怀疑 AI 未使用技能'],
    ['原表', '未修改 docs/general-tags/generals-tags.xlsx'],
]

writeXlsx(workbookPath, [
    { name: '批次概览', header: ['项目', '值'], rows: overviewRows, widths: [16, 90] },
    { name: '武将明细', header: CSV_HEADER, rows: rawRows },
    {
        name: '标签差异',
        header: ['武将', 'id', '维度', '现有', '建议', '差值', '观测值', '技能/回合', '样本'],
        rows: deviations.map((item) => [item.name, item.id, `${item.dim} ${DIM_LABELS[item.dim]}`, item.current ?? '', item.suggested ?? '', item.diff, item.value, item.skill, item.games]),
        widths: [16, 22, 14, 8, 8, 8, 10, 11, 8],
    },
])
if (xlsxPath) {
    mkdirSync(dirname(xlsxPath), { recursive: true })
    copyFileSync(workbookPath, xlsxPath)
}
lines.push('')
lines.push(`xlsx 参考表：${workbookPath}${xlsxPath ? `\n已另存副本：${xlsxPath}` : ''}（generals-tags.xlsx 未被修改）`)

writeFileSync(join(outDir, 'summary.json'), `${JSON.stringify(summaryJson, null, 2)}\n`, 'utf8')
writeFileSync(join(outDir, 'summary.txt'), `${lines.join('\n')}\n`, 'utf8')

console.log('')
console.log(lines.join('\n'))
console.log('')
process.exitCode = findings.length > 0 || rejects > allowRejected ? 1 : 0

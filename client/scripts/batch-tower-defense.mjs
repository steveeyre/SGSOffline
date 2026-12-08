#!/usr/bin/env node
/**
 * 塔防批量自对弈：逐种子 spawn 一局完整 10 环，汇总通关率、翻车环、帅旗损耗与节奏。
 *
 *   npm run selfplay:tower-defense -- --from=1000 --count=8
 *   npm run selfplay:tower-defense -- --seeds=1000,1001 --max-rings=3      # 冒烟
 *   npm run selfplay:tower-defense -- --from=1000 --count=8 --difficulty=0
 *
 * 产物：<out>/summary.txt、summary.json、runs.jsonl、crashes.jsonl
 *
 * 口径：玩家方也是程序（分支 / 补给站按固定策略、部署走 autoDeploy、非武将卡不用），
 * 所以这里测的是「规则与数值能否被合理利用、在哪一环翻车」，是水平下限，不是人类操作水平。
 * 默认关闭重搜索（PIMC / rollout）：一局 20–40 场单层战，开着搜索会慢一个数量级。
 */
import { build } from 'esbuild'
import { execFile } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const entry = join(clientDir, 'checks', 'modes', 'TowerDefense', '_selfplay-td.ts')
const bundle = join(clientDir, 'node_modules', '.cache', '_selfplay-td.cjs')

const VALUE_KEYS = new Set(['from', 'count', 'seeds', 'difficulty', 'max-rings', 'timeout', 'concurrency', 'out'])
const FLAGS = new Set(['search', 'help'])

function usage() {
    return [
        '塔防批量自对弈：多 seed 跑完整单局，统计通关率、翻车环与帅旗损耗',
        '',
        '用法：',
        '  npm run selfplay:tower-defense -- --from=1000 --count=8',
        '  npm run selfplay:tower-defense -- --seeds=1000,1001 --max-rings=3',
        '',
        '参数：',
        '  --from=N          起始种子（默认 1000）',
        '  --count=N         种子数（默认 8）',
        '  --seeds=1,2,3     指定种子列表，优先于 --from/--count',
        '  --difficulty=N    难度 0–5（默认 0）',
        '  --max-rings=N     最多打到第几环（默认 10，等于整局）',
        '  --timeout=S       单局超时秒数（默认 300）',
        '  --concurrency=N   并行局数（默认 3）',
        '  --out=DIR         产物目录（默认 .batch/tower-defense-<时间>）',
        '  --search          打开引擎重搜索（很慢，默认关闭）',
        '  --help            显示本帮助',
        '',
        '退出码：0 = 全部跑完；1 = 出现崩溃 / 超时 / 非合法输出。',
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
        if (FLAGS.has(body)) {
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

function integer(name, fallback, min) {
    const raw = values[name]
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value < min) throw new Error(`--${name} 需为 ≥${min} 的整数`)
    return value
}

let from
let seeds
let difficulty
let maxRings
let timeoutSec
let concurrency
try {
    from = integer('from', 1000, 0)
    const count = integer('count', 8, 1)
    if (values.seeds) {
        seeds = values.seeds.split(',').map(x => Number(x.trim()))
        if (seeds.some(x => !Number.isInteger(x) || x < 0)) throw new Error('--seeds 需为非负整数列表')
    } else {
        seeds = Array.from({ length: count }, (_, i) => from + i)
    }
    difficulty = Math.min(5, integer('difficulty', 0, 0))
    maxRings = integer('max-rings', 10, 1)
    timeoutSec = integer('timeout', 300, 5)
    concurrency = Math.max(1, integer('concurrency', 3, 1))
} catch (error) {
    console.error(`参数错误：${error.message}\n\n${usage()}`)
    process.exit(2)
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outDir = values.out ? join(clientDir, values.out) : join(clientDir, '.batch', `tower-defense-${stamp}`)
mkdirSync(outDir, { recursive: true })
const runsPath = join(outDir, 'runs.jsonl')
const crashesPath = join(outDir, 'crashes.jsonl')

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

console.log(`塔防批量自对弈 · 种子 ${seeds[0]}..${seeds[seeds.length - 1]}（${seeds.length}）· 难度 ${difficulty} · 最多 ${maxRings} 环 · 搜索 ${flags.has('search') ? 'on' : 'off'}`)
console.log(`产物目录：${outDir}`)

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

function runOne(seed) {
    return new Promise((resolve) => {
        const args = [bundle, `--seed=${seed}`, `--difficulty=${difficulty}`, `--max-rings=${maxRings}`]
        if (flags.has('search')) args.push('--search')
        execFile(process.execPath, args, { timeout: timeoutSec * 1000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
            const record = parseRecord(stdout)
            if (record) {
                resolve({ ...record, stderrTail: (stderr ?? '').trim().split(/\r?\n/).slice(-3) })
                return
            }
            resolve({
                seed,
                ok: false,
                kind: error?.killed ? 'timeout' : 'crash',
                error: {
                    name: error?.name ?? 'Error',
                    message: error?.message ?? '没有拿到 JSON 输出',
                },
                stderrTail: (stderr ?? '').trim().split(/\r?\n/).slice(-5),
            })
        })
    })
}

const records = []
let cursor = 0
async function worker() {
    while (true) {
        const index = cursor++
        if (index >= seeds.length) return
        const record = await runOne(seeds[index])
        records.push(record)
        const where = record.ok
            ? `${record.won ? '通关' : record.over ? '失守' : '未结束'} 第${record.ring}环 · 战斗${record.fights} · 漏怪${record.leaks}`
            : `${record.kind}`
        console.log(`  [${records.length}/${seeds.length}] seed=${record.seed} ${where}`)
    }
}
await Promise.all(Array.from({ length: Math.min(concurrency, seeds.length) }, () => worker()))

records.sort((a, b) => a.seed - b.seed)
writeFileSync(runsPath, '')
writeFileSync(crashesPath, '')
for (const record of records) {
    if (record.ok) appendFileSync(runsPath, `${JSON.stringify(record)}\n`)
    else appendFileSync(crashesPath, `${JSON.stringify(record)}\n`)
}

// ── 汇总 ──
const pct = (n, d) => (d === 0 ? '—' : `${((n / d) * 100).toFixed(1)}%`)
const median = (list) => {
    if (list.length === 0) return 0
    const sorted = [...list].sort((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)]
}
const avg = (list) => (list.length === 0 ? 0 : list.reduce((a, b) => a + b, 0) / list.length)
const topN = (map, n = 12) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)

const okRuns = records.filter(r => r.ok)
const crashed = records.filter(r => !r.ok)
const cleared = okRuns.filter(r => r.won).length
const lost = okRuns.filter(r => r.over && !r.won).length
const unfinished = okRuns.filter(r => !r.over).length

const lossRingMap = new Map()
const leaksByRing = new Map()
const roundsByRing = new Map()
const fightsByRing = new Map()
const clearByRing = new Map()
const stationMap = new Map()
for (const run of okRuns) {
    for (const ring of run.ringsLog ?? []) {
        const key = `第 ${ring.ring} 环（${ring.kind}）`
        const stat = clearByRing.get(key) ?? { ring: ring.ring, kind: ring.kind, clear: 0, total: 0 }
        stat.total++
        if (ring.cleared) stat.clear++
        clearByRing.set(key, stat)
        roundsByRing.set(ring.ring, (roundsByRing.get(ring.ring) ?? 0) + ring.rounds)
        fightsByRing.set(ring.ring, (fightsByRing.get(ring.ring) ?? 0) + ring.fights)
        leaksByRing.set(ring.ring, (leaksByRing.get(ring.ring) ?? 0) + ring.leaks)
        for (const s of ring.stations ?? []) stationMap.set(String(s).split(':')[0], (stationMap.get(String(s).split(':')[0]) ?? 0) + 1)
    }
    if (run.over && !run.won && run.lastRing) {
        const key = `第 ${run.lastRing} 环（${run.lastKind}）`
        lossRingMap.set(key, (lossRingMap.get(key) ?? 0) + 1)
    }
}

const totalRounds = okRuns.reduce((n, r) => n + (r.rounds ?? 0), 0)
const totalFights = okRuns.reduce((n, r) => n + (r.fights ?? 0), 0)
const totalLeaks = okRuns.reduce((n, r) => n + (r.leaks ?? 0), 0)
const shopSpend = okRuns.reduce((n, r) => n + (r.shopSpend ?? 0), 0)
const chests = okRuns.reduce((n, r) => n + (r.chests ?? 0), 0)

const lines = []
lines.push(`塔防批量自对弈 · 种子 ${seeds[0]}..${seeds[seeds.length - 1]}（${seeds.length}）· 难度 ${difficulty} · 最多 ${maxRings} 环 · 搜索 ${flags.has('search') ? 'on' : 'off'}`)
lines.push(`产物目录：${outDir}`)
lines.push('')
lines.push('一、结果')
lines.push(`  跑完 ${okRuns.length} / ${records.length} · 异常 ${crashed.length}`)
lines.push(`  通关 ${cleared}（${pct(cleared, okRuns.length)}）· 帅旗失守 ${lost} · 未结束（打满环数或拖轮上限）${unfinished}`)
lines.push(`  平均到达 第 ${avg(okRuns.map(r => r.ring ?? 0)).toFixed(1)} 环`)
lines.push(`  平均 每局 ${avg(okRuns.map(r => r.rounds ?? 0)).toFixed(1)} 轮 / ${avg(okRuns.map(r => r.fights ?? 0)).toFixed(1)} 场单层战；全网合计 ${totalFights} 场`)
lines.push('')
lines.push(`二、翻车环（失守 ${lost}）`)
for (const [key, count] of topN(lossRingMap, 12)) lines.push(`  ${key}  ${count}`)
if (lossRingMap.size === 0) lines.push('  无')
lines.push('')
lines.push('三、帅旗损耗')
lines.push(`  漏怪合计 ${totalLeaks} 次；失守局平均漏 ${avg(okRuns.filter(r => r.over && !r.won).map(r => r.leaks ?? 0)).toFixed(1)} 次`)
lines.push(`  按环：${[...leaksByRing.entries()].sort((a, b) => a[0] - b[0]).map(([ring, n]) => `${ring}环 ${n}`).join(' · ') || '—'}`)
lines.push('')
lines.push('四、各环节奏（进入 / 清空 / 平均轮 / 平均战斗 / 漏怪）')
const ringRows = [...clearByRing.values()].sort((a, b) => a.ring - b.ring)
for (const row of ringRows) {
    const rounds = roundsByRing.get(row.ring) ?? 0
    const fights = fightsByRing.get(row.ring) ?? 0
    lines.push(`  第 ${row.ring} 环（${row.kind}） 进入 ${row.total} · 清空 ${row.clear}（${pct(row.clear, row.total)}）· 轮 ${(rounds / row.total).toFixed(1)} · 战斗 ${(fights / row.total).toFixed(1)} · 漏怪 ${leaksByRing.get(row.ring) ?? 0}`)
}
if (ringRows.length === 0) lines.push('  无')
lines.push('')
lines.push('五、经济与卡池')
lines.push(`  中位数：金币 ${median(okRuns.map(r => r.gold ?? 0))} · 军团卡池 ${median(okRuns.map(r => r.pool ?? 0))} 张 · 公有牌堆 ${median(okRuns.map(r => r.deck ?? 0))} 张`)
lines.push(`  商店合计花费 ${shopSpend}（每局平均 ${avg(okRuns.map(r => r.shopSpend ?? 0)).toFixed(0)}）· 宝箱开出 ${chests} 次（每局 ${avg(okRuns.map(r => r.chests ?? 0)).toFixed(1)}）`)
lines.push(`  补给站构成：${topN(stationMap, 6).map(([k, n]) => `${k} ${n}`).join(' · ') || '—'}`)

// ── P6：节点 / 事件 / 经济 / 卡牌使用 ──
const nodeVisits = { event: 0, camp: 0, chest: 0, shop: 0 }
const eventCategories = new Map()
for (const run of okRuns) {
    for (const ring of run.ringsLog ?? []) {
        for (const s of ring.stations ?? []) {
            const [kind, detail] = String(s).split(':')
            if (kind in nodeVisits) nodeVisits[kind]++
            if (kind === 'event' && detail) eventCategories.set(detail, (eventCategories.get(detail) ?? 0) + 1)
        }
    }
}
const nodeTotal = nodeVisits.event + nodeVisits.camp + nodeVisits.chest
const eventTotal = [...eventCategories.values()].reduce((a, b) => a + b, 0)
const shopEntries = okRuns.flatMap(r => r.shopEntries ?? [])
const eventGold = okRuns.reduce((n, r) => n + (r.eventGold ?? 0), 0)
const battleGold = okRuns.reduce((n, r) => n + (r.battleGold ?? 0), 0)
const camps = okRuns.reduce((acc, r) => ({
    repair: acc.repair + (r.camps?.repair ?? 0),
    recruit: acc.recruit + (r.camps?.recruit ?? 0),
}), { repair: 0, recruit: 0 })
const spellMap = new Map()
for (const run of okRuns) {
    for (const [name, n] of Object.entries(run.spells ?? {})) spellMap.set(name, (spellMap.get(name) ?? 0) + n)
}
const plays = {
    tactics: okRuns.reduce((n, r) => n + (r.cardsPlayed?.tactics ?? 0), 0),
    skills: okRuns.reduce((n, r) => n + (r.cardsPlayed?.skills ?? 0), 0),
    equipment: okRuns.reduce((n, r) => n + (r.cardsPlayed?.equipment ?? 0), 0),
    extraHand: okRuns.reduce((n, r) => n + (r.cardsPlayed?.extraHand ?? 0), 0),
    deploys: okRuns.reduce((n, r) => n + (r.cardsPlayed?.deploys ?? 0), 0),
}
const poolKinds = { general: 0, spell: 0, tactic: 0, skill: 0, equipment: 0, extraHand: 0 }
for (const run of okRuns) {
    for (const [kind, n] of Object.entries(run.poolByKind ?? {})) {
        if (kind in poolKinds) poolKinds[kind] += n
    }
}
const startedPool = okRuns.reduce((n, r) => n + (r.startingPool ?? 0), 0)
const roundCapRings = okRuns.reduce(
    (n, r) => n + (r.ringsLog ?? []).filter(ring => ring.stoppedByRoundCap).length, 0)

lines.push('')
lines.push('六、节点占比（只统计实际走过的站；口径见 §2.1 边际占比）')
if (nodeTotal > 0) {
    lines.push(`  事件 ${pct(nodeVisits.event, nodeTotal)} · 营地 ${pct(nodeVisits.camp, nodeTotal)} · 宝箱 ${pct(nodeVisits.chest, nodeTotal)}（非商店 ${nodeTotal} 站）`)
    lines.push(`  目录：期望 事件 42.9% / 营地 32.8% / 宝箱 24.3%（商店环那一站按 52.8 / 27.8 / 19.4）`)
}
lines.push(`  商店进店 ${nodeVisits.shop} 次 · 宝箱 ${nodeVisits.chest} 次 · 营地 ${nodeVisits.camp} 次`)
lines.push('')
lines.push('七、事件小类占比（六类权重之和 100）')
if (eventTotal > 0) {
    for (const [name, n] of [...eventCategories.entries()].sort((a, b) => b[1] - a[1])) {
        lines.push(`  ${name} ${n}（${pct(n, eventTotal)}）`)
    }
} else {
    lines.push('  无')
}
lines.push('')
lines.push('八、经济拆分（P6 单店预算核对）')
lines.push(`  战斗金币 ${battleGold}（每局 ${avg(okRuns.map(r => r.battleGold ?? 0)).toFixed(0)}）· 事件金币 ${eventGold}（每局 ${avg(okRuns.map(r => r.eventGold ?? 0)).toFixed(0)}）`)
if (shopEntries.length > 0) {
    lines.push(`  进店时金币 中位 ${median(shopEntries.map(e => e.goldBefore))} · 均值 ${avg(shopEntries.map(e => e.goldBefore)).toFixed(0)}（理想 320，区间 260–380）`)
    lines.push(`  单店花费 中位 ${median(shopEntries.map(e => e.spend))} · 均值 ${avg(shopEntries.map(e => e.spend)).toFixed(0)} · 件数 均值 ${avg(shopEntries.map(e => e.bought)).toFixed(1)}`)
    for (const ring of [3, 6, 10]) {
        const list = shopEntries.filter(e => e.ring === ring)
        if (list.length === 0) continue
        lines.push(`    第 ${ring} 环：${list.length} 店 · 进店金币均值 ${avg(list.map(e => e.goldBefore)).toFixed(0)} · 花费均值 ${avg(list.map(e => e.spend)).toFixed(0)}`)
    }
} else {
    lines.push('  没有进过商店')
}
lines.push(`  营地：回耐久 ${camps.repair} / 招募 ${camps.recruit}`)
lines.push('')
lines.push('九、卡牌使用与卡池构成（平均数按局）')
lines.push(`  术法：${topN(spellMap, 10).map(([k, n]) => `${k} ${n}`).join(' · ') || '—'}`)
lines.push(`  战法 ${avg(okRuns.map(r => r.cardsPlayed?.tactics ?? 0)).toFixed(1)} / 技能 ${avg(okRuns.map(r => r.cardsPlayed?.skills ?? 0)).toFixed(1)} / 装备 ${avg(okRuns.map(r => r.cardsPlayed?.equipment ?? 0)).toFixed(1)} / 额外手牌 ${avg(okRuns.map(r => r.cardsPlayed?.extraHand ?? 0)).toFixed(1)} / 部署 ${avg(okRuns.map(r => r.cardsPlayed?.deploys ?? 0)).toFixed(1)}`)
if (startedPool > 0) {
    const totalPool = Object.values(poolKinds).reduce((a, b) => a + b, 0)
    lines.push(`  卡池构成（终局合计）：武将 ${pct(poolKinds.general, totalPool)} · 术法 ${pct(poolKinds.spell, totalPool)} · 战法 ${pct(poolKinds.tactic, totalPool)} · 技能 ${pct(poolKinds.skill, totalPool)} · 装备 ${pct(poolKinds.equipment, totalPool)} · 额外手牌 ${pct(poolKinds.extraHand, totalPool)}`)
}
lines.push(`  环内被轮数上限截断：${roundCapRings} 次（这是"不收敛"的直接信号，正常应为 0）`)
lines.push('')

if (crashed.length > 0) {
    lines.push('六、异常')
    for (const run of crashed) {
        lines.push(`  seed=${run.seed} ${run.kind}: ${run.error?.name ?? ''} ${run.error?.message ?? ''}`)
    }
    lines.push('')
}

const summary = lines.join('\n')
const summaryJsonPath = join(outDir, 'summary.json')
const summaryPath = join(outDir, 'summary.txt')
writeFileSync(summaryPath, `${summary}\n`)
writeFileSync(summaryJsonPath, `${JSON.stringify({
    params: { from, count: seeds.length, seeds, difficulty, maxRings, timeoutSec, concurrency, search: flags.has('search') },
    stats: {
        runs: records.length,
        completed: okRuns.length,
        crashed: crashed.length,
        cleared,
        lost,
        unfinished,
        clearRate: pct(cleared, okRuns.length),
        avgRing: avg(okRuns.map(r => r.ring ?? 0)),
        rounds: totalRounds,
        fights: totalFights,
        leaks: totalLeaks,
        lossRings: Object.fromEntries(lossRingMap),
        rings: ringRows.map(row => ({
            ring: row.ring,
            kind: row.kind,
            entered: row.total,
            cleared: row.clear,
            clearRate: pct(row.clear, row.total),
            avgRounds: (roundsByRing.get(row.ring) ?? 0) / row.total,
            avgFights: (fightsByRing.get(row.ring) ?? 0) / row.total,
            leaks: leaksByRing.get(row.ring) ?? 0,
        })),
        medianGold: median(okRuns.map(r => r.gold ?? 0)),
        medianPool: median(okRuns.map(r => r.pool ?? 0)),
        medianDeck: median(okRuns.map(r => r.deck ?? 0)),
        shopSpend,
        chests,
        stations: Object.fromEntries(stationMap),
        nodes: nodeVisits,
        nodeShares: {
            event: nodeTotal > 0 ? nodeVisits.event / nodeTotal : 0,
            camp: nodeTotal > 0 ? nodeVisits.camp / nodeTotal : 0,
            chest: nodeTotal > 0 ? nodeVisits.chest / nodeTotal : 0,
        },
        eventCategories: Object.fromEntries(eventCategories),
        economy: {
            battleGold,
            eventGold,
            shopEntries,
            camps,
            medianGoldAtShop: median(shopEntries.map(e => e.goldBefore)),
            medianShopSpend: median(shopEntries.map(e => e.spend)),
            avgShopBought: avg(shopEntries.map(e => e.bought)),
        },
        play: plays,
        poolKinds,
        roundCapRings,
    },
    runs: records,
}, null, 2)}\n`)

console.log('')
console.log(summary)
console.log(`summary：${summaryPath}`)

if (crashed.length > 0) {
    console.error(`有 ${crashed.length} 局崩溃 / 超时，见 ${crashesPath}`)
    process.exit(1)
}

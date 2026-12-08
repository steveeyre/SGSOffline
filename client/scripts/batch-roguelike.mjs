#!/usr/bin/env node
/**
 * 爬塔批量自对弈：逐种子 spawn 一局完整爬塔，汇总胜率、翻车层、失败原因与构筑选取。
 *
 *   npm run selfplay:roguelike -- --from=1000 --count=10
 *   npm run selfplay:roguelike -- --from=1000 --count=8 --difficulty=3
 *   npm run selfplay:roguelike -- --seeds=1001,1002 --per-act=6      # 冒烟：每幕只走 6 节点
 *
 * 产物：<out>/summary.txt、summary.json、runs.jsonl、crashes.jsonl
 *
 * 口径：玩家方也由 AI 接管，所以这里测的是「规则与数值能否被合理利用」，
 * 不是人类操作水平。默认关闭重搜索（PIMC / rollout），否则单步能拖到分钟级。
 */
import { build } from 'esbuild'
import { execFile } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const entry = join(clientDir, 'checks', 'modes', 'Roguelike', '_batch-roguelike.ts')
const bundle = join(clientDir, 'node_modules', '.cache', '_batch-roguelike.cjs')

const VALUE_KEYS = new Set([
    'from', 'count', 'seeds', 'difficulty', 'per-act', 'max-rounds',
    'timeout', 'concurrency', 'out',
])
const FLAGS = new Set(['search', 'help'])

function usage() {
    return [
        '爬塔批量自对弈：多 seed 跑完整单局，统计通关率、翻车层与构筑选取',
        '',
        '用法：',
        '  npm run selfplay:roguelike -- --from=1000 --count=10',
        '  npm run selfplay:roguelike -- --seeds=1001,1002 --per-act=6 --concurrency=2',
        '',
        '参数：',
        '  --from=N          起始种子（默认 1000）',
        '  --count=N         种子数（默认 8）',
        '  --seeds=1,2,3     指定种子列表，优先于 --from/--count',
        '  --difficulty=N    难度 1–6（默认 1）',
        '  --per-act=N       每幕最多推进的节点数（默认 16，等于走满一幕）',
        '  --max-rounds=N    单场战斗轮次上限（默认 20）',
        '  --timeout=S       单局超时秒数（默认 300）',
        '  --concurrency=N   并行局数（默认 3）',
        '  --out=DIR         产物目录（默认 .batch/roguelike-<时间>）',
        '  --search          打开引擎重搜索（慢，默认关闭）',
        '  --help            显示本帮助',
        '',
        '退出码：0 = 全部单局跑完；1 = 出现崩溃 / 超时 / 非合法输出。',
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
let perAct
let maxRounds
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
    difficulty = Math.min(6, integer('difficulty', 1, 1))
    perAct = integer('per-act', 16, 1)
    maxRounds = integer('max-rounds', 20, 1)
    timeoutSec = integer('timeout', 300, 5)
    concurrency = Math.max(1, integer('concurrency', 3, 1))
} catch (error) {
    console.error(`参数错误：${error.message}\n\n${usage()}`)
    process.exit(2)
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outDir = values.out
    ? join(clientDir, values.out)
    : join(clientDir, '.batch', `roguelike-${stamp}`)
mkdirSync(outDir, { recursive: true })
const runsPath = join(outDir, 'runs.jsonl')
const crashesPath = join(outDir, 'crashes.jsonl')
const summaryPath = join(outDir, 'summary.txt')
const summaryJsonPath = join(outDir, 'summary.json')
writeFileSync(runsPath, '')
writeFileSync(crashesPath, '')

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

console.log(`爬塔批量自对弈 · 种子 ${seeds[0]}..${seeds[seeds.length - 1]}（${seeds.length}）· 难度 ${difficulty} · 每幕 ${perAct} 节点 · 搜索 ${flags.has('search') ? 'on' : 'off'}`)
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
        const args = [
            bundle,
            `--seed=${seed}`,
            `--difficulty=${difficulty}`,
            `--per-act=${perAct}`,
            `--max-rounds=${maxRounds}`,
        ]
        if (flags.has('search')) args.push('--search')
        execFile(process.execPath, args, {
            timeout: timeoutSec * 1000,
            maxBuffer: 8 * 1024 * 1024,
        }, (error, stdout, stderr) => {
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
            ? `${record.cleared ? '通关' : record.defeated ? '覆灭' : record.truncated ? '截断' : '未结束'} 第${record.act}幕-第${record.layer}层 战斗${record.battles}（胜${record.wins}）`
            : `${record.kind}`
        console.log(`  [${records.length}/${seeds.length}] seed=${record.seed} ${where}`)
    }
}

await Promise.all(Array.from({ length: Math.min(concurrency, seeds.length) }, () => worker()))

records.sort((a, b) => a.seed - b.seed)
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
const topN = (map, n = 8) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)

const okRuns = records.filter(r => r.ok)
const crashed = records.filter(r => !r.ok)
const cleared = okRuns.filter(r => r.cleared).length
const defeated = okRuns.filter(r => r.defeated).length
const truncated = okRuns.filter(r => r.truncated).length
const totalBattles = okRuns.reduce((n, r) => n + (r.battles ?? 0), 0)
const totalWins = okRuns.reduce((n, r) => n + (r.wins ?? 0), 0)

const defeatLayerMap = new Map()
const lossReasonMap = new Map()
const kindMap = new Map()
const tacticMap = new Map()
const mainMap = new Map()
const bossMap = new Map()
const tacticCategoryMap = new Map()
for (const run of okRuns) {
    if (run.defeated) {
        const key = `第${run.act}幕-第${run.layer}层`
        defeatLayerMap.set(key, (defeatLayerMap.get(key) ?? 0) + 1)
    }
    if (run.lossReason) {
        const reason = String(run.lossReason)
            .replace(/【[^】]*】/g, '【】')
            .replace(/seed\s*\d+/g, 'seed #')
        lossReasonMap.set(reason, (lossReasonMap.get(reason) ?? 0) + 1)
    }
    for (const battle of run.battlesLog ?? []) {
        const stat = kindMap.get(battle.kind) ?? { win: 0, total: 0 }
        stat.total++
        if (battle.outcome === 'win') stat.win++
        kindMap.set(battle.kind, stat)
    }
    for (const tactic of run.tactics ?? []) tacticMap.set(tactic, (tacticMap.get(tactic) ?? 0) + 1)
    for (const cat of run.tacticCategories ?? []) tacticCategoryMap.set(cat, (tacticCategoryMap.get(cat) ?? 0) + 1)
    if (run.main) mainMap.set(run.main, (mainMap.get(run.main) ?? 0) + 1)
    for (const label of run.bossLabels ?? []) bossMap.set(label, (bossMap.get(label) ?? 0) + 1)
}

const lines = []
lines.push(`爬塔批量自对弈 · 种子 ${seeds[0]}..${seeds[seeds.length - 1]}（${seeds.length}）· 难度 ${difficulty} · 每幕 ${perAct} 节点 · 搜索 ${flags.has('search') ? 'on' : 'off'}`)
lines.push(`产物目录：${outDir}`)
lines.push('')
lines.push('一、结果')
lines.push(`  跑完 ${okRuns.length} / ${records.length} · 异常 ${crashed.length}`)
lines.push(`  通关 ${cleared}（${pct(cleared, okRuns.length)}）· 覆灭 ${defeated} · 截断 ${truncated}`)
lines.push(`  平均到达 第 ${avg(okRuns.map(r => r.act ?? 0)).toFixed(1)} 幕第 ${avg(okRuns.map(r => r.layer ?? 0)).toFixed(1)} 层`)
lines.push(`  战斗 ${totalBattles} 场，胜 ${totalWins}（${pct(totalWins, totalBattles)}）`)
lines.push('')

lines.push(`二、翻车位置（覆灭 ${defeated}）`)
for (const [key, count] of topN(defeatLayerMap, 12)) lines.push(`  ${key}  ${count}`)
if (defeatLayerMap.size === 0) lines.push('  无')
lines.push('')

lines.push('三、失败原因')
for (const [reason, count] of topN(lossReasonMap, 10)) lines.push(`  ${count}× ${reason}`)
if (lossReasonMap.size === 0) lines.push('  无')
lines.push('')

lines.push('四、节点胜率')
for (const [kind, stat] of [...kindMap.entries()].sort((a, b) => b[1].total - a[1].total)) {
    lines.push(`  ${kind}  ${stat.win}/${stat.total}（${pct(stat.win, stat.total)}）`)
}
lines.push('')

lines.push('五、构筑')
lines.push(`  主将：${topN(mainMap, 6).map(([id, n]) => `${id} ${n}`).join(' · ') || '—'}`)
lines.push(`  战法选取 Top：${topN(tacticMap, 12).map(([name, n]) => `${name} ${n}`).join(' · ') || '—'}`)
lines.push(`  战法分类：${topN(tacticCategoryMap, 6).map(([cat, n]) => `${cat} ${n}`).join(' · ') || '—'}`)
lines.push(`  中位数：金币 ${median(okRuns.map(r => r.gold ?? 0))} · 牌堆 ${median(okRuns.map(r => r.deck ?? 0))} 张 · 战法 ${median(okRuns.map(r => r.tacticsCount ?? 0))} 个 · 节点 ${median(okRuns.map(r => r.nodes ?? 0))}`)
lines.push('')

lines.push('六、首领分布')
for (const [label, count] of topN(bossMap, 12)) lines.push(`  ${label}  ${count}`)
if (bossMap.size === 0) lines.push('  无（没有走到首领）')
lines.push('')

if (crashed.length > 0) {
    lines.push('七、异常')
    for (const run of crashed) {
        lines.push(`  seed=${run.seed} ${run.kind}: ${run.error?.name ?? ''} ${run.error?.message ?? ''}`)
    }
    lines.push('')
}

const summary = lines.join('\n')
writeFileSync(summaryPath, `${summary}\n`)
writeFileSync(summaryJsonPath, `${JSON.stringify({
    params: {
        from, count: seeds.length, seeds, difficulty, perAct, maxRounds, timeoutSec, concurrency,
        search: flags.has('search'),
    },
    stats: {
        runs: records.length,
        completed: okRuns.length,
        crashed: crashed.length,
        cleared,
        defeated,
        truncated,
        clearRate: pct(cleared, okRuns.length),
        battles: totalBattles,
        battleWins: totalWins,
        avgAct: avg(okRuns.map(r => r.act ?? 0)),
        avgLayer: avg(okRuns.map(r => r.layer ?? 0)),
        medianGold: median(okRuns.map(r => r.gold ?? 0)),
        medianDeck: median(okRuns.map(r => r.deck ?? 0)),
        medianTactics: median(okRuns.map(r => r.tacticsCount ?? 0)),
        defeatLayers: Object.fromEntries(defeatLayerMap),
        lossReasons: Object.fromEntries(lossReasonMap),
        byKind: Object.fromEntries([...kindMap.entries()].map(([k, v]) => [k, { ...v, rate: pct(v.win, v.total) }])),
        tactics: Object.fromEntries(tacticMap),
        tacticCategories: Object.fromEntries(tacticCategoryMap),
        mains: Object.fromEntries(mainMap),
        bosses: Object.fromEntries(bossMap),
    },
    runs: records,
}, null, 2)}\n`)

// ── 数据面板：单文件 HTML，不依赖外部 CDN ──
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]))
const barList = (entries, cls = 'bar') => {
    if (entries.length === 0) return '<p class="empty">暂无数据</p>'
    const max = Math.max(...entries.map(([, n]) => n), 1)
    return `<div class="bars">${entries.map(([label, n]) => `
        <div class="bar-row">
            <span class="bar-label">${escapeHtml(label)}</span>
            <span class="bar-track"><span class="${cls}" style="width:${Math.round((n / max) * 100)}%"></span></span>
            <span class="bar-value">${n}</span>
        </div>`).join('')}</div>`
}
const categoryEntries = ['输出', '防御', '续航', '控制', '牌堆', '经济', '未分类']
    .map(cat => [cat, tacticCategoryMap.get(cat) ?? 0])
    .filter(([, n]) => n > 0)
const kindEntries = [...kindMap.entries()].sort((a, b) => b[1].total - a[1].total)
    .map(([kind, stat]) => [kind, stat.total])
const layerEntries = topN(defeatLayerMap, 12)
const tacticEntries = topN(tacticMap, 15)
const runRows = records.map((r) => {
    const status = !r.ok ? r.kind : r.cleared ? '通关' : r.defeated ? '覆灭' : r.truncated ? '截断' : '未结束'
    const cls = r.ok ? (r.cleared ? 'good' : r.defeated ? 'bad' : 'warn') : 'bad'
    return `<tr>
        <td>${r.seed}</td>
        <td><span class="pill ${cls}">${escapeHtml(status)}</span></td>
        <td>${r.act ?? '—'} 幕 ${r.layer ?? '—'} 层</td>
        <td>${r.wins ?? 0}/${r.battles ?? 0}</td>
        <td>${r.gold ?? 0}</td>
        <td>${r.deck ?? 0}</td>
        <td>${(r.tactics ?? []).map(escapeHtml).join('、') || '—'}</td>
    </tr>`
}).join('')
const dashboardHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>爬塔批量自对弈 · 数据面板</title>
<style>
    :root { color-scheme: dark; --bg:#141210; --panel:#1e1b17; --line:#3a3329; --gold:#c9a227; --red:#c2543f; --green:#6f9c6a; --blue:#6c8fb5; --text:#ece3d2; --muted:#a89b86; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px clamp(16px, 4vw, 48px) 64px; background: var(--bg); color: var(--text); font: 14px/1.6 "Noto Serif SC", "Songti SC", Georgia, serif; }
    h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: .08em; color: var(--gold); }
    .sub { color: var(--muted); font-size: 13px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 24px 0; }
    .kpi { padding: 14px 16px; border: 1px solid var(--line); border-radius: 10px; background: linear-gradient(160deg, #24201a, var(--panel)); }
    .kpi b { display: block; font-size: 28px; color: var(--gold); line-height: 1.2; }
    .kpi span { font-size: 12px; color: var(--muted); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
    section { padding: 16px 18px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); }
    section h2 { margin: 0 0 12px; font-size: 15px; letter-spacing: .06em; color: #d8c9ad; font-weight: 600; }
    .bars { display: grid; gap: 8px; }
    .bar-row { display: grid; grid-template-columns: 96px 1fr 40px; gap: 8px; align-items: center; }
    .bar-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12px; }
    .bar-track { height: 9px; overflow: hidden; border-radius: 99px; background: #2c2720; }
    .bar { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #8a6a20, var(--gold)); }
    .bar.green { background: linear-gradient(90deg, #3f5f3d, var(--green)); }
    .bar.blue { background: linear-gradient(90deg, #3c5068, var(--blue)); }
    .bar.red { background: linear-gradient(90deg, #6e2f25, var(--red)); }
    .bar-value { text-align: right; font-size: 12px; color: #d8c9ad; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 7px 8px; border-bottom: 1px solid #2c2720; text-align: left; vertical-align: top; }
    th { color: var(--muted); font-weight: 500; }
    td:nth-child(2), td:nth-child(4) { white-space: nowrap; }
    .pill { padding: 1px 8px; border-radius: 99px; font-size: 11px; border: 1px solid currentColor; }
    .pill.good { color: var(--green); } .pill.bad { color: var(--red); } .pill.warn { color: var(--gold); }
    .empty { color: var(--muted); margin: 0; }
    @media (max-width: 720px) { .bar-row { grid-template-columns: 74px 1fr 32px; } }
</style>
</head>
<body>
<h1>爬塔批量自对弈 · 数据面板</h1>
<div class="sub">种子 ${seeds[0]}–${seeds[seeds.length - 1]}（${seeds.length} 局）· 难度 ${difficulty} · 每幕 ${perAct} 节点 · 搜索 ${flags.has('search') ? 'on' : 'off'} · 生成于 ${escapeHtml(new Date().toLocaleString('zh-CN'))}</div>
<div class="kpis">
    <div class="kpi"><b>${pct(cleared, okRuns.length)}</b><span>通关率（${cleared}/${okRuns.length}）</span></div>
    <div class="kpi"><b>${pct(totalWins, totalBattles)}</b><span>战斗胜率（${totalWins}/${totalBattles}）</span></div>
    <div class="kpi"><b>${avg(okRuns.map(r => r.act ?? 0)).toFixed(1)} 幕</b><span>平均到达（第 ${avg(okRuns.map(r => r.layer ?? 0)).toFixed(1)} 层）</span></div>
    <div class="kpi"><b>${crashed.length}</b><span>崩溃 / 超时</span></div>
    <div class="kpi"><b>${median(okRuns.map(r => r.tacticsCount ?? 0))}</b><span>战法中位数</span></div>
</div>
<div class="grid">
    <section><h2>翻车位置</h2>${barList(layerEntries, 'bar red')}</section>
    <section><h2>节点战斗量</h2>${barList(kindEntries, 'bar blue')}</section>
    <section><h2>战法分类分布</h2>${barList(categoryEntries, 'bar green')}</section>
    <section><h2>战法选取 Top 15</h2>${barList(tacticEntries)}</section>
    <section><h2>失败原因</h2>${barList(topN(lossReasonMap, 10), 'bar red')}</section>
    <section><h2>首领分布</h2>${barList(topN(bossMap, 10), 'bar blue')}</section>
</div>
<section style="margin-top:16px"><h2>逐局结果</h2>
<table>
    <thead><tr><th>种子</th><th>结果</th><th>位置</th><th>战斗</th><th>金币</th><th>牌堆</th><th>战法</th></tr></thead>
    <tbody>${runRows || '<tr><td colspan="7" class="empty">没有跑完的局</td></tr>'}</tbody>
</table>
</section>
</body>
</html>`
const dashboardPath = join(outDir, 'dashboard.html')
writeFileSync(dashboardPath, dashboardHtml)


console.log('')
console.log(summary)
console.log('')
console.log(`summary：${summaryPath}`)
console.log(`数据面板：${dashboardPath}`)

if (crashed.length > 0) {
    console.error(`有 ${crashed.length} 局崩溃 / 超时，见 ${crashesPath}`)
    process.exit(1)
}

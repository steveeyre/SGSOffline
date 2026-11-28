#!/usr/bin/env node
/**
 * 从历史自对弈记录中挖掘武将配合（同阵营双人/三人组合）。
 *
 *   node scripts/analyze-synergy.mjs
 *   node scripts/analyze-synergy.mjs --roots=client/.batch,ai-review/runs --min-pair=20
 *
 * 输入：各批次产物里的 games.jsonl（需要 final.generals 与 winner）。
 * 输出：ai-review/synergy/synergy.json（按场次阈值过滤后的组合统计）。
 *
 * 口径：
 * - 同一 (将池, 种子, 双方阵容) 只计一次，保留最后一次跑出的结果，避免同局被不同补丁重复计数。
 * - 期望胜率来自个体武将 logistic 模型（武将实力 + 将池偏置 + fast 偏置，L2 正则），
 *   用 5 折 OOF 预测，组合效应 = 观测胜率 − 模型期望，避免把“强将扎堆”当成配合。
 * - 显著性按二项近似 z 值，并在所有入榜组合上做 BH-FDR；q 值不显著时只能算候选趋势。
 * - 位置（主帅/前锋）与批次分布一并输出，用于识别“组合效应其实是位置效应”。
 */
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = join(clientDir, '..')
const require = createRequire(import.meta.url)
const engineDir = join(clientDir, 'src', 'engine')

function parseArgs(argv) {
    const values = {}
    for (let i = 0; i < argv.length; i++) {
        const token = argv[i]
        if (!token.startsWith('--')) throw new Error(`未知参数：${token}`)
        const body = token.slice(2)
        const eq = body.indexOf('=')
        if (eq >= 0) {
            values[body.slice(0, eq)] = body.slice(eq + 1)
            continue
        }
        const next = argv[++i]
        if (next === undefined || next.startsWith('--')) throw new Error(`${token} 缺少取值`)
        values[body] = next
    }
    return values
}

function positive(name, fallback) {
    const raw = values[name]
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value <= 0) throw new Error(`--${name} 需为正整数`)
    return value
}

let values
try {
    values = parseArgs(process.argv.slice(2))
} catch (error) {
    console.error(`参数错误：${error.message}`)
    process.exit(2)
}
if (process.argv.includes('--help')) {
    console.log([
        '用法：node scripts/analyze-synergy.mjs [--roots=...] [--out=...] [--min-pair=20] [--min-trio=10]',
        '  --roots     逗号分隔的批次根目录（默认 client/.batch,ai-review/runs）',
        '  --out       输出 JSON（默认 ai-review/synergy/synergy.json）',
        '  --min-pair  双人组合入榜所需最少场次（默认 20）',
        '  --min-trio  三人阵容入榜所需最少场次（默认 10）',
    ].join('\n'))
    process.exit(0)
}

const roots = (values.roots ?? 'client/.batch,ai-review/runs').split(',').map((x) => x.trim()).filter(Boolean)
const outPath = resolve(repoDir, values.out ?? 'ai-review/synergy/synergy.json')
const MIN_PAIR = positive('min-pair', 20)
const MIN_TRIO = positive('min-trio', 10)

// ── 武将元数据：直接打包 engine 导出，保证与当前代码同一份名单 ──
const metaBundle = join(clientDir, 'node_modules', '.cache', 'synergy-meta.cjs')
mkdirSync(dirname(metaBundle), { recursive: true })
await build({
    stdin: {
        contents: `
            import { GENERALS } from './generals'
            import { GENERAL_ARCHETYPE_LIST } from './general-archetypes'
            module.exports = {
                generals: GENERALS.map((g) => ({
                    id: g.id, name: g.name, maxHp: g.maxHp,
                    skills: g.skills.map((s) => ({ name: s.name, description: s.description })),
                })),
                archetypes: GENERAL_ARCHETYPE_LIST,
            }
        `,
        resolveDir: engineDir,
        loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: metaBundle,
    logLevel: 'warning',
})
const meta = require(metaBundle)
const NAME = new Map(meta.generals.map((g) => [g.id, g.name]))
const GEN = new Map(meta.generals.map((g) => [g.id, g]))
const ARCH = new Map(meta.archetypes.map(([id, cat, sub, tags]) => [id, { cat, sub, tags: tags ?? [] }]))

function walk(dir, acc = []) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === 'dist') continue
            walk(path, acc)
        } else if (entry.name === 'games.jsonl') {
            acc.push(path)
        }
    }
    return acc
}

const files = []
for (const root of roots) {
    const abs = resolve(repoDir, root)
    if (!existsSync(abs)) continue
    for (const file of walk(abs)) files.push({ file, mtime: statSync(file).mtimeMs })
}
files.sort((a, b) => a.mtime - b.mtime)

function sourceOf(file) {
    const rel = file.slice(repoDir.length + 1).replace(/\\/g, '/')
    const parts = rel.split('/')
    if (parts[0] === 'client' && parts[1] === '.batch') return parts[2] ?? '.batch'
    if (parts[0] === 'ai-review' && parts[1] === 'runs') return parts[2] ?? 'runs'
    return parts[0]
}

// ── 读入并去重 ──
const games = new Map()
let raw = 0
let skipped = 0
for (const { file } of files) {
    const source = sourceOf(file)
    for (const line of readFileSync(file, 'utf8').split('\n')) {
        if (!line.trim()) continue
        raw++
        let record
        try {
            record = JSON.parse(line)
        } catch {
            skipped++
            continue
        }
        if (!record.final || !Array.isArray(record.final.generals) || record.final.generals.length !== 6) { skipped++; continue }
        if (record.winner !== 'warm' && record.winner !== 'cool') { skipped++; continue }
        if (!record.pool || !record.seed) { skipped++; continue }
        const lineup = record.final.generals.map((g) => `${g.faction[0]}${g.role[0]}:${g.id}`).sort().join(',')
        games.set(`${record.pool}|${record.seed}|${lineup}`, {
            pool: record.pool,
            seed: record.seed,
            fast: record.fast === true,
            winner: record.winner,
            rounds: record.rounds ?? 0,
            source,
            generals: record.final.generals.map((g) => ({
                id: g.id,
                faction: g.faction,
                role: g.role,
                alive: g.alive === true,
            })),
        })
    }
}

const all = [...games.values()]
const byPool = {}
const bySource = {}
for (const game of all) {
    byPool[game.pool] = (byPool[game.pool] ?? 0) + 1
    bySource[game.source] = (bySource[game.source] ?? 0) + 1
}

// ── 个体模型 ──
const gidSet = new Set()
for (const game of all) for (const g of game.generals) gidSet.add(g.id)
const gids = [...gidSet].sort()
const gi = new Map(gids.map((id, i) => [id, i]))
const pools = [...new Set(all.map((g) => g.pool))].sort()
const pi = new Map(pools.map((p, i) => [p, i]))
const FAST_INDEX = gids.length + pools.length
const DIM = FAST_INDEX + 1

const samples = all.map((game) => ({
    y: game.winner === 'warm' ? 1 : 0,
    warm: game.generals.filter((g) => g.faction === 'warm').map((g) => gi.get(g.id)),
    cool: game.generals.filter((g) => g.faction === 'cool').map((g) => gi.get(g.id)),
    pool: pi.get(game.pool),
    fast: game.fast ? 1 : 0,
}))

const sigmoid = (z) => 1 / (1 + Math.exp(-z))
function linear(theta, sample) {
    let z = theta[gids.length + sample.pool]
    if (sample.fast) z += theta[FAST_INDEX]
    for (const i of sample.warm) z += theta[i]
    for (const i of sample.cool) z -= theta[i]
    return z
}

function fit(rows, { lambda = 5, iters = 1500, lr = 0.05 } = {}) {
    const theta = new Float64Array(DIM)
    const m = new Float64Array(DIM)
    const v = new Float64Array(DIM)
    const grad = new Float64Array(DIM)
    const n = rows.length
    for (let it = 1; it <= iters; it++) {
        grad.fill(0)
        for (const sample of rows) {
            const w = sigmoid(linear(theta, sample)) - sample.y
            grad[gids.length + sample.pool] += w
            if (sample.fast) grad[FAST_INDEX] += w
            for (const i of sample.warm) grad[i] += w
            for (const i of sample.cool) grad[i] -= w
        }
        for (let d = 0; d < DIM; d++) {
            let g = grad[d] / n
            if (d < gids.length) g += (lambda / n) * theta[d]
            m[d] = 0.9 * m[d] + 0.1 * g
            v[d] = 0.999 * v[d] + 0.001 * g * g
            const mh = m[d] / (1 - 0.9 ** it)
            const vh = v[d] / (1 - 0.999 ** it)
            theta[d] -= lr * mh / (Math.sqrt(vh) + 1e-8)
        }
    }
    return theta
}

// 按种子分折做 OOF，避免同一局的不同跑法同时进训练与验证
const foldOf = (seed) => ((seed * 2654435761) >>> 0) % 5
const oof = new Float64Array(samples.length)
for (let fold = 0; fold < 5; fold++) {
    const train = samples.filter((_, i) => foldOf(all[i].seed) !== fold)
    const theta = fit(train)
    samples.forEach((sample, i) => {
        if (foldOf(all[i].seed) === fold) oof[i] = sigmoid(linear(theta, sample))
    })
}
const finalTheta = fit(samples)

let aucSum = 0
let positives = 0
let negatives = 0
{
    const ranked = samples.map((sample, i) => ({ y: sample.y, p: oof[i] })).sort((a, b) => a.p - b.p)
    for (const row of ranked) {
        if (row.y === 0) negatives++
        else { aucSum += negatives; positives++ }
    }
}
const auc = aucSum / (positives * negatives)
const baseRate = samples.reduce((sum, sample) => sum + sample.y, 0) / samples.length
const baseLogloss = -(baseRate * Math.log(baseRate) + (1 - baseRate) * Math.log(1 - baseRate))
let oofLogloss = 0
for (let i = 0; i < samples.length; i++) {
    const p = Math.min(1 - 1e-9, Math.max(1e-9, oof[i]))
    oofLogloss += -(samples[i].y * Math.log(p) + (1 - samples[i].y) * Math.log(1 - p))
}
oofLogloss /= samples.length

function erf(x) {
    const sign = x < 0 ? -1 : 1
    x = Math.abs(x)
    const t = 1 / (1 + 0.3275911 * x)
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
    return sign * y
}
function pTwoSided(z) {
    return 2 * (1 - 0.5 * (1 + erf(Math.abs(z) / Math.SQRT2)))
}
function wilson(wins, n, z = 1.96) {
    if (n === 0) return [0, 0]
    const p = wins / n
    const d = 1 + (z * z) / n
    const c = p + (z * z) / (2 * n)
    const s = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))
    return [(c - s) / d, (c + s) / d]
}
function bhFdr(rows) {
    const sorted = [...rows].sort((a, b) => a.p - b.p)
    let prev = 1
    for (let k = sorted.length - 1; k >= 0; k--) {
        const q = Math.min(prev, (sorted[k].p * sorted.length) / (k + 1))
        sorted[k].q = q
        prev = q
    }
}

// ── 个体统计 ──
const solo = new Map()
for (const game of all) {
    for (const g of game.generals) {
        const row = solo.get(g.id) ?? { id: g.id, n: 0, wins: 0, alive: 0, byPool: {} }
        row.n++
        const win = game.winner === g.faction
        if (win) row.wins++
        if (g.alive) row.alive++
        const p = row.byPool[game.pool] ?? { n: 0, wins: 0 }
        p.n++
        if (win) p.wins++
        row.byPool[game.pool] = p
        solo.set(g.id, row)
    }
}

// ── 双人组合 ──
const pairMap = new Map()
for (let i = 0; i < all.length; i++) {
    const game = all[i]
    for (const faction of ['warm', 'cool']) {
        const team = game.generals.filter((g) => g.faction === faction)
        const p = faction === 'warm' ? oof[i] : 1 - oof[i]
        const win = game.winner === faction ? 1 : 0
        for (let a = 0; a < team.length; a++) {
            for (let b = a + 1; b < team.length; b++) {
                const id = [team[a].id, team[b].id].sort().join('+')
                const row = pairMap.get(id) ?? {
                    id, n: 0, wins: 0, sumP: 0, sumPq: 0, aliveBoth: 0,
                    roles: {}, byPool: {}, bySource: {}, sources: new Set(),
                }
                row.n++
                row.wins += win
                row.sumP += p
                row.sumPq += p * (1 - p)
                if (team[a].alive && team[b].alive) row.aliveBoth++
                const roleKey = [team[a].role, team[b].role].sort().join('+')
                row.roles[roleKey] = (row.roles[roleKey] ?? 0) + 1
                for (const [bucket, key] of [[row.byPool, game.pool], [row.bySource, game.source]]) {
                    bucket[key] = bucket[key] ?? { n: 0, wins: 0, sumP: 0 }
                    bucket[key].n++
                    bucket[key].wins += win
                    bucket[key].sumP += p
                }
                row.sources.add(game.source)
                pairMap.set(id, row)
            }
        }
    }
}

const pairs = []
for (const row of pairMap.values()) {
    if (row.n < MIN_PAIR) continue
    const obs = row.wins / row.n
    const exp = row.sumP / row.n
    const z = (row.wins - row.sumP) / Math.sqrt(Math.max(1e-9, row.sumPq))
    const tested = [...row.sources].filter((s) => row.bySource[s].n >= 10)
    pairs.push({
        id: row.id,
        ids: row.id.split('+'),
        pair: row.id.split('+').map((id) => NAME.get(id) ?? id).join(' + '),
        n: row.n,
        wins: row.wins,
        obs,
        exp,
        lift: obs - exp,
        z,
        p: pTwoSided(z),
        ci: wilson(row.wins, row.n),
        aliveBothRate: row.aliveBoth / row.n,
        roles: row.roles,
        byPool: row.byPool,
        bySource: row.bySource,
        sourceCount: row.sources.size,
        sourceTested: tested.length,
        sourcePositive: tested.filter((s) => row.bySource[s].wins / row.bySource[s].n > row.bySource[s].sumP / row.bySource[s].n).length,
    })
}
bhFdr(pairs)
// 条件对比：同一名武将在场时，“搭档是对方”与“搭档不是对方”的胜率差
const soloWins = new Map([...solo.values()].map((row) => [row.id, { n: row.n, wins: row.wins }]))
for (const row of pairs) {
    row.conditional = {}
    for (const [self, other] of [[row.ids[0], row.ids[1]], [row.ids[1], row.ids[0]]]) {
        void other
        const total = soloWins.get(self)
        const withoutN = total.n - row.n
        if (withoutN < 30) continue
        const withoutWins = total.wins - row.wins
        const withoutRate = withoutWins / withoutN
        const diff = row.obs - withoutRate
        const se = Math.sqrt(row.obs * (1 - row.obs) / row.n + withoutRate * (1 - withoutRate) / withoutN)
        row.conditional[self] = { withoutN, withoutWins, withoutRate, diff, z: diff / se }
    }
}
for (const row of pairs) delete row.wins

// ── 三人阵容 ──
const trioMap = new Map()
for (let i = 0; i < all.length; i++) {
    const game = all[i]
    for (const faction of ['warm', 'cool']) {
        const ids = game.generals.filter((g) => g.faction === faction).map((g) => g.id).sort()
        const key = `${game.pool}|${ids.join('+')}`
        const p = faction === 'warm' ? oof[i] : 1 - oof[i]
        const row = trioMap.get(key) ?? { key, pool: game.pool, ids, n: 0, wins: 0, sumP: 0, sumPq: 0, sources: new Set() }
        row.n++
        row.wins += game.winner === faction ? 1 : 0
        row.sumP += p
        row.sumPq += p * (1 - p)
        row.sources.add(game.source)
        trioMap.set(key, row)
    }
}
const trios = []
for (const row of trioMap.values()) {
    if (row.n < MIN_TRIO) continue
    const z = (row.wins - row.sumP) / Math.sqrt(Math.max(1e-9, row.sumPq))
    trios.push({
        pool: row.pool,
        ids: row.ids,
        team: row.ids.map((id) => NAME.get(id) ?? id).join(' + '),
        n: row.n,
        wins: row.wins,
        obs: row.wins / row.n,
        exp: row.sumP / row.n,
        lift: row.wins / row.n - row.sumP / row.n,
        z,
        p: pTwoSided(z),
        ci: wilson(row.wins, row.n),
        sourceCount: row.sources.size,
    })
}
bhFdr(trios)

// ── 流派配对（只统计已登记流派的武将；未登记者记为空串）──
const categoryMap = new Map()
for (let i = 0; i < all.length; i++) {
    const game = all[i]
    for (const faction of ['warm', 'cool']) {
        const team = game.generals.filter((g) => g.faction === faction)
        const p = faction === 'warm' ? oof[i] : 1 - oof[i]
        const win = game.winner === faction ? 1 : 0
        for (let a = 0; a < team.length; a++) {
            for (let b = a + 1; b < team.length; b++) {
                const ca = ARCH.get(team[a].id)?.cat ?? ''
                const cb = ARCH.get(team[b].id)?.cat ?? ''
                const key = [ca || '未登记', cb || '未登记'].sort().join('+')
                const row = categoryMap.get(key) ?? { key, n: 0, wins: 0, sumP: 0, sumPq: 0, byPool: {} }
                row.n++
                row.wins += win
                row.sumP += p
                row.sumPq += p * (1 - p)
                const bucket = row.byPool[game.pool] ?? { n: 0, wins: 0 }
                bucket.n++
                bucket.wins += win
                row.byPool[game.pool] = bucket
                categoryMap.set(key, row)
            }
        }
    }
}
const categories = [...categoryMap.values()].map((row) => {
    const z = (row.wins - row.sumP) / Math.sqrt(Math.max(1e-9, row.sumPq))
    return {
        key: row.key,
        n: row.n,
        obs: row.wins / row.n,
        exp: row.sumP / row.n,
        lift: row.wins / row.n - row.sumP / row.n,
        z,
        p: pTwoSided(z),
        byPool: row.byPool,
    }
}).filter((row) => row.n >= 50)
bhFdr(categories)

// ── 个体层面的“搭档平均残差”，用于发现个体模型偏差 ──
const partnerAgg = new Map()
for (const row of pairs) {
    for (const id of row.ids) {
        const agg = partnerAgg.get(id) ?? { id, n: 0, lift: 0, z: 0, count: 0 }
        agg.n += row.n
        agg.lift += row.lift * row.n
        agg.z += row.z
        agg.count++
        partnerAgg.set(id, agg)
    }
}

const soloRows = [...solo.values()].map((row) => ({
    id: row.id,
    name: NAME.get(row.id) ?? row.id,
    cat: ARCH.get(row.id)?.cat ?? '',
    sub: ARCH.get(row.id)?.sub ?? '',
    tags: ARCH.get(row.id)?.tags ?? [],
    n: row.n,
    wins: row.wins,
    winRate: row.wins / row.n,
    ci: wilson(row.wins, row.n),
    aliveRate: row.alive / row.n,
    theta: finalTheta[gi.get(row.id)],
    byPool: row.byPool,
})).sort((a, b) => b.n - a.n)

const report = {
    generatedAt: new Date().toISOString(),
    source: { raw, skipped, games: all.length, files: files.length, byPool, bySource },
    model: {
        individuals: gids.length,
        pools,
        baseRate,
        baseLogloss,
        oofLogloss,
        oofAuc: auc,
        thetaRange: [Math.min(...gids.map((id) => finalTheta[gi.get(id)])), Math.max(...gids.map((id) => finalTheta[gi.get(id)]))],
    },
    pairs,
    trios,
    categories,
    partners: [...partnerAgg.values()].map((agg) => ({
        id: agg.id,
        name: NAME.get(agg.id) ?? agg.id,
        pairs: agg.count,
        obsN: agg.n,
        avgLift: agg.lift / agg.n,
        avgZ: agg.z / agg.count,
    })).sort((a, b) => b.avgZ - a.avgZ),
    solo: soloRows,
    meta: {
        generals: meta.generals.map((g) => ({ id: g.id, name: g.name, skills: g.skills.map((s) => s.name) })),
        archetypes: meta.archetypes,
    },
}
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, `${JSON.stringify(report, null, 1)}\n`, 'utf8')

const ranked = [...pairs].sort((a, b) => b.z - a.z)
console.log(`对局 ${all.length}（原始 ${raw}，跳过 ${skipped}）· 文件 ${files.length} · 个体 ${gids.length}`)
console.log(`模型：OOF logloss ${oofLogloss.toFixed(3)}（基线 ${baseLogloss.toFixed(3)}）· AUC ${auc.toFixed(3)}`)
console.log(`入榜：双人 ${pairs.length}（≥${MIN_PAIR} 场）· 三人 ${trios.length}（≥${MIN_TRIO} 场）· 流派 ${categories.length}`)
console.log(`副标签：${soloRows.filter((row) => row.tags.length > 0).length} 名武将带副标签（不入流派配对，只在单人行输出）`)
console.log(`输出：${outPath}`)
for (const row of ranked.slice(0, 10)) {
    console.log(`  + ${row.pair}  n=${row.n}  ${(row.obs * 100).toFixed(1)}% vs 期望 ${(row.exp * 100).toFixed(1)}%  z=${row.z.toFixed(2)}  q=${row.q.toFixed(3)}`)
}
for (const row of ranked.slice(-5)) {
    console.log(`  - ${row.pair}  n=${row.n}  ${(row.obs * 100).toFixed(1)}% vs 期望 ${(row.exp * 100).toFixed(1)}%  z=${row.z.toFixed(2)}  q=${row.q.toFixed(3)}`)
}

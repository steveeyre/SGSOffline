/**
 * 竞技场的并行入口：`--jobs N` 把种子切成 N 段、各起一个子进程跑，再合并。
 *
 * 为什么要有：默认档 1.3 秒/局，`value_prior` 开宽窗口时涨到 8 秒/局——一次「要不要进默认值」
 * 的 A/B 要 100 分钟，守门就形同虚设。种子互不相关、子进程之间没有共享状态，切片是最省事的手段。
 *
 * 硬约束：**合并出来的数字必须与单进程逐位一致**。合并逻辑在 `arena-stats.ts`（纯函数），
 * `_audit-checks.ts` 里有断言守着「两半合并 == 整体」。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_arena-parallel.ts \
 *     --games=400 --start-seed=8000 --jobs=4 --patch=<file> --out=.batch/xxx --label=xxx
 */
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildArenaRecord } from './arena-record'
import { arenaVerdict } from './arena-verdict'
import { eloOf, mergeSwingRows, pairedSummary, segmentPaired, wilson, type SwingRow } from './arena-stats'
import { loadPatchBank, type PatchBank, type PatchSet } from '../../src/engine/ai-variant'

function arg(name: string, fallback: string): string {
    const index = process.argv.findIndex((x) => x === `--${name}` || x.startsWith(`--${name}=`))
    if (index < 0) return fallback
    const token = process.argv[index]
    if (token.includes('=')) return token.slice(token.indexOf('=') + 1)
    return process.argv[index + 1] ?? fallback
}

const games = Number(arg('games', '30'))
const startSeed = Number(arg('start-seed', '1000'))
const jobs = Math.max(1, Number(arg('jobs', '4')))
const patchPath = arg('patch', '')
const label = arg('label', '')
const outDir = arg('out', '')
const pool = arg('pool', 'brawl')
const weights = arg('value-weights', '')
const forceGeneral = arg('force-general', '')
const forceSeat = arg('force-seat', 'flank')
const samePatch = process.argv.includes('--same-patch')
const calibrate = process.argv.includes('--calibrate')
const recordPath = arg('record', '.batch/arena-history.jsonl')
const hypothesis = arg('hypothesis', '')

function readPatch(path: string): PatchSet {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as PatchSet | PatchBank
    if ('rules' in raw) return raw as PatchSet
    throw new Error('并行入口只接受单侧 PatchSet')
}

function tallyLine(name: string, tally: { wins: number; losses: number; draws: number }, z: number, p: number): string {
    const decided = tally.wins + tally.losses
    if (decided === 0) return `${name.padEnd(12)} 无有效对局（${tally.draws} 平）`
    const r = tally.wins / decided
    const se = Math.sqrt((r * (1 - r)) / decided)
    const pct = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`
    return `${name.padEnd(12)} ${tally.wins}胜 ${tally.losses}负 ${tally.draws}平  ` +
        `胜率 ${pct(r)}  95%CI [${pct(r - 1.96 * se)}, ${pct(r + 1.96 * se)}]  ` +
        `z=${z.toFixed(2)} p=${p.toFixed(3)}`
}

async function main(): Promise<void> {
    if (!patchPath) {
        console.error('缺少 --patch（并行入口不给空补丁：基线校验请单进程跑 --calibrate）')
        process.exit(2)
    }
    if (!outDir) {
        console.error('缺少 --out（子进程与合并结果都需要落盘）')
        process.exit(2)
    }
    const patch = readPatch(resolve(patchPath))
    const errors = loadPatchBank({ warm: patch, cool: samePatch ? patch : { id: 'baseline', rules: [] } })
    if (errors.length > 0) {
        console.error(`补丁校验失败：${errors.join('; ')}`)
        process.exit(2)
    }

    /** 按种子均分；余数给前几片，每片局数尽量接近 */
    const perPart = Math.floor(games / jobs)
    const reminder = games % jobs
    const parts: Array<{ index: number; from: number; count: number }> = []
    let cursor = startSeed
    for (let i = 0; i < jobs; i++) {
        const count = perPart + (i < reminder ? 1 : 0)
        if (count <= 0) continue
        parts.push({ index: i, from: cursor, count })
        cursor += count
    }

    const root = resolve(outDir)
    mkdirSync(root, { recursive: true })
    console.log(`并行竞技场：${games} 种子 / ${parts.length} 片，补丁 ${patch.id}${label ? ` ［${label}］` : ''}`)
    console.log(`  切片：${parts.map((part) => `${part.from}+${part.count}`).join('，')}`)

    const startedAt = Date.now()
    const results = await Promise.all(parts.map((part) => new Promise<{ part: typeof part; code: number | null; tail: string }>((done) => {
        const partDir = join(root, `part-${part.index}`)
        mkdirSync(partDir, { recursive: true })
        const args = [
            'scripts/run-engine-checks.mjs', 'checks/engine/_audit.ts',
            '--arena', `--games=${part.count}`, `--start-seed=${part.from}`,
            `--patch=${resolve(patchPath)}`, `--pool=${pool}`,
            `--out=${partDir}`, `--record=${join(partDir, 'history.jsonl')}`,
            `--label=${label || patch.id}-part${part.index}`,
        ]
        if (weights) args.push(`--value-weights=${resolve(weights)}`)
        if (samePatch) args.push('--same-patch')
        if (calibrate) args.push('--calibrate')
        if (forceGeneral) args.push(`--force-general=${forceGeneral}`, `--force-seat=${forceSeat}`)
        if (hypothesis) args.push(`--hypothesis=${hypothesis}`)
        const child = spawn(process.execPath, args, {
            cwd: process.cwd(),
            // 各自一份 bundle：共用一个 .cache/<name>.cjs 会被并发 esbuild 写坏
            env: { ...process.env, SGS_BUNDLE_SUFFIX: `p${part.index}` },
        })
        let tail = ''
        child.stdout.on('data', (chunk: Buffer) => {
            tail = (tail + chunk.toString()).slice(-4000)
        })
        child.stderr.on('data', (chunk: Buffer) => {
            tail = (tail + chunk.toString()).slice(-4000)
        })
        child.on('close', (code) => done({ part, code, tail }))
    })))

    // 退出码 1 表示「有对局未正常结束」、2 表示「补丁没命中」——这两种都是**有效结论**，
    // 由合并后的统计与判定统一给出，不能当分片失败处理（否则一次抽到平局就白跑一整批）。
    const failed = results.filter((item) => item.code === null || ![0, 1, 2].includes(item.code))
    if (failed.length > 0) {
        for (const item of failed) {
            console.error(`分片 ${item.part.index}（种子 ${item.part.from}+${item.part.count}）失败：`)
            console.error(item.tail.split('\n').slice(-25).join('\n'))
        }
        process.exit(1)
    }

    const rows: SwingRow[] = []
    for (const item of results) {
        const path = join(root, `part-${item.part.index}`, 'swing.json')
        if (!existsSync(path)) {
            console.error(`分片 ${item.part.index} 没有产出 swing.json`)
            process.exit(1)
        }
        const part = JSON.parse(readFileSync(path, 'utf8')) as { rows?: SwingRow[] }
        if (!Array.isArray(part.rows)) {
            console.error(`分片 ${item.part.index} 的 swing.json 缺 rows`)
            process.exit(1)
        }
        rows.push(...part.rows)
    }

    const merged = mergeSwingRows(rows)
    const paired = pairedSummary(rows)
    const segments = segmentPaired(rows, 2)
    const n = paired.decided
    const rate = paired.rate
    const z = paired.z
    const pValue = paired.p
    const interval = { low: paired.low, high: paired.high }
    const intervalWilson = wilson(merged.total.wins, paired.decided)
    const expectedKeys = new Set<string>([
        ...patch.rules.map((rule) => (rule.type === 'threshold' ? rule.name : rule.id)),
        ...Object.keys(patch.experiments ?? {}).map((name) => `exp:${name}`),
    ])
    const candidateHits = Object.entries(merged.fires.rules)
        .filter(([key]) => expectedKeys.has(key))
        .reduce((sum, [, value]) => sum + value, 0)
        + Object.entries(merged.fires.thresholds)
            .filter(([key]) => expectedKeys.has(key))
            .reduce((sum, [, value]) => sum + value, 0)
    const hasPatchContent = patch.rules.length > 0 || Object.keys(patch.experiments ?? {}).length > 0
    const verdictResult = arenaVerdict({
        decided: n, failures: merged.failures, hasPatchContent, calibrate,
        candidateHits, winRate: rate, pValue,
    })

    console.log('')
    console.log(`合计 ${n} 局有效，耗时 ${((Date.now() - startedAt) / 1000).toFixed(1)}s` +
        `（${((Date.now() - startedAt) / Math.max(1, rows.length) / 1000).toFixed(2)}s/局，${parts.length} 片并行）`)
    console.log(tallyLine('合计', merged.total, z, pValue))
    {
        const pct = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`
        if (n > 0) {
            console.log(`配对：${paired.seeds} 个有效种子（整对赢 ${paired.sweptWin} / 整对输 ${paired.sweptLoss} / ` +
                `一胜一负 ${paired.split}${paired.idle > 0 ? ` / 无有效局 ${paired.idle}` : ''}）  ` +
                `胜率 ${pct(paired.rate)}  95%CI（配对）[${pct(paired.low)}, ${pct(paired.high)}]  ` +
                `z=${paired.z.toFixed(2)} p=${paired.p.toFixed(3)}`)
            if (segments.length > 1) {
                console.log(`分段：${segments.map((seg) => `种子 ${seg.from}–${seg.to}：${pct(seg.rate)} [${pct(seg.low)}–${pct(seg.high)}]`).join('　|　')}（仅看稳定性，不作结论）`)
            }
        }
    }
    console.log(tallyLine('  补丁在暖方', merged.bySeat.warm, z, pValue))
    console.log(tallyLine('  补丁在冷方', merged.bySeat.cool, z, pValue))
    if (n > 0) {
        console.log(`强弱：Elo ${eloOf(rate) >= 0 ? '+' : ''}${eloOf(rate).toFixed(0)}` +
            `（95%CI ${eloOf(interval.low).toFixed(0)}～${eloOf(interval.high) >= 0 ? '+' : ''}${eloOf(interval.high).toFixed(0)}）`)
    }
    console.log(`分叉率：${merged.diverged} / ${merged.seeds.length} 个种子两臂结果不同 = ${(merged.divergence * 100).toFixed(1)}%`)
    if (Object.keys(merged.fires.rules).length > 0) console.log(`命中 rules：${JSON.stringify(merged.fires.rules)}`)
    if (Object.keys(merged.fires.thresholds).length > 0) console.log(`命中 thresholds：${JSON.stringify(merged.fires.thresholds)}`)
    console.log(`判定：${verdictResult.text}`)

    writeFileSync(join(root, 'swing.json'), JSON.stringify({
        patch: patch.id, note: patch.note ?? null, seeds: merged.seeds, games: rows.length,
        fast: true, label: label || null, jobs: parts.length,
        total: merged.total, bySeat: merged.bySeat, fires: merged.fires,
        failures: merged.failures, winRate: rate, z, p: pValue, verdict: verdictResult.text,
        rows, divergence: merged.divergence, diverged: merged.diverged,
        interval, ciWilson: intervalWilson, paired, segments,
        hypothesis: hypothesis || null, elo: eloOf(rate),
    }, null, 2))
    console.log(`明细已写入 ${join(root, 'swing.json')}`)

    mkdirSync(dirname(recordPath), { recursive: true })
    appendFileSync(recordPath, `${JSON.stringify(buildArenaRecord({
        at: new Date().toISOString(),
        label: label || patch.id,
        patchId: patch.id,
        fast: true,
        seeds: [merged.seeds[0] ?? startSeed, merged.seeds[merged.seeds.length - 1] ?? startSeed],
        games: rows.length,
        wins: merged.total.wins, losses: merged.total.losses, draws: merged.total.draws,
        winRate: rate, ci: [interval.low, interval.high],
        elo: eloOf(rate), pValue, verdict: verdictResult,
        paired, segments, hypothesis: hypothesis || undefined,
    }))}\n`)
    console.log(`检查点已记入 ${recordPath}`)

    if (merged.failures > 0) process.exitCode = 1
    else if (verdictResult.kind === 'no-hits') process.exitCode = 2
}

main().catch((error: unknown) => {
    console.error((error as Error).message)
    process.exit(1)
})

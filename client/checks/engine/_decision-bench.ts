/**
 * 冻结决策基准集 CLI。
 *
 * 两段式，快照与评测解耦：
 *   npm run bench:decision -- --capture --from=1000 --count=4 --per-game=6 --sample=2
 *     → 把若干出牌决策的「动作前局面 + 当时候选」写进 .batch/decision-bench.jsonl
 *   npm run bench:decision -- --states=.batch/decision-bench.jsonl --worlds=8 --plies=12
 *     → 用当前 AI 在同一批冻结局面上重新选一次，再和快照候选做配对推演
 *
 * 与 `_decision-ab.ts` 的关系：裁判口径一致（同一批定牌世界、同 MIN_PAIR_WIN_RATE / MIN_WORLDS、
 * 同 worldSeed 公式），但不再逐点重放整局；同一个 JSONL 跨版本复用，改一步代码不会再让整条基准漂移。
 *
 * v1 只覆盖出牌阶段（phase=PLAYING 且 turnPhase=action）。respond / discard / skill 的快照口还没有，
 * 那些决策的 trace 目前也不带可执行 `act`。宣布强度仍要用 arena 的整局成对胜率。
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import '../../src/engine/local-ai'
import {
    captureBenchStates, evaluateFrozenState, summarizeBench,
    type BenchPointResult, type BenchState, type CaptureOptions,
} from '../../src/engine/ai-decision-bench'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { takeRejectedActions } from '../../src/engine/game-actions'
import type { GeneralPoolVersion } from '../../src/engine/generals'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((arg) => arg.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0) {
        const next = argv[at + 1]
        if (next !== undefined && !next.startsWith('--')) return next
    }
    return undefined
}

function hasFlag(name: string): boolean {
    return process.argv.includes(`--${name}`)
}

function positiveInt(name: string, fallback: number): number {
    const raw = readArg(name)
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value <= 0) {
        console.error(`--${name} 需为正整数`)
        process.exit(2)
    }
    return value
}

function nonNegativeInt(name: string, fallback: number): number {
    const raw = readArg(name)
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value < 0) {
        console.error(`--${name} 需为非负整数`)
        process.exit(2)
    }
    return value
}

function formatPoint(result: BenchPointResult): string {
    if (result.verdict === 'skipped') {
        return `seed=${result.seed} step=${result.step} 跳过：${result.skipped ?? '未知原因'}`
    }
    const lines: string[] = []
    lines.push(`seed=${result.seed} step=${result.step} round=${result.round} `
        + `faction=${result.activeFaction ?? '-'} worlds=${result.worlds} `
        + `verdict=${result.verdict}`
        + (result.regret === null ? '' : ` regret=${result.regret.toFixed(1)}`)
        + (result.pairWinRate === null ? '' : ` pairWin=${(result.pairWinRate * 100).toFixed(0)}%`))
    lines.push(`  chosen=${result.chosen ?? '-'} best=${result.best ?? '-'}`)
    lines.push('  候选                        所选  有效世界   均值      vs所选    配对胜率')
    for (const candidate of result.candidates) {
        const mean = candidate.mean === null ? '非法' : candidate.mean.toFixed(1)
        const diff = candidate.diffMean === null ? '-' : candidate.diffMean.toFixed(1)
        const rate = candidate.pairWinRate === null ? '-' : `${(candidate.pairWinRate * 100).toFixed(0)}%`
        lines.push(`  ${candidate.chosen ? '*' : ' '} ${candidate.key.padEnd(24)} `
            + `${String(candidate.validWorlds).padStart(6)}  ${mean.padStart(7)}  `
            + `${diff.padStart(7)}  ${rate.padStart(6)}`)
    }
    return lines.join('\n')
}

function verifyManifest(path: string): { ok: boolean; expected?: string; actual: string } | null {
    const manifestPath = `${path}.manifest.json`
    if (!existsSync(manifestPath)) return null
    let expected: string | undefined
    try {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { sha256?: string }
        expected = manifest.sha256
    } catch {
        return { ok: false, actual: 'manifest 无法解析' }
    }
    if (!expected) return { ok: false, actual: 'manifest 缺少 sha256' }
    const actual = createHash('sha256').update(readFileSync(path)).digest('hex')
    return { ok: actual === expected, expected, actual }
}

function loadStates(path: string): BenchState[] {
    if (!existsSync(path)) {
        console.error(`找不到快照文件：${path}（先跑 --capture）`)
        process.exit(2)
    }
    const rows: BenchState[] = []
    const lines = readFileSync(path, 'utf8').split(/\r?\n/)
    for (let index = 0; index < lines.length; index++) {
        const line = lines[index].trim()
        if (!line) continue
        try {
            const parsed = JSON.parse(line) as BenchState
            if (parsed.schema !== 1 || !parsed.state || !Array.isArray(parsed.candidates)) {
                console.error(`${path} 第 ${index + 1} 行不是 schema 1 的快照`)
                process.exit(2)
            }
            rows.push(parsed)
        } catch (error) {
            console.error(`${path} 第 ${index + 1} 行解析失败：${(error as Error).message}`)
            process.exit(2)
        }
    }
    return rows
}

function writeStates(path: string, states: readonly BenchState[]): { sha256: string; bytes: number } {
    mkdirSync(dirname(path), { recursive: true })
    const body = `${states.map((state) => JSON.stringify(state)).join('\n')}\n`
    writeFileSync(path, body)
    return {
        sha256: createHash('sha256').update(body, 'utf8').digest('hex'),
        bytes: Buffer.byteLength(body, 'utf8'),
    }
}

/** 快照 manifest：记录生成命令、参数与文件指纹，`--states` 复测前先核对 */
function writeManifest(path: string, payload: Record<string, unknown>): string {
    const manifestPath = `${path}.manifest.json`
    writeFileSync(manifestPath, `${JSON.stringify(payload, null, 2)}\n`)
    return manifestPath
}

// 引擎卡死时会往 stdout 打局面；本入口的 stdout 只留报告
const realLog = console.log
const realError = console.error
const records: string[] = []
let silent = true
console.log = (...args: unknown[]) => {
    if (silent) records.push(args.map((value) => String(value)).join(' '))
    else realLog(...args)
}
console.error = (...args: unknown[]) => {
    if (silent) records.push(args.map((value) => String(value)).join(' '))
    else realError(...args)
}
console.warn = (...args: unknown[]) => {
    if (silent) records.push(args.map((value) => String(value)).join(' '))
}

const poolArg = (readArg('pool') ?? 'brawl') as GeneralPoolVersion
if (!POOLS.includes(poolArg)) {
    console.error(`未知武将池：${poolArg}（可选：${POOLS.join(' / ')}）`)
    process.exit(2)
}
const fast = !hasFlag('full')
if (fast) {
    // 与 ab:decision --fast 同口径：规则层跑，关掉所有深搜开关
    loadPatchBank({
        warm: {
            id: 'decision-bench', rules: [], experiments: {
                macro_pimc: false, play_rollout: false, value_prior: false,
                respond_rollout: false, negate_rollout: false,
            },
        },
        cool: {
            id: 'decision-bench', rules: [], experiments: {
                macro_pimc: false, play_rollout: false, value_prior: false,
                respond_rollout: false, negate_rollout: false,
            },
        },
    })
}

const json = hasFlag('json') || readArg('format') === 'json'
const capture = hasFlag('capture')
const statesPath = readArg('states')
const from = nonNegativeInt('from', 1000)
const count = positiveInt('count', 4)
const perGame = positiveInt('per-game', 6)
const sampleEvery = positiveInt('sample', 2)
const worlds = positiveInt('worlds', 8)
const plies = positiveInt('plies', 12)
const limit = positiveInt('limit', 4)

const realStartedAt = Date.now()
takeRejectedActions()

if (capture && statesPath) {
    realError('--capture 与 --states 只能二选一')
    process.exit(2)
}

if (capture) {
    const outPath = readArg('out') ?? `.batch/decision-bench-${from}-${count}.jsonl`
    const options: CaptureOptions = {
        pool: poolArg, from, count, perGame, sampleEvery,
    }
    const summary = captureBenchStates(options)
    takeRejectedActions()
    const written = writeStates(outPath, summary.states)
    const manifestPath = writeManifest(outPath, {
        schema: 1, kind: 'decision-bench', createdAt: new Date().toISOString(),
        command: `bench:decision ${process.argv.slice(2).join(' ')}`,
        pool: poolArg, from, count, perGame, sampleEvery,
        sampling: 'round-stratified-v2',
        byRound: Object.entries(summary.states.reduce<Record<string, number>>((acc, state) => {
            const key = String(state.round)
            acc[key] = (acc[key] ?? 0) + 1
            return acc
        }, {})).map(([round, points]) => ({ round: Number(round), points })),
        fast, states: summary.states.length, games: summary.games,
        playDecisions: summary.playDecisions, sampled: summary.sampled,
        uncomparable: summary.uncomparable,
        sha256: written.sha256, bytes: written.bytes,
        node: process.version,
        ids: summary.states.map((state) => state.id),
    })
    const elapsedMs = Date.now() - realStartedAt
    silent = false
    if (json) {
        process.stdout.write(`${JSON.stringify({
            schema: 1, mode: 'capture', elapsedMs, pool: poolArg,
            from, count, perGame, sampleEvery, out: outPath, manifest: manifestPath,
            games: summary.games, playDecisions: summary.playDecisions,
            sampled: summary.sampled, uncomparable: summary.uncomparable,
            states: summary.states.length,
            stateBytes: summary.states.reduce((sum, state) => sum + JSON.stringify(state).length, 0),
            sha256: written.sha256,
            ids: summary.states.map((state) => state.id),
        })}\n`)
    } else {
        realLog(`采集 ${summary.games} 局（${from} 起，pool=${poolArg}）：出牌决策 ${summary.playDecisions} 个，`
            + `抽样命中 ${summary.sampled} 个，可比较 ${summary.states.length} 个，`
            + `不可比较 ${summary.uncomparable} 个，耗时 ${(elapsedMs / 1000).toFixed(1)} 秒\n`)
        realLog(`快照已写入 ${outPath}；manifest：${manifestPath}\n`)
        if (records.length > 0) realLog(`引擎输出 ${records.length} 行（前 3 行）：\n  ${records.slice(0, 3).join('\n  ')}\n`)
    }
} else {
    const path = statesPath ?? '.batch/decision-bench.jsonl'
    const manifest = verifyManifest(path)
    if (manifest && !manifest.ok) {
        console.error(`快照与 manifest 不一致：${path}\n  期望 sha256=${manifest.expected ?? '-'}\n  实际 sha256=${manifest.actual}`)
        process.exit(2)
    }
    const points = loadStates(path)
    if (points.length === 0) {
        console.error(`快照文件为空：${path}`)
        process.exit(2)
    }
    const startedAt = Date.now()
    const results: BenchPointResult[] = []
    for (const point of points) {
        results.push(evaluateFrozenState(point, { worlds, plies, limit }))
    }
    takeRejectedActions()
    const elapsedMs = Date.now() - startedAt
    const summary = summarizeBench(results)
    silent = false
    const misplays = results.filter((row) => row.verdict === 'misplay')
    if (json) {
        const payload = {
            schema: 1, mode: 'evaluate', elapsedMs, pool: poolArg, states: path, fast,
            manifestVerified: manifest?.ok ?? false,
            worlds, plies, limit, ...summary,
            msPerPoint: results.length > 0 ? elapsedMs / results.length : 0,
            results,
        }
        const outPath = readArg('report')
        if (outPath) {
            writeFileSync(outPath, `${JSON.stringify(payload, null, 1)}\n`)
            realLog(`已写入 ${outPath}：评测 ${summary.evaluated} 点，疑似错手 ${summary.misplays} 个\n`)
        } else {
            process.stdout.write(`${JSON.stringify(payload)}\n`)
        }
    } else {
        realLog(`评测 ${points.length} 个冻结点（${path}，pool=${poolArg}，worlds=${worlds}，plies=${plies}）：`
            + `有效 ${summary.evaluated} 个，疑似错手 ${summary.misplays} 个，跳过 ${summary.skipped} 个，`
            + `耗时 ${(elapsedMs / 1000).toFixed(1)} 秒（${(elapsedMs / Math.max(1, points.length)).toFixed(0)} ms/点）`
            + `；manifest 校验：${manifest ? (manifest.ok ? '通过' : '不一致') : '无 manifest'}\n`)
        realLog(`regret：均值 ${summary.meanRegret.toFixed(1)}，中位 ${summary.medianRegret.toFixed(1)}，`
            + `非零均值 ${summary.meanRegretNonZero.toFixed(1)}\n`)
        for (const bucket of summary.byRound) {
            realLog(`  第 ${bucket.round} 轮：${bucket.points} 点，错手 ${bucket.misplays} 个，`
                + `平均 regret ${bucket.meanRegret.toFixed(1)}\n`)
        }
        realLog('口径：与 ab:decision 一致——同一批定牌世界配对推演，冠军配对胜率 ≥ 0.7 且有效世界 ≥ 6 才计错手。\n')
        for (const result of misplays.slice(0, 12)) realLog(`${formatPoint(result)}\n`)
        if (misplays.length > 12) realLog(`（另有 ${misplays.length - 12} 个错手未打印，用 --json 取全量）\n`)
        if (records.length > 0) realLog(`引擎输出 ${records.length} 行（前 3 行）：\n  ${records.slice(0, 3).join('\n  ')}\n`)
    }
    process.exitCode = 0
}
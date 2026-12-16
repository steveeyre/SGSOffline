/**
 * AI 单步成本基准（S5 的尺子）。
 *
 * 为什么需要：S5 的改动全是"省时间"，而墙钟在同一台机器上同一颗种子能有 ±10% 抖动
 * （实测同一局 104.9 / 105.1 / 113.7 秒）。单次计时无法判断一次优化是真省了还是运气好，
 * 于是所有"我以为快了多少"的结论都不可复核。
 *
 * 这个基准固定种子、固定局数，报**每决策毫秒**的中位数，并把结果追加到
 * `.batch/perf-history.jsonl`（带 git 描述与参数），这样两次改动之间可以直接比数字。
 *
 * 用法：
 *   npm run probe:perf -- --games=3 --start-seed=7000 --label=after-cache
 *   npm run probe:perf -- --games=5 --label=baseline --record=.batch/perf-baseline.jsonl
 *   npm run probe:perf -- --games=1 --pool=default --label=full-pool
 *
 * 口径：
 *   - 默认配置（搜索全开），与真实对局一致；不做任何实验开关覆盖；
 *   - `--pool` 默认 brawl：这是历史所有剖面/审计数字用的池子，换池子就没法和它们比了。
 *     真实对局用的是玩家偏好池（`getPoolPreference()`），一局长度的量级完全不同，
 *     要单独用 `--pool=default` 记一行，别拿两行数字互相比较；
 *   - 每局单独计时，报中位数而不是平均：一局被系统调度打断不影响中位数判断；
 *   - `ms/决策` 是唯一跨局可比的数（局长不同），`ms/局` 只作参考。
 */
import { createHash } from 'node:crypto'
import { appendFileSync, readdirSync, statSync } from 'node:fs'
import { Faction } from 'sgsoffline-shared'
import type { GeneralPoolVersion } from '../../src/engine/generals'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const games = Number(arg('games', '3'))
const startSeed = Number(arg('start-seed', '7000'))
const maxSteps = Number(arg('max-steps', '4000'))
const label = arg('label', 'unlabeled')
const pool = arg('pool', 'brawl') as GeneralPoolVersion
const record = arg('record', '.batch/perf-history.jsonl')

/**
 * 引擎源码指纹。
 *
 * 这份基准最容易被一种情况骗过去：**两次跑之间源码变了**（别的会话在改 `src/engine`）。
 * 每次运行都会重新 bundle，所以「同一条命令两次结果不同」既可能是引擎不确定，
 * 也可能是树在动。把 `src/engine` 下所有文件的 路径:大小:修改时间 哈希一遍，
 * 只有指纹相同的两行才能互相比较。
 */
function sourceFingerprint(): string {
    const digest = createHash('sha1')
    const walk = (dir: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = `${dir}/${entry.name}`
            if (entry.isDirectory()) {
                walk(full)
                continue
            }
            if (!entry.name.endsWith('.ts')) continue
            const st = statSync(full)
            digest.update(`${full}:${st.size}:${Math.round(st.mtimeMs)}\n`)
        }
    }
    walk('src/engine')
    return digest.digest('hex').slice(0, 12)
}

const srcHash = sourceFingerprint()

interface Row {
    seed: number
    ms: number
    decisions: number
    steps: number
    msPerDecision: number
    /** 动作序列哈希：同种子两次必须相同，否则这一局的耗时没有比较意义 */
    hash: string
}

const rows: Row[] = []
for (let i = 0; i < games; i++) {
    const seed = startSeed + i
    let decisions = 0
    let steps = 0
    const digest = createHash('sha1')
    const started = process.hrtime.bigint()
    const result = runSelfPlayGame(seed, i % 2 === 0 ? Faction.WARM : Faction.COOL, {
        maxSteps,
        poolVersion: pool,
        onSnapshot: () => { steps += 1 },
        onDecision: (trace) => {
            decisions += 1
            const chosen = trace.play?.candidates.find((c) => c.chosen)
            const key = chosen?.act
                ? JSON.stringify(chosen.act)
                : (trace.skill ? `skill:${trace.skill.skillId}`
                    : (trace.respond ? `resp:${trace.respond.pendingType}:${trace.respond.chosen}` : 'none'))
            digest.update(`${decisions}|${trace.step}|${trace.activeIndex}|${key}\n`)
        },
    })
    const ms = Number(process.hrtime.bigint() - started) / 1e6
    const row: Row = {
        seed,
        ms: Math.round(ms),
        decisions,
        steps,
        msPerDecision: Math.round((ms / Math.max(1, decisions)) * 10) / 10,
        hash: digest.digest('hex').slice(0, 12),
    }
    rows.push(row)
    console.log(
        `  seed ${seed}  ${(row.ms / 1000).toFixed(1)} s  ` +
        `决策 ${decisions}  步 ${steps}  步/决策 ${(steps / Math.max(1, decisions)).toFixed(1)}  ` +
        `${row.msPerDecision.toFixed(1)} ms/决策  winner=${result.winner ?? '—'}  hash=${row.hash}`,
    )
}

const median = (xs: number[]): number => {
    const sorted = [...xs].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

const perDecision = rows.map((r) => r.msPerDecision)
const summary = {
    label,
    pool,
    srcHash,
    at: new Date().toISOString(),
    games,
    startSeed,
    medianMsPerDecision: Math.round(median(perDecision) * 10) / 10,
    minMsPerDecision: Math.min(...perDecision),
    maxMsPerDecision: Math.max(...perDecision),
    medianMsPerGame: Math.round(median(rows.map((r) => r.ms))),
    rows,
}
console.log(
    `\nsrc=${srcHash}  ${label}: 每决策中位数 ${summary.medianMsPerDecision} ms` +
    `（区间 ${summary.minMsPerDecision}–${summary.maxMsPerDecision}），` +
    `每局中位数 ${(summary.medianMsPerGame / 1000).toFixed(1)} s`,
)
appendFileSync(record, `${JSON.stringify(summary)}\n`)
console.log(`记录已追加：${record}`)



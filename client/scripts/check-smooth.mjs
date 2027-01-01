/**
 * 流畅度预算：生产配置（搜索全开）下跑一局，卡住「单次冻结」与「搜索占比」。
 *
 *   npm run budget:smooth                       # 默认 60 步
 *   npm run budget:smooth -- --steps=120        # 更长的样本
 *   npm run budget:smooth -- --slow=8000 --max=20000 --blocks=12
 *
 * 参数（都可省）：
 *   --steps=60     采样步数
 *   --slow=15000   慢步（>100ms 的步）中位数上限
 *   --max=30000    单次最长同步占用上限
 *   --blocks=25    超 1s 的步数上限（60 步口径，按步数等比放宽）
 *
 * 为什么单开一条：`budget:perf` 走 `--fast`（显式关掉搜索），只量规则计算，
 * 而玩家感受到的"卡死"恰恰来自被关掉的那部分。本条阈值是**现状护栏**：
 * 2026-12-11 实测慢步 p50 约 6.5s、单次最长 9.3s，先守住不倒退；
 * Worker 化与并行落地后再逐期收紧（见 docs/archive/log/2026-12-11-smoothness-plan.md）。
 *
 * 基线写在 `.batch/smooth-baseline.json`，每次跑都会打印与上次的差值。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const baselineFile = join(clientDir, '.batch', 'smooth-baseline.json')

function arg(name, fallback) {
    const hit = process.argv.find((text) => text.startsWith(`--${name}=`))
    return hit ? Number(hit.slice(name.length + 3)) : fallback
}

const steps = arg('steps', 60)
// 超过 1s 的步数上限按步数等比换算，默认 60 步允许 25 次
const blockBudget = arg('blocks', Math.ceil(steps * 0.42))
const slowBudget = arg('slow', 15000)
const maxBudget = arg('max', 30000)

if (!Number.isInteger(steps) || steps <= 0) {
    console.error('--steps 需为正整数')
    process.exit(2)
}

const result = spawnSync(
    process.execPath,
    [join(clientDir, 'scripts', 'run-engine-checks.mjs'), 'checks/engine/_smooth-bench.ts', `--steps=${steps}`],
    { cwd: clientDir, encoding: 'utf8' },
)

process.stdout.write(result.stdout ?? '')
if (result.stderr) process.stderr.write(result.stderr)
if (result.status !== 0) {
    console.error('\n流畅度基准未跑通，预算不通过')
    process.exit(result.status ?? 1)
}

const line = (result.stdout ?? '').split(/\r?\n/).find((text) => text.startsWith('SMOOTH '))
if (!line) {
    console.error('\n没有解析到 SMOOTH 结果行，预算不通过')
    process.exit(1)
}
const report = JSON.parse(line.slice('SMOOTH '.length))

const failures = []
if (report.slowP50 > slowBudget) failures.push(`慢步 p50 ${report.slowP50}ms > 预算 ${slowBudget}ms`)
if (report.decisionMax > maxBudget) failures.push(`单次最长 ${report.decisionMax}ms > 预算 ${maxBudget}ms`)
if (report.blocked1000 > blockBudget) failures.push(`超 1s 的步 ${report.blocked1000} 次 > 预算 ${blockBudget} 次`)

if (existsSync(baselineFile)) {
    try {
        const previous = JSON.parse(readFileSync(baselineFile, 'utf8'))
        const delta = (key) => {
            const now = report[key]
            const before = previous[key]
            if (typeof now !== 'number' || typeof before !== 'number') return ''
            const diff = now - before
            const sign = diff > 0 ? '+' : ''
            return `${before} → ${now}（${sign}${Math.round(diff)}）`
        }
        console.log(`\n对比上次基线（${previous.measuredAt ?? '未知时间'}）：`)
        console.log(`  慢步 p50 ${delta('slowP50')}ms   最长 ${delta('decisionMax')}ms`
            + `   超 1s ${delta('blocked1000')} 步   搜索 p50 ${delta('searchP50')}ms`)
    } catch {
        // 基线读坏了不影响本次判定
    }
}

mkdirSync(dirname(baselineFile), { recursive: true })
writeFileSync(baselineFile, JSON.stringify({ ...report, measuredAt: new Date().toISOString() }, null, 2))

console.log(`\n流畅度预算（${steps} 步）：慢步 p50 ≤ ${slowBudget}ms、单次最长 ≤ ${maxBudget}ms、超 1s ≤ ${blockBudget} 次`)
if (failures.length > 0) {
    for (const failure of failures) console.error(`  超预算：${failure}`)
    console.error('单次冻结变长了：检查是否新增了同步搜索或全量遍历')
    process.exit(1)
}
console.log(`  实测 慢步 p50=${report.slowP50}ms 最长=${report.decisionMax}ms 超 1s=${report.blocked1000} 次`)
console.log('流畅度预算通过')

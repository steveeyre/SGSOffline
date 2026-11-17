/**
 * 性能预算：用固定种子自对弈的墙钟耗时兜住 AI 回退。
 *
 * 用法：npm run budget:perf [-- games] [-- ms]
 * 默认 20 局，预算 20s（当前机器约 3-4s，留足 CI/低配机器余量）。
 */
import { spawnSync } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const games = Number(process.argv[2] ?? 20)
const budgetMs = Number(process.argv[3] ?? 20000)
if (!Number.isInteger(games) || games <= 0) {
    console.error('局数需为正整数')
    process.exit(2)
}

const started = performance.now()
const result = spawnSync(
    process.execPath,
    [join(clientDir, 'scripts', 'run-engine-checks.mjs'), 'checks/engine/_selfplay.ts', String(games), '--fast'],
    { cwd: clientDir, stdio: 'inherit' },
)
const elapsed = performance.now() - started

if (result.status !== 0) {
    console.error('\n自对弈失败，性能预算不通过')
    process.exit(result.status ?? 1)
}

const perGame = elapsed / games
console.log(`\n性能预算：${games} 局 ${(elapsed / 1000).toFixed(2)}s（${perGame.toFixed(0)}ms/局），预算 ${(budgetMs / 1000).toFixed(1)}s`)
if (elapsed > budgetMs) {
    console.error('超出性能预算：检查 AI 新增的重复计算或全量遍历')
    process.exit(1)
}
console.log('性能预算通过')

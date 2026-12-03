/**
 * 跑 check 清单里的全部检查，每项一个独立子进程（等价于原来的 `a && b && c…` 串）。
 *
 * 清单在 checks-manifest.json：新增一片检查只改清单，不要再去拼 package.json 里的长命令。
 * 任一检查非 0 退出即刻停，并把它的退出码透传出去。
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = join(clientDir, 'checks-manifest.json')
const entries = JSON.parse(readFileSync(manifestPath, 'utf8'))

// 只跑指定几片：npm run check -- skills-4 或 npm run check -- review position
const filters = process.argv.slice(2)
const selected = filters.length
    ? entries.filter((e) => filters.some((f) => e.entry.includes(f)))
    : entries
if (!selected.length) {
    console.error(`清单里没有匹配 ${filters.join(', ')} 的检查`)
    process.exit(1)
}

const started = Date.now()
for (const [i, item] of selected.entries()) {
    const label = `[${i + 1}/${selected.length}] ${item.entry}`
    console.log(`\n── ${label}${item.note ? '（' + item.note + '）' : ''} ──`)
    const result = spawnSync(
        process.execPath,
        [resolve(clientDir, 'scripts/run-engine-checks.mjs'), item.entry, ...(item.args ?? [])],
        { cwd: clientDir, stdio: 'inherit' },
    )
    if (result.status !== 0) {
        console.error(`\n检查失败：${item.entry}（退出码 ${result.status ?? 'signal'}）`)
        process.exit(result.status ?? 1)
    }
}
console.log(`\n全部 ${selected.length} 项检查通过，用时 ${((Date.now() - started) / 1000).toFixed(1)} 秒`)

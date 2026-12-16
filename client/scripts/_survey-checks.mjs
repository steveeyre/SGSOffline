import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const entries = JSON.parse(readFileSync(join(clientDir, 'checks-manifest.json'), 'utf8'))
const from = Number(process.argv[2] ?? 1)
const failed = []
for (const [i, item] of entries.entries()) {
    if (i + 1 < from) continue
    const result = spawnSync(process.execPath,
        [resolve(clientDir, 'scripts/run-engine-checks.mjs'), item.entry, ...(item.args ?? [])],
        { cwd: clientDir, encoding: 'utf8' })
    const out = `${result.stdout ?? ''}${result.stderr ?? ''}`
    const fails = out.split('\n').filter((l) => l.includes('FAIL'))
    if (result.status !== 0) {
        failed.push({ index: i + 1, entry: item.entry, fails: fails.slice(0, 4) })
        console.log(`[${i + 1}/${entries.length}] FAIL ${item.entry}`)
        for (const line of fails.slice(0, 4)) console.log('   ' + line.trim())
    } else {
        console.log(`[${i + 1}/${entries.length}] ok   ${item.entry}`)
    }
}
console.log(`\n失败 ${failed.length} 项：${failed.map((f) => f.entry).join(', ')}`)
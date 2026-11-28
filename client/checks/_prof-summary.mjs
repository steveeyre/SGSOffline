/**
 * 汇总 .cpuprofile 的自耗时排名，用于定位热点。
 *
 *   node checks/_prof-summary.mjs .batch/prof/CPU.*.cpuprofile [topN]
 */
import { readFileSync } from 'node:fs'

const file = process.argv[2]
const topN = Number(process.argv[3] ?? 25)
const prof = JSON.parse(readFileSync(file, 'utf8'))

const byId = new Map(prof.nodes.map((n) => [n.id, n]))
const self = new Map()
const counts = new Map()
for (const id of prof.samples) counts.set(id, (counts.get(id) ?? 0) + 1)

const total = prof.samples.length
for (const [id, n] of counts) {
    const node = byId.get(id)
    if (!node) continue
    const cf = node.callFrame
    const key = `${cf.functionName || '(anon)'} @ ${(cf.url || '').split(/[\\/]/).slice(-2).join('/')}:${cf.lineNumber + 1}`
    self.set(key, (self.get(key) ?? 0) + n)
}

const rows = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)
console.log(`samples=${total}`)
for (const [k, n] of rows) {
    console.log(`${((n / total) * 100).toFixed(1).padStart(5)}%  ${String(n).padStart(6)}  ${k}`)
}

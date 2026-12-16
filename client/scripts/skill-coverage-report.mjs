/**
 * 生成「技能 × 条款维度」覆盖率表：checks/data/skill-coverage-report.md
 *
 * 数据源：
 *   - src/engine/generals.ts（全部技能，含 grantedSkills）
 *   - checks/data/skill-spec.tsv（skill_id / seq / kind / clause / expect / assert / state）
 *
 * 使用：
 *   node scripts/skill-coverage-report.mjs
 */
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const cacheDir = join(clientDir, 'node_modules', '.cache')
mkdirSync(cacheDir, { recursive: true })

const entry = join(cacheDir, '_coverage-collect-entry.ts')
const outfile = join(cacheDir, '_coverage-collect.cjs')
writeFileSync(entry, `
import { GENERALS } from ${JSON.stringify(join(clientDir, 'src/engine/generals').replace(/\\/g, '/'))}
const rows: any[] = []
for (const g of GENERALS) {
    for (const s of [...(g.skills ?? []), ...(((g as any).grantedSkills ?? []) as any[])]) {
        if (!s?.id) continue
        rows.push({ id: s.id, name: s.name ?? '', generalId: g.id })
    }
}
console.log(JSON.stringify(rows))
`, 'utf8')

await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile,
    logLevel: 'error',
    loader: { '.css': 'empty' },
})
const run = spawnSync(process.execPath, [outfile], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 })
if (run.status !== 0) {
    console.error(run.stderr)
    process.exit(1)
}
const skills = JSON.parse(run.stdout)
const skillById = new Map()
for (const s of skills) if (!skillById.has(s.id)) skillById.set(s.id, s)

const KINDS = ['时机', '次数', '数值', '目标', '条件', '选牌', '选项', '效果', '转化', '可选']
const tsvPath = join(clientDir, 'checks', 'data', 'skill-spec.tsv')
const lines = readFileSync(tsvPath, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'))
const rows = []
for (const line of lines) {
    const [skillId, seq, kind, clause, expect, assert, state] = line.split('\t')
    rows.push({ skillId, seq: Number(seq), kind, clause, expect, assert, state })
}

const perSkill = new Map()
for (const id of skillById.keys()) perSkill.set(id, { kinds: new Map(), total: 0, asserted: 0, engine: 0 })
for (const r of rows) {
    if (!perSkill.has(r.skillId)) perSkill.set(r.skillId, { kinds: new Map(), total: 0, asserted: 0, engine: 0 })
    const entry = perSkill.get(r.skillId)
    entry.total += 1
    if (r.state === 'asserted') entry.asserted += 1
    if (r.state === 'engine') entry.engine += 1
    entry.kinds.set(r.kind, (entry.kinds.get(r.kind) ?? 0) + 1)
}

const totalSkills = perSkill.size
const coveredSkills = [...perSkill.values()].filter((v) => v.total > 0).length
const kindSkillCount = Object.fromEntries(KINDS.map((k) => [k, 0]))
const kindClauseCount = Object.fromEntries(KINDS.map((k) => [k, 0]))
for (const v of perSkill.values()) {
    for (const k of KINDS) {
        const n = v.kinds.get(k) ?? 0
        if (n > 0) kindSkillCount[k] += 1
        kindClauseCount[k] += n
    }
}
const stateCount = { asserted: 0, engine: 0, partial: 0, pending: 0 }
for (const r of rows) if (r.state in stateCount) stateCount[r.state] += 1

const md = []
md.push('# 技能 × 条款维度覆盖率表')
md.push('')
md.push('> 由 `node scripts/skill-coverage-report.mjs` 生成，数据源为 `skill-spec.tsv` 与 `generals.ts`。')
md.push('')
md.push('## 总览')
md.push('')
md.push(`- 技能总数：**${totalSkills}**`)
md.push(`- 已进入条款表：**${coveredSkills} / ${totalSkills}**（${((coveredSkills / totalSkills) * 100).toFixed(1)}%）`)
md.push(`- 条款总数：**${rows.length}**（asserted ${stateCount.asserted} / engine ${stateCount.engine} / partial ${stateCount.partial} / pending ${stateCount.pending}）`)
md.push('')
md.push('## 各维度覆盖')
md.push('')
md.push('| 维度 | 覆盖技能数 | 技能覆盖率 | 条款数 |')
md.push('| --- | ---: | ---: | ---: |')
for (const k of KINDS) {
    md.push(`| ${k} | ${kindSkillCount[k]} | ${((kindSkillCount[k] / totalSkills) * 100).toFixed(1)}% | ${kindClauseCount[k]} |`)
}
md.push('')
md.push('## 技能 × 维度明细')
md.push('')
md.push(`| 技能 | 武将 | ${KINDS.join(' | ')} | 合计 |`)
md.push(`| --- | --- | ${KINDS.map(() => '---:').join(' | ')} | ---: |`)
const sorted = [...perSkill.entries()].sort((a, b) => {
    const na = skillById.get(a[0])?.name ?? a[0]
    const nb = skillById.get(b[0])?.name ?? b[0]
    return na.localeCompare(nb, 'zh')
})
for (const [id, v] of sorted) {
    const info = skillById.get(id)
    const cells = KINDS.map((k) => {
        const n = v.kinds.get(k) ?? 0
        return n > 0 ? String(n) : '·'
    })
    md.push(`| ${info?.name ?? id}（${id}） | ${info?.generalId ?? '-'} | ${cells.join(' | ')} | ${v.total} |`)
}
md.push('')

const out = join(clientDir, 'checks', 'data', 'skill-coverage-report.md')
writeFileSync(out, md.join('\n'), 'utf8')
console.log(`已生成覆盖率表：${out}`)
console.log(`技能 ${coveredSkills}/${totalSkills}，条款 ${rows.length}；` +
    KINDS.map((k) => `${k} ${kindSkillCount[k]}(${((kindSkillCount[k] / totalSkills) * 100).toFixed(1)}%)`).join(' / '))
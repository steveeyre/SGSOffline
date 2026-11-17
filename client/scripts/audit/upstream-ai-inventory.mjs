import { build } from 'esbuild'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const upstreamDir = process.argv[2] ?? 'C:/softwares/games/QSanguosha2026-11/lua/ai'
const outFile = process.argv[3] ?? join(clientDir, '..', 'docs', 'audit', 'upstream-ai-coverage.md')
const cacheDir = join(clientDir, 'node_modules', '.cache')
const cacheFile = join(cacheDir, 'upstream-inventory-data.cjs')

mkdirSync(cacheDir, { recursive: true })
await build({
    stdin: {
        contents: `
            import { GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS } from './src/engine/generals.ts'
            export { GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS }
        `,
        resolveDir: clientDir,
        loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: cacheFile,
    logLevel: 'error',
})
const { GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS } =
    createRequire(import.meta.url)(cacheFile)

const luaFiles = readdirSync(upstreamDir)
    .filter((name) => name.endsWith('.lua'))
    .map((name) => ({ name, text: readFileSync(join(upstreamDir, name), 'utf8') }))

function countToken(text, token) {
    const pattern = new RegExp(`(?<![A-Za-z0-9_])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`, 'g')
    return (text.match(pattern) ?? []).length
}

function tokensOf(general, skill) {
    const stripped = skill.id.startsWith(general.id + '_') ? skill.id.slice(general.id.length + 1) : skill.id
    const short = stripped.split('_').pop()
    return [...new Set([skill.id, stripped, 'nos' + stripped, short, 'nos' + short])]
}

const generalReports = GENERALS.map((general) => {
    const skills = general.skills.map((skill) => {
        const tokens = tokensOf(general, skill)
        let best = { file: null, hits: 0, token: null }
        for (const file of luaFiles) {
            for (const token of tokens) {
                const hits = countToken(file.text, token)
                if (hits > best.hits) best = { file: file.name, hits, token }
            }
        }
        return { id: skill.id, name: skill.name, covered: best.hits > 0, ...best }
    })
    return {
        id: general.id,
        name: general.name,
        skills,
        covered: skills.filter((skill) => skill.covered).length,
        total: skills.length,
    }
})
const byId = new Map(generalReports.map((report) => [report.id, report]))

const pools = {
    classic2013: CLASSIC_POOL_IDS,
    balance: BALANCE_POOL_IDS,
    balance_ext: BALANCE_EXT_POOL_IDS,
    brawl: BRAWL_POOL_IDS,
}

const lines = [
    '# 上游逐将 AI 覆盖清单',
    '',
    '> 生成命令：`node client/scripts/audit/upstream-ai-inventory.mjs`',
    `> 上游目录：\`${upstreamDir}\``,
    '> 口径：按技能 token（完整 id / 去武将前缀 / nos+技能）在上游 Lua 文本中的出现判断“有可移植逻辑”，不代表本项目已移植。',
    '',
    '## 总览',
    '',
]
for (const [pool, ids] of Object.entries(pools)) {
    const reports = ids.map((id) => byId.get(id)).filter(Boolean)
    const covered = reports.filter((report) => report.covered > 0)
    const full = reports.filter((report) => report.covered === report.total)
    lines.push(`- ${pool}：${reports.length} 将，${covered.length} 将有上游命中，${full.length} 将全部技能有命中`)
}
lines.push('', '## 统率三军（classic2013）', '')
lines.push('| 武将 | 技能命中 | 上游主要文件 | 待补技能 |')
lines.push('| --- | ---: | --- | --- |')
for (const id of CLASSIC_POOL_IDS) {
    const report = byId.get(id)
    if (!report) continue
    const missing = report.skills.filter((skill) => !skill.covered).map((skill) => skill.id)
    const files = [...new Set(report.skills.filter((skill) => skill.covered).map((skill) => skill.file))]
    lines.push(`| ${report.name} \`${report.id}\` | ${report.covered}/${report.total} | ${files.join(', ') || '—'} | ${missing.join(', ') || '—'} |`)
}

lines.push('', '## 全部武将缺口（按缺口数排序）', '')
const gap = generalReports.filter((report) => report.covered < report.total)
gap.sort((a, b) => (b.total - b.covered) - (a.total - a.covered) || a.id.localeCompare(b.id))
for (const report of gap.slice(0, 80)) {
    const missing = report.skills.filter((skill) => !skill.covered).map((skill) => skill.id)
    lines.push(`- \`${report.id}\` ${report.name}：${report.covered}/${report.total}，缺 ${missing.join(', ')}`)
}

writeFileSync(outFile, lines.join('\n') + '\n')
console.log(`覆盖清单已写入 ${outFile}`)
for (const [pool, ids] of Object.entries(pools)) {
    const reports = ids.map((id) => byId.get(id)).filter(Boolean)
    console.log(`${pool}: ${reports.length} 将，${reports.filter((r) => r.covered > 0).length} 将有上游命中`)
}

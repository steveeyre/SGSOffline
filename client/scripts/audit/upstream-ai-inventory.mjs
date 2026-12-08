import { build } from 'esbuild'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const upstreamDir = process.argv[2] ?? 'C:/softwares/games/QSanguosha2026-11/lua/ai'
const outFile = process.argv[3] ?? join(clientDir, '..', 'docs', 'reports', 'audit', 'upstream-ai-coverage.md')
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

/** 本地 AI 决策层：只在这里出现才算“已吸收”，技能文本与结算不算 */
const AI_SOURCE_FILES = [
    'local-ai.ts', 'general-playbook.ts', 'ai-policy.ts', 'ai-objective.ts', 'ai-synergy.ts',
    'ai-forecast.ts', 'ai-strategy.ts', 'ai-taunt.ts', 'ai-memory.ts', 'ai-damage.ts',
    'ai-keep.ts', 'ai-guanxing.ts', 'lethal.ts', 'position-score.ts', 'position-roles.ts',
    'ai-pimc.ts', 'ai-value.ts', 'ai-variant.ts',
]
const aiText = AI_SOURCE_FILES
    .map((name) => {
        try {
            return `\n-- ${name} --\n` + readFileSync(join(clientDir, 'src', 'engine', name), 'utf8')
        } catch {
            return ''
        }
    })
    .join('')

function countToken(text, token) {
    const pattern = new RegExp(`(?<![A-Za-z0-9_])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`, 'g')
    return (text.match(pattern) ?? []).length
}

function tokensOf(general, skill) {
    const stripped = skill.id.startsWith(general.id + '_') ? skill.id.slice(general.id.length + 1) : skill.id
    const short = stripped.split('_').pop()
    return [...new Set([skill.id, stripped, 'nos' + stripped, short, 'nos' + short])]
}

/** 该技能 id 是否在本地 AI 决策层出现过（含完整 id 与去前缀短名） */
function localHit(general, skill) {
    let hits = 0
    for (const token of tokensOf(general, skill)) {
        // 短名容易误命中（如 'lie' 出现在英文注释里），只用于 >=4 字符的 token
        if (token.length < 4) continue
        hits += countToken(aiText, token)
    }
    return hits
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
        return {
            id: skill.id,
            name: skill.name,
            covered: best.hits > 0,
            ...best,
            localHits: localHit(general, skill),
        }
    })
    const covered = skills.filter((skill) => skill.covered)
    const absorbedSkills = covered.filter((skill) => skill.localHits > 0)
    const status = covered.length === 0
        ? 'upstream-none'
        : absorbedSkills.length === 0
            ? 'not-absorbed'
            : absorbedSkills.length === covered.length
                ? 'absorbed'
                : 'partial'
    return {
        id: general.id,
        name: general.name,
        skills,
        covered: covered.length,
        absorbed: absorbedSkills.length,
        total: skills.length,
        status,
    }
})
const byId = new Map(generalReports.map((report) => [report.id, report]))

const pools = {
    classic2013: CLASSIC_POOL_IDS,
    balance: BALANCE_POOL_IDS,
    balance_ext: BALANCE_EXT_POOL_IDS,
    brawl: BRAWL_POOL_IDS,
}

const STATUS_LABEL = {
    absorbed: '已吸收',
    partial: '部分吸收',
    'not-absorbed': '未吸收',
    'upstream-none': '上游无逻辑',
}

function poolSummary(ids) {
    const reports = ids.map((id) => byId.get(id)).filter(Boolean)
    const count = (status) => reports.filter((report) => report.status === status).length
    return {
        total: reports.length,
        absorbed: count('absorbed'),
        partial: count('partial'),
        missing: count('not-absorbed'),
        upstreamNone: count('upstream-none'),
    }
}

const lines = [
    '# 上游逐将 AI 覆盖清单',
    '',
    '> 生成命令：`node client/scripts/audit/upstream-ai-inventory.mjs`',
    `> 上游目录：\`${upstreamDir}\``,
    '> 口径：',
    '> - 上游命中：技能 token（完整 id / 去武将前缀 / nos+技能）出现在上游 Lua 文本里，表示有可移植逻辑；',
    '> - 本地吸收：同一 token 出现在本地 AI 决策层（local-ai、general-playbook、ai-*.ts、position-*.ts、lethal）；',
    '>   只在 generals.ts 的技能文本或 game-actions 的结算里出现不算吸收。',
    '> - 状态：所有有上游逻辑的技能都被 AI 决策层引用 = 已吸收；一部分 = 部分吸收；一个都没有 = 未吸收；',
    '>   上游本身没有该技能的逻辑 = 上游无逻辑（不属于待补）。',
    '',
    '## 总览',
    '',
    '| 池 | 武将 | 已吸收 | 部分吸收 | 未吸收 | 上游无逻辑 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
]
for (const [pool, ids] of Object.entries(pools)) {
    const summary = poolSummary(ids)
    lines.push(`| ${pool} | ${summary.total} | ${summary.absorbed} | ${summary.partial} | ${summary.missing} | ${summary.upstreamNone} |`)
}

lines.push('', '## 统率三军（classic2013）', '')
lines.push('| 武将 | 状态 | 上游命中 | 已吸收 | 上游主要文件 | 待补技能 |')
lines.push('| --- | --- | ---: | ---: | --- | --- |')
for (const id of CLASSIC_POOL_IDS) {
    const report = byId.get(id)
    if (!report) continue
    const missing = report.skills
        .filter((skill) => skill.covered && skill.localHits === 0)
        .map((skill) => skill.id)
    const files = [...new Set(report.skills.filter((skill) => skill.covered).map((skill) => skill.file))]
    lines.push(`| ${report.name} \`${report.id}\` | ${STATUS_LABEL[report.status]} | ${report.covered}/${report.total} | ${report.absorbed} | ${files.join(', ') || '—'} | ${missing.join(', ') || '—'} |`)
}

lines.push('', '## 全部武将（按状态与缺口排序）', '')
const ranked = [...generalReports].sort((a, b) =>
    (b.covered - b.absorbed) - (a.covered - a.absorbed) || a.id.localeCompare(b.id))
for (const report of ranked) {
    const missing = report.skills
        .filter((skill) => skill.covered && skill.localHits === 0)
        .map((skill) => skill.id)
    const suffix = missing.length > 0 ? `，缺 ${missing.join(', ')}` : ''
    lines.push(`- \`${report.id}\` ${report.name}：${STATUS_LABEL[report.status]}（上游 ${report.covered}/${report.total}，已吸收 ${report.absorbed}）${suffix}`)
}

writeFileSync(outFile, lines.join('\n') + '\n')
console.log(`覆盖清单已写入 ${outFile}`)
for (const [pool, ids] of Object.entries(pools)) {
    const summary = poolSummary(ids)
    console.log(`${pool}: ${summary.total} 将，已吸收 ${summary.absorbed}，部分 ${summary.partial}，未吸收 ${summary.missing}，上游无逻辑 ${summary.upstreamNone}`)
}

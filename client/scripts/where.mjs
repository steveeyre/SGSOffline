#!/usr/bin/env node
/**
 * SGSOffline 仓库定位器：给智能体/新会话一个统一的第一跳。
 *
 * 用法（仓库根目录或 client/ 下都可以）：
 *   npm run where -- 仁德
 *   npm run where -- liubei_rende
 *   npm run where -- 刘备
 *   npm run where -- liubei
 *   npm run where -- 技能文本锁
 *
 * 识别到技能 id / 技能名 / 武将 id / 武将名时，输出定义位置、条款、实现文件、
 * 检查文件、手册与下一步命令；否则在源码/检查/设计文档里做关键词扫描。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = resolve(clientDir, '..')
const argv = process.argv.slice(2)
const query = argv.find((a) => !a.startsWith('--'))?.trim()
const maxPerGroup = Math.max(3, Number(argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? 12) || 12)

if (!query) {
    console.log(`用法：npm run where -- <武将名/武将id/技能名/skill_id/关键词>`)
    console.log(`例：  npm run where -- 仁德`)
    console.log(`      npm run where -- liubei_rende`)
    console.log(`      npm run where -- 刘备`)
    process.exit(1)
}

const rel = (abs) => relative(repoDir, abs).replace(/\\/g, '/')
const read = (abs) => {
    try { return readFileSync(abs, 'utf8') } catch { return '' }
}
const linesOf = (text) => text.replace(/^\uFEFF/, '').split(/\r?\n/)

// ── 解析 generals.ts：武将、技能、将池 ───────────────────────────────────
const generalsPath = join(clientDir, 'src', 'engine', 'generals.ts')
const generalsText = read(generalsPath)
const generalsLines = linesOf(generalsText)
const generalEntries = []
const skillEntries = []
let currentGeneral = null
for (let i = 0; i < generalsLines.length; i++) {
    const line = generalsLines[i]
    const gm = /^        id: '([a-z][a-z0-9_]*)', name: '([^']+)', maxHp\b/.exec(line)
    if (gm) {
        currentGeneral = { id: gm[1], name: gm[2], line: i + 1, skills: [] }
        generalEntries.push(currentGeneral)
        continue
    }
    if (!currentGeneral) continue
    const sm = /^\s{12,}id: '([a-z][a-z0-9_]*)', name: '([^']+)',?$/.exec(line)
    if (sm && sm[1] !== currentGeneral.id) {
        let description = ''
        for (let j = i; j < Math.min(i + 8, generalsLines.length); j++) {
            const dm = /^\s*description: '((?:[^'\\]|\\.)*)'/.exec(generalsLines[j])
            if (dm) { description = dm[1].replace(/\\'/g, "'").replace(/\\n/g, ' '); break }
            if (j > i && /^\s*\{\s*$/.test(generalsLines[j])) break
        }
        const entry = {
            id: sm[1], name: sm[2], line: i + 1, generalId: currentGeneral.id,
            generalName: currentGeneral.name, description,
        }
        skillEntries.push(entry)
        currentGeneral.skills.push(entry)
    }
}

const poolNames = [
    ['CLASSIC_POOL_IDS', '2013 经典池'],
    ['BALANCE_POOL_IDS', '平衡版池'],
    ['BALANCE_EXT_POOL_IDS', '平衡扩展池'],
    ['BRAWL_POOL_IDS', '乱斗池'],
]
const pools = new Map()
for (const [constName, label] of poolNames) {
    const m = new RegExp(`export const ${constName}: string\\[\\] = \\[([\\s\\S]*?)\\n\\]`).exec(generalsText)
    if (!m) continue
    for (const id of [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])) {
        if (!pools.has(id)) pools.set(id, [])
        pools.get(id).push(`${label}（${constName}）`)
    }
}

// ── 技能条款表 ──────────────────────────────────────────────────────────
const specPath = join(clientDir, 'checks', 'data', 'skill-spec.tsv')
const specRows = []
for (const line of linesOf(read(specPath))) {
    if (!line.trim() || line.startsWith('#') || line.startsWith('skill_id\t')) continue
    const c = line.split('\t')
    if (c.length >= 7) {
        specRows.push({
            skillId: c[0], seq: c[1], kind: c[2], clause: c[3],
            expect: c[4], assert: c[5], state: c[6],
        })
    }
}
const specBySkill = new Map()
for (const row of specRows) {
    if (!specBySkill.has(row.skillId)) specBySkill.set(row.skillId, [])
    specBySkill.get(row.skillId).push(row)
}

// ── 文件索引与搜索工具 ─────────────────────────────────────────────────
const walk = (dir, predicate) => {
    const out = []
    if (!existsSync(dir)) return out
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.git', '.batch', 'dist', '.cache'].includes(ent.name)) continue
        const abs = join(dir, ent.name)
        if (ent.isDirectory()) out.push(...walk(abs, predicate))
        else if (predicate(abs)) out.push(abs)
    }
    return out
}
const codeFiles = [
    ...walk(join(clientDir, 'src'), (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.d.ts')),
    ...walk(join(clientDir, 'checks'), (f) => /\.(ts|tsx)$/.test(f)),
    ...walk(join(repoDir, 'shared', 'src'), (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.d.ts')),
]
const codeIndex = new Map()
const getCodeLines = (file) => {
    if (!codeIndex.has(file)) codeIndex.set(file, linesOf(read(file)))
    return codeIndex.get(file)
}
const includesToken = (text, token) =>
    text.includes(`'${token}'`) || text.includes(`"${token}"`) || text.includes(`\`${token}\``)
const findCodeMatches = (token, roots, limit = maxPerGroup) => {
    const hits = []
    for (const file of codeFiles) {
        if (roots && !roots.some((r) => file.startsWith(r))) continue
        if (file === generalsPath) continue
        const lines = getCodeLines(file)
        let count = 0
        let first = null
        let sample = ''
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i]
            if (!includesToken(line, token) && !line.includes(token)) continue
            count++
            if (first === null) {
                first = i + 1
                sample = line.trim().slice(0, 110)
            }
        }
        if (count > 0) hits.push({ file: rel(file), line: first, count, sample })
    }
    return hits.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file)).slice(0, limit)
}
const manifest = (() => {
    try { return JSON.parse(read(join(clientDir, 'checks-manifest.json'))) } catch { return [] }
})()
const manifestEntries = new Map(manifest.map((m) => [m.entry, m]))
const checkCommand = (fileRel) => {
    const clientRel = fileRel.startsWith('client/') ? fileRel.slice('client/'.length) : fileRel
    const entry = manifestEntries.get(clientRel)
    if (!entry) return null
    return `cd client && node scripts/run-engine-checks.mjs ${clientRel}`
}
const findCheckFiles = (token, assertLabels) => {
    const hits = []
    for (const file of codeFiles) {
        if (!file.startsWith(join(clientDir, 'checks'))) continue
        if (file.endsWith('_skill-spec-check.ts')) continue
        const text = read(file)
        let score = 0
        let sample = ''
        for (const label of assertLabels) {
            if (label !== '-' && text.includes(label)) { score += 5; sample ||= label }
        }
        if (includesToken(text, token)) { score += 1; sample ||= `skill_id '${token}'` }
        if (score > 0) {
            const lines = linesOf(text)
            const line = lines.findIndex((l) => assertLabels.some((x) => x !== '-' && l.includes(x)) || includesToken(l, token)) + 1
            hits.push({ file: rel(file), score, line, sample })
        }
    }
    return hits.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file)).slice(0, maxPerGroup)
}
const findText = (files, token, limit = maxPerGroup) => {
    const hits = []
    for (const file of files) {
        const lines = linesOf(read(file))
        for (let i = 0; i < lines.length; i++) {
            if (!lines[i].includes(token)) continue
            hits.push({ file: rel(file), line: i + 1, sample: lines[i].trim().slice(0, 120) })
            break
        }
        if (hits.length >= limit) break
    }
    return hits
}
const handbookForGeneral = (id) => {
    const dir = join(repoDir, 'docs', 'handbook', 'generals')
    if (!existsSync(dir)) return null
    const files = readdirSync(dir).filter((f) => f.endsWith('.md'))
    return files.find((f) => f === `${id}.md` || f.replace(/\.md$/, '').split('&').includes(id)) ?? null
}
const graphLine = (file, id, mode = 'key') => {
    const abs = join(clientDir, file)
    const lines = linesOf(read(abs))
    const re = mode === 'array'
        ? new RegExp(`\\['${id}'\\s*,`)
        : new RegExp(`^\\s*(?:'${id}'|${id})\\s*:`)
    const idx = lines.findIndex((l) => re.test(l))
    if (idx < 0) return null
    return { file: rel(abs), line: idx + 1, sample: lines[idx].trim().slice(0, 110) }
}

const fmtHit = (h) => `  ${h.file}:${h.line}  ${h.sample}`

const exactGeneral = generalEntries.find((g) => g.id === query)
    ?? generalEntries.find((g) => g.name === query)
const exactSkill = skillEntries.find((s) => s.id === query)
    ?? skillEntries.find((s) => s.name === query)
const partialGeneral = !exactGeneral && generalEntries.filter((g) => g.id.includes(query) || g.name.includes(query))
const partialSkill = !exactSkill && skillEntries.filter((s) => s.id.includes(query) || s.name.includes(query))

if (exactSkill) {
    const id = exactSkill.id
    const sameDefs = skillEntries.filter((s) => s.id === id)
    const owners = [...new Set(sameDefs.map((s) => `${s.generalId}【${s.generalName}】`))]
    console.log(`🔎 技能 ${id}【${exactSkill.name}】`)
    console.log('')
    console.log(`▸ 定义：${rel(generalsPath)}:${exactSkill.line}`)
    if (owners.length > 1) console.log(`  归属：${owners.join('、')}`)
    if (exactSkill.description) console.log(`  描述：${exactSkill.description}`)
    const rows = specBySkill.get(id) ?? []
    console.log('')
    console.log(`▸ 条款表：${rel(specPath)}（${rows.length} 条）`)
    for (const row of rows.slice(0, 12)) {
        console.log(`  #${row.seq} [${row.kind}/${row.state}] ${row.expect || row.clause}`)
        if (row.assert && row.assert !== '-') console.log(`    断言：${row.assert}`)
    }
    if (rows.length > 12) console.log(`  … 其余 ${rows.length - 12} 条见 ${rel(specPath)}`)
    const impl = findCodeMatches(id, [join(clientDir, 'src')]).filter((x) => x.file !== rel(generalsPath))
    console.log('')
    console.log(`▸ 实现/引用（src，${impl.length} 个文件）`)
    for (const h of impl) console.log(fmtHit(h))
    if (!impl.length) console.log('  （没有直接含 skill_id 的源码；检查技能包是否漏挂或 id 是否拼错）')
    const labels = rows.filter((r) => r.state === 'asserted').map((r) => r.assert)
    const checks = findCheckFiles(id, labels)
    console.log('')
    console.log(`▸ 断言检查（${checks.length} 个文件）`)
    for (const h of checks.slice(0, 8)) {
        const cmd = checkCommand(h.file)
        console.log(`  ${h.file}:${h.line}  [${h.sample}]${cmd ? `  → ${cmd}` : ''}`)
    }
    if (!checks.length) console.log('  （未找到对应断言：先在 checks/engine/ 补含技能名的 check，并登记 skill-spec.tsv）')
    const docFiles = [
        join(repoDir, 'README.md'), join(repoDir, 'AGENTS.md'),
        ...walk(join(repoDir, 'docs', 'design'), (f) => f.endsWith('.md')),
    ]
    const docs = findText(docFiles, id, 5)
    const changelog = join(repoDir, 'CHANGELOG.md')
    const changelogLines = linesOf(read(changelog))
    const clHits = []
    for (let i = changelogLines.length - 1; i >= 0 && clHits.length < 3; i--) {
        if (changelogLines[i].includes(id)) clHits.push(i + 1)
    }
    console.log('')
    console.log('▸ 文档/台账')
    const hbFiles = [...new Set(owners.flatMap((o) => {
        const gid = o.match(/^([a-z0-9_]+)/)?.[1]
        const hb = gid ? handbookForGeneral(gid) : null
        return hb ? [`docs/handbook/generals/${hb}`] : []
    }))]
    if (hbFiles.length) console.log(`  操作手册：${hbFiles.join('、')}`)
    if (docs.length) for (const h of docs) console.log(fmtHit(h))
    if (changelogLines.length) console.log(`  CHANGELOG.md 命中 ${clHits.length ? clHits.map((n) => `L${n}`).join('、') : '无'}（最近 ${clHits.length} 条）`)
    console.log('')
    console.log('▸ 下一步')
    if (checks[0]) console.log(`  单跑断言的检查：${checkCommand(checks[0].file) ?? `cd client && node scripts/run-engine-checks.mjs ${checks[0].file.replace(/^client\//, '')}`}`)
    console.log('  改了描述：同步 checks/data/skill-spec.tsv 条款与断言后，cd client && node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --accept=' + id)
    console.log('  改了实现：cd client && npm run check:affected')
    console.log('  全量收口：npm run check')
    process.exit(0)
}

if (exactGeneral) {
    const id = exactGeneral.id
    console.log(`🔎 武将 ${id}【${exactGeneral.name}】`)
    console.log('')
    console.log(`▸ 定义：${rel(generalsPath)}:${exactGeneral.line}`)
    console.log(`  将池：${(pools.get(id) ?? ['未加入任何池（只存在于 GENERALS）']).join('、')}`)
    console.log('')
    console.log(`▸ 技能（${exactGeneral.skills.length} 个）`)
    for (const s of exactGeneral.skills) {
        const rows = specBySkill.get(s.id) ?? []
        const asserted = rows.filter((r) => r.state === 'asserted').length
        const checks = findCheckFiles(s.id, rows.filter((r) => r.state === 'asserted').map((r) => r.assert))
        console.log(`  - ${s.id}【${s.name}】 @ generals.ts:${s.line} · 条款 ${rows.length}（asserted ${asserted}）· 检查 ${checks.length} 个文件`)
        if (checks[0]) console.log(`    断样例：${checks[0].file}:${checks[0].line}`)
    }
    console.log('')
    console.log('▸ 登记检查')
    for (const [label, file, mode] of [
        ['流派表', 'src/engine/general-archetypes.ts', 'array'],
        ['定位表', 'src/engine/general-meta.ts', 'key'],
        ['布阵覆盖表', 'src/engine/position-roles.ts', 'key'],
        ['标签生成物', 'src/engine/general-tags.ts', 'key'],
        ['原画映射', 'src/data/generalImages.ts', 'key'],
        ['共用原画表', 'src/data/generalArtFallbacks.ts', 'key'],
    ]) {
        const hit = graphLine(file, id, mode)
        if (hit) console.log(`  ✅ ${label}：${hit.file}:${hit.line}  ${hit.sample}`)
        else console.log(`  ·  ${label}：未登记（${file}）`)
    }
    const art = join(clientDir, 'public', 'generals', `${id}.webp`)
    console.log(`  ${existsSync(art) ? '✅' : '· '} 专属原画：${rel(art)}${existsSync(art) ? '' : '（不存在；复用别人图需登记 generalArtFallbacks）'}`)
    const hb = handbookForGeneral(id)
    console.log(`  ${hb ? '✅' : '· '} 操作手册：${hb ? `docs/handbook/generals/${hb}` : '未生成（cd client && npm run handbook:gen -- --all）'}`)
    const impl = findCodeMatches(id, [join(clientDir, 'src')]).filter((x) => !x.file.startsWith('src/engine/generals.ts'))
    console.log('')
    console.log(`▸ 其他源码引用（${impl.length} 个文件）`)
    for (const h of impl.slice(0, 10)) console.log(fmtHit(h))
    console.log('')
    console.log('▸ 新建武将的检查清单（详见 docs/design/arch-ai-operations.md）')
    console.log('  1) 在 generals.ts 的武将池分区补定义，并把 id 加入对应 *_POOL_IDS')
    console.log('  2) general-archetypes.ts 补主分类/副标签，同步 checks/engine/_archetypes-check.ts 的 EXPECTED / 指纹')
    console.log('  3) 在 checks/data/skill-spec.tsv 为每个技能写条款，并补 checks 断言后 --accept 技能文本锁')
    console.log('  4) 原画落 client/public/generals/<id>.webp，登记 generalImages.ts（或 generalArtFallbacks.ts）')
    console.log('  5) 在 docs/general-tags/generals-tags.xlsx 补十维行，cd client && npm run tags:gen')
    console.log('  6) cd client && npm run handbook:gen -- --all；再跑 npm run check')
    process.exit(0)
}

if (partialGeneral.length || partialSkill.length) {
    console.log(`🔎 匹配到 ${partialGeneral.length} 名武将、${partialSkill.length} 个技能：`)
    for (const g of partialGeneral.slice(0, 20)) console.log(`  - 武将 ${g.id}【${g.name}】 (${g.skills.map((s) => s.name).join('/')})`)
    for (const s of partialSkill.slice(0, 30)) console.log(`  - 技能 ${s.id}【${s.name}】 (${s.generalId}【${s.generalName}】)`)
    if (partialGeneral.length + partialSkill.length > 30) console.log('  …（更多请缩窄关键词）')
    process.exit(0)
}

// ── 关键词扫描 ──────────────────────────────────────────────────────────
const scanFiles = [
    ...codeFiles,
    ...walk(join(repoDir, 'docs', 'design'), (f) => f.endsWith('.md')),
    join(repoDir, 'README.md'), join(repoDir, 'AGENTS.md'), join(repoDir, 'CHANGELOG.md'),
]
const grouped = new Map()
for (const file of scanFiles) {
    if (file.endsWith('generals.ts') && file === generalsPath) continue
    const lines = linesOf(read(file))
    let shown = 0
    for (let i = 0; i < lines.length; i++) {
        if (!lines[i].includes(query)) continue
        const relFile = rel(file)
        const group = relFile.startsWith('client/checks/') ? '检查'
            : relFile.startsWith('client/src/') ? '源码'
                : relFile.endsWith('.md') ? '文档' : '其他'
        if (!grouped.has(group)) grouped.set(group, [])
        if (grouped.get(group).length < maxPerGroup * 2) {
            grouped.get(group).push({ file: relFile, line: i + 1, sample: lines[i].trim().slice(0, 120) })
        }
        shown++
        if (shown >= 3) break
    }
}
console.log(`🔎 关键词「${query}」（不是精确的武将/技能 id 或名称，按文本扫描）`)
if (!grouped.size) {
    console.log('没有匹配；试试武将名、skill_id 或更短的关键词。')
    process.exit(1)
}
for (const [group, hits] of grouped) {
    console.log('')
    console.log(`▸ ${group}（前 ${Math.min(hits.length, maxPerGroup)} 条）`)
    for (const h of hits.slice(0, maxPerGroup)) console.log(fmtHit(h))
}

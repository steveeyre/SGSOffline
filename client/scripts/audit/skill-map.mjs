#!/usr/bin/env node
/**
 * 技能挂载点查询（只读，除 `--anchors` 会改写设计文档的标记块）。
 *
 * 解决的问题：技能的实现、登记、响应、锚点分散在几十个文件里，名字又是拼音 id，
 * 新人无法从「醉锋」推到「哪个文件」。这里给三条入口：
 *
 *   npm run map:skills -- --id=zuifeng       按技能 id / 中文技能名 / 武将 id / 武将名查
 *   npm run map:skills -- --owners           登记表：skillId → 中文名 → 武将 → 挂载 → 文件
 *   npm run map:skills                        概览：包数、登记数、挂载数、静态出口数
 *   npm run map:anchors                       重新生成锚点表并写回 docs/design/arch-trigger-model.md
 *
 * 锚点表的唯一实现是 `checks/repo/_skill-map-check.ts`（`--print-anchors`），本脚本只负责
 * 调它、把结果塞进标记块——两处各写一套扫描迟早会分叉。登记表与查询走本脚本的文本扫描，
 * 因为还要拿中文名（要 esbuild 载入 generals.ts）。
 */
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const clientDir = resolve(scriptDir, '../..')
const repoRoot = resolve(clientDir, '..')
const srcDir = join(clientDir, 'src')
const engineDir = join(srcDir, 'engine')
const docPath = join(repoRoot, 'docs/design/arch-trigger-model.md')
const cacheDir = join(clientDir, 'node_modules/.cache')

const args = process.argv.slice(2)
const optionValue = (name) => {
    const hit = args.find((a) => a.startsWith(`${name}=`))
    return hit ? hit.slice(name.length + 1) : undefined
}

// ── 源码扫描 ────────────────────────────────────────────────
const checksDir = join(clientDir, 'checks')
const files = []
const checkFiles = []
const walk = (dir, prefix = '', out = files) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name
        if (entry.isDirectory()) walk(join(dir, entry.name), rel, out)
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push({ rel, abs: join(dir, entry.name) })
    }
}
walk(engineDir, '')
walk(checksDir, '', checkFiles)
const texts = new Map(files.map((f) => [f.rel, readFileSync(f.abs, 'utf8')]))
const checkTexts = new Map(checkFiles.map((f) => [f.rel, readFileSync(f.abs, 'utf8')]))

/** 技能登记：主动技 / 第二阶段 / 响应（与 _skill-map-check 的口径一致） */
const registrations = []
for (const [rel, text] of texts) {
    for (const m of text.matchAll(/registerSkillHandler\s*\(\s*'([a-z0-9_]+)'/g)) registrations.push({ kind: '主动技', id: m[1], file: rel })
    for (const m of text.matchAll(/registerSkillOption\s*\(\s*'([a-z0-9_]+)'/g)) registrations.push({ kind: '第二阶段', id: m[1], file: rel })
    for (const m of text.matchAll(/registerSkillResponse(?:Matched)?\s*\(\s*([A-Za-z0-9_.]+)\s*,\s*'([a-z0-9_]+)'/g)) registrations.push({ kind: `响应·${m[1]}`, id: m[2], file: rel })
}

/** 静态出口：被 turn-* / card-play 直接调用的 maybe* / trigger* */
const statics = []
for (const [rel, text] of texts) {
    for (const m of text.matchAll(/export function ((?:maybe|trigger)[A-Za-z0-9_]*)/g)) statics.push({ name: m[1], file: rel })
}

const packs = files.filter((f) => /-skills\.ts$|-kuangao\.ts$/.test(f.rel)).map((f) => f.rel)

// ── generals.ts 数据（中文名 → 拼音 id）────────────────────
async function loadGenerals() {
    mkdirSync(cacheDir, { recursive: true })
    const outfile = join(cacheDir, 'skill-map-generals.cjs')
    await build({
        stdin: {
            contents: `import { GENERALS } from './src/engine/generals'
process.stdout.write(JSON.stringify(GENERALS))`,
            resolveDir: clientDir,
            sourcefile: 'skill-map-generals.ts',
            loader: 'ts',
        },
        bundle: true,
        platform: 'node',
        format: 'cjs',
        outfile,
        logLevel: 'warning',
        alias: { 'sgsoffline-shared': join(repoRoot, 'shared/src/index.ts') },
    })
    const result = spawnSync(process.execPath, [outfile], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    if (result.status !== 0) throw new Error(result.stderr)
    return JSON.parse(result.stdout)
}

const generals = await loadGenerals()
/** skillId → { skillName, generalName } */
const skillMeta = new Map()
for (const g of generals) {
    for (const s of g.skills ?? []) {
        if (!skillMeta.has(s.id)) skillMeta.set(s.id, { skillName: s.name, generalName: `${g.name}（${g.id}）` })
    }
}

const packOf = (id) => [...new Set(registrations.filter((r) => r.id === id).map((r) => r.file))]

// ── 模式 1：--anchors ───────────────────────────────────────
if (args.includes('--anchors')) {
    const gen = spawnSync(
        process.execPath,
        [join(clientDir, 'scripts/run-engine-checks.mjs'), 'checks/repo/_skill-map-check.ts', '--print-anchors'],
        { cwd: clientDir, encoding: 'utf8' },
    )
    if (gen.status !== 0) {
        console.error(gen.stderr || gen.stdout)
        process.exit(gen.status ?? 1)
    }
    const begin = '<!-- BEGIN:anchors -->'
    const end = '<!-- END:anchors -->'
    const doc = readFileSync(docPath, 'utf8')
    const start = doc.indexOf(begin)
    const stop = doc.indexOf(end)
    if (start < 0 || stop <= start) {
        console.error(`docs/design/arch-trigger-model.md 缺少 ${begin} … ${end} 标记块`)
        process.exit(1)
    }
    const next = `${doc.slice(0, start + begin.length)}\n${gen.stdout.trim()}\n${doc.slice(stop)}`
    writeFileSync(docPath, next)
    console.log(`已刷新 ${relative(repoRoot, docPath)} 的锚点表（${gen.stdout.trim().split('\n').length - 2} 行）`)
    process.exit(0)
}

// ── 模式 2：--owners ───────────────────────────────────────
if (args.includes('--owners')) {
    const rows = [...new Set(registrations.map((r) => r.id))].sort()
    console.log('| skillId | 技能 | 武将 | 挂载 | 文件 |')
    console.log('| --- | --- | --- | --- | --- |')
    for (const id of rows) {
        const meta = skillMeta.get(id)
        const kinds = [...new Set(registrations.filter((r) => r.id === id).map((r) => r.kind))].join('、')
        console.log(`| \`${id}\` | ${meta?.skillName ?? '（未在 generals.ts 中登记）'} | ${meta?.generalName ?? '—'} | ${kinds} | ${packOf(id).join('<br>')} |`)
    }
    console.log(`\n共 ${rows.length} 个已登记技能；另有 ${statics.length} 个静态出口（无 id，按文件归位）`)
    process.exit(0)
}

// ── 模式 3：--id=xxx 查询 ──────────────────────────────────
const query = optionValue('--id')
if (query) {
    const hits = new Set()
    if (skillMeta.has(query)) hits.add(query)
    for (const [id, meta] of skillMeta) {
        if (meta.skillName === query) hits.add(id)
    }
    for (const g of generals) {
        if (g.id === query || g.name === query) for (const s of g.skills ?? []) hits.add(s.id)
    }
    if (hits.size === 0) {
        console.log(`没有匹配「${query}」的技能或武将。可先 ` + '`npm run map:skills -- --owners` 看全表。')
        process.exit(1)
    }
    for (const id of hits) {
        const meta = skillMeta.get(id)
        console.log(`\n■ ${id}${meta ? `　${meta.generalName} · ${meta.skillName}` : '（generals.ts 未登记）'}`)
        const regs = registrations.filter((r) => r.id === id)
        if (regs.length) for (const r of regs) console.log(`  登记  ${r.kind.padEnd(8)} ${r.file}`)
        else console.log('  登记  —（没有 registerSkillHandler / Option / Response，只能靠钩子或静态出口生效）')
        const stat = statics.filter((s) => staticOwnsSkill(s, id))
        if (stat.length) console.log(`  出口  ${stat.map((s) => `${s.name}@${s.file}`).join('、')}`)
        const mentions = [...texts].filter(([, t]) => t.includes(id)).map(([rel]) => rel)
        console.log(`  提及（完整 id）${mentions.length} 个文件：`)
        for (const rel of mentions.slice(0, 12)) console.log(`        ${rel}`)
        if (mentions.length > 12) console.log(`        …另有 ${mentions.length - 12} 个`)
        const checkMentions = [...checkTexts].filter(([, t]) => t.includes(id)).map(([rel]) => `checks/${rel}`)
        if (checkMentions.length) {
            console.log(`  检查提及（完整 id）${checkMentions.length} 个文件：`)
            for (const rel of checkMentions.slice(0, 12)) console.log(`        ${rel}`)
            if (checkMentions.length > 12) console.log(`        …另有 ${checkMentions.length - 12} 个`)
        }
        // 实现里常按技能后缀命名局部变量 / 函数（ctx.qianlongMax、confirmCaomaoQianlong），
        // 只搜完整 id 会漏掉这些文件，所以补一遍后缀检索
        const short = id.split('_').pop()
        if (short && short.length >= 4) {
            const loose = [...texts]
                .filter(([, t]) => t.includes(short))
                .map(([rel]) => rel)
                .filter((rel) => !mentions.includes(rel))
            if (loose.length) {
                console.log(`  片段提及（按「${short}」检索）${loose.length} 个文件：`)
                for (const rel of loose.slice(0, 10)) console.log(`        ${rel}`)
                if (loose.length > 10) console.log(`        …另有 ${loose.length - 10} 个`)
            }
            const checkLoose = [...checkTexts]
                .filter(([, t]) => t.includes(short))
                .map(([rel]) => `checks/${rel}`)
                .filter((rel) => !checkMentions.includes(rel))
            if (checkLoose.length) {
                console.log(`  检查片段提及（按「${short}」检索）${checkLoose.length} 个文件：`)
                for (const rel of checkLoose.slice(0, 10)) console.log(`        ${rel}`)
                if (checkLoose.length > 10) console.log(`        …另有 ${checkLoose.length - 10} 个`)
            }
        }
    }
    process.exit(0)
}

/** 静态出口是否属于这个技能：只看该函数体（到下一个顶层 export / 顶格 `}` 为止）里有没有出现这个 id */
function staticOwnsSkill({ name, file }, id) {
    const text = texts.get(file) ?? ''
    const start = text.indexOf(`export function ${name}`)
    if (start < 0) return false
    const rest = text.slice(start)
    const nextExport = rest.indexOf('\nexport ', 1)
    const topLevelClose = rest.indexOf('\n}\n')
    const stop = [nextExport, topLevelClose].filter((n) => n > 0).sort((a, b) => a - b)[0] ?? rest.length
    return rest.slice(0, stop).includes(id)
}

// ── 模式 4：概览 ──────────────────────────────────────────
const byKind = registrations.reduce((acc, r) => acc.set(r.kind, (acc.get(r.kind) ?? 0) + 1), new Map())
console.log(`技能包 ${packs.length} 个 ｜ 登记 ${registrations.length} 条 ｜ 静态出口 ${statics.length} 个`)
console.log(`  登记分布：${[...byKind].map(([k, n]) => `${k} ${n}`).join(' ｜ ')}`)
const noReg = [...skillMeta.keys()].filter((id) => !registrations.some((r) => r.id === id))
console.log(`  有技能文本但没有登记的 id：${noReg.length} 个（靠钩子 / 静态出口 / 复合流程生效）`)
console.log('\n单个技能怎么查：npm run map:skills -- --id=zuifeng')
console.log('全表：npm run map:skills -- --owners    锚点表：npm run map:anchors')

/**
 * 检测器 D：逐将条款审计（静态盘点，不开对局）。
 *
 * 对乱斗池（或指定池）每个技能汇总四类证据，找出「文本与实现 / 断言对不上」的候选：
 *   1. 条款：`checks/data/skill-spec.tsv` 是否登记、是否已断言（pending / partial）、
 *      是否落在 `skill-spec-unlisted.json`（文本有限次但未进条款表的待收敛队列）；
 *   2. 挂载 / 实现：技能 id 在 `src/engine/**`（generals.ts 之外）出现的位置与命中行；
 *   3. 断言：`checks/**` 里是否出现该技能的中文名 / id（含 check 标题）；
 *   4. 自对弈发动率：读取最近一次 `audit:rules --coverage` 的 `.batch/rule-audit-*` 产物
 *      （summary.txt 的「技能覆盖 / 零出现」段），或由 `--coverage=<dir>` 指定。
 *
 * 用法：
 *   npm run audit:skills                       总览：各缺口计数 + 候选清单
 *   npm run audit:skills -- --only=pending     只看某一类缺口（pending / unlisted / unmounted / unchecked / zero）
 *   npm run audit:skills -- --skill=张裕       单技能详情卡：文本、条款、挂载点、实现片段、断言、自对弈出现
 *   npm run audit:skills -- --pool=brawl --json
 *
 * 产物（默认 `.batch/skill-audit-<时间戳>/`）：summary.txt / gaps.json
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { BRAWL_POOL_IDS, GENERALS } from '../../src/engine/generals'
import { SkillType } from 'sgsoffline-shared'

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((x) => x.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0 && argv[at + 1] !== undefined && !argv[at + 1].startsWith('--')) return argv[at + 1]
    return undefined
}
const hasFlag = (name: string): boolean => process.argv.includes(`--${name}`)

if (hasFlag('help')) {
    console.log([
        '逐将条款审计（检测器 D）：',
        '  --pool=V        武将池（默认 brawl）',
        '  --skill=X       单个技能详情：技能 id / 中文名 / 武将 id / 武将名',
        '  --only=K        只看某类缺口：pending / unlisted / unmounted / unchecked / zero',
        '  --coverage=DIR  指定 rule-audit 产物目录（默认取 .batch/rule-audit-* 里最新一份）',
        '  --json          输出 JSON',
        '  --out=DIR       产物目录（默认 .batch/skill-audit-<时间戳>）',
        '  --no-write      不写产物',
    ].join('\n'))
    process.exit(0)
}

const cwd = process.cwd()
const pool = readArg('pool') ?? 'brawl'
if (!['classic2013', 'balance', 'balance_ext', 'brawl'].includes(pool)) {
    console.error(`未知武将池：${pool}`)
    process.exit(2)
}
const only = readArg('only')
const skillQuery = readArg('skill')

// ── 1. 池内技能（含 grantedSkills，按 id 去重）──────────────────
const poolIds = pool === 'brawl' ? new Set(BRAWL_POOL_IDS) : undefined
interface SkillRow {
    id: string
    name: string
    type: string
    description: string
    generalId: string
    generalName: string
}
const skills = new Map<string, SkillRow>()
for (const g of GENERALS) {
    if (poolIds && !poolIds.has(g.id)) continue
    const all = [...(g.skills ?? [])]
    for (const s of all) {
        if (!s?.id || skills.has(s.id)) continue
        skills.set(s.id, {
            id: s.id, name: s.name ?? '', type: String(s.type ?? ''),
            description: s.description ?? '', generalId: g.id, generalName: g.name ?? g.id,
        })
    }
}

// ── 2. 条款表 / 未登记队列 ─────────────────────────────────────
interface SpecRow {
    skillId: string; seq: number; kind: string; clause: string; expect: string; assert: string; state: string
}
const specRows: SpecRow[] = []
for (const line of readFileSync(join(cwd, 'checks', 'data', 'skill-spec.tsv'), 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#') || line.startsWith('skill_id\t')) continue
    const p = line.split('\t')
    if (p.length < 7) continue
    specRows.push({
        skillId: p[0], seq: Number(p[1]), kind: p[2], clause: p[3], expect: p[4], assert: p[5], state: p[6],
    })
}
const specById = new Map<string, SpecRow[]>()
for (const r of specRows) {
    const list = specById.get(r.skillId) ?? []
    list.push(r)
    specById.set(r.skillId, list)
}
const unlistedPath = join(cwd, 'checks', 'data', 'skill-spec-unlisted.json')
let unlisted = new Set<string>()
if (existsSync(unlistedPath)) {
    try {
        const j = JSON.parse(readFileSync(unlistedPath, 'utf8')) as { ids?: string[] }
        unlisted = new Set(j.ids ?? [])
    } catch { /* 坏文件按空集处理 */ }
}

// ── 3. 源码 / 断言文本索引 ──────────────────────────────────────
function walk(dir: string, out: string[] = []): string[] {
    if (!existsSync(dir)) return out
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, e.name)
        if (e.isDirectory()) walk(abs, out)
        else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out.push(abs)
    }
    return out
}
const engineFiles = walk(join(cwd, 'src', 'engine')).filter((f) => !f.endsWith('generals.ts'))
const checkFiles = walk(join(cwd, 'checks'))
const engineTexts = new Map(engineFiles.map((f) => [f, readFileSync(f, 'utf8')]))
const checkTexts = new Map(checkFiles.map((f) => [f, readFileSync(f, 'utf8')]))

interface LineHit { file: string; line: number; text: string }
function hitsIn(texts: Map<string, string>, needle: string, limit = 6): LineHit[] {
    if (!needle) return []
    const out: LineHit[] = []
    for (const [abs, text] of texts) {
        if (!text.includes(needle)) continue
        const lines = text.split(/\r?\n/)
        for (let i = 0; i < lines.length; i++) {
            if (!lines[i].includes(needle)) continue
            out.push({ file: relative(cwd, abs).replace(/\\/g, '/'), line: i + 1, text: lines[i].trim().slice(0, 160) })
            if (out.length >= limit) return out
        }
    }
    return out
}

// ── 4. 最近一次自对弈覆盖（可选）───────────────────────────────
interface CoverageInfo {
    dir?: string
    fired: Map<string, number>   // `${gid}/${name}` → noteSkillUsed 次数
    mention: Map<string, number> // 技能名 → 日志提及次数
    silent: Set<string>          // `${gid}/${name}` 出场武将中零出现
}
const coverage: CoverageInfo = { fired: new Map(), mention: new Map(), silent: new Set() }
function loadCoverage(): void {
    let dir = readArg('coverage')
    if (!dir) {
        const batchDir = join(cwd, '.batch')
        if (!existsSync(batchDir)) return
        const cands = readdirSync(batchDir)
            .filter((n) => n.startsWith('rule-audit-'))
            .map((n) => join(batchDir, n))
            .filter((p) => existsSync(join(p, 'summary.txt'))
                && readFileSync(join(p, 'summary.txt'), 'utf8').includes('零出现'))
            .sort((a, b) => statSync(join(b, 'summary.txt')).mtimeMs - statSync(join(a, 'summary.txt')).mtimeMs)
        dir = cands[0]
    }
    if (!dir) return
    const summaryPath = existsSync(dir) && statSync(dir).isDirectory() ? join(dir, 'summary.txt') : dir
    if (!existsSync(summaryPath)) return
    coverage.dir = relative(cwd, summaryPath).replace(/\\/g, '/')
    for (const line of readFileSync(summaryPath, 'utf8').split(/\r?\n/)) {
        const s = line.trim()
        const sm = /^\s*-\s+([a-z0-9_]+)\s*\/\s*([^()\s]+)\s*\(([a-z0-9_]+)\)\s*\[/.exec(line)
        if (sm) { coverage.silent.add(`${sm[1]}/${sm[2]}`); continue }
        // 技能覆盖段里只列了零出现明细；出现次数需 --coverage 产物的明细（这里以静默名单为准）
    }
}
loadCoverage()

// ── 5. 逐技能归类 ──────────────────────────────────────────────
interface SkillAudit extends SkillRow {
    specCount: number
    specs: SpecRow[]
    pending: SpecRow[]
    unlisted: boolean
    engineHits: LineHit[]
    checkHitCount: number
    zeroCovered: boolean
}
const audited: SkillAudit[] = []
for (const s of skills.values()) {
    const specs = specById.get(s.id) ?? []
    const pending = specs.filter((r) => r.state === 'pending' || r.state === 'partial')
    const engineHits = hitsIn(engineTexts, s.id, 4)
    const nameHit = hitsIn(checkTexts, s.name, 50)
    const idHit = hitsIn(checkTexts, s.id, 50)
    audited.push({
        ...s,
        specCount: specs.length,
        specs,
        pending,
        unlisted: unlisted.has(s.id),
        engineHits,
        checkHitCount: nameHit.length + idHit.length,
        zeroCovered: coverage.silent.has(`${s.generalId}/${s.name}`),
    })
}

const gaps = {
    pending: audited.filter((s) => s.pending.length > 0),
    unlisted: audited.filter((s) => s.unlisted),
    unmounted: audited.filter((s) => {
        if (s.type === String(SkillType.LOCKED)) return false
        if (s.engineHits.length > 0) return false
        // 变体技能复用基武将同名技能的 id（`<武将>_jie_<技能>` / `<武将>_jing_<技能>`）不算未挂载
        const base = s.id.replace(/_jie_/, '_').replace(/_jing_/, '_').replace(/_sp_/, '_')
        return base === s.id || hitsIn(engineTexts, base, 1).length === 0
    }),
    unchecked: audited.filter((s) => s.checkHitCount === 0),
    zero: audited.filter((s) => s.zeroCovered),
}
type GapKind = keyof typeof gaps

// ── 6. 单技能详情卡 ────────────────────────────────────────────
if (skillQuery) {
    const q = skillQuery
    const hit = [...skills.values()].find((s) => s.id === q || s.name === q || s.generalId === q || s.generalName === q)
    if (!hit) { console.error(`找不到技能：${q}`); process.exit(2) }
    const a = audited.find((x) => x.id === hit.id)!
    const lines: string[] = []
    lines.push(`【${a.generalName} · ${a.name}】 ${a.id} [${a.type}]`)
    lines.push(`文本：${a.description}`)
    lines.push('')
    lines.push(`条款（skill-spec.tsv ${a.specs.length} 条${a.unlisted ? '；在 unlisted 待收敛队列' : ''}）：`)
    for (const r of a.specs) lines.push(`  [${r.state}] ${r.kind}｜${r.clause} → ${r.expect} ／ 断言：${r.assert}`)
    if (a.specs.length === 0) lines.push('  （未登记）')
    lines.push('')
    lines.push(`实现 / 挂载点（src/engine 命中 ${a.engineHits.length}${a.engineHits.length >= 4 ? '+' : ''} 处）：`)
    for (const h of a.engineHits) lines.push(`  ${h.file}:${h.line}  ${h.text}`)
    if (a.engineHits.length === 0) lines.push('  （generals.ts 之外没有任何引用 → 疑似未实现 / 未接线）')
    lines.push('')
    lines.push(`断言（checks/ 命中 ${a.checkHitCount} 行）：`)
    for (const h of hitsIn(checkTexts, a.name, 8)) lines.push(`  ${h.file}:${h.line}  ${h.text}`)
    if (a.checkHitCount === 0) lines.push('  （没有任何断言提到该技能）')
    lines.push('')
    lines.push(`自对弈覆盖：${coverage.dir ? (a.zeroCovered ? '零出现（出场武将中既未发动也未在日志提及）' : '出现过（或武将未出场）') : '未找到 rule-audit 产物（先跑 npm run audit:rules -- --coverage）'}`)
    console.log(lines.join('\n'))
    process.exit(0)
}

// ── 7. 总览输出 ────────────────────────────────────────────────
const lines: string[] = []
lines.push(`逐将条款审计（池 ${pool}，技能 ${audited.length} 个）`)
lines.push(`自对弈覆盖来源：${coverage.dir ?? '无（先跑 npm run audit:rules -- --from=... --count=... --coverage）'}`)
lines.push('')
const gapOrder: GapKind[] = ['pending', 'unlisted', 'unmounted', 'unchecked', 'zero']
const gapTitle: Record<GapKind, string> = {
    pending: '未断言条款（skill-spec 里 pending / partial）',
    unlisted: '未登记条款（文本有限次但不在 skill-spec.tsv，unlisted 待收敛队列）',
    unmounted: '未挂载 / 未实现（generals.ts 之外 src/engine 零引用，锁定技除外）',
    unchecked: '无断言（checks/ 里没有任何一行提到技能名或 id）',
    zero: '自对弈零出现（出场武将里既未 noteSkillUsed 也未在日志提及）',
}
for (const k of gapOrder) {
    if (only && only !== k) continue
    const list = gaps[k]
    lines.push(`## ${gapTitle[k]}：${list.length} 个`)
    for (const s of list) {
        const detail = k === 'pending' ? `（${s.pending.length} 条：${s.pending.map((r) => `${r.kind}:${r.clause.slice(0, 18)}`).join(' / ')}）` : ''
        lines.push(`  - ${s.generalId} / ${s.name} (${s.id}) [${s.type}]${detail}`)
    }
    lines.push('')
}
const summary = lines.join('\n')
console.log(summary)

const payload = {
    pool,
    coverage: coverage.dir ?? null,
    counts: Object.fromEntries(gapOrder.map((k) => [k, gaps[k].length])) as Record<GapKind, number>,
    gaps: Object.fromEntries(gapOrder.map((k) => [k, gaps[k].map((s) => ({ id: s.id, name: s.name, generalId: s.generalId, type: s.type }))])),
}
if (hasFlag('json')) console.log(JSON.stringify(payload, null, 2))
if (!hasFlag('no-write')) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
    const outDir = resolve(readArg('out') ?? join('.batch', `skill-audit-${stamp}`))
    mkdirSync(outDir, { recursive: true })
    writeFileSync(join(outDir, 'summary.txt'), `${summary}\n`)
    writeFileSync(join(outDir, 'gaps.json'), `${JSON.stringify(payload, null, 2)}\n`)
    console.log(`产物：${outDir}`)
}
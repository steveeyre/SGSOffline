#!/usr/bin/env node
/**
 * 检测器 B / C：变异审计（机械变异实现，看现有断言抓不抓得住）。
 *
 * 检测器 B（value）：
 *   从 `checks/data/skill-spec.tsv` 里 state=asserted 的「数值 / 次数 / 效果」条款取数，
 *   在技能实现所在文件里找同值的数字字面量，机械改成 N-1 / N+1；
 *   若该技能关联的检查片仍然全绿 ⇒ 这个数值/次数没有被断言锁住。
 *
 * 检测器 C（order）：
 *   扫描 `src/engine/**` 全部 `register*(...)` 挂载点，按「注册函数 + 首参（阶段 / 键）」分组；
 *   同一组里 ≥2 个带 order 的挂载点即为「同时机锚点」。把相邻两个 order 对调，
 *   若关联检查片仍然全绿 ⇒ 结算先后没有被断言锁住（order 对调反测）。
 *
 * 用法：
 *   npm run audit:mutate -- --kind=order            只列同时机锚点与可对调序对（静态，不改进源码）
 *   npm run audit:mutate -- --kind=value            列可生成的数值变异（静态）
 *   npm run audit:mutate -- --kind=order --run --pick=3
 *   npm run audit:mutate -- --kind=value --run --skill=lusu_mou_duduan --limit=3
 *   npm run audit:mutate -- --kind=order --run --limit=5 [--check=<切片子串>]
 *
 * ──run 模式会临时改写 src/engine 下的源码、跑完立刻还原（finally + 信号处理）；
 * 跑 --run 时不要同时手改同一批文件。不自动提交。
 *
 * 退出码：0 = 扫描完成；1 = --run 发现「变异后断言仍全绿」；2 = 参数错误。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const argv = process.argv.slice(2)
const readArg = (name) => {
    const eq = argv.find((a) => a.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    return at >= 0 && argv[at + 1] !== undefined && !argv[at + 1].startsWith('--') ? argv[at + 1] : undefined
}
const hasFlag = (name) => argv.includes(`--${name}`)

if (hasFlag('help')) {
    console.log([
        '变异审计（检测器 B 数值 / C 顺序）：',
        '  --kind=order|value|all   变异种类（默认 all，仅静态清单）',
        '  --run                    真正应用变异并跑关联检查片（跑完还原源码）',
        '  --limit=N                --run 时最多跑 N 个变异（默认 3）',
        '  --pick=N                 order 模式：只跑第 N 对序对（静态清单里的编号）',
        '  --skill=ID               value 模式：只处理某个技能 id',
        '  --check=SUBSTR           指定检查片（传给 run-engine-checks 的切片名），覆盖自动定位',
        '  --no-write               不写 .batch 产物',
    ].join('\n'))
    process.exit(0)
}
const kind = readArg('kind') ?? 'all'
const run = hasFlag('run')
const limit = Number(readArg('limit') ?? '3')
const pick = readArg('pick')
if (!['order', 'value', 'all'].includes(kind)) { console.error(`未知 --kind：${kind}`); process.exit(2) }

// ── 文件扫描 ────────────────────────────────────────────────────
function walk(dir, out = []) {
    if (!existsSync(dir)) return out
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, e.name)
        if (e.isDirectory()) walk(abs, out)
        else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out.push(abs)
    }
    return out
}
const engineFiles = walk(join(clientDir, 'src', 'engine'))
const checkFiles = walk(join(clientDir, 'checks'))
const rel = (abs) => relative(clientDir, abs).replace(/\\/g, '/')

/** skillId → 中文技能名（读 generals.ts：`id: 'xxx', name: '中文'`；找不到返回 undefined） */
const skillCnCache = new Map()
let generalsText
function skillNameOf(skillId) {
    if (skillCnCache.has(skillId)) return skillCnCache.get(skillId)
    if (generalsText === undefined) {
        try { generalsText = readFileSync(join(clientDir, 'src', 'engine', 'generals.ts'), 'utf8') } catch { generalsText = '' }
    }
    const m = generalsText.match(new RegExp(`id:\\s*'${skillId}'\\s*,\\s*\\r?\\n?\\s*name:\\s*'([^']+)'`))
    const name = m?.[1]
    skillCnCache.set(skillId, name)
    return name
}

// ── 还原保护：任何退出路径都把被改文件恢复原样 ─────────────────
const originals = new Map() // abs -> string
function restoreAll() {
    for (const [abs, text] of originals) {
        try { writeFileSync(abs, text, 'utf8') } catch { /* 尽力还原 */ }
    }
    originals.clear()
}
process.on('exit', restoreAll)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => { restoreAll(); process.exit(130) })
}
function mutateFile(abs, mutate) {
    if (!originals.has(abs)) originals.set(abs, readFileSync(abs, 'utf8'))
    const before = readFileSync(abs, 'utf8')
    const after = mutate(before)
    if (after === before) return false
    writeFileSync(abs, after, 'utf8')
    return true
}
function restore(abs) {
    if (!originals.has(abs)) return
    writeFileSync(abs, originals.get(abs), 'utf8')
    originals.delete(abs)
}

function runCheck(slice, checkAbs) {
    const args = slice
        ? [join(clientDir, 'scripts/run-engine-checks.mjs'), slice]
        : [join(clientDir, 'scripts/run-engine-checks.mjs'), checkAbs]
    const res = spawnSync(process.execPath, args, {
        cwd: clientDir, encoding: 'utf8', timeout: 300000, maxBuffer: 1024 * 1024 * 16,
    })
    return { ok: res.status === 0, status: res.status, tail: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.split(/\r?\n/).filter(Boolean).slice(-3).join(' | ') }
}

/** 按源文件名反推武将关键字，再找关联检查片（caoying-skills.ts → caoying / caoying_*） */
function relatedChecksByFile(abs) {
    const base = rel(abs).split('/').pop().replace(/\.ts$/, '').replace(/-(sp-)?skills?$/, '')
    const [general, variant] = base.split('-')
    const needles = new Set([base, base.replace(/-/g, '_'), general, general.replace(/-/g, '_')])
    if (variant) needles.add(`${general}_${variant}`)
    return relatedChecks([...needles].filter((n) => n.length >= 4)).map(rel)
}

/** 按技能 id / 中文名找关联检查片（优先 engine / modes 下的切片文件） */
function relatedChecks(needles) {
    const hits = []
    for (const abs of checkFiles) {
        // 只跑真正的检查片（_checks-*.ts）；_audit* / baseline / 工具脚本不算
        if (!/\/_checks-[^/]+\.ts$/.test(abs.replace(/\\/g, '/')) && !/\/_checks-[^/]+\.ts$/.test(abs)) continue
        if (abs.includes('_skill-audit') || abs.includes('_rule-audit')) continue
        const text = readFileSync(abs, 'utf8')
        if (needles.some((n) => n && text.includes(n))) hits.push(abs)
    }
    return hits.slice(0, 2)
}

// ════════════════════════════════════════════════════════════════
// 检测器 C：同时机锚点的 order 对调
// ════════════════════════════════════════════════════════════════
function collectOrderPairs() {
    const entries = []
    for (const abs of engineFiles) {
        const text = readFileSync(abs, 'utf8')
        const re = /\b(register[A-Za-z0-9_]*)\s*\(\s*(?:'([^']*)'\s*,\s*)?(?:([0-9]+)\s*,\s*)?/g
        for (const m of text.matchAll(re)) {
            const before = text.slice(Math.max(0, m.index - 24), m.index)
            if (/\bfunction\s+$/.test(before)) continue // 定义行
            if (m[3] === undefined) continue
            const orderStr = m[3]
            const orderIdx = m.index + m[0].lastIndexOf(orderStr)
            const line = text.slice(0, m.index).split('\n').length
            // 取紧随其后的回调标识（最多 60 字符），用于定位关联检查
            const after = text.slice(m.index + m[0].length, m.index + m[0].length + 70)
            entries.push({
                fn: m[1], stage: m[2] ?? '', order: Number(orderStr), orderIdx, abs, file: rel(abs), line,
                cb: after.replace(/\s+/g, ' ').trim().slice(0, 60),
            })
        }
    }
    const groups = new Map()
    for (const e of entries) {
        const key = `${e.fn}(${e.stage || '—'})`
        const list = groups.get(key) ?? []
        list.push(e)
        groups.set(key, list)
    }
    const pairs = []
    for (const [key, list] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const sorted = [...list].sort((a, b) => a.order - b.order)
        for (let i = 0; i + 1 < sorted.length; i++) {
            const a = sorted[i]
            const b = sorted[i + 1]
            pairs.push({ key, a, b })
        }
    }
    return { entries, groups, pairs }
}

// ════════════════════════════════════════════════════════════════
// 检测器 B：数值 / 次数变异
// ════════════════════════════════════════════════════════════════
function collectValueMutants(skillFilter) {
    const tsv = readFileSync(join(clientDir, 'checks', 'data', 'skill-spec.tsv'), 'utf8')
    const rows = []
    for (const line of tsv.split(/\r?\n/)) {
        if (!line || line.startsWith('#') || line.startsWith('skill_id\t')) continue
        const p = line.split('\t')
        if (p.length < 7 || p[6] !== 'asserted') continue
        if (!['数值', '次数', '效果'].includes(p[2])) continue
        if (skillFilter && p[0] !== skillFilter) continue
        const nums = [...`${p[4]} ${p[3]}`.matchAll(/(?<![\d.])(\d+)(?![\d.])/g)].map((m) => Number(m[1]))
            .filter((n) => Number.isInteger(n) && n >= 0 && n <= 20)
        if (nums.length === 0) continue
        rows.push({ skillId: p[0], kind: p[2], clause: p[3], expect: p[4], nums: [...new Set(nums)] })
    }
    // 技能 id → 实现文件（engine 里出现该 id 的文件，跳过 ai-* 看评测层）
    const mutants = []
    const seen = new Set()
    for (const row of rows) {
        const allFiles = engineFiles.filter((abs) => !abs.endsWith('generals.ts'))
            .filter((abs) => readFileSync(abs, 'utf8').includes(`'${row.skillId}'`))
        const coreFiles = allFiles.filter((abs) => !/\/ai-[^/]*\.ts$/.test(rel(abs)))
        const files = (coreFiles.length > 0 ? coreFiles : allFiles).slice(0, 2)
        for (const abs of files) {
            const text = readFileSync(abs, 'utf8')
            const lines = text.split('\n')
            const idLines = lines.map((l, i) => (l.includes(`'${row.skillId}'`) ? i : -1)).filter((i) => i >= 0)
            const windows = idLines.map((i) => [Math.max(0, i - 20), Math.min(lines.length - 1, i + 45)])
            for (const n of row.nums) {
                for (const [lo, hi] of windows) {
                    for (let i = lo; i <= hi; i++) {
                        const line = lines[i]
                        if (!new RegExp(`(?<![\\w.$-])${n}(?![\\w.])`).test(line)) continue
                        if (/^\s*(import|\/\/|\*)/.test(line)) continue
                        if (/\.length\b|\?\?\s*-1|generals\[/.test(line)) continue
                        for (const next of [n - 1, n + 1]) {
                            if (next < 0) continue
                            const key = `${abs}:${i}:${n}->${next}`
                            if (seen.has(key)) continue
                            seen.add(key)
                            mutants.push({
                                skillId: row.skillId, kind: row.kind, clause: row.clause, abs, file: rel(abs),
                                line: i + 1, from: n, to: next, lineText: line.trim().slice(0, 140),
                            })
                        }
                    }
                }
            }
        }
    }
    return mutants
}

function applyLineMutation(abs, lineNo, from, to) {
    return mutateFile(abs, (text) => {
        const lines = text.split('\n')
        const i = lineNo - 1
        if (i < 0 || i >= lines.length) return text
        // 只替换该行里第一个独立数字 from
        const re = new RegExp(`(?<![\\w.$])${from}(?![\\w.])`)
        if (!re.test(lines[i])) return text
        lines[i] = lines[i].replace(re, String(to))
        return lines.join('\n')
    })
}

function applyOrderSwap(a, b) {
    // 同文件（b 在 a 后）：从后往前替换，避免偏移错位
    const ops = [a, b].sort((x, y) => y.orderIdx - x.orderIdx)
    const touched = new Set()
    try {
        for (const op of ops) {
            const other = op === a ? b : a
            if (!mutateFile(op.abs, (text) => `${text.slice(0, op.orderIdx)}${other.order}${text.slice(op.orderIdx + String(op.order).length)}`)) {
                return false
            }
            touched.add(op.abs)
        }
        return true
    } catch (error) {
        for (const abs of touched) restore(abs)
        throw error
    }
}

// ════════════════════════════════════════════════════════════════
// 执行
// ════════════════════════════════════════════════════════════════
const out = []
const say = (line = '') => { out.push(line); console.log(line) }
let gapsFound = 0

if (kind === 'order' || kind === 'all') {
    const { entries, groups, pairs } = collectOrderPairs()
    const multi = [...groups.entries()].filter(([, l]) => l.length >= 2)
    say(`## 检测器 C（顺序）：register* 挂载 ${entries.length} 处 · 同时机锚点 ${multi.length} 组 · 可对调序对 ${pairs.length} 对`)
    // 只展示含不同回调（不同技能）的组，最多 25 对
    const shown = pairs.slice(0, 25)
    shown.forEach((p, i) => {
        say(`  [${i}] ${p.key} order ${p.a.order} @${p.a.file}:${p.a.line}(${p.a.cb || '?'}) ⇄ order ${p.b.order} @${p.b.file}:${p.b.line}(${p.b.cb || '?'})`)
    })
    if (pairs.length > shown.length) say(`  … 另有 ${pairs.length - shown.length} 对，用 --kind=order --run --pick=N 跑指定一对`)
    if (run && kind === 'order') {
        const targets = pick !== undefined ? [pairs[Number(pick)]].filter(Boolean) : pairs.slice(0, limit)
        say('')
        say(`## 顺序对调反测（${targets.length} 对）`)
        for (const [idx, p] of targets.entries()) {
            const checks = readArg('check')
                ? [readArg('check')]
                : relatedChecksByFile(p.a.abs).concat(relatedChecksByFile(p.b.abs))
            if (checks.length === 0) { say(`  - ${p.key} ${p.a.order}⇄${p.b.order}：未定位到关联检查片（用 --check= 指定）`); continue }
            if (!applyOrderSwap(p.a, p.b)) { say(`  - ${p.key}：源码已被改动/未命中，跳过`); continue }
            let caught = false
            let detail = ''
            try {
                for (const c of checks) {
                    const r = runCheck(c.includes('/') ? undefined : c, c.includes('/') ? join(clientDir, c) : undefined)
                    detail += `${c}:${r.ok ? '绿' : '红'} `
                    if (!r.ok) { caught = true; break }
                }
            } finally {
                restore(p.a.abs); restore(p.b.abs)
            }
            if (caught) say(`  ok   ${p.key} ${p.a.order}⇄${p.b.order} 被断言抓住（${detail.trim()}）`)
            else { gapsFound++; say(`  GAP  ${p.key} ${p.a.order}⇄${p.b.order} 对调后仍全绿（${detail.trim()}）→ 结算顺序没有断言锁住：${p.a.file}:${p.a.line} / ${p.b.file}:${p.b.line}`) }
        }
    }
    say('')
}

if (kind === 'value' || kind === 'all') {
    const skillFilter = readArg('skill')
    const mutants = collectValueMutants(skillFilter)
    say(`## 检测器 B（数值 / 次数变异）：可生成 ${mutants.length} 个变异`)
    if (run && skillFilter) {
        const targets = mutants.slice(0, limit)
        say('')
        say(`## 数值变异实测（${targets.length} / ${mutants.length}）`)
        for (const m of targets) {
            const checks = readArg('check') ? [readArg('check')] : relatedChecks([m.skillId, skillNameOf(m.skillId)]).map(rel)
            if (checks.length === 0) { say(`  - ${m.skillId} ${m.file}:${m.line} ${m.from}→${m.to}：未定位到关联检查片`); continue }
            if (!applyLineMutation(m.abs, m.line, m.from, m.to)) { say(`  - ${m.skillId} ${m.file}:${m.line}：未命中，跳过`); continue }
            let caught = false
            let detail = ''
            try {
                for (const c of checks) {
                    const r = runCheck(c.includes('/') ? undefined : c, c.includes('/') ? join(clientDir, c) : undefined)
                    detail += `${c}:${r.ok ? '绿' : '红'} `
                    if (!r.ok) { caught = true; break }
                }
            } finally { restore(m.abs) }
            if (caught) say(`  ok   ${m.skillId} ${m.file}:${m.line} ${m.from}→${m.to} 被断言抓住（${detail.trim()}）`)
            else { gapsFound++; say(`  GAP  ${m.skillId} ${m.file}:${m.line} ${m.from}→${m.to} 仍全绿（${detail.trim()}）｜${m.lineText}`) }
        }
    } else if (kind === 'value') {
        const sample = mutants.slice(0, 20)
        for (const m of sample) say(`  - ${m.skillId} [${m.kind}] ${m.file}:${m.line} ${m.from}→${m.to} ｜${m.lineText}`)
        if (mutants.length > sample.length) say(`  … 另有 ${mutants.length - sample.length} 个；--run 需配 --skill=<id> 限定范围`)
    }
    say('')
}

if (!hasFlag('no-write')) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
    const dir = join(clientDir, '.batch', `mutation-audit-${stamp}`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'summary.txt'), `${out.join('\n')}\n`)
    console.log(`产物：${dir}`)
}
if (run && gapsFound > 0) process.exitCode = 1
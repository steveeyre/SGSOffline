/**
 * 「技能触发 smoke 表」常驻检查。
 *
 * 目的：防止「写了断言 / 条款，但从没真正把该技能触发起来」的假覆盖——
 * 特别是一个通用检查标签里恰好包含了某个技能名、却从没出现过该技能 id 的情况。
 *
 * 判定（两条都满足才算已覆盖）：
 *   1) 触发：checks/engine 里至少有一处以引号字面量形式写出该 skill_id；
 *   2) 断言：checks/engine 里至少有一条 check(...) 标签包含该技能名（去掉 ☆★ 前缀）。
 *
 * 未覆盖技能进 `checks/data/skill-smoke-baseline.json`（只减不增）：
 *   - 新冒出来的未覆盖技能直接红；
 *   - 已覆盖的旧条目提示可收紧基线（不强制，避免并行会话改测试时抖动）。
 *
 * 运行：
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-smoke-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-smoke-check.ts --write-baseline
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-smoke-check.ts --write-report
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-smoke-baseline.json')
const REPORT = join(process.cwd(), 'checks', 'data', 'skill-smoke-report.md')
const WRITE_BASELINE = process.argv.includes('--write-baseline')
const WRITE_REPORT = process.argv.includes('--write-report')
const EMIT_UNCOVERED = process.argv.includes('--emit-uncovered')

const ENGINE_CHECKS_DIR = join(process.cwd(), 'checks', 'engine')

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full, out)
        else if (name.endsWith('.ts')) out.push(full)
    }
    return out
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

interface SkillEntry {
    id: string
    name: string
    rawName: string
}

const skillById = new Map<string, SkillEntry>()
for (const g of GENERALS) {
    for (const s of [
        ...(g.skills ?? []),
        ...(((g as { grantedSkills?: unknown[] }).grantedSkills ?? []) as Array<{ id?: string; name?: string }>),
    ]) {
        if (!s?.id || skillById.has(s.id)) continue
        const rawName = s.name ?? s.id
        skillById.set(s.id, { id: s.id, name: rawName.replace(/^[☆★]+/, ''), rawName })
    }
}

let allSource = ''
const checkLabels: string[] = []
for (const file of walk(ENGINE_CHECKS_DIR)) {
    const src = readFileSync(file, 'utf8')
    allSource += `\n${src}`
    for (const m of src.matchAll(/\bcheck\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
        checkLabels.push(m[2])
    }
}

interface SmokeRow extends SkillEntry {
    idHit: boolean
    labelHit: boolean
    reason?: 'missing-id' | 'missing-assert' | 'both'
}

const rows: SmokeRow[] = []
for (const skill of skillById.values()) {
    const literalRe = new RegExp(`['"\`]${escapeRe(skill.id)}['"\`]`)
    const idHit = literalRe.test(allSource)
    const labelHit = checkLabels.some((label) => label.includes(skill.name))
    const row: SmokeRow = { ...skill, idHit, labelHit }
    if (!idHit || !labelHit) {
        row.reason = !idHit && !labelHit ? 'both' : !idHit ? 'missing-id' : 'missing-assert'
    }
    rows.push(row)
}
rows.sort((a, b) => a.id.localeCompare(b.id))
const uncovered = rows.filter((r) => r.reason)

if (WRITE_BASELINE) {
    writeFileSync(BASELINE, `${JSON.stringify({
        note: '技能触发 smoke 覆盖的未覆盖基线（只减不增）：每条 = checks/engine 里缺少该 skill_id 字面量触发（missing-id）、缺少含技能名的断言标签（missing-assert）或两者都缺（both）。新出现会让 _skill-smoke-check 变红；补上后可用 --write-baseline 收紧。',
        uncovered: uncovered.map((r) => ({ id: r.id, name: r.name, reason: r.reason })),
    }, null, 1)}\n`, 'utf8')
    console.log(`技能触发 smoke 基线已写出：${BASELINE}（未覆盖 ${uncovered.length} / 总计 ${rows.length}）`)
}

if (WRITE_REPORT) {
    const covered = rows.filter((r) => !r.reason)
    const byReason = {
        'missing-id': uncovered.filter((r) => r.reason === 'missing-id').length,
        'missing-assert': uncovered.filter((r) => r.reason === 'missing-assert').length,
        'both': uncovered.filter((r) => r.reason === 'both').length,
    }
    const md: string[] = []
    md.push('# 技能触发 smoke 表')
    md.push('')
    md.push('> 由 `node scripts/run-engine-checks.mjs checks/repo/_skill-smoke-check.ts --write-report` 生成。')
    md.push('> 判定口径：checks/engine 中既有该 `skill_id` 的引号字面量触发，又有含技能名的 `check()` 断言标签。')
    md.push('')
    md.push('## 总览')
    md.push('')
    md.push(`- 技能总数：**${rows.length}**`)
    md.push(`- 已覆盖（有触发 + 有断言）：**${covered.length} / ${rows.length}**（${((covered.length / rows.length) * 100).toFixed(1)}%）`)
    md.push(`- 未覆盖：**${uncovered.length}**（missing-id ${byReason['missing-id']} / missing-assert ${byReason['missing-assert']} / both ${byReason.both}）`)
    md.push('')
    md.push('## 已覆盖技能')
    md.push('')
    md.push('| 技能 | skill_id | 触发 | 断言 |')
    md.push('| --- | --- | --- | --- |')
    for (const r of covered) md.push(`| ${r.rawName} | ${r.id} | ✓ | ✓ |`)
    md.push('')
    md.push('## 未覆盖技能（基线）')
    md.push('')
    md.push('| 技能 | skill_id | 原因 |')
    md.push('| --- | --- | --- |')
    for (const r of uncovered) md.push(`| ${r.rawName} | ${r.id} | ${r.reason} |`)
    md.push('')
    writeFileSync(REPORT, md.join('\n'), 'utf8')
    console.log(`技能触发 smoke 报表已写出：${REPORT}`)
}

if (WRITE_BASELINE || WRITE_REPORT) finishChecks('技能触发 smoke 表（写出模式）')

if (EMIT_UNCOVERED) {
    for (const r of uncovered) console.log(`${r.id}\t${r.rawName}\t${r.reason}`)
    finishChecks(`技能触发 smoke 未覆盖清单：${uncovered.length} 个（写出模式）`)
}

let base: { uncovered?: Array<{ id: string; reason?: string }> } = {}
if (existsSync(BASELINE)) {
    try {
        base = JSON.parse(readFileSync(BASELINE, 'utf8')) as typeof base
    } catch {
        check('技能触发 smoke 基线可读', false, `${BASELINE} 解析失败 → 重新 --write-baseline`)
    }
} else {
    check('技能触发 smoke 基线可读', false, `${BASELINE} 缺失 → 跑 --write-baseline 生成后提交`)
}
const baseIds = new Set((base.uncovered ?? []).map((x) => (typeof x === 'string' ? x : x.id)))
const newUncovered = uncovered.filter((r) => !baseIds.has(r.id))
check('没有新的「未触发/未断言」技能', newUncovered.length === 0,
    `${newUncovered.slice(0, 6).map((r) => `${r.id}(${r.reason})`).join('、')} → 在 checks/engine 里补该 skill_id 的触发夹具和含技能名的 check 标签，或确认后 --write-baseline`)

const converged = [...baseIds].filter((id) => !uncovered.some((r) => r.id === id))
if (converged.length > 0) {
    console.log(`技能触发 smoke 已收敛 ${converged.length} 个（${converged.slice(0, 6).join('、')}），可重写基线收紧`)
}
check('基线里的未覆盖技能仍在 generals.ts 中', [...baseIds].every((id) => skillById.has(id)),
    `${[...baseIds].filter((id) => !skillById.has(id)).slice(0, 6).join('、')} → 技能已删/改名，--write-baseline 收紧`)

console.log(`技能触发 smoke：技能 ${rows.length} 个，已覆盖 ${rows.length - uncovered.length} 个，`
    + `未覆盖 ${uncovered.length} 个（基线 ${baseIds.size}，本轮收敛 ${converged.length}）`)
finishChecks('技能触发 smoke 表')
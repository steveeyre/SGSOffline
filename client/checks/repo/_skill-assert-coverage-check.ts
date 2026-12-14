/**
 * 条款级断言覆盖的棘轮。
 *
 * 现状（2026-12-14 实测）：数值 63%、时机 45%、次数 24%、目标 56% 的条款能在 checks 里找到同类线索。
 * 而历史台账 467 条里，时机 257、目标 260、次数 145 —— 覆盖率最低的几族正好是复发最高的几族。
 * 「有断言」不等于「断言对」，所以本片只管一件事：**不要让已有技能的覆盖悄悄退下去**。
 *
 * 口径是启发式的：
 *   - 技能归属按「check 标签里出现技能名」判定（同名技能共用标签池）；
 *   - 条款按 `。`/`；`/`①②③` 切分，特征按关键词识别。
 * 因此它低估真实覆盖（一个标签常常覆盖多条条款），只能排序优先级与防退化，
 * 不能当成「这条条款已被验证」的证明。真正的证明靠每片 check 里的断言本身。
 *
 * 基线按**技能逐个**锁，不锁全局分：
 *   `checks/data/skill-assert-baseline.json` = { perSkill: { id: [次数, 时机, 数值, 目标] }, zeroAssert: [...] }
 * 值是「未覆盖条款数」。已有的技能数值只能降不能升；不在基线里的技能（并行会话新加的武将）
 * 不参与判定，只在结尾提示补断言后重写基线 —— 否则多人并行改 generals.ts 时这片刻都在抖。
 *
 * 重写基线：
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-assert-coverage-check.ts --write-baseline
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const WRITE_BASELINE = process.argv.includes('--write-baseline')
const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-assert-baseline.json')

// ── 技能定义 ────────────────────────────────────────────
interface SkillItem { id: string; name: string; text: string }
const skills: SkillItem[] = []
const seen = new Set<string>()
for (const g of GENERALS) {
    for (const s of g.skills ?? []) {
        if (seen.has(s.id)) continue
        seen.add(s.id)
        skills.push({
            id: s.id,
            name: s.name.replace(/^[☆★]+/, '').trim(),
            text: ((s as { description?: string }).description ?? '').replace(/\s+/g, ' ').trim(),
        })
    }
}

// ── 断言标签池 ──────────────────────────────────────────
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return walk(p)
    return /\.(ts|mjs)$/.test(e.name) ? [p] : []
})
const labels: string[] = []
for (const file of walk(join(process.cwd(), 'checks'))) {
    if (file.endsWith('_skill-assert-coverage-check.ts')) continue
    const src = readFileSync(file, 'utf8')
    for (const m of src.matchAll(/\bcheck\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) labels.push(m[2])
}
const labelsOf = (name: string): string[] =>
    name.length >= 2 ? labels.filter((l) => l.includes(name)) : []

// ── 条款切分与特征 ──────────────────────────────────────
const FAMILIES: Array<{ key: string; re: RegExp; tokens: RegExp }> = [
    {
        key: '次数',
        re: /(每回合限|每阶段限|每轮限|出牌阶段限|限一次|限两次|限三次|限X次|每回合第一次|各限一次)/,
        tokens: /(限一次|限两次|限三次|每回合|每阶段|每轮|各限一次)/,
    },
    {
        key: '时机',
        re: /(准备阶段|判定阶段|摸牌阶段|出牌阶段|弃牌阶段|结束阶段|回合开始时|回合结束时|阶段开始时|阶段结束时|回合内|回合外)/,
        tokens: /(准备阶段|判定阶段|摸牌阶段|出牌阶段|弃牌阶段|结束阶段|开始时|结束时|回合内|回合外)/,
    },
    {
        key: '数值',
        re: /(摸[一两二三四五1-9]张|弃[一两二三四五1-9]张|至多|至少|[一两二三四五]张|[0-9]+张|X为|X 为|点数)/,
        tokens: /(张|至多|至少|X|点数)/,
    },
    {
        key: '目标',
        re: /(一名|至多.名|所有|其他角色|你攻击范围内|攻击范围内|距离)/,
        tokens: /(一名|至多|所有|其他角色|攻击范围|距离|目标)/,
    },
]

const splitClauses = (text: string): string[] => text
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, '\n')
    .split(/[。；\n]/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 4)

// ── 统计：每个技能的未覆盖条款数 [次数, 时机, 数值, 目标] ──
interface SkillStat { id: string; name: string; uncovered: number[]; totals: number[]; samples: string[] }
const stats: SkillStat[] = []
const zeroAssert: string[] = []
for (const s of skills) {
    const ls = labelsOf(s.name)
    if (ls.length === 0) zeroAssert.push(s.id)
    const uncovered = [0, 0, 0, 0]
    const totals = [0, 0, 0, 0]
    const samples: string[] = []
    for (const clause of splitClauses(s.text)) {
        FAMILIES.forEach((f, fi) => {
            if (!f.re.test(clause)) return
            totals[fi] += 1
            if (ls.some((l) => f.tokens.test(l))) return
            uncovered[fi] += 1
            if (samples.length < 3) samples.push(`${f.key}：${clause.slice(0, 30)}`)
        })
    }
    stats.push({ id: s.id, name: s.name, uncovered, totals, samples })
}

const perSkill: Record<string, number[]> = {}
for (const s of stats) perSkill[s.id] = s.uncovered

const snapshot = {
    generatedBy: 'node scripts/run-engine-checks.mjs checks/repo/_skill-assert-coverage-check.ts --write-baseline',
    note: '每个技能的未覆盖条款数 [次数,时机,数值,目标]。已有的技能只能降不能升；新技能不在表里，不参与判定。重写前先确认 generals.ts 没有正在改的批次。',
    families: FAMILIES.map((f) => f.key),
    perSkill,
    zeroAssert: [...zeroAssert].sort(),
}

if (WRITE_BASELINE) {
    writeFileSync(BASELINE, `${JSON.stringify(snapshot, null, 1)}\n`, 'utf8')
    console.log(`基线已写出：${BASELINE}（技能 ${stats.length}，零断言 ${zeroAssert.length}）`)
    finishChecks('技能断言覆盖基线（写出模式）')
}

interface Baseline { families: string[]; perSkill: Record<string, number[]>; zeroAssert: string[] }
// 先给空基线：catch 分支里 finishChecks 会 exit，但 tsc 看不到，不解构赋值会报 used before assigned
let base: Baseline = { families: [], perSkill: {}, zeroAssert: [] }
try {
    base = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline
} catch {
    check('覆盖基线文件可读', false, `${BASELINE} 缺失 → 跑 --write-baseline 生成后提交`)
    finishChecks('技能断言覆盖')
}

// ── 断言：只锁基线里已有的技能 ───────────────────────────
const baseIds = Object.keys(base.perSkill)
const baseZero = new Set(base.zeroAssert)
const nowById = new Map(stats.map((s) => [s.id, s]))
const known = stats.filter((s) => base.perSkill[s.id] !== undefined)
const fresh = stats.filter((s) => base.perSkill[s.id] === undefined)

const degraded: string[] = []
for (const s of known) {
    const b = base.perSkill[s.id] ?? [0, 0, 0, 0]
    FAMILIES.forEach((f, fi) => {
        if (s.uncovered[fi] > (b[fi] ?? 0)) {
            degraded.push(`${s.name}(${s.id})「${f.key}」${s.uncovered[fi]} > 基线 ${b[fi]}（${s.samples.join('/')}）`)
        }
    })
}
check('已有技能的条款覆盖不退化', degraded.length === 0,
    `${degraded.slice(0, 6).join('；')} → 补断言，或确认文本改了以后重写基线`)

const newlyZero = known.filter((s) => !baseZero.has(s.id) && s.uncovered.every((n) => n === 0) === false
    && zeroAssert.includes(s.id))
check('已有技能不会掉成零断言', newlyZero.length === 0,
    newlyZero.slice(0, 6).map((s) => `${s.name}(${s.id})`).join('、'))

check('技能总数没有意外下降（删技能要同步基线）', stats.length >= baseIds.length,
    `现在 ${stats.length}，基线 ${baseIds.length}`)

const lost = baseIds.filter((id) => !nowById.has(id))
check('基线里的技能都还在', lost.length === 0, lost.slice(0, 6).join('、'))

// ── 报表 ───────────────────────────────────────────────
const famLine = (fi: number): string => {
    const total = known.reduce((a, s) => a + s.totals[fi], 0)
    const unc = known.reduce((a, s) => a + s.uncovered[fi], 0)
    return `${FAMILIES[fi].key} 条款 ${total}，有线索 ${total - unc}（${total ? ((total - unc) / total * 100).toFixed(1) : '—'}%）`
}
console.log('')
console.log(`技能 ${stats.length}（基线内 ${known.length}，新增未纳入 ${fresh.length}），零断言 ${zeroAssert.length}（基线 ${baseZero.size}）`)
for (let i = 0; i < FAMILIES.length; i++) console.log(`  ${famLine(i)}`)
if (fresh.length > 0) {
    console.log(`  新增技能（未纳入基线，补断言后跑 --write-baseline）：${fresh.slice(0, 8).map((s) => s.name).join('、')}${fresh.length > 8 ? ` 等 ${fresh.length} 个` : ''}`)
}

finishChecks('技能断言覆盖')

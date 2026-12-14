/**
 * 问题修复台账的格式与归因门禁。
 *
 * 台账（根目录 `CHANGELOG.md` 的「问题修复台账」段）是唯一的修复历史。它此前只靠人读：
 * 467 条里大部分提到了技能名、其余写的是「某个界面」「某条流程」，于是
 * 「哪个技能被反复修」这件事无法统计 —— 而复发率正是排修复优先级的依据。
 *
 * 本片守三条，都只约束**新增**条目（F 编号大于 LEDGER_LEGACY_MAX，存量不追溯）：
 *  1. 标题里的 F 编号唯一；`第二批（F-006 ~ F-011）` 这类聚合标题不参与编号统计；
 *  2. 标题必须归因：含 `【技能名】`，或以 `基建：` 开头（确实不涉及具体技能的改动）；
 *  3. 正文必须写出「修复前现象」与「验证命令」——没有复现条件与验证方式的条目，
 *     下次复发时要重新定位，这正是历史返工的主因。
 *
 * 另外把复发榜打出来：同一技能被修 ≥2 次的清单，就是下一批该条款化 / 该补断言的对象。
 * 注意口径：只统计标题/正文里 `【技能名】` 写全的，写「该技能」的条目不计入，所以榜单偏低。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

/** 存量条目上限：编号大于它的才算新增。跳号允许，所以这个常数不用跟着涨 */
const LEDGER_LEGACY_MAX = 413

const md = readFileSync(join(process.cwd(), '..', 'CHANGELOG.md'), 'utf8')
const at = md.indexOf('## 问题修复台账')
check('CHANGELOG 里有问题修复台账段', at >= 0, at)

const ledger = at >= 0 ? md.slice(at) : ''
const blocks = ledger.split(/\n(?=### )/).filter((b) => /^### /.test(b))
const titleOf = (b: string): string => (b.split('\n')[0] ?? '').replace(/^### /, '').trim()

/** 带单个 F 编号的条目；`F-006 ~ F-011` 这种聚合标题跳过 */
const numbered = blocks.filter((b) => /F-\d{3,}/.test(titleOf(b)) && !/~/.test(titleOf(b)))
const nums = numbered.map((b) => Number(/F-(\d{3,})/.exec(titleOf(b))![1]))
check('台账里有带 F 编号的条目', numbered.length > 0, numbered.length)

const fresh = numbered.filter((b) => Number(/F-(\d{3,})/.exec(titleOf(b))![1]) > LEDGER_LEGACY_MAX)

const freshNums = fresh.map((b) => Number(/F-(\d{3,})/.exec(titleOf(b))![1]))
const dupFresh = freshNums.filter((n, i) => freshNums.indexOf(n) !== i)
check('新增台账编号不重复', dupFresh.length === 0, [...new Set(dupFresh)].join('、'))

// ── 只约束新增条目 ─────────────────────────────────────
const skillNames = new Set<string>()
for (const g of GENERALS) for (const s of g.skills ?? []) skillNames.add(s.name.replace(/^[☆★]+/, '').trim())
const attributed = (title: string): boolean => {
    if (/基建：/.test(title)) return true
    for (const m of title.matchAll(/【([^】]+)】/g)) if (skillNames.has(m[1].trim())) return true
    return false
}
const unattributed = fresh.filter((b) => !attributed(titleOf(b))).map(titleOf)
check('新增台账条目归因到技能（或写「基建：」）', unattributed.length === 0,
    `${unattributed.slice(0, 5).join('；')} → 标题写【技能名】；确实不涉及技能的用「基建：」开头`)

const noRepro = fresh.filter((b) => !/(修复前|现象|复现)/.test(b)).map(titleOf)
check('新增台账条目写了修复前现象', noRepro.length === 0, noRepro.slice(0, 5).join('；'))

const noVerify = fresh.filter((b) => !/(验证|npm run|node scripts|check)/.test(b)).map(titleOf)
check('新增台账条目写了验证命令', noVerify.length === 0, noVerify.slice(0, 5).join('；'))

// ── 复发榜：排后续优先级用，不是断言 ────────────────────
const hits = new Map<string, number>()
for (const b of blocks) {
    for (const m of b.matchAll(/【([^】]+)】/g)) {
        const name = m[1].trim()
        if (skillNames.has(name)) hits.set(name, (hits.get(name) ?? 0) + 1)
    }
}
const top = [...hits.entries()].sort((a, b) => b[1] - a[1])
console.log(`\n台账 ${blocks.length} 条（带编号 ${numbered.length}，本次新增 ${fresh.length}）；涉及技能 ${hits.size} 个`)
console.log('复发榜（≥2 次）：')
for (const [name, count] of top.filter(([, c]) => c >= 2).slice(0, 18)) {
    console.log(`  ${String(count).padStart(2)}  ${name}`)
}

finishChecks('台账格式与归因')

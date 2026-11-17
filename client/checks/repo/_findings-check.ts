/**
 * 问题台账（docs/audit/confirmed-findings.md）的编号检查。
 *
 * 台账靠编号互相引用：修复记录写「见 F-001」，提交信息写「F-005」，设计决策写
 * 「按 F-001 的做法」。编号复用不会让任何工具报错，只会让引用同时指向两条记录——
 * F-004 就曾被用了两次（核对队列、核对结果），后来者无法判断「F-004 说的是哪一条」。
 *
 * 编号允许跳号（早期批次合并成一个条目是正常的历史），但不允许重复、不允许倒序，
 * 因为倒序意味着新条目插到了旧条目中间，引用会指向错误的方向。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const path = join(process.cwd(), '..', 'docs', 'audit', 'confirmed-findings.md')
const lines = readFileSync(path, 'utf8').split('\n')

/** F-006 ~ F-012 在批次章节里用三级标题，一并计入 */
const entries: { id: string; line: number; title: string }[] = []
for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^#{2,3} (F-\d+)\b/)
    if (m) entries.push({ id: m[1].slice(2), line: i + 1, title: lines[i].trim() })
}

check('台账有条目', entries.length > 0, entries.length)

const badFormat = entries.filter(e => !/^\d{3}$/.test(e.id))
check('编号为三位数字', badFormat.length === 0, badFormat.map(e => `${e.line}: ${e.title}`))

const firstLine = new Map<string, number>()
const dups: string[] = []
for (const e of entries) {
    const seen = firstLine.get(e.id)
    if (seen !== undefined) dups.push(`F-${e.id} @${seen} 与 @${e.line}`)
    else firstLine.set(e.id, e.line)
}
check('编号唯一', dups.length === 0, dups)

const nums = entries.map(e => Number(e.id))
const outOfOrder: string[] = []
for (let i = 1; i < nums.length; i++) {
    if (nums[i] < nums[i - 1]) outOfOrder.push(`F-${entries[i - 1].id} @${entries[i - 1].line} 之后出现 F-${entries[i].id}`)
}
check('编号按出现顺序递增', outOfOrder.length === 0, outOfOrder)

console.log(`\n台账 ${entries.length} 条：${entries.map(e => 'F-' + e.id).join(' ')}`)
finishChecks('台账编号检查')

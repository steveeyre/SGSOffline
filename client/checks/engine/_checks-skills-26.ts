/**
 * 常驻检查第十批：拒绝路径不能改状态。
 *
 * 起因是 F-431（拒降点"不发动"仍弃牌）与 F-432（藏拙把 decline 当牌名记下）。
 * 这两条都不是"算错数值"，而是 confirm handler 没看 `data.action`，
 * 把 decline 当成 confirm 一路执行下去 —— 只在真点一次"不发动"时才现形。
 *
 * 这里对全库 `SKILL_ACTIVATE_CONFIRM` 注册做一遍机器扫描：造标准询问 → 点 decline →
 * 比对状态。基线锁住「当前已知会动的那些」，**新增一个就红**；修好一个不会红，
 * 只会提示可以收紧基线。这样并行会话新写的技能一旦漏判 action，这里立刻拦下。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'
import { declaresMandatory, scanDecline } from './_decline-lib'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-decline-baseline.json')
const WRITE = process.argv.includes('--write-baseline')

interface DirtyEntry {
    id: string
    /** flow=拒绝即结束流程 / once=问了就算用掉 / fallback=强制二选一的兜底 / noise=探针噪声 / pending=未判 */
    verdict?: 'flow' | 'once' | 'fallback' | 'noise' | 'pending'
    note?: string
}

interface DeclineBaseline {
    note?: string
    dirty: Array<string | DirtyEntry>
    crashed: string[]
}

const asEntry = (x: string | DirtyEntry): DirtyEntry => (typeof x === 'string' ? { id: x, verdict: 'pending' } : x)

const result = scanDecline()

if (WRITE) {
    let previous: DeclineBaseline = { dirty: [], crashed: [] }
    try {
        previous = JSON.parse(readFileSync(BASELINE, 'utf8')) as DeclineBaseline
    } catch {
        // 首次写出
    }
    // verdict 是人工判过的结论，重写基线时沿用，不要因为重新扫描就丢掉
    const old = new Map(previous.dirty.map((x) => {
        const e = asEntry(x)
        return [e.id, e] as const
    }))
    writeFileSync(BASELINE, `${JSON.stringify({
        note: '拒绝（decline）后状态仍然变化的技能，附人工判定：flow=拒绝后本来就要结束流程、'
            + 'once=问了就算用掉（防重问）、fallback=强制二选一的兜底、noise=探针上下文造成的假变化、'
            + 'pending=还没判。新出现的 id 会让 _checks-skills-26 变红。',
        dirty: result.dirty.map((d) => old.get(d.id) ?? { id: d.id, verdict: 'pending' as const }),
        crashed: result.crashed.map((c) => c.id),
    }, null, 1)}\n`, 'utf8')
    console.log(`拒绝基线已写出：${BASELINE}（dirty ${result.dirty.length}，crashed ${result.crashed.length}）`)
    finishChecks('拒绝路径（写出模式）')
}

let base: DeclineBaseline = { dirty: [], crashed: [] }
try {
    base = JSON.parse(readFileSync(BASELINE, 'utf8')) as DeclineBaseline
} catch {
    check('拒绝基线可读', false, `${BASELINE} 缺失 → 跑 --write-baseline 生成后提交`)
}

const baseDirty = new Set(base.dirty.map((x) => asEntry(x).id))
const baseCrashed = new Set(base.crashed)

const newDirty = result.dirty.filter((d) => !baseDirty.has(d.id))
check('没有新的「拒绝后仍然改状态」的技能', newDirty.length === 0,
    `${newDirty.map((d) => `${d.id}（${d.changed[0]}）`).slice(0, 4).join('；')} → handler 里按 data.action 判，或确认可接受后 --write-baseline`)

const newCrashed = result.crashed.filter((c) => !baseCrashed.has(c.id))
check('没有新的「拒绝路径崩溃」的技能', newCrashed.length === 0,
    `${newCrashed.map((c) => `${c.id}（${c.message}）`).slice(0, 3).join('；')} → 先补上下文或判空`)

const fixed = base.dirty.map((x) => asEntry(x).id).filter((id) => !result.dirty.some((d) => d.id === id))
if (fixed.length > 0) {
    console.log(`拒绝路径已收敛 ${fixed.length} 个（${fixed.slice(0, 6).join('、')}），可重写基线收紧`)
}

const byVerdict = new Map<string, number>()
for (const x of base.dirty) {
    const v = asEntry(x).verdict ?? 'pending'
    byVerdict.set(v, (byVerdict.get(v) ?? 0) + 1)
}
const pending = [...byVerdict.entries()].filter(([v]) => v === 'pending').reduce((n, [, c]) => n + c, 0)
check('基线里每个"拒绝后仍会变"的技能都判过类别', pending === 0,
    `还有 ${pending} 个 pending → 对着文本判完写进 checks/data/skill-decline-baseline.json 的 verdict`)

// 「能不能点不发动」由技能自己决定：判定为 fallback（文本是二选一 / 锁定技）的，
// 询问里必须写 mandatory: true，否则界面会渲染「放弃」，玩家点了就被强制吃默认选项。
const fallbackIds = base.dirty.map((x) => asEntry(x)).filter((e) => e.verdict === 'fallback').map((e) => e.id)
const missingMandatory = fallbackIds.filter((id) => !declaresMandatory(id))
check('判为强制二选一的技能都声明了 mandatory', missingMandatory.length === 0,
    `${missingMandatory.join('、')} → 在询问的 context 里加 mandatory: true，界面就不再给「放弃」`)

console.log(`拒绝扫描：${result.total} 个注册，拒绝后状态不变 ${result.ok} 个，`
    + `仍会变化 ${result.dirty.length} 个（基线 ${baseDirty.size}：`
    + `${[...byVerdict.entries()].map(([v, c]) => `${v} ${c}`).join(' / ')}），崩溃 ${result.crashed.length} 个`)

finishChecks('拒绝路径不改状态')
/**
 * 次数类断言「可信度」常驻检查。
 *
 * 背景（F-449 ~ F-453）：条款表里 `kind=次数` 的断言，早期大量写成
 * 「先把已用次数字段手塞成上限，再断言不再询问」。这种断言只测「拦」，测不到
 * 「发动时到底有没有记次」——把引擎里的 `xxx += 1` 删掉，它照样是绿的。
 * 一个删掉记次也全绿的断言，比没有断言更坏：它让人以为这条已经被保护住了。
 *
 * 判据（只认文本，不执行）：
 *   - 在断言所在的 block（向上切到最近的 `console.log('[`）里找「真实调用」；
 *   - 只有在**最后一次真实调用之后**仍然手塞「已用次数」，才算注水。
 *     先手塞、后面又真的发动了一次，最终值来自引擎，不算。
 *
 * 两类词故意不认：
 *   - `maybe*(` 是闸门本身，把它当真实调用会掩盖「手塞 + 问不问」的注水；
 *   - `= 0` / `= []` 是清零重置，不是塞值。
 *
 * `checks/data/assert-setup-review.json` 收启发式认不出的真实路径（入口是 maybe*、
 * 断言点故意停在确认前、或已用状态是输入条件），每条必须写明依据。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const DATA = join(process.cwd(), 'checks', 'data')
const ENGINE = join(process.cwd(), 'checks', 'engine')

function walk(dir: string): string[] {
    const out: string[] = []
    for (const name of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, name.name)
        if (name.isDirectory()) out.push(...walk(full))
        else if (name.name.endsWith('.ts')) out.push(full)
    }
    return out
}

const rows = readFileSync(join(DATA, 'skill-spec.tsv'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    // 必须 trim：混入 CRLF 的行末会带 \r，严格相等会把整条条款静默漏掉（曾经漏检 3 行）
    .filter((c) => c[2]?.trim() === '次数' && c[6]?.trim() === 'asserted')
    .map((c) => ({ id: c[0], label: c[5] }))

/** 真的会把询问/结算压出来的入口；`maybe*` 不在内（它是闸门本身） */
const REAL_CALL = /handleRespond\(|handleUseSkill\(|useSkill\(|activateSkill|runSkill|tryUseSkill|getSkillHandler\(|apply\w*Response\(|dealDamage\(|trigger[A-Z]\w*\(|handleUseCard\(|runCardLostHooks\(/
/** 只认非零；`= 0` 是清零 */
const PRESEED = [
    /\.\w+(Uses|Used|Count|Counts)\s*=\s*[1-9]\d*/,
    /\.\w+(Round|Turn)\s*=\s*[1-9]\d*/,
    /skillsUsedThisTurn\s*=\s*\[\s*[^\]\s]/,
    /usedLimitedSkills\s*=\s*\[\s*[^\]\s]/,
]
/** 场景量与「上限加值」输入参数不是被测量的已用次数 */
const NOISE = /cardLoss|handCount|handSize|deckCount|discardCount|equipCount|judgeCount|hpCount|cardCount|targetCount|Bonus/i

const files = walk(ENGINE).map((abs) => ({
    rel: abs.slice(process.cwd().length + 1).replace(/\\/g, '/'),
    lines: readFileSync(abs, 'utf8').split('\n'),
}))

type Reviewed = { id: string; label: string; why: string }
let reviewed: Reviewed[] = []
try {
    reviewed = (JSON.parse(readFileSync(join(DATA, 'assert-setup-review.json'), 'utf8')).reviewed ?? []) as Reviewed[]
} catch { /* 没有登记文件就纯按启发式 */ }
const reviewedLabels = new Set(reviewed.map((r) => r.label))

const watered: string[] = []
const missing: string[] = []

for (const row of rows) {
    let hit: { rel: string; idx: number; lines: string[] } | undefined
    for (const f of files) {
        const idx = f.lines.findIndex((l) => l.includes(row.label) && l.includes('check('))
        if (idx >= 0) { hit = { rel: f.rel, idx, lines: f.lines }; break }
    }
    if (!hit) { missing.push(`${row.id} → ${row.label}`); continue }
    if (reviewedLabels.has(row.label)) continue

    let start = hit.idx
    for (let i = hit.idx - 1; i >= 0 && i >= hit.idx - 60; i--) {
        if (/console\.log\('\[/.test(hit.lines[i])) { start = i + 1; break }
        start = i
    }
    let lastReal = -1
    let preseedAt = -1
    let preseedLine = ''
    for (let i = start; i < hit.idx; i++) {
        const line = hit.lines[i]
        if (REAL_CALL.test(line)) lastReal = i
        if (NOISE.test(line)) continue
        if (PRESEED.some((re) => re.test(line))) { preseedAt = i; preseedLine = `${i + 1}: ${line.trim()}` }
    }
    // 手塞发生在最后一次真实调用之前 —— 最终值由引擎写出，不算注水
    if (preseedAt >= 0 && preseedAt > lastReal) {
        watered.push(`${hit.rel}:${hit.idx + 1} 【${row.id}】${row.label}\n      手塞行 → ${preseedLine}`)
    }
}

check('次数断言不是「手塞已用次数再断言被拦」',
    watered.length === 0,
    watered.join('\n')
    + (watered.length ? '\n→ 改成真实发动一次再断言引擎写出的次数；确实只能手塞（如加值类输入），登记到 checks/data/assert-setup-review.json 并写明依据' : ''))

check('条款表里的次数断言都能在 checks/engine 找到落地',
    missing.length === 0,
    missing.join('\n') + (missing.length ? '\n→ 条款表改了 label 或断言被删，两处要对上' : ''))

check('人工复核登记都有依据', reviewed.every((r) => (r.why ?? '').trim().length >= 10),
    reviewed.filter((r) => (r.why ?? '').trim().length < 10).map((r) => r.id).join('、'))

console.log(`次数断言 ${rows.length} 条：注水 ${watered.length}，人工登记 ${reviewed.length}`)

finishChecks('次数断言可信度（无手塞）')
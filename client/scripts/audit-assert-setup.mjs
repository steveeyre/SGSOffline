/**
 * 临时审计：条款表里 kind=次数 的断言，有多少是「手动塞状态」而不是「真推进回合」。
 * 只做静态启发式，跑完人工复核明细。
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const tsv = readFileSync(join(root, 'checks', 'data', 'skill-spec.tsv'), 'utf8').split('\n').filter(Boolean)
const rows = tsv.filter((l) => l.split('\t')[2]?.trim() === '次数' && l.split('\t')[6]?.trim() === 'asserted')
const labels = rows.map((l) => ({ id: l.split('\t')[0], clause: l.split('\t')[3], label: l.split('\t')[5] }))

function walk(dir) {
    const out = []
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, e.name)
        if (e.isDirectory()) out.push(...walk(full))
        else if (e.name.endsWith('.ts') || e.name.endsWith('.tsx')) out.push(full)
    }
    return out
}

const files = walk(join(root, 'checks', 'engine')).map((f) => ({
    rel: f.slice(root.length + 1).replace(/\\/g, '/'),
    lines: readFileSync(f, 'utf8').split('\n'),
}))

const INJECT = [
    /\.\w+(Round|Turn)\s*=(?!=)/,
    /\.\w+(Uses|Used|Count|Counts)\s*=(?!=)/,
    /usedLimitedSkills\s*=(?!=)/,
    /skillsUsedThisTurn\s*=(?!=)/,
    /roundSerial\s*=(?!=)/,
    /roundNumber\s*=(?!=)/,
    /\.(turnSerial)\s*=(?!=)/,
]
const PRESEED = [
    // 只认非零：`= 0` 是清零/初始化，不是「塞一个已达到上限的次数」
    /\.\w+(Uses|Used|Count|Counts)\s*=\s*[1-9]\d*/,
    /\.\w+(Round|Turn)\s*=\s*[1-9]\d*/,
    // 只认「塞了非空数组」，清空（= []）是重置不是注水
    /skillsUsedThisTurn\s*=\s*\[\s*[^\]\s]/,
    /usedLimitedSkills\s*=\s*\[\s*[^\]\s]/,
]
// 本回合失去的牌数、手牌数、牌堆数这类是场景铺垫，不是「已用次数」，不能算注水；
// `xxxBonus` 是「上限加值」这种输入参数（如识预「均猜对 +1」），也不是被测量的已用次数。
const NOISE_FIELD = /cardLoss|handCount|handSize|deckCount|discardCount|equipCount|judgeCount|hpCount|cardCount|targetCount|Bonus/i
// 注意 `handleUseSkill(` 里是大写 U，单写 `useSkill\(` 会一条都匹配不到——之前整批「真实发动」被错判成「未判定」就是这里。
// `dealDamage` / `trigger*` 是真的业务入口（伤害管线、阶段触发），会把询问真的压出来；
// `maybe*` 只是闸门本身，加上去会掩盖「手塞 + 问不问」的注水，故意不加。
const REAL_CALL = /handleRespond\(|handleUseSkill\(|useSkill\(|activateSkill|runSkill|tryUseSkill|getSkillHandler\(|apply\w*Response\(|dealDamage\(|trigger[A-Z]\w*\(|handleUseCard\(|runCardLostHooks\(/
const ADVANCE = /finishTurn\(|advanceTurn|advanceAfterTurn|startTurn|beginTurn|nextTurn|maybeStartNewRound|startNewRound\(/

const found = []
for (const l of labels) {
    let hit = null
    for (const f of files) {
        const idx = f.lines.findIndex((line) => line.includes(l.label) && line.includes('check('))
        if (idx >= 0) { hit = { file: f.rel, idx, lines: f.lines }; break }
    }
    if (!hit) { found.push({ ...l, file: '?', kind: '未找到断言' }); continue }
    // 只取本 block：向上扫到最近的 console.log('[ 分段标题就停，避免把上一个 block 的预置算进来
    let start = hit.idx
    for (let i = hit.idx - 1; i >= 0 && i >= hit.idx - 60; i--) {
        if (/console\.log\('\[/.test(hit.lines[i])) { start = i + 1; break }
        start = i
    }
    const win = hit.lines.slice(start, hit.idx).join('\n')
    // 预置要「最终状态来自手塞」才算注水：先手塞、后面又真的发动了一次，最终值来自引擎，不算
    let preseedAt = -1
    let preseedLine = ''
    let lastReal = -1
    for (let i = start; i < hit.idx; i++) {
        const line = hit.lines[i]
        if (REAL_CALL.test(line)) lastReal = i
        if (NOISE_FIELD.test(line)) continue
        if (PRESEED.some((re) => re.test(line))) { preseedAt = i; preseedLine = `${i + 1}: ${line.trim()}` }
    }
    const preseed = preseedAt >= 0 && preseedAt > lastReal
    const realCall = lastReal >= 0
    const advance = ADVANCE.test(win)
    let kind
    if (preseed) kind = '预置已用（注水嫌疑）'
    else if (realCall && advance) kind = '真实发动 + 推进'
    else if (realCall) kind = '真实发动（同回合重复）'
    else kind = '未判定'
    found.push({ ...l, file: `${hit.file}:${hit.idx + 1}`, kind, preseed, realCall, advance, preseedLine })
}

// 启发式认不出的「真实路径」由人工复核后登记在这里，避免每次重跑又回到待办清单
let review = { reviewed: [] }
try {
    review = JSON.parse(readFileSync(join(root, 'checks', 'data', 'assert-setup-review.json'), 'utf8'))
} catch {
    // 没有登记文件就按纯启发式跑
}
const reviewedMap = new Map((review.reviewed ?? []).map((r) => [r.label, r.why]))
for (const f of found) {
    if (f.kind === '未判定' && reviewedMap.has(f.label)) {
        f.kind = '人工确认（真实路径）'
        f.why = reviewedMap.get(f.label)
    }
}

const stat = {}
for (const f of found) stat[f.kind] = (stat[f.kind] ?? 0) + 1
console.log('次数条款断言', found.length, '条')
for (const [k, v] of Object.entries(stat)) console.log(`  ${k}: ${v}`)
const ROUND_WORD = /(换轮|换一轮|换回合|换一个回合|同一轮|本轮|下一轮|新轮|每轮)/
const lines = []
lines.push('# 次数类条款断言的「可信度」审计（F-449）')
lines.push('')
lines.push('判定方式：读 `skill-spec.tsv` 里 `kind=次数` 且 `state=asserted` 的断言，按 `console.log(\'[\')` 分段切出断言所在的 block，只在这个 block 里看 setup。')
lines.push('- **预置已用（注水嫌疑）**：block 里最后一次真实调用之后仍然手塞「已用次数」（如 `faenShiUses = 2`）才有意义。只测「拦」、测不到「记次到底会不会发生」。')
lines.push('- **真实发动**：block 里调用了 `handleRespond` / `useSkill` 等真实入口，且手塞都发生在它之前（最终值由引擎写出）。')
lines.push('- 排除两类噪声：`cardLossCount` / `handCount` 等场景量，以及 `xxxBonus` 这类「上限加值」输入参数。')
lines.push('- 「换轮」类断言仍靠手设轮号，因为轮号自增本身由 `checks/engine/_checks-round-basis.ts` 覆盖。')
lines.push('')
lines.push(`当前：${found.length} 条（真实发动 ${found.filter((f) => f.kind === '真实发动（同回合重复）').length}，预置已用 ${found.filter((f) => f.kind === '预置已用（注水嫌疑）').length}，未判定 ${found.filter((f) => f.kind === '未判定').length}）`)
lines.push('')
lines.push('## 预置已用（优先补一条「真实发动后字段 +1」的断言）')
lines.push('')
lines.push('| 技能 id | 位置 | 断言 | 命中行 |')
lines.push('| --- | --- | --- | --- |')
for (const f of found.filter((x) => x.kind === '预置已用（注水嫌疑）')) {
    lines.push(`| \`${f.id}\` | ${f.file} | ${f.label} | \`${f.preseedLine.replace(/\|/g, '\\|')}\` |`)
}
lines.push('')
lines.push('## 未判定（人工复核）')
lines.push('')
lines.push('| 技能 id | 位置 | 断言 | R/A/P |')
lines.push('| --- | --- | --- | --- |')
for (const f of found.filter((x) => x.kind === '未判定')) {
    lines.push(`| \`${f.id}\` | ${f.file} | ${f.label} | ${f.realCall ? 'R' : '-'}${f.advance ? 'A' : '-'}${f.preseed ? 'P' : '-'} |`)
}
lines.push('')
lines.push('## 人工确认（真实路径，启发式没认出来）')
lines.push('')
lines.push('| 技能 id | 位置 | 断言 | 依据 |')
lines.push('| --- | --- | --- | --- |')
for (const f of found.filter((x) => x.kind === '人工确认（真实路径）')) {
    lines.push(`| \`${f.id}\` | ${f.file} | ${f.label} | ${f.why} |`)
}
writeFileSync(join(root, 'checks', 'data', 'assert-setup-audit.md'), lines.join('\n') + '\n')
console.log('已写出 checks/data/assert-setup-audit.md')

console.log('\n--- 跨轮关键词 + 无真实推进（必须先修） ---')
const crossRound = found.filter((f) => ROUND_WORD.test(f.label) && !f.advance)
for (const f of crossRound) console.log(`${f.id}\t${f.file}\t${f.label}`)
console.log(`共 ${crossRound.length} 条`)

console.log('\n--- 预置已用（注水嫌疑，逐条核对） ---')
for (const f of found.filter((x) => x.kind === '预置已用（注水嫌疑）')) {
    console.log(`${f.id}\t${f.file}\t${f.label}`)
}
console.log('\n--- 真实发动（同回合重复） ---')
for (const f of found.filter((x) => x.kind === '真实发动（同回合重复）')) {
    console.log(`${f.id}\t${f.file}\t${f.label}`)
}
console.log('\n--- 未判定 ---')
for (const f of found.filter((x) => x.kind === '未判定')) console.log(`${f.id}\t${f.file}\t${f.label}`)
console.log('\n--- 未找到 ---')
for (const f of found.filter((x) => x.kind === '未找到断言')) console.log(`${f.id}\t${f.label}`)
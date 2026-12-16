/**
 * 极性常驻检查：文本写的「可以 / 锁定」，和实现给的询问选项，必须是同一个极性。
 *
 * 为什么要有这一片：`generals.ts` 的 description 是语义权威，但引擎里「能不能点不发动」
 * 取决于询问里有没有 `mandatory: true`。两者对不上时，玩家看到的是「文本说可以，按钮却只有一条路」
 * 或者「锁定技居然能放弃」——这类问题不报错、不崩，只在对局里表现成「技能怪怪的」。
 *
 * 判定口径（五条，按可机械复核的强度排序）：
 *  A. 强制类技能（type 锁定 / 觉醒，或文本写「你必须」「你须」）走了 `SKILL_ACTIVATE_CONFIRM`，
 *     却既没有 `mandatory: true` 也没有 `options` 数组 —— 等于允许放弃强制技。
 *     例外：文本里同时写「你可以」的混合技（如妙弦②、短兵），主动那半段允许放弃。
 *  B. 可选类技能（文本写「你可以」且不属于强制类）的确认询问配了 `mandatory: true`
 *     —— 等于文本说可以，界面却没有「不发动」。
 *  C1. `type=locked` 但 description 里根本没有「锁定技」字样 —— 技能类型与文本互不承认。
 *  C2. description 以「锁定技，」开头但 `type=passive` —— 文本说锁定，类型说被动。
 *  D. 可选类技能（文本写「你可以」且不属于强制类）的确认询问带了 `autoExecute: true`
 *     —— 自动执行等于跳过询问，玩家连「不发动」都没有（比 B 的 mandatory 更硬，
 *     是界克己式「文本写可以、实现强制」在询问层的形态）。
 *
 * 只扫确认询问（`SKILL_ACTIVATE_CONFIRM`）的 `mandatory`，不扫选目标 / 选牌：
 * 后两者的 mandatory 是「必须选一个」，语义不同，混进来会全是误报（偕举、清忠都是这种）。
 *
 * 基线 `checks/data/skill-polarity-baseline.json` 只锁「当前已知集合」，两条棘轮：
 * 新增违规要红，登记过的修好后没删基线也要红。
 *
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-polarity-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-polarity-check.ts --write-baseline
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { SkillType } from 'sgsoffline-shared'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const SRC = join(process.cwd(), 'src')
const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-polarity-baseline.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

const FORCED_TEXT = /你必须|你须/
const OPTIONAL_TEXT = /你可以|可以选择/

interface SkillInfo { name: string; desc: string; type: string }
const skillById = new Map<string, SkillInfo>()
for (const general of GENERALS) {
    for (const skill of [...(general.skills ?? []), ...(general.grantedSkills ?? [])]) {
        skillById.set(skill.id, { name: skill.name, desc: skill.description, type: skill.type })
    }
}

function walk(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name)
        if (entry.isDirectory()) out.push(...walk(p))
        else if (/\.ts$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) out.push(p)
    }
    return out
}

interface Ask { skillId: string; where: string; mandatory: boolean; hasOptions: boolean; autoExecute: boolean }
const asks: Ask[] = []
for (const file of walk(SRC)) {
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, i) => {
        if (!/SKILL_ACTIVATE_CONFIRM/.test(line)) return
        const win = lines.slice(i, i + 14).join('\n')
        const m = win.match(/skillId:\s*['"`]([A-Za-z0-9_]+)['"`]/)
        if (!m) return
        asks.push({
            skillId: m[1],
            where: `${basename(file)}:${i + 1}`,
            mandatory: /mandatory:\s*true/.test(win),
            // `options:` 后面既可能是数组字面量，也可能是 `candidates.map(...)` 这类表达式，
            // 只要出现这个键就说明这处询问是「选哪一项」，不是「是否发动」。
            // 还要认 `options,` 这种 ES6 简写属性：context 里写 `{ skillId, options }` 时没有冒号，
            // 只认 `options:` 会把断肠、迂志这类「选一项」的询问误判成「没有选项」。
            hasOptions: /\boptions\s*[:,}]/.test(win),
            autoExecute: /autoExecute:\s*true/.test(win),
        })
    })
}

const isForced = (s: SkillInfo): boolean =>
    s.type === SkillType.LOCKED || s.type === SkillType.AWAKENED || FORCED_TEXT.test(s.desc)
const isOptional = (s: SkillInfo): boolean => OPTIONAL_TEXT.test(s.desc) && !isForced(s)

interface Violation { key: string; rule: string; skillId: string; detail: string }
const violations: Violation[] = []

// 这几处确认询问里 `decline` 的含义不是「不发动技能」，而是放弃技能里的一个可选子步骤，
// 技能主体照常结算。所以它们天生不带 `mandatory`（玩家本来就该能点「不替换」），
// 也不带 `options`（选哪几张走后面的选牌询问）。逐条读代码确认过，不是漏写：
//   guanqiujian_hongju —— decline → startHongju()，不替换「荣」但觉醒照常进行
//     （respond-target-pick.ts 的 `action === 'decline' && ctx.skillId === 'guanqiujian_hongju'` 分支）
const DECLINE_IS_NOT_SKIP = new Set(['guanqiujian_hongju'])

// A：强制类不能给「不发动」
for (const ask of asks) {
    const skill = skillById.get(ask.skillId)
    if (!skill || !isForced(skill)) continue
    if (ask.mandatory || ask.hasOptions) continue
    // 文本同时写「你可以」的混合技：主动那半段本来就允许放弃
    if (OPTIONAL_TEXT.test(skill.desc)) continue
    if (DECLINE_IS_NOT_SKIP.has(ask.skillId)) continue
    violations.push({
        key: `A:${ask.skillId}`, rule: 'A', skillId: ask.skillId,
        detail: `${skill.name}（${skill.type}）在 ${ask.where} 的确认询问既无 mandatory 也无 options，强制技可被放弃`,
    })
}

// B：可选类不能强制
for (const ask of asks) {
    const skill = skillById.get(ask.skillId)
    if (!skill || !isOptional(skill)) continue
    if (!ask.mandatory || ask.hasOptions) continue
    violations.push({
        key: `B:${ask.skillId}`, rule: 'B', skillId: ask.skillId,
        detail: `${skill.name} 在 ${ask.where} 的确认询问带 mandatory，但文本写的是「你可以」`,
    })
}

// D：可选类不能自动执行（等于没给「不发动」）
for (const ask of asks) {
    const skill = skillById.get(ask.skillId)
    if (!skill || !isOptional(skill)) continue
    if (!ask.autoExecute) continue
    violations.push({
        key: `D:${ask.skillId}`, rule: 'D', skillId: ask.skillId,
        detail: `${skill.name} 在 ${ask.where} 的确认询问带 autoExecute，但文本写的是「你可以」`,
    })
}

// C1 / C2：文本与技能类型互不承认
for (const [id, skill] of skillById) {
    if (skill.type === SkillType.LOCKED && !skill.desc.includes('锁定技')) {
        violations.push({
            key: `C1:${id}`, rule: 'C1', skillId: id,
            detail: `${skill.name} type=locked，但 description 里没有「锁定技」`,
        })
    }
    if (/^锁定技，/.test(skill.desc) && skill.type === SkillType.PASSIVE) {
        violations.push({
            key: `C2:${id}`, rule: 'C2', skillId: id,
            detail: `${skill.name} 文本以「锁定技，」开头，但 type=passive`,
        })
    }
}

const current = new Map(violations.map((v) => [v.key, v]))
let baseline: { note: string; entries: Array<{ key: string; rule: string; skillId: string; why: string }> } =
    existsSync(BASELINE)
        ? JSON.parse(readFileSync(BASELINE, 'utf8'))
        : { note: '', entries: [] }

if (WRITE_BASELINE) {
    const entries = [...current.values()]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((v) => ({ key: v.key, rule: v.rule, skillId: v.skillId, why: v.detail }))
    writeFileSync(BASELINE, JSON.stringify({
        note: '极性已知问题：文本与「能不能不发动」对不上的存量。只减不增，修一条删一条。',
        entries,
    }, null, 2) + '\n')
    console.log(`写出基线：${entries.length} 条`)
    // 写完当次就以新基线比对，避免「写完仍红」
    baseline = { note: '', entries }
}

const baselineKeys = new Set(baseline.entries.map((e) => e.key))

const added = [...current.keys()].filter((k) => !baselineKeys.has(k)).sort()
const stale = [...baselineKeys].filter((k) => !current.has(k)).sort()

check('极性：没有新增违规', added.length === 0,
    added.slice(0, 8).map((k) => `${k} → ${current.get(k)!.detail}`).join('；'))
check('极性：基线没有过期条目（修好一条要删一条）', stale.length === 0,
    stale.slice(0, 8).join('、'))
check('极性：确认询问能被解析到技能 id', asks.filter((a) => skillById.has(a.skillId)).length > 0,
    `扫描到 ${asks.length} 处确认询问，其中 ${asks.filter((a) => skillById.has(a.skillId)).length} 处能对上技能`)

console.log(`确认询问 ${asks.length} 处；违规 ${current.size} 条（基线 ${baselineKeys.size} 条）`)
const byRule = new Map<string, number>()
for (const v of current.values()) byRule.set(v.rule, (byRule.get(v.rule) ?? 0) + 1)
console.log('按规则：' + [...byRule.entries()].sort().map(([r, n]) => `${r}=${n}`).join(' '))

finishChecks('技能极性（文本可以/锁定 ↔ 能否不发动）')
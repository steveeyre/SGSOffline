/**
 * 「可选」维度缺口常驻检查：文本写「你可以」的技能，条款表里要有一条 kind=可选 的条款。
 *
 * 为什么单列：极性检查只看静态的「询问有没有 mandatory / 有没有被 autoExecute 跳过」，
 * 看不到「点了不发动之后状态有没有被写脏」（拒降点不发动仍弃牌、藏拙把 decline 当牌名记下）。
 * 后者的防线就是条款表的「可选」维度：一条 kind=可选 的条款 = 一条运行时断言，
 * 验的是「放弃后该后果没有发生 / 不记次 / 不消耗限定技」。
 *
 * 判定：文本含「你可以 / 可以选择」且不属于强制类（type=locked/awakened，或文本含「你必须 / 你须」）、
 * 且源码里有 `SKILL_ACTIVATE_CONFIRM` 确认询问的技能，要么在 skill-spec.tsv 有一行 kind=可选，
 * 要么登记在基线里。
 *
 * 基线 `checks/data/skill-optional-baseline.json` 只减不增：
 * 新出现的未覆盖技能要红；补了条款但没从基线删掉也要红（过期条目）。
 *
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-optional-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-optional-check.ts --write-baseline
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SkillType } from 'sgsoffline-shared'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const SRC = join(process.cwd(), 'src')
const TSV = join(process.cwd(), 'checks', 'data', 'skill-spec.tsv')
const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-optional-baseline.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

const FORCED_TEXT = /你必须|你须/
const OPTIONAL_TEXT = /你可以|可以选择/

interface SkillInfo { name: string; desc: string; type: string }
const skillById = new Map<string, SkillInfo>()
for (const general of GENERALS) {
    for (const skill of [...(general.skills ?? []), ...(general.grantedSkills ?? [])]) {
        if (!skillById.has(skill.id)) {
            skillById.set(skill.id, { name: skill.name, desc: skill.description ?? '', type: skill.type })
        }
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

const askIds = new Set<string>()
for (const file of walk(SRC)) {
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, i) => {
        if (!/SKILL_ACTIVATE_CONFIRM/.test(line)) return
        const win = lines.slice(i, i + 16).join('\n')
        const m = win.match(/skillId:\s*['"`]([A-Za-z0-9_]+)['"`]/)
        if (m && skillById.has(m[1])) askIds.add(m[1])
    })
}

const isOptional = (s: SkillInfo): boolean => {
    const forced = s.type === SkillType.LOCKED || s.type === SkillType.AWAKENED || FORCED_TEXT.test(s.desc)
    return !forced && OPTIONAL_TEXT.test(s.desc)
}

const optionalWithAsk: SkillInfo[] = []
const optionalNames = new Map<string, string>()
for (const [id, s] of skillById) {
    if (!askIds.has(id) || !isOptional(s)) continue
    optionalWithAsk.push(s)
    optionalNames.set(id, s.name)
}

const covered = new Set<string>()
for (const line of readFileSync(TSV, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue
    const c = line.split('\t')
    if (c[2] === '可选') covered.add(c[0])
}

const missing = [...optionalNames.keys()].filter((id) => !covered.has(id)).sort()

let baseline: { note: string; entries: Array<{ key: string; why: string }> } =
    existsSync(BASELINE)
        ? JSON.parse(readFileSync(BASELINE, 'utf8'))
        : { note: '', entries: [] }

if (WRITE_BASELINE) {
    const entries = missing.map((id) => ({
        key: id,
        why: `【${optionalNames.get(id)}】文本写「你可以」，还没有「可选」条款（放弃后无副作用的运行时断言）`,
    }))
    baseline = {
        note: '可选维度的已知缺口：文本写「你可以」（非强制）且有确认询问、但条款表还没有 kind=可选 条款的技能。只减不增——补了「可选」条款就从这里删掉。',
        entries,
    }
    writeFileSync(BASELINE, JSON.stringify(baseline, null, 2) + '\n')
    console.log(`写出基线：${entries.length} 条`)
}

const known = new Set(baseline.entries.map((e) => e.key))
const added = missing.filter((id) => !known.has(id))
const stale = [...known].filter((id) => !missing.includes(id))

check('可选缺口：没有新增的「文本写可以却未登记可选条款」技能', added.length === 0,
    added.slice(0, 10).map((id) => `${id}（${optionalNames.get(id)}）`).join('、'))
check('可选缺口：基线没有过期条目（补了条款要收紧基线）', stale.length === 0,
    stale.slice(0, 10).join('、'))
check('可选缺口：条款表里有「可选」条款', covered.size > 0,
    `条款表 kind=可选 共 ${covered.size} 条`)

console.log(`文本可选的确认询问技能 ${optionalWithAsk.length} 个，已登「可选」条款 ${optionalWithAsk.length - missing.length} 个，`
    + `基线缺口 ${baseline.entries.length} 个（条款表可选条款共 ${covered.size} 条）`)
finishChecks('技能可选维度（文本写可以 → 要有「可选」条款）')
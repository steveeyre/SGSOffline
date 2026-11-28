/**
 * 技能 id 的拼写与归属检查。
 *
 * 引擎、界面与 AI 都用裸字符串传递技能 id：`skillId: 'x'`、`hasSkill(g, 'x')`、
 * `registerSkillOption('x', ...)`、`registerSkillResponse(type, 'x', ...)`。
 * 拼错一个字母 tsc 不会报，只表现为「技能永远不触发」「注册了却查不到」。
 *
 * 首轮扫描就查出 6 个恒不可达的技能 id（黄权劝谏/途绝、吕布-竞神技、庞德猛进、
 * 司马朗去疾、孙策英姿的旧写法），已连同实现一起删除；本检查负责不再让新的进来。
 *
 * 判定顺序（命中即通过）：
 *   1. ALL_SKILL_IDS：武将原生技能 + 觉醒/转化获得技能，含 _jie/_jing 归一后的基础 id；
 *   2. MECHANIC_IDS：不属于任何武将技能的通用机制 id（装备特效、拼点等）；
 *   3. NON_SKILL_IDS：确认不是技能的询问（选势力等），逐条给了结论；
 *   4. `<已知技能 id>_<子阶段后缀>`：同一个技能的多段询问（选人/选牌/结算），
 *      后缀必须在 PHASE_SUFFIXES 里登记——新增子阶段要在这里加一行，防止随手造 id。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ALL_SKILL_IDS } from '../../src/engine/generals'
import { MECHANIC_IDS, NON_SKILL_IDS, PHASE_SUFFIXES } from './_skill-id-data'
import { check, finishChecks } from '../harness'

const ROOTS = ['src/engine', 'src/modes', 'src/pages', 'src/components', 'src/store']

/** 技能 id 会出现的四种书写位置 */
const POSITIONS: Array<{ kind: string; re: RegExp }> = [
    { kind: 'skillId', re: /skillId\s*:\s*'([a-z][a-z0-9_]{2,})'/g },
    { kind: 'hasSkill', re: /(?:generalHasSkill(?:Maybe)?|hasSkill)\([^)]*?'([a-z][a-z0-9_]{2,})'/g },
    { kind: 'registerSkillHandler', re: /registerSkill(?:Handler|Option)\(\s*'([a-z][a-z0-9_]{2,})'/g },
    { kind: 'registerSkillResponse', re: /registerSkillResponse(?:Matched)?\(\s*[A-Za-z0-9_.]+\s*,\s*'([a-z][a-z0-9_]{2,})'/g },
]

const known = new Set(ALL_SKILL_IDS)
const knownByLength = [...known].sort((a, b) => b.length - a.length)

/** 子阶段 id 是否由某个已知技能 id 派生 */
function derivedFrom(skillId: string): boolean {
    const owner = knownByLength.find((k) => skillId.startsWith(`${k}_`))
    if (!owner) return false
    return PHASE_SUFFIXES.has(skillId.slice(owner.length + 1))
}

const files: string[] = []
function walk(rel: string): void {
    const dir = join(process.cwd(), rel)
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(join(rel, entry.name))
        else if (/\.tsx?$/.test(entry.name)) files.push(`${rel}/${entry.name}`)
    }
}
for (const root of ROOTS) walk(root)

const unknown: Array<{ file: string; kind: string; id: string }> = []
let occurrences = 0
for (const file of files) {
    const src = readFileSync(join(process.cwd(), file), 'utf8')
    for (const { kind, re } of POSITIONS) {
        re.lastIndex = 0
        let m: RegExpExecArray | null
        while ((m = re.exec(src))) {
            occurrences++
            const id = m[1]
            if (known.has(id) || MECHANIC_IDS.has(id) || NON_SKILL_IDS.has(id) || derivedFrom(id)) continue
            unknown.push({ file, kind, id })
        }
    }
}

check(
    `扫描 ${files.length} 个文件的技能 id 书写位置（${occurrences} 处）`,
    occurrences > 0,
    '没有扫到任何技能 id，说明 POSITIONS 与源码写法已脱节',
)
check(
    '所有技能 id 都能归属到已定义的技能、机制或已登记的子阶段',
    unknown.length === 0,
    unknown.length === 0
        ? undefined
        : unknown
              .map((u) => `${u.file} [${u.kind}] ${u.id}`)
              .join('\n        '),
)

finishChecks('技能 id 检查')

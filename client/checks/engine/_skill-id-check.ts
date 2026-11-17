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
import { check, finishChecks } from '../harness'

const ROOTS = ['src/engine', 'src/modes', 'src/pages', 'src/components', 'src/store']

/** 技能 id 会出现的四种书写位置 */
const POSITIONS: Array<{ kind: string; re: RegExp }> = [
    { kind: 'skillId', re: /skillId\s*:\s*'([a-z][a-z0-9_]{2,})'/g },
    { kind: 'hasSkill', re: /(?:generalHasSkill(?:Maybe)?|hasSkill)\([^)]*?'([a-z][a-z0-9_]{2,})'/g },
    { kind: 'registerSkillHandler', re: /registerSkill(?:Handler|Option)\(\s*'([a-z][a-z0-9_]{2,})'/g },
    { kind: 'registerSkillResponse', re: /registerSkillResponse(?:Matched)?\(\s*[A-Za-z0-9_.]+\s*,\s*'([a-z][a-z0-9_]{2,})'/g },
]

/** 子阶段/分段询问的后缀：`<skillId>_<后缀>` */
const PHASE_SUFFIXES = new Set([
    '1', '2', '3', '4', 'action', 'adjust', 'after', 'apply', 'ask', 'atk', 'backfire', 'black',
    'buff', 'choice', 'choose', 'cleanup', 'continue', 'convert', 'cost', 'damage', 'declare',
    'def', 'discard', 'draw', 'draw4', 'duel', 'effect', 'end', 'end_finish', 'end_holder',
    'end_target', 'equal', 'expire', 'extra', 'field', 'finish', 'flip', 'free', 'front', 'gain',
    'give', 'guard', 'heal', 'holder', 'in', 'item', 'jie', 'keep', 'kind', 'limit', 'lose', 'mode',
    'move', 'name', 'negate', 'next', 'opp', 'option', 'other', 'penalty', 'pick', 'place', 'range',
    'recast', 'red', 'remove', 'respond', 'resume', 'return', 'reward', 'self', 'settle', 'sha',
    'show', 'slash', 'slash_target', 'start', 'start_give', 'suit', 'swap', 'target', 'targets',
    'top', 'trick_target', 'use', 'use_next', 'victim', 'wine', 'wuzhong', 'yin',
])

/** 不属于任何武将技能的机制 id */
const MECHANIC_IDS = new Map<string, string>([
    ['equip_double_swords', '雌雄双股剑：武器效果询问'],
    ['equip_green_dragon', '青龙偃月刀：武器效果询问'],
    ['equip_ice_sword', '寒冰剑：武器效果询问'],
    ['equip_kylin_bow', '麒麟弓：武器效果询问'],
    ['equip_kylin_bow_auto', '麒麟弓：命中后自动结算'],
    ['equip_stone_axe', '贯石斧：武器效果询问'],
    ['equip_zhuque_chain', '朱雀羽扇：武器效果询问'],
    ['extra_target_use', '额外目标（方天画戟等）确认'],
    ['jiaozhao_declare', '矫诏：声明牌名'],
    ['pindian', '拼点流程'],
    ['pindian_pick', '拼点：选牌'],
    ['stab_discard', '刺【杀】：弃牌或仍受伤'],
])

/**
 * 不是技能、但会通过 skillId 字段传递的询问（选势力等）。
 * 这类 id 在武将定义里查不到是正常的；新增前先确认真的是「不是技能的询问」，
 * 否则就是又一处「注册了但武将没有此技能」的死代码。
 */
const NON_SKILL_IDS = new Map<string, string>([
    ['shanzhangliao_kingdom', '闪张辽：选择势力（群/魏）的询问，不是技能'],
    ['xuyou_cheng_kingdom', '承许攸：开局选择本局势力（群/魏）的询问，不是技能'],
])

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

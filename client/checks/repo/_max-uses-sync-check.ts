/**
 * 界面「技能剩余次数」与技能文本的常驻比对。
 *
 * 问题是这张表会漂：`MAX_USES` 硬编码在界面里、默认 1，只有 7 个技能登记过。
 * 结果是「文本写限两次 → 按钮发一次就灰」（探针实测 8 条），而文本根本没限次的
 * 又被默认 1 误灰（33 条）。表与文本没有任何机制保证同步，只能靠人工记得。
 *
 * 本片守四条：
 *  1. 覆盖表里每个 id 都必须是真实存在的主动技（防止登记后技能改名/删除留下的死条目）；
 *  2. **界面给的次数不能小于文本解析出的次数** —— 这是「按钮太灭」的唯一兜底；
 *  3. 「无限」（null）不得用在文本能读出固定上限的技能上 ——
 *     防止为了消红而滥塞 null，把「文本限一次」悄悄放开；
 *  4. 文本能解析出上限的主动技必须占多数，否则说明解析器退化成了摆设。
 */
import { GENERALS } from '../../src/engine/generals'
import { MAX_USES_OVERRIDE, declaredSkillUses, skillMaxUses } from '../../src/engine/skill-max-uses'
import { check, finishChecks } from '../harness'

interface Row {
    id: string
    name: string
    type: string
    desc: string
}

const rows: Row[] = []
for (const g of GENERALS as any[]) {
    // grantedSkills 是觉醒技授予的技能（排异这类只在觉醒后出现），漏了它会把活条目判成死条目
    for (const s of [...(g.skills ?? []), ...(g.grantedSkills ?? [])]) {
        rows.push({ id: s.id, name: s.name, type: String(s.type), desc: s.description ?? '' })
    }
}

/** 同一 id 会在多个武将块重复定义，按 id 去重（重复定义本身的文本遮蔽由别的片守） */
const seen = new Map<string, Row>()
for (const r of rows) if (!seen.has(r.id)) seen.set(r.id, r)
const actives = [...seen.values()].filter((r) => r.type === 'active')

// 1. 覆盖表没有死条目
const deadIds = Object.keys(MAX_USES_OVERRIDE).filter((id) => !seen.has(id))
check('覆盖表里没有已不存在的技能', deadIds.length === 0, deadIds.join(', '))

// 2. 界面次数不小于文本次数（null = 无限，天然不低于；有限次数才比较）
const tooStingy = actives
    .map((r) => ({ r, declared: declaredSkillUses(r.desc), ui: skillMaxUses(r.id, r.desc) }))
    .filter((x) => x.declared !== undefined && x.ui !== null && x.ui < (x.declared as number))
check(
    '界面次数不低于文本写明的次数',
    tooStingy.length === 0,
    tooStingy.map((x) => `${x.r.id}(${x.r.name}) 文本 ${x.declared} / 界面 ${x.ui}`).join('\n        ')
)

// 3. 「无限」不得掩盖可解析的文本上限；覆盖表也不得再用 99 做「无限」哨兵
const maskedByUnlimited = actives
    .filter((r) => MAX_USES_OVERRIDE[r.id] === null && declaredSkillUses(r.desc) !== undefined)
    .map((r) => `${r.id}(${r.name}) 文本可读出 ${declaredSkillUses(r.desc)}，却登记为无限`)
check('「无限」没有掩盖文本写明的上限', maskedByUnlimited.length === 0, maskedByUnlimited.join('\n        '))
const legacy99 = Object.entries(MAX_USES_OVERRIDE)
    .filter(([, v]) => v === 99)
    .map(([id]) => id)
check('覆盖表不再用 99 哨兵表示无限（应为 null）', legacy99.length === 0, legacy99.join(', '))

// 4. 解析覆盖率下限（解析器退化的哨兵）
const parsed = actives.filter((r) => declaredSkillUses(r.desc) !== undefined).length
check(
    `文本可解析出次数上限的主动技 ≥ 100 个（现 ${parsed}/${actives.length}）`,
    parsed >= 100,
    `可解析 ${parsed}，覆盖表 ${Object.keys(MAX_USES_OVERRIDE).length} 个`
)

// 5. 文本没写限次的技能，界面必须返回 null（无限），不能凭空灰掉
//    界刘备【仁德】只写「出牌阶段，你可以…」，按 1 灰掉就挡住「连续给两轮牌」
const wronglyCapped = actives
    .filter((r) => declaredSkillUses(r.desc) === undefined && MAX_USES_OVERRIDE[r.id] === undefined)
    .filter((r) => skillMaxUses(r.id, r.desc) !== null)
    .map((r) => `${r.id}(${r.name}) 文本没有次数上限，界面却给了 ${skillMaxUses(r.id, r.desc)}`)
check('文本没写限次的技能按无限处理', wronglyCapped.length === 0, wronglyCapped.join('\n        '))

// 6. 明确该无限的技能（如黄盖【苦肉】）返回 null，而不是某个大数
check('苦肉（huanggai_kurou）返回无限（null）', skillMaxUses('huanggai_kurou', '出牌阶段，你可以失去1点体力，然后摸两张牌。') === null)

console.log(
    `\n主动技 ${actives.length} 个：文本解析 ${parsed} 个，覆盖表 ${Object.keys(MAX_USES_OVERRIDE).length} 个，` +
        `其余按无限（null）处理`
)
finishChecks('界面次数与文本一致性')

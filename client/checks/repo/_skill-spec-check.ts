/**
 * 技能条款表（`checks/data/skill-spec.tsv`）的常驻双向锁。
 *
 * 为什么要有这张表：`generals.ts` 的 `description` 是技能语义的唯一权威，但文本是散文，
 * `tsc` 不会因为它和实现对不上而报错。历史台账里 417 条修复，语义类占 289 条
 * （文本口径 283 / 目标 260 / 时机 257 / 次数 145），绝大多数是「文本说一件事、代码做另一件事」。
 * 靠打对局发现这类问题的代价随覆盖面无上限：一局里同一技能自然只发动 1 次，
 * 「第 2 次该不该被拒」这种条款在随机对局里几乎不出现。
 *
 * 所以把条款显式登记，并让本片守四条：
 *  1. 表的形状可用（列数、kind / state 取值、skill_id 真实存在、序号唯一）；
 *  2. **clause 必须是该技能 description 的逐字片段** —— 文本改了而表没改，这里就红；
 *     这是本表唯一真正防漂移的机制，别为了过检查去改 clause 的措辞；
 *  3. `state=asserted` 的断言标签必须真的存在于 checks 源码里、且标签里带技能名
 *     （防止「登记了但断言被删掉」与「标签张冠李戴」）；
 *  4. 未断言条款（partial + pending）总数只减不增：`SPEC_UNASSERTED_BUDGET` 是棘轮，
 *     补一条断言就把它往下调一格，不要往上加。
 *
 * 本批只登记 35 个「次数上限只用技能自有字段」的技能。它们的计数位不在
 * `skillsUsedThisTurn` 里，界面按钮与 AI 候选读不到，是「按钮亮着、点下去必被拒」的高发区。
 * 其余技能按批次继续登记，登记一片就把 `SELF_FIELD_SKILLS` 扩一片。
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { skillMaxUses } from '../../src/engine/skill-max-uses'
import { check, finishChecks } from '../harness'

const TSV = join(process.cwd(), 'checks', 'data', 'skill-spec.tsv')
/** 文本写了限次、但还没进条款表的技能：待收敛队列，只锁「当前已知集合」，新冒出来的要红 */
const UNLISTED_BASELINE = join(process.cwd(), 'checks', 'data', 'skill-spec-unlisted.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

/** 次数上限只用技能自有字段、没写进 skillsUsedThisTurn 的技能（本批登记范围） */
const SELF_FIELD_SKILLS = [
    'lusu_mou_duduan', 'liwan_biejun', 'chenqun_shi_faen', 'sunqian_jie_qianya', 'maliang_yingyuan',
    'weizi_yuanzi', 'qinlang_sp_jinjin', 'luzhi_weijing', 'zhangliao_mou_tuxi', 'qianzhao_kuansai',
    'quancong_zhenshan', 'lidian_ji_kaigong', 'jiangwei_jie_tiaoxin', 'chengong_jie_mingce',
    'caoying_lingren', 'zhanghe_shan_qiongtu', 'caiwenji_sp_chenqing', 'zhangyi_aoren',
    'wangyuanji_shiyu', 'xunyu_sp_yihe', 'liubei_sp_chengbian', 'chenqun_zu_gezhi',
    'xiahoudun_mou_qingjian', 'huangquan_mou_qiaodui', 'xunshi_zu_yingxiang', 'yuanshu_qingding',
    'zhugeliang_shi_yuanlv', 'liubei_shan_jishan', 'yangyi_dingcuo', 'wangjun_shan_jianlou',
    'zhenji_shan_jixiang', 'zhenji_shan_chengxian', 'guozhao_shan_pianchong', 'yangfeng_mou_zhuobo',
    'xiahouyuan_sp_shensu',
]

/** 未断言条款（partial + pending）上限：只减不增 */
const SPEC_UNASSERTED_BUDGET = 47

/**
 * 条款类型词表。`效果` 与 `转化` 是最常见的两类真实条款
 * （「造成1点伤害」「视为使用一张【闪】」），早先缺失会把它们逼进
 * `条件` / `数值` 里凑数，等于让分类失去意义，故补入。
 */
const KINDS = new Set(['时机', '次数', '数值', '目标', '条件', '选牌', '选项', '效果', '转化', '可选'])
/**
 * `engine` 是 L4 新增的一档：条款由引擎统一机制裁决，不要求逐技能写断言。
 * 只对「出牌阶段限 N 次」开放 —— 这一类由 `skill-use.ts` 的文本档 +
 * `skill-limit.ts` 的 `skillUsesByPhase` 一处管全部，逐条写断言是重复劳动。
 * 它替代的那条断言必须真实存在（下面按 ENGINE_ASSERT 校验）。
 */
const STATES = new Set(['asserted', 'engine', 'partial', 'pending'])
const ENGINE_ASSERT = '引擎：出牌阶段限次按阶段实例计数'
/** engine 档只收这一类：文本里出现「出牌阶段限 N 次」 */
const PHASE_LIMIT_RE = /出牌阶段限\s*[一二两三四五六七八九十百数Xx0-9]+\s*次/
/**
 * 出现这些字样就说明该技能不止「出牌阶段限」一种次数口径（或有别的限次语义），
 * 必须走 asserted —— 引擎文本档按阶段裁决，管不了「每回合」「每种牌名」这些。
 * 注意不能把泛化的「限一次」放进来，否则「出牌阶段限一次」自己就被挡了。
 */
const OTHER_LIMIT_RE = /(每回合限|每轮限|每阶段限|回合内限|每种牌名每轮|各限一次|每回合第一次)/

// ── 1. 读表 ────────────────────────────────────────────────
interface SpecRow {
    skillId: string
    seq: number
    kind: string
    clause: string
    expect: string
    assert: string
    state: string
    line: number
}

const raw = readFileSync(TSV, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
const rows: SpecRow[] = []
const malformed: string[] = []
raw.forEach((line, i) => {
    if (!line.trim() || line.startsWith('#') || line.startsWith('skill_id\t')) return
    const cells = line.split('\t')
    if (cells.length !== 7) {
        malformed.push(`第 ${i + 1} 行有 ${cells.length} 列（应为 7）`)
        return
    }
    const [skillId, seq, kind, clause, expect, assert, state] = cells
    rows.push({ skillId, seq: Number(seq), kind, clause, expect, assert, state, line: i + 1 })
})

check('条款表每行 7 列', malformed.length === 0, malformed.slice(0, 6).join('；'))
check('条款表非空', rows.length > 0, rows.length)

const badKind = rows.filter((r) => !KINDS.has(r.kind)).map((r) => `第 ${r.line} 行 kind=${r.kind}`)
check('kind 只用约定取值', badKind.length === 0, badKind.join('；'))

const badState = rows.filter((r) => !STATES.has(r.state)).map((r) => `第 ${r.line} 行 state=${r.state}`)
check('state 只用 asserted / engine / partial / pending', badState.length === 0, badState.join('；'))

const badSeq = rows.filter((r) => !Number.isInteger(r.seq) || r.seq < 1).map((r) => `第 ${r.line} 行 seq=${r.seq}`)
check('seq 是正整数', badSeq.length === 0, badSeq.join('；'))

const dupKeys = rows.map((r) => `${r.skillId}#${r.seq}`)
const dup = dupKeys.filter((k, i) => dupKeys.indexOf(k) !== i)
check('同一技能的条款序号不重复', dup.length === 0, [...new Set(dup)].join('；'))

// ── 2. 技能定义索引：一个 id 的全部 description 都算 ──────
const defs = new Map<string, { name: string; texts: string[] }>()
for (const g of GENERALS) {
    // grantedSkills 也要收：授予类技能（离魂 / 攻心 / 奇策…）同样有 description 与限次
    for (const s of [...(g.skills ?? []), ...((g as { grantedSkills?: unknown[] }).grantedSkills ?? [])]) {
        const skill = s as { id: string; name: string; description?: string }
        const text = skill.description ?? ''
        const hit = defs.get(skill.id)
        if (hit) {
            hit.texts.push(text)
            continue
        }
        defs.set(skill.id, { name: skill.name, texts: [text] })
    }
}

const unknown = rows.filter((r) => !defs.has(r.skillId)).map((r) => `第 ${r.line} 行 ${r.skillId}`)
check('条款里的 skill_id 都在 generals.ts 里', unknown.length === 0,
    `${[...new Set(unknown)].slice(0, 6).join('；')} → 改 id 或删行`)

// clause 必须是描述原文的逐字片段：文本改了而表没改，就在这里红
const drifted = rows
    .filter((r) => defs.has(r.skillId))
    .filter((r) => {
        const texts = defs.get(r.skillId)!.texts
        return !texts.some((t) => t.includes(r.clause))
    })
    .map((r) => `第 ${r.line} 行 ${r.skillId}：「${r.clause}」不在描述里`)
check('每条 clause 都是 description 的逐字片段', drifted.length === 0,
    `${drifted.slice(0, 5).join('；')} → 按新文本改 clause（不要改 expect 糊过去）`)

// ── 3. 断言标签池 ─────────────────────────────────────────
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return walk(p)
    return /\.(ts|mjs)$/.test(e.name) ? [p] : []
})
const labels: string[] = []
for (const file of walk(join(process.cwd(), 'checks'))) {
    // 本片自身会写出标签字面量（说明文字里引用），排掉自己免得自证
    if (file.endsWith('_skill-spec-check.ts')) continue
    const src = readFileSync(file, 'utf8')
    for (const m of src.matchAll(/\bcheck\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) labels.push(m[2])
}

const missingLabel = rows
    .filter((r) => r.state === 'asserted')
    .filter((r) => r.assert === '-' || !labels.some((l) => l.includes(r.assert)))
    .map((r) => `第 ${r.line} 行 ${r.skillId}：assert「${r.assert}」在 checks 里找不到`)
check('asserted 条款的断言标签真实存在', missingLabel.length === 0,
    `${missingLabel.slice(0, 5).join('；')} → 补断言或改 state`)

const foreignLabel = rows
    .filter((r) => r.state === 'asserted' && defs.has(r.skillId))
    .filter((r) => !r.assert.includes(defs.get(r.skillId)!.name.replace(/^[☆★]+/, '')))
    .map((r) => `第 ${r.line} 行 ${r.skillId}：assert 不含技能名「${defs.get(r.skillId)!.name}」`)
check('asserted 条款的断言标签带技能名（防张冠李戴）', foreignLabel.length === 0,
    foreignLabel.slice(0, 5).join('；'))

// engine 档的断言是**共用**的一条（不含技能名），单独校验：标签必须真实存在于 checks 里
const engineRows = rows.filter((r) => r.state === 'engine')
check('engine 档共用的那条断言真实存在',
    labels.some((l) => l.includes(ENGINE_ASSERT)),
    `找不到「${ENGINE_ASSERT}」→ 它在 checks/engine/_checks-skills-24.ts，别改名`)

const badEngineAssert = engineRows
    .filter((r) => r.assert !== ENGINE_ASSERT)
    .map((r) => `第 ${r.line} 行 ${r.skillId}：assert「${r.assert}」`)
check('engine 档的 assert 列写共用的那条断言', badEngineAssert.length === 0,
    `${badEngineAssert.slice(0, 5).join('；')} → engine 行不写自己的断言，统一填「${ENGINE_ASSERT}」`)

const engineNotPhaseScoped = engineRows
    .filter((r) => !PHASE_LIMIT_RE.test(r.clause))
    .map((r) => `第 ${r.line} 行 ${r.skillId}：「${r.clause}」不是出牌阶段限次`)
check('engine 档只用于「出牌阶段限 N 次」', engineNotPhaseScoped.length === 0,
    `${engineNotPhaseScoped.slice(0, 5).join('；')} → 这类要写自己的断言（asserted）`)

const engineMixed = engineRows
    .filter((r) => defs.has(r.skillId))
    .filter((r) => defs.get(r.skillId)!.texts.some((t) => OTHER_LIMIT_RE.test(t)))
    .map((r) => `第 ${r.line} 行 ${r.skillId}：文本里还有别的限次口径`)
check('engine 档的技能不能同时有「每回合/每轮/每牌名」限次', engineMixed.length === 0,
    `${engineMixed.slice(0, 5).join('；')} → 这种必须逐条断言（引擎文本档管不了别的周期）`)

const strayDash = rows
    .filter((r) => r.state !== 'asserted' && r.state !== 'engine' && r.assert !== '-')
    .map((r) => `第 ${r.line} 行 ${r.skillId}：state=${r.state} 却填了 assert`)
check('未断言的条款把 assert 写 -', strayDash.length === 0, strayDash.slice(0, 5).join('；'))

// ── 4. 登记范围与棘轮 ─────────────────────────────────────
const registered = new Set(rows.map((r) => r.skillId))
const notRegistered = SELF_FIELD_SKILLS.filter((id) => !registered.has(id))
check('自有字段技能都进了条款表', notRegistered.length === 0,
    `${notRegistered.join(', ')} → 补条款行`)

const unasserted = rows.filter((r) => r.state === 'partial' || r.state === 'pending').length
check('未断言条款只减不增', unasserted <= SPEC_UNASSERTED_BUDGET,
    `现在 ${unasserted} 条，上限 ${SPEC_UNASSERTED_BUDGET} → 补一条断言后把 SPEC_UNASSERTED_BUDGET 调成 ${unasserted}`)

console.log(`\n条款表：${rows.length} 条 / ${registered.size} 个技能；`
    + `已断言 ${rows.filter((r) => r.state === 'asserted').length}，`
    + `引擎档 ${engineRows.length}，待补 ${unasserted}`)

// ── 4b. 「出牌阶段限 N 次」这一类必须落到 engine 档或 asserted ──────
// 反向扫描只能发现「完全没进表」的技能；进了表却把这类泄漏成 partial 也一样是空档。
// 这里按文本 + 引擎能否推出上限来划定应该归 engine 的集合，逐个要求有去向。
const shouldEngine: Array<{ id: string; clause: string; max: number }> = []
for (const g of GENERALS) {
    for (const s of [...(g.skills ?? []), ...((g as { grantedSkills?: unknown[] }).grantedSkills ?? [])]) {
        const item = s as { id?: string; description?: string }
        if (!item.id) continue
        const desc = item.description ?? ''
        if (!PHASE_LIMIT_RE.test(desc) || OTHER_LIMIT_RE.test(desc)) continue
        const base = item.id.replace(/_(jie|jing)_/g, '_')
        const max = skillMaxUses(base, desc)
        // null = 理论上无限发动（动态上限、视为未发动过），不归 engine 档，留给各自断言
        if (max === null) continue
        const hit = PHASE_LIMIT_RE.exec(desc)
        if (!shouldEngine.some((x) => x.id === item.id)) {
            shouldEngine.push({ id: item.id, clause: hit ? hit[0] : '出牌阶段限', max })
        }
    }
}
shouldEngine.sort((a, b) => a.id.localeCompare(b.id))

const engineOrAsserted = new Set(rows.filter((r) => r.state === 'engine' || r.state === 'asserted').map((r) => r.skillId))
const noHome = shouldEngine.filter((x) => !engineOrAsserted.has(x.id))
if (process.argv.includes('--emit-engine')) {
    for (const x of noHome) {
        console.log(`${x.id}\t1\t次数\t${x.clause}\t每个出牌阶段至多 ${x.max} 次\t${ENGINE_ASSERT}\tengine`)
    }
    finishChecks(`待登记 engine 档：${noHome.length} 个（写出模式）`)
}
check('「出牌阶段限」类技能都有去向（engine 档或自有断言）', noHome.length === 0,
    `缺 ${noHome.length} 个：${noHome.slice(0, 6).map((x) => x.id).join('、')} → 用 --emit-engine 生成条款行`) 

// engine 行必须是「应该归 engine」的那一类，防止拿 engine 档给别的限次开后门
const shouldEngineIds = new Set(shouldEngine.map((x) => x.id))
const engineOverreach = engineRows.filter((r) => !shouldEngineIds.has(r.skillId)).map((r) => r.skillId)
check('engine 档没有超出「出牌阶段限」的范围', engineOverreach.length === 0,
    `${[...new Set(engineOverreach)].slice(0, 6).join('、')} → 改成 asserted 并补断言`)

// ── 5. 反向扫描：文本说了限次、却不在条款表里的技能 ─────────
// 棘轮到 0 之后，「没进表」就成了新的漏点：新武将带一个「每回合限一次」，
// 本片不会红，因为它压根不在 SELF_FIELD_SKILLS 里。所以反过来从 generals.ts 扫：
// 凡是 description 写了限次字样的技能，要么有条款行，要么进下面这份待收敛基线。
// 基线只锁「当前已知的未登记集合」，新冒出来的直接红 —— 与覆盖基线同一个口径，
// 避免并行会话改 generals.ts 时这片刻都在抖。
const LIMIT_RE = /(每回合限|每阶段限|每轮限|出牌阶段限|限一次|限两次|限三次|限X次|每回合第一次|各限一次)/
const unlisted: string[] = []
const descById = new Map<string, string>()
for (const g of GENERALS) {
    for (const s of [...(g.skills ?? []), ...((g as { grantedSkills?: unknown[] }).grantedSkills ?? [])]) {
        const item = s as { id?: string; description?: string }
        if (!item.id || registered.has(item.id)) continue
        if (!LIMIT_RE.test(item.description ?? '')) continue
        if (!descById.has(item.id)) {
            unlisted.push(item.id)
            descById.set(item.id, item.description ?? '')
        }
    }
}
unlisted.sort()

// 分批工作的入口：把未登记队列按限次口径分组打印，一批一批补断言
if (process.argv.includes('--emit-unlisted')) {
    const want = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length) ?? ''
    const groups = new Map<string, string[]>()
    for (const id of unlisted) {
        const desc = descById.get(id) ?? ''
        if (want && !desc.includes(want)) continue
        const hit = /每回合限|每轮限|每阶段限|出牌阶段限|每种牌名每轮|各限一次|每回合第一次/.exec(desc)
        const key = hit ? hit[0] : '其他'
        const near = hit ? `…${desc.slice(Math.max(0, hit.index - 14), hit.index + 22)}…` : desc.slice(0, 40)
        // 为什么没进 engine 档：动态上限（限 X 次）或文本里还有别的限次口径
        const max = skillMaxUses(id.replace(/_(jie|jing)_/g, '_'), desc)
        const why = !PHASE_LIMIT_RE.test(desc) ? '非出牌阶段限'
            : max === null ? '动态上限' : OTHER_LIMIT_RE.test(desc) ? '另有周期' : '应进引擎档'
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key)!.push(`${id}\t${why}\t${near}`)
    }
    for (const [key, list] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
        console.log(`\n## ${key}（${list.length} 个）`)
        for (const line of list) console.log(line)
    }
    finishChecks(`未登记队列：${unlisted.length} 个（写出模式）`)
}

interface UnlistedBaseline { note?: string; ids: string[] }
let unlistedBase: UnlistedBaseline = { ids: [] }

if (WRITE_BASELINE) {
    writeFileSync(UNLISTED_BASELINE, `${JSON.stringify({
        note: '文本写了限次、但还没进条款表的技能。这是待收敛队列：补一条条款行就会自动从集合里消失；'
            + '新出现的 id 会让 _skill-spec-check 变红，确认确实不涉及次数后再 --write-baseline。',
        ids: unlisted,
    }, null, 1)}\n`, 'utf8')
    console.log(`未登记限次技能基线已写出：${UNLISTED_BASELINE}（${unlisted.length} 个）`)
    finishChecks('技能条款表（写出模式）')
}

try {
    unlistedBase = JSON.parse(readFileSync(UNLISTED_BASELINE, 'utf8')) as UnlistedBaseline
} catch {
    check('未登记限次技能的基线可读', false,
        `${UNLISTED_BASELINE} 缺失 → 跑 --write-baseline 生成后提交`)
}

const baseUnlisted = new Set(unlistedBase.ids)
const newlyUnlisted = unlisted.filter((id) => !baseUnlisted.has(id))
check('新出现的限次技能都进了条款表', newlyUnlisted.length === 0,
    `${newlyUnlisted.slice(0, 6).join('、')} → 补条款行（clause 取 description 原文），或确认不涉次数后 --write-baseline`)

const converged = unlistedBase.ids.filter((id) => !unlisted.includes(id))
console.log(`限次技能：已登记 ${registered.size} 个，未登记 ${unlisted.length} 个（基线 ${baseUnlisted.size}）`
    + `${converged.length > 0 ? `；本轮已收敛 ${converged.length} 个，可重写基线收紧` : ''}`)

finishChecks('技能条款表')

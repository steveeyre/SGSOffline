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
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const TSV = join(process.cwd(), 'checks', 'data', 'skill-spec.tsv')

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
const SPEC_UNASSERTED_BUDGET = 5

const KINDS = new Set(['时机', '次数', '数值', '目标', '条件', '选牌', '选项'])
const STATES = new Set(['asserted', 'partial', 'pending'])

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
check('state 只用 asserted / partial / pending', badState.length === 0, badState.join('；'))

const badSeq = rows.filter((r) => !Number.isInteger(r.seq) || r.seq < 1).map((r) => `第 ${r.line} 行 seq=${r.seq}`)
check('seq 是正整数', badSeq.length === 0, badSeq.join('；'))

const dupKeys = rows.map((r) => `${r.skillId}#${r.seq}`)
const dup = dupKeys.filter((k, i) => dupKeys.indexOf(k) !== i)
check('同一技能的条款序号不重复', dup.length === 0, [...new Set(dup)].join('；'))

// ── 2. 技能定义索引：一个 id 的全部 description 都算 ──────
const defs = new Map<string, { name: string; texts: string[] }>()
for (const g of GENERALS) {
    for (const s of g.skills ?? []) {
        const text = (s as { description?: string }).description ?? ''
        const hit = defs.get(s.id)
        if (hit) {
            hit.texts.push(text)
            continue
        }
        defs.set(s.id, { name: s.name, texts: [text] })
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

const strayDash = rows
    .filter((r) => r.state !== 'asserted' && r.assert !== '-')
    .map((r) => `第 ${r.line} 行 ${r.skillId}：state=${r.state} 却填了 assert`)
check('未断言的条款把 assert 写 -', strayDash.length === 0, strayDash.slice(0, 5).join('；'))

// ── 4. 登记范围与棘轮 ─────────────────────────────────────
const registered = new Set(rows.map((r) => r.skillId))
const notRegistered = SELF_FIELD_SKILLS.filter((id) => !registered.has(id))
check('自有字段技能都进了条款表', notRegistered.length === 0,
    `${notRegistered.join(', ')} → 补条款行`)

const unasserted = rows.filter((r) => r.state !== 'asserted').length
check('未断言条款只减不增', unasserted <= SPEC_UNASSERTED_BUDGET,
    `现在 ${unasserted} 条，上限 ${SPEC_UNASSERTED_BUDGET} → 补一条断言后把 SPEC_UNASSERTED_BUDGET 调成 ${unasserted}`)

console.log(`\n条款表：${rows.length} 条 / ${registered.size} 个技能；已断言 ${rows.length - unasserted}，待补 ${unasserted}`)

finishChecks('技能条款表')

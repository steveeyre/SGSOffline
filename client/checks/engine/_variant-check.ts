/**
 * 技能 id 的「定义侧」契约检查。
 *
 * `_skill-id-check.ts` 管用法侧：源码里写出的字符串必须是已知技能 id。
 * 本文件管定义侧：技能 id 的形状、归属与归一是否自洽。
 *
 * 起因是文聘【镇卫】(docs/audit/confirmed-findings.md F-001)：变体技能被写成
 * `wenpin_zhenwei_jing`（后缀形式），而 `skillBaseId` 只认中缀 `_jie_/_jing_`，
 * 于是该 id 不参与归一，同时命中普通文聘的转移实现，两个不同技能被串在一起。
 * 当时没有任何检查会失败：tsc 不查字符串，跑一遍自对弈也不一定触发。
 *
 * 三条硬规则：
 *   A. 技能 id 不得以 `_jie` / `_jing` 结尾。变体形态必须写成 `<武将>_jie_<技能>`。
 *   B. 同一技能 id 被多名武将定义时，文本必须完全一致；否则就是 F-003 那种
 *      「后定义被静默丢弃、文本遮蔽」，玩家看到的是没生效的那份描述。
 *   C. 归一后的基 id 必须真实存在。变体武将的独有技能（基武将没有这个技能）
 *      会归一到幽灵 id，而 `ALL_SKILL_IDS` 会把幽灵 id 收进合法集合，
 *      结果是写错成基 id 的代码永远 false 却通不过任何检查。这类 id 必须
 *      在 VARIANT_ONLY_SKILL_IDS 显式登记。
 *
 * 登记表只许显式增长，不许隐式新增：新增变体技能若忘了登记，这里直接失败。
 */
import { GENERALS, GRANTED_SKILL_DEFS, ALL_SKILL_IDS, SEPARATE_BASE_SKILL_IDS, skillBaseId } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

/**
 * 变体武将的独有技能：基武将并没有同名技能，不存在可复用的实现。
 *
 * 这些 id 用 `_jie_/_jing_` 中缀命名是为了走同一套形态判定，但归一后的基 id
 * 没有定义。把它们列在这里，是为了让「这是独有技能」成为显式决定，
 * 而不是让归一函数悄悄制造一个永远不触发的合法 id。
 *
 * 新增条目时要回答一个问题：这个技能真的没有基实现吗？如果基武将也有同名
 * 技能、只是文本不同，那正确做法是改用基 id 共享实现（并像 F-001 那样逐条确认差异）。
 */
const VARIANT_ONLY_SKILL_IDS: ReadonlySet<string> = new Set([
    'caocao_jie_qingzheng', 'caocao_jie_shuzhi',
    // 行殇 / 放逐只有界曹丕有（普通曹丕未实装），潜龙按 id 授予这两条
    'caopi_jie_xingshang', 'caopi_jie_fangzhu',
    'caozhi_jie_chengzhang', 'caozhi_jie_jiushi', 'caozhi_jie_luoying',
    // 祸首 / 再起只有界孟获有（本体孟获未实装）
    'menghuo_jie_huoshou', 'menghuo_jie_zaiqi',
    // 竭战 / 龙烬只有界赵云有（幻赵云改名而来，本体赵云是诈夺）
    'zhaoyun_jie_jiezhan', 'zhaoyun_jie_longjin',
    'caoxiu_jie_qingxi',
    'caiwenji_jie_beige', 'caiwenji_jie_duanchang',
    'dianwei_jie_ninge', 'dianwei_jie_qiangxi',
    'diaochan_jie_lihun', 'diaochan_jie_qiaoji',
    'ganning_jie_fenwei',
    'guanyu_jie_yijue',
    'guotu_jie_jigong', 'guotu_jie_shifei',
    'jiangwan_jing_shengxi', 'jiangwan_jing_shoucheng', 'jiangwan_jing_jincui',
    'lusu_jie_dimeng', 'lusu_jie_haoshi',
    'lusu_jing_tamo', 'lusu_jing_dingzhou', 'lusu_jing_zhimeng',
    'lvbu_jie_liyu', 'lvbu_jing_xiaoxiong', 'lvbu_jing_zhanshen',
    // 激将只有界刘备有：本体刘备没有同名技能，没有可复用的基实现
    'liubei_jie_jijiang',
    'lvmeng_jie_botu', 'lvmeng_jie_gongxin', 'lvmeng_jie_keji', 'lvmeng_jie_qinxue',
    'luxun_jie_lianying', 'luxun_jie_qianxun',
    'simayi_jing_cangqi', 'simayi_jing_jiaozhao',
    'xuchu_jie_luoyi',
    'xushao_jie_yingmen',
    'zhanghe_jing_qiaobian',
    'zhangyi_jing_dianjun', 'zhangyi_jing_kangrui',
    'wuguotai_jie_ganlu', 'wuguotai_jie_buyi',
    'xiaoqiao_jie_piaoling',
    'wolong_jie_cangzhuo',
    // 卧龙诸葛本体已删除：八阵 / 火计 / 看破只剩界版定义，基 id 归一到幽灵 id
    'wolong_jie_bazhen', 'wolong_jie_huoji', 'wolong_jie_kanpo',
    // 刘禅整体升级为界刘禅后不再有基武将：两个技能都是界版独有
    'liushan_jie_xiangle', 'liushan_jie_fangquan',
    // 法正删除本体后只剩界法正：恩怨的基 id 不再有定义，界版独有
    'fazheng_jie_enyuan',
])

const defs = new Map<string, { general: string; description: string }[]>()
for (const general of GENERALS) {
    for (const skill of general.skills) {
        const list = defs.get(skill.id) ?? []
        list.push({ general: general.id, description: skill.description })
        defs.set(skill.id, list)
    }
}
const grantedIds = new Set(GRANTED_SKILL_DEFS.map(s => s.id))
const hasDefinition = (id: string) => defs.has(id) || grantedIds.has(id)

// A. 变体形态必须是中缀
const suffixForm = [...defs.keys()].filter(id => /_(jie|jing)$/.test(id))
check('技能 id 不以 _jie/_jing 结尾（变体写在中缀）', suffixForm.length === 0, suffixForm)
for (const id of grantedIds) {
    if (/_(jie|jing)$/.test(id)) check(`觉醒技能 ${id} 不以 _jie/_jing 结尾`, false)
}

// B. 同名技能被多武将定义时文本必须一致，否则后定义被静默遮蔽
const shadowed = [...defs.entries()].filter(([, v]) => new Set(v.map(x => x.description)).size > 1)
check('同名技能跨武将定义文本一致（无静默遮蔽）', shadowed.length === 0,
    shadowed.map(([id, v]) => `${id}: ${v.map(x => x.general).join('/')}`))

// C1. 登记表自身不得腐坏
const staleRegistry = [...VARIANT_ONLY_SKILL_IDS].filter(id => !hasDefinition(id))
check('VARIANT_ONLY_SKILL_IDS 每条都指向真实技能', staleRegistry.length === 0, staleRegistry)

// C2. 新增变体独有技能必须显式登记
const allOwnIds = [...defs.keys(), ...grantedIds]
const unregistered = allOwnIds.filter(id => {
    if (!/_jie_|_jing_/.test(id)) return false
    const base = skillBaseId(id)
    return base !== id && !hasDefinition(base) && !VARIANT_ONLY_SKILL_IDS.has(id)
})
check('归一到无定义的基 id 的技能已登记为独有', unregistered.length === 0,
    unregistered.length ? `${unregistered.join(', ')}；若确为变体独有技能，加入 VARIANT_ONLY_SKILL_IDS；若基武将有同名技能，改用基 id 共享实现` : undefined)

// C3. ALL_SKILL_IDS 不能出现无法解析的幽灵 id（否则用法侧检查形同虚设）
const expectedPhantoms = new Set([...VARIANT_ONLY_SKILL_IDS].map(skillBaseId))
const phantomIds = [...ALL_SKILL_IDS].filter(id => !hasDefinition(id) && !SEPARATE_BASE_SKILL_IDS.has(id))
const unexpected = phantomIds.filter(id => !expectedPhantoms.has(id))
check('ALL_SKILL_IDS 中不存在未登记的幽灵 id', unexpected.length === 0, unexpected)

// D. 同一武将内技能 id 不得重复
const selfDup: string[] = []
for (const general of GENERALS) {
    const ids = general.skills.map(s => s.id)
    if (new Set(ids).size !== ids.length) selfDup.push(general.id)
}
check('同一武将内技能 id 不重复', selfDup.length === 0, selfDup)

console.log(`\n技能定义 ${defs.size} 个 / 武将 ${GENERALS.length} 名 / 觉醒技能 ${grantedIds.size} 个`)
finishChecks('技能定义契约检查')

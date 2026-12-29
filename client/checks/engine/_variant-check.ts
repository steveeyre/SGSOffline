/**
 * 技能 id 的「定义侧」契约检查。
 *
 * `_skill-id-check.ts` 管用法侧：源码里写出的字符串必须是已知技能 id。
 * 本文件管定义侧：技能 id 的形状、归属与归一是否自洽。
 *
 * 变体技能只写在中缀：写成后缀 `wenpin_zhenwei_jing` 不会被 `skillBaseId` 归一，
 * 还会命中基武将的转移实现，两个不同技能被串在一起。这类错误 tsc 查不出、
 * 自对弈也不一定触发，只能靠下面的硬规则拦住。
 *
 * 三条硬规则：
 *   A. 技能 id 不得以 `_jie` / `_jing` 结尾。变体形态必须写成 `<武将>_jie_<技能>`。
 *   B. 同一技能 id 被多名武将定义时，文本必须完全一致；否则后定义被静默丢弃、
 *      文本遮蔽，玩家看到的是没生效的那份描述。
 *   C. 归一后的基 id 必须真实存在。变体武将的独有技能（基武将没有这个技能）
 *      会归一到幽灵 id，而 `ALL_SKILL_IDS` 会把幽灵 id 收进合法集合，
 *      结果是写错成基 id 的代码永远 false 却通不过任何检查。这类 id 必须
 *      在 VARIANT_ONLY_SKILL_IDS 显式登记。
 *
 * 登记表只许显式增长，不许隐式新增：新增变体技能若忘了登记，这里直接失败。
 */
import { GENERALS, GRANTED_SKILL_DEFS, ALL_SKILL_IDS, SEPARATE_BASE_SKILL_IDS, skillBaseId } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'
import { VARIANT_TEXT_DIFFS } from './_variant-text-data'
import { classifyVerdict, hashDesc } from './_variant-text-util'

/**
 * 变体武将的独有技能：基武将并没有同名技能，不存在可复用的实现。
 *
 * 这些 id 用 `_jie_/_jing_` 中缀命名是为了走同一套形态判定，但归一后的基 id
 * 没有定义。把它们列在这里，是为了让「这是独有技能」成为显式决定，
 * 而不是让归一函数悄悄制造一个永远不触发的合法 id。
 *
 * 新增条目时要回答一个问题：这个技能真的没有基实现吗？如果基武将也有同名
 * 技能、只是文本不同，那正确做法是改用基 id 共享实现，并逐条确认差异。
 */
const VARIANT_ONLY_SKILL_IDS: ReadonlySet<string> = new Set([
    'sunluban_jie_zengling', 'sunluban_jie_jiaojin',
    'yuanshao_jie_luanji',
    'caocao_jie_qingzheng', 'caocao_jie_shuzhi',
    // 行殇 / 放逐 / 举才只有界曹丕有（普通曹丕未实装），潜龙按 id 授予这两条
    'caopi_jie_xingshang', 'caopi_jie_fangzhu', 'caopi_jie_jucai',
    // 若愚 / 黄天 / 诏缚 / 血裔 只有界版有（对应基武将没有同名技能）
    'liushan_jie_ruoyu', 'zhangjiao_jie_huangtian', 'sunxiu_jie_zhaofu', 'yuanshao_jie_xueyi',
    'caozhi_jie_chengzhang', 'caozhi_jie_jiushi', 'caozhi_jie_luoying',
    // 祸首 / 再起只有界孟获有（本体孟获未实装）
    'menghuo_jie_huoshou', 'menghuo_jie_zaiqi',
    // 竭战 / 龙烬只有界赵云有（幻赵云改名而来，本体赵云是诈夺）
    'zhaoyun_jie_jiezhan', 'zhaoyun_jie_longjin',
    'caoxiu_jie_qingxi',
    // 悲歌 / 断肠 / 曲终只有界蔡文姬有（本体蔡文姬是悲歌 / 断肠，曲终是悲歌判定集齐四花色后转化获得的技能）
    'caiwenji_jie_beige', 'caiwenji_jie_duanchang', 'caiwenji_jie_qvzhong',
    'dianwei_jie_ninge', 'dianwei_jie_qiangxi',
    'diaochan_jie_lihun', 'diaochan_jie_qiaoji',
    'ganning_jie_fenwei',
    // 普济只有界华佗有（本体华佗没有同名技能）
    'huatuo_jie_puji',
    'guanyu_jie_yijue',
    // 殷鉴只有界程普有（本体程普是疠火，不存在可复用的基实现）
    'chengpu_jie_yinjian',
    // 龙吟 / 竭勇只有界关平有（本体关平整体升级为界关平，基 id 已不存在）
    'guanping_jie_longyin', 'guanping_jie_jieyong',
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
    // 殿军 / 亢锐是 SP张翼独有（本体张翼是执义），id 不再带 _jing 中缀，无需登记
    'wuguotai_jie_ganlu', 'wuguotai_jie_buyi',
    'wolong_jie_cangzhuo',
    // 卧龙诸葛本体已删除：八阵 / 火计 / 看破只剩界版定义，基 id 归一到幽灵 id
    'wolong_jie_bazhen', 'wolong_jie_huoji', 'wolong_jie_kanpo',
    // 刘禅整体升级为界刘禅后不再有基武将：两个技能都是界版独有
    'liushan_jie_xiangle', 'liushan_jie_fangquan',
    // 法正删除本体后只剩界法正：恩怨的基 id 不再有定义，界版独有
    'fazheng_jie_enyuan',
    // 界左慈的役魂 / 新生：本体左慈没有同名技能（本体只有化身），归一到 zuoci_yihun / zuoci_xinsheng 是幽灵 id
    'zuoci_jie_yihun', 'zuoci_jie_xinsheng',
    // 界于禁 / 界孙亮：本体（yujin / sunliang）未实装，镇军·毅重·溃诛·掣政都是界版独有
    'yujin_jie_zhenjun', 'yujin_jie_yizhong',
    'sunliang_jie_kuizhu', 'sunliang_jie_chezheng',
    // 界曹节：本体曹节未实装，守玺 / 惠民都是界版独有
    'caojie_jie_shouxi', 'caojie_jie_huimin',
    // 界庞统：原谋庞统整体改名为界庞统，不再有基武将，连环 / 涅槃 / 覆火都是界版独有
    'pangtong_jie_lianhuan', 'pangtong_jie_niepan', 'pangtong_jie_fuhuo',
])

const defs = new Map<string, { general: string; description: string }[]>()
for (const general of GENERALS) {
    for (const skill of general.skills) {
        const list = defs.get(skill.id) ?? []
        list.push({ general: general.id, description: skill.description })
        defs.set(skill.id, list)
    }
}
for (const skill of GRANTED_SKILL_DEFS) {
    if (!defs.has(skill.id)) defs.set(skill.id, [{ general: '<granted>', description: skill.description }])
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
// 例外：同一技能的界版口径不同、但实现按武将分流（不是"后定义覆盖前定义"），显式登记。
const SAME_ID_TEXT_EXCEPTIONS: Record<string, string> = {
    // 界孙坚英魂没有「若你已受伤」前置：满血也发动，X=0 时即摸0弃1 / 摸1弃0（turn-start-phase 按武将分流）
    sunjian_yinghun: 'sunjian_jie 的英魂无「若你已受伤」前置',
}
const shadowedAll = [...defs.entries()].filter(([, v]) => new Set(v.map(x => x.description)).size > 1)
const shadowed = shadowedAll.filter(([id]) => !(id in SAME_ID_TEXT_EXCEPTIONS))
check('同名技能跨武将定义文本一致（无静默遮蔽）', shadowed.length === 0,
    shadowed.map(([id, v]) => `${id}: ${v.map(x => x.general).join('/')}`))
// B2. 例外登记不得腐坏：登记的技能必须仍然存在文本差异
const staleTextException = Object.keys(SAME_ID_TEXT_EXCEPTIONS)
    .filter(id => !shadowedAll.some(([sid]) => sid === id))
check('SAME_ID_TEXT_EXCEPTIONS 每条都对应真实差异', staleTextException.length === 0, staleTextException)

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

// E. 变体与基技能的文本差异逐条对账（快照来自 _variant-text-data.ts）
const variantDiffs = new Map<string, { base: string; baseHash: string; textHash: string; verdict: string }>()
for (const [id] of defs) {
    if (!/_jie_|_jing_/.test(id)) continue
    const base = skillBaseId(id)
    if (base === id || !defs.has(base)) continue
    const variantText = defs.get(id)![0].description
    const baseText = defs.get(base)![0].description
    if (variantText === baseText) continue
    variantDiffs.set(id, {
        base,
        baseHash: hashDesc(baseText),
        textHash: hashDesc(variantText),
        verdict: classifyVerdict(baseText, variantText),
    })
}
const registeredIds = new Set(VARIANT_TEXT_DIFFS.map(r => r.id))
const unregisteredDiffs = [...variantDiffs.keys()].filter(id => !registeredIds.has(id))
check('变体与基技能的文本差异都已登记（无静默漂移）', unregisteredDiffs.length === 0,
    unregisteredDiffs.length
        ? `${unregisteredDiffs.join(', ')}；重跑 node scripts/run-engine-checks.mjs checks/engine/_variant-text-gen.ts 并确认差异`
        : undefined)

const staleDiffs: string[] = []
const wrongVerdict: string[] = []
for (const row of VARIANT_TEXT_DIFFS) {
    const live = variantDiffs.get(row.id)
    if (!live || live.base !== row.base) { staleDiffs.push(row.id); continue }
    if (live.baseHash !== row.baseHash || live.textHash !== row.textHash) { staleDiffs.push(row.id); continue }
    if (live.verdict !== row.verdict) wrongVerdict.push(`${row.id}: 登记 ${row.verdict} / 实际 ${live.verdict}`)
}
check('变体文本对账快照与当前定义一致（哈希未漂移）', staleDiffs.length === 0, staleDiffs)
check('变体文本差异量级分类与登记一致', wrongVerdict.length === 0, wrongVerdict)

console.log(`\n技能定义 ${defs.size} 个 / 武将 ${GENERALS.length} 名 / 觉醒技能 ${grantedIds.size} 个`)
console.log(`变体文本差异 ${VARIANT_TEXT_DIFFS.length} 条（对账目录：_variant-text-data.ts）`)
finishChecks('技能定义契约检查')


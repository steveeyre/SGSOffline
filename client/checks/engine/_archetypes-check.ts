/**
 * 武将流派表的一致性检查。
 *
 * 分类是引擎、AI 与界面共用的口径，写在 general-archetypes.ts 里。这里防止五类漂移：
 * 一是表里出现 generals.ts 已经没有的 id（改名/删除后残留），
 * 二是同一名武将出现在两个流派里（重复会导致「按流派找武将」结果不稳定），
 * 三是主分类（条数 / 顺序 / 大类 / 子流派）被无意改动，
 * 四是副标签越界：标签值未声明、同一武将重复、与主分类重复、只写裸大类（如 `防御`），
 * 五是副标签与校验报告的口径不符（§3.3 的 29 条缺失 + §11 / §15 的逐条更正）。
 *
 * 「只写裸大类」单独拦一道：大类下有子流派时写 `防御`，谁也分不清是团队防御、团队保护
 * 还是肉盾，消费方（分析脚本 / AI）拿到这种标签等于没拿到信息。只有 `特殊` / `回复`
 * 这种本来就不细分的大类允许单独出现。
 */
import { check, finishChecks } from '../harness'
import { GENERALS } from '../../src/engine/generals'
import type { ArchetypeTag } from '../../src/engine/general-archetypes'
import {
    ARCHETYPE_CATEGORIES,
    ARCHETYPE_EXTRA_TAGS,
    archetypeOf,
    GENERAL_ARCHETYPE_LIST,
    generalsOfArchetype,
    generalsWithTag,
} from '../../src/engine/general-archetypes'

/** 设计稿给出的主分类分档人数，改分类时同步改这里 */
const EXPECTED: Record<string, number> = {
    特殊: 5,
    辅助: 75,
    牌差: 98,
    菜刀: 77,
    直伤: 45,
    控制: 73,
    防御: 39,
    回复: 12,
}

/** 已登记副标签的武将数与副标签总数，增减副标签时同步改这里 */
const EXPECTED_TAGS = { generals: 88, tags: 132 }

/**
 * 主分类指纹：按列表顺序把 `id|大类|子流派` 拼起来做 FNV-1a。
 * 副标签不计入，所以「扩多值」不会动它；改主分类（含顺序）必须同步此常量。
 *
 * 主分类 / 顺序变动后按新表重算此常量；历次变动见 git log。
 * 2026-12-06 因武将 id 改名（xuyou_cheng→xuyou_sp、liujin_liupei→liujinliupei）从 2c8697cf 变为 85ca50f0，
 * 377 条的顺位与分类都没动，只是指纹输入里的 id 变了。
 * 2026-12-07 新增阮瑀（辅助 / 条件补牌）插在卞玥之后，385 → 386 条，指纹变为 ac509dcb。
 * 2026-12-07 三名武将 id 改名（zhugejin_jing→zhugejin、huangquan_jing→huangquan、zhangyi_jing→zhangyi_sp），
 * 386 条的顺位与分类都没动，只是指纹输入里的 id 变了，指纹变为 0b5e83c2。
 * 2026-12-07 新增第十批 3 名（兀突骨 防御/肉盾、谋黄权 辅助/条件补牌、族荀莳 牌差/少弃牌），386 → 389 条，指纹变为 016591cc。
 * 2026-12-07 新增第十一批 3 名（孟获 牌差/多摸牌、族钟琰 控制/影响手牌、张芝 牌差/多摸牌），389 → 392 条，指纹变为 e2c26ad0。
 * 2026-12-07 新增第十二批 4 名（族荀淑 牌差/多摸牌、族荀灌 菜刀/多刀、荀粲 辅助/特殊辅助、刘兰芝 辅助/特殊辅助），392 → 396 条，指纹变为 2d87cb40。
 * 2026-12-07 新增第十四批第二组 1 名（SP钟繇 辅助/特殊辅助），402 → 403 条。
 * 2026-12-07 新增第十四批第一组 3 名（吴匡 控制/影响手牌、势诸葛亮 控制/特殊控制、向宠 辅助/特殊辅助），399 → 402 条，指纹变为 fb554136。
 * 2026-12-07 新增第十五批 2 名（SP孙权 牌差/利用废牌、SP吕蒙 牌差/多摸牌），404 → 406 条，指纹变为 8f350de1。
 * 2026-12-08 界周妃 id 改名（zhoufei→zhoufei_jie，原画 zhoufei_jie.webp 归位），
 * 顺位与分类都没动，只是指纹输入里的 id 变了，指纹变为 2e087a97。
 * 2026-12-08 闪/神六将 id 统一成「姓名_形态」（shanzhaoyun→zhaoyun_shan、shenzhaoyun→zhaoyun_shen
 * 等 6 个），顺位与分类都没动，指纹变为 78c6253d。
 * 2026-12-08 张嶷 id 按读音改为 zhangni（原 zhangyi_ni 与张翼 zhangyi 混淆），指纹变为 1403b4e2。
 * 2026-12-10 界公孙渊（控制/减少手牌）补登 + 第十七批 7 名（皇甫嵩 直伤/技能直伤、董白 牌差/破坏手牌、谋孟获 菜刀/多刀、高定 控制/影响手牌、
 * 孙资刘放 辅助/条件补牌、李异谢旌 直伤/决斗、留赞 牌差/多摸牌），416 → 424 条，指纹变为 c314093e。
 */
const PRIMARY_FINGERPRINT = 'c314093e'

/**
 * 校验报告 §3.3 的 29 条「缺失」：逐条落到登记值上。
 * 29 条落在 28 名武将上（界朱然 拆牌 + 偷牌 两条）。
 * 两处口径已按复核结论改写：阚泽（§3.3-7）的「偷牌」由主分类 `牌差/破坏手牌` 取代；
 * 孙邵 的「进攻辅助」已升为辅助子流派；李肃改为利熏 / 馈珠后按免伤与给牌登记。
 */
const MISSING_TAGS: ReadonlyArray<readonly [string, readonly ArchetypeTag[]]> = [
    ['zhongyan', ['辅助/特殊辅助']],
    ['wanghun_zu', ['给牌']],
    ['cuiyan', ['额外摸牌']],
    ['sunshao', ['辅助/进攻辅助']],
    ['caorui', ['卖血', '辅助/受伤补牌']],
    ['tianfeng_shi', ['牌差/拆牌']],
    ['kanze', ['给牌', '防御/团队保护']],
    ['liushan_jie', ['防御/肉盾']],
    ['lusu_shen', ['拆装备']],
    ['yangzhong_zu', ['回复']],
    ['zhuzhi_jie', ['辅助/条件补牌', '防御/团队防御']],
    ['lisu', ['给牌', '防御/肉盾', '失去体力']],
    ['luyusheng_zu', ['给牌']],
    ['kuailiangkuaiyue', ['辅助/条件补牌']],
    ['yangyan', ['条件视为【闪】']],
    ['sunjian_jie', ['防御/团队保护', '卖血']],
    ['zhanghe_sp', ['牌差/少弃牌']],
    // §3.3 原写「辅助/主动补牌」，复核后改判 `辅助/条件补牌`（已升为主分类，§15）
    ['huangquan', ['辅助/条件补牌']],
    ['zhongyu_zu', ['防御/团队保护']],
    ['zhonghui_zu', ['防御/团队保护']],
    ['chenlin', ['牌差/拆牌']],
    ['zhuran_jie', ['牌差/拆牌']],
    ['zhuran_jie', ['牌差/偷牌']],
    ['lvmeng_jie', ['牌差/破坏手牌']],
    ['jiangqin', ['牌差/偷牌']],
    ['zhanghuyuechen', ['牌差/偷牌']],
    ['zhenghun', ['直伤/技能直伤']],
    ['chengui', ['牌差/拆牌']],
    ['zhoufang', ['牌差/需牌']],
]

/**
 * 校正后的完整副标签口径：§3.3 的 29 条缺失 + §11 / §15 的逐条更正（主分类重判 / 存疑转正）。
 * 逐人锁定，少一条、多一条、换个写法都算漂移；顺序不计。
 */
const EXPECTED_EXTRA: Readonly<Record<string, readonly ArchetypeTag[]>> = {
    weizi: ['给牌'],
    ganning_jie: ['防御/团队保护'],
    wuban_zu: ['额外摸牌', '菜刀/多刀'],
    luxun_mou: ['菜刀/加伤', '额外摸牌'],
    zhaoyun_jie: ['菜刀/加伤'],
    wangchen_zu: ['控制/限制出牌'],
    guanhai: ['牌差/破坏手牌'],
    guanyu_sp: ['辅助/特殊辅助'],
    wenyang_sp: ['群杀', '额外摸牌'],
    zhuji: ['群杀', '牌差/破坏手牌', '额外摸牌'],
    guojia_mou: ['任意锦囊牌'],
    liuba: ['额外摸牌', '牌堆顶', '3血无防'],
    zhongyan: ['辅助/特殊辅助', '牌差/破坏手牌'],
    zhangsong_jie: ['卖血'],
    caorui: ['卖血', '辅助/受伤补牌', '防御/肉盾'],
    liuxie: ['额外摸牌'],
    sunqian_jie: ['额外摸牌'],
    sunshao: ['辅助/进攻辅助', '辅助/条件补牌'],
    guojia_jie: ['防御/肉盾'],
    xunyu: ['防御/肉盾'],
    xizhicai: ['防御/团队保护'],
    chenqun: ['牌差/爆发式牌差'],
    xiahoushi: ['需【杀】', '3血无防'],
    cuiyan: ['额外摸牌'],
    luzhi: ['额外摸牌', '防御/肉盾'],
    wanghun_zu: ['给牌'],
    tianfeng_shi: ['牌差/拆牌', '牌差/爆发式牌差'],
    xizhicai_mou: ['卖血', '牌差/拆牌'],
    guanping: ['需【杀】'],
    lisu: ['给牌', '防御/肉盾', '失去体力'],
    liushan_jie: ['防御/肉盾'],
    panjun: ['3血无防'],
    yangzhong_zu: ['回复'],
    lusu_shen: ['给牌', '拆装备'],
    sunquan_shen: ['牌差/爆发式牌差'],
    zhongyu_zu: ['防御/团队保护', '牌差/爆发式牌差'],
    lukang_zu: ['菜刀/多刀'],
    luyusheng_zu: ['给牌'],
    zhenji_jie: ['防御/肉盾'],
    sunjian_jie: ['防御/团队保护', '卖血'],
    handang_jie: ['牌差/拆牌'],
    quancong: ['补牌', '任意基本牌'],
    kuailiangkuaiyue: ['直伤/技能直伤', '额外摸牌'],
    zhoufang: ['牌差/需牌', '额外摸牌'],
    zhuzhi_jie: ['辅助/条件补牌', '防御/团队防御'],
    chenlin: ['失去体力', '牌差/拆牌'],
    sunquan_zhi: ['额外摸牌', '菜刀/多刀'],
    chenqun_sp: ['牌差/爆发式牌差', '3血无防'],
    pangtong_sp: ['牌差/偷牌'],
    liyan: ['补牌'],
    zumao: ['额外摸牌'],
    lvfan: ['额外摸牌'],
    yanghu: ['额外摸牌', '死亡威慑', '牌差/拆牌'],
    zhanghe_sp: ['牌差/少弃牌'],
    yangyan: ['条件视为【闪】', '牌差/拆牌'],
    chengui: ['牌差/拆牌', '牌差/偷牌', '给牌'],
    qinlang: ['菜刀/多刀'],
    pengyang: ['额外摸牌'],
    zhonghui_zu: ['防御/团队保护', '牌差/爆发式牌差'],
    zhugezhan: ['防御/肉盾'],
    lvmeng_jie: ['牌差/破坏手牌'],
    wangji: ['额外摸牌'],
    wangji_jie: ['额外摸牌'],
    sunquan_jing: ['额外摸牌'],
    wangguang_zu: ['额外摸牌'],
    caozhi_jie: ['牌差/少弃牌', '防御/团队保护'],
    xujing: ['牌差/需牌'],
    zhongyao_zu: ['任意基本牌', '任意锦囊牌'],
    simayi_shen: ['控制/限制出牌', '额外摸牌', '收割残血'],
    dongzhuo_xing: ['额外摸牌', '直伤/决斗', '菜刀/多刀', '3血无防'],
    kanze: ['给牌', '防御/团队保护'],
    zhenghun: ['直伤/技能直伤', '额外摸牌'],
    gongsunyuan: ['卖血'],
    zhanghuyuechen: ['牌差/偷牌'],
    jiangwei_jie: ['牌堆顶'],
    haozhao: ['补牌'],
    zhangliao_shan: ['牌差/偷牌'],
    zhuran_jie: ['牌差/拆牌', '牌差/偷牌'],
    sunxiu_jie: ['菜刀/加伤', '额外摸牌'],
    jiangqin: ['牌差/偷牌'],
    jianyong: ['牌差/破坏手牌'],
    quhuang: ['牌差/破坏手牌'],
    huangfusong: ['控制/限制出牌'],
    dongbai: ['控制/影响手牌'],
    gaoding: ['直伤/技能直伤'],
    sunziliufang: ['额外摸牌'],
    liuzan: ['直伤/技能直伤'],
    gongsunyuan_jie: ['卖血'],
}

function fnv1a(text: string): string {
    let hash = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return hash.toString(16).padStart(8, '0')
}

const generalIds = new Set(GENERALS.map((g) => g.id))
const ids = GENERAL_ARCHETYPE_LIST.map(([id]) => id)

check('流派表条数 424', GENERAL_ARCHETYPE_LIST.length === 424, GENERAL_ARCHETYPE_LIST.length)
check('武将 id 不重复', new Set(ids).size === ids.length)

const unknown = ids.filter((id) => !generalIds.has(id))
check('流派表里的 id 都存在于 generals.ts', unknown.length === 0, unknown)

const badCategory = GENERAL_ARCHETYPE_LIST.filter(([, cat]) => !(cat in EXPECTED))
check('大类都在约定范围内', badCategory.length === 0, badCategory)

const badSub = GENERAL_ARCHETYPE_LIST.filter(([, cat, sub]) => {
    const declared = ARCHETYPE_CATEGORIES.find((c) => c.category === cat)
    return !declared || (sub !== '' && !declared.subs.includes(sub))
})
check('子流派都在 ARCHETYPE_CATEGORIES 中声明', badSub.length === 0, badSub)

for (const { category } of ARCHETYPE_CATEGORIES) {
    const got = generalsOfArchetype(category).length
    check(`${category} 人数 = ${EXPECTED[category]}`, got === EXPECTED[category], got)
}

check(
    'archetypeOf 与列表一致',
    ids.every((id) => archetypeOf(id) !== undefined),
)

// 全池覆盖：留牌倾向的类型基线按流派查表，漏一名就是「这名武将永远拿不到基线」
const uncoveredNow = [...generalIds].filter((id) => archetypeOf(id) === undefined)
check('generals.ts 的每名武将都有流派登记', uncoveredNow.length === 0, uncoveredNow)

// ── 主分类快照 ──
const primaryText = GENERAL_ARCHETYPE_LIST.map(([id, cat, sub]) => `${id}|${cat}|${sub}`).join('\n')
const primaryFingerprint = fnv1a(primaryText)
check(
    `主分类指纹不变（${GENERAL_ARCHETYPE_LIST.length} 条的 id / 顺序 / 大类 / 子流派）`,
    primaryFingerprint === PRIMARY_FINGERPRINT,
    primaryFingerprint,
)

// ── 副标签 ──
const declaredTags = new Set<string>()
for (const { category, subs } of ARCHETYPE_CATEGORIES) {
    declaredTags.add(category)
    for (const sub of subs) declaredTags.add(`${category}/${sub}`)
}
for (const def of ARCHETYPE_EXTRA_TAGS) declaredTags.add(def.tag)

const taggedRows = GENERAL_ARCHETYPE_LIST.filter(([, , , tags]) => (tags?.length ?? 0) > 0)
const tagValues = taggedRows.flatMap(([, , , tags]) => tags ?? [])

const undeclared = tagValues.filter((tag) => !declaredTags.has(tag))
check('副标签都在 ARCHETYPE_CATEGORIES / ARCHETYPE_EXTRA_TAGS 中声明', undeclared.length === 0, undeclared)

const dupTags = taggedRows.filter(([, , , tags]) => new Set(tags).size !== (tags?.length ?? 0))
check('同一武将的副标签不重复', dupTags.length === 0, dupTags.map(([id]) => id))

/** 有子流派的大类：副标签必须写到子流派，不能只写大类 */
const subdivided = new Set(
    ARCHETYPE_CATEGORIES.filter(({ subs }) => subs.length > 0).map(({ category }) => category as string),
)
const bareTags = taggedRows.filter(([, , , tags]) => (tags ?? []).some((tag) => subdivided.has(tag)))
check('副标签不写裸大类（特殊 / 回复 除外）', bareTags.length === 0, bareTags.map(([id]) => id))

const clashTags = taggedRows.filter(([, cat, sub, tags]) =>
    (tags ?? []).some((tag) => tag === cat || (sub !== '' && tag === `${cat}/${sub}`)),
)
check('副标签不与主分类重复', clashTags.length === 0, clashTags.map(([id]) => id))

check(
    `登记副标签的武将 = ${EXPECTED_TAGS.generals}`,
    taggedRows.length === EXPECTED_TAGS.generals,
    taggedRows.length,
)
check(`副标签总数 = ${EXPECTED_TAGS.tags}`, tagValues.length === EXPECTED_TAGS.tags, tagValues.length)

/**
 * §3.3 的条目按「主分类或副标签」判定：条目要求的档次如果已经成为该武将的主分类
 * （蒯良蒯越 / 黄权 的 `辅助/条件补牌`），台账就算已经登记，不必再重复写一条副标签。
 */
const missingRows = MISSING_TAGS.filter(([id, tags]) => {
    const arch = archetypeOf(id)
    const got = arch?.tags ?? []
    const satisfied = (tag: string) => got.includes(tag as ArchetypeTag)
        || (!!arch && (tag === arch.category || (arch.sub !== '' && tag === `${arch.category}/${arch.sub}`)))
    return !tags.every(satisfied)
})
check(
    `校验报告 §3.3 的 ${MISSING_TAGS.length} 条缺失已处置`,
    MISSING_TAGS.length === 29 && missingRows.length === 0,
    missingRows.map(([id]) => id),
)

const registeredKeys = taggedRows.flatMap(([id, , , tags]) => (tags ?? []).map((tag) => `${id}:${tag}`))

const extraMismatch = Object.entries(EXPECTED_EXTRA)
    .filter(([id, want]) => {
        const got = archetypeOf(id)?.tags ?? []
        return JSON.stringify([...got].sort()) !== JSON.stringify([...want].sort())
    })
    .map(([id]) => id)
check(
    `副标签逐人符合校正后口径（${Object.keys(EXPECTED_EXTRA).length} 名）`,
    extraMismatch.length === 0,
    extraMismatch,
)

const strayTags = taggedRows.filter(([id]) => !(id in EXPECTED_EXTRA))
check('没有口径外的副标签登记', strayTags.length === 0, strayTags.map(([id]) => id))

check(
    'generalsWithTag 与列表一致',
    registeredKeys.every((key) => {
        const [id, tag] = key.split(':')
        return generalsWithTag(tag as ArchetypeTag).includes(id)
    }),
)

check(
    'archetypeOf 的副标签与列表一致',
    GENERAL_ARCHETYPE_LIST.every(
        ([id, , , tags]) => JSON.stringify(archetypeOf(id)?.tags) === JSON.stringify(tags ?? []),
    ),
)

const uncovered = [...generalIds].filter((id) => archetypeOf(id) === undefined)
console.log(`\n副标签覆盖 ${taggedRows.length} 名武将 / ${tagValues.length} 个标签`)
console.log(`未纳入分类的武将：${uncovered.length} 名（如需归类，在对应流派下补一行）`)

finishChecks('武将流派检查')





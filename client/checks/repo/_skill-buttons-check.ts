/**
 * 技能按钮表检查：`skill-buttons.ts` 的登记表 + `GamePage.css` 的按钮盒子。
 *
 * 背景（种子 1798779873）：许劭的【评荐】在出牌阶段完全不进按钮表，界面上只能看到一个
 * 只读技能标签——点不动、也没有任何报错。它的另外两个时机（结束阶段 / 受到伤害后）由引擎
 * 主动推询问，只有「出牌阶段」这一条必须靠按钮发起，于是这个漏登记就等于该技能少一个用法。
 *
 * 这类错 tsc 看不见（表是 `Record<string, string[]>`，少一个 key 完全合法），
 * 构建也通过，只有玩到那个武将、那个阶段才暴露。所以在这里钉三条：
 *
 * 1. 登记表里的每个技能 id 必须真的在 `generals.ts` 里有定义（防写错名字）；
 * 2. 时机型主动技必须有按钮（下表 `MUST_HAVE_BUTTON`，逐个武将点名）；
 * 3. 技能按钮必须是「同尺寸盒子」：`.view-skills .btn` 定高 + 单行，否则名字带次数后缀的
 *    那个技能会折行把自己撑高一倍，看起来就比旁边的技能大。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'
import { readGamePageCss } from './_page-css'
import { BasicCardName, CardCategory, CardSuit } from 'sgsoffline-shared'
import { ACTIVE_SKILL_IDS, ACTIVE_SKILLS_FOR, EXTRA_SKILL_ACTIONS, panelSkillDefsOf } from '../../src/pages/game/skill-buttons'
import { skillAnnotationOf } from '../../src/pages/game/skill-annotations'
import { getGeneralById, skillBaseId } from '../../src/engine/generals'

const root = process.cwd()
const read = (...parts: string[]) => readFileSync(join(root, 'src', ...parts), 'utf8')

const buttonsText = read('pages', 'game', 'skill-buttons.ts')
const generalsText = read('engine', 'generals.ts')
const pageCss = readGamePageCss()

/**
 * 引擎只在出牌阶段经 `useSkill` 接受的主动技：没有按钮 = 这个技能少一个时机。
 * （结束阶段 / 受伤等时机由引擎推询问，不在此列。）
 */
const MUST_HAVE_BUTTON: Array<[string, string]> = [
    ['xushao', 'xushao_pingjian'],      // 评荐（许劭）
    ['xushao_jie', 'xushao_jie_pingjian'], // 评鉴（界许劭）
    // 种子 3280522102 举一反三：这些技能在 skill-use.ts 里都有直接入口（点一下就能发动），
    // 但按钮表长期漏登记，玩家只能看到只读技能标签。逐条补登记后在此钉住防回归。
    ['ganning_jie', 'ganning_jie_qixi'],   // 奇袭（界甘宁，原表误指基础界面的 ganning_qixi）
    // 界黄盖【苦肉】已改为「出牌阶段开始时」的触发技，不再需要出牌阶段按钮
    ['lusu_jie', 'lusu_jie_dimeng'],       // 缔盟（界鲁肃，需两名其他角色）
    ['ganning_shen', 'ganning_shen_poxi'], // 魄袭（神甘宁）
    ['jianyong', 'jianyong_qiaoshuo'],     // 巧说（界简雍）
    ['liyan', 'liyan_duliang'],            // 督粮（李严）
    ['yangyan', 'yangyan_xuanbei'],        // 选备（杨艳）
    ['feiyi', 'feiyi_yanru'],              // 晏如（费祎）
    ['sunquan_sp', 'sunquan_sp_zhiheng'],  // 制衡（SP孙权）
    ['lvmeng_sp', 'lvmeng_sp_jiejiang'],   // 揭江（SP吕蒙）
    ['dongbai', 'dongbai_lianzhu'],        // 连诛（董白）
    ['liuzhang_mou', 'liuzhang_mou_renshan'], // 仁善（刘璋-谋）
    ['feishi', 'feishi_anzuo'],            // 按祚（费诗）
    ['xumu', 'xumu_xiaohuang'],            // 嚣獚（徐母）
    ['xumu', 'tiaoxin'],                   // ☆挑衅（徐母）
    ['xumu', 'xumu_yanjiao'],              // ☆严教（徐母）
    ['zhangni', 'zhangni_juanwang'],       // 捐往（张倪）
    ['malun', 'malun_bianmei'],            // 辩眉（马伦）
    ['chengji', 'chengji_tousui'],         // 透髓（程畿）
    ['xiangchong', 'xiangchong_weilv'],    // 维律（向宠）
    ['huban', 'huban_huiyun'],             // 晖云（胡班）
    ['wukuang', 'wukuang_lianzhu'],        // 联诛（吴匡）
    // 第二批：受标记/装备/次数限制的点击型主动技（首步由引擎推询问，按钮必须能点开）
    ['lvbu_shen', 'lvbu_shen_wuqian'],     // 无前（神吕布）
    ['lvbu_shen', 'lvbu_shen_shenfen'],    // 神愤（神吕布）
    ['zhongyan_zu', 'zhongyan_zu_guangu'], // 观骨（族钟琰）
    ['liuzan', 'liuzan_liji'],             // 力激（留赞）
    ['lukang_shan', 'lukang_shan_zhuwei'], // 筑围（陆抗-山）
    ['lukang_shan', 'lukang_shan_kuangjian'], // 匡谏（陆抗-山）
    ['menghuo_mou', 'menghuo_mou_zaili'],  // 再砺（谋孟获）
    ['menghuo', 'menghuo_manwang'],        // 蛮王（孟获）
    ['huangzhong_shan', 'huangzhong_shan_cuifeng'], // 摧锋（黄忠-山）
    ['huangzhong_shan', 'huangzhong_shan_dennan'],  // 登难（黄忠-山）
    ['zhanghe_shan', 'zhanghe_shan_xianzhu'],       // 先著（闪张郃，魏势力形态）
    // 第三批：有过引擎入口、界面上完全没有发起处（只能靠这个按钮）
    ['changxi', 'changxi_fance'],                   // 反侧（昌豨）
    ['malun', 'malun_yingying'],                    // 营盈（马伦）
    ['gaoding', 'gaoding_pantan'],                  // 叛探（高定）
    ['caoxing', 'caoxing_liushi'],                  // 流矢（曹性）
    ['ruanyu', 'ruanyu_miaoxian'],                  // 妙弦②（阮瑀）
    ['huoyi', 'huoyi_jifeng'],                      // 继锋（霍弋，锁定转化技也需可点按钮）
    // 第四批：全量核对乱斗池出牌阶段主动技，补齐长期漏登记的按钮
    ['wangchang_zu', 'wangchang_zu_kaiji'],
    ['zhongyao_sp', 'zhongyao_sp_huomo'],
    ['liuyong', 'liuyong_zhuning'],
    ['heqi_shi', 'heqi_shi_shanxi'],
    ['xunxu', 'xunxu_boqia'],
    ['xuelingyun_sp', 'xuelingyun_sp_qiaozhi'],
    ['zhugeguo_zu', 'zhugeguo_zu_fuyao'],
    ['zhangrang', 'zhangrang_taoluan'],
    ['liuyan', 'liuyan_tongjue'],
    ['linglie', 'linglie_shouhu'],
    ['zhangfei_sp', 'zhangfei_sp_xushi'],
    ['wangmingshan_zu', 'wangmingshan_zu_shengmo'],
    ['yanliang_xing', 'yanliang_xing_xiaojue'],
    ['zhuzhi_sp', 'zhuzhi_sp_anguo'],
    ['zhangrang_xing', 'zhangrang_xing_lingse'],
    ['duyu_sp', 'duyu_sp_jianguo'],
    ['sunshangxiang_xing', 'sunshangxiang_xing_guiji'],
    ['simazhao', 'simazhao_qiantun'],
    ['simazhao', 'simazhao_weisi'],
    ['zhugejin_mou', 'zhugejin_mou_taozhou'],
    ['renwan', 'renwan_juanji'],
    ['panghong', 'panghong_pingzhi'],
    ['caofang', 'caofang_zhaotu'],
    ['caofang', 'caofang_jingju'],
    ['gongsundu', 'gongsundu_anliao'],
    ['xuncan_zu', 'xuncan_zu_fushen'],
    ['caojie_jie', 'caojie_jie_huimin'],
    ['chentai', 'chentai_jiuxian'],
    ['zhangchangpu', 'zhangchangpu_yanjiao'],
    ['liulanzhi', 'liulanzhi_xiangfu'],
    ['huojun', 'huojun_jieyu'],                     // 竭御（霍峻，锁定转化技）
    ['wolong_jie', 'wolong_jie_huoji'],             // 火计（界卧龙诸葛）
]

const activeBlock = buttonsText.slice(
    buttonsText.indexOf('export const ACTIVE_SKILL_IDS'),
    buttonsText.indexOf('export const EXTRA_SKILL_ACTIONS'),
)
const extraBlock = buttonsText.slice(buttonsText.indexOf('export const EXTRA_SKILL_ACTIONS'))
const registered = [...activeBlock.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
// 附加动作（国色·拆乐、矫诏·修改一/二）没有 generals.ts 定义，只在 EXTRA_SKILL_ACTIONS 里写全
const virtualRegistered = new Set([...extraBlock.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]))

const unknown = registered
    .filter((id) => !virtualRegistered.has(id) && !generalsText.includes(`id: '${id}'`))
check(
    '按钮表登记的技能 id 都在 generals.ts 有定义',
    unknown.length === 0,
    `找不到定义：${unknown.join('、')}（多半是改名后表里没跟着改）`
)

const missing = MUST_HAVE_BUTTON
    .filter(([generalId, skillId]) => {
        const entry = new RegExp(`${generalId}:\\s*\\[([^\\]]*)\\]`).exec(activeBlock)
        return !entry || !entry[1].includes(`'${skillId}'`)
    })
    .map(([generalId, skillId]) => `${generalId}/${skillId}`)
check(
    '时机型主动技都有出牌阶段按钮',
    missing.length === 0,
    `缺按钮（玩家会看到技能却点不动）：${missing.join('、')}`
)

// 技能按钮盒子：定高 + 单行。少了这两条，带「·1/1」后缀的按钮会折行撑高。
const boxRule = /\.view-skills \.btn \{([\s\S]*?)\}/.exec(pageCss)?.[1] ?? ''
check(
    '技能按钮同尺寸（定高 + 单行不折行）',
    /height:\s*24px/.test(boxRule) && /white-space:\s*nowrap/.test(boxRule),
    '.view-skills .btn 缺少 height:24px 或 white-space:nowrap'
)

// 被授予的技能（评荐 / 评鉴 / 新生）也要进按钮栏：只认 type=ACTIVE 会漏掉
// 「type 是限定/被动、trigger 却是 ACTIVE」的那一批（乱武、陷阵、绝进…），
// 玩家拿到手看不到按钮，只能眼看着时机过去。
check(
    '被授予的技能按「type=ACTIVE 或 trigger=ACTIVE」进按钮栏',
    /def\.type === SkillType\.ACTIVE \|\| def\.trigger === SkillTrigger\.ACTIVE/.test(buttonsText),
    '`acquiredSkillDefs` 只判 type 时，评荐授予的限定技/被动型主动技不会出按钮'
)

// 变体武将（_jie / _jing）的按钮 id 必须是该武将自己的变体形态技能 id：
// 登记同名的基础 id 会让界面把变体技能再当只读标签画一遍（出现两个同名技能），
// 还容易走进基础技能的界面分支（界苦肉就是被「点了直接结算」吞掉弃牌步骤、装备区点不动）。
const wrongVariantForm: string[] = []
for (const [generalId, ids] of Object.entries(ACTIVE_SKILL_IDS)) {
    const def = getGeneralById(generalId)
    if (!def) continue
    const own = new Set(def.skills.map((s) => s.id))
    for (const id of ids) {
        if (own.has(id)) continue
        const counterpart = def.skills.find((s) => skillBaseId(s.id) === skillBaseId(id))
        if (counterpart) wrongVariantForm.push(`${generalId}: 登记 ${id}，应为 ${counterpart.id}`)
    }
}
check(
    '变体武将的主动技按钮登记变体形态 id（不写同名基础 id）',
    wrongVariantForm.length === 0,
    wrongVariantForm.join('；')
)

// 同一武将的按钮与只读标签不能同名（界黄盖右下角出现两个「苦肉」就是这个症状）
const sameNameButtonAndTag: string[] = []
for (const generalId of Object.keys(ACTIVE_SKILL_IDS)) {
    if (!getGeneralById(generalId)) continue
    const buttonNames = new Set(ACTIVE_SKILLS_FOR(generalId).map((s) => s.name))
    const tags = panelSkillDefsOf({ generalId, acquiredSkills: [], lostSkills: [], equip: {} } as any)
    for (const t of tags) if (buttonNames.has(t.name)) sameNameButtonAndTag.push(`${generalId}: ${t.name}`)
}
check(
    '技能区不出现同名按钮与标签（按钮 + 只读标签各画一遍）',
    sameNameButtonAndTag.length === 0,
    sameNameButtonAndTag.join('；')
)

// 同一武将的主动技按钮不能重复（同 id 或同名）：界貂蝉右下角出现两个「离魂」就是这个症状——
// ACTIVE_SKILL_IDS 与 EXTRA_SKILL_ACTIONS 同时登记了同一个 id，而 ACTIVE_SKILLS_FOR 直接拼接两份表。
const dupButtons: string[] = []
const allButtonGenerals = new Set([...Object.keys(ACTIVE_SKILL_IDS), ...Object.keys(EXTRA_SKILL_ACTIONS)])
for (const generalId of allButtonGenerals) {
    if (!getGeneralById(generalId)) continue
    const list = ACTIVE_SKILLS_FOR(generalId)
    const idCount = new Map<string, number>()
    const nameCount = new Map<string, number>()
    for (const s of list) {
        idCount.set(s.id, (idCount.get(s.id) ?? 0) + 1)
        nameCount.set(s.name, (nameCount.get(s.name) ?? 0) + 1)
    }
    for (const [id, n] of idCount) if (n > 1) dupButtons.push(`${generalId}: ${id} ×${n}`)
    for (const [name, n] of nameCount) if (n > 1) dupButtons.push(`${generalId}: 同名「${name}」×${n}`)
}
check(
    '同一武将的主动技按钮不重复（同 id / 同名）',
    dupButtons.length === 0,
    `重复按钮（多半是 ACTIVE_SKILL_IDS 与 EXTRA_SKILL_ACTIONS 各登记了一遍）：${dupButtons.join('；')}`
)

// 技能标注：把「已经用过哪些花色 / 类别」贴在技能上，供玩家参考
{
    const g = (extra: Record<string, unknown>) => extra as any
    const dianzhan = skillAnnotationOf('xuncai_zu_dianzhan', g({ dianzhanSuits: [CardSuit.CLUB, CardSuit.HEART] }))
    check('技能标注：点盏显示本轮已用花色（按 ♠♥♣♦ 排序）',
        dianzhan?.short === '♥♣' && !!dianzhan.full.includes('本轮已使用过的花色'), `short=${dianzhan?.short}`)
    check('技能标注：点盏尚未用过花色时不显示占位标注',
        skillAnnotationOf('xuncai_zu_dianzhan', g({ dianzhanSuits: [] })) === undefined,
        '空数组仍有标注')
    const sankuang = skillAnnotationOf('xunchen_zu_sankuang',
        g({ sankuangCategories: [CardCategory.EQUIPMENT, CardCategory.BASIC] }))
    check('技能标注：三恇显示本轮已用类别',
        sankuang?.short === '基·装' && !!sankuang.full.includes('基本牌') && !!sankuang.full.includes('装备牌'),
        `short=${sankuang?.short}`)
    const fenjian = skillAnnotationOf('chentai_zu_fenjian', g({ fenjianUsed: ['gt', 'lt'] }))
    check('技能标注：奋剑显示本阶段已用比较项',
        fenjian?.short === '＜·＞' && !!fenjian.full.includes('小于你') && !!fenjian.full.includes('大于你'),
        `short=${fenjian?.short}`)
    const xianzhu = skillAnnotationOf('zhanghe_shan_xianzhu', g({ xianzhuCategories: [CardCategory.TRICK] }))
    check('技能标注：先著显示本阶段已用牌型',
        xianzhu?.short === '锦' && !!xianzhu.full.includes('锦囊牌'), `short=${xianzhu?.short}`)
    const zhendan = skillAnnotationOf('zhaoyun_shan_zhendan',
        g({ basicUsedThisRound: [BasicCardName.PEACH, BasicCardName.ATTACK] }))
    check('技能标注：镇胆显示本轮已用基本牌',
        zhendan?.short === '桃·杀' && !!zhendan.full.includes('桃'), `short=${zhendan?.short}`)
    const gezhi = skillAnnotationOf('chenqun_zu_gezhi',
        g({ gezhiLockCategories: [CardCategory.BASIC, CardCategory.TRICK] }))
    check('技能标注：革制显示本回合只能使用的类别',
        gezhi?.short === '限基·锦' && !!gezhi.full.includes('只能使用'), `short=${gezhi?.short}`)

    // 扩展：限次 / 已用花色 / 已用类别类技能
    const shicai = skillAnnotationOf('xuyou_shicai',
        g({ usedCardCategories: [CardCategory.TRICK, CardCategory.BASIC] }))
    check('技能标注：恃才显示本回合已用牌的类别',
        shicai?.short === '基·锦' && !!shicai.full.includes('恃才'), `short=${shicai?.short}`)
    const dingpan = skillAnnotationOf('buzhi_dingpan', g({ usedCardCategories: [CardCategory.BASIC, CardCategory.EQUIPMENT] }))
    check('技能标注：定叛显示本回合可发动次数',
        dingpan?.short === '2次' && !!dingpan.full.includes('可发动 2 次'), `short=${dingpan?.short}`)
    const taoluan = skillAnnotationOf('zhangrang_taoluan',
        g({ taoluanNames: ['attack'], taoluanSuitsThisTurn: [CardSuit.HEART] }))
    check('技能标注：滔乱显示本回合已用花色（悬停列出已声明牌名）',
        taoluan?.short === '♥' && !!taoluan.full.includes('杀'), `short=${taoluan?.short}`)
    const shixi = skillAnnotationOf('luyusheng_zu_shixi',
        g({ shixiRecords: [{ suit: CardSuit.HEART, name: 'draw_two' }] }))
    check('技能标注：拾昔显示已记录花色与牌名',
        shixi?.short === '♥' && !!shixi.full.includes('无中生有'), `short=${shixi?.short}`)
    const mingdian = skillAnnotationOf('chenqun_zu_mingdian',
        g({ mingdianNamesThisRound: ['attack', 'dodge'] }))
    check('技能标注：明典显示本轮已重铸牌名',
        mingdian?.short === '杀·闪' && !!mingdian.full.includes('每轮每个牌名限一次'), `short=${mingdian?.short}`)
    const zunjian = skillAnnotationOf('zhugejin_xing_zunjian', g({ zunjianSuitsThisPhase: [CardSuit.CLUB] }))
    check('技能标注：尊谏显示本阶段已用花色',
        zunjian?.short === '♣' && !!zunjian.full.includes('每种花色限一次'), `short=${zunjian?.short}`)
    const jianzhuan = skillAnnotationOf('caoshuang_mou_jianzhuan',
        g({ jianzhuanUsedOptions: [3, 1], jianzhuanRemovedOptions: [4] }))
    check('技能标注：渐专显示本阶段已用与剩余选项',
        jianzhuan?.short === '已1·3' && !!jianzhuan.full.includes('剩余可选项：2'), `short=${jianzhuan?.short}`)
    const danshou = skillAnnotationOf('zhuran_danshou', g({ danshouItems: [4, 2] }))
    check('技能标注：胆守显示本阶段已执行选项',
        danshou?.short === '已2·4' && !!danshou.full.includes('各摸两张牌'), `short=${danshou?.short}`)
    const zhongyun = skillAnnotationOf('weiguan_zhongyun', g({ zhongyunHpUsed: true, zhongyunHandUsed: true }))
    check('技能标注：忠允显示本回合已触发项',
        zhongyun?.short === '已体·手' && !!zhongyun.full.includes('每回合每项限一次'), `short=${zhongyun?.short}`)
    const jixiang = skillAnnotationOf('zhenji_shan_jixiang', g({ jixiangNamesThisTurn: ['peach'] }))
    check('技能标注：济乡显示本回合已用牌名',
        jixiang?.short === '桃' && !!jixiang.full.includes('回合内每种牌名限一次'), `short=${jixiang?.short}`)
    const yuanlv = skillAnnotationOf('zhugeliang_shi_yuanlv', g({ yuanlvNamesThisRound: ['draw_two'] }))
    check('技能标注：远虑显示本轮已获得牌名',
        yuanlv?.short === '无中生有' && !!yuanlv.full.includes('每轮每种牌名限一次'), `short=${yuanlv?.short}`)
    const shiji = skillAnnotationOf('zhoubuyi_shiji', g({ shijiNamesThisRound: ['duel'] }))
    check('技能标注：十计显示本轮已声明牌名',
        shiji?.short === '决斗' && !!shiji.full.includes('每轮每种牌名限一次'), `short=${shiji?.short}`)
    const xiangfu = skillAnnotationOf('liulanzhi_xiangfu', g({ xiangfuUsedThisTurn: [4, 2] }))
    check('技能标注：相赴显示本回合已发动项',
        xiangfu?.short === '已酒·桃' && !!xiangfu.full.includes('每回合每项限一次'), `short=${xiangfu?.short}`)
    const jianlou = skillAnnotationOf('wangjun_shan_jianlou',
        g({ jianlouSubtypesThisTurn: ['plus_horse', 'weapon'] }))
    check('技能标注：舰楼显示本回合已获得装备副类别',
        jianlou?.short === '获武·+1' && !!jianlou.full.includes('每回合每个副类别限一次'), `short=${jianlou?.short}`)
    const bixin = skillAnnotationOf('zhangzhi_bixin', g({ bixinDeclaredCounts: { [CardCategory.TRICK]: 1 }, bixinStage: 0 }))
    check('技能标注：笔心显示整局已声明次数',
        bixin?.short === '锦1' && !!bixin.full.includes('每种类别限声明1次'), `short=${bixin?.short}`)
}

finishChecks('技能按钮表检查')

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
import { ACTIVE_SKILL_IDS, ACTIVE_SKILLS_FOR, panelSkillDefsOf } from '../../src/pages/game/skill-buttons'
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
    // 界黄盖：原表指向基础 huanggai_kurou，点按钮走「直接结算」通道、跳过弃牌步骤必报错，
    // 装备区也进不了可选状态，界面还会同时渲染两个「苦肉」
    ['huanggai_jie', 'huanggai_jie_kurou'], // 苦肉（界黄盖）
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
    ['feishi', 'feishi_zanhe'],            // 攒和（费诗）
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

finishChecks('技能按钮表检查')

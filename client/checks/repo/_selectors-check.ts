/**
 * 牌桌派生值检查：`pages/game/selectors.ts` 里「哪些牌在什么情境下能点」的规则。
 *
 * 这些规则原来内联在手牌区 JSX 里，读的人要翻一遍结算才知道「这张装备为什么点不动」。
 * 搬到纯函数之后就能在这里钉住——它们全是「改一行表项 / 少一个 case 分支就静默失效、
 * 构建与 tsc 都不报错」的类型：
 *
 * 1. 引兵（祖茂）的牌面原文是「将任意张**非基本牌**置于武将牌上」，装备区的非基本牌
 *    （武器、防具、两马）同样在范围里；引擎侧 `findCardInHandOrEquip` 早就接受装备区，
 *    只有前端这张表没登记，按钮能点、装备区不展开，等于没法选。
 * 2. 同一条技能有两个入口：出牌阶段点技能按钮（`activeSkillId`），以及出牌阶段结束时
 *    引擎二次询问（`SKILL_PICK_CARD`）。两个入口都要放装备区，漏一个就只在某条路径上坏。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CardCategory, CardSuit, EquipSlot, ResponseType, type GeneralClientView } from 'sgsoffline-shared'
import { card, check, finishChecks } from '../harness'
import { readGamePageCss } from './_page-css'
import {
    activeSkillCardFilterOf, activeSkillTargetFilterOf,
    arrangeHandCards, equipSelectFilterOf, fireAttackDiscardSuitOf, handCardConversionOf, handCardMetricsOf, handConvertibleFilterOf,
    handSelectionLimitOf, nextHandSortMode,
} from '../../src/pages/game/selectors'

const root = process.cwd()
const read = (...parts: string[]) => readFileSync(join(root, 'src', ...parts), 'utf8')

// ── 引兵：两条入口都要能点装备区的非基本牌 ──────────────────────────
const weapon = card('yb-w', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
const armor = card('yb-a', 'eight_trigrams', CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
const slash = card('yb-s', 'slash', CardSuit.SPADE, 7, CardCategory.BASIC)

const byActiveSkill = equipSelectFilterOf({
    activeSkillId: 'zumao_yinbing',
    isResponding: false,
    pendingResponse: null,
    responders: [],
})
check(
    '引兵（点技能按钮）：装备区的非基本牌可选',
    !!byActiveSkill && byActiveSkill(weapon) && byActiveSkill(armor) && !byActiveSkill(slash),
    '`EQUIP_SKILL_FILTER.zumao_yinbing` 缺失或过滤条件写错：装备区不展开，引兵只能从手牌选'
)

const endPhaseAsk = {
    type: ResponseType.SKILL_PICK_CARD,
    targetGeneralIndex: 0,
    context: { skillId: 'zumao_yinbing', mode: 'pile', candidateCardIds: ['yb-w', 'yb-a'] },
} as any
const byPickAsk = equipSelectFilterOf({
    activeSkillId: null,
    isResponding: true,
    pendingResponse: endPhaseAsk,
    responders: [{ generalId: 'zumao' }] as any,
})
check(
    '引兵（出牌阶段结束时的二次询问）：装备区的非基本牌同样可选',
    !!byPickAsk && byPickAsk(weapon) && byPickAsk(armor) && !byPickAsk(slash),
    '`equipSelectFilterOf` 的 SKILL_PICK_CARD 分支没认 skillId=zumao_yinbing：第二条入口只能选手牌'
)

const otherAsk = {
    type: ResponseType.SKILL_PICK_CARD,
    targetGeneralIndex: 0,
    context: { skillId: 'xuyou_chenglue', count: 2 },
} as any
check(
    '成略等其它选牌询问：装备区不展开（引兵的登记不能外溢）',
    equipSelectFilterOf({
        activeSkillId: null,
        isResponding: true,
        pendingResponse: otherAsk,
        responders: [{ generalId: 'xuyou' }] as any,
    }) === null,
    'SKILL_PICK_CARD 分支被写成了「一律放行」，会让所有弃牌类询问都能点装备'
)

// ── 主动技的装备区取牌表：与引擎 handleUseSkillImpl 的收牌范围一一对应 ──
const treasure = card('yb-t', 'muniu_liuma', CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT)
const weaponEq = { ...weapon, equipSlot: EquipSlot.WEAPON }
const armorEq = { ...armor, equipSlot: EquipSlot.ARMOR }
const blackEquip = { ...armor, suit: CardSuit.CLUB }
const diamondEquip = { ...armor, suit: CardSuit.DIAMOND }
const activeEquipFilter = (activeSkillId: string) => equipSelectFilterOf({
    activeSkillId,
    isResponding: false,
    pendingResponse: null,
    responders: [],
})

// 慎行（界顾雍）：文本「弃置两张牌」——引擎 removeCardFromHandOrEquip 收装备区，前端必须能点
check(
    '慎行（标/界）：装备区的任意牌可选，且能一次选两张',
    ['guyong_shenxing', 'guyong_jie_shenxing'].every((id) => {
        const f = activeEquipFilter(id)
        return !!f && f(weapon) && f(armor) && f(treasure)
    }) && (() => {
        const limitOf = (activeSkillId: string) => handSelectionLimitOf({
            myPendingResponse: false, pendingResponse: null, isActionPhase: true,
            isDiscardPhase: false, isMyTurn: true, activeSkillId, discardNeed: 0,
        })
        return limitOf('guyong_shenxing') === 2 && limitOf('guyong_jie_shenxing') === 2
    })(),
    '慎行引擎按「两张牌」从手牌/装备区收牌：EQUIP_SKILL_FILTER 缺项或 SKILL_SELECT_LIMIT 不是 2，装备区仍然点不动'
)

const anyEquipActiveSkills = [
    'diaochan_lijian', 'diaochan_jie_lihun', 'sunquan_zhiheng', 'sunquan_jing_zhiheng',
    'simayi_shen_zhiheng', 'huanggai_kurou', 'jushou_jie_jianying',
    'equip_zhangba_spear', 'guyong_shenxing', 'guyong_jie_shenxing', 'sunshangxiang_jie_jieyin',
    'chenqun_pindi', 'chendeng_zhouxuan', 'chengji_tousui', 'guanyu_jie_yijue', 'handang_gongqi',
    'huanjie_jianli', 'huatuo_sp_miehai', 'jiangqin_shangyi', 'liufeng_qinling', 'liuzhang_mou_renshan',
    'lukai_xuanzhu', 'masu_sanyao', 'menghuo_sp_manwang', 'simayi_jing_jiaozhao',
    'simayi_jing_jiaozhao_mod1', 'wuban_zu_zhanding', 'zhanghe_shan_xianzhu', 'zhaoyun_shen_longhun',
    'zhaoyun_shi_zhenyi', 'zhugeshan_chizhen', 'zhurong_mou_renche', 'liuyao_yepo',
]
const missingAnyEquip = anyEquipActiveSkills.filter((id) => {
    const f = activeEquipFilter(id)
    return !f || !f(weapon) || !f(armor) || !f(treasure)
})
check(
    '可从手牌或装备区取任意牌的主动技都在装备区可选表里（含宝物栏）',
    missingAnyEquip.length === 0,
    `EQUIP_SKILL_FILTER 缺项或筛选过窄：${missingAnyEquip.join(', ')}`
)

// 花色 / 牌类有限制的技能：装备区只放行对应的牌
check(
    '奇袭 / 断粮 / 励行只放行黑色装备区的牌；国色 / 立牧只放行♦装备区的牌',
    ['ganning_qixi', 'xuhuang_duanliang', 'xuhuang_jie_duanliang', 'yujin_sp_lixing'].every((id) => {
        const f = activeEquipFilter(id)
        return !!f && f(blackEquip) && !f(diamondEquip)
    }) && ['daqiao_guose', 'daqiao_jie_guose', 'daqiao_jie_guose_discard', 'liuyan_limu'].every((id) => {
        const f = activeEquipFilter(id)
        return !!f && f(diamondEquip) && !f(blackEquip)
    }),
    '黑色 / ♦牌限定技能的装备区筛选条件写错或缺失'
)

check(
    '强袭（界典韦）只放行装备区的武器牌',
    (() => {
        const f = activeEquipFilter('dianwei_jie_qiangxi')
        return !!f && f(weaponEq) && !f(armorEq) && !f(treasure)
    })(),
    'dianwei_jie_qiangxi 的装备区筛选没有限定为武器槽：防具/马/宝物会亮起来却被引擎拒绝'
)

check(
    '手牌限定主动技（明策 / 界奇袭 / 蛮王）不会误放行装备区',
    ['chengong_mingce', 'ganning_jie_qixi', 'menghuo_manwang'].every((id) => activeEquipFilter(id) === null),
    '把手牌限定的技能也加进了 EQUIP_SKILL_FILTER，点装备后会被引擎以「手牌中找不到此牌」拒绝'
)

// 多选张数：新放行装备区的技能要能一次选齐多张（否则只能选第一张装备）
check(
    '装备区多选技能的选牌上限与引擎收牌张数一致',
    (() => {
        const limitOf = (activeSkillId: string) => handSelectionLimitOf({
            myPendingResponse: false, pendingResponse: null, isActionPhase: true,
            isDiscardPhase: false, isMyTurn: true, activeSkillId, discardNeed: 0,
        })
        return limitOf('masu_sanyao') === Infinity
            && limitOf('wuban_zu_zhanding') === Infinity
            && limitOf('menghuo_sp_manwang') === Infinity
            && limitOf('zhurong_mou_renche') === Infinity
            && limitOf('huatuo_sp_miehai') === 2
            && limitOf('zhaoyun_shen_longhun') === 2
            && limitOf('huanjie_jianli') === 2
            && limitOf('zhugeshan_chizhen') === 3
    })(),
    'SKILL_SELECT_LIMIT 缺项：散谣/斩钉/蛮王/刃掣/灭害/龙魂/谏立/驰阵选中装备区第一张后就点不了第二张'
)

// 多张手牌主动技：引擎按 data.cardIds 收多张，前端上限漏登记就只让选一张
check(
    '需要一次选多张手牌的主动技都在 SKILL_SELECT_LIMIT 里（长标/断发/飞军/集军/剑合/明典不限张数；卸尾/据守两张）',
    (() => {
        const limitOf = (activeSkillId: string) => handSelectionLimitOf({
            myPendingResponse: false, pendingResponse: null, isActionPhase: true,
            isDiscardPhase: false, isMyTurn: true, activeSkillId, discardNeed: 0,
        })
        return ['zhurong_changbiao', 'zhoufang_duanfa', 'wangping_feijun', 'shu_zhangliang_jijun', 'zhanghua_jianhe', 'chenqun_zu_mingdian']
            .every((id) => limitOf(id) === Infinity)
            && limitOf('guanhai_xiewan') === 2
            && limitOf('caoren_mou_jushou') === 2
    })(),
    'SKILL_SELECT_LIMIT 缺项：长标（界祝融）等「若干张/至少两张」主动技只能选一张，无法发动或张数不全'
)

// 可弃置/重铸装备区牌的主动技：装备区筛选表与选牌上限要配套
check(
    '飞军 / 集军 / 据守可从装备区选牌，且能一次选多张（含宝物栏）',
    ['wangping_feijun', 'shu_zhangliang_jijun', 'caoren_mou_jushou'].every((id) => {
        const f = activeEquipFilter(id)
        return !!f && f(weapon) && f(armor) && f(treasure)
    }),
    'EQUIP_SKILL_FILTER 缺项：飞军/集军/据守的装备区牌点不动'
)

// ── 响应/后续询问：按 candidateCardIds 是否含响应者装备区的牌决定是否放行 ──
const gaolanDiscardAsk = {
    type: ResponseType.SKILL_PICK_CARD,
    targetGeneralIndex: 0,
    context: {
        skillId: 'gaolan_jungong_discard', count: 2,
        candidateCardIds: ['yb-w', 'yb-t'],
    },
} as any
const gaolanFilter = equipSelectFilterOf({
    activeSkillId: null,
    isResponding: true,
    pendingResponse: gaolanDiscardAsk,
    responders: [{ generalId: 'gaolan', equip: { weapon, treasure } }] as any,
})
check(
    '峻攻弃牌：候选含装备区的牌时放行对应装备（含宝物），候选里的手牌仍走手牌区',
    !!gaolanFilter && gaolanFilter(weapon) && gaolanFilter(treasure)
        && !gaolanFilter(armor) && !gaolanFilter(slash),
    'SKILL_PICK_CARD 只认 allowEquip、不认 candidateCardIds：峻攻/绝围/诱阙/倨傲的装备区候选点不动'
)

const jueweiPickAsk = {
    type: ResponseType.SKILL_PICK_CARD,
    targetGeneralIndex: 0,
    context: { skillId: 'lujing_zu_juewei_pick', count: 1, candidateCardIds: ['yb-w'] },
} as any
const jueweiFilter = equipSelectFilterOf({
    activeSkillId: null,
    isResponding: true,
    pendingResponse: jueweiPickAsk,
    responders: [{ generalId: 'lujing_zu', equip: { weapon, armor } }] as any,
})
check(
    '绝围弃/重铸装备：候选只有装备区牌时同样按候选放行（不多放行未候选的槽位）',
    !!jueweiFilter && jueweiFilter(weapon) && !jueweiFilter(armor),
    '绝围的候选全是装备区牌但没有 allowEquip：不放行则整张装备栏点不动'
)

const handOnlyCandidateAsk = {
    type: ResponseType.SKILL_PICK_CARD,
    targetGeneralIndex: 0,
    context: { skillId: 'xuyou_chenglue', count: 2, candidateCardIds: ['yb-s'] },
} as any
check(
    '候选清单不含装备区牌时仍不展开装备栏（候选放行不能外溢）',
    equipSelectFilterOf({
        activeSkillId: null,
        isResponding: true,
        pendingResponse: handOnlyCandidateAsk,
        responders: [{ generalId: 'xuyou', equip: { weapon } }] as any,
    }) === null,
    'candidateCardIds 分支写成了「有候选就放行装备」，手牌询问也能点装备'
)

// 确认前选牌（cardSelectOnActivate）：候选清单里带了装备区的牌才放行装备栏（猝袭「弃置一张牌」、绝烈）
const cuxiConfirm = {
    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
    targetGeneralIndex: 0,
    context: { skillId: 'zhangliao_shen_cuxi', cardSelectOnActivate: true, candidateCardIds: ['yb-w', 'yb-s'] },
} as any
const cuxiFilter = equipSelectFilterOf({
    activeSkillId: null,
    isResponding: true,
    pendingResponse: cuxiConfirm,
    responders: [{ generalId: 'zhangliao_shen', equip: { weapon } }] as any,
})
check(
    '确认前选牌的候选含装备区牌时（猝袭），装备栏只放行候选里的装备牌',
    !!cuxiFilter && cuxiFilter(weapon) && !cuxiFilter(armor),
    'SKILL_ACTIVATE_CONFIRM 分支没按 cardSelectOnActivate 的候选放行装备区：弃置装备只能等二次询问'
)

// ── 勾玉与武将名同一排（布局契约）────────────────────────────────
const displayParts = read('pages', 'game', 'display-parts.tsx')
const guideSrc = read('pages/game/dock/respond/action-guide.tsx')
const confirmSrc = read('pages/game/dock/respond/respond-skill-activate-confirm.tsx')
const viewSrc = read('pages/game/view-card.tsx')
const pageCss = readGamePageCss()
const nameRowBlock = /<div className="general-name-row">([\s\S]*?)<\/div>/.exec(displayParts)?.[1] ?? ''
const nameRowCss = /\.general-name-row\s*\{([\s\S]*?)\}/.exec(pageCss)?.[1] ?? ''
const hpCornerBlock = /<div className="general-hp-corner">([\s\S]*?)<\/div>/.exec(displayParts)?.[1] ?? ''
const hpCornerCss = /\.general-hp-corner\s*\{([\s\S]*?)\}/.exec(pageCss)?.[1] ?? ''
check(
    '武将名与勾玉画在同一排（general-name-row 同时包住名字与 HpGems）',
    nameRowBlock.includes('general-name') && nameRowBlock.includes('<HpGems')
        && /display:\s*flex/.test(nameRowCss)
        && !nameRowBlock.includes('general-hand-count'),
    '名字与勾玉各自一行会白吃一张卡的高度；改布局请保持 general-name-row 同时包住两者'
)
check(
    '主视角座位卡（hideIdentity，无信息条）在立绘右下角显示体力（general-hp-corner 内含 HpGems）',
    /hideIdentity\s*&&\s*\(\s*<div className="general-hp-corner">/.test(displayParts)
        && hpCornerBlock.includes('<HpGems')
        && /position:\s*absolute/.test(hpCornerCss) && /right:/.test(hpCornerCss) && /bottom:/.test(hpCornerCss),
    '主视角座位卡没有名条，体力只有这一个落点；角标条件必须是 hideIdentity（只给这张卡），'
        + '改回 !hideIdentity 会变成所有座位卡都在立绘右下重复画一份勾玉'
)

// ── 座位角标按模式取字（统率才是「帅 / 锋」，其余模式分「暖 / 冷」）──
// 角标原来只有一个布尔 `showSeatRole`，它默认画「帅 / 锋」——那是统率三军的主帅/前锋身份。
// 斗地主与欢乐成双没有这层身份，只有阵营，卡片左上角写「帅」是拿错了词。
const gamePage = read('pages', 'GamePage.tsx')
check(
    '座位角标：斗地主写「地主 / 农民」，欢乐成双写「暖 / 冷」，4v4 写「暖 / 冷 + 座位号 + 主」，统率三军写「帅 / 锋」，爬塔不标',
    /rogueMode \? 'none'/.test(gamePage)
        && /isFour \? 'four'/.test(gamePage)
        && /isDdz \? 'ddz'/.test(gamePage)
        && /isPair \? 'faction'/.test(gamePage)
        && displayParts.includes("'faction'") && displayParts.includes('暖') && displayParts.includes('冷')
        && displayParts.includes("'four'")
        && displayParts.includes("'ddz'") && displayParts.includes('地主') && displayParts.includes('农民'),
    '`seatBadge` 必须按模式给 `role | faction | none | four | ddz`：统率三军 → role（帅/锋），欢乐成双 → faction（暖/冷），' +
    '斗地主 → ddz（地主/农民），4v4 → four，爬塔 → none'
)

// ── 已公开亮出的手牌：不上武将卡，改在卡左侧的卡牌简表里标记 ──────────
check(
    '已公开手牌不再画在武将卡上（卡内 general-known-hand 已删）',
    !displayParts.includes('general-known-hand') && !pageCss.includes('.general-known-hand'),
    '武将卡内再长出一条明牌行会把装备区顶掉；明牌统一由卡牌简表展示'
)
check(
    '明牌在手牌摞里翻到正面（.peek-revealed 用纸色正面 + 金边）',
    displayParts.includes('peek-revealed')
        && /\.peek-revealed\s*\{[\s\S]*?paper-50/.test(pageCss),
    '明置的牌画成和牌背一样的深色块，公开的和没公开的就分不开了'
)
check(
    '手牌摞绝对定位贴卡左侧，不改变座位间距',
    /<HandPeek/.test(displayParts) && /peek-absolute/.test(displayParts)
        && /\.hand-peek\.peek-absolute\s*\{[\s\S]*?position:\s*absolute/.test(pageCss),
    '把牌摞塞进行内布局会让整排座位往中间挤'
)

check(
    '卡旁只列明牌：不画牌背，手牌数仍由卡左的「手牌 N」头标读出',
    !displayParts.includes('peek-back') && displayParts.includes('peek-count')
        && /<HandPeek\s+cards=\{general\.revealedCards/.test(displayParts)
        && !/\.peek-back\s*\{/.test(pageCss) && /\.peek-count\s*\{/.test(pageCss)
        && /\.peek-stack\s*\{[\s\S]*?display:\s*grid/.test(pageCss),
    '牌背摞只能表达「有几张牌」、把卡左侧堆满还容易压进手牌区；'
        + '明牌摞只放公开亮出的牌（revealedCards），手牌数由卡左的 peek-count 头标单独读出'
)

check(
    '坞里的整句选项按钮按文字自适应（限宽 + 允许折行，不撑满一条）',
    /\.action-btns\.action-dock \.btn-skill\s*\{[\s\S]*?max-width:\s*min\(460px/.test(pageCss)
        && /\.action-btns\.action-dock \.btn-skill\s*\{[\s\S]*?white-space:\s*normal/.test(pageCss),
    '「令其交给你一张牌，然后其视为对你使用雷【杀】」这种整句选项，不限宽就一颗吃掉大半条坞'
)

check(
    '工具行定高不换行、坞按钮受控：手牌区高度不随按钮数量变化',
    /\.hand-tools\s*\{[\s\S]*?height:\s*34px/.test(pageCss)
        && /\.hand-tools \.action-btns\.action-dock \{[\s\S]*?flex-wrap:\s*nowrap/.test(pageCss)
        && /\.hand-tools \.action-btns\.action-dock \.btn\s*\{[\s\S]*?min-height:\s*32px/.test(pageCss),
    '坞按钮一旦回到 38px 高又允许换行，工具行会从一行涨到三行，把固定高度的底边带吃掉、手牌牌面被裁；' +
    '底边带加高一档后工具行定高 34px、按钮 32px'
)

check(
    '出牌阶段不再渲染「轮到你：② 点选目标 … → ③ 点『出牌』」这类动作说明',
    // 动作步骤是噪音：按钮本身就在那儿，一行步骤说明只会把工具行撑高
    !/轮到你了：② 点选目标/.test(guideSrc) && !/轮到你：③ 点「出牌」/.test(guideSrc),
    '出牌阶段又弹出「② 点选目标 → ③ 点出牌」的步骤说明：常规操作提示不必显示'
)

check(
    '「整理手牌（N）」按钮不折行（文案固定，宽度一紧就被拆成两行）',
    /\.hand-tools \.btn-tool\s*\{[\s\S]*?white-space:\s*nowrap/.test(pageCss),
    '工具行里的固定文案又被拆行了：「整理手 / 牌（7）」'
)

check(
    '技能询问只写「是否发动【X】」，不把技能原文追加到询问里',
    !/skillName.*\n?.*\}？`/.test(confirmSrc)
        && /是否发动【\$\{pendingCtx\(dock\.pendingResponse!\)\.skillName\}】/.test(confirmSrc)
        && !/\.description && ` \$\{pendingCtx/.test(confirmSrc),
    '「是否发动【缮甲】」后面又跟了一整句技能原文，一条询问撑成两行把坞挤掉一半'
)

check(
    '主视角卡的名字/身份在立绘下方，勾玉列顶对齐立绘',
    /className="view-left"/.test(viewSrc)
        && /className="view-title"/.test(viewSrc)
        && /\.view-card \.view-gauge\s*\{[\s\S]*?align-self:\s*flex-start/.test(pageCss),
    '名字又回到立绘右侧把勾玉往下推，或者名字没落到立绘下方那块空白里'
)

// ── 势力角标（KingdomSeal）：各武将卡入口共用一份，贴图缺失有兜底 ──
const sealSrc = read('components', 'KingdomSeal.tsx')
const pickPageSrc = read('pages', 'GeneralPickPage.tsx')
const pickerSrc = read('components', 'GeneralPicker.tsx')
const pickerCss = read('components', 'GeneralPicker.css')
const modePickSrc = read('modes', 'ModePickPage.tsx')
const rlPageSrc = read('modes', 'Roguelike', 'RoguelikePage.tsx')
const pickCss = read('pages', 'GeneralPickPage.css')
const rlCss = read('modes', 'Roguelike', 'RoguelikePage.css')
check(
    '武将卡势力角标：选将 / 点将 / 斗地主选将 / 爬塔 / 主视角卡都用同一个 KingdomSeal',
    /<KingdomSeal\b/.test(pickPageSrc) && /<KingdomSeal\b/.test(pickerSrc)
        && /<KingdomSeal\b/.test(modePickSrc) && /<KingdomSeal\b/.test(rlPageSrc)
        && /<KingdomSeal\b/.test(viewSrc),
    '有武将卡入口漏挂势力角标，或各自手写贴图路径没有复用 components/KingdomSeal'
)
check(
    '势力角标四种势力都有贴图映射，贴图缺失退回首字方印',
    ['wei', 'shu', 'wu', 'qun'].every((k) => sealSrc.includes(`/image/kingdom/corner/${k}.png`))
        && /onError=\{\(\) => setFailed\(true\)\}/.test(sealSrc)
        && /kingdom-seal-fallback/.test(sealSrc),
    'KingdomSeal 少了某个势力的贴图路径，或去掉了 onError 兜底（单文件版不内联 /image/*，会露出破图）'
)
check(
    '点将弹窗按武将流派大类分栏并分页渲染，避免打开即渲染整个武将池',
    /archetypeOf/.test(pickerSrc)
        && /ARCHETYPE_CATEGORIES/.test(pickerSrc)
        && /CATEGORY_TABS/.test(pickerSrc)
        && !/rolesOf|GENERAL_ROLES|GeneralRole/.test(pickerSrc)
        && /const\s*\[limit,\s*setLimit\]\s*=\s*useState\(PAGE_SIZE\)/.test(pickerSrc)
        && /list\.slice\(0,\s*limit\)/.test(pickerSrc)
        && /加载更多/.test(pickerSrc)
        && /\.gp-roles\s*\{/.test(pickerCss)
        && /\.gp-more\s*\{/.test(pickerCss),
    '点将弹窗退化成一次渲染全池，或缺少按流派大类分栏/分页入口，或又读回了已删除的 AI 定位表'
)
check('点将弹窗的搜索框记忆上次输入（关闭不重置、本地存储读写）',
    /PICKER_QUERY_KEY/.test(pickerSrc)
        && /readStorageItem/.test(pickerSrc)
        && /writeStorageItem/.test(pickerSrc)
        && /useState\(readPickerQuery\)/.test(pickerSrc)
        && !/if \(!open\) \{[\s\S]{0,160}setQuery\(''\)/.test(pickerSrc),
    '点将弹窗关闭时把搜索输入清空了，或没有把上次输入读写下存储器')
check(
    '势力角标的宿主立绘容器都是定位上下文（角标 absolute 贴在左上角）',
    /\.gpc-card-portrait\s*\{[\s\S]*?position:\s*relative/.test(pickCss)
        && /\.view-face\s*\{[\s\S]*?position:\s*relative/.test(pageCss)
        && /\.rl-portrait\s*\{[\s\S]*?position:\s*relative/.test(rlCss),
    '角标是 absolute 定位，宿主立绘容器没有 position: relative 时会跑到卡片外面'
)
// ── 手牌尺寸：优先吃满底边带（工具行下方不留空档），但绝不顶出带子 ──
{
    const roomy = handCardMetricsOf(7, 1361, 194)
    const roomyStyle = roomy.style as Record<string, string>
    const h = Number(String(roomyStyle['--card-h']).replace('px', ''))
    const w = Number(String(roomyStyle['--card-w']).replace('px', ''))
    const small = handCardMetricsOf(7, 1361, 138)
    const smallH = Number(String((small.style as Record<string, string>)['--card-h']).replace('px', ''))
    check('手牌高度按手牌区实测高度撑满（不再固定按宽度估小一截）', h === 180, `height=194 → cardH=${h}（应 180）`)
    check('手牌宽高保持 76:108 比例', Math.abs(w - Math.round(h * 76 / 108)) <= 1, `w=${w} h=${h}`)
    check('手牌不会顶出手牌区高度', smallH <= 138 - 8, `height=138 → cardH=${smallH}`)
}
// ── 装备栏名字完整显示：字号 12 档（防具「白银狮子」不再被省略号截断） ──
check(
    '装备栏槽位字号用 12 档，四字装备名能显示全',
    /\.equip-slot\s*\{[^}]*font-size:\s*var\(--text-12\)/.test(pageCss),
    '改回了 --text-14 或更大，138px 装备栏里「白银狮子」会再次截成「白…」'
)
check(
    '装备栏选中态用金色高亮（与手牌选中同族），不再在装备名后追加 ✓',
    /\.equip-slot\.selected\s*\{[^}]*border-color:\s*var\(--gold-200\)/.test(pageCss)
        && /\.equip-slot\.selected\s*\{[^}]*rgba\(255,\s*236,\s*178,\s*0\.88\)/.test(pageCss)
        && !/\.equip-slot\.selected \.equip-slot-name::after\s*\{[^}]*content:\s*['"]\s*✓/.test(pageCss),
    '选中态改回红底或名字后的 ✓，装备栏与手牌选中反馈割裂'
)
// ── 整理手牌：学习三国杀 OL（单键自动排序 + 牌列右端小按钮 + 拖动让位） ──
{
    const sampleHand = [
        card('ol-equip', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        card('ol-trick', 'barbarians', CardSuit.SPADE, 7, CardCategory.TRICK),
        card('ol-dodge', 'dodge', CardSuit.HEART, 2, CardCategory.BASIC),
        card('ol-slash', 'attack', CardSuit.SPADE, 8, CardCategory.BASIC),
        card('ol-peach', 'peach', CardSuit.HEART, 3, CardCategory.BASIC),
        card('ol-wine', 'wine', CardSuit.SPADE, 9, CardCategory.BASIC),
        card('ol-fire', 'fire_slash', CardSuit.HEART, 4, CardCategory.BASIC),
        card('ol-trick2', 'dismantlement', CardSuit.SPADE, 10, CardCategory.TRICK),
    ]
    const arranged = arrangeHandCards(sampleHand)
    check(
        '整理手牌按类别：基本牌优先（其中【闪】最前，再桃/酒/杀）、随后锦囊、装备，同档保持摸牌顺序',
        arranged.map(c => c.id).join(',') === 'ol-dodge,ol-peach,ol-wine,ol-slash,ol-fire,ol-trick,ol-trick2,ol-equip',
        `实际顺序：${arranged.map(c => c.id).join(',')}`
    )
    const bySuit = arrangeHandCards(sampleHand, 'suit')
    check(
        '整理手牌按花色：♠→♥→♣→♦，同花色内点数从小到大',
        bySuit.map(c => c.id).join(',') === 'ol-equip,ol-trick,ol-slash,ol-wine,ol-trick2,ol-dodge,ol-peach,ol-fire',
        `实际顺序：${bySuit.map(c => c.id).join(',')}`
    )
    const byRank = arrangeHandCards(sampleHand, 'rank')
    check(
        '整理手牌按点数：A(1)→K(13) 从小到大',
        byRank.map(c => c.id).join(',') === 'ol-dodge,ol-peach,ol-fire,ol-equip,ol-trick,ol-slash,ol-wine,ol-trick2',
        `实际顺序：${byRank.map(c => c.id).join(',')}`
    )
    check(
        '整理方式按 类别→花色→点数 循环',
        nextHandSortMode('category') === 'suit'
            && nextHandSortMode('suit') === 'rank'
            && nextHandSortMode('rank') === 'category',
        '排序方式循环顺序不对'
    )
    const handAreaSrc = read('pages', 'game', 'hand-area.tsx')
    const gamePageSrc = read('pages', 'GamePage.tsx')
    check(
        '整理入口：牌列右端按钮在 类别/花色/点数 三档间切换并显示当前排序方式',
        /className="hand-cards-row"/.test(handAreaSrc)
            && /className="hand-arrange-btn"/.test(handAreaSrc)
            && /handCount >= 4/.test(handAreaSrc)
            && /整理·\{sortLabel\}/.test(handAreaSrc)
            && /HAND_SORT_MODE_LABEL\[sortMode\]/.test(handAreaSrc)
            && /handSortMode/.test(gamePageSrc)
            && /nextHandSortMode\(handSortMode\)/.test(gamePageSrc)
            && /arrangeHandCards\(hand, nextMode\)/.test(gamePageSrc)
            && /sortMode=\{handSortMode\}/.test(gamePageSrc),
        '整理按钮应显示当前排序方式（类别/花色/点数），点击切换并重新整理'
    )
    check(
        '整理模式保持：玩家选过的排序档位在新增手牌后自动继续生效',
        /handSortArmedRef\.current = true/.test(gamePageSrc)
            && /arrangeHandCards\(g\.hand \?\? \[\], handSortMode\)/.test(gamePageSrc)
            && /emit\.reorderHand\(\{ generalIndex: i, cardIds: nextIds \}\)/.test(gamePageSrc)
            && /ids\.some\(\(id\) => !beforeSet\.has\(id\)\)/.test(gamePageSrc),
        '整理模式未保持：新增手牌没有按当前 类别/花色/点数 档位自动排列'
    )
    check(
        '拖动整理改为相邻牌让位，不再画金色插入竖线',
        /reorderShifted/.test(gamePageSrc)
            && /style\.translate/.test(gamePageSrc)
            && !/hand-reorder-marker/.test(gamePageSrc)
            && !/hand-reorder-marker/.test(pageCss)
            && /\.card-reordering \.hand-cards \.playing-card\s*\{[^}]*transition:\s*translate/.test(pageCss),
        '拖动整理仍是金色插入线或没有相邻牌让位过渡'
    )
}
// ── 火攻弃牌阶段：只有同花色手牌可用，其余按“不可用手牌”置灰 ─────────────
{
    const shown = card('fa-shown', 'dodge', CardSuit.HEART, 2, CardCategory.BASIC)
    const discardPending = {
        type: ResponseType.FIRE_ATTACK_SHOW,
        context: { stage: 'discard', shownCard: shown },
    } as any
    const showPending = {
        type: ResponseType.FIRE_ATTACK_SHOW,
        context: { stage: 'show', shownCard: shown },
    } as any
    check('火攻弃牌阶段返回展示牌花色：仅同花色手牌可用',
        fireAttackDiscardSuitOf(discardPending, true) === CardSuit.HEART
            && fireAttackDiscardSuitOf(showPending, true) === undefined
            && fireAttackDiscardSuitOf(discardPending, false) === undefined,
        'fireAttackDiscardSuitOf 没按阶段/归属返回应匹配的花色')
    const gamePageSrc = read('pages', 'GamePage.tsx')
    check('火攻弃牌阶段不同花色手牌按“不可用手牌”置灰且不可选',
        gamePageSrc.includes('fireAttackDiscardSuitOf(pendingResponse, myPendingResponse)')
            && /fireAttackDiscardSuit !== undefined && card\.suit !== fireAttackDiscardSuit\) return 'unusable'/.test(gamePageSrc)
            && /if \(card && card\.suit !== fireAttackDiscardSuit\) return/.test(gamePageSrc),
        '火攻弃牌阶段没有把不同花色手牌置灰')
    const handAreaSrc = read('pages', 'game', 'hand-area.tsx')
    const polishCss = read('pages', 'game', 'game-page', '08-polish.css')
    check('火攻弃牌异花色手牌明显置灰：挂 suit-locked 并用强灰度样式，不是普通轻压暗',
        gamePageSrc.includes('suitLocked={fireAttackDiscardSuit !== undefined}')
            && handAreaSrc.includes("suitLocked ? ' suit-locked' : ''")
            && polishCss.includes('.hand-cards.suit-locked .playing-card.card-visual-unusable')
            && /\.hand-cards\.suit-locked \.playing-card\.card-visual-unusable:not\(\.selected\)[\s\S]*?grayscale\(0\.92\)/.test(polishCss),
        '火攻异花色手牌没有明显置灰（或仍沿用普通 unusable 的轻微压暗）')
    const fireAttackDockSrc = read('pages', 'game', 'dock', 'respond', 'respond-fire-attack-show.tsx')
    check('火攻弃牌阶段不展示多余提示文案，按钮只有“弃牌造成伤害”“取消”',
        !fireAttackDockSrc.includes('没有与展示牌同花色的手牌')
            && !fireAttackDockSrc.includes('是否放弃')
            && fireAttackDockSrc.includes('弃牌造成伤害')
            && fireAttackDockSrc.includes('>取消</button>'),
        '火攻弃牌阶段仍有“是否放弃”提示或按钮文案不对')
}
// ── 手牌「转化」角标：只认真能把手牌当另一张牌用的主动技 ─────────────
// 管辂【稽疑】的描述写着「视为你使用一张…基本牌或普通锦囊牌」，旧实现用
// /当【|视为|可当/ 扫全部主动技描述，于是满血时不可直接使用的♥9【桃】也被标成「转化」。
{
    const peachHeart = card('cv-p', 'peach', CardSuit.HEART, 9, CardCategory.BASIC)
    const blackTrick = card('cv-bt', 'dismantlement', CardSuit.SPADE, 3, CardCategory.TRICK)
    const diamondTrick = card('cv-dt', 'dismantlement', CardSuit.DIAMOND, 3, CardCategory.TRICK)
    check(
        '管辂【稽疑】不算手牌转化技：满血【桃】不再误标「转化」',
        handConvertibleFilterOf(['guanlu_jiyi', 'guanlu_guanxiang']) === null,
        'HAND_CONVERSION_FILTER 收了非转化技（如稽疑），或 handConvertibleFilterOf 回退到描述正则'
    )
    const wusheng = handConvertibleFilterOf(['guanyu_wusheng'])
    check(
        '武圣只转化红色牌，黑色牌不亮「转化」',
        !!wusheng && wusheng(peachHeart) && !wusheng(slash),
        '武圣的转化筛选应为红色牌'
    )
    const qixi = handConvertibleFilterOf(['ganning_qixi'])
    check(
        '奇袭只转化黑色牌，红色牌不亮「转化」',
        !!qixi && qixi(slash) && !qixi(peachHeart),
        '奇袭的转化筛选应为黑色牌'
    )
    const guose = handConvertibleFilterOf(['daqiao_guose'])
    const jianying = handConvertibleFilterOf(['jushou_jie_jianying'])
    check(
        '国色只转化♦牌；渐营任意牌都可转化',
        !!guose && guose(diamondTrick) && !guose(peachHeart)
            && !!jianying && jianying(peachHeart) && jianying(blackTrick),
        '国色/渐营的转化筛选写错'
    )
    const duanliang = handConvertibleFilterOf(['xuhuang_duanliang'])
    check(
        '断粮不把黑色锦囊牌当可转化牌',
        !!duanliang && duanliang(slash) && duanliang(weapon) && !duanliang(blackTrick),
        '断粮应是「黑色非锦囊牌」'
    )
}

// ── 手牌转化牌面标注：当前生效的锁定转化 / 激活转化技 / 可转化提示 ────────
{
    const g = (id: string, extra: Record<string, unknown> = {}) =>
        ({ generalId: id, hp: 3, maxHp: 4, alive: true, hand: [], ...extra } as unknown as GeneralClientView)
    const heartDodge = card('cv-hd', 'dodge', CardSuit.HEART, 7, CardCategory.BASIC)
    const spadeDodge = card('cv-sd', 'dodge', CardSuit.SPADE, 8, CardCategory.BASIC)
    const peachHeart = card('cv-ph', 'peach', CardSuit.HEART, 9, CardCategory.BASIC)
    const wineDiamond = card('cv-wd', 'wine', CardSuit.DIAMOND, 9, CardCategory.BASIC)
    const spadeTrick = card('cv-st', 'dismantlement', CardSuit.SPADE, 3, CardCategory.TRICK)
    const diamondTrick2 = card('cv-dt2', 'dismantlement', CardSuit.DIAMOND, 4, CardCategory.TRICK)
    const negate = card('cv-ng', 'negate', CardSuit.SPADE, 11, CardCategory.TRICK)
    const barbarians = card('cv-ba', 'barbarians', CardSuit.CLUB, 7, CardCategory.TRICK)

    const liubeiYang = g('liubei_shen', { longnuFirePhase: true, longnuThunderPhase: false })
    const longnuFire = handCardConversionOf({ card: heartDodge, general: liubeiYang })
    check(
        '神刘备【龙怒】阳：红色手牌在牌面标为火杀（来源龙怒，已生效）',
        longnuFire?.name === '火杀' && longnuFire?.skillName === '龙怒' && longnuFire?.inEffect === true,
        `龙怒阳红牌标注错：${JSON.stringify(longnuFire)}`
    )
    check(
        '【龙怒】阳不误标桃 / 酒 / 装备牌',
        handCardConversionOf({ card: peachHeart, general: liubeiYang }) === undefined
            && handCardConversionOf({ card: wineDiamond, general: liubeiYang }) === undefined
            && handCardConversionOf({ card: weapon, general: liubeiYang }) === undefined,
        '龙怒阳把桃/酒/装备也标成了火杀'
    )
    const liubeiYin = g('liubei_shen', { longnuFirePhase: false, longnuThunderPhase: true })
    const longnuThunder = handCardConversionOf({ card: spadeTrick, general: liubeiYin })
    check(
        '神刘备【龙怒】阴：锦囊牌标为雷杀，【无懈可击】仍按原牌',
        longnuThunder?.name === '雷杀' && longnuThunder?.skillName === '龙怒'
            && handCardConversionOf({ card: negate, general: liubeiYin }) === undefined,
        `龙怒阴标注错：${JSON.stringify(longnuThunder)}`
    )
    const jinjiu = handCardConversionOf({ card: wineDiamond, general: g('gaoshun_jie') })
    check(
        '界高顺【禁酒】：【酒】标为杀',
        jinjiu?.name === '杀' && jinjiu?.skillName === '禁酒' && jinjiu?.inEffect === true,
        `禁酒标注错：${JSON.stringify(jinjiu)}`
    )
    const jiandao = handCardConversionOf({ card: barbarians, general: g('wangyue') })
    check(
        '王越【剑道】：伤害类普通锦囊标为决斗，【决斗】本身不再改',
        jiandao?.name === '决斗' && jiandao?.skillName === '剑道'
            && handCardConversionOf({ card: card('cv-duel', 'duel', CardSuit.SPADE, 1, CardCategory.TRICK), general: g('wangyue') }) === undefined,
        `剑道标注错：${JSON.stringify(jiandao)}`
    )
    const wansha = handCardConversionOf({ card: heartDodge, general: g('guanyu'), turnGeneral: g('jiaxu_sp') })
    check(
        'SP贾诩【完杀】回合：他人的红色基本牌标为杀',
        wansha?.name === '杀' && wansha?.skillName === '完杀' && wansha?.inEffect === true,
        `完杀标注错：${JSON.stringify(wansha)}`
    )

    const wushengDefs = [{ id: 'guanyu_wusheng', name: '武圣' }]
    const wushengPending = handCardConversionOf({ card: heartDodge, general: g('guanyu'), activeSkillDefs: wushengDefs })
    const wushengActive = handCardConversionOf({ card: heartDodge, general: g('guanyu'), activeSkillDefs: wushengDefs, activeSkillId: 'guanyu_wusheng' })
    check(
        '主动转化技（武圣）：未点开标「可转化」，点开后标「已生效」，目标名均为杀',
        wushengPending?.name === '杀' && wushengPending?.skillName === '武圣' && wushengPending?.inEffect === false
            && wushengActive?.name === '杀' && wushengActive?.inEffect === true,
        `武圣标注错：${JSON.stringify({ wushengPending, wushengActive })}`
    )
    const qixi = handCardConversionOf({ card: slash, general: g('ganning'), activeSkillDefs: [{ id: 'ganning_qixi', name: '奇袭' }] })
    const guose = handCardConversionOf({ card: diamondTrick2, general: g('daqiao'), activeSkillDefs: [{ id: 'daqiao_guose', name: '国色' }] })
    check(
        '奇袭目标名过河拆桥（只黑牌） / 国色目标名乐不思蜀（只♦牌）',
        qixi?.name === '过河拆桥' && qixi?.inEffect === false
            && guose?.name === '乐不思蜀' && guose?.inEffect === false
            && handCardConversionOf({ card: heartDodge, general: g('ganning'), activeSkillDefs: [{ id: 'ganning_qixi', name: '奇袭' }] }) === undefined,
        `奇袭/国色标注错：${JSON.stringify({ qixi, guose })}`
    )
    const longhunHeart = handCardConversionOf({ card: heartDodge, general: g('zhaoyun_shen'), activeSkillDefs: [{ id: 'zhaoyun_shen_longhun', name: '龙魂' }] })
    const longhunSpade = handCardConversionOf({ card: spadeDodge, general: g('zhaoyun_shen'), activeSkillDefs: [{ id: 'zhaoyun_shen_longhun', name: '龙魂' }] })
    check(
        '神赵云【龙魂】按花色给出目标名（♥→桃、♠→无懈可击）',
        longhunHeart?.name === '桃' && longhunSpade?.name === '无懈可击',
        `龙魂标注错：${JSON.stringify({ longhunHeart, longhunSpade })}`
    )
}

// ── 数值型选项统一用“- 数值 +”步进器，不再把 1..N 摊成一排按钮 ─────────
{
    const stepperSrc = read('pages', 'game', 'dock', 'amount-stepper.tsx')
    const qianlongSrc = read('pages', 'game', 'dock', 'respond', 'respond-skill-qianlong-jue.tsx')
    const qimouSrc = read('pages', 'game', 'dock', 'respond', 'respond-skill-qimou-hp.tsx')
    const activateSrc = read('pages', 'game', 'dock', 'respond', 'respond-skill-activate-confirm.tsx')
    check('潜龙/奇谋数量选择使用 +/- 步进器而非逐档按钮',
        stepperSrc.includes('amount-stepper-btn') && stepperSrc.includes('>+</button>')
            && stepperSrc.includes('>-</button>')
            && qianlongSrc.includes('<AmountStepper') && !qianlongSrc.includes('Array.from({ length: maxJue')
            && qimouSrc.includes('<AmountStepper') && !qimouSrc.includes('Array.from({ length: maxLoss'),
        '潜龙/奇谋仍在渲染多档按钮或缺少步进器')
    check('通用技能确认中的数值型选项也走步进器',
        activateSrc.includes('typeof o.amount === \'number\'')
            && activateSrc.includes('<AmountStepper') && activateSrc.includes('numericOptions'),
        '通用技能确认没有把 amount 选项交给步进器')
    const engineAmounts: Array<[string, string]> = [
        ['engine/game-actions/skill-asks.ts', 'amount: k,'],
        ['engine/game-actions/skill-asks.ts', "action: 'dianli_0', amount: 0"],
        ['engine/game-actions/weiyan-shi-skills.ts', 'amount: n, label: `失去${n}点体力'],
        ['engine/game-actions/xujing-sp-skills.ts', 'amount: n, label: `摸${n}张牌'],
        ['engine/game-actions/liujinliupei-skills.ts', 'amount: n, label: `摸${n}张`'],
        ['engine/game-actions/liujinliupei-skills.ts', 'amount: n, label: `${n}`'],
        ['engine/game-actions/wukuang-skills.ts', 'amount: n, label: `调整至${n}张`'],
        ['engine/game-actions/skill-hooks.ts', 'amount: v, label: `数值 ${v}`'],
    ]
    const missing = engineAmounts.filter(([file, snippet]) => !read(file).includes(snippet))
    check('帝力/壮誓/才瑕/蛮后/捷思/联诛/善断的数值选项都带 amount 标记',
        missing.length === 0, `缺少标记：${missing.map(([f, s]) => `${f} :: ${s}`).join('；')}`)
}

{
    // 酒诗（界曹植 / SP曹髦由潜龙 5 决授予）：必须挂进主动技按钮表，且 SP曹髦要等授予后才显示
    const sb = read('pages/game/skill-buttons.ts')
    check('酒诗已登记为界曹植主动按钮', sb.includes("caozhi_jie: ['caozhi_jie_jiushi']"))
    check('酒诗已登记为 SP曹髦的授予后主动按钮',
        sb.includes("caomao_sp: ['caomao_sp_juetao', 'caozhi_jie_jiushi', 'caomao_sp_juejin']")
        && sb.includes("caomao_sp: ['caozhi_jie_jiushi', 'caomao_sp_juejin']"))
    const panel = read('pages/game/game-view-card-panel.tsx')
    check('酒诗点击后直接结算（不进选牌模式）',
        panel.includes("skill.id === 'huanggai_kurou' || skill.id === 'caozhi_jie_jiushi'"))
    const row = read('pages/game/view-skill-row.tsx')
    check('酒诗按钮按背面朝上 / 本阶段已饮过酒置灰', row.includes("skill.id !== 'caozhi_jie_jiushi'")
        && row.includes('wineUsableThisTurn(st, eng)'))
}

// ── 观看手牌：询问必须下发 watchHandCards，并由中央牌面面板只读展示 ─────────
{
    const pickOther = read('pages', 'game', 'dock', 'respond', 'respond-skill-pick-card-other.tsx')
    const confirmSrc = read('pages', 'game', 'dock', 'respond', 'respond-skill-activate-confirm.tsx')
    const watchPanel = read('pages', 'game', 'dock', 'watch-hand-panel.tsx')
    const cardPick = read('pages', 'game', 'panels', 'card-pick-panel.tsx')
    const qiangshi = read('pages', 'game', 'dock', 'respond', 'respond-skill-pick-card-zhangsong-qiangshi.tsx')
    const tieqiGain = read('pages', 'game', 'dock', 'respond', 'respond-skill-pick-card-machao-mou-tieqi-gain.tsx')
    check('观看手牌类询问的牌面用只读牌面面板展示（不再依赖被脱敏的敌方手牌）',
        watchPanel.includes('readOnly') && watchPanel.includes('WatchHandPanel')
            && cardPick.includes('readOnly?: boolean') && cardPick.includes("'read-only'")
            && pickOther.includes('<WatchHandGroup') && pickOther.includes('watchedOnly')
            && confirmSrc.includes('<WatchHandPanel') && confirmSrc.includes('watchHandCards')
            && qiangshi.includes('ctx.watchHandCards'),
        '观看手牌界面未接入只读牌面面板或仍只读 victim.hand')
    check('谋马超铁骑不涉及观看手牌：不下发 watchHandCards，候选手牌用背面暗牌随机挑',
        tieqiGain.includes('CardPickHiddenFace') && !tieqiGain.includes('watchHandCards')
            && !tieqiGain.includes('CardPickFace')
            && !read('engine/game-actions/respond-confirm-cases.ts').includes('watchHandCards: general.hand.map'),
        '铁骑界面/询问仍按观看手牌展示')
    const watchEngine: Array<[string, string]> = [
        ['engine/game-actions/respond-target-pick.ts', 'watchHandCards: qzTarget.hand.map'],
        ['engine/game-actions/respond-tail.ts', 'watchHandCards: victim.hand.map'],
        ['engine/game-actions/zhangte-skills.ts', 'watchHandCards: shown.map'],
        ['engine/game-actions/card-play-tail.ts', 'watchHandCards: pxTarget.hand.map'],
        ['engine/game-actions/card-play-tail.ts', 'watchHandCards: gxTarget.hand.map'],
        ['engine/game-actions/xuhuang-sp-skills.ts', 'watchHandCards: target.hand.map'],
        ['engine/game-actions/zhugeliang-sp-skills.ts', 'watchHandCards: target.hand.map'],
        ['engine/game-actions/skill-asks.ts', 'watchHandCards: owner.hand.map'],
                ['engine/game-actions/menghuo-mou-skills.ts', 'watchHandCards: target.hand.map'],
        ['engine/game-actions/menghuo-mou-skills.ts', 'watchHandCards: (target?.hand ?? []).map'],
    ]
    const missingWatch = watchEngine.filter(([file, snippet]) => !read(file).includes(snippet))
    check('清正/强识/诳城/魄袭/攻心/长驱/醉锋/击虚都下发观看手牌数据',
        missingWatch.length === 0, `缺少下发：${missingWatch.map(([f, s]) => `${f} :: ${s}`).join('；')}`)
}

// ── 主动技首问选目标/选牌的约束：不满足条件的角色/牌置灰不可选 ──
{
    const black = card('sf-b', 'analeptic', CardSuit.SPADE, 2, CardCategory.BASIC)
    const red = card('sf-r', 'peach', CardSuit.HEART, 3, CardCategory.BASIC)
    const eq = card('sf-e', 'crossbow', CardSuit.DIAMOND, 1, CardCategory.EQUIPMENT)
    const slash1 = card('sf-s1', 'slash', CardSuit.HEART, 4, CardCategory.BASIC)
    const slash2 = card('sf-s2', 'slash', CardSuit.DIAMOND, 8, CardCategory.BASIC)
    const dodge = card('sf-d', 'dodge', CardSuit.CLUB, 2, CardCategory.BASIC)
    const mkG = (generalId: string, hand: any[], equip: any = {}, hp = 4, extra: any = {}) => ({
        generalId, alive: true, hand, equip, judgeZone: [], hp, ...extra,
    })
    const mkState = (self: any, others: any[]) => ({
        activeGeneralIndex: 0,
        generals: [self, ...others],
    }) as any
    const self = mkG('sunshangxiang', [black, red, eq, slash1, slash2, dodge], { weapon: eq })
    const state = mkState(self, [
        mkG('caocao', [dodge, dodge, dodge]),
        mkG('zhenji', [dodge, dodge]),
        mkG('liubei', [dodge], {}, 4, { zhangbaoLuCard: dodge }),
    ])
    const tJinmie = activeSkillTargetFilterOf({
        activeSkillId: 'xuyou_sp_jinmie',
        state: mkState(mkG('xuyou', [dodge, dodge]), [mkG('caocao', [dodge, dodge, dodge]), mkG('zhenji', [dodge, dodge])]),
    })
    check('主动技目标约束：烬灭只亮手牌数大于你的其他角色',
        !!tJinmie && tJinmie(1) && !tJinmie(2) && !tJinmie(0))
    const tGuiji = activeSkillTargetFilterOf({
        activeSkillId: 'sunshangxiang_xing_guiji',
        state: mkState(mkG('sunshangxiang', [dodge, dodge, dodge]), [
            mkG('caocao', [dodge, dodge]), mkG('zhenji', [dodge, dodge]), mkG('liubei', [dodge, dodge, dodge]),
        ]),
    })
    check('主动技目标约束：闺忌只亮手牌数小于你的男性其他角色',
        !!tGuiji && tGuiji(1) && !tGuiji(2) && !tGuiji(3) && !tGuiji(0))
    const tShoufu = activeSkillTargetFilterOf({ activeSkillId: 'zhangbao_shoufu', state })
    check('主动技目标约束：授符不亮已有“箓”的角色',
        !!tShoufu && tShoufu(1) && tShoufu(2) && !tShoufu(3) && !tShoufu(0))
    const tDingpan = activeSkillTargetFilterOf({ activeSkillId: 'buzhi_dingpan', state })
    check('主动技目标约束：定叛只亮装备区有牌的角色（含自己）',
        !!tDingpan && tDingpan(0) && !tDingpan(1))
    const cHuomo = activeSkillCardFilterOf({ activeSkillId: 'zhongyao_sp_huomo', state })
    check('主动技选牌约束：活墨只亮黑色手牌，红色手牌/装备置灰',
        !!cHuomo && cHuomo(black) && !cHuomo(red) && !cHuomo(eq))
    check('主动技装备约束：精弓装备栏可选装备，手牌非装备置灰',
        (() => {
            const f = equipSelectFilterOf({ activeSkillId: 'huangzu_jinggong', isResponding: false, pendingResponse: null, responders: [] })
            const c = activeSkillCardFilterOf({ activeSkillId: 'huangzu_jinggong', state })
            return !!f && f(eq) && !!c && c(eq) && !c(slash1)
        })())
    const cLilun = activeSkillCardFilterOf({ activeSkillId: 'wangguang_zu_lilun', state, selectedCardIds: [] })
    check('主动技选牌约束：离论把牌名不足两张的手牌置灰',
        !!cLilun && cLilun(slash1) && cLilun(slash2) && !cLilun(dodge) && !cLilun(black))
    const cSigu = activeSkillCardFilterOf({ activeSkillId: 'sunchen_shi_nigu', state, selectedCardIds: [slash1.id] })
    check('主动技选牌约束：逆固已选花色后其余同花色手牌置灰',
        !!cSigu && !cSigu(slash1) && cSigu(slash2))
    check('GamePage 接入主动技/确认发动/响应选目标约束（置灰并阻止点选）',
        read('pages', 'GamePage.tsx').includes('activeSkillTargetFilterOf')
        && read('pages', 'GamePage.tsx').includes('activeSkillCardFilterOf')
        && read('pages', 'GamePage.tsx').includes('activeSkillTargetGray(idx)')
        && read('pages', 'GamePage.tsx').includes('activationTargetGray(idx)')
        && read('pages', 'GamePage.tsx').includes('confirmCardCandidates')
        && read('pages', 'GamePage.tsx').includes('respondTargetGray(idx)'))
}

finishChecks('selectors')







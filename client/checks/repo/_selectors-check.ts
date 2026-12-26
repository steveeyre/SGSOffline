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
import { CardCategory, CardSuit, ResponseType } from 'sgsoffline-shared'
import { card, check, finishChecks } from '../harness'
import { readGamePageCss } from './_page-css'
import { equipSelectFilterOf, handCardMetricsOf } from '../../src/pages/game/selectors'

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
check(
    '武将名与勾玉画在同一排（general-name-row 同时包住名字与 HpGems）',
    nameRowBlock.includes('general-name') && nameRowBlock.includes('<HpGems')
        && /display:\s*flex/.test(nameRowCss),
    '名字与勾玉各自一行会白吃一张卡的高度；改布局请保持 general-name-row 同时包住两者'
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
    '手牌是一张一张摆开的（不叠压），牌背走 image/system/card-back.png 素材',
    // 叠压的写法是给 .peek-card 一个负的 margin-top；一堆压成一条边就数不出手牌数
    !/\.peek-card\s*\{[\s\S]*?margin-top:\s*-/.test(pageCss)
        && /\.peek-stack\s*\{[\s\S]*?display:\s*grid/.test(pageCss)
        && /\.peek-back\s*\{[\s\S]*?card-back\.png/.test(pageCss),
    '牌背又压成一摞，只能看出「有牌」看不出「几张」，而且没有用统一的牌背素材'
)

check(
    '坞里的整句选项按钮按文字自适应（限宽 + 允许折行，不撑满一条）',
    /\.action-btns\.action-dock \.btn-skill\s*\{[\s\S]*?max-width:\s*min\(460px/.test(pageCss)
        && /\.action-btns\.action-dock \.btn-skill\s*\{[\s\S]*?white-space:\s*normal/.test(pageCss),
    '「令其交给你一张牌，然后其视为对你使用雷【杀】」这种整句选项，不限宽就一颗吃掉大半条坞'
)

check(
    '工具行定高不换行、坞按钮收小：手牌区高度不随按钮数量变化',
    /\.hand-tools\s*\{[\s\S]*?height:\s*30px/.test(pageCss)
        && /\.hand-tools \.action-btns\.action-dock \{[\s\S]*?flex-wrap:\s*nowrap/.test(pageCss)
        && /\.hand-tools \.action-btns\.action-dock \.btn\s*\{[\s\S]*?min-height:\s*28px/.test(pageCss),
    '坞按钮一旦 38px 高又允许换行，工具行会从一行涨到三行，把固定高度的底边带吃掉、手牌牌面被裁'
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
finishChecks('selectors')







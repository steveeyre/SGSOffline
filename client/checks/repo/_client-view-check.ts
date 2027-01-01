/**
 * 客户端视图的源码级检查：这些规则只在界面层生效，引擎测试跑不到，
 * 但写错了会直接误导玩家（弃牌张数、技能阴阳、武将悬停说明）。
 *
 * 只断言「用的是哪一份引擎口径」，不锁具体 JSX 结构——所以规则搬到新文件时，
 * 这里也要跟着改**读哪个文件**（P2⑪ 把弃牌缺口搬进 `selectors.ts`、技能按钮搬进
 * `view-skill-row.tsx` 之后，前两版断言就指错了地方）。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'
import { recentCardPlaysFromLog } from '../../src/pages/game/center-card-plays'
import { recentActionRowsFromLog } from '../../src/pages/game/action-log-feed'

const read = (...parts: string[]) => readFileSync(join(process.cwd(), 'src', ...parts), 'utf8')
const gamePage = read('pages', 'GamePage.tsx')
const tooltip = read('components', 'Tooltip.tsx')
const selectors = read('pages', 'game', 'selectors.ts')
const viewSkillRow = read('pages', 'game', 'view-skill-row.tsx')
const viewCard = read('pages', 'game', 'view-card.tsx')
const equipDockFile = read('pages', 'game', 'equip-dock.tsx')
const displayParts = read('pages', 'game', 'display-parts.tsx')
const playFeedFile = read('pages', 'game', 'play-feed.tsx')
const gameLogListFile = read('pages', 'game', 'game-log-list.tsx')
const askBandFile = read('pages', 'game', 'ask-band.tsx')
const centerCardPlays = read('pages', 'game', 'center-card-plays.ts')
const polishCss = read('pages', 'game', 'game-page', '08-polish.css')
const cardFaceCss = read('pages', 'game', 'card-face.css')

// 弃牌阶段的「还需弃 X 张」必须按 getHandLimit 算，不能按体力值：
// 结营（横置 +2）、巨贾、绝境、劫营这些加值都在 getHandLimit 里。
check('弃牌提示按手牌上限计算（不是按体力值）',
    selectors.includes('getHandLimit(')
    && !selectors.includes('(general.hand?.length ?? 0) - general.hp')
    && !gamePage.includes('(displayGeneral.hand?.length ?? 0) - displayGeneral.hp'),
    'selectors.ts 的 discardNeedOf')

// 转换技按钮与悬停说明都要带当前形态
check('主动技能按钮显示转换技阴阳',
    viewSkillRow.includes('conversionTag(general, skill.id)'), 'view-skill-row 按钮')
check('武将悬停说明拿到角色实例（可读阴阳）',
    gamePage.includes('generalTooltipById(g.generalId, g.acquiredSkills, g)')
    && tooltip.includes('conversionTag(general, s.id)'), 'Tooltip')
check('转换技阴阳徽章显示在武将卡上',
    displayParts.includes('conversionStatesOf(general)')
    && displayParts.includes('<ConversionStateBadges general={general} tip={tip} />')
    && viewCard.includes('<ConversionStateBadges general={general} inFace />'),
    'display-parts.tsx / view-card.tsx')
// 装备区约定俗成：+1 马在左、-1 马在右；底边带左侧装备栏保持同一顺序
{
    const plusOnSeat = displayParts.indexOf('general.equip.plus_horse')
    const minusOnSeat = displayParts.indexOf('general.equip.minus_horse')
    const plusOnDock = equipDockFile.indexOf('EquipSlot.PLUS_HORSE')
    const minusOnDock = equipDockFile.indexOf('EquipSlot.MINUS_HORSE')
    check('装备区 +1 马在左、-1 马在右',
        plusOnSeat >= 0 && minusOnSeat >= 0 && plusOnSeat < minusOnSeat
        && plusOnDock >= 0 && minusOnDock >= 0 && plusOnDock < minusOnDock,
        'display-parts.tsx / equip-dock.tsx')
}
// 技能标注：点盏（已用花色）/ 三恇（已用类别）等状态要投影到客户端并渲染到技能标签 / 按钮
{
    const protocol = readFileSync(join(process.cwd(), '..', 'shared', 'src', 'types', 'protocol.ts'), 'utf8')
    const gameState = readFileSync(join(process.cwd(), 'src', 'engine', 'game-state.ts'), 'utf8')
    const annotations = read('pages', 'game', 'skill-annotations.ts')
    const gearCss = read('pages', 'game', 'game-page', '02-gear-view.css')
    check('技能标注：点盏已用花色 / 三恇已用类别投影并按回合并门',
        protocol.includes('dianzhanSuits?: CardSuit[]')
        && protocol.includes('sankuangCategories?: CardCategory[]')
        && gameState.includes('dianzhanRound === (state.roundSerial ?? 0)')
        && gameState.includes('sankuangRound === (state.roundSerial ?? 0)'),
        'GeneralClientView 或 toClientView 缺 dianzhanSuits / sankuangCategories')
    check('技能标注：技能标签 / 按钮渲染标注与悬停说明',
        annotations.includes('xuncai_zu_dianzhan')
        && viewSkillRow.includes("from './skill-annotations'")
        && viewSkillRow.includes('skillAnnotationOf(')
        && viewSkillRow.includes('className="skill-note"')
        && viewSkillRow.includes('annotation?.full')
        && gearCss.includes('.view-skill-tag .skill-note'),
        'view-skill-row 没渲染技能标注，或 CSS 缺 .skill-note')
    check('技能标注：限次 / 已用类别 / 花色等状态投影到客户端并接入标注',
        protocol.includes('usedCardCategories?: CardCategory[]')
        && protocol.includes('taoluanSuitsThisTurn?: CardSuit[]')
        && protocol.includes('shixiRecords?: { suit: string; name: string }[]')
        && protocol.includes('mingdianNamesThisRound?: string[]')
        && protocol.includes('jianzhuanUsedOptions?: number[]')
        && protocol.includes('zhongyunHpUsed?: boolean')
        && protocol.includes('xiangfuUsedThisTurn?: number[]')
        && protocol.includes('jianlouSubtypesThisTurn?: string[]')
        && protocol.includes('bixinDeclaredCounts?: Record<string, number>')
        && protocol.includes('bixinStage?: number')
        && gameState.includes('usedCardCategories: (g.usedCardCategories ?? []) as CardCategory[]')
        && gameState.includes('taoluanSuitsThisTurn')
        && gameState.includes('shixiRecords: g.shixiRecords ?? []')
        && gameState.includes('mingdianRound === annoRound')
        && gameState.includes('jianzhuanPhaseKey === annoPhaseKey')
        && gameState.includes('zhongyunHpTurn === state.turnSerial')
        && gameState.includes('xiangfuTurn === state.turnSerial')
        && gameState.includes('jianlouTurn === state.turnSerial')
        && gameState.includes('bixinDeclaredCounts: (g.bixinDeclaredCounts ?? {}) as Record<string, number>')
        && gameState.includes('bixinStage: g.zhangzhi_bixin_stage ?? 0')
        && annotations.includes('xuyou_shicai')
        && annotations.includes('buzhi_dingpan')
        && annotations.includes('zhangrang_taoluan')
        && annotations.includes('luyusheng_zu_shixi')
        && annotations.includes('chenqun_zu_mingdian')
        && annotations.includes('zhugejin_xing_zunjian')
        && annotations.includes('caoshuang_mou_jianzhuan')
        && annotations.includes('zhuran_danshou')
        && annotations.includes('weiguan_zhongyun')
        && annotations.includes('zhenji_shan_jixiang')
        && annotations.includes('zhugeliang_shi_yuanlv')
        && annotations.includes('zhoubuyi_shiji')
        && annotations.includes('liulanzhi_xiangfu')
        && annotations.includes('wangjun_shan_jianlou')
        && annotations.includes('zhangzhi_bixin'),
        'GeneralClientView / toClientView 缺扩展技能标注所需字段或标注未接入')
}

check('使用【酒】且尚未消耗时在武将卡上显示酒标记',
    displayParts.includes('export function WineStateBadge(')
    && displayParts.includes('general.wineDrunk')
    && displayParts.includes('<WineStateBadge general={general} tip={tip} />')
    && viewCard.includes('<WineStateBadge general={general} inFace />')
    && displayParts.includes('下一张【杀】伤害+1（尚未消耗）'),
    'display-parts.tsx / view-card.tsx')
// 有标记的武将（志孙权/谋淳于琼/兀突骨/神吕布/夏侯杰/来莺儿/神貂蝉等）都要把数量投影到客户端并显示在武将卡上
{
    const protocol = readFileSync(join(process.cwd(), '..', 'shared', 'src', 'types', 'protocol.ts'), 'utf8')
    const gameState = readFileSync(join(process.cwd(), 'src', 'engine', 'game-state.ts'), 'utf8')
    check('武将标记数量投影到客户端并在武将卡渲染',
        protocol.includes('zhiMarks?: number')
        && protocol.includes('wankangMarks?: number')
        && protocol.includes('ranshangMarks?: number')
        && protocol.includes('fanxinBaoNu?: number')
        && protocol.includes('xiahoujieLieMarks?: number')
        && protocol.includes('laiyingerSha?: number')
        && protocol.includes('mimengCount?: number')
        && gameState.includes('zhiMarks: g.zhiMarks')
        && gameState.includes('wankangMarks: g.wankangMarks')
        && gameState.includes('ranshangMarks: g.ranshangMarks')
        && gameState.includes('fanxinBaoNu: g.fanxinBaoNu')
        && gameState.includes('xiahoujieLieMarks: g.xiahoujieLieMarks')
        && gameState.includes('laiyingerSha: g.laiyingerSha')
        && gameState.includes('mimengCount: g.mimengCount')
        && gameState.includes('choujinMarked')
        && gameState.includes('duhaiMarks: duhaiSuits.size')
        && displayParts.includes('export function GeneralMarkTokens(')
        && displayParts.includes('className="mark-zhi" glyph="志" count={general.zhiMarks!}')
        && displayParts.includes('className="mark-kang" glyph="抗"')
        && displayParts.includes('className="mark-ran" glyph="燃"')
        && displayParts.includes('className="mark-baonu" glyph="怒"')
        && displayParts.includes('className="mark-lie-x" glyph="裂"')
        && displayParts.includes('className="mark-sha" glyph="沙"')
        && displayParts.includes('className="mark-mimeng" glyph="朦"')
        && displayParts.includes('<GeneralMarkTokens general={general} tip={tip} />')
        && viewCard.includes('<GeneralMarkTokens general={general} showStates={false} />'),
        'protocol.ts / game-state.ts / display-parts.tsx / view-card.tsx')
}
// 响应者技能询问期间，当前行动者也可以是己方另一名武将：点它必须能切换到它的手牌视角，
// 不能把「正在行动的己方武将」特判回 null（null 会回落到响应者，导致怎么点都切不过去）。
check('响应询问期间可切到当前行动的己方武将看手牌',
    gamePage.includes('不能把「当前行动武将」特判成 null')
    && gamePage.includes('setViewingGeneralIdx(i === viewingGeneralIdx ? null : i)')
    && !gamePage.includes('setViewingGeneralIdx(i === activeGeneralIndex ? null : i)'),
    'GamePage.tsx 己方武将点击切视角')

check('中央牌桌空白区按牌面显示最近出牌',
    playFeedFile.includes('export function CenterPlayFeed(')
    && playFeedFile.includes('recentCardPlaysFromLog(log ?? [], generals, 4)')
    && playFeedFile.includes('<PlayingCard card={toActionCardDisplay(play, firstCard, idx)} selected={false} />')
    && playFeedFile.includes('<CenterVirtualFace card={firstCard} />')
    && playFeedFile.includes('className="center-play-caption"')
    && playFeedFile.includes('`${play.actorName}对${otherTargetNames.join(\'、\')}`')
    && playFeedFile.includes('seat !== play.actorSeat')
    && centerCardPlays.includes("PHYSICAL_CARD_RE = /([♠♥♣♦])(10|A|J|Q|K|[2-9])【([^】]+)】/")
    && centerCardPlays.includes('entry.meta?.actorSeat')
    && centerCardPlays.includes('entry.meta?.targetSeats')
    && gamePage.includes('<CenterPlayFeed')
    && gamePage.includes('log={log}'),
    'center-card-plays.ts / play-feed.tsx / GamePage.tsx')

// 中央「最近行动」不能只播用牌：弃置、判定、展示这些翻牌动作也要能直接看到牌面；
// 一次弃/展示多张牌属于同一个动作，合在一张卡片集合里，避免挤掉更早的行动。
check('中央最近行动包含弃置/获得/判定/展示牌面',
    centerCardPlays.includes("actionKind: 'discard'")
    && centerCardPlays.includes('const discardAt = text.search(/弃置|弃牌|弃了/)')
    && centerCardPlays.includes("actionKind: 'gain'")
    && centerCardPlays.includes('const gain = /获得|拿到|拿了|拿走|拿取/.exec(text)')
    && centerCardPlays.includes("actionKind: 'judge'")
    && centerCardPlays.includes('const judge = /判定\\s*(?:[：:]|[♠♥♣♦])/.exec(text)')
    && centerCardPlays.includes("actionKind: 'show'")
    && centerCardPlays.includes('cardsAfterAction(text, discardAt)'),
    'center-card-plays.ts 弃置 / 获得 / 判定 / 展示')
check('弃置等多张牌动作用一张卡片集合展示',
    centerCardPlays.includes('cards: classified.cards')
    && centerCardPlays.includes('export interface CenterCardPlay')
    && playFeedFile.includes('function CenterCardCollection(')
    && playFeedFile.includes('const isCollection = play.cards.length > 1')
    && playFeedFile.includes('center-play-collection')
    && playFeedFile.includes('className="center-collection-count"')
    && playFeedFile.includes('className="center-card-stack"')
    && playFeedFile.includes('className={`center-stack-card')
    && playFeedFile.includes('<PlayingCard card={toActionCardDisplay(play, card,')
    && polishCss.includes('.center-play-card.center-play-collection')
    && polishCss.includes('--stack-step: calc(var(--cp-card-w) * 0.2)')
    && polishCss.includes('left: calc(var(--stack-i, 0) * var(--stack-step))')
    && polishCss.includes('.center-stack-card.covered .playing-card.cf')
    && cardFaceCss.includes('.center-card-stack .center-stack-card.covered .cf-edge')
    && !playFeedFile.includes('center-collection-chip')
    && !polishCss.includes('.center-collection-chip'),
    'play-feed.tsx / 08-polish.css / card-face.css 牌面堆叠')
check('右侧“最近行动”页签字号放大到 14px',
    polishCss.includes('font-size: var(--text-14);')
    && !/\.log-side-tab\s*\{[^}]*font-size:\s*var\(--text-12\)/.test(polishCss),
    '08-polish.css .log-side-tab')
check('右侧“最近行动”正文放大并保留牌面/目标细节',
    /\.pf-line\s*\{[^}]*font-size:\s*var\(--text-14\)/.test(polishCss)
    && polishCss.includes('.pf-inline-link')
    && polishCss.includes('.pf-card-token.red')
    && playFeedFile.includes('recentActionRowsFromLog')
    && playFeedFile.includes('ActionLogBody')
    && playFeedFile.includes('pf-card-token')
    && gameLogListFile.includes('<PlayFeedList log={log}')
    && !playFeedFile.includes('normalizeRow(item, generals, myFaction)'),
    'action-log-feed.ts / play-feed.tsx / 08-polish.css')

// 响应询问（等待你出【闪】等）只出现一处：半透明居中叠在中央最近出牌的牌面上，
// 手牌区的 AskBand 与中央独立横幅都不再重复同一句文案（无最近出牌时 CenterPlayFeed 才退回横幅）。
check('最近出牌最新一张不再单独放大加高（全部同高同宽）',
    !/\.center-play-card\s*\{[^}]*transform:\s*scale/.test(polishCss)
    && !/\.center-play-card\.latest\s*\{[^}]*transform:\s*scale/.test(polishCss)
    && polishCss.includes('--cp-card-h: clamp(88px, 17cqh, 190px)'),
    '08-polish.css')
check('响应询问文案只叠在中央最近出牌牌面（居中），不在手牌区与独立横幅重复',
    playFeedFile.includes('prompt?: string | null')
    && playFeedFile.includes('center-play-prompt')
    && playFeedFile.includes('PROMPT_OVERLAY_MAX_CHARS')
    && playFeedFile.includes('pending-response-banner${alert')
    && gamePage.includes('prompt={pendingResponse ? pendingResponseDescOf(')
    && !gamePage.includes('<div className={`pending-response-banner')
    && !askBandFile.includes('pendingResponseDescOf')
    && /\.center-play-prompt\s*\{[^}]*left:\s*50%[^}]*top:\s*50%[^}]*translate\(-50%,\s*-50%\)/.test(polishCss),
    'play-feed.tsx / GamePage.tsx / ask-band.tsx / 08-polish.css')

// 视角卡的身份文案按模式取（地主/农民 → 暖冷方 → 我方/敌方 → 主将/前锋），别在页面里再写一份
check('视角卡身份文案集中在 view-card',
    viewCard.includes('function roleLabelOf(') && !gamePage.includes("? '暖色方'"),
    'view-card.tsx 的 roleLabelOf')

// 单目标牌只剩一个合法目标时自动选中：必须问引擎的 targets，不能只按牌名猜
check('唯一合法目标自动选中走引擎 cardUseInfo',
    gamePage.includes('const soleLegalTargetFor =')
    && gamePage.includes('info.targets.length !== 1')
    && gamePage.includes('autoTargetIndexFor(card) ?? soleLegalTargetFor(card)')
    && (gamePage.includes('card.name === TrickCardName.BORROW_SWORD')
        || gamePage.includes('effectiveName === TrickCardName.BORROW_SWORD')),
    'GamePage.tsx 的 soleLegalTargetFor')

// 手牌「转化」角标按 selectors.ts 的转化技登记表判定，不能再用描述正则扫「视为」
// （管辂【稽疑】的“视为使用”会误伤满血【桃】）
check('手牌「转化」角标走 handConvertibleFilterOf 登记表，不再用描述正则',
    gamePage.includes('handConvertibleFilterOf(activeSkillDefs.map(')
    && !gamePage.includes('/当【|视为|可当/')
    && selectors.includes('HAND_CONVERSION_FILTER')
    && !selectors.includes('/当【|视为|可当/'),
    'GamePage.tsx 的 handCardVisual 或 selectors.ts 的 HAND_CONVERSION_FILTER')

// 技能转化牌面标注（龙怒/武圣等）：GamePage 派生 → HandArea 透传 → PlayingCard 渲染角标
{
    const handArea = read('pages', 'game', 'hand-area.tsx')
    check('手牌技能转化标注接通牌面：GamePage 传派生、手牌区透传、PlayingCard 渲染目标牌名与来源技能',
        gamePage.includes('cardConversion={handCardConversion}')
            && handArea.includes('conversion={conv}')
            && displayParts.includes('cf-conversion-tag')
            && displayParts.includes('conversion.skillName')
            && displayParts.includes('conversion.name'),
        '转化标注未从 GamePage 接到 HandArea / PlayingCard')
}

// “新开一局”弹窗提供同种子 / 换边（非热座、非爬塔）以及返回模式选择；ConfirmDialog 支持多选项
check('“新开一局”提供同种子与换边选项',
    gamePage.includes('const canRematch = !rogueMode && seed !== null')
    && gamePage.includes("label: '同种子'") && gamePage.includes("label: '换边'")
    && gamePage.includes('canRematch && !hotseat')
    && gamePage.includes('rematchLocalMatch({ seed, swapSide })')
    && gamePage.includes("label: '返回模式选择'")
    && read('components', 'ConfirmDialog.tsx').includes('choices?: ConfirmChoice[]')
    && read('components', 'ConfirmDialog.tsx').includes('request.choices.map'),
    'GamePage.tsx 新开一局 / ConfirmDialog.tsx 多选项')

// 解析层实测：一条弃置多张的日志必须合成一条动作（一组牌面），判定只取判定结果牌
{
    const mockGenerals = [
        { generalId: 'sunquan', alive: true, faction: 'warm' },
        { generalId: 'guojia', alive: true, faction: 'cool' },
    ] as any
    const parsed = recentCardPlaysFromLog([
        { timestamp: 1, seq: 1, text: '【孙权】使用了♠7【杀】' },
        { timestamp: 2, seq: 2, text: '【孙权】弃置了 3 张牌：♠7【杀】、♥3【闪】、♣2【八卦阵】' },
        { timestamp: 3, seq: 3, text: '【郭嘉】的♠6【乐不思蜀】判定：♠7【杀】' },
        { timestamp: 4, seq: 4, text: '【孙权】弃置【郭嘉】的♠9【闪】' },
        { timestamp: 5, seq: 5, text: '【孙权】展示了 2 张牌：♠7【杀】、♥3【闪】' },
        { timestamp: 6, seq: 6, text: '【孙权】【过河拆桥】弃了【郭嘉】的手牌♠9【闪】' },
        { timestamp: 7, seq: 7, text: '【孙权】【顺手牵羊】从【郭嘉】处拿了一张手牌♠7【杀】' },
        { timestamp: 8, seq: 8, text: '【孙权】发动【强易】，获得【郭嘉】的♥3【桃】' },
        { timestamp: 9, seq: 9, text: '【孙权】【顺手牵羊】从【郭嘉】判定区拿了【乐不思蜀】' },
        { timestamp: 10, seq: 10, text: '【族荀采】【点盏】本轮首次使用♠花色牌，横置其唯一目标，重铸2张手牌：♠4【闪】、♠8【杀】' },
    ] as any, mockGenerals, 10)
    const discard = parsed.find((p) => p.actionKind === 'discard' && p.cards.length === 3)
    const discardOther = parsed.find((p) => p.actionKind === 'discard' && p.targetSeats.includes(1))
    const dismantled = parsed.find((p) => p.actionKind === 'discard' && p.cards.some((c) => c.cardName === '闪' && c.value === 9))
    const stolen = parsed.find((p) => p.actionKind === 'gain' && p.cards.some((c) => c.cardName === '杀' && c.value === 7))
    const qiangyiGain = parsed.find((p) => p.actionKind === 'gain' && p.cards.some((c) => c.cardName === '桃' && c.value === 3))
    const virtualGain = parsed.find((p) => p.actionKind === 'gain' && p.cards.some((c) => c.cardName === '乐不思蜀' && !c.physical))
    const judge = parsed.find((p) => p.actionKind === 'judge')
    const play = parsed.find((p) => p.actionKind === 'play')
    const show = parsed.find((p) => p.actionKind === 'show')
    const recast = parsed.find((p) => p.action === '重铸')
    check('日志解析：弃置多张合成一张牌面集合，判定取结果牌',
        parsed.length === 10
        && discard?.cards.length === 3
        && discard.cards.map((c) => c.cardName).join('/') === '杀/闪/八卦阵'
        && discardOther?.cards.length === 1
        && discardOther.targetNames.join('/') === '郭嘉'
        && judge?.cards.length === 1
        && judge.cards[0].cardName === '杀'
        && judge.cards[0].value === 7
        && judge.action.includes('乐不思蜀')
        && play?.cards.length === 1
        && play.cards[0].value === 7
        && show?.cards.length === 2
        && recast?.cards.length === 2
        && recast.cards.map((c) => c.cardName).join('/') === '闪/杀'
        && recast.action === '重铸'
        && recast.actionKind === 'play',
        'center-card-plays.ts recentCardPlaysFromLog')
    check('日志解析：过河拆桥/顺手牵羊/强易把目标牌信息收进中央牌面',
        dismantled?.cards[0].cardName === '闪'
        && dismantled.cards[0].value === 9
        && dismantled.targetNames.join('/') === '郭嘉'
        && dismantled.action === '弃置'
        && stolen?.cards[0].cardName === '杀'
        && stolen.cards[0].value === 7
        && stolen.targetNames.join('/') === '郭嘉'
        && stolen.action === '获得'
        && qiangyiGain?.cards[0].cardName === '桃'
        && qiangyiGain.cards[0].value === 3
        && qiangyiGain.targetNames.join('/') === '郭嘉'
        && qiangyiGain.action === '获得'
        && virtualGain?.cards[0].cardName === '乐不思蜀'
        && virtualGain.targetNames.join('/') === '郭嘉'
        && virtualGain.cards[0].physical === false,
        'center-card-plays.ts 拆/顺/强易目标牌')
    // 右侧「最近行动」直接读完整日志：保留花色点数、目标与技能效果，同时过滤询问文案
    const feedRows = recentActionRowsFromLog([
        { seq: 1, text: '【孙权】对【郭嘉】使用了♠3【过河拆桥】', meta: { visual: 'use', actorSeat: 0, targetSeats: [1] } },
        { seq: 2, text: '【孙权】【过河拆桥】弃了【郭嘉】的手牌♠9【闪】' },
        { seq: 3, text: '【孙权】对【郭嘉】使用了♥5【顺手牵羊】', meta: { visual: 'use', actorSeat: 0, targetSeats: [1] } },
        { seq: 4, text: '【孙权】【顺手牵羊】从【郭嘉】处拿了一张手牌♠7【杀】' },
        { seq: 5, text: '【孙权】发动【强易】，获得【郭嘉】的♥3【桃】' },
        { seq: 6, text: '【孙权】可发动【强易】？' },
    ] as any, mockGenerals, 'warm' as any, 20)
    check('最近行动：保留拆/顺/强易的牌面细节并过滤询问文案',
        feedRows.length === 5
        && !feedRows.some((r) => r.body.includes('可发动'))
        && feedRows.some((r) => r.kind === 'discard' && r.body.includes('♠9【闪】') && r.targetSeats.includes(1))
        && feedRows.some((r) => r.kind === 'gain' && r.body.includes('♠7【杀】') && r.targetSeats.includes(1))
        && feedRows.some((r) => r.kind === 'skill' && r.body.includes('♥3【桃】') && r.targetSeats.includes(1))
        && feedRows.some((r) => r.kind === 'use' && r.body.includes('♠3【过河拆桥】') && r.targetSeats.includes(1))
        && feedRows.every((r) => r.actorName === '孙权'),
        'action-log-feed.ts recentActionRowsFromLog')
}

finishChecks('客户端视图口径检查')

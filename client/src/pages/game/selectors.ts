/**
 * 牌桌界面读取派生值的唯一入口。
 *
 * 这些值原先写在 `GamePage` 组件体里（组件函数体内联 IIFE），规则和渲染混在一起：
 * 想知道「手牌为什么变窄」「为什么最多只能选两张」「弃牌阶段为什么提示还需弃 3 张」，
 * 得在一万行 JSX 里翻。把它们提出来之后：输入即参数，纯函数，可单测、可在别处复用。
 *
 * 约定：这里只做「读状态 → 算结果」，不 setState、不读 store、不碰 DOM 之外的可变状态。
 * 需要浏览器测量的（手牌区宽度 `handWidth`）由调用方量好后传进来。
 */
import type { CSSProperties } from 'react'
import { ResponseType, type Card, type EquipZone, type GameState, type GeneralClientView, type GeneralInstance, type PendingResponse } from 'sgsoffline-shared'
import { BasicCardName, CardCategory, CardSuit, EquipSlot, TrickCardName } from 'sgsoffline-shared'
import { cardNameOf, isSlashName } from '../../engine/card-utils'
import { getGeneralById } from '../../engine/generals'
import { getAttackRange, getHandLimit } from '../../engine/game-state'
import { pendingCtx } from '../../engine/pending-context'
import { generalHasSkill } from '../../engine/skill-state'
import { conversionYangOf } from '../../engine/conversion-skill'

/**
 * 手牌展示顺序：整理手牌时拍下的牌序快照（`order`）优先，快照里没有的牌（新摸到的）
 * 按原顺序排在已整理部分之后；没整理过就原样返回。
 */
export function sortHandCards(hand: Card[], order: string[]): Card[] {
    if (order.length === 0) return hand
    const rank = new Map(order.map((id, i) => [id, i]))
    return [...hand].sort((a, b) => {
        const ra = rank.get(a.id)
        const rb = rank.get(b.id)
        if (ra === undefined && rb === undefined) return 0
        if (ra === undefined) return 1
        if (rb === undefined) return -1
        return ra - rb
    })
}

/**
 * 火攻弃牌阶段：只有与展示牌同花色的手牌可用。
 * 返回应当匹配的花色；不是火攻弃牌阶段（或不是自己的待响应）返回 undefined。
 */
export function fireAttackDiscardSuitOf(
    pending: PendingResponse | null | undefined,
    pendingIsMine: boolean,
): CardSuit | undefined {
    if (!pendingIsMine || !pending || pending.type !== ResponseType.FIRE_ATTACK_SHOW) return undefined
    const ctx = pendingCtx(pending)
    if (ctx.stage !== 'discard') return undefined
    return (ctx.shownCard as Card | undefined)?.suit
}

/** 手牌整理方式：类别 / 花色 / 点数；按钮上显示当前这一档 */
export type HandSortMode = 'category' | 'suit' | 'rank'
export const HAND_SORT_MODES: readonly HandSortMode[] = ['category', 'suit', 'rank']
export const HAND_SORT_MODE_LABEL: Record<HandSortMode, string> = {
    category: '类别',
    suit: '花色',
    rank: '点数',
}
export function nextHandSortMode(mode: HandSortMode): HandSortMode {
    const at = HAND_SORT_MODES.indexOf(mode)
    return HAND_SORT_MODES[(at + 1) % HAND_SORT_MODES.length]
}

const HAND_SUIT_ORDER: Record<string, number> = {
    [CardSuit.SPADE]: 0,
    [CardSuit.HEART]: 1,
    [CardSuit.CLUB]: 2,
    [CardSuit.DIAMOND]: 3,
}
function handSuitRank(card: Card): number {
    return HAND_SUIT_ORDER[card.suit as string] ?? 9
}
function handValueRank(card: Card): number {
    return Number(card.value ?? 0)
}

/**
 * 手牌整理：三种方式循环使用，结果都写回引擎作为真实手牌顺序。
 * - 类别：基本牌 → 锦囊牌 → 装备牌；基本牌内【闪】【桃】【酒】【杀】优先，同档保持原顺序。
 * - 花色：♠ → ♥ → ♣ → ♦，同花色内点数从小到大。
 * - 点数：A(1) → K(13) 从小到大，同点数按花色顺序稳定排列。
 */
export function arrangeHandCards(hand: Card[], mode: HandSortMode = 'category'): Card[] {
    if (mode === 'rank') {
        return hand
            .map((card, index) => ({ card, index }))
            .sort((a, b) => (handValueRank(a.card) - handValueRank(b.card))
                || (handSuitRank(a.card) - handSuitRank(b.card))
                || (a.index - b.index))
            .map(entry => entry.card)
    }
    if (mode === 'suit') {
        return hand
            .map((card, index) => ({ card, index }))
            .sort((a, b) => (handSuitRank(a.card) - handSuitRank(b.card))
                || (handValueRank(a.card) - handValueRank(b.card))
                || (a.index - b.index))
            .map(entry => entry.card)
    }
    const rankOf = (card: Card): number => {
        if (card.category === CardCategory.BASIC) {
            if (card.name === BasicCardName.DODGE) return 0
            if (card.name === BasicCardName.PEACH) return 1
            if (card.name === BasicCardName.WINE) return 2
            if (isSlashName(card.name)) return 3
            return 4
        }
        if (card.category === CardCategory.TRICK) return 10
        if (card.category === CardCategory.EQUIPMENT) return 20
        return 30
    }
    return hand
        .map((card, index) => ({ card, index, rank: rankOf(card) }))
        .sort((a, b) => (a.rank - b.rank) || (a.index - b.index))
        .map(entry => entry.card)
}

export interface HandCardMetrics {
    style: CSSProperties
    /** 每张牌露出的宽度不足六成：中间的竖排牌名已被盖住，改画左侧窄条信息列 */
    edge: boolean
    /** 叠压开始盖住牌面自带的牌名：顶部让出一条纸带，改显我们自己写的横排牌名 */
    band: boolean
    /** 压到极限仍放不下：窄条也会被盖住，改用紧凑清单视图 */
    listMode: boolean
}

/**
 * 手牌一多就压缩间距而不是缩牌面：牌面尺寸固定，逐步叠压直到放得下；
 * 压到牌面读不全时打开左侧窄条信息列，压到窄条也放不下时改显紧凑清单。
 * `width` / `height` 是手牌区实测宽高，未测量时传 0（按 900 宽、无高度约束算）。
 * 牌高优先吃满底边带剩下的高度（工具行下方不留空档），宽度按 76:108 同比推出来；
 * 还没量到高度时退回按宽度估的比例。
 */
export function handCardMetricsOf(count: number, width: number, height = 0): HandCardMetrics {
    const n = count
    // 兜底：未测量高度时按手牌区宽度估，76×108 为基准，最多 1.6 倍
    const fallbackScale = Math.max(1, Math.min(1.6, (width || 900) / 1000))
    // 手牌区实测高度减去 padding-top(6) 与选中牌抬升留白(8)：牌面尽量撑满但不顶出底边带
    const fitH = height > 96 ? height - 14 : 0
    const cardH = Math.round(fitH > 0 ? Math.min(fitH, 200) : 108 * fallbackScale)
    const cardW = Math.round(cardH * 76 / 108)
    const step = cardW + 6
    const available = Math.max(cardW, (width || 900) - 24)
    // 窄条列宽 ≈ 牌面 1.4em（牌高 / 10.8）：叠压最多压到刚好露全窄条，再压就只能看清单
    const edgeW = Math.round(cardH * 0.13)
    const maxOverlap = cardW - edgeW
    const needOverlap = n > 1 ? (n * step - available) / (n - 1) : 0
    // 放得下就不叠：留 6px 间隙（margin-left = -overlap，overlap 取负即正间距）；
    // 只有 张数 × (牌宽 + 6) 超过可用宽度时才开始叠压。
    const overlap = n > 1 ? Math.max(-6, Math.min(maxOverlap, needOverlap > 0 ? needOverlap : -6)) : 0
    const visibleW = n > 1 ? cardW - overlap : cardW
    return {
        style: {
            '--card-w': `${cardW}px`,
            '--card-h': `${cardH}px`,
            '--card-overlap': `${Math.round(overlap)}px`,
            minHeight: `${cardH + 10}px`,
        } as CSSProperties,
        edge: n > 1 && visibleW < cardW * 0.62,
        band: n > 1 && visibleW < cardW * 0.84,
        listMode: n > 1 && needOverlap > maxOverlap,
    }
}

/**
 * 弃牌阶段还需弃置的张数：手牌数 − 当前手牌上限。
 * 上限不能写成体力值——结营（+2）、巨贾、绝境、劫营这些加值都在 `getHandLimit` 里，
 * 用体力算会把「其实不用弃」的局面提示成还需弃几张。
 */
export function discardNeedOf(general: GeneralInstance | undefined, isDiscardPhase: boolean, isMyTurn: boolean): number {
    if (!general || !isDiscardPhase || !isMyTurn) return 0
    return Math.max(0, (general.hand?.length ?? 0) - getHandLimit(general))
}

export interface HandSelectionLimitInput {
    /** 只看“我该不该响应”的那个待响应（`respondPromptAllowed` 的返回值） */
    myPendingResponse: boolean
    pendingResponse: PendingResponse | null | undefined
    /** 待响应者的武将 id（义烈求桃要看它） */
    respondingGeneralId?: string
    isActionPhase: boolean
    isDiscardPhase: boolean
    isMyTurn: boolean
    /** 已激活的技能 id；未激活为 null */
    activeSkillId: string | null
    discardNeed: number
}

/** 单张 / 无限多选 */
const MANY = Infinity
const NONE = 0
/** 至少要选两张的技能（拿两张牌当一张用、或必须弃两张） */
const TWO = 2

/** 出牌阶段里能一次选多张牌的技能：`*` 表示不限张数，数字表示固定张数 */
const SKILL_SELECT_LIMIT: Record<string, number> = {
    sunquan_zhiheng: MANY,
    sunquan_jing_zhiheng: MANY,
    simayi_shen_zhiheng: MANY,
    liubei_rende: MANY,
    liubei_jie_rende: MANY,
    zhugeke_duwu: MANY,
    zumao_yinbing: MANY,
    chengji_tousui: MANY,
    // 蛮王（SP孟获）：弃任意张牌，张数决定结算前几项，必须能多选
    menghuo_sp_manwang: MANY,
    menghuo_manwang: MANY,
    // 忠义（关羽）：先选若干己方角色，再交等量张牌，手牌与目标两侧都放开
    guanyu_zhongyi: MANY,
    zhongyao_zu_chengqi: MANY,
    tianfeng_shi_ganggeng: MANY,
    xuhuang_xing_zhiyan: MANY,
    // 散谣（马谡）：弃若干张牌，对等量名体力最高角色造成伤害
    masu_sanyao: MANY,
    // 斩钉（族吴班）：将若干张牌当【杀】使用
    wuban_zu_zhanding: MANY,
    // 刃掣（谋祝融）：弃 X 张牌（X 为本回合弃牌堆【杀】数，至少 1）
    zhurong_mou_renche: MANY,
    // 巧策要选若干张祭掉，不提供牌就是放弃
    xunyou_qice: NONE,
    xunyou_zu_qice: NONE,
    duyu_sanchen: NONE,
    // 两张牌当一张用
    sunshangxiang_jieyin: TWO,
    equip_zhangba_spear: TWO,
    guyong_shenxing: TWO,
    guyong_jie_shenxing: TWO,
    huatuo_sp_miehai: TWO,
    zhaoyun_shen_longhun: TWO,
    huanjie_jianli: TWO,
    zhouchu_yilie: TWO,
    // 驰阵（诸葛尚）：可以一次选三张牌转化（最后一张手牌时也可单选）
    zhugeshan_chizhen: 3,
    // 颂词：目标手牌多于体力且目标是自己的时候要一次弃两张手牌，得能多选
    chenlin_songci: TWO,
    // 野破（刘繇）：「至少一张牌」当【桃】或【杀】，不限张数
    liuyao_yepo: MANY,
    // 乱击（界袁绍）：两张花色相同的手牌当【万箭齐发】
    yuanshao_jie_luanji_pick: TWO,
    // 神魅（神貂蝉）：双方各弃置任意张手牌
    diaochan_shen_shenmei_my_pick: MANY,
    diaochan_shen_shenmei_his_pick: MANY,
    // 谗逆（SP严夫人）：交给一名其他角色任意张手牌
    yanfuren_sp_channi: MANY,
    // 长标（界祝融）：将若干张手牌当一张无距离限制的【杀】使用
    zhurong_changbiao: MANY,
    // 断发（周舫）：弃置若干张黑色牌，然后摸等量张
    zhoufang_duanfa: MANY,
    // 飞军（王平）：弃置任意张牌（手牌或装备区）
    wangping_feijun: MANY,
    // 集军（数张梁）：弃置二至四张牌（手牌或装备区）并摸等量张
    shu_zhangliang_jijun: MANY,
    // 剑合（张华）：重铸至少两张同名牌或装备牌
    zhanghua_jianhe: MANY,
    // 明典（族陈群）：重铸若干张基本牌（每轮每个牌名限一次）
    chenqun_zu_mingdian: MANY,
    // 卸尾（管亥）：将两张手牌置于武将牌上
    guanhai_xiewan: TWO,
    // 据守（谋曹仁）：弃置至多两张牌（手牌或装备区）
    caoren_mou_jushou: TWO,
    // 其余首问选牌且可能一次选多张的主动技（只选 1 张的仍按默认）
    luxun_lianying: MANY,
    feiyi_yanru: MANY,
    xuwen_fuhui: TWO,
    wangguang_zu_lilun: TWO,
    sunchen_shi_nigu: MANY,
    yuanshao_jie_luanji: TWO,
    chentai_jiuxian: MANY,
    peixiu_juezhi: MANY,
    xuyou_chenglue: TWO,
    zhangte_shanyuan: TWO,
    simalang_quji: TWO,
    // 问锋（夏侯尚）：可令任意名其他角色各猜测
    xiahoushang_wenfeng: MANY,
}

/**
 * 当前情境下手牌最多能选中几张。
 *
 * 顺序即优先级：**响应优先**（出牌阶段也可能弹出响应，如贯石斧需弃 2 张）→ 弃牌阶段
 * 一次选到本轮需弃的张数（引擎既接受整批也接受分几次）→ 出牌阶段的技能上限 → 默认单选。
 */export function handSelectionLimitOf(input: HandSelectionLimitInput): number {
    const { myPendingResponse, pendingResponse, isActionPhase, isDiscardPhase, isMyTurn, activeSkillId, discardNeed } = input
    if (myPendingResponse && pendingResponse) {
        const ctx = pendingCtx(pendingResponse)
        const atLeast1 = (v: unknown) => Math.max(1, Number(v) || 1)
        // 4v4 开局置换：任意张手牌都可以选（也可以一张不选直接跳过）
        if (pendingResponse.type === ResponseType.FOUR_MULLIGAN) return MANY
        if (pendingResponse.type === ResponseType.BLOODY_KEEP_HAND) return 5
        if (pendingResponse.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ctx?.skillId === 'equip_stone_axe') return TWO
        if (pendingResponse.type === ResponseType.SKILL_GANGLIE_CHOICE) return TWO
        if (pendingResponse.type === ResponseType.SKILL_YIJI_DISTRIBUTE) return atLeast1(ctx?.remaining)
        if (pendingResponse.type === ResponseType.SKILL_YINGHUN_DISCARD) return atLeast1(ctx?.discardCount)
        if (pendingResponse.type === ResponseType.SKILL_MIJI_GIVE) {
            return ctx?.phase === 'cards' ? atLeast1(ctx?.count) : NONE
        }
        if (pendingResponse.type === ResponseType.SKILL_JINQU_DISCARD) return atLeast1(ctx?.discardCount)
        // 技能发动时要求先选牌（巧变/箜声等）：按询问声明的上限放开
        if (pendingResponse.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ctx?.cardSelectOnActivate) {
            return atLeast1(ctx.maxCards)
        }
        // 技能选牌/交牌：按上下文给的上限放开多选（下书展示、逆固弃牌、献图交牌等）
        if (pendingResponse.type === ResponseType.SKILL_PICK_CARD
            || pendingResponse.type === ResponseType.SKILL_GIVE_CARDS) {
            const limit = Number(ctx?.count ?? 1)
            return Number.isFinite(limit) && limit > 0 ? Math.max(1, limit) : MANY
        }
        // 义烈（周处）：求桃时可以把两张同色手牌当【桃】，因此放开到 2 张
        if (pendingResponse.type === ResponseType.PEACH_SAVE_ASK) {
            const skills = input.respondingGeneralId ? getGeneralById(input.respondingGeneralId)?.skills : undefined
            if (skills?.some((s) => s.id === 'zhouchu_yilie')) return TWO
        }
    }
    // 兜底的 `return 1` 是给“出牌阶段单选”用的，落在弃牌阶段就会一点第二张就被挡住
    if (isDiscardPhase && isMyTurn && !activeSkillId) return Math.max(1, discardNeed)
    if (isActionPhase) {
        if (!activeSkillId) return 1
        return SKILL_SELECT_LIMIT[activeSkillId] ?? 1
    }
    return 1
}

const RED = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
const BLACK = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
const DIAMOND = (c: Card) => c.suit === CardSuit.DIAMOND

/** 装备区五个槽位（含宝物），顺序即界面展示顺序 */
export const EQUIP_SLOTS = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const

/**
 * 哪些主动技能可以拿**装备区**的牌当手牌用：返回该技能的筛选条件，不登记即只能用红色牌/黑色牌这类具体规则。
 *
 * 这张表是引擎 `handleUseSkillImpl` 各 case 里「cardIds 从手牌还是手牌+装备区取」的界面镜像：
 * 引擎用 `findCardInHandOrEquip` / `removeCardFromHandOrEquip` / `detachCardFromHandOrEquip`
 * 收牌的主动技（除技能文本明确写「手牌」的），都必须在这里登记，否则按钮能点、装备栏却点不动。
 */
const EQUIP_SKILL_FILTER: Record<string, (card: Card) => boolean> = {
    // 黑色牌转化 / 弃置：奇袭、断粮、励行
    ganning_qixi: BLACK,
    xuhuang_duanliang: BLACK,
    xuhuang_jie_duanliang: BLACK,
    yujin_sp_lixing: BLACK,
    // ♦牌转化 / 弃置：国色（两种转化入口）、立牧
    daqiao_guose: DIAMOND,
    daqiao_jie_guose: DIAMOND,
    daqiao_jie_guose_discard: DIAMOND,
    liuyan_limu: DIAMOND,
    // 任意牌 / 弃一张牌 / 交给一张牌
    diaochan_lijian: () => true,
    diaochan_jie_lihun: () => true,
    sunquan_zhiheng: () => true,
    sunquan_jing_zhiheng: () => true,
    simayi_shen_zhiheng: () => true,
    huanggai_kurou: () => true,
    huanggai_jiangji_zhaxiang: () => true,
    sunshao_bizheng: () => true,
    jushou_jie_jianying: () => true,
    equip_zhangba_spear: () => true,
    guyong_shenxing: () => true,
    guyong_jie_shenxing: () => true,
    sunshangxiang_jie_jieyin: () => true,
    chenqun_pindi: () => true,
    chendeng_zhouxuan: () => true,
    chengji_tousui: () => true,
    guanyu_jie_yijue: () => true,
    handang_gongqi: () => true,
    huanjie_jianli: () => true,
    huatuo_sp_miehai: () => true,
    jiangqin_shangyi: () => true,
    liufeng_qinling: () => true,
    liuzhang_mou_renshan: () => true,
    lukai_xuanzhu: () => true,
    masu_sanyao: () => true,
    menghuo_sp_manwang: () => true,
    simayi_jing_jiaozhao: () => true,
    simayi_jing_jiaozhao_mod1: () => true,
    wuban_zu_zhanding: () => true,
    zhanghe_shan_xianzhu: () => true,
    zhaoyun_shen_longhun: () => true,
    zhaoyun_shi_zhenyi: () => true,
    zhugeshan_chizhen: () => true,
    zhurong_mou_renche: () => true,
    // 引兵（祖茂）：「任意张非基本牌」不含装备区限制，装备区的非基本牌同样可以置于武将牌上
    zumao_yinbing: (c) => c.category !== CardCategory.BASIC,
    // 野破（刘繇）：「至少一张牌」含装备区的牌
    liuyao_yepo: () => true,
    // 飞军（王平）：弃置任意张牌，含装备区
    wangping_feijun: () => true,
    // 集军（数张梁）：弃置二至四张牌，含装备区
    shu_zhangliang_jijun: () => true,
    // 据守（谋曹仁）：弃置至多两张牌，含装备区
    caoren_mou_jushou: () => true,
    // 强袭（界典韦）：「弃置一张武器牌」只收装备区里的武器
    dianwei_jie_qiangxi: (c) => c.equipSlot === EquipSlot.WEAPON,
    // 精弓（黄祖）：「将装备牌当杀」只收装备牌（手牌与装备区均可）
    huangzu_jinggong: (c) => c.category === CardCategory.EQUIPMENT,
}

/**
 * 手牌右下角「转化」角标的唯一依据：真正把这张牌**当另一张牌用**的主动技能。
 *
 * 每项是该技能能转化的牌面条件（技能文本里的「将（一张/若干张）某类牌当【某牌】使用」）。
 * 只“视为使用一张牌”、或把牌当弃置/拼点/交给他人这类费用的主动技（管辂【稽疑】、丁奉【奋迅】、
 * 陈宫【明策】等）不登记——否则满血【桃】这种直接不可用的牌会被误标成「转化」。
 * 新增转化类主动技时在这里补一行；条件写宽的会让用不上的牌亮起「转化」。
 */
export const HAND_CONVERSION_FILTER: Record<string, (card: Card) => boolean> = {
    // 红色牌当【杀】
    guanyu_wusheng: RED,
    guanping_sp_yiji: RED,
    // 任意牌 / 手牌当牌
    guanyu_sp_wusheng: () => true,
    wuban_zu_zhanding: () => true,
    jushou_jie_jianying: () => true,
    simayi_jing_jiaozhao: () => true,
    simayi_jing_jiaozhao_mod1: () => true,
    liuchen_zhanjue: () => true,
    liuyao_yepo: () => true,
    dongzhuo_jiuse: () => true,
    pangtong_jie_lianhuan: () => true,
    pangtong_lianhuan: () => true,
    wolong_huoji: (c) => RED(c),
    yanliang_shuangxiong: () => true,
    zhaoyun_shen_longhun: () => true,
    wangyun_zu_jiexuan: () => true,
    ganning_sp_qixi: () => true,
    huban_huiyun: () => true,
    zhangte_shanyuan: () => true,
    // 黑色牌当【过河拆桥】/【火攻】/【兵粮寸断】（断粮限非锦囊、励行限基本或装备）
    ganning_qixi: BLACK,
    wangguan_miaoyan: BLACK,
    xuhuang_duanliang: (c) => BLACK(c) && c.category !== CardCategory.TRICK,
    xuhuang_jie_duanliang: (c) => BLACK(c) && c.category !== CardCategory.TRICK,
    yujin_sp_lixing: (c) => BLACK(c) && (c.category === CardCategory.BASIC || c.category === CardCategory.EQUIPMENT),
    // ♦牌当【乐不思蜀】/【顺手牵羊】
    daqiao_guose: DIAMOND,
    daqiao_jie_guose: DIAMOND,
    liuyan_limu: DIAMOND,
    // 装备牌当【酒】
    yanfuren_changzui: (c) => c.category === CardCategory.EQUIPMENT,
}

/** 由当前可用主动技 id 取「这张手牌能否经技能转化」的筛选条件；没有转化技时为 null */
export function handConvertibleFilterOf(skillIds: ReadonlyArray<string>): ((card: Card) => boolean) | null {
    const filters = skillIds
        .map((id) => HAND_CONVERSION_FILTER[id])
        .filter((f): f is (card: Card) => boolean => !!f)
    if (filters.length === 0) return null
    return (card) => filters.some((f) => f(card))
}

/**
 * 手牌被技能「视为/转化为」另一张牌时的牌面标注（参照三国杀 OL：牌角带目标牌名 + 来源技能）。
 * inEffect=true 是当前已生效的转化（龙怒 / 禁酒 / 剑道 / 完杀 或已激活的转化技）；
 * inEffect=false 表示手里这张牌可经主动技转化，但技能还没点开。
 */
export interface HandCardConversion {
    /** 目标牌显示名，如「火杀」「雷杀」「杀」「决斗」「过河拆桥」 */
    name: string
    /** 来源技能显示名，如「龙怒」「武圣」 */
    skillName: string
    inEffect: boolean
}

export interface HandCardConversionInput {
    card: Card
    general: GeneralClientView | null | undefined
    activeSkillDefs?: ReadonlyArray<{ id: string; name: string }>
    activeSkillId?: string | null
    /** 当前回合角色（完杀需要判断 SP 贾诩的回合） */
    turnGeneral?: GeneralClientView | null
}

const DAMAGE_TRICK_NAMES = new Set<string>([
    String(TrickCardName.DUEL), String(TrickCardName.BARBARIANS),
    String(TrickCardName.ARROWS), String(TrickCardName.FIRE_ATTACK),
])

/** 主动转化技的固定目标牌名（动态的龙魂/解悬单独判断） */
const HAND_CONVERSION_TARGET: Record<string, string> = {
    guanyu_wusheng: '杀',
    guanping_sp_yiji: '杀',
    guanyu_sp_wusheng: '杀',
    wuban_zu_zhanding: '杀',
    jushou_jie_jianying: '基本牌',
    simayi_jing_jiaozhao: '基本牌',
    simayi_jing_jiaozhao_mod1: '任意牌',
    liuchen_zhanjue: '决斗',
    liuyao_yepo: '桃/杀',
    dongzhuo_jiuse: '酒',
    pangtong_jie_lianhuan: '铁索连环',
    pangtong_lianhuan: '铁索连环',
    wolong_huoji: '火攻',
    yanliang_shuangxiong: '决斗',
    wangyun_zu_jiexuan: '顺手牵羊',
    ganning_sp_qixi: '过河拆桥',
    huban_huiyun: '火攻',
    zhangte_shanyuan: '顺手牵羊',
    ganning_qixi: '过河拆桥',
    wangguan_miaoyan: '火攻',
    xuhuang_duanliang: '兵粮寸断',
    xuhuang_jie_duanliang: '兵粮寸断',
    yujin_sp_lixing: '兵粮寸断',
    daqiao_guose: '乐不思蜀',
    daqiao_jie_guose: '乐不思蜀',
    liuyan_limu: '乐不思蜀',
    yanfuren_changzui: '酒',
}

function conversionTargetForSkill(skillId: string, card: Card, general: GeneralClientView): string {
    if (skillId === 'zhaoyun_shen_longhun') {
        if (card.suit === CardSuit.HEART) return '桃'
        if (card.suit === CardSuit.DIAMOND) return '火杀'
        if (card.suit === CardSuit.CLUB) return '闪'
        if (card.suit === CardSuit.SPADE) return '无懈可击'
    }
    if (skillId === 'wangyun_zu_jiexuan') {
        return conversionYangOf(general as never, skillId) !== false ? '顺手牵羊' : '过河拆桥'
    }
    return HAND_CONVERSION_TARGET[skillId] ?? '转化'
}

/** 锁定 / 阶段性的「均视为」：当前已经生效的转化 */
function inEffectHandConversion(
    card: Card,
    general: GeneralClientView,
    turnGeneral?: GeneralClientView | null,
): { name: string; skillName: string } | undefined {
    const red = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    // 龙怒（神刘备·阳）：红色手牌视为火【杀】（桃/酒/装备仍按原牌使用）
    if (generalHasSkill(general, 'liubei_shen_longnu')) {
        if (general.longnuFirePhase && red
            && card.category !== CardCategory.EQUIPMENT
            && card.name !== BasicCardName.PEACH && card.name !== BasicCardName.WINE
            && card.name !== BasicCardName.POISON) {
            return { name: cardNameOf(String(BasicCardName.FIRE_SLASH)), skillName: '龙怒' }
        }
        // 龙怒（阴）：锦囊牌视为雷【杀】（无懈可击按原牌响应）
        if (general.longnuThunderPhase && card.category === CardCategory.TRICK
            && card.name !== TrickCardName.NEGATE) {
            return { name: cardNameOf(String(BasicCardName.THUNDER_SLASH)), skillName: '龙怒' }
        }
    }
    // 禁酒（界高顺）：自己的【酒】视为点数为 K 的【杀】
    if (generalHasSkill(general, 'gaoshun_jinjiu') && card.name === BasicCardName.WINE) {
        return { name: cardNameOf(String(BasicCardName.ATTACK)), skillName: '禁酒' }
    }
    // 剑道①（王越）：伤害类普通锦囊视为【决斗】
    if (generalHasSkill(general, 'wangyue_jiandao')
        && card.category === CardCategory.TRICK && String(card.trickType) !== 'delayed'
        && DAMAGE_TRICK_NAMES.has(String(card.name))
        && card.name !== TrickCardName.DUEL) {
        return { name: cardNameOf(String(TrickCardName.DUEL)), skillName: '剑道' }
    }
    // 完杀（SP贾诩）：其回合内其他角色的红色基本牌（闪/桃/酒）视为【杀】
    if (turnGeneral && generalHasSkill(turnGeneral, 'jiaxu_sp_wansha')
        && general.alive !== false && (general.hp === undefined || general.hp > 0)
        && card.category === CardCategory.BASIC && red
        && card.name !== BasicCardName.ATTACK && card.name !== BasicCardName.FIRE_SLASH
        && card.name !== BasicCardName.THUNDER_SLASH && card.name !== BasicCardName.ICE_SLASH) {
        return { name: cardNameOf(String(BasicCardName.ATTACK)), skillName: '完杀' }
    }
    return undefined
}

/** 手牌当前是否有牌面转化标注（锁定转化 / 已激活转化技 / 可经主动技转化） */
export function handCardConversionOf(input: HandCardConversionInput): HandCardConversion | undefined {
    const { card, general, activeSkillDefs = [], activeSkillId, turnGeneral } = input
    if (!general) return undefined
    const locked = inEffectHandConversion(card, general, turnGeneral)
    if (locked) return { ...locked, inEffect: true }
    if (activeSkillId) {
        const def = activeSkillDefs.find((s) => s.id === activeSkillId)
        const filter = HAND_CONVERSION_FILTER[activeSkillId]
        if (def && filter && filter(card)) {
            return { name: conversionTargetForSkill(activeSkillId, card, general), skillName: def.name, inEffect: true }
        }
    }
    for (const def of activeSkillDefs) {
        const filter = HAND_CONVERSION_FILTER[def.id]
        if (filter && filter(card)) {
            return { name: conversionTargetForSkill(def.id, card, general), skillName: def.name, inEffect: false }
        }
    }
    return undefined
}

export interface EquipSelectInput {
    activeSkillId: string | null
    /** 此刻是否在为自己响应（页面上的 `myPendingResponse && isViewingResponding`） */
    isResponding: boolean
    pendingResponse: PendingResponse | null | undefined
    /** 只读：用于查响应者是谁（救主/急救、缓释/鬼道、动虚），以及候选是否含装备区的牌 */
    responders: Array<{ generalId: string; dongxuYang?: boolean; equip?: EquipZone }>
    /** 当前查看武将的性别：酒色只认女性角色装备区的牌 */
    viewingGender?: string
}

/**
 * 技能激活或响应时，装备区的牌能不能当手牌选中：返回筛选条件，`null` 表示「本情境不展示装备区」。
 *
 * 这些规则全是引擎侧的协议知识（谁在响应、哪个技能允许装备牌），原先内联在手牌区的 JSX 里，
 * 读的人得先翻一遍结算才知道为什么某张装备可以点。搬到这里后，规则与渲染分开，
 * 新增「可用装备牌」的技能只加一行表项。
 */
export function equipSelectFilterOf(input: EquipSelectInput): ((card: Card) => boolean) | null {
    const { activeSkillId, isResponding, pendingResponse } = input
    if (activeSkillId) {
        // 酒色（界董卓）：手牌之外，只有女性角色装备区里的牌能当【酒】；
        // 查看男角色时整栏不可点，省得玩家点了才被引擎拒
        if (activeSkillId === 'dongzhuo_jiuse') return input.viewingGender === 'female' ? () => true : null
        return EQUIP_SKILL_FILTER[activeSkillId] ?? null
    }
    if (!isResponding || !pendingResponse) return null
    const responder = input.responders[pendingResponse.targetGeneralIndex]
    const ctx = pendingCtx(pendingResponse)
    switch (pendingResponse.type) {
        case ResponseType.PEACH_SAVE_ASK:
            // 救主（赵襄）可用任意牌，急救（华佗）只红色牌
            if (responder?.generalId === 'zhaoyun_jing') return () => true
            if (responder?.generalId === 'huatuo') return RED
            return null
        case ResponseType.JUDGE_INTERVENE:
            // 缓释（诸葛瑾）任意牌（含装备区）；鬼道（张角）只黑色牌
            if (ctx.zhugejin_huanshi_ownerIndex !== undefined) return () => true
            if (responder?.generalId === 'zhangjiao') return BLACK
            return null
        case ResponseType.SKILL_ACTIVATE_CONFIRM: {
            if (ctx.skillId === 'equip_stone_axe') return () => true
            // 通用前置输入：候选清单里带了装备区的牌才放行装备栏（猝袭「弃置一张牌」、绝烈「弃置 X 张牌」）
            const ids = ctx.cardSelectOnActivate ? (ctx.candidateCardIds as string[] | undefined) : undefined
            if (!ids || !responder?.equip) return null
            const hasEquip = Object.values(responder.equip).some((c) => !!c && ids.includes(c.id))
            return hasEquip ? (card) => ids.includes(card.id) : null
        }
        case ResponseType.SKILL_GIVE_CARDS:
            // 谦雅（孙乾）：任意张牌，装备区也可交出去
            return ctx.allowEquip ? () => true : null
        case ResponseType.SKILL_PICK_CARD: {
            // 候选清单里带了装备区的牌才放行装备栏（与 SKILL_ACTIVATE_CONFIRM 同一口径）：
            // 峻攻弃牌、绝围弃/重铸装备、诱阙（秀备）拼点、倨傲/玄注/捷思等候选含装备区的询问，
            // 引擎按 candidateCardIds 收牌，前端只看 allowEquip 会把整栏装备点灰。
            const ids = Array.isArray(ctx.candidateCardIds) ? (ctx.candidateCardIds as string[]) : undefined
            if (ids && responder?.equip) {
                const equipIds = new Set(Object.values(responder.equip).filter((c): c is Card => !!c).map((c) => c.id))
                if (ids.some((id) => equipIds.has(id))) return (card) => ids.includes(card.id)
            }
            // 笔伐（陈琳）：「一张牌」含装备区；引兵（祖茂）：出牌阶段结束时引擎二次询问置牌，
            // 候选本身就含装备区的非基本牌
            if (ctx.allowEquip) return () => true
            return ctx.skillId === 'zumao_yinbing' ? (card) => card.category !== CardCategory.BASIC : null
        }
        case ResponseType.DODGE:
            // 动虚（族陈泰·阳）：从自己装备区选一张牌移到其他角色装备区
            return responder?.generalId === 'chentai_zu' && responder.dongxuYang !== false ? () => true : null
        default:
            return null
    }
}

/** 按筛选条件挑出装备区的牌（顺序固定为武器/防具/+1马/-1马） */
export function equipCardsOf(
    equip: Partial<Record<(typeof EQUIP_SLOTS)[number], Card | null | undefined>> | undefined,
    filter: ((card: Card) => boolean) | null,
): Card[] {
    if (!equip || !filter) return []
    const out: Card[] = []
    for (const slot of EQUIP_SLOTS) {
        const card = equip[slot]
        if (card && filter(card)) out.push(card)
    }
    return out
}

export interface ActiveSkillSelectionInput {
    activeSkillId: string | null
    /** 本地引擎状态；拿不到时返回 null，由调用方降级为不限制 */
    state: GameState | null | undefined
    selfIndex?: number
    /** 已选中的手牌/装备牌 id，用于“第二张必须与第一张同花色/同名”等动态灰置 */
    selectedCardIds?: readonly string[]
}

const ownCardsInAreas = (g: GeneralInstance): boolean =>
    (g.hand?.length ?? 0) > 0
    || Object.values(g.equip ?? {}).some(Boolean)
    || (g.judgeZone?.length ?? 0) > 0

/**
 * 主动技「首问选目标」时哪些角色可选：约束与结算层同口径。
 * 返回 null 表示不需要额外限制（调用方保留原有规则）；返回后，未通过的角色应置灰且不可点选。
 */
export function activeSkillTargetFilterOf(input: ActiveSkillSelectionInput): ((index: number) => boolean) | null {
    const { activeSkillId, state } = input
    if (!activeSkillId || !state) return null
    const selfIdx = input.selfIndex ?? state.activeGeneralIndex
    const self = state.generals[selfIdx]
    if (!self?.alive) return null
    const alive = (i: number) => !!state.generals[i]?.alive
    const other = (i: number) => i !== selfIdx && alive(i)
    const hand = (i: number) => state.generals[i]?.hand?.length ?? 0
    const hasHand = (i: number) => hand(i) > 0
    switch (activeSkillId) {
        // ── 有手牌 / 拼点对象 ──
        case 'guanhai_youque':
        case 'lukang_zu_gucheng':
        case 'pangtong_sp_guolun':
        case 'wangling_mibei':
        case 'xinxianying_caijian':
        case 'zhangni_juanwang':
        case 'simazhao_qiantun':
        case 'zhugejin_mou_taozhou':
            return (i) => other(i) && hasHand(i)
        case 'xuyou_sp_jinmie':
            return (i) => other(i) && hand(i) > (self.hand?.length ?? 0)
        case 'xuyou_sp_qingxi':
            return (i) => other(i) && hand(i) < (self.hand?.length ?? 0)
        case 'sunshangxiang_xing_guiji': {
            return (i) => {
                if (!other(i)) return false
                const g = state.generals[i]
                const gender = getGeneralById(g.generalId)?.gender
                return gender === 'male' && hand(i) < (self.hand?.length ?? 0)
            }
        }
        case 'liulanzhi_xiangfu': {
            const selfGender = getGeneralById(self.generalId)?.gender
            return (i) => {
                if (!other(i)) return false
                const g = state.generals[i]
                return getGeneralById(g.generalId)?.gender !== selfGender
            }
        }
        // ── 有装备 / 有手牌 / 体力值 / 标记约束 ──
        case 'buzhi_dingpan':
            return (i) => alive(i) && Object.values(state.generals[i].equip ?? {}).some(Boolean)
        case 'caozhen_mingfa':
            return (i) => alive(i) && (state.generals[i].hp ?? 0) > 1
        case 'zhanghu_cuijian':
            return (i) => alive(i) && hasHand(i)
        case 'zhangbao_shoufu':
            return (i) => other(i) && !(state.generals[i] as any).zhangbaoLuCard
        case 'chendeng_sp_yingshuo':
            return (i) => other(i) && getAttackRange(self, state.generals[i], state.generals).inRange
        case 'dengai_shan_piqi': {
            const used = new Set<number>((self as any).piqiTargets ?? [])
            const qicai = generalHasSkill(self, 'huangyueying_qicai')
            return (i) => other(i) && !used.has(i) && ownCardsInAreas(state.generals[i])
                && (qicai || getAttackRange(self, state.generals[i], state.generals).distance <= 1)
        }
        // ── “一名角色”（可含自己） ──
        case 'guanhai_xiewan':
        case 'jushou_mou_zuojun':
        case 'luyusheng_zu_shixi':
        case 'pengyang_xiaofan':
        case 'yangxiu_zu_jiewu':
        case 'zhangyu_xiangchen':
        case 'xusheng_pojun':
        case 'chenlin_songci':
        case 'sunshao_bizheng':
        case 'kuailiang_shenshi':
        case 'yangfeng_xuetu':
        case 'feishi_anzuo':
        case 'wangchang_zu_kaiji':
        case 'zhouyu_shan_xianger':
        case 'xinxianying_jieji':
        case 'zhangjiao_zhi_tianqi':
            return (i) => alive(i)
        // ── 明确“一名其他角色” ──
        case 'lujing_zu_tanfeng':
            return (i) => other(i) && getAttackRange(self, state.generals[i], state.generals).inRange
        case 'wangchang_zu_kaiji': {
            const round = state.roundSerial ?? 0
            const used = (self as any).kaijiTargetsRound ?? {}
            return (i) => alive(i) && used[String(i)] !== round
        }
        // ── “一名角色”（可含自己） ──
        case 'guanhai_xiewan':
        case 'jushou_mou_zuojun':
        case 'luyusheng_zu_shixi':
        case 'pengyang_xiaofan':
        case 'yangxiu_zu_jiewu':
        case 'zhangyu_xiangchen':
        case 'xusheng_pojun':
        case 'chenlin_songci':
        case 'sunshao_bizheng':
        case 'kuailiang_shenshi':
        case 'yangfeng_xuetu':
        case 'feishi_anzuo':
        case 'zhouyu_shan_xianger':
        case 'xinxianying_jieji':
        case 'zhangjiao_zhi_tianqi':
            return (i) => alive(i)
        // ── 明确“一名其他角色” ──
        case 'wanghun_zu_fuxun':
        case 'wangling_zu_bolong':
        case 'wanglun_zu_qiuxin':
        case 'xuncai_zu_lieshi':
        case 'zhuji_jiezhu':
        case 'caoxing_liushi':
        case 'liuqi_sp_wenji':
        case 'dongyun_xing_zhengting':
        case 'gongsunzan_mou_baojing':
        case 'caiwenji_sp_linglong':
        case 'furong_yilie':
        case 'wufu_zhonge':
        case 'zhangmancheng_luecheng':
        case 'yanfuren_sp_channi':
        case 'simazhao_weisi':
        case 'xumu_yanjiao':
        case 'huangchengyan_jiezhen':
        case 'fuqian_pojiang':
        case 'xuncan_zu_fushen':
            return (i) => other(i)
        case 'xiahoushang_wenfeng':
            return (i) => other(i)
        default:
            return null
    }
}

/**
 * 主动技「首问选牌」时哪些手牌/装备可选：
 * 返回 null 表示不额外限制；未通过的牌调用方应置灰并禁止点选。
 */
export function activeSkillCardFilterOf(input: ActiveSkillSelectionInput): ((card: Card) => boolean) | null {
    const { activeSkillId, state } = input
    if (!activeSkillId || !state) return null
    const selfIdx = input.selfIndex ?? state.activeGeneralIndex
    const self = state.generals[selfIdx]
    if (!self) return null
    const hand = self.hand ?? []
    const handIds = new Set(hand.map(c => c.id))
    const handOnly = (card: Card) => handIds.has(card.id)
    const selected = (input.selectedCardIds ?? [])
        .map(id => hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    switch (activeSkillId) {
        case 'zhongyao_sp_huomo':
        case 'dongbai_lianzhu':
            return (c) => handOnly(c) && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        case 'luxun_lianying':
        case 'feiyi_yanru':
        case 'xuwen_fuhui':
        case 'zhugeguo_zu_fuyao':
        case 'menghuo_mou_jixu':
        case 'peixiu_juezhi':
        case 'gaoding_pantan':
        case 'heyan_qingtan':
        case 'weifeng_huozhong':
        case 'xuyou_chenglue':
        case 'chentai_jiuxian':
        case 'zhenji_shan_chengxian':
        case 'zhangte_liangzi':
        case 'zhangte_shanyuan':
        case 'simalang_quji':
            return handOnly
        case 'wangguang_zu_lilun': {
            // 重铸两张牌名相同的牌：不足两张的牌名直接置灰；已选第一张后只亮同名牌
            const counts = new Map<string, number>()
            for (const c of hand) counts.set(String(c.name), (counts.get(String(c.name)) ?? 0) + 1)
            if (selected.length > 0) {
                const want = String(selected[0].name)
                return (c) => handOnly(c) && String(c.name) === want
            }
            return (c) => handOnly(c) && (counts.get(String(c.name)) ?? 0) >= 2
        }
        case 'sunchen_shi_nigu': {
            // 花色不能重复：已选花色的其余手牌置灰
            const usedSuits = new Set(selected.map(c => c.suit))
            return (c) => handOnly(c) && !usedSuits.has(c.suit)
        }
        case 'yuanshao_jie_luanji': {
            // 两张同花色手牌：同花色不足两张的牌置灰；已选第一张后只亮同花色
            const counts = new Map<CardSuit, number>()
            for (const c of hand) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1)
            if (selected.length > 0) {
                const want = selected[0].suit
                return (c) => handOnly(c) && c.suit === want
            }
            return (c) => handOnly(c) && (counts.get(c.suit) ?? 0) >= 2
        }
        case 'huangzu_jinggong':
            return (c) => c.category === CardCategory.EQUIPMENT
        default:
            return null
    }
}

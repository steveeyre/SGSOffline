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
import { ResponseType, type Card, type EquipZone, type GeneralInstance, type PendingResponse } from 'sgsoffline-shared'
import { CardCategory, CardSuit } from 'sgsoffline-shared'
import { getGeneralById } from '../../engine/generals'
import { getHandLimit } from '../../engine/game-state'
import { pendingCtx } from '../../engine/pending-context'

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
    // 蛮王：置任意张手牌当“蛮”，张数决定结算前几项，必须能多选
    menghuo_manwang: MANY,
    // 忠义（关羽）：先选若干己方角色，再交等量张牌，手牌与目标两侧都放开
    guanyu_zhongyi: MANY,
    zhongyao_zu_chengqi: MANY,
    tianfeng_shi_ganggeng: MANY,
    xuhuang_xing_zhiyan: MANY,
    // 巧策要选若干张祭掉，不提供牌就是放弃
    xunyou_qice: NONE,
    xunyou_zu_qice: NONE,
    duyu_sanchen: NONE,
    // 两张牌当一张用
    sunshangxiang_jieyin: TWO,
    equip_zhangba_spear: TWO,
    guyong_shenxing: TWO,
    guyong_jie_shenxing: TWO,
    zhouchu_yilie: TWO,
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

/** 装备区四个槽位，顺序即界面展示顺序 */
export const EQUIP_SLOTS = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const

/** 哪些主动技能可以拿**装备区**的牌当手牌用：返回该技能的筛选条件，不登记即只能用红色牌/黑色牌这类具体规则 */
const EQUIP_SKILL_FILTER: Record<string, (card: Card) => boolean> = {
    ganning_qixi: (c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB,
    diaochan_lijian: () => true,
    xuhuang_duanliang: (c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB,
    xuhuang_jie_duanliang: (c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB,
    yujin_sp_lixing: (c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB,
    daqiao_guose: (c) => c.suit === CardSuit.DIAMOND,
    sunquan_zhiheng: () => true,
    sunquan_jing_zhiheng: () => true,
    simayi_shen_zhiheng: () => true,
    huanggai_kurou: () => true,
    huanggai_jie_kurou: () => true,
    jushou_jie_jianying: () => true,
    equip_zhangba_spear: () => true,
    // 引兵（祖茂）：「任意张非基本牌」不含装备区限制，装备区的非基本牌同样可以置于武将牌上
    zumao_yinbing: (c) => c.category !== CardCategory.BASIC,
    // 野破（刘繇）：「至少一张牌」含装备区的牌
    liuyao_yepo: () => true,
}

const RED = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
const BLACK = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB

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
        case ResponseType.SKILL_PICK_CARD:
            // 笔伐（陈琳）：「一张牌」含装备区；引兵（祖茂）：出牌阶段结束时引擎二次询问置牌，
            // 候选本身就含装备区的非基本牌
            if (ctx.allowEquip) return () => true
            return ctx.skillId === 'zumao_yinbing' ? (card) => card.category !== CardCategory.BASIC : null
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

/**
 * 技能实现：SP钟繇。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 活墨（SP钟繇）：出牌阶段主动技，每回合限一次。先挑一张黑色手牌扣到牌堆顶，
 *   再选「当什么牌使用」：本次实现开放【杀】/【桃】/【酒】三张基本牌，花色沿用所扣的实体牌
 *   （文本「同花色的基本牌」）。
 *   【差异】「仅存在黑色实体的普通锦囊牌」这一半未开放：这些锦囊要逐个接目标筛选
 *   （决斗 / 过河 / 顺手 / 借刀杀人）或全桌结算（南蛮 / 万箭），与基本牌分支的询问深度不同，
 *   本次实现先只做基本牌；牌名条件与目标条件都写在 `HUMO_SP_TRICKS` 常量里备查。
 *   扣置的实体牌在用完后从弃牌堆取回、放回牌堆顶；「然后从牌堆底摸一张牌」在发起用牌后
 *   立刻结算（不等【杀】/【桃】的响应窗口收完）。
 *
 * 佐定（SP钟繇）：用牌拦截钩子。任意角色使用「黑桃实体牌」指定目标时接管：
 *   先问 SP钟繇 是否发动；发动则令第一个目标摸一张牌并翻开——黑色⇒取消该目标
 *   （把目标摘掉后重新 `dispatchCardUse`，只剩它一个就整张作废），红色⇒SP钟繇弃一张牌。
 *   【差异】多目标牌只处理第一个目标（逐目标询问会把一次用牌拉成 N 段长面板）。
 *
 * 挥毫（SP钟繇）：发动「佐定」后检查「本局使用过所有基本牌 + 仅存在黑色实体的普通锦囊牌」，
 *   满足就重置「活墨」。用牌钩子把牌名记进 `zhongyaoSpUsed`；所需牌名清单见 `HUIHAO_REQUIRED`
 *   （按本作牌表取：4 张基本牌 + 黑桃/梅花实体的普通锦囊）。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { drawForGeneral } from './damage'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerCardUsedHook } from './card-used-hooks'

export const HUMO_SP = 'zhongyao_sp_huomo'
export const ZUODING_SP = 'zhongyao_sp_zuoding'
export const HUIHAO = 'zhongyao_sp_huihao'

/** 活墨开放的基本牌（牌名 → 是否需要选目标） */
const HUMO_SP_BASICS: Array<{ name: BasicCardName; label: string; needTarget: boolean }> = [
    { name: BasicCardName.ATTACK, label: '【杀】', needTarget: true },
    { name: BasicCardName.PEACH, label: '【桃】', needTarget: false },
    { name: BasicCardName.WINE, label: '【酒】', needTarget: false },
]

/** 仅存在黑色实体的普通锦囊：本次实现只留作登记，未开放（见文件头差异） */
const HUMO_SP_TRICKS = [
    'duel', 'barbarians', 'arrows', 'draw_two', 'dismantle', 'snatch', 'borrow_sword',
] as const

/** 挥毫所需牌名：基本牌 4 种 + 上述黑色锦囊 */
export const HUIHAO_REQUIRED = [
    BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH, BasicCardName.WINE,
    ...HUMO_SP_TRICKS,
] as string[]

interface ZhongyaoSpDeps {
    /** 佐定：摘掉目标后重新进入用牌流程 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    /** 活墨：挑「杀」的目标 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 活墨：把扣置的牌当基本牌用出去 */
    handleBasicCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    /** 活墨：合法的【杀】目标下标 */
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    /** 佐定红色分支：挑要弃的牌 */
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts?: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
}

let deps: ZhongyaoSpDeps

export function initZhongyaoSpSkills(injected: ZhongyaoSpDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// SP钟繇：活墨
// ═════════════════════════════════════

function blackCardsOf(general: GeneralInstance): Card[] {
    return general.hand.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
}

registerSkillHandler(HUMO_SP, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.huomoSpTurn !== undefined && general.huomoSpTurn === (state.turnSerial ?? 0)) {
        return { error: '本回合已经发动过【活墨】' }
    }
    const blacks = blackCardsOf(general)
    if (blacks.length === 0) return { error: '没有黑色手牌' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: HUMO_SP, skillName: '活墨',
            description: '选择一张黑色牌扣置于牌堆顶',
            count: 1, minCount: 1,
            candidateCardIds: blacks.map(c => c.id),
        },
    })
})

function drawFromBottom(state: GameState, general: GeneralInstance): void {
    if (state.deck.length === 0) return
    const card = state.deck.pop()!
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【活墨】从牌堆底摸一张牌`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, HUMO_SP, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? []
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return { error: '请选择一张黑色手牌' }
    if (card.suit !== CardSuit.SPADE && card.suit !== CardSuit.CLUB) {
        return { error: '【活墨】只能扣置黑色牌' }
    }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter(c => c.id !== card.id)
    state.deck.unshift(card)
    addLog(state, `【${getGeneralName(general)}】【活墨】将${card.suit === CardSuit.SPADE ? '♠' : '♣'}${card.name}扣置于牌堆顶`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${HUMO_SP}_use`, skillName: '活墨',
            description: '视为使用一张同花色基本牌',
            options: HUMO_SP_BASICS.map(b => ({ action: String(b.name), label: b.label })),
            // 牌已经扣到牌堆顶了，这一步没有"不发动"：要么选牌名用出去，要么由 handler 还原
            mandatory: true,
            zhongyao_sp_huomo_pickCardId: card.id,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${HUMO_SP}_use`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HUMO_SP)
    const action = data.action as string | undefined
    const picked = ctx.zhongyao_sp_huomo_pickCardId
    state.pendingResponseQueue.shift()
    const option = HUMO_SP_BASICS.find(b => String(b.name) === action)
    if (!option) {
        // 扣置已经发生（牌在牌堆顶、手牌少了一张）：点「放弃」或传了非法牌名时把它还回手里，
        // 否则玩家点一下不发动就白丢一张牌，而且这张牌永远躺在牌堆顶。
        if (picked) {
            const back = state.deck.findIndex(c => c.id === picked)
            if (back >= 0) general.hand.push(state.deck.splice(back, 1)[0])
            addLog(state, `【${getGeneralName(general)}】【活墨】取消发动，扣置的牌已收回`)
        }
        if (action !== 'decline') return { error: '【活墨】选择的牌名无效' }
        return
    }
    if (!picked || !state.deck.some(c => c.id === picked)) {
        addLog(state, '【活墨】扣置的牌已不在牌堆顶')
        return
    }
    if (option.needTarget) {
        const candidates = deps.slashTargetIndices(state, general)
        if (candidates.length === 0) return { error: '【活墨】没有合法的【杀】目标' }
        deps.askChooseTarget(state, general, `${HUMO_SP}_target`, '活墨',
            '选择【杀】的目标', candidates, { zhongyao_sp_huomo_pickCardId: picked, zhongyao_sp_huomo_name: String(option.name) })
        return
    }
    useHumoAs(state, general, picked, option.name, [general])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${HUMO_SP}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HUMO_SP)
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? pendingCtx(pending).targetIndex
    const picked = ctx.zhongyao_sp_huomo_pickCardId
    const humoName = ctx.zhongyao_sp_huomo_name
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx as number] : undefined
    if (!target?.alive) return { error: '请选择【杀】的目标' }
    if (!picked || !humoName) return
    useHumoAs(state, general, picked, humoName as BasicCardName, [target])
}) as ResponseHandler)

/** 把牌堆顶的扣置牌当基本牌用出去：发起用牌 → 实体牌回牌堆顶 → 牌堆底摸一张 */
function useHumoAs(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    name: BasicCardName,
    targets: GeneralInstance[],
): void {
    const deckIdx = state.deck.findIndex(c => c.id === cardId)
    if (deckIdx < 0) return
    const source = state.deck.splice(deckIdx, 1)[0]
    general.huomoSpTurn = state.turnSerial ?? 0
    const converted: Card = {
        ...source,
        name,
        category: CardCategory.BASIC,
        nature: undefined,
        trickType: undefined,
        virtual: true,
    }
    // 先暂时放回手牌，走基本牌的常规入口（它会把手牌里的这张实体牌结算掉）
    general.hand.push(source)
    const handIdx = general.hand.length - 1
    const outcome = deps.handleBasicCard(state, general, converted, handIdx, targets)
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(general)}】【活墨】无法使用：${outcome.error}`)
        return
    }
    // 实体牌按文本回到牌堆顶，而不是进弃牌堆
    const dumpIdx = state.discard.findIndex(c => c.id === source.id)
    if (dumpIdx >= 0) state.discard.splice(dumpIdx, 1)
    state.deck.unshift({ ...source, virtual: undefined })
    addLog(state, `【${getGeneralName(general)}】【活墨】将一张黑色牌置于牌堆顶，视为使用【${name === BasicCardName.ATTACK ? '杀' : name === BasicCardName.PEACH ? '桃' : '酒'}】`)
    drawFromBottom(state, general)
}

// ═════════════════════════════════════
// SP钟繇：佐定
// ═════════════════════════════════════

registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__zuodingResume) return false
    if (card.suit !== CardSuit.SPADE) return false
    if (card.virtual) return false
    if (targets.length === 0) return false
    const zd = state.generals.find(g => g.alive && hasSkill(g, ZUODING_SP))
    if (!zd) return false
    const zdIdx = indexOfGeneral(state, zd)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: zdIdx,
        context: {
            skillId: ZUODING_SP, skillName: '佐定',
            description: `${card.name}指定目标：令其摸一张牌并亮出，黑色取消该目标 / 红色你弃一张牌`,
            options: [
                { action: 'activate', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            zhongyao_sp_zuoding_cardId: card.id,
            zhongyao_sp_zuoding_userIndex: indexOfGeneral(state, user),
            zhongyao_sp_zuoding_targetIndex: indexOfGeneral(state, targets[0]),
        },
    })
    return true
})

type ZuodingContext = {
    zhongyao_sp_zuoding_cardId?: string
    zhongyao_sp_zuoding_userIndex?: number
    zhongyao_sp_zuoding_targetIndex?: number
}

function resumeZuoding(
    state: GameState,
    ctx: ZuodingContext,
    removeTarget: boolean,
): void {
    const cardId = ctx.zhongyao_sp_zuoding_cardId
    const userIdx = ctx.zhongyao_sp_zuoding_userIndex
    const targetIdx = ctx.zhongyao_sp_zuoding_targetIndex
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    if (!cardId || !user || targetIdx === undefined) return
    const idx = user.hand.findIndex(c => c.id === cardId)
    if (idx < 0) {
        addLog(state, '【佐定】要重新结算的牌已不在手牌里')
        return
    }
    const card = user.hand[idx]
    const remain = removeTarget ? [] : [state.generals[targetIdx]].filter(g => g?.alive)
    if (remain.length === 0) {
        user.hand.splice(idx, 1)
        state.discard.push(card)
        addLog(state, `【${getGeneralName(user)}】的${card.name}被【佐定】取消`)
        return
    }
    deps.dispatchCardUse(state, user, card, idx, remain as GeneralInstance[], { __zuodingResume: true })
}

function checkHuihao(state: GameState, zd: GeneralInstance): void {
    if (!hasSkill(zd, HUIHAO)) return
    const used = new Set(zd.zhongyaoSpUsed ?? [])
    if (!HUIHAO_REQUIRED.every(name => used.has(name))) return
    if (zd.huomoSpTurn === undefined) return
    zd.huomoSpTurn = undefined
    addLog(state, `【${getGeneralName(zd)}】【挥毫】本局已用遍基本牌与黑色锦囊，重置【活墨】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZUODING_SP, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUODING_SP)
    state.pendingResponseQueue.shift()
    if (data.action !== 'activate') {
        resumeZuoding(state, ctx, false)
        return
    }
    const targetIdx = ctx.zhongyao_sp_zuoding_targetIndex
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) {
        resumeZuoding(state, ctx, false)
        return
    }
    const drawn = drawForGeneral(state, target, 1)
    const revealed = drawn[0]
    if (!revealed) {
        resumeZuoding(state, ctx, false)
        checkHuihao(state, general)
        return
    }
    target.hand.push(revealed)
    const isBlack = revealed.suit === CardSuit.SPADE || revealed.suit === CardSuit.CLUB
    addLog(state, `【${getGeneralName(general)}】【佐定】令【${getGeneralName(target)}】摸一张牌并亮出：${isBlack ? '黑色' : '红色'}`)
    if (isBlack) {
        addLog(state, `【佐定】取消【${getGeneralName(target)}】这个目标`)
        resumeZuoding(state, ctx, true)
    } else if (general.hand.length > 0) {
        deps.askPickCard(state, general, `${ZUODING_SP}_discard`, '佐定',
            '亮出的牌为红色：弃置一张牌',
            { count: 1, mode: 'discard',
                extra: {
                    zhongyao_sp_zuoding_cardId: ctx.zhongyao_sp_zuoding_cardId,
                    zhongyao_sp_zuoding_userIndex: ctx.zhongyao_sp_zuoding_userIndex,
                    zhongyao_sp_zuoding_targetIndex: ctx.zhongyao_sp_zuoding_targetIndex,
                } })
    } else {
        resumeZuoding(state, ctx, false)
    }
    checkHuihao(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZUODING_SP}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUODING_SP)
    const ids = ((data.cardIds as string[] | undefined) ?? []).slice(0, 1)
    state.pendingResponseQueue.shift()
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) state.discard.push(general.hand.splice(i, 1)[0])
    }
    resumeZuoding(state, ctx, false)
}) as ResponseHandler)

// ═════════════════════════════════════
// SP钟繇：挥毫（使用记录）
// ═════════════════════════════════════

registerCardUsedHook((_state, user, card) => {
    if (!hasSkill(user, HUIHAO)) return
    const name = String(card.name)
    const used = user.zhongyaoSpUsed ?? []
    if (!used.includes(name)) user.zhongyaoSpUsed = [...used, name]
})

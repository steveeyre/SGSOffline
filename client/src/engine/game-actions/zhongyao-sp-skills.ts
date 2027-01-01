import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：SP钟繇。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 活墨（SP钟繇）：出牌阶段主动技，每回合限一次。先挑一张黑色手牌扣到牌堆顶，
 *   再选「当什么牌使用」：可当同花色的基本牌（【杀】/【桃】/【酒】，花色沿用所扣的实体牌）
 *   或仅存在黑色实体的普通锦囊（【决斗】【南蛮入侵】【万箭齐发】【无中生有】【过河拆桥】
 *   【顺手牵羊】【借刀杀人】，`HUMO_SP_TRICKS`）。锦囊走 `executeVirtualTrick`，
 *   借刀杀人分两步选持有武器的角色与其攻击范围内的另一名角色，全部走人工选目标窗口。
 *   扣置的实体牌在用完后从弃牌堆取回、放回牌堆顶；「然后从牌堆底摸一张牌」在发起用牌后
 *   立刻结算（不等响应窗口收完）。
 *
 * 佐定（SP钟繇）：用牌拦截钩子。任意角色使用「黑桃实体牌」指定目标时接管：
 *   对每个目标依次询问 SP钟繇 是否发动；发动则令该目标摸一张牌，并由 SP钟繇 选择是否展示：
 *   展示黑色 ⇒ 取消该目标；展示红色 ⇒ SP钟繇弃一张牌；不展示 ⇒ 该目标保留。
 *   全部目标处理完后按剩余目标重新 `dispatchCardUse`，若目标全被取消则整张作废进弃牌堆。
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
    TrickCardName,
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
import { borrowHolderCandidates, virtualTrickTargetCandidates, virtualTrickUsable } from './skill-candidates'

export const HUMO_SP = 'zhongyao_sp_huomo'
export const ZUODING_SP = 'zhongyao_sp_zuoding'
export const HUIHAO = 'zhongyao_sp_huihao'

/** 活墨开放的基本牌（牌名 → 是否需要选目标） */
const HUMO_SP_BASICS: Array<{ name: BasicCardName; label: string; needTarget: boolean }> = [
    { name: BasicCardName.ATTACK, label: '【杀】', needTarget: true },
    { name: BasicCardName.PEACH, label: '【桃】', needTarget: false },
    { name: BasicCardName.WINE, label: '【酒】', needTarget: false },
]

/** 仅存在黑色实体的普通锦囊（牌堆里这些牌全部为 ♠/♣ 实体） */
const HUMO_SP_TRICKS: TrickCardName[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.DRAW_TWO,
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.BORROW_SWORD,
]

const HUMO_SP_TRICK_LABEL: Partial<Record<string, string>> = {
    [TrickCardName.DUEL]: '决斗',
    [TrickCardName.BARBARIANS]: '南蛮入侵',
    [TrickCardName.ARROWS]: '万箭齐发',
    [TrickCardName.DRAW_TWO]: '无中生有',
    [TrickCardName.DISMANTLE]: '过河拆桥',
    [TrickCardName.STEAL]: '顺手牵羊',
    [TrickCardName.BORROW_SWORD]: '借刀杀人',
}

/** 无目标角色（自己结算 / 全场 AOE）的黑色锦囊 */
const HUMO_SP_TRICK_NO_PICK = new Set<string>([
    TrickCardName.DRAW_TWO, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
])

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
    /** 活墨：把扣置的牌当普通锦囊用出去（虚拟锦囊结算） */
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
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
            description: '视为使用一张同花色基本牌或仅存在黑色实体的普通锦囊',
            options: [
                ...HUMO_SP_BASICS.map(b => ({ action: String(b.name), label: b.label })),
                ...HUMO_SP_TRICKS.map(t => ({ action: String(t), label: `【${HUMO_SP_TRICK_LABEL[t] ?? t}】` })),
                { action: 'decline', label: '取消（收回扣置的牌）' },
            ],
            // 文本「你可以」：牌虽已扣置，取消时由 handler 收回（方案 A：放弃项显式列出）
            zhongyao_sp_huomo_pickCardId: card.id,
        },
    })
}) as ResponseHandler)

/** 把扣置在牌堆顶的牌收回手里（未选出合法牌名/目标时撤销发动） */
function restoreHumoCard(state: GameState, general: GeneralInstance, cardId: string): void {
    const idx = state.deck.findIndex(c => c.id === cardId)
    if (idx >= 0) general.hand.push(state.deck.splice(idx, 1)[0])
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${HUMO_SP}_use`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HUMO_SP)
    const action = data.action as string | undefined
    const picked = ctx.zhongyao_sp_huomo_pickCardId
    state.pendingResponseQueue.shift()
    const option = HUMO_SP_BASICS.find(b => String(b.name) === action)
    const trick = option ? undefined : HUMO_SP_TRICKS.find(t => String(t) === action)
    if (!option && !trick) {
        // 扣置已经发生（牌在牌堆顶、手牌少了一张）：点「放弃」或传了非法牌名时把它还回手里，
        // 否则玩家点一下不发动就白丢一张牌，而且这张牌永远躺在牌堆顶。
        if (picked) {
            restoreHumoCard(state, general, picked)
            addLog(state, `【${getGeneralName(general)}】【活墨】取消发动，扣置的牌已收回`)
        }
        if (action !== 'decline') return { error: '【活墨】选择的牌名无效' }
        return
    }
    if (!picked || !state.deck.some(c => c.id === picked)) {
        addLog(state, '【活墨】扣置的牌已不在牌堆顶')
        return
    }
    if (option) {
        if (option.needTarget) {
            const candidates = deps.slashTargetIndices(state, general)
            if (candidates.length === 0) return { error: '【活墨】没有合法的【杀】目标' }
            deps.askChooseTarget(state, general, `${HUMO_SP}_target`, '活墨',
                '选择【杀】的目标', candidates, { zhongyao_sp_huomo_pickCardId: picked, zhongyao_sp_huomo_name: String(option.name) })
            return
        }
        useHumoAs(state, general, picked, option.name, [general])
        return
    }
    if (!trick) return
    if (!virtualTrickUsable(state, general, trick, false)) {
        restoreHumoCard(state, general, picked)
        addLog(state, `【${getGeneralName(general)}】【活墨】没有${HUMO_SP_TRICK_LABEL[trick] ?? trick}的合法目标，已收回扣置牌`)
        return
    }
    if (HUMO_SP_TRICK_NO_PICK.has(String(trick))) {
        useHumoAsTrick(state, general, picked, trick, [])
        return
    }
    if (trick === TrickCardName.BORROW_SWORD) {
        const holders = borrowHolderCandidates(state, general, false)
        if (holders.length === 0) {
            restoreHumoCard(state, general, picked)
            return
        }
        deps.askChooseTarget(state, general, `${HUMO_SP}_trick_target`, '活墨',
            '选择【借刀杀人】中持有武器牌的角色（其须对另一名角色使用【杀】）', holders,
            { zhongyao_sp_huomo_pickCardId: picked, zhongyao_sp_huomo_trick: trick, zhongyao_sp_huomo_stage: 'holder' })
        return
    }
    const cands = virtualTrickTargetCandidates(state, general, trick, false)
    if (cands.length === 0) {
        restoreHumoCard(state, general, picked)
        return
    }
    deps.askChooseTarget(state, general, `${HUMO_SP}_trick_target`, '活墨',
        `选择【${HUMO_SP_TRICK_LABEL[trick] ?? trick}】的目标`, cands,
        { zhongyao_sp_huomo_pickCardId: picked, zhongyao_sp_huomo_trick: trick, zhongyao_sp_huomo_stage: 'single' })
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
// SP钟繇：活墨（普通锦囊）
// ═════════════════════════════════════

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${HUMO_SP}_trick_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HUMO_SP)
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? pendingCtx(pending).targetIndex
    const picked = ctx.zhongyao_sp_huomo_pickCardId
    const trick = ctx.zhongyao_sp_huomo_trick as TrickCardName | undefined
    const stage = ctx.zhongyao_sp_huomo_stage
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        if (picked) restoreHumoCard(state, general, picked)
        return
    }
    if (!picked || !trick || targetIdx === undefined) return { error: '请选择合法目标' }
    if (trick === TrickCardName.BORROW_SWORD && stage !== 'victim') {
        const holder = state.generals[targetIdx as number]
        if (!holder?.alive || !holder.equip.weapon) return { error: '该角色没有武器牌' }
        const victims = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== targetIdx && deps.slashTargetIndices(state, holder).includes(i))
            .map(({ i }) => i)
        state.pendingResponseQueue.shift()
        if (victims.length === 0) {
            restoreHumoCard(state, general, picked)
            addLog(state, `【${getGeneralName(general)}】【活墨】没有允许【${getGeneralName(holder)}】出【杀】的目标`)
            return
        }
        deps.askChooseTarget(state, general, `${HUMO_SP}_trick_target`, '活墨',
            `选择被【${getGeneralName(holder)}】使用【杀】的角色`, victims,
            { zhongyao_sp_huomo_pickCardId: picked, zhongyao_sp_huomo_trick: trick, zhongyao_sp_huomo_stage: 'victim', zhongyao_sp_huomo_holder: targetIdx as number })
        return
    }
    state.pendingResponseQueue.shift()
    if (trick === TrickCardName.BORROW_SWORD) {
        const holderIdx = ctx.zhongyao_sp_huomo_holder
        const holder = holderIdx === undefined ? undefined : state.generals[holderIdx]
        if (!holder?.alive || !holder.equip.weapon) {
            restoreHumoCard(state, general, picked)
            return { error: '该角色没有武器牌' }
        }
        useHumoAsTrick(state, general, picked, trick, [holderIdx!, targetIdx as number])
        return
    }
    useHumoAsTrick(state, general, picked, trick, [targetIdx as number])
}) as ResponseHandler)

/** 把牌堆顶的扣置牌当普通锦囊用出去：发起虚拟锦囊 → 实体牌回牌堆顶 → 牌堆底摸一张 */
function useHumoAsTrick(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    trick: TrickCardName,
    targetIndices: number[],
): void {
    const deckIdx = state.deck.findIndex(c => c.id === cardId)
    if (deckIdx < 0) return
    const source = state.deck.splice(deckIdx, 1)[0]
    general.huomoSpTurn = state.turnSerial ?? 0
    deps.executeVirtualTrick(state, general, trick, source.suit, source.value, targetIndices, true)
    // 扣置的实体牌结算后回到牌堆顶（不留在弃牌堆 / 手牌）
    const handIdx = general.hand.findIndex(c => c.id === source.id)
    if (handIdx >= 0) general.hand.splice(handIdx, 1)
    for (let i = state.discard.length - 1; i >= 0; i--) {
        if (state.discard[i].id === source.id) state.discard.splice(i, 1)
    }
    state.deck.unshift({ ...source, virtual: undefined })
    addLog(state, `【${getGeneralName(general)}】【活墨】将一张${source.suit === CardSuit.SPADE ? '♠' : '♣'}牌置于牌堆顶，视为使用【${HUMO_SP_TRICK_LABEL[trick] ?? trick}】`)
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
    const targetIndices = targets.map(t => indexOfGeneral(state, t)).filter(i => i >= 0)
    if (targetIndices.length === 0) return false
    pushZuodingAsk(state, zd, {
        zhongyao_sp_zuoding_cardId: card.id,
        zhongyao_sp_zuoding_userIndex: indexOfGeneral(state, user),
        zhongyao_sp_zuoding_targets: targetIndices,
    }, targetIndices, [])
    return true
})

type ZuodingContext = {
    zhongyao_sp_zuoding_cardId?: string
    zhongyao_sp_zuoding_userIndex?: number
    /** 这张牌最初的全部目标下标 */
    zhongyao_sp_zuoding_targets?: number[]
    /** 尚未逐目标询问的下标队列 */
    zhongyao_sp_zuoding_remaining?: number[]
    /** 已被佐定取消的目标下标 */
    zhongyao_sp_zuoding_canceled?: number[]
}

function zuodingBase(ctx: ZuodingContext | Record<string, unknown>): ZuodingContext {
    const c = ctx as ZuodingContext
    return {
        zhongyao_sp_zuoding_cardId: c.zhongyao_sp_zuoding_cardId,
        zhongyao_sp_zuoding_userIndex: c.zhongyao_sp_zuoding_userIndex,
        zhongyao_sp_zuoding_targets: [...(c.zhongyao_sp_zuoding_targets ?? [])],
    }
}

function pushZuodingAsk(
    state: GameState,
    zd: GeneralInstance,
    ctx: ZuodingContext,
    remaining: number[],
    canceled: number[],
): void {
    if (remaining.length === 0) {
        finishZuoding(state, ctx, canceled)
        return
    }
    const targetIdx = remaining[0]
    const target = state.generals[targetIdx]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, zd),
        context: {
            skillId: ZUODING_SP, skillName: '佐定',
            description: `【${getGeneralName(target ?? zd)}】成为黑桃牌的目标：令其摸一张牌并选择是否展示（黑色取消该目标 / 红色你弃一张牌）`,
            options: [
                { action: 'activate', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            zhongyao_sp_zuoding_cardId: ctx.zhongyao_sp_zuoding_cardId,
            zhongyao_sp_zuoding_userIndex: ctx.zhongyao_sp_zuoding_userIndex,
            zhongyao_sp_zuoding_targets: ctx.zhongyao_sp_zuoding_targets,
            zhongyao_sp_zuoding_remaining: remaining,
            zhongyao_sp_zuoding_canceled: canceled,
        },
    })
}

function finishZuoding(state: GameState, ctx: ZuodingContext, canceled: number[]): void {
    const cardId = ctx.zhongyao_sp_zuoding_cardId
    const userIdx = ctx.zhongyao_sp_zuoding_userIndex
    const targets = ctx.zhongyao_sp_zuoding_targets ?? []
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    if (!cardId || !user) return
    const idx = user.hand.findIndex(c => c.id === cardId)
    if (idx < 0) {
        addLog(state, '【佐定】要重新结算的牌已不在手牌里')
        return
    }
    const card = user.hand[idx]
    const remain = targets
        .filter(t => !canceled.includes(t))
        .map(t => state.generals[t])
        .filter(g => g?.alive) as GeneralInstance[]
    if (remain.length === 0) {
        user.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(user)}】的${card.name}被【佐定】取消`)
        return
    }
    deps.dispatchCardUse(state, user, card, idx, remain, { __zuodingResume: true })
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
    const base = zuodingBase(ctx)
    const remaining = [...(ctx.zhongyao_sp_zuoding_remaining ?? [])]
    const canceled = [...(ctx.zhongyao_sp_zuoding_canceled ?? [])]
    const targetIdx = remaining[0]
    const rest = remaining.slice(1)
    if (data.action !== 'activate') {
        pushZuodingAsk(state, general, base, rest, canceled)
        return
    }
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) {
        pushZuodingAsk(state, general, base, rest, canceled)
        return
    }
    const drawn = drawForGeneral(state, target, 1)
    const revealed = drawn[0]
    if (!revealed) {
        pushZuodingAsk(state, general, base, rest, canceled)
        checkHuihao(state, general)
        return
    }
    target.hand.push(revealed)
    addLog(state, `【${getGeneralName(general)}】【佐定】令【${getGeneralName(target)}】摸一张牌`)
    // 文本「并选择是否展示」：由 SP钟繇 选择展示或不展示
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${ZUODING_SP}_reveal`, skillName: '佐定',
            description: `是否展示【${getGeneralName(target)}】摸到的牌？（黑色取消该目标 / 红色你弃一张牌）`,
            options: [
                { action: 'reveal', label: '展示' },
                { action: 'hide', label: '不展示' },
            ],
            mandatory: true,
            zhongyao_sp_zuoding_cardId: base.zhongyao_sp_zuoding_cardId,
            zhongyao_sp_zuoding_userIndex: base.zhongyao_sp_zuoding_userIndex,
            zhongyao_sp_zuoding_targets: base.zhongyao_sp_zuoding_targets,
            zhongyao_sp_zuoding_remaining: rest,
            zhongyao_sp_zuoding_canceled: canceled,
            zhongyao_sp_zuoding_targetIndex: targetIdx,
            zhongyao_sp_zuoding_revealedSuit: revealed.suit,
        },
    })
    checkHuihao(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZUODING_SP}_reveal`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUODING_SP)
    state.pendingResponseQueue.shift()
    const base = zuodingBase(ctx)
    const rest = [...(ctx.zhongyao_sp_zuoding_remaining ?? [])]
    const canceled = [...(ctx.zhongyao_sp_zuoding_canceled ?? [])]
    const targetIdx = ctx.zhongyao_sp_zuoding_targetIndex
    const suit = ctx.zhongyao_sp_zuoding_revealedSuit
    if (data.action !== 'reveal' || targetIdx === undefined || suit === undefined) {
        pushZuodingAsk(state, general, base, rest, canceled)
        return
    }
    const target = state.generals[targetIdx]
    const isBlack = suit === CardSuit.SPADE || suit === CardSuit.CLUB
    addLog(state, `【${getGeneralName(general)}】【佐定】展示【${getGeneralName(target)}】摸到的牌：${isBlack ? '黑色' : '红色'}`)
    if (isBlack) {
        addLog(state, `【佐定】取消【${getGeneralName(target)}】这个目标`)
        pushZuodingAsk(state, general, base, rest, [...canceled, targetIdx])
        return
    }
    if (general.hand.length > 0) {
        deps.askPickCard(state, general, `${ZUODING_SP}_discard`, '佐定',
            '展示的牌为红色：弃置一张牌',
            { count: 1, mode: 'discard',
                extra: {
                    zhongyao_sp_zuoding_cardId: base.zhongyao_sp_zuoding_cardId,
                    zhongyao_sp_zuoding_userIndex: base.zhongyao_sp_zuoding_userIndex,
                    zhongyao_sp_zuoding_targets: base.zhongyao_sp_zuoding_targets,
                    zhongyao_sp_zuoding_remaining: rest,
                    zhongyao_sp_zuoding_canceled: canceled,
                } })
        return
    }
    pushZuodingAsk(state, general, base, rest, canceled)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZUODING_SP}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUODING_SP)
    const ids = ((data.cardIds as string[] | undefined) ?? []).slice(0, 1)
    state.pendingResponseQueue.shift()
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) enterDiscardPile(state, general.hand.splice(i, 1)[0])
    }
    pushZuodingAsk(state, general, zuodingBase(ctx),
        [...(ctx.zhongyao_sp_zuoding_remaining ?? [])],
        [...(ctx.zhongyao_sp_zuoding_canceled ?? [])])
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

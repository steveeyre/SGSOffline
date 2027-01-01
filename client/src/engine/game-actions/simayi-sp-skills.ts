import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：SP司马懿（蓄谋 / 伏枭 / 蓄逆）。
 *
 * 口径（与 generals.ts 的文本一一对应）：
 *
 * 蓄谋（规则）：蓄谋牌存放在 `general.xumouCards`（与 `judgeZone` 分列，口径上视为「判定区内的蓄谋牌」）。
 *   判定阶段开始时按「后置入先」逐张处理：每次询问堆顶（最后置入）的那一张——能使用就使用，
 *   否则（或选择不处理）置入弃牌堆，然后询问下一张；全部处理完才继续判定阶段。
 *   可用范围走 `cardUseInfoOutsideAction` 的统一口径：基本牌（【杀】/【桃】/【酒】等），
 *   普通/延时锦囊（【无懈可击】除外），装备牌；锦囊与【杀】的目标由 `cardUseInfoOutsideAction` 给出并人工点选。
 *   同一判定阶段内不能再用同名蓄谋牌，用 `xumouUsedNames` 记录。
 *   蓄谋牌不占用 `judgeZone`，因此不会被按判定区检索的牌取走，只能通过本模块的接口移动。
 *
 * 伏枭（被动）：其他角色用牌指定司马懿为目标且其正面朝上时询问：翻面并令此牌无效。
 *   无效的落地方式与【空城】一致——把司马懿从目标里摘掉后重新 dispatch；只剩他一个目标就整张作废进弃牌堆。
 *   回合结束时若司马懿背面朝上，回复 1 点体力（`maybeFuxiaoTurnEnd`，由 turn-finish 调用）。
 *
 * 蓄逆（被动）：
 *   ② 「你翻至正面时，可以获得任意张蓄谋牌并令一名角色执行一个额外的判定阶段，此阶段内你视为拥有鬼才」
 *      —— 翻面统一走 `flipGeneral`，在翻至正面的分支里调 `maybeXuyingFlipUp`：先收下全部蓄谋牌，
 *      再令选定角色跑一次 `runJudgePhase`（判定其判定区里的牌），期间给司马懿挂 `tempSkills: simayi_guicai`，
 *      到该回合结束再清掉（`maybeFuxiaoTurnEnd` 里处理）。
 *   ① 「你回复体力时，可以改为蓄谋牌堆顶的两张牌」：通过 `registerHealPreHook` 拦下回复并弹确认，
 *      选「改为蓄谋牌堆顶两张」时从蓄谋牌堆顶（最后置入的两张）取牌进手牌，不回复体力。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { runJudgePhase, startJudgePhase } from '../turn-judge-phase'
import { hasSkill, indexOfGeneral, notifyHpChanged, recoverHp, registerHealPreHook } from './base'
import { cardFullName } from '../card-utils'
import { cardUseInfoOutsideAction } from '../legal-actions'
import { registerCardUseInterceptHook } from './card-use-intercept'

export const XUMOU = 'simayi_sp_xumou'
export const FUXIAO = 'simayi_sp_fuxiao'
export const XUYING = 'simayi_sp_xuying'

interface SimayiSpDeps {
    /** 伏枭：把这张牌（可能去掉司马懿这个目标）重新进入用牌流程 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    /** 蓄谋：把蓄谋牌的实体当基本牌用出去 */
    handleBasicCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        handIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    /** 蓄谋：【杀】的合法目标下标 */
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    /** 蓄谋 / 蓄逆：选人 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 伏枭：翻面 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
}

let deps: SimayiSpDeps

export function initSimayiSpSkills(injected: SimayiSpDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 蓄谋（规则）
// ═════════════════════════════════════

/** 把牌放进蓄谋区（王必的炴营也走这里） */
export function placeXumou(state: GameState, general: GeneralInstance, cards: Card[]): void {
    if (cards.length === 0) return
    general.xumouCards = [...(general.xumouCards ?? []), ...cards]
    addLog(state, `【${getGeneralName(general)}】【蓄谋】将 ${cards.length} 张牌扣置于判定区`)
}

/** 把蓄谋区的牌全部置入弃牌堆 */
export function dumpXumou(state: GameState, general: GeneralInstance): Card[] {
    const cards = general.xumouCards ?? []
    general.xumouCards = []
    if (cards.length > 0) {
        enterDiscardPile(state, ...cards)
        addLog(state, `【${getGeneralName(general)}】的 ${cards.length} 张蓄谋牌置入弃牌堆`)
    }
    return cards
}

/** 堆顶（最后置入）的那张蓄谋牌 */
function xumouTop(general: GeneralInstance): Card | undefined {
    const cards = general.xumouCards ?? []
    return cards[cards.length - 1]
}

/**
 * 这张蓄谋牌此刻能否使用：返回合法目标下标数组（无目标牌为空数组），不能使用时返回 null。
 * 口径与出牌阶段一致（`cardUseInfoOutsideAction`），另外套一层「本阶段同名蓄谋牌只能使用一次」。
 */
function xumouUseTargets(state: GameState, general: GeneralInstance, card: Card): number[] | null {
    if ((general.xumouUsedNames ?? []).includes(card.name)) return null
    const info = cardUseInfoOutsideAction(state, general, card)
    if (!info.usable) return null
    return info.targets ?? []
}

/** 逐张处理蓄谋牌：询问堆顶那一张（后置入先） */
function askNextXumou(state: GameState, general: GeneralInstance): boolean {
    const top = xumouTop(general)
    if (!top) return false
    const targets = xumouUseTargets(state, general, top)
    const usable = targets !== null
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XUMOU, skillName: '蓄谋',
            description: usable
                ? `处理蓄谋牌${cardFullName(top)}：使用此牌，或置入弃牌堆`
                : `处理蓄谋牌${cardFullName(top)}：此刻无法使用，置入弃牌堆`,
            options: usable
                ? [{ action: 'use', label: '使用此牌' }, { action: 'discard', label: '置入弃牌堆' }]
                : [{ action: 'discard', label: '置入弃牌堆' }],
            simayi_sp_xumou_cardId: top.id,
        },
    })
    return true
}

/** 处理完一张后：还有蓄谋牌就继续问下一张，否则进入真正的判定阶段 */
function continueXumou(state: GameState, general: GeneralInstance): void {
    if ((general.xumouCards?.length ?? 0) > 0 && askNextXumou(state, general)) return
    dumpXumou(state, general)
    startJudgePhase(state)
}

/**
 * 判定阶段入口：有蓄谋牌时按「后置入先」逐张询问。
 * 返回 true 表示已排队等回答，调用方应立即返回（回答里会重新进入判定阶段）。
 */
export function maybeXumouJudge(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if ((general.xumouCards?.length ?? 0) === 0) return false
    if (general.xumouDoneTurn !== undefined && general.xumouDoneTurn === (state.turnSerial ?? 0)) return false
    general.xumouDoneTurn = state.turnSerial ?? 0
    general.xumouUsedNames = []
    return askNextXumou(state, general)
}

/** 把一张蓄谋牌用出去（基本牌走 handleBasicCard；锦囊 / 装备走 dispatchCardUse，同名限制记进 xumouUsedNames） */
function useXumouCard(state: GameState, general: GeneralInstance, card: Card, targets: GeneralInstance[]): void {
    let outcome: { error: string } | void
    if (card.category === CardCategory.BASIC) {
        const source = { ...card, virtual: true, category: CardCategory.BASIC, trickType: undefined, nature: undefined }
        general.hand.push(card)
        const handIdx = general.hand.length - 1
        outcome = deps.handleBasicCard(state, general, source, handIdx, targets)
        if (outcome && 'error' in outcome && general.hand[handIdx]?.id === card.id) general.hand.splice(handIdx, 1)
    } else {
        outcome = deps.dispatchCardUse(state, general, card, -1, targets, { __usedFromNonHand: true })
    }
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(general)}】【蓄谋】无法使用${cardFullName(card)}：${outcome.error}`)
        if (!state.discard.some(c => c.id === card.id)) enterDiscardPile(state, card)
        return
    }
    general.xumouUsedNames = [...(general.xumouUsedNames ?? []), card.name]
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUMOU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUMOU)
    const cardId = ctx.simayi_sp_xumou_cardId
    state.pendingResponseQueue.shift()
    const cards = general.xumouCards ?? []
    const card = cardId ? cards.find(c => c.id === cardId) : undefined
    const action = String(data.action ?? '')
    if (card && action === 'use') {
        const targets = xumouUseTargets(state, general, card)
        if (targets !== null) {
            general.xumouCards = cards.filter(c => c.id !== card.id)
            if (targets.length > 0) {
                deps.askChooseTarget(state, general, `${XUMOU}_target`, '蓄谋',
                    `选择${cardFullName(card)}的目标`, targets, { simayi_sp_xumou_cardId: card.id })
                return
            }
            const targetGenerals = card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE
                ? [general] : []
            useXumouCard(state, general, card, targetGenerals)
            continueXumou(state, general)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【蓄谋】${cardFullName(card)}此刻无法使用，置入弃牌堆`)
    }
    // 其余情况（discard / AI 默认的 decline / 已失效的牌）：把这张置入弃牌堆，继续下一张
    if (card) {
        general.xumouCards = cards.filter(c => c.id !== card.id)
        enterDiscardPile(state, card)
        if (action !== 'use') addLog(state, `【${getGeneralName(general)}】【蓄谋】将${cardFullName(card)}置入弃牌堆`)
    }
    continueXumou(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XUMOU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUMOU)
    const cardId = ctx.simayi_sp_xumou_cardId
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? pendingCtx(pending).targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    const card = cardId ? (general.xumouCards ?? []).find(c => c.id === cardId) : undefined
    if (card && target?.alive) {
        general.xumouCards = (general.xumouCards ?? []).filter(c => c.id !== card.id)
        useXumouCard(state, general, card, [target])
        continueXumou(state, general)
        return
    }
    if (card) {
        general.xumouCards = (general.xumouCards ?? []).filter(c => c.id !== card.id)
        enterDiscardPile(state, card)
    }
    continueXumou(state, general)
}) as ResponseHandler)

// ═════════════════════════════════════
// SP司马懿：伏枭
// ═════════════════════════════════════

registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (extra?.__fuxiaoResume) return false
    const sima = targets.find(t => t.alive && hasSkill(t, FUXIAO) && !t.flipped)
    if (!sima) return false
    if (indexOfGeneral(state, user) === indexOfGeneral(state, sima)) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, sima),
        context: {
            skillId: FUXIAO, skillName: '伏枭',
            description: `【${getGeneralName(user)}】的${card.name}指定你为目标：翻面并令此牌无效？`,
            options: [{ action: 'activate', label: '翻面并令此牌无效' }, { action: 'decline', label: '不发动' }],
            simayi_sp_fuxiao_cardId: card.id,
            simayi_sp_fuxiao_userIndex: indexOfGeneral(state, user),
            simayi_sp_fuxiao_targetIndices: targets.map(t => indexOfGeneral(state, t)),
        },
    })
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FUXIAO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, FUXIAO)
    state.pendingResponseQueue.shift()
    const cardId = ctx.simayi_sp_fuxiao_cardId
    const userIdx = ctx.simayi_sp_fuxiao_userIndex
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    const original = ctx.simayi_sp_fuxiao_targetIndices ?? []
    // 无论发不发动，牌都要重新进入用牌流程（拦截钩子已经把这次用牌拦停了）
    if (!cardId || !user?.alive) return
    const idx = user.hand.findIndex(c => c.id === cardId)
    if (idx < 0) return
    const card = user.hand[idx]
    const targets = original.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    if (data.action !== 'activate') {
        if (targets.length === 0) {
            user.hand.splice(idx, 1)
            enterDiscardPile(state, card)
            return
        }
        deps.dispatchCardUse(state, user, card, idx, targets, { __fuxiaoResume: true })
        return
    }
    deps.flipGeneral(state, general, '伏枭')
    addLog(state, `【${getGeneralName(general)}】【伏枭】翻面，令此牌对自己无效`)
    const selfIdx = indexOfGeneral(state, general)
    const remain = targets.filter(g => indexOfGeneral(state, g) !== selfIdx)
    if (remain.length === 0) {
        user.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(user)}】的${card.name}被【伏枭】取消，置入弃牌堆`)
        return
    }
    deps.dispatchCardUse(state, user, card, idx, remain, { __fuxiaoResume: true })
}) as ResponseHandler)

/** 回合结束时：背面朝上的司马懿回复 1 点体力（任意角色的回合结束都算）；顺手收回鬼才 */
export function maybeFuxiaoTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive) continue
        if (!hasSkill(g, FUXIAO)) continue
        if (g.flipped) {
            const before = g.hp
            const healed = recoverHp(state, g, 1)
            if (healed > 0) {
                addLog(state, `【${getGeneralName(g)}】【伏枭】回合结束，背面朝上回复 1 点体力`)
            }
            void before
        }
    }
    // 蓄逆：鬼才只到该回合结束
    for (const g of state.generals) {
        if (g.xumouGrantGuicaiTurn === undefined) continue
        if (g.xumouGrantGuicaiTurn !== (state.turnSerial ?? 0)) continue
        g.tempSkills = (g.tempSkills ?? []).filter(id => id !== 'simayi_guicai')
        g.xumouGrantGuicaiTurn = undefined
    }
}

// ═════════════════════════════════════
// SP司马懿：蓄逆
// ═════════════════════════════════════

/** 翻至正面时：收下蓄谋牌，并令一名角色执行额外判定阶段（期间拥有鬼才） */
export function maybeXuyingFlipUp(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, XUYING)) return false
    const xumou = general.xumouCards ?? []
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general)
            && (g.judgeZone?.length ?? 0) > 0)
        .map(({ i }) => i)
    if (xumou.length === 0 && cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XUYING, skillName: '蓄逆',
            description: xumou.length > 0
                ? `获得 ${xumou.length} 张蓄谋牌并令一名角色执行一个额外的判定阶段？`
                : '令一名判定区内有牌的角色执行一个额外的判定阶段？',
            options: [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }],
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUYING, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'activate') return
    const xumou = general.xumouCards ?? []
    if (xumou.length > 0) {
        general.hand.push(...xumou)
        general.xumouCards = []
        addLog(state, `【${getGeneralName(general)}】【蓄逆】获得 ${xumou.length} 张蓄谋牌`)
    }
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && (g.judgeZone?.length ?? 0) > 0)
        .map(({ i }) => i)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【蓄逆】没有可令其判定角色`)
        return
    }
    deps.askChooseTarget(state, general, `${XUYING}_target`, '蓄逆',
        '选择执行额外判定阶段的角色', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XUYING}_target`, ((state, general, pending, data) => {
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? pendingCtx(pending).targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.tempSkills = [...(general.tempSkills ?? []), 'simayi_guicai']
    general.xumouGrantGuicaiTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【蓄逆】令【${getGeneralName(target)}】执行一个额外的判定阶段（期间视为拥有【鬼才】）`)
    const result = runJudgePhase(state, target)
    if (state.pendingResponseQueue.length === 0 && !state.negateWindow) {
        addLog(state, `【${getGeneralName(target)}】的额外判定阶段结束（跳过出牌=${result.skipAction}）`)
    }
}) as ResponseHandler)

// 蓄逆①：回复体力时，可以改为摸蓄谋牌堆顶的两张牌（先拦下回复，确认后再决定）
const XUYING_HEAL = 'simayi_sp_xuying_heal'
registerHealPreHook((state, target, amount) => {
    if (amount <= 0 || !target.alive) return amount
    if (!hasSkill(target, XUYING) || target.xuyingHealBypass) return amount
    if ((target.xumouCards?.length ?? 0) === 0) return amount
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: XUYING_HEAL, skillName: '蓄逆',
            description: '你回复体力时，可以改为摸蓄谋牌堆顶的两张牌？',
            options: [{ action: 'xumou', label: '改为摸蓄谋牌堆顶两张' }, { action: 'decline', label: '照常回复体力' }],
            simayi_sp_xuying_heal_amount: amount,
        },
    })
    return 0
})
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUYING_HEAL, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, XUYING_HEAL)
    const amount = ctx.simayi_sp_xuying_heal_amount ?? 1
    if (String(data.action ?? '') === 'xumou') {
        const pile = general.xumouCards ?? []
        const take = Math.min(2, pile.length)
        const top = pile.slice(pile.length - take)
        general.xumouCards = pile.slice(0, pile.length - take)
        general.hand.push(...top)
        addLog(state, `【${getGeneralName(general)}】【蓄逆】改为摸蓄谋牌堆顶的${top.length}张牌`)
        return
    }
    general.xuyingHealBypass = true
    try {
        recoverHp(state, general, amount)
    } finally {
        general.xuyingHealBypass = false
    }
}) as ResponseHandler)

/** 蓄谋是被动规则，主动点它没有意义 */
registerSkillHandler(XUMOU, () => ({ error: '【蓄谋】是被动规则，不需要主动发动' }))

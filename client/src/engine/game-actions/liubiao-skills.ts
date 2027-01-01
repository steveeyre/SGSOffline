/**
 * 刘表（4 体力 / 群）：自守 + 宗室。
 *
 * 自守：出牌阶段限一次，你使用的牌结算结束后，你可以获得牌堆中所有与此牌花色点数均相同的牌。
 *   若如此做，本回合你不能对其他角色使用牌；若你没有因此获得牌，此技能视为未发动过。
 *   - 时机挂在 `card-used-hooks`（一张牌结算结束后），只在自己出牌阶段、自己是当前回合角色时问。
 *   - 「本回合不能对其他角色使用牌」复用引擎既有的 `useOnlySelfTurn`（惴恐 / 龙临同一套闸门），
 *     候选层（legal-actions）与结算层（card-use）都会拦住指定他人的牌；只把提示里的技能名换掉。
 *   - 牌堆里没有同花色点数的牌时直接不问，也不记发动次数 —— 即「视为未发动过」。
 *
 * 宗室：回合开始时，你可以防止你本回合造成的伤害，且判定阶段或弃牌阶段的效果改为重铸一张牌。
 *   - 回合开始时（准备阶段）问一次；接受后记 `zongshiTurn`。
 *   - 防止伤害：在伤害结算前段的 `lixun` 位置登记钩子，来源是刘表且本回合已发动就直接终止结算。
 *   - 判定阶段 / 弃牌阶段：这两个阶段照原文「效果改为重铸一张牌」——跳过原结算，
 *     问玩家重铸一张手牌（弃置 + 摸一张）；判定阶段结束后接摸牌阶段，弃牌阶段结束后直接结束回合。
 */
import {
    ResponseType,
    TurnPhase,
    type Card,
    type GeneralInstance,
    type GameState,
    type IntentRespond,
    type PendingResponse,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { hasSkill, indexOfGeneral } from './base'
import { drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { finishJudgePhaseAndContinue, finishTurn } from '../turn-manager'

export const ZISHOU = 'liubiao_zishou'
export const ZONGSHI = 'liubiao_zongshi'
const RECAST = 'liubiao_zongshi_recast'

/** 牌堆（摸牌堆）里与这张牌花色点数都相同的牌 */
function deckMatches(state: GameState, card: Card): Card[] {
    return state.deck.filter((c) => c.suit === card.suit && c.value === card.value)
}

/** 把牌堆里的若干张牌拿进手牌（按牌堆顺序） */
function gainFromDeck(state: GameState, general: GeneralInstance, cards: Card[]): number {
    let gained = 0
    for (const c of cards) {
        const idx = state.deck.indexOf(c)
        if (idx < 0) continue
        state.deck.splice(idx, 1)
        general.hand.push(c)
        gained++
    }
    return gained
}

/**
 * 自守：一张牌结算结束后。只在自己出牌阶段、自己是当前回合角色时问。
 *
 * 文本没有「限一次」也没有「视为未发动过」（2026-12-14 改版）：只要牌堆里还有同花色点数的牌，
 * 每张自己使用的牌结算结束都能再问一次；发动过的代价落成 `useOnlySelfTurn` 闸门。
 */
export function maybeZishou(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, ZISHOU)) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return
    const matches = deckMatches(state, card)
    if (matches.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZISHOU,
            skillName: '自守',
            description: `获得牌堆中与${cardFullName(card)}花色点数相同的${matches.length}张牌；若如此做，本回合不能对其他角色使用牌`,
            liubiao_zishou_suit: card.suit,
            liubiao_zishou_value: card.value,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【自守】`)
}

registerCardUsedHook((state, user, card) => {
    maybeZishou(state, user, card)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZISHOU, ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const ctx = skillPendingCtx(pending, ZISHOU)
    const suit = ctx.liubiao_zishou_suit
    const value = ctx.liubiao_zishou_value
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline' || suit === undefined || value === undefined) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【自守】`)
        return
    }
    const matches = state.deck.filter((c) => c.suit === suit && c.value === value)
    const gained = gainFromDeck(state, general, matches)
    if (gained === 0) {
        // 询问到确认之间牌堆变了：一无所获就不设闸门
        addLog(state, `【${getGeneralName(general)}】【自守】发动时牌堆里已无同花色点数的牌`)
        return
    }
    general.useOnlySelfTurn = state.turnSerial
    general.useOnlySelfSkillName = '自守'
    addLog(state, `【${getGeneralName(general)}】【自守】获得牌堆中${gained}张同花色点数的牌，本回合不能对其他角色使用牌`)
}) as ResponseHandler)

/**
 * 宗室：回合开始时（准备阶段）问一次。
 * @returns true 表示已压入询问，调用方直接返回等待响应
 */
export function maybeZongshiTurnStart(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, ZONGSHI)) return false
    if (general.zongshiAskedTurn === state.turnSerial) return false
    general.zongshiAskedTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZONGSHI,
            skillName: '宗室',
            description: '防止你本回合造成的伤害，且判定阶段与弃牌阶段的效果改为重铸一张牌',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【宗室】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZONGSHI, ((
    state: GameState,
    general: GeneralInstance,
    _pending: PendingResponse,
    data: IntentRespond,
) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【宗室】`)
        return
    }
    general.zongshiTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】发动【宗室】：本回合造成的伤害被防止，判定阶段与弃牌阶段改为重铸一张牌`)
}) as ResponseHandler)

/** 宗室生效中（本回合） */
export function zongshiActive(state: GameState, general: GeneralInstance): boolean {
    return hasSkill(general, ZONGSHI) && general.zongshiTurn === state.turnSerial
}

/** 重铸：弃置一张手牌（`removeCardFromHandOrEquip` 已把它放进弃牌堆），摸一张牌 */
function recastOne(state: GameState, general: GeneralInstance, cardId: string): boolean {
    const card = general.hand.find((c) => c.id === cardId)
    if (!card) return false
    const removed = removeCardFromHandOrEquip(state, general, cardId)
    if ('error' in removed) return false
    if (drawAfterLoss(state, general, 1, {
        mode: 'general',
        log: `【${getGeneralName(general)}】【宗室】重铸${cardFullName(card)}，摸{n}张牌`,
    })) return true
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【宗室】重铸${cardFullName(card)}，摸${drawn.length}张牌`)
    return true
}

/** 压入「重铸一张牌」的询问；没有手牌时返回 false（该阶段直接跳过） */
function pushRecastAsk(state: GameState, general: GeneralInstance, phase: 'judge' | 'discard'): boolean {
    if (general.hand.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: RECAST,
            skillName: '宗室',
            description: '重铸一张牌（弃置一张手牌，然后摸一张牌）',
            count: 1,
            mode: 'recast',
            candidateCardIds: general.hand.map((c) => c.id),
            liubiao_zongshi_phase: phase,
        },
    })
    return true
}

/**
 * 宗室：判定阶段的效果改为重铸一张牌。
 * @returns true 表示流程已挂起（询问重铸），调用方直接返回
 */
export function maybeZongshiJudge(state: GameState, general: GeneralInstance): boolean {
    if (!zongshiActive(state, general)) return false
    state.turnPhase = TurnPhase.JUDGE
    if (!pushRecastAsk(state, general, 'judge')) return false
    addLog(state, `【${getGeneralName(general)}】【宗室】判定阶段改为重铸一张牌`)
    return true
}

/**
 * 宗室：弃牌阶段的效果改为重铸一张牌。
 * @returns true 表示流程已挂起（询问重铸），调用方直接返回
 */
export function maybeZongshiDiscard(state: GameState, general: GeneralInstance): boolean {
    if (!zongshiActive(state, general)) return false
    if (!pushRecastAsk(state, general, 'discard')) {
        addLog(state, `【${getGeneralName(general)}】【宗室】弃牌阶段改重铸，但没有手牌，直接跳过`)
        finishTurn(state)
        return true
    }
    addLog(state, `【${getGeneralName(general)}】【宗室】弃牌阶段改为重铸一张牌`)
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, RECAST, ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const ctx = skillPendingCtx(pending, ZONGSHI)
    const phase = ctx.liubiao_zongshi_phase ?? 'discard'
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'decline' && ids.length > 0 && !recastOne(state, general, ids[0])) {
        // 牌已不在手里（极端并发）：当作放弃，但阶段照常往下走
        addLog(state, `【${getGeneralName(general)}】【宗室】重铸失败，放弃重铸`)
    }
    if (phase === 'judge') {
        finishJudgePhaseAndContinue(state, general, false, false)
        return
    }
    finishTurn(state)
}) as ResponseHandler)

// ── 宗室：防止自己造成的伤害 ──
registerDamagePreventHook('lixun', 0, (ctx) => {
    const attacker = ctx.attacker
    if (!attacker || attacker === ctx.target) return false
    if (!zongshiActive(ctx.state, attacker)) return false
    addLog(ctx.state, `【${getGeneralName(attacker)}】【宗室】防止了${ctx.amount}点伤害`)
    return true
})

/**
 * 技能实现：费诗（攒和 / 按祚）。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 攒和——当你需要使用基本牌时，可依次与你手牌数相差一、二、三的其他角色交换手牌，
 *   若因此交换了三次，你视为使用之；若你手牌数未减少，此技能本轮失效。
 *   挂在两条「需要基本牌」的链路上：
 *     ① 出牌阶段使用基本牌：card-use-intercept 拦截，链式交换走完后续跑原基本牌；
 *     ② 响应链（被【杀】求【闪】、决斗求【杀】、濒死求【桃】）：`action: 'zanhe'` 进入，
 *        链式交换走完后注入一张虚拟所需基本牌并交回原响应结算。
 *   交换是整手交换；每一跳的目标由玩家/AI 在合法候选中选择。不足三次不视为使用相应牌。
 *   链式交换结束后手牌数未减少（≥交换前基线），本轮失效（`feishiZanheRound` 记轮次）。
 *
 * 按祚（限定技）：出牌阶段选一名角色，加 1 点体力上限，并标记其「按祚」后续两项：
 *   ① 首次失去所有手牌后回复 1 点体力（`registerCardLostHook`）；
 *   ② 首次回满体力后减 1 点体力上限（`registerHpChangeHook`）。
 *   两项各只触发一次，触发后清标记。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    IntentRespond,
    PendingResponse,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'

import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentRound, hasSkill, indexOfGeneral, recoverHp, registerHpChangeHook } from './base'
import { registerCardLostHook } from './card-loss-hooks'
import { pendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { engineDeps } from './generals-shared'
import { zhenshanRequiredBasic } from './respond-tail'
import { handleDodgeResponse } from './dodge-response'
import { handleDuelResponse } from './duel-response'
import { respondPeachSaveAsk } from './respond-confirm'
import { askChooseTarget } from './damage'

export const ZANHE = 'feishi_zanhe'
export const ANZUO = 'feishi_anzuo'

export function initFeishiSkills(_injected?: unknown): void {
    // 通用询问原语已直接从 './damage' 引入，无注入依赖
}

// ═════════════════════════════════════
// 费诗：攒和
// ═════════════════════════════════════

const ZANHE_RESUME = '__zanheResume'

function zanheEligible(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, ZANHE)) return false
    if (general.feishiZanheRound === currentRound(state)) return false
    if (general.hand.length === 0) return false
    return true
}

/** 某一跳的合法候选：手牌数与当前相差正好等于当前差值的存活其他角色 */
function zanheCandidates(state: GameState, general: GeneralInstance, delta: number): number[] {
    const selfIdx = indexOfGeneral(state, general)
    const size = general.hand.length
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => i !== selfIdx && g.alive && Math.abs(g.hand.length - size) === delta)
        .map(({ i }) => i)
}

/** 链式交换：把当前差值这一跳的选目标询问推到队首 */
function pushZanheStageAsk(state: GameState, general: GeneralInstance): void {
    const delta = general.feishiZanheStage ?? 1
    const candidates = zanheCandidates(state, general, delta)
    if (candidates.length === 0) {
        finishZanheChain(state, general)
        return
    }
    askChooseTarget(state, general, `${ZANHE}_target`, '攒和',
        `选择一名手牌数与你相差 ${delta} 的角色交换手牌`, candidates, {}, true)
}

/** 出牌阶段使用基本牌时的拦截：进入攒和链式交换 */
registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (extra?.[ZANHE_RESUME]) return false
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) return false
    if (card.category !== CardCategory.BASIC) return false
    if (!zanheEligible(state, general)) return false
    if (cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    general.feishiZanheBaseline = general.hand.length
    general.feishiZanheSwaps = 0
    general.feishiZanheStage = 1
    general.feishiZanheResume = {
        source: 'action',
        cardName: String(card.name),
        targetIdxs: targets.map((t) => indexOfGeneral(state, t)),
        extra: extra ?? {},
    }
    addLog(state, `【${getGeneralName(general)}】可发动【攒和】`)
    pushZanheStageAsk(state, general)
    return true
})

/** 响应链入口：被求【闪】/【杀】/【桃】时主动选择发动攒和 */
export function applyZanheResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    void data
    if (!zanheEligible(state, general)) return { error: '当前不能发动【攒和】' }
    const required = zhenshanRequiredBasic(pending)
    if (!required) return { error: '当前不是需要使用或打出基本牌的时机' }
    general.feishiZanheBaseline = general.hand.length
    general.feishiZanheSwaps = 0
    general.feishiZanheStage = 1
    general.feishiZanheResume = {
        source: 'response',
        pendingType: pending.type,
        required: String(required),
        pendingRef: pending,
    }
    addLog(state, `【${getGeneralName(general)}】发动【攒和】，准备交换手牌视为使用【${String(required)}】`)
    pushZanheStageAsk(state, general)
}

/** 每一跳选定目标：整手交换后推进下一跳；三跳走完或中途断掉即结算整条链 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZANHE}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const declined = data.action === 'decline' || data.action === 'cancel' || idx === undefined || !candidates.includes(idx)
    state.pendingResponseQueue.shift()
    if (declined) {
        finishZanheChain(state, general)
        return
    }
    const other = state.generals[idx]
    if (!other?.alive) {
        finishZanheChain(state, general)
        return
    }
    const mine = general.hand
    general.hand = other.hand
    other.hand = mine
    const swaps = (general.feishiZanheSwaps ?? 0) + 1
    general.feishiZanheSwaps = swaps
    addLog(state, `【${getGeneralName(general)}】【攒和】与【${getGeneralName(other)}】交换手牌（第 ${swaps} 次）`)
    if (swaps >= 3) {
        finishZanheChain(state, general)
        return
    }
    general.feishiZanheStage = swaps + 1
    pushZanheStageAsk(state, general)
}) as ResponseHandler)

/** 整条链结算：判本轮失效，再按来源续跑原基本牌/响应 */
function finishZanheChain(state: GameState, general: GeneralInstance): void {
    const round = currentRound(state)
    const baseline = general.feishiZanheBaseline
    const swaps = general.feishiZanheSwaps ?? 0
    const success = swaps >= 3
    // 交换结束后手牌数未减少 ⇒ 本轮失效
    if (baseline !== undefined && general.hand.length >= baseline) {
        general.feishiZanheRound = round
        addLog(state, `【${getGeneralName(general)}】【攒和】手牌数未减少，本轮失效`)
    }
    const resume = general.feishiZanheResume
    general.feishiZanheStage = undefined
    general.feishiZanheSwaps = undefined
    general.feishiZanheResume = undefined
    general.feishiZanheBaseline = undefined
    if (!resume) return
    if (!success) {
        addLog(state, `【${getGeneralName(general)}】【攒和】未凑满三次交换，不视为使用相应基本牌`)
        return
    }
    if (resume.source === 'action') {
        const cardName = String(resume.cardName ?? BasicCardName.ATTACK) as BasicCardName
        const selfIdx = indexOfGeneral(state, general)
        const virtualId = `zanhe-virt-${round}-${selfIdx}-${state.log.length}`
        const virt: Card = {
            id: virtualId,
            name: cardName,
            suit: CardSuit.NONE,
            value: 1,
            category: CardCategory.BASIC,
            virtual: true,
        } as Card
        general.hand.push(virt)
        const targetIdxs = (resume.targetIdxs as number[] | undefined) ?? []
        const targets = targetIdxs.map((i) => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
        const dispatch = engineDeps().dispatchCardUse as unknown as (
            s: GameState,
            g: GeneralInstance,
            c: Card,
            idx: number,
            t: GeneralInstance[],
            e?: Record<string, unknown>,
        ) => { error: string } | void
        const outcome = dispatch(state, general, virt, general.hand.length - 1, targets, {
            ...(resume.extra as Record<string, unknown> | undefined),
            [ZANHE_RESUME]: true,
        })
        if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(general)}】【攒和】续跑${cardFullName(virt)}未成立：${outcome.error}`)
        return
    }
    // 响应链：注入虚拟所需基本牌，交回原响应结算
    const requiredName = String(resume.required ?? BasicCardName.DODGE) as BasicCardName
    const selfIdx = indexOfGeneral(state, general)
    const virtualId = `zanhe-${round}-${selfIdx}-${state.log.length}`
    general.hand.push({
        id: virtualId,
        name: requiredName,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        virtual: true,
    } as Card)
    addLog(state, `【${getGeneralName(general)}】【攒和】视为使用或打出【${requiredName === BasicCardName.DODGE ? '闪' : requiredName === BasicCardName.ATTACK ? '杀' : '桃'}】`)
    const pending = resume.pendingRef as PendingResponse | undefined
    if (!pending) return
    const synthData: IntentRespond = {
        cardId: virtualId,
        action: pending.type === ResponseType.PEACH_SAVE_ASK ? 'peach' : undefined,
    } as IntentRespond
    if (pending.type === ResponseType.DODGE) handleDodgeResponse(state, general, pending, synthData)
    else if (pending.type === ResponseType.ATTACK_DUEL) handleDuelResponse(state, general, pending, synthData)
    else if (pending.type === ResponseType.PEACH_SAVE_ASK) respondPeachSaveAsk(state, general, pending, synthData)
}

// ═════════════════════════════════════
// 费诗：按祚
// ═════════════════════════════════════

registerSkillHandler(ANZUO, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.usedLimitedSkills.includes(ANZUO)) {
        return { error: '【按祚】已经用过了' }
    }
    const cands = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    askChooseTarget(state, general, `${ANZUO}_target`, '按祚', '选择加 1 点体力上限的角色', cands, {}, true)
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ANZUO}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.usedLimitedSkills.push(ANZUO)
    target.maxHp += 1
    target.feishiAnzuo = true
    target.feishiAnzuoDrained = false
    target.feishiAnzuoFull = false
    addLog(state, `【${getGeneralName(general)}】【按祚】令【${getGeneralName(target)}】加 1 点体力上限`)
}) as ResponseHandler)

// ── 按祚的两条后续（全局钩子，按被标记的角色逐个判断） ──
registerCardLostHook((state, owner) => {
    if (!owner.feishiAnzuo || owner.feishiAnzuoDrained) return
    if (owner.hand.length > 0) return
    owner.feishiAnzuoDrained = true
    const healed = recoverHp(state, owner, 1)
    if (healed > 0) addLog(state, `【${getGeneralName(owner)}】【按祚】失去所有手牌后回复 1 点体力`)
})

registerHpChangeHook((state, general) => {
    if (!general.feishiAnzuo || general.feishiAnzuoFull) return
    if (general.hp < general.maxHp) return
    general.feishiAnzuoFull = true
    general.maxHp = Math.max(0, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    addLog(state, `【${getGeneralName(general)}】【按祚】回满体力后减 1 点体力上限`)
})

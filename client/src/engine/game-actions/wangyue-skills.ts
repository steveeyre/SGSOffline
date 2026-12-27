/**
 * 技能实现：王越（试锋 / 剑道）。
 *
 * 试锋：
 *   ① 每回合限一次：其他角色使用目标包含王越的伤害牌结算结束后，可视为对其使用【决斗】。
 *   ② 每回合限一次：其他角色使用【决斗】指定目标后，若目标不包含王越，可获得此牌并改目标为王越。
 * 剑道（锁定技）：
 *   ① 伤害类锦囊牌均视为【决斗】；
 *   ② 使用【决斗】或目标包含王越的伤害牌结算结束后，随机获得一张伤害牌（使用时无次数限制）；
 *   ③ 因【决斗】造成伤害后，下一张【杀】指定目标时，目标须弃一张基本牌或不能响应此【杀】；
 *   ④ 偶数次造成伤害后，本局【杀】伤害+1，并弃一张非伤害手牌换一张伤害牌。
 */
import { CardCategory, GameState, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardUsedHook, registerSlashTargetsHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { askSkill, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { findCardAnywhere, hasSkill, indexOfGeneral } from './base'
import { engineDeps, isDamageCard } from './generals-shared'
import { resumeWangyueDuelUse } from './card-play-tricks'
import { resolveWangyueSlashNoDodge } from './dodge-response'
import {
    WANGYUE_SHIFENG, WANGYUE_JIANDAO,
    gainWangyueRandomDamageCard, noteWangyueDamageDealt, triggerWangyueCardResolved,
} from './wangyue-resolve'

function readCardIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

registerCardUsedHook((state, user, card, targets) => {
    triggerWangyueCardResolved(state, user, card, targets)
})

registerDamageAftershock('afterDamageSettled', 600, ({ state, attacker, amount, fromDuel }) => {
    if (!attacker || amount <= 0 || !attacker.alive) return
    if (!hasSkill(attacker, WANGYUE_JIANDAO)) return
    if (fromDuel) {
        attacker.wangyueJiandaoSlashReady = true
        addLog(state, `【${getGeneralName(attacker)}】【剑道】因【决斗】造成伤害，下一张【杀】指定目标后触发剑道③`)
    }
    noteWangyueDamageDealt(state, attacker, amount)
})

registerSlashTargetsHook((state, general, card, targets) => {
    if (!hasSkill(general, WANGYUE_JIANDAO) || !general.wangyueJiandaoSlashReady) return
    general.wangyueJiandaoSlashReady = false
    const casterIdx = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【剑道】下一张【杀】指定目标，目标须弃置一张基本牌或不能响应此【杀】`)
    for (const target of targets) {
        if (!target.alive || target === general) continue
        const targetIdx = indexOfGeneral(state, target)
        const basicCandidates = target.hand.filter(c => c.category === CardCategory.BASIC).map(c => c.id)
        if (basicCandidates.length === 0) {
            addLog(state, `【${getGeneralName(target)}】没有基本牌，因【剑道】不能响应此【杀】`)
            if (!resolveWangyueSlashNoDodge(state, target, casterIdx, card)) {
                const dodgePending = state.pendingResponseQueue.find(p =>
                    p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx,
                )
                if (dodgePending) pendingCtx(dodgePending).unavoidable = true
            }
            continue
        }
        askSkill(
            state,
            target,
            WANGYUE_JIANDAO,
            '剑道',
            `【${getGeneralName(general)}】发动【剑道】：选择一项，弃置一张基本牌或不能响应此【杀】`,
            {
                options: [
                    { action: 'discard_basic', label: '弃置一张基本牌' },
                    { action: 'no_dodge', label: '不能响应此【杀】' },
                ],
                wangyue_jiandao_stage: 'slash_choice',
                wangyue_jiandao_caster_index: casterIdx,
                wangyue_jiandao_target_index: targetIdx,
                wangyue_jiandao_card_id: card.id,
            },
            true,
        )
    }
})

// ── 试锋响应 ────────────────────────────────────────────────
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WANGYUE_SHIFENG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const stage = ctx.wangyue_shifeng_stage
    const action = String(data.action ?? '')
    const accepted = action !== 'decline' && action !== 'cancel'
    state.pendingResponseQueue.shift()
    if (stage === 'retarget') {
        const casterIdx = ctx.wangyue_shifeng_caster_index ?? -1
        const cardId = ctx.wangyue_shifeng_card_id
        const targetIndices = ctx.wangyue_shifeng_target_indices ?? []
        if (casterIdx < 0 || !cardId) return
        resumeWangyueDuelUse(state, casterIdx, cardId, targetIndices, accepted)
        return
    }
    if (stage === 'back_duel') {
        const sourceIdx = ctx.wangyue_shifeng_caster_index ?? -1
        const source = state.generals[sourceIdx]
        if (!source?.alive || !general.alive) return
        if (!accepted) return
        general.wangyueShifengDuelTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】发动【试锋】，视为对【${getGeneralName(source)}】使用一张【决斗】`)
        engineDeps().useVirtualDuel(state, general, sourceIdx, '试锋')
    }
}) as ResponseHandler)

// ── 剑道响应 ────────────────────────────────────────────────
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WANGYUE_JIANDAO, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.wangyue_jiandao_stage !== 'slash_choice') return
    const targetIdx = ctx.wangyue_jiandao_target_index ?? indexOfGeneral(state, general)
    const target = state.generals[targetIdx]
    const casterIdx = ctx.wangyue_jiandao_caster_index ?? -1
    const cardId = ctx.wangyue_jiandao_card_id
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (!target?.alive) return
    if (action === 'discard_basic') {
        const candidates = target.hand
            .filter(c => c.category === CardCategory.BASIC)
            .map(c => c.id)
        if (candidates.length === 0) {
            const card = cardId ? findCardAnywhere(state, cardId) : undefined
            if (card && casterIdx >= 0) resolveWangyueSlashNoDodge(state, target, casterIdx, card)
            return
        }
        askPickCard(state, target, WANGYUE_JIANDAO, '剑道', '弃置一张基本牌', {
            count: 1,
            mode: 'discard',
            candidateCardIds: candidates,
            immediate: true,
            extra: {
                wangyue_jiandao_stage: 'discard_basic',
                wangyue_jiandao_caster_index: casterIdx,
                wangyue_jiandao_target_index: targetIdx,
                wangyue_jiandao_card_id: cardId,
            },
        })
        return
    }
    // 不能响应此【杀】
    const card = cardId ? findCardAnywhere(state, cardId) : undefined
    if (card && casterIdx >= 0) {
        if (!resolveWangyueSlashNoDodge(state, target, casterIdx, card)) {
            const dodgePending = state.pendingResponseQueue.find(p =>
                p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx,
            )
            if (dodgePending) {
                pendingCtx(dodgePending).unavoidable = true
            }
        }
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, WANGYUE_JIANDAO, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const stage = ctx.wangyue_jiandao_stage
    const ids = readCardIds(data)
    if (ids.length !== 1) return { error: '请选择一张牌' }
    if (stage === 'discard_basic') {
        const targetIdx = ctx.wangyue_jiandao_target_index ?? indexOfGeneral(state, general)
        const target = state.generals[targetIdx]
        const card = target?.hand.find(c => c.id === ids[0])
        if (!target || !card || card.category !== CardCategory.BASIC) return { error: '请选择一张基本牌' }
        state.pendingResponseQueue.shift()
        removeCardFromHandOrEquip(state, target, card.id)
        addLog(state, `【${getGeneralName(target)}】因【剑道】弃置基本牌${cardFullName(card)}`)
        return
    }
    if (stage === 'even_discard') {
        const ownerIdx = ctx.wangyue_jiandao_caster_index ?? indexOfGeneral(state, general)
        const owner = state.generals[ownerIdx]
        const card = owner?.hand.find(c => c.id === ids[0])
        if (!owner || !card || isDamageCard(card)) return { error: '请选择一张非伤害牌' }
        state.pendingResponseQueue.shift()
        removeCardFromHandOrEquip(state, owner, card.id)
        addLog(state, `【${getGeneralName(owner)}】【剑道】将${cardFullName(card)}置入弃牌堆`)
        gainWangyueRandomDamageCard(state, owner, false, '【剑道】')
        return
    }
}) as ResponseHandler)

export function initWangyueSkills(_state?: GameState): void {
    // 模块副作用已登记钩子与响应处理器；保留初始化入口便于检查/装配复用
}
/**
 * 闪张辽：整兵（新文本在 `skill-resolve.ts` 的 runZhangliaoShanZhengbing 里）/ 突围。
 *
 * 突围（魏势力技，出牌阶段每名角色限一次）：获得攻击范围内任意名角色各一张牌，
 *   然后你使用的下一张牌无次数限制（单牌免次数标记：下一张【杀】或受阶段额度限制的
 *   非杀基本牌如【酒】均可无视次数，结算后清除）。
 *   此阶段内你对其造成伤害后，视为未对其发动过此技能（可以再获得一次）。
 *   本回合结束时，这些角色中本回合未受到伤害的角色各获得你一张牌。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { gainRandomCardFrom } from './card-play'
import { askChooseTarget } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { registerCardResolvedHook } from './card-used-hooks'
import { skillKingdomAllowed } from '../skill-state'

export const TUWEI = 'zhangliao_shan_tuwei'

/**
 * 攻击范围内的其他角色里有牌的（排除本阶段已经拿过的）。
 *
 * 导出给 AI 报价用：报价与「引擎能不能发」必须是同一份判定。自己再写一遍
 * 「敌人有牌且在范围内」就会漂移——引擎还排除本阶段已拿过的人，AI 不知道，
 * 于是同一回合里反复报价、反复被拒（自对弈里每条 rejected 都是一次真故障）。
 */
export function tuweiCandidates(state: GameState, general: GeneralInstance): number[] {
    const phase = currentPhaseKey(state)
    const used = general.tuweiPhaseKey === phase ? (general.tuweiUsed ?? []) : []
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && g !== general && !used.includes(i)
            && getAttackRange(general, g, state.generals).inRange
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
        .map(({ i }) => i)
}

registerSkillHandler(TUWEI, ((state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, TUWEI)) return { error: '你没有【突围】' }
    if (!skillKingdomAllowed(general, TUWEI)) return { error: '【突围】需魏势力' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动【突围】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    const cands = tuweiCandidates(state, general)
    if (cands.length === 0) return { error: '攻击范围内没有可拿牌的角色' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${TUWEI}_pick`,
            skillName: '突围',
            description: '选择攻击范围内的任意名角色，各获得其一张牌',
            candidateIndices: cands,
            maxCount: cands.length,
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${TUWEI}_pick`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, `${TUWEI}_pick`)
    const cands = ctx.candidateIndices ?? []
    const picked = (data.targetIndices ?? []) as number[]
    if (picked.length === 0) return { error: '至少选择一名角色' }
    if (picked.some((i) => !cands.includes(i))) return { error: '选择了不合法的角色' }
    state.pendingResponseQueue.shift()
    const phase = currentPhaseKey(state)
    if (general.tuweiPhaseKey !== phase) {
        general.tuweiPhaseKey = phase
        general.tuweiUsed = []
        general.tuweiDebt = []
    }
    for (const i of picked) {
        const target = state.generals[i]
        if (!target?.alive) continue
        const gained = gainRandomCardFrom(state, general, target)
        if (!gained) continue
        general.tuweiUsed = [...(general.tuweiUsed ?? []), i]
        general.tuweiDebt = [...(general.tuweiDebt ?? []), i]
    }
    general.tuweiFreeNextCardTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【突围】获得${picked.length}名角色各一张牌，下一张牌无次数限制`)
}) as ResponseHandler)

/** 突围：下一张牌结算后清除免次数标记（任意类别牌用掉即消耗，与文本「下一张牌」一致） */
registerCardResolvedHook((state, user, _card, _targets) => {
    if (!hasSkill(user, TUWEI)) return
    if (user.tuweiFreeNextCardTurn !== state.turnSerial) return
    user.tuweiFreeNextCardTurn = undefined
})

/** 此阶段内对其造成伤害后 → 视为未对其发动过突围（可再拿一次） */
registerDamageAftershock('afterDamageAliveAsk', 53, ({ state, attacker, target }) => {
    if (!attacker || !target || attacker === target) return
    if (!hasSkill(attacker, TUWEI)) return
    const idx = indexOfGeneral(state, target)
    const debt = attacker.tuweiDebt ?? []
    if (!debt.includes(idx)) return
    attacker.tuweiDebt = debt.filter((i) => i !== idx)
    attacker.tuweiUsed = (attacker.tuweiUsed ?? []).filter((i) => i !== idx)
    addLog(state, `【${getGeneralName(attacker)}】【突围】本阶段对【${getGeneralName(target)}】造成过伤害，视为未对其发动过此技能`)
})

/** 回合结束：本回合未受伤的目标各获得张辽一张牌（由 turn-end-phase 调用） */
export function maybeTuweiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, TUWEI)) return
    const debt = general.tuweiDebt ?? []
    general.tuweiDebt = []
    general.tuweiUsed = []
    general.tuweiPhaseKey = undefined
    if (debt.length === 0) return
    for (const i of debt) {
        const target = state.generals[i]
        if (!target?.alive) continue
        if (general.hand.length === 0) break
        const card = general.hand[general.hand.length - 1]
        general.hand = general.hand.filter((c) => c.id !== card.id)
        target.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【突围】本回合未受伤的【${getGeneralName(target)}】获得其一张牌`)
    }
}

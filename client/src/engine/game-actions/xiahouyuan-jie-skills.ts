/**
 * 技能实现：界夏侯渊 · 整辎。
 *
 * 回合结束时，若本回合造成的伤害不小于你的体力值（X = 当前体力值），
 * 可以回复 1 点体力并复原武将牌（翻回正面 + 解除横置）。
 * 本回合伤害量直接用 `damageDealtThisTurn`（每个回合开始时在 turn-start-phase 归零）。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addFx, addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { continueEndPhase } from '../turn-manager'
import { hasSkill, indexOfGeneral, recoverHp } from './base'

export function maybeXiahouyuanJieZhengzi(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'xiahouyuan_zhengzi')) return false
    const dealt = general.damageDealtThisTurn ?? 0
    if (dealt < general.hp) return false
    // 已经满血且不需要复原时没有意义，不问
    if (general.hp >= general.maxHp && !general.flipped && !general.chained) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xiahouyuan_zhengzi',
            skillName: '整辎',
            description: `本回合已造成${dealt}点伤害（体力值${general.hp}）：回复1点体力并复原武将牌？`,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【整辎】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xiahouyuan_zhengzi', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'decline' && general.alive) {
        const wasFlipped = general.flipped
        const wasChained = general.chained
        const healed = recoverHp(state, general, 1)
        general.flipped = false
        general.chained = false
        if (wasFlipped) addFx(state, { kind: 'status', actor: state.generals.indexOf(general), statusChange: 'unflip' })
        if (wasChained) addFx(state, { kind: 'status', actor: state.generals.indexOf(general), statusChange: 'unchain' })
        addLog(state, `【${getGeneralName(general)}】【整辎】回复${healed}点体力并复原武将牌`)
    }
    continueEndPhase(state)
}) as ResponseHandler)

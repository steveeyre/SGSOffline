/**
 * 技能实现：曹真（第二十五批，2026-12-14）。
 *
 * 镇敌：出牌阶段开始时或当你受到伤害后，你可以令一名角色摸一张牌，
 *       然后其不能使用和打出牌直到本回合结束或其的体力值改变。
 *   —— 「不能使用和打出牌」用 `zhendiBlockedTurn` + `zhendiHpMark` 两个字段记：
 *      回合序号对上、体力没变才拦；使用侧在 `card-use.ts` 拦，打出侧在 `respond.ts` 拦。
 * 明伐：出牌阶段，你可以对一名体力值大于 1 的角色造成 1 点伤害，
 *       然后此技能失效直到其死亡或回复体力。
 *   —— 失效期用 `mingfaLockTargetIndex` + `mingfaLockTargetHp` 记：目标活着且体力没回升就不给发。
 */
import {
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'

export const ZHENDI = 'caozhen_zhendi'
export const MINGFA = 'caozhen_mingfa'

/** 镇敌的限制是否仍在生效：同一回合内、体力没变过才算 */
export function zhendiBlocks(state: GameState, general: GeneralInstance): boolean {
    if (general.zhendiBlockedTurn === undefined) return false
    if (general.zhendiBlockedTurn !== state.turnSerial) {
        general.zhendiBlockedTurn = undefined
        general.zhendiHpMark = undefined
        return false
    }
    if (general.hp !== general.zhendiHpMark) {
        general.zhendiBlockedTurn = undefined
        general.zhendiHpMark = undefined
        return false
    }
    return true
}

/** 镇敌：出牌阶段开始时 / 受到伤害后，问曹真是否发动 */
export function maybeCaozhenZhendi(state: GameState, general: GeneralInstance, from: 'phase' | 'damage'): void {
    if (!general.alive) return
    if (!hasSkill(general, ZHENDI)) return
    if (state.generals.filter(g => g.alive).length === 0) return
    askSkill(state, general, ZHENDI, '镇敌',
        '令一名角色摸一张牌，然后其不能使用和打出牌直到本回合结束或其的体力值改变',
        { caozhenZhendiFrom: from })
    addLog(state, `【${getGeneralName(general)}】可发动【镇敌】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHENDI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'caozhen_zhendi_target', '镇敌',
        '选择一名角色：其摸一张牌，然后其不能使用和打出牌直到本回合结束或其的体力值改变',
        candidates, { caozhenZhendiOwner: indexOfGeneral(state, general) })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caozhen_zhendi_target', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const idx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    const drawn = drawForGeneral(state, target, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【镇敌】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    target.zhendiBlockedTurn = state.turnSerial
    target.zhendiHpMark = target.hp
    addLog(state, `【镇敌】【${getGeneralName(target)}】本回合不能使用和打出牌（体力改变或回合结束解除）`)
    return
}) as ResponseHandler)

/** 明伐是否还在失效期 */
function mingfaLocked(state: GameState, general: GeneralInstance): boolean {
    const idx = general.mingfaLockTargetIndex
    if (idx === undefined) return false
    const target = state.generals[idx]
    if (!target || !target.alive) {
        general.mingfaLockTargetIndex = undefined
        general.mingfaLockTargetHp = undefined
        return false
    }
    // 只有「回复体力」（体力高于明伐后的数值）才解禁；继续掉血不算回复
    if (target.hp > (general.mingfaLockTargetHp ?? 0)) {
        general.mingfaLockTargetIndex = undefined
        general.mingfaLockTargetHp = undefined
        return false
    }
    if (target.hp < (general.mingfaLockTargetHp ?? 0)) general.mingfaLockTargetHp = target.hp
    return true
}

/** 明伐是否还能发（失效期内不可用） */
export function mingfaAvailable(state: GameState, general: GeneralInstance): boolean {
    return !mingfaLocked(state, general)
}

/** 明伐：出牌阶段，对一名体力值大于 1 的角色造成 1 点伤害，然后本技能失效 */
const runMingfa: SkillHandler = (state, general) => {
    if (!hasSkill(general, MINGFA)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (mingfaLocked(state, general)) {
        return { error: '【明伐】已失效：目标既未死亡也未回复体力' }
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp > 1)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有体力值大于1的角色' }
    askChooseTarget(state, general, 'caozhen_mingfa_target', '明伐',
        '对一名体力值大于1的角色造成1点伤害，然后此技能失效直到其死亡或回复体力',
        candidates, { mingfaOwner: indexOfGeneral(state, general) })
    return
}

registerSkillHandler(MINGFA, runMingfa)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caozhen_mingfa_target', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const idx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive || target.hp <= 1) return { error: '该角色体力值不大于1' }
    state.pendingResponseQueue.shift()
    general.mingfaLockTargetIndex = idx
    general.mingfaLockTargetHp = target.hp - 1
    addLog(state, `【${getGeneralName(general)}】【明伐】对【${getGeneralName(target)}】造成1点伤害（其死亡或回复体力前此技能失效）`)
    dealDamage(state, general, target, 1)
    return
}) as ResponseHandler)
/**
 * 主动技在进入选项窗口后、玩家选「取消 / 放弃」时撤销通用发动计数。
 *
 * 主动技入口在结算前先记一次（noteSkillUsed 统计 + 圣质等联动），并会把技能写进
 * skillsUsedThisTurn / skillUseCountsThisTurn / skillUsesByPhase。若结算只是弹出
 * 选项窗口、玩家随后点取消，则视同未发动：这里把这次入口记账原样撤掉。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'

export interface ActiveSkillUseRecord {
    undo?: () => void
    skillKey: string
    phaseKey: string
    /** 入口自动补进 skillsUsedThisTurn 的技能 id（仅当技能实现自己没记时才有） */
    autoPushedSkillId?: string
    prevShengzhiNext?: boolean
}

const activeUseStacks = new WeakMap<GameState, Map<string, ActiveSkillUseRecord[]>>()

export function stashActiveSkillUse(state: GameState, general: GeneralInstance, skillId: string, rec: ActiveSkillUseRecord): void {
    const key = `${state.generals.indexOf(general)}|${skillId}`
    let byKey = activeUseStacks.get(state)
    if (!byKey) {
        byKey = new Map()
        activeUseStacks.set(state, byKey)
    }
    const stack = byKey.get(key) ?? []
    stack.push(rec)
    byKey.set(key, stack)
}

/** 取消某个主动技本次选项窗口的发动：撤销统计与限次记账，返回是否找到并撤销了记录 */
export function cancelActiveSkillUse(state: GameState, general: GeneralInstance, skillId: string): boolean {
    const key = `${state.generals.indexOf(general)}|${skillId}`
    const byKey = activeUseStacks.get(state)
    const stack = byKey?.get(key)
    const rec = stack?.pop()
    if (!rec) return false
    if (rec.autoPushedSkillId) {
        const at = general.skillsUsedThisTurn.lastIndexOf(rec.autoPushedSkillId)
        if (at >= 0) general.skillsUsedThisTurn.splice(at, 1)
    }
    const counts = general.skillUseCountsThisTurn
    if (counts && (counts[rec.skillKey] ?? 0) > 0) counts[rec.skillKey] -= 1
    const phase = general.skillUsesByPhase
    const phaseKey = `${rec.phaseKey}|${rec.skillKey}`
    if (phase && (phase[phaseKey] ?? 0) > 0) phase[phaseKey] -= 1
    rec.undo?.()
    if (rec.prevShengzhiNext !== undefined) general.shengzhiNext = rec.prevShengzhiNext
    return true
}

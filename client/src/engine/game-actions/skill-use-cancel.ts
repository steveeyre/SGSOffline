/**
 * 主动技在进入首个询问窗口后、玩家选「取消 / 放弃」时撤销通用发动计数。
 *
 * 主动技入口在结算前先记一次（noteSkillUsed 统计 + 圣质等联动），并会把技能写进
 * skillsUsedThisTurn / skillUseCountsThisTurn / skillUsesByPhase。若结算只是弹出
 * 首个询问窗口、玩家随后点取消，则视同未发动：这里把这次入口记账原样撤掉
 * （方案 A「主动窗第一步取消即整段回滚：不记次、不扣牌、不推进」的通用部分）。
 *
 * 首问绑定：每次成功入栈的记录都保存当次首问窗口的对象引用（`firstWindow`）。
 * 只有「被放弃的正好是这个窗口对象」才会回滚——后续步骤（如第二步选牌、第二段
 * 结算）上再点放弃，属于步骤内的取消/结束选择，不能把整次发动记的账撤掉。
 * 通过 `handleUseSkill` 发动但根本没弹窗的技能不入栈（无窗口可取消）。
 */
import type { GameState, GeneralInstance, PendingResponse } from 'sgsoffline-shared'

export interface ActiveSkillUseRecord {
    undo?: () => void
    skillKey: string
    phaseKey: string
    /** 入口自动补进 skillsUsedThisTurn 的技能 id（仅当技能实现自己没记时才有） */
    autoPushedSkillId?: string
    prevShengzhiNext?: boolean
    /** 该次主动技首问的询问窗口（入队对象引用）；没有弹窗的发动不记录 */
    firstWindow?: PendingResponse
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

function applyCancel(general: GeneralInstance, rec: ActiveSkillUseRecord): void {
    if (rec.autoPushedSkillId) {
        const at = general.skillsUsedThisTurn.lastIndexOf(rec.autoPushedSkillId)
        if (at >= 0) general.skillsUsedThisTurn.splice(at, 1)
    }
    const counts = general.skillUseCountsThisTurn
    if (counts && (counts[rec.skillKey] ?? 0) > 0) {
        counts[rec.skillKey] -= 1
        if (counts[rec.skillKey] === 0) delete counts[rec.skillKey]
    }
    const phase = general.skillUsesByPhase
    const phaseKey = `${rec.phaseKey}|${rec.skillKey}`
    if (phase && (phase[phaseKey] ?? 0) > 0) {
        phase[phaseKey] -= 1
        if (phase[phaseKey] === 0) delete phase[phaseKey]
    }
    rec.undo?.()
    if (rec.prevShengzhiNext !== undefined) general.shengzhiNext = rec.prevShengzhiNext
}

/**
 * 取消某个主动技本次选项窗口的发动：撤销统计与限次记账，返回是否找到并撤销了记录。
 * 传入 `pending` 时只在栈顶记录的首问窗口正好是它时才撤销（防止误撤之前已成功发动的旧记录）；
 * 不传时按栈顶直接撤销（旧口径，保留给明确知道自己就是首问窗口的调用方）。
 */
export function cancelActiveSkillUse(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    pending?: PendingResponse,
): boolean {
    const key = `${state.generals.indexOf(general)}|${skillId}`
    const byKey = activeUseStacks.get(state)
    const stack = byKey?.get(key)
    if (!stack || stack.length === 0) return false
    if (pending && stack[stack.length - 1].firstWindow !== pending) return false
    const rec = stack.pop()
    if (!rec) return false
    applyCancel(general, rec)
    return true
}

/**
 * 引擎统一放弃入口用：若被放弃的窗口正是某次主动技发动的首问窗口，撤销该次入口记账。
 * 与技能 id 无关（按对象引用匹配），被动触发窗、后续步骤窗都不会命中。
 */
export function cancelActiveSkillUseAtWindow(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
): boolean {
    const byKey = activeUseStacks.get(state)
    if (!byKey) return false
    const prefix = `${state.generals.indexOf(general)}|`
    for (const [key, stack] of byKey) {
        if (!key.startsWith(prefix)) continue
        const top = stack[stack.length - 1]
        if (!top || top.firstWindow !== pending) continue
        stack.pop()
        applyCancel(general, top)
        return true
    }
    return false
}

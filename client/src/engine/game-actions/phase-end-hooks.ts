/**
 * 阶段结束时「批次级」被动技能检查点注册表（断鞅 / 佯疾 等）。
 *
 * turn-* 等核心流程文件不允许反向 import 具体武将包（会经 auto-execute → turn-manager 成环），
 * 技能包在模块求值时把自己的阶段结束检查登记进来，流程文件只调用 runPhaseEndHooks(state)。
 */
import type { GameState } from 'sgsoffline-shared'

type PhaseEndHook = (state: GameState) => void

const hooks: PhaseEndHook[] = []

export function registerPhaseEndHook(fn: PhaseEndHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runPhaseEndHooks(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    for (const fn of hooks) fn(state)
}

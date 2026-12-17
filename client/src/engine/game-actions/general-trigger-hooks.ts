/**
 * 通用常驻技能检查钩子的注册表（乱斗池第三十五批起使用）。
 *
 * skill-core 处于依赖底层，不允许直接 import 具体武将包（会与响应链成环）；
 * 技能包在模块求值时把「每次结算后要检查的被动/锁定技」登记进来。
 */
import type { GameState } from 'sgsoffline-shared'

type GeneralTriggerHook = (state: GameState) => void

const hooks: GeneralTriggerHook[] = []

export function registerGeneralTriggerHook(fn: GeneralTriggerHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runGeneralTriggerHooks(state: GameState): void {
    for (const fn of hooks) fn(state)
}

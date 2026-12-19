/**
 * `syncCardState` 末尾的牌区同步钩子。
 *
 * `syncCardState` 在每个动作后统一同步各类牌区记账；具体技能包把「按手牌/装备区差集
 * 记一笔」的逻辑登记在这里，避免 skill-core 直接 import 具体武将技能包。
 */
import type { GameState } from 'sgsoffline-shared'

export type CardStateSyncHook = (state: GameState) => void

const hooks: CardStateSyncHook[] = []

export function registerCardStateSyncHook(fn: CardStateSyncHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runCardStateSyncHooks(state: GameState): void {
    for (const fn of hooks) fn(state)
}
/**
 * 用牌时「此牌不能被响应」钩子。
 *
 * `card-play.ts` 在目标与合法性校验完成后统一跑一遍本钩子；技能包把「使这张牌不能被响应」
 * 的判定登记在这里，避免核心用牌流程直接 import 具体武将技能包。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type CardUseUnavoidableHook = (
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
) => void

const hooks: CardUseUnavoidableHook[] = []

export function registerCardUseUnavoidableHook(fn: CardUseUnavoidableHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runCardUseUnavoidableHooks(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const fn of hooks) fn(state, general, card, targets)
}
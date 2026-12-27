/**
 * 响应牌使用后的通知钩子。
 *
 * 响应【闪】/【桃】/【杀】/【无懈可击】不走 `dispatchCardUse`，因此不会进入
 * `triggerUseCardResolvedHooks`。百出等「每当你使用牌」技能需要通过这里看到响应牌。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type ResponseCardUseHook = (state: GameState, general: GeneralInstance, card: Card) => void

const hooks: ResponseCardUseHook[] = []

export function registerResponseCardUseHook(fn: ResponseCardUseHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runResponseCardUseHooks(state: GameState, general: GeneralInstance, card: Card): void {
    for (const fn of hooks) fn(state, general, card)
}
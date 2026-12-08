/**
 * 「一张牌被使用」的通知钩子（在牌的结算结束之后触发）。
 *
 * 萦香（族荀莳）需要在「‘萦香’被使用后」让原持有者与持有者各摸一张；
 * 使用牌的入口在 card-play.ts 的 dispatchCardUse，那里不能反向 import 具体技能包，
 * 因此提供这个注册表。与 damage-aftershock 同一套单向依赖写法。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type CardUsedHook = (state: GameState, user: GeneralInstance, card: Card) => void

const hooks: CardUsedHook[] = []

export function registerCardUsedHook(fn: CardUsedHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runCardUsedHooks(state: GameState, user: GeneralInstance, card: Card): void {
    for (const fn of hooks) fn(state, user, card)
}

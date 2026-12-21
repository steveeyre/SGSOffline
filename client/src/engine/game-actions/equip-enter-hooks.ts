/**
 * 「装备牌进入装备区之后」的钩子。
 * 祈禳（诸葛果）需要在此处询问是否从牌堆获得一张锦囊牌。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type EquipEnterHook = (state: GameState, general: GeneralInstance, card: Card) => void

const hooks: EquipEnterHook[] = []

export function registerEquipEnterHook(fn: EquipEnterHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runEquipEnterHooks(state: GameState, general: GeneralInstance, card: Card): void {
    for (const fn of hooks) fn(state, general, card)
}
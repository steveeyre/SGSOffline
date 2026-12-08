/**
 * 「牌不因使用而进入弃牌堆」的通知钩子。
 *
 * 萦香（族荀莳）的「若‘萦香’不因使用而失去」需要知道牌是被弃置掉的；
 * `base.ts` 的 discardCardsOf 是弃置手牌的统一出口，但它只通知数量（
 * registerDiscardBatchHook 的签名是 (state, general, count)），拿不到具体牌。
 * 这里补一个带牌面的注册表，供技能包登记；base 只负责调用。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type CardLostHook = (state: GameState, owner: GeneralInstance, cards: Card[]) => void

const hooks: CardLostHook[] = []

export function registerCardLostHook(fn: CardLostHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runCardLostHooks(state: GameState, owner: GeneralInstance, cards: Card[]): void {
    if (cards.length === 0) return
    for (const fn of hooks) fn(state, owner, cards)
}

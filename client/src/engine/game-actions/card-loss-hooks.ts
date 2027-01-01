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

/** 牌进入弃牌堆的即时通知（舰楼②等需要“进入弃牌堆当刻”触发，而非阶段末懒扫描） */
export type CardEnterDiscardHook = (state: GameState, cards: Card[]) => void

const enterDiscardHooks: CardEnterDiscardHook[] = []

export function registerCardEnterDiscardHook(fn: CardEnterDiscardHook): void {
    if (!enterDiscardHooks.includes(fn)) enterDiscardHooks.push(fn)
}

export function runCardEnterDiscardHooks(state: GameState, cards: Card[]): void {
    if (cards.length === 0) return
    for (const fn of enterDiscardHooks) fn(state, cards)
}

/**
 * 「本应进入弃牌堆的牌改投别处」的拦截钩子。
 *
 * 目前由枣祗【积粟】使用：以「将牌置于武将牌上」的方式使用实体牌时，
 * 该牌正常结算，但不进入弃牌堆，而是置于武将牌上。
 * 返回 true 表示该牌已由钩子处理，不再推入 state.discard，也不触发进入弃牌堆钩子。
 */
export type CardDiscardRedirectHook = (state: GameState, card: Card) => boolean

const discardRedirectHooks: CardDiscardRedirectHook[] = []

export function registerCardDiscardRedirectHook(fn: CardDiscardRedirectHook): void {
    if (!discardRedirectHooks.includes(fn)) discardRedirectHooks.push(fn)
}

/**
 * 把牌置入弃牌堆的唯一入口：先推入 state.discard，再当刻通知所有「进入弃牌堆」钩子。
 * 覆盖使用、打出、判定、拼点、重铸、顶替装备、技能弃置、直接置入弃牌堆等全部形式，
 * 避免各调用点（尤其舰楼②）各自手写 push 而漏掉即时触发。
 * 若某张牌被「改投别处」钩子接管（如积粟置于武将牌上），则不进入弃牌堆。
 */
export function enterDiscardPile<T extends { discard: any[] }>(state: T, ...cards: any[]): void {
    const real = cards.filter((c): c is Card => !!c)
    if (real.length === 0) return
    const standard = Array.isArray((state as any)?.generals)
    const entering: Card[] = []
    for (const card of real) {
        let redirected = false
        if (standard) {
            for (const fn of discardRedirectHooks) {
                if (fn(state as unknown as GameState, card)) {
                    redirected = true
                    break
                }
            }
        }
        if (!redirected) entering.push(card)
    }
    if (entering.length === 0) return
    state.discard.push(...entering)
    // 塔防等模式的牌区没有武将/待响应队列，仅标准对局状态需要触发武将技能钩子
    if (standard) runCardEnterDiscardHooks(state as unknown as GameState, entering)
}

/**
 * 入弃牌堆钩子遇到已有待响应窗口时的延后补问入口。
 * 由响应/用牌/用技能的统一出口在队列空闲时调用，避免装备牌入弃牌堆时因正在等待
 * 其他响应而被静默吞掉（舰楼②在打出、响应、拼点等阶段入弃牌堆时仍能补问）。
 */
export type CardEnterDiscardFlushHook = (state: GameState) => void

const flushHooks: CardEnterDiscardFlushHook[] = []

export function registerCardEnterDiscardFlushHook(fn: CardEnterDiscardFlushHook): void {
    if (!flushHooks.includes(fn)) flushHooks.push(fn)
}

export function flushCardEnterDiscardHooks(state: GameState): void {
    for (const fn of flushHooks) fn(state)
}

/**
 * 「一张牌被使用」的通知钩子（在牌的结算结束之后触发）。
 *
 * 萦香（族荀莳）需要在「‘萦香’被使用后」让原持有者与持有者各摸一张；
 * 使用牌的入口在 card-play.ts 的 dispatchCardUse，那里不能反向 import 具体技能包，
 * 因此提供这个注册表。与 damage-aftershock 同一套单向依赖写法。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

/** 「一张牌的结算触发了使用牌后结算钩子」的通知（沿用 triggerUseCardResolvedHooks 的触发时机） */
export type CardResolvedHook = (
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targetIndices: number[],
) => void

const resolvedHooks: CardResolvedHook[] = []

export function registerCardResolvedHook(fn: CardResolvedHook): void {
    if (!resolvedHooks.includes(fn)) resolvedHooks.push(fn)
}

export function runCardResolvedHooks(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    for (const fn of resolvedHooks) fn(state, user, card, targetIndices)
}

export type CardUsedHook = (
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets?: GeneralInstance[],
) => void

const hooks: CardUsedHook[] = []

export function registerCardUsedHook(fn: CardUsedHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runCardUsedHooks(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets?: GeneralInstance[],
): void {
    for (const fn of hooks) fn(state, user, card, targets)
}

/** 「一张牌被使用、目标已确定」的通知（在牌的结算开始之前触发） */
export type CardDeclaredHook = (
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
) => void

const declaredHooks: CardDeclaredHook[] = []

export function registerCardDeclaredHook(fn: CardDeclaredHook): void {
    if (!declaredHooks.includes(fn)) declaredHooks.push(fn)
}

export function runCardDeclaredHooks(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const fn of declaredHooks) fn(state, user, card, targets)
}

/** 「群体锦囊实际目标已展开」的通知（供依赖完整目标集的技能比较上一张牌） */
export type CardTargetsExpandedHook = (
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
) => void

const targetsExpandedHooks: CardTargetsExpandedHook[] = []

export function registerCardTargetsExpandedHook(fn: CardTargetsExpandedHook): void {
    if (!targetsExpandedHooks.includes(fn)) targetsExpandedHooks.push(fn)
}

export function runCardTargetsExpandedHooks(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const fn of targetsExpandedHooks) fn(state, user, card, targets)
}

/** 角色实际使用一张【杀】时（含技能直接调用 handleSlashUse 的虚拟【杀】） */
export type SlashUsedHook = (state: GameState, user: GeneralInstance, card: Card) => void
const slashUsedHooks: SlashUsedHook[] = []
export function registerSlashUsedHook(fn: SlashUsedHook): void {
    if (!slashUsedHooks.includes(fn)) slashUsedHooks.push(fn)
}
export function runSlashUsedHooks(state: GameState, user: GeneralInstance, card: Card): void {
    for (const fn of slashUsedHooks) fn(state, user, card)
}

/** 「一张基本牌被打出」的通知（打出入口只有 general/card，没有 state） */
export type CardPlayedHook = (
    general: GeneralInstance,
    card: Card,
    state?: GameState,
    conversionOutput?: string,
) => void

const playedHooks: CardPlayedHook[] = []

export function registerCardPlayedHook(fn: CardPlayedHook): void {
    if (!playedHooks.includes(fn)) playedHooks.push(fn)
}

export function runCardPlayedHooks(general: GeneralInstance, card: Card, state?: GameState, conversionOutput?: string): void {
    for (const fn of playedHooks) fn(general, card, state, conversionOutput)
}

/** 「【杀】全部目标结算完毕」通知：不依赖 card.usedByIndex（虚拟【杀】可能没有） */
export type SlashSettledHook = (state: GameState, card: Card) => void

const slashSettledHooks: SlashSettledHook[] = []

export function registerSlashSettledHook(fn: SlashSettledHook): void {
    if (!slashSettledHooks.includes(fn)) slashSettledHooks.push(fn)
}

export function runSlashSettledHooks(state: GameState, card: Card): void {
    for (const fn of slashSettledHooks) fn(state, card)
}

/** 「【杀】指定目标时」通知（整张【杀】的目标列表已确定、尚未进入逐目标结算） */
export type SlashTargetsHook = (
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
) => void

const slashTargetsHooks: SlashTargetsHook[] = []

export function registerSlashTargetsHook(fn: SlashTargetsHook): void {
    if (!slashTargetsHooks.includes(fn)) slashTargetsHooks.push(fn)
}

export function runSlashTargetsHooks(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const fn of slashTargetsHooks) fn(state, general, card, targets)
}

/** 【杀】指定目标合法性确定后、进入逐目标结算前的追加目标钩子（如夏侯尚【问锋】） */
export type SlashTargetsPreHook = (
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
) => void

const slashTargetsPreHooks: SlashTargetsPreHook[] = []

export function registerSlashTargetsPreHook(fn: SlashTargetsPreHook): void {
    if (!slashTargetsPreHooks.includes(fn)) slashTargetsPreHooks.push(fn)
}

export function runSlashTargetsPreHooks(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const fn of slashTargetsPreHooks) fn(state, general, card, targets)
}

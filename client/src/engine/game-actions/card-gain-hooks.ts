/**
 * 「获得牌」钩子：其他角色获得某个角色的牌之后回调。
 *
 * 引擎没有统一的移牌入口，「获得」散落在顺手牵羊 / 突袭 / 借刀杀人 / 技能夺牌 / 装备区被拿走
 * 等逐处 move 里；唯一能一次覆盖的是 `respond-batch.ts` 的 `noteGainedHandCards`
 * 手牌增量基线（恩怨 / 突袭 / 伪诚都吃这一份），因此在这里登记回调、由它统一派发。
 *
 * 只依赖 shared 类型，不反向引用结算模块，避免与 damage / card-play 形成循环。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'

export type CardGainHook = (
    state: GameState,
    receiver: GeneralInstance,
    addedCardIds: string[],
    /** 上一次同步时各角色手牌 id 快照 */
    prevOwn: Map<number, Set<string>>,
    /** 本次同步时各角色手牌 + 装备区 id 快照 */
    curOwn: Map<number, Set<string>>,
) => void

const hooks: CardGainHook[] = []

/** 手牌数实际增加（增加后的张数大于增加前）时回调，用于「当一名角色手牌数增加时」类技能 */
export type HandIncreaseHook = (
    state: GameState,
    receiver: GeneralInstance,
    addedCardIds: string[],
) => void
const handIncreaseHooks: HandIncreaseHook[] = []

export function registerHandIncreaseHook(hook: HandIncreaseHook): void {
    handIncreaseHooks.push(hook)
}

export function runHandIncreaseHooks(
    state: GameState,
    receiver: GeneralInstance,
    addedCardIds: string[],
): void {
    for (const hook of [...handIncreaseHooks]) hook(state, receiver, addedCardIds)
}

export function registerCardGainHook(hook: CardGainHook): void {
    hooks.push(hook)
}

export function runCardGainHooks(
    state: GameState,
    receiver: GeneralInstance,
    addedCardIds: string[],
    prevOwn: Map<number, Set<string>>,
    curOwn: Map<number, Set<string>>,
): void {
    for (const hook of hooks) hook(state, receiver, addedCardIds, prevOwn, curOwn)
}

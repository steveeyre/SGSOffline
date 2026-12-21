/**
 * 「牌堆牌数量增加后」钩子（蛀国等）。
 *
 * 引擎中改写牌堆的位置不止一处，这里提供一个轻量通知入口：
 * 任何把牌置入牌堆的流程在完成后调用 `runDeckGrowHooks(state, beforeLen)`。
 * 技能包只依赖本文件，不反向引用核心结算。
 */
import type { GameState } from 'sgsoffline-shared'

export type DeckGrowHook = (state: GameState, beforeLen: number, afterLen: number) => void

const hooks: DeckGrowHook[] = []

export function registerDeckGrowHook(hook: DeckGrowHook): void {
    hooks.push(hook)
}

export function runDeckGrowHooks(state: GameState, beforeLen: number): void {
    const afterLen = state.deck.length
    if (afterLen <= beforeLen) return
    for (const hook of [...hooks]) hook(state, beforeLen, afterLen)
}
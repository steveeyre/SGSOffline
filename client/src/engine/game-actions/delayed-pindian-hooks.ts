/**
 * 延时拼点扣置完成的监听器。
 *
 * 单独放一个不依赖任何引擎模块的小文件：pindian.ts 与技能模块都要用，
 * 若把登记表放在 pindian.ts 里，技能模块 → pindian → damage → 回合流程 → 技能模块
 * 这条环会在模块初始化阶段读到还没赋值的数组。
 */
import type { GameState } from 'sgsoffline-shared'

export type DelayedPindianEntry = NonNullable<GameState['delayedPindians']>[number]
export type DelayedStashListener = (state: GameState, entry: DelayedPindianEntry) => void

const listeners: DelayedStashListener[] = []

export function onDelayedPindianStashed(listener: DelayedStashListener): void {
    listeners.push(listener)
}

export function notifyDelayedPindianStashed(state: GameState, entry: DelayedPindianEntry): void {
    for (const listener of listeners) listener(state, entry)
}

/** 公开结果后的后续结算（按 skillId 查表） */
export type DelayedPindianHandler = (
    state: GameState,
    entry: DelayedPindianEntry,
    initiatorWon: boolean,
) => void

const handlers = new Map<string, DelayedPindianHandler>()

export function registerDelayedPindian(skillId: string, handler: DelayedPindianHandler): void {
    handlers.set(skillId, handler)
}

export function getDelayedPindianHandler(skillId: string): DelayedPindianHandler | undefined {
    return handlers.get(skillId)
}

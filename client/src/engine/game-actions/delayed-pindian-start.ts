/**
 * 延时拼点（拼点的子类）。
 *
 * 与普通拼点的差别只有结算时机：双方照样各选一张牌，但选完不比较、不公布，
 * 两张牌从游戏里移出（扣置在 state.delayedPindians），等到技能给出公开条件时再比较。
 * 回合结束时仍未公开的，在 finishTurnMeta 里移回弃牌堆，并且不再执行拼点后续。
 *
 * 依赖方向：本文件只依赖 pindian 的选牌流程与状态记账，不 import index.ts；
 * 各技能的后续结算通过 registerDelayedPindian 注册，避免这里反向引用技能模块。
 */

import { GameState, GeneralInstance } from 'sgsoffline-shared'

/** 普通拼点的发起函数：由 index.ts 注入，避免技能模块在响应表初始化前拉起 pindian */
let pindianStartFn: ((state: GameState, initiator: GeneralInstance, opponent: GeneralInstance,
    skillId: string, skillName: string, extra?: Record<string, unknown>) => boolean) | undefined

export function initDelayedPindianStart(fn: typeof pindianStartFn): void {
    pindianStartFn = fn
}

/** 发起延时拼点：走普通拼点的选牌流程，只把「是否立即比较」标记为延时 */
export function startDelayedPindian(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    skillId: string,
    skillName: string,
    extra: Record<string, unknown> = {},
): boolean {
    if (!pindianStartFn) return false
    return pindianStartFn(state, initiator, opponent, skillId, skillName, { ...extra, delayed: true })
}

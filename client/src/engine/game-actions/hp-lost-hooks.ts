/**
 * 「失去体力」钩子注册表。
 *
 * `damage.ts` 的 `loseHp` 是核心原语（苦肉、救主、矢北、乱武放弃等都用它），
 * 里面原本直接调用界黄盖的【诈降】。为了让核心不认识武将，这里提供一条按 `order`
 * 排序的钩子表：`loseHp` 在体力已扣、日志已写、`notifyHpChanged` 之后跑一次钩子，
 * 再判断濒死。钩子自己决定「我有没有这个技能、要不要处理」，核心不再判断技能 id。
 *
 * 注意：钩子跑到时角色可能已 `hp <= 0`，此时触发询问要排在濒死之后（诈降就是这样：
 * 先 push 摸牌询问、由濒死流程先结算，故它自己 push 队列即可）。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'

export interface HpLostCtx {
    state: GameState
    target: GeneralInstance
    /** 本次失去的体力值（正数） */
    amount: number
}

type HpLostHook = (ctx: HpLostCtx) => void

const hooks: Array<{ order: number; fn: HpLostHook }> = []

/** 登记一条「失去体力后」钩子；同一 order 内按登记先后执行 */
export function registerHpLostHook(order: number, fn: HpLostHook): void {
    hooks.push({ order, fn })
    hooks.sort((a, b) => a.order - b.order)
}

/** 执行全部「失去体力后」钩子 */
export function runHpLostHooks(ctx: HpLostCtx): void {
    for (const { fn } of hooks) fn(ctx)
}

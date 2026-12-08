/**
 * 「伤害值修正」钩子注册表。
 *
 * 与 `damage-prevent-hooks.ts` 的区别：这一类的钩子**不结束结算**，只是把 `amount` 加一减一
 * 然后继续往下走（链祸、骄恣、畜鸣都是「锁定技，此伤害 +1」）。它们在同一段连续出现，
 * 顺序互相影响（-1 与 +1 谁先谁后只影响日志，但「只发动一次」的 `staticDone` 会互相牵制），
 * 所以这里用一个 stage、按 `order` 串行：每个钩子读当前 `ctx.amount`，返回自己造成的增量。
 *
 * 核心侧写法：
 *
 * ```ts
 * amount = runDamageModifyHooks('amount', modifyBase, amount)
 * ```
 *
 * 钩子内部照常写日志；`staticDone` 用来保证「同一次伤害只结算一次」。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import type { DamageOpts } from '../damage-opts'

export type DamageModifyStage = 'amount' | 'gongqing' | 'wushuang'

export interface DamageModifyBase {
    state: GameState
    attacker: GeneralInstance | null | undefined
    target: GeneralInstance
    damageCardId?: string
    nature: 'normal' | 'fire' | 'thunder'
    opts?: DamageOpts
    staticDone: Set<string>
}

export interface DamageModifyCtx extends DamageModifyBase {
    /** 进入本钩子时的伤害值（前一个钩子的增量已叠加） */
    amount: number
}

/** 返回本次修正的增量（+1 / -1 / 0），不处理就返回 0 */
export type DamageModifyHook = (ctx: DamageModifyCtx) => number

const stages: Record<DamageModifyStage, Array<{ order: number; fn: DamageModifyHook }>> = {
    amount: [],
    // 中段的两个单点修正：位置卡在别的修正之间，所以各自一个 stage，由核心在原位置调用
    gongqing: [],
    wushuang: [],
}

/** 在某个修正位置登记钩子；同 order 按登记先后执行 */
export function registerDamageModifyHook(
    stage: DamageModifyStage,
    order: number,
    fn: DamageModifyHook,
): void {
    stages[stage].push({ order, fn })
    stages[stage].sort((a, b) => a.order - b.order)
}

/** 跑一组修正钩子，返回修正后的伤害值 */
export function runDamageModifyHooks(
    stage: DamageModifyStage,
    base: DamageModifyBase,
    amount: number,
): number {
    let current = amount
    for (const { fn } of stages[stage]) {
        const ctx: DamageModifyCtx = { ...base, amount: current }
        current += fn(ctx)
    }
    return current
}

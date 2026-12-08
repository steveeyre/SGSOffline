/**
 * 「伤害结算最前段」钩子：`dealDamage` 里在 `staticDone` 刚建好、任何修正与防止都还没跑的那几块。
 *
 * 与 `damage-prevent-hooks.ts` 的区别：
 * - 位置更早（刚直甚至在「识预 / 绝围 / 椎锋」之前）；
 * - 允许改伤害值（异合 +1、进谏 ±1 再反向记账），所以 `amount` 用可变盒子传，钩子直接改；
 * - 仍然用「返回 true = 本次伤害到此结束」表达刚直那种整段换成失去体力的情形。
 *
 * 核心侧写法：
 *
 * ```ts
 * const ctx = preCtx()
 * if (runDamagePreHooks('convert', ctx)) return
 * amount = ctx.amount.value
 * ```
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import type { DamageOpts } from '../damage-opts'

export type DamagePreStage = 'convert' | 'yihe' | 'jinjian'

export interface DamagePreCtx {
    state: GameState
    attacker: GeneralInstance | null | undefined
    target: GeneralInstance
    /** 伤害值（可变：钩子直接改 `.value`，调用方读回） */
    amount: { value: number }
    damageCardId?: string
    opts?: DamageOpts
    staticDone: Set<string>
    resume: (extra?: DamageOpts) => DamageOpts
}

export type DamagePreHook = (ctx: DamagePreCtx) => boolean

const stages: Record<DamagePreStage, Array<{ order: number; fn: DamagePreHook }>> = {
    convert: [],
    yihe: [],
    jinjian: [],
}

/** 在某个最前段位置登记钩子；同 order 按登记先后执行 */
export function registerDamagePreHook(stage: DamagePreStage, order: number, fn: DamagePreHook): void {
    stages[stage].push({ order, fn })
    stages[stage].sort((a, b) => a.order - b.order)
}

/** 跑一组最前段钩子；返回 true 表示本次伤害已处理完（调用方直接 return） */
export function runDamagePreHooks(stage: DamagePreStage, ctx: DamagePreCtx): boolean {
    for (const { fn } of stages[stage]) {
        if (fn(ctx)) return true
    }
    return false
}

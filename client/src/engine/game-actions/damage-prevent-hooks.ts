/**
 * 「伤害结算前」的防止 / 改判钩子。
 *
 * `dealDamage` 的前半段有一串「某技能使这次伤害被防止、被改写、或整段换成失去体力」的单点判定。
 * 它们的**位置**比技能本身更重要：每一处都卡在两段通用逻辑（标记型防止、防具修正、弘仪判定等）
 * 之间，前后顺序变了就是另一套结算。所以这里不做一条总钩子，而是按「结算位置」开 stage，
 * 核心在每个原位置跑一次 `runDamagePreventHooks(stage, ctx)`，钩子自己判断技能 id 与条件。
 *
 * 钩子返回 `true` 表示「这次伤害已经处理完」——调用方直接 `return`（与原内联的 `return` 等价）。
 * 返回 `false` / 不返回则继续往下走。同一 stage 内按 `order` 升序执行，第一个返回 true 的生效。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import type { DamageOpts } from '../damage-opts'

export type DamagePreventStage = 'lixun' | 'zhiman' | 'qingxi' | 'huaiyu' | 'tianxiang' | 'biejun' | 'weimu' | 'xiuhao'
    | 'keshou' | 'jieyuan' | 'gongqing'

export interface DamagePreventCtx {
    state: GameState
    attacker: GeneralInstance | null | undefined
    target: GeneralInstance
    /** 当前的伤害值（前面的修正已叠加） */
    amount: number
    damageCardId?: string
    /** 已归一化：`opts?.nature ?? 'normal'` */
    nature: 'normal' | 'fire' | 'thunder'
    opts?: DamageOpts
    /** 本次结算已结算过的静态修正，用于「每次结算只发动一次」的技能 */
    staticDone: Set<string>
    /** 中断后恢复结算用的 opts 构造器：保留当前已结算的静态修正 */
    resume: (extra?: DamageOpts) => DamageOpts
    /** 核心原语：把伤害视为失去体力（不触发受伤类技能） */
    loseHp: (state: GameState, target: GeneralInstance, amount: number) => void
}

export type DamagePreventHook = (ctx: DamagePreventCtx) => boolean | void

const stages: Record<DamagePreventStage, Array<{ order: number; fn: DamagePreventHook }>> = {
    lixun: [],
    zhiman: [],
    qingxi: [],
    huaiyu: [],
    tianxiang: [],
    biejun: [],
    weimu: [],
    xiuhao: [],
    keshou: [],
    jieyuan: [],
    gongqing: [],
}

/** 在某个结算位置登记钩子；同 order 按登记先后执行 */
export function registerDamagePreventHook(
    stage: DamagePreventStage,
    order: number,
    fn: DamagePreventHook,
): void {
    stages[stage].push({ order, fn })
    stages[stage].sort((a, b) => a.order - b.order)
}

/** 跑某个结算位置的钩子；有钩子认领（返回 true）则返回 true */
export function runDamagePreventHooks(stage: DamagePreventStage, ctx: DamagePreventCtx): boolean {
    for (const { fn } of stages[stage]) {
        if (fn(ctx)) return true
    }
    return false
}

/**
 * 伤害修正 / 拦截钩子注册表。
 *
 * 与 damage.ts 分成两层：本文件只依赖 shared 与 `damage-opts`，不 import 任何结算模块，
 * 因此即使在 esbuild 打包环里被技能包顶层调用，数组也已经初始化完成。
 * 结算侧（damage.ts）从这里读取钩子列表并执行。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import type { DamageOpts } from '../damage-opts'

export interface DamageHookInfo {
    /** 造成伤害的牌 ID；体力流失等无牌伤害为 undefined */
    cardId?: string
    /** 此伤害是否来自【杀】 */
    fromSlash?: boolean
    /** 此伤害是否来自【决斗】 */
    fromDuel?: boolean
    /** 造成伤害的牌名（能在场上 / 各牌区按 id 找回时才有） */
    cardName?: string
    /** 伤害属性（藤甲、火攻连营等依赖它） */
    nature?: 'normal' | 'fire' | 'thunder'
}

export type DamageHook = (
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    info?: DamageHookInfo,
) => number

export const damageHooks: DamageHook[] = []

/** 注册伤害钩子，返回注销函数；不注册时引擎行为不变 */
export function registerDamageHook(hook: DamageHook): () => void {
    damageHooks.push(hook)
    return () => {
        const i = damageHooks.indexOf(hook)
        if (i >= 0) damageHooks.splice(i, 1)
    }
}

/**
 * 伤害拦截钩子：命中即「这次伤害由询问接管」，dealDamage 立刻返回。
 * 与 damageHooks（只能改数值）不同，拦截方负责 push 询问，并在玩家放弃时自行恢复结算。
 */
export type DamageInterceptArgs = {
    state: GameState
    attacker: GeneralInstance | null
    target: GeneralInstance
    amount: number
    damageCardId?: string
    resumeOpts: DamageOpts
}

export const damageInterceptHooks: Array<(args: DamageInterceptArgs) => boolean> = []

export function registerDamageInterceptHook(hook: (args: DamageInterceptArgs) => boolean): () => void {
    damageInterceptHooks.push(hook)
    return () => {
        const i = damageInterceptHooks.indexOf(hook)
        if (i >= 0) damageInterceptHooks.splice(i, 1)
    }
}
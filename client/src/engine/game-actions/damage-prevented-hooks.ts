/**
 * 伤害被防止（含被无效 / 抵消）时的通知钩子。
 *
 * 与 damage-modify-hooks 同构：文档注册回调，damage.ts 在各处「本次伤害没有发生」的
 * 出口统一调用 `notifyDamagePrevented`，避免 damage.ts 反向 import 具体技能包。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'

export type DamagePreventedHook = (
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
) => void

const hooks: DamagePreventedHook[] = []

export function registerDamagePreventedHook(hook: DamagePreventedHook): void {
    if (!hooks.includes(hook)) hooks.push(hook)
}

export function notifyDamagePrevented(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
): void {
    for (const hook of hooks) hook(state, attacker, target, damageCardId)
}
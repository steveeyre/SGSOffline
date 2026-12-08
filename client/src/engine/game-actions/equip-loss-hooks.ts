/**
 * 装备区失牌的否决钩子（奇才②这一批）。
 *
 * 用途只有一个：当某张装备要从装备区离开时，先让各技能判断能否否决。
 * 钩子返回字符串＝否决原因（由核心作为 `{ error }` 返回给动作校验），返回 `null` 表示放行。
 *
 * 为什么不并进 `damage-*`：这条路径是弃牌/失去装备，跟伤害结算无关；
 * 放进伤害注册表会让「伤害钩子」这一族表混入非伤害语义。
 */
import type { EquipSlot, GameState, GeneralInstance } from 'sgsoffline-shared'

export type EquipLossVetoHook = (
    state: GameState,
    general: GeneralInstance,
    slot: EquipSlot,
) => string | null

const vetoHooks: EquipLossVetoHook[] = []

export function registerEquipLossVetoHook(hook: EquipLossVetoHook): () => void {
    vetoHooks.push(hook)
    return () => {
        const i = vetoHooks.indexOf(hook)
        if (i >= 0) vetoHooks.splice(i, 1)
    }
}

/** 返回第一条否决原因；没有否决则返回 null */
export function runEquipLossVeto(state: GameState, general: GeneralInstance, slot: EquipSlot): string | null {
    for (const hook of [...vetoHooks]) {
        const reason = hook(state, general, slot)
        if (reason) return reason
    }
    return null
}

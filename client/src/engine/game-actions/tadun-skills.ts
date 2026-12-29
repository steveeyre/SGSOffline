/**
 * 蹋顿【乱战】：
 *   锁定技，当你造成或受到伤害后，你获得 1 个“乱战”标记：
 *   1. 当你使用【杀】或黑色普通锦囊牌时，你可以额外选择 X 名角色为目标（X 为“乱战”标记数）；
 *   2. 当你使用【杀】或黑色普通锦囊牌指定目标后，若此牌的目标角色数小于 X，
 *      你移去一半（向下取整）“乱战”标记。
 *
 * 实现口径：
 * - ① 的额外目标上限统一由 `luanzhanExtraTargetCount` / `slashMaxTargets` 计算，
 *   锦囊的额外目标沿用 `extra_target_use` 的逐目标二次结算通道；
 * - ② 在 `dispatchCardUse` 的「指定目标后」段只结算一次（额外目标二次结算不再次触发）；
 * - 「造成或受到伤害后」挂在 `afterDamageBoth`，同一伤害事件里来源与目标相同只获得 1 个标记。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance, TrickType } from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

export const LUANZHAN = 'tadun_luanzhan'

export function luanzhanMarksOf(general: GeneralInstance): number {
    return Math.max(0, general.luanzhanMarks ?? 0)
}

/** 该牌是否属于【乱战】①的牌范围：【杀】或黑色普通锦囊牌 */
export function luanzhanCardApplies(general: GeneralInstance, card: Card): boolean {
    if (!hasSkill(general, LUANZHAN)) return false
    if (isSlashLikeCard(card)) return true
    return card.category === CardCategory.TRICK
        && card.trickType !== TrickType.DELAYED
        && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)
}

/** 【乱战】①可额外选择的目标数（X 为“乱战”标记数） */
export function luanzhanExtraTargetCount(general: GeneralInstance, card: Card): number {
    if (!luanzhanCardApplies(general, card)) return 0
    return luanzhanMarksOf(general)
}

/**
 * 【乱战】②：使用【杀】或黑色普通锦囊牌指定目标后，
 * 若此牌的目标角色数小于 X，移去一半（向下取整）“乱战”标记。
 */
export function maybeLuanzhanAfterTargetSpecified(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general.alive || !luanzhanCardApplies(general, card)) return
    // 群体锦囊在指定目标时没有目标角色，不属于「指定目标后」的结算范围
    if (targets.length === 0) return
    const x = luanzhanMarksOf(general)
    if (x <= 0 || targets.length >= x) return
    const remove = Math.floor(x / 2)
    if (remove <= 0) return
    general.luanzhanMarks = x - remove
    addLog(state, `【${getGeneralName(general)}】【乱战】目标角色数${targets.length}小于${x}，移去${remove}个“乱战”标记（剩${general.luanzhanMarks}个）`)
}

registerDamageAftershock('afterDamageBoth', 8800, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    const owners = new Set<GeneralInstance>()
    if (attacker?.alive && hasSkill(attacker, LUANZHAN)) owners.add(attacker)
    if (target?.alive && hasSkill(target, LUANZHAN)) owners.add(target)
    for (const owner of owners) {
        owner.luanzhanMarks = luanzhanMarksOf(owner) + 1
        addLog(state, `【${getGeneralName(owner)}】【乱战】获得1个“乱战”标记（共${owner.luanzhanMarks}个）`)
    }
})
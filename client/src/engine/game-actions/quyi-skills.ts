/**
 * 麹义 · 骄恣（锁定技：当你造成或受到伤害时，若你的手牌数为全场唯一最多，此伤害 +1）。
 *
 * 原为 `damage.ts` `dealDamage` 里的两段内联（来源侧 / 受方侧），位置在「链祸之后、畜鸣之前」。
 * 搬走后由 `damage-modify-hooks.ts` 的 `amount` stage 在原位置接回，两条各用 order 20 / 30，
 * 保留原来的「先看来源、再看受方」顺序与各自的 `staticDone` 键（`jiaozi_atk` / `jiaozi_def`）。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { isUniqueHandMax, hasSkill } from './base'
import { registerDamageModifyHook, type DamageModifyCtx } from './damage-modify-hooks'

registerDamageModifyHook('amount', 20, (ctx: DamageModifyCtx) => {
    const { state, attacker, target, amount, staticDone } = ctx
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return 0
    if (!hasSkill(attacker, 'quyi_jiaozi') || !isUniqueHandMax(state, attacker)) return 0
    if (staticDone.has('jiaozi_atk')) return 0
    staticDone.add('jiaozi_atk')
    addLog(state, `【${getGeneralName(attacker)}】发动【骄恣】，此伤害+1`)
    return 1
})

registerDamageModifyHook('amount', 30, (ctx: DamageModifyCtx) => {
    const { state, target, amount, staticDone } = ctx
    if (amount <= 0 || !target.alive) return 0
    if (!hasSkill(target, 'quyi_jiaozi') || !isUniqueHandMax(state, target)) return 0
    if (staticDone.has('jiaozi_def')) return 0
    staticDone.add('jiaozi_def')
    addLog(state, `【${getGeneralName(target)}】发动【骄恣】，此伤害+1`)
    return 1
})

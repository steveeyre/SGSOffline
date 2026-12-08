/**
 * 岑昏 · 链祸（锁定技：处于连环状态且为火焰伤害的起点时，此伤害 +1）。
 *
 * 原为 `damage.ts` `dealDamage` 里的内联块，位置在「怀橘之后、骄恣之前」。
 * 搬走后由 `damage-modify-hooks.ts` 的 `amount` stage 在原位置接回（order 10）。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageModifyHook, type DamageModifyCtx } from './damage-modify-hooks'

registerDamageModifyHook('amount', 10, (ctx: DamageModifyCtx) => {
    const { state, target, amount, nature, opts, staticDone } = ctx
    if (amount <= 0 || nature !== 'fire' || !target.chained || opts?.chainTransmit) return 0
    if (!hasSkill(target, 'cenhun_lianhuo') || staticDone.has('lianhuo')) return 0
    staticDone.add('lianhuo')
    addLog(state, `【${getGeneralName(target)}】发动【链祸】，火焰伤害+1`)
    return 1
})

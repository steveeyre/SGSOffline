/**
 * 界张春华 · 绝情（锁定技：你即将造成的伤害均视为失去体力）。
 *
 * 原为 `damage.ts` `dealDamage` 里的内联块，位置在「武烈移标记」之后、「阴锋」之前。
 * 搬走后由 `damage-prevent-hooks.ts` 的 `jueqing` stage 在原位置接回。
 * 失去体力没有属性与来源、不触发受伤类技能，濒死仍由 `loseHp` 正常处理。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'

registerDamagePreventHook('jueqing', 10, (ctx: DamagePreventCtx) => {
    const { state, attacker, target, amount, loseHp } = ctx
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return false
    if (!hasSkill(attacker, 'zhangchunhua_jueqing')) return false
    addLog(state, `【${getGeneralName(attacker)}】发动【绝情】，对【${getGeneralName(target)}】的${amount}点伤害视为失去体力`)
    loseHp(state, target, amount)
    return true
})

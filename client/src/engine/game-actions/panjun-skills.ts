/**
 * 潘濬 · 公清（伤害值修正）。
 *
 * 公清：锁定技，伤害来源的攻击范围小于 3 时，此伤害调整为 1；大于 3 时此伤害 +1。
 *
 * 原为 `damage.ts` 中段的内联块，位置在「誓仇之后、逆固之前」。因为后面还串着逆固 / 战神 /
 * 摧破 / 众信等一串同段修正，不能并到 `amount` 那一组里（顺序一变就是另一套结算），
 * 所以单独开 `gongqing` stage，由核心在原位置调一次。
 *
 * 返回的是**增量**：范围 < 3 时是 `1 - amount`（等价把值改成 1，且不为 1 时不重复记日志）。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { generalAttackRange, hasSkill } from './base'
import { registerDamageModifyHook } from './damage-modify-hooks'

registerDamageModifyHook('gongqing', 10, ({ state, attacker, target, amount, staticDone }) => {
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return 0
    if (!hasSkill(target, 'panjun_gongqing') || staticDone.has('gongqing')) return 0
    staticDone.add('gongqing')
    const range = generalAttackRange(state, attacker)
    if (range < 3) {
        if (amount === 1) return 0
        addLog(state, `【${getGeneralName(target)}】【公清】伤害来源攻击范围${range}，此伤害调整为1`)
        return 1 - amount
    }
    if (range > 3) {
        addLog(state, `【${getGeneralName(target)}】【公清】伤害来源攻击范围${range}，此伤害+1`)
        return 1
    }
    return 0
})

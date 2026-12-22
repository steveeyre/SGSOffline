/**
 * 成济 · 畜鸣（锁定技：造成 / 受到其他角色的伤害时，伤害不为实体牌所造成则 +1；
 * 否则当前回合结束时，其须将造成伤害的牌当【借刀杀人】或【过河拆桥】对成济使用）。
 *
 * 原为 `damage.ts` `dealDamage` 里的一段内联，位置在「骄恣之后、防具修正之前」。
 * 搬走后由 `damage-modify-hooks.ts` 的 `amount` stage 在原位置接回（order 40）。
 *
 * 注意它一笔伤害可能加两点：来源与受方都持有【畜鸣】时各加 1，所以返回值是累加出来的增量。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { findCardAnywhere, hasSkill, virtualCardRegistry } from './base'
import { registerDamageModifyHook, type DamageModifyCtx } from './damage-modify-hooks'

registerDamageModifyHook('amount', 40, (ctx: DamageModifyCtx) => {
    const { state, attacker, target, amount, damageCardId, staticDone } = ctx
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive || !target.alive) return 0
    if (staticDone.has('chuming')) return 0
    const chumingOwners = [attacker, target].filter(g => hasSkill(g, 'chengji_chuming'))
    if (chumingOwners.length === 0) return 0
    staticDone.add('chuming')
    const srcCard = damageCardId
        ? (findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId))
        : undefined
    const physical = !!srcCard && !srcCard.virtual
    let delta = 0
    for (const owner of chumingOwners) {
        if (!physical || !damageCardId) {
            delta += 1
            addLog(state, `【${getGeneralName(owner)}】【畜鸣】此伤害不为使用实体牌造成的伤害，伤害+1`)
            continue
        }
        const other = owner === attacker ? target : attacker
        other.chumingDebts = other.chumingDebts ?? []
        other.chumingDebts.push({
            turn: state.turnSerial ?? 0,
            sourceIndex: state.generals.indexOf(owner),
            cardId: damageCardId,
        })
        addLog(state, `【${getGeneralName(owner)}】【畜鸣】${getGeneralName(other)}须于本回合结束时将造成伤害的牌当【借刀杀人】或【过河拆桥】使用`)
    }
    return delta
})

/**
 * 谋曹爽 · 覆斗（伤害侧记账）。
 *
 * 覆斗：当你受到一名其他角色的伤害后，记录该角色（黑色牌分支据此判定）。
 *
 * 原为 `damage.ts` 里「本回合累计受伤之后」的内联块。锚点 `fudou` 开在同一位置，
 * 核心只负责调一次，不再判断技能 id。`fudouDamagedBy` 的去重语义原样保留。
 */
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('fudou', 10, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(target, 'caoshuang_mou_fudou')) return
    const attackerIdx = state.generals.indexOf(attacker)
    if (attackerIdx < 0) return
    const damagedBy = target.fudouDamagedBy ?? []
    if (damagedBy.includes(attackerIdx)) return
    target.fudouDamagedBy = [...damagedBy, attackerIdx]
})

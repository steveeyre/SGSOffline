/**
 * 魏延 · 狂骨（对距离 1 以内的角色造成伤害后，回复 1 点体力或摸一张牌）。
 *
 * 原在 `damage.ts` 的受伤后段落里内联，按伤害值 1～2 次入队 `SKILL_KUANGGU_CHOICE`。
 * 距离用 `getAttackRange(...).distance` 现算，与内联时一致。挂 `afterDamageSettled` order 60。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageSettled', 60, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(attacker, 'weiyan_kuanggu')) return
    const dist = getAttackRange(attacker, target, state.generals).distance
    if (dist > 1) return
    const times = Math.min(amount, 2)
    for (let ki = 0; ki < times; ki++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_KUANGGU_CHOICE,
            targetGeneralIndex: state.generals.indexOf(attacker),
            context: { targetIndex: state.generals.indexOf(target) },
        })
    }
    addLog(state, `【${getGeneralName(attacker)}】可发动【狂骨】`)
})

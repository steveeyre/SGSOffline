/**
 * 界董卓 · 酒池（用【酒】【杀】造成伤害后，本回合【崩坏】失效）。
 *
 * 原在 `damage.ts` 的受伤后段落里内联，挂 `afterDamageSettled` order 30。
 */
import { addLog } from '../game-state'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageSettled', 30, ({ state, attacker, amount, fromSlash }) => {
    if (amount <= 0 || !attacker || !fromSlash || !hasSkill(attacker, 'dongzhuo_jiuchi')) return
    attacker.banghuaiDisabledTurn = state.turnSerial
    addLog(state, '【酒池】使本回合【崩坏】失效')
})

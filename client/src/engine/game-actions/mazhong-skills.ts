/**
 * 马忠 · 抚蛮（以此【杀】造成伤害时，令马忠额外摸一张牌）。
 *
 * 原内联在 `damage.ts` 的 `afterDamageCard` 锚点之后（该处只标记「此牌造成过伤害」），
 * 条件为 `amount > 0 && fromSlash && attacker.fumanDamageOwner !== undefined`。
 * 它后面紧接 御策，二者共享同一个锚点 `afterDamageCardPost`；再往后是 评荐 / 死志 / 酒诗
 * 三个仍在 damage 里的模块级 helper，所以辟田、穿屋各自另起锚点，顺序不变。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageCardPost', 10, ({ state, attacker, amount, fromSlash }) => {
    if (amount <= 0 || !attacker || !fromSlash) return
    if (attacker.fumanDamageOwner === undefined) return
    const fumanOwner = state.generals[attacker.fumanDamageOwner]
    attacker.fumanDamageOwner = undefined
    if (!fumanOwner?.alive) return
    const fumanExtra = drawForGeneral(state, fumanOwner, 1)
    fumanOwner.hand.push(...fumanExtra)
    addLog(state, `【${getGeneralName(fumanOwner)}】【抚蛮】此【杀】造成过伤害，额外摸${fumanExtra.length}张牌`)
})

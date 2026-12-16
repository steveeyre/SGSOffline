/**
 * 马忠 · 抚蛮：「其使用此【杀】结算结束后，若此【杀】造成过伤害，则你摸两张牌，否则你摸一张牌」。
 *
 * 结算点分两处：
 *   - 造成过伤害 ⇒ `afterDamageCardPost` 里摸 2（锚点顺序：抚蛮 order 10，其后是御策）；
 *   - 没造成伤害（被【闪】抵消等）⇒ `slashDodged` 钩子里摸 1。
 * 放弃使用 / 【杀】用不出来 ⇒ 没有「使用此【杀】结算结束」，一律不发牌。
 *
 * 标记 `fumanDamageOwner` 由 responses/support.ts 在使用【杀】前置上，两条分支各自消费并清空。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSlashDodgedHook } from '../rule-hooks'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageCardPost', 10, ({ state, attacker, amount, fromSlash }) => {
    if (amount <= 0 || !attacker || !fromSlash) return
    if (attacker.fumanDamageOwner === undefined) return
    const fumanOwner = state.generals[attacker.fumanDamageOwner]
    attacker.fumanDamageOwner = undefined
    if (!fumanOwner?.alive) return
    const fumanExtra = drawForGeneral(state, fumanOwner, 2)
    fumanOwner.hand.push(...fumanExtra)
    addLog(state, `【${getGeneralName(fumanOwner)}】【抚蛮】此【杀】造成过伤害，摸${fumanExtra.length}张牌`)
})

registerSlashDodgedHook((state, attacker) => {
    if (!attacker || attacker.fumanDamageOwner === undefined) return
    const fumanOwner = state.generals[attacker.fumanDamageOwner]
    attacker.fumanDamageOwner = undefined
    if (!fumanOwner?.alive) return
    const drawn = drawForGeneral(state, fumanOwner, 1)
    fumanOwner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(fumanOwner)}】【抚蛮】此【杀】未造成伤害，摸${drawn.length}张牌`)
})
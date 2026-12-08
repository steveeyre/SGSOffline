/**
 * 黄权 · 点虎（己方角色对拥有“筹进”标记的角色造成伤害后，每回合限两次摸一张牌）。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联，挂 `afterDamageAliveTail` order 20。
 */
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveTail', 20, ({ state, attacker, target }) => {
    if (!attacker || !target.alive) return
    const dianhuOwner = state.generals.find(g => g.alive && hasSkill(g, 'huangquan_dianhu')
        && g.dianhuTargetIndex === state.generals.indexOf(target))
    if (!dianhuOwner || attacker.faction !== dianhuOwner.faction) return
    if (dianhuOwner.dianhuCountTurn !== state.turnSerial) {
        dianhuOwner.dianhuCountTurn = state.turnSerial
        dianhuOwner.dianhuDrawCount = 0
    }
    if ((dianhuOwner.dianhuDrawCount ?? 0) >= 2) return
    dianhuOwner.dianhuDrawCount = (dianhuOwner.dianhuDrawCount ?? 0) + 1
    const dianhuDrawn = drawCards(state, 1)
    dianhuOwner.hand.push(...dianhuDrawn)
    addLog(state, `【${getGeneralName(dianhuOwner)}】发动【点虎】，摸一张牌（本回合第${dianhuOwner.dianhuDrawCount}次）`)
})

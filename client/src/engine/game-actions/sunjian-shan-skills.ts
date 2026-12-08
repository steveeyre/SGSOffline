/**
 * 闪孙坚 · 绝烈（因此【杀】杀死角色后，将手牌摸至体力上限）。
 *
 * 原在 `dying.ts` handleDeath 的阵亡询问之后内联，挂 `deathKillerAfterAsk` order 10。
 * 标记 `juelieKillTurn` 先清空再算需要摸几张（与原代码一致：即使不需要摸牌，标记也要清掉）。
 */
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDeathKillerAfterAskHook } from './dying-hooks'

registerDeathKillerAfterAskHook(10, (state, _dead, killer) => {
    if (!killer || !killer.alive) return
    if (!hasSkill(killer, 'sunjian_shan_juelie')) return
    if (killer.juelieKillTurn !== state.turnSerial) return
    killer.juelieKillTurn = undefined
    const need = Math.max(0, killer.maxHp - killer.hand.length)
    if (need <= 0) return
    const drawn = drawCards(state, need)
    killer.hand.push(...drawn)
    addLog(state, `【${getGeneralName(killer)}】【绝烈】杀死角色，将手牌摸至体力上限（摸${drawn.length}张牌）`)
})

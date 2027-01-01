import { enterDiscardPile } from './card-loss-hooks'
/**
 * 祖茂 · 引兵（受到【杀】或【决斗】伤害后，移去一张“引兵”牌，然后摸一张牌）。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联，挂 `afterDamageAliveTail` order 50。
 */
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveTail', 50, ({ state, target, fromSlash, fromDuel }) => {
    // 原内联块没有 amount 门槛，只判来源类型与“引兵”牌数
    if (!target.alive) return
    if (!fromSlash && !fromDuel) return
    if (!hasSkill(target, 'zumao_yinbing')) return
    if ((target.generalPile?.length ?? 0) === 0) return
    const removed = target.generalPile!.pop()!
    enterDiscardPile(state, removed)
    const drawn = drawCards(state, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(target)}】【引兵】移去一张“引兵”牌（剩余${target.generalPile!.length}），摸${drawn.length}张牌`)
})

/**
 * 界华雄 · 耀武（锁定技：受到牌造成的伤害时，红牌由来源摸一张，否则自己摸一张）。
 *
 * 原在 `damage.ts` 的受伤后段落里内联。两个要点保持原样：
 *   - 决斗的伤害同样来自一张牌：势斩（界华雄）造的虚拟【决斗】没有实体卡 id，
 *     只按 `damageCardId` 判会整段跳过，表现为「受了决斗伤害却没发动耀武」；
 *   - 红牌判据读实体牌（`findCardAnywhere`）或虚拟牌注册表。
 * 挂 `afterDamageSettled` order 40。
 */
import { CardSuit } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { findCardAnywhere, hasSkill, virtualCardRegistry } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageSettled', 40, ({ state, attacker, target, amount, damageCardId, fromDuel }) => {
    if (amount <= 0 || !target.alive) return
    if (!damageCardId && !fromDuel) return
    if (!hasSkill(target, 'huaxiong_yaowu')) return
    const tgtName = getGeneralName(target)
    const srcCard = damageCardId
        ? (findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId))
        : undefined
    const isRed = !!srcCard && (srcCard.suit === CardSuit.HEART || srcCard.suit === CardSuit.DIAMOND)
    const drawer = isRed ? attacker : target
    if (!drawer || !drawer.alive) return
    const bonus = drawCards(state, 1)
    drawer.hand.push(...bonus)
    addLog(state, `【${tgtName}】发动【耀武】，【${getGeneralName(drawer)}】摸一张牌`)
})

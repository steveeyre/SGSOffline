/**
 * 界典韦 · 狞恶（伤害侧实现）。
 *
 * 狞恶：一名角色每回合第二次受到伤害后，若受伤者或伤害来源为典韦，
 * 典韦摸一张牌，并弃置受伤者场上的一张牌（装备优先，其次判定区）。
 *
 * 原为 `damage.ts` 里「濒死判定之前」的内联块，连 `damageTimesThisTurn` 的计数一起搬过来——
 * 这个计数只有狞恶在读，回合开始时的清零仍在 `turn-start-phase.ts`（那是通用重置）。
 * 锚点 `ninge` 就开在原位置，核心只负责在 `amount > 0` 时调一次。
 */
import type { Card } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { clearEquipSlot, hasSkill, triggerXiaoji } from './base'
import { triggerNishou } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('ninge', 10, ({ state, attacker, target }) => {
    target.damageTimesThisTurn = (target.damageTimesThisTurn ?? 0) + 1
    if (target.damageTimesThisTurn !== 2) return
    const owner = [target, attacker].find(g => g && g.alive && hasSkill(g, 'dianwei_jie_ninge'))
    if (!owner) return

    const drawn = drawCards(state, 1)
    owner.hand.push(...drawn)
    const slot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const).find(s => target.equip[s])
    let discarded: Card | undefined
    if (slot) {
        discarded = target.equip[slot]
        clearEquipSlot(state, target, slot)
    } else if (target.judgeZone.length > 0) {
        discarded = target.judgeZone.shift()
    }
    if (discarded) {
        state.discard.push(discarded)
        if (slot) {
            triggerXiaoji(state, target)
            triggerNishou(state, target, discarded)
        }
    }
    addLog(state, `【${getGeneralName(owner)}】发动【狞恶】，摸一张牌`
        + (discarded ? `并弃置【${getGeneralName(target)}】的${cardFullName(discarded)}` : ''))
})

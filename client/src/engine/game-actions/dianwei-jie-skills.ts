import { enterDiscardPile } from './card-loss-hooks'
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
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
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
    const targetIdx = state.generals.indexOf(target)
    const fieldCards = [
        ...(['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const)
            .map(s => target.equip[s]).filter((c): c is Card => !!c),
        ...target.judgeZone,
    ]
    if (fieldCards.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】发动【狞恶】，摸一张牌`)
        return
    }
    // 权威文本为「弃置其场上一张牌」：拆哪张由界典韦选择，不自动替其挑
    state.pendingResponseQueue.unshift({
        type: 'skill_pick_card' as any,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'dianwei_jie_ninge_pick', skillName: '狞恶',
            description: `弃置【${getGeneralName(target)}】场上一张牌`,
            count: 1, mode: 'discard',
            candidateCardIds: fieldCards.map(c => c.id),
            dianwei_jie_ninge_targetIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】发动【狞恶】，摸一张牌，令弃置【${getGeneralName(target)}】场上一张牌`)
})
const ningePickHandler: ResponseHandler = (state, general, pending, data) => {
    const ctx: any = pending.context ?? {}
    const target: any = state.generals[ctx.dianwei_jie_ninge_targetIndex as number]
    const raw = (data as any)?.cardIds ?? ((data as any)?.cardId ? [(data as any).cardId] : [])
    const id = Array.isArray(raw) ? String(raw[0] ?? '') : ''
    state.pendingResponseQueue.shift()
    if (!target || !id) return
    const slots = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const
    const slot = slots.find(s => target.equip?.[s]?.id === id)
    if (slot) {
        const discarded = target.equip[slot]
        clearEquipSlot(state, target, slot)
        enterDiscardPile(state, discarded)
        triggerXiaoji(state, target)
        triggerNishou(state, target, discarded)
        addLog(state, `【${getGeneralName(general)}】【狞恶】弃置【${getGeneralName(target)}】的${cardFullName(discarded)}`)
        return
    }
    const ji = target.judgeZone.findIndex((c: Card) => c.id === id)
    if (ji >= 0) {
        const [discarded] = target.judgeZone.splice(ji, 1)
        enterDiscardPile(state, discarded)
        addLog(state, `【${getGeneralName(general)}】【狞恶】弃置【${getGeneralName(target)}】的${cardFullName(discarded)}`)
    }
}
registerSkillResponse('skill_pick_card' as any, 'dianwei_jie_ninge_pick', ningePickHandler)

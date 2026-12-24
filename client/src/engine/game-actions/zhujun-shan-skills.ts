/**
 * 闪朱儁 · 分敌（此【杀】对其造成伤害后，获得其手牌或弃牌堆中此前展示过的牌）。
 *
 * 原为 `damage.ts` 的模块级 helper，在存活段里于擅专之后、`afterDamageAliveCard` 之前被调用。
 * 挂 `afterDamageAliveShanzhuan` order 20（同锚点擅专为 10，保留原来的相邻顺序）。
 *
 * 展示阶段本身仍在 `dodge-response.ts`（本【杀】结算期间只能使用/打出展示过的牌），
 * 那边用的是通用字段 `fendiSlashId / zhujun_shan_fendi_targetIndex / fendiCardIds`，不认识技能 id，不需要一起搬。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { clearCentralMark, getCentralCards, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'

function settleZhujunShanFendi(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
): void {
    if (!attacker || !attacker.alive || !hasSkill(attacker, 'zhujun_shan_fendi')) return
    if (attacker.zhujun_shan_fendi_targetIndex !== indexOfGeneral(state, target)) return
    if (damageCardId && attacker.fendiSlashId !== damageCardId) return
    const ids = attacker.fendiCardIds ?? []
    attacker.fendiCardIds = []
    attacker.fendiSlashId = undefined
    attacker.zhujun_shan_fendi_targetIndex = undefined
    const gained: Card[] = []
    for (const id of ids) {
        const hi = target.hand.findIndex(c => c.id === id)
        if (hi >= 0) {
            gained.push(...target.hand.splice(hi, 1))
            continue
        }
        const centralCard = getCentralCards(state).find(c => c.id === id)
        if (centralCard) {
            const di = state.discard.findIndex(c => c.id === id)
            if (di >= 0) {
                gained.push(...state.discard.splice(di, 1))
                clearCentralMark(centralCard)
            }
        }
    }
    if (gained.length === 0) return
    attacker.hand.push(...gained)
    addLog(state, `【${getGeneralName(attacker)}】【分敌】获得【${getGeneralName(target)}】的${gained.map(c => cardFullName(c)).join('、')}`)
}

registerDamageAftershock('afterDamageAliveShanzhuan', 20, ({ state, attacker, target, damageCardId }) => {
    settleZhujunShanFendi(state, attacker, target, damageCardId)
})

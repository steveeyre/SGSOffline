/**
 * 界吕布 · 利驭（使用【杀】造成伤害后，可获得目标区域里的一张牌）。
 *
 * 原内联在 `damage.ts` 的「存活且未濒死」段里（先著之后、奸雄之前），
 * 由锚点 `afterDamageAliveCard` 以 order 20 接回。响应侧仍在
 * `respond-target-pick.ts` / `respond-simple.ts`，这里只负责入队询问。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasCardInArea, hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveCard', 20, ({ state, attacker, target, amount, fromSlash }) => {
    if (amount <= 0 || !fromSlash || !attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(attacker, 'lvbu_jie_liyu') || !hasCardInArea(target)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'lvbu_jie_liyu', skillName: '利驭',
            description: `获得【${getGeneralName(target)}】区域里的一张牌；若此牌不为装备牌，其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】`,
            lvbu_liyu_targetIndex: state.generals.indexOf(target),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【利驭】`)
})

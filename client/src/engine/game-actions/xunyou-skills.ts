/**
 * 荀攸 / 界荀攸 · 智愚（受伤后可摸一张牌并展示手牌）。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联，挂 `afterDamageAliveTail` order 30。
 * 界版无论颜色都令伤害来源弃一张手牌，标准版靠判定颜色；差别在响应分支里，这里只按 id 入队。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveTail', 30, ({ state, attacker, target }) => {
    if (!target.alive) return
    const zhiyuJie = hasSkill(target, 'xunyou_jie_zhiyu')
    if (!zhiyuJie && !hasSkill(target, 'xunyou_zhiyu')) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: zhiyuJie ? 'xunyou_jie_zhiyu' : 'xunyou_zhiyu',
            skillName: '智愚',
            description: zhiyuJie
                ? '摸一张牌并展示手牌，然后令伤害来源弃一张手牌'
                : '摸一张牌并展示手牌；若颜色均相同，伤害来源弃一张手牌',
            attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【智愚】`)
})

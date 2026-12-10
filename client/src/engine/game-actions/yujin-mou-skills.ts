/**
 * 谋于禁 · 狭援（受伤后、护甲被打空时的救援询问）。
 *
 * 这一段原在 `damage.ts` 的受伤后段落里内联：本次伤害打空目标护甲后，
 * 其余每名存活角色可弃两张手牌，令目标重新获得失去的护甲。
 * 挂 `afterDamageSettled` order 10，位置与原来的内联块一致（牌生效、伤害日志之后）。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageSettled', 10, ({ state, target, armorBroken }) => {
    if (!armorBroken || armorBroken <= 0 || !target.alive) return
    const tgtName = getGeneralName(target)
    for (const yj of state.generals) {
        if (!yj.alive || yj === target) continue
        if (!hasSkill(yj, 'yujin_mou_xiayuan')) continue
        if (yj.hand.length < 2) continue
        if (yj.xiayuanRound === state.roundState?.roundNumber) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(yj),
            context: {
                skillId: 'yujin_mou_xiayuan',
                skillName: '狭援',
                description: `弃置两张手牌，令【${tgtName}】重新获得失去的${armorBroken}点护甲`,
                yujin_mou_xiayuan_targetIndex: state.generals.indexOf(target),
                yujin_mou_xiayuan_armor: armorBroken,
            },
        })
        addLog(state, `【${getGeneralName(yj)}】可发动【狭援】`)
    }
})

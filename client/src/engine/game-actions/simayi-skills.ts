/**
 * 司马懿 / 界司马懿（藏器）· 反馈。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联，挂 `afterDamageAliveAsk` order 10
 * （位置落在评鉴之后、遗计之前）。三个要点原样保留：
 *   - 每 1 点伤害一次（`amount` 次入队；`amount` 为 0 时只写日志不入队，原代码就是这样）；
 *   - 来源区域必须至少有一张牌，否则整段跳过；
 *   - 界司马懿持有【藏器】时，同一询问改用藏器文案并带 `simayi_jing_cangqi_upgradeOwnerIndex`。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveAsk', 10, ({ state, attacker, target, amount }) => {
    if (!target.alive) return
    const cangqiOwner = hasSkill(target, 'simayi_jing_cangqi')
    if (!(hasSkill(target, 'simayi_fankui') || cangqiOwner) || !attacker) return
    const atkCards = attacker.hand.length
    const atkEquips = Object.values(attacker.equip).filter(Boolean).length
    if (atkCards + atkEquips === 0) return
    for (let fi = 0; fi < amount; fi++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'simayi_fankui',
                skillName: cangqiOwner ? '藏器' : '反馈',
                description: cangqiOwner
                    ? `获得【${getGeneralName(attacker)}】的一张牌并修改一次“矫诏”（第${fi + 1}/${amount}次）`
                    : `获取【${getGeneralName(attacker)}】的一张牌（第${fi + 1}/${amount}次）`,
                sourceGeneralIndex: state.generals.indexOf(attacker),
                simayi_jing_cangqi_upgradeOwnerIndex: cangqiOwner,
            },
        })
    }
    addLog(state, `【${getGeneralName(target)}】可发动【${cangqiOwner ? '藏器' : '反馈'}】（${amount}次）`)
})

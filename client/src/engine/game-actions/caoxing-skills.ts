/**
 * 曹性 · 流矢②（每受 1 点伤害，可令当前回合角色本回合手牌上限 -1）。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联，挂 `afterDamageAliveAsk` order 30。
 * 与反馈 / 遗计同一口径：按 `amount` 次数入队，`amount` 为 0 时只写日志。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveAsk', 30, ({ state, target, amount }) => {
    if (!target.alive || !hasSkill(target, 'caoxing_liushi')) return
    for (let ls = 0; ls < amount; ls++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'caoxing_liushi_penalty',
                skillName: '流矢',
                description: `令当前回合角色本回合手牌上限-1（第${ls + 1}/${amount}次）`,
            },
        })
    }
    addLog(state, `【${getGeneralName(target)}】可发动【流矢】令当前回合角色手牌上限-1（${amount}次）`)
})

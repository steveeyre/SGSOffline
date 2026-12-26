/**
 * 郭嘉 / 界郭嘉 / 谋郭嘉 · 遗计（每受 1 点伤害可发动一次）。
 *
 * 原在 `damage.ts` 的「目标存活且未濒死」段内联，挂 `afterDamageAliveAsk` order 20。
 * 谋郭嘉与界郭嘉同一形态（摸两张 + 任意手牌分配），共用 `guojia_jie_yiji` 的结算；
 * 牌堆为空时整段跳过（原判据就有 `state.deck.length > 0`）。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveAsk', 20, ({ state, target, amount }) => {
    if (!target.alive) return
    const yijiSkillId = hasSkill(target, 'guojia_jie_yiji') || hasSkill(target, 'guojia_mou_yiji') || hasSkill(target, 'guojia_sp_yiji')
        ? 'guojia_jie_yiji'
        : hasSkill(target, 'guojia_yiji') ? 'guojia_yiji' : undefined
    if (!yijiSkillId || state.deck.length === 0) return
    for (let yi = 0; yi < amount; yi++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: yijiSkillId,
                skillName: '遗计',
                description: `${yijiSkillId === 'guojia_jie_yiji' ? '摸两张牌并分配' : '观看牌堆顶2张牌并分配'}（第${yi + 1}/${amount}次）`,
            },
        })
    }
    addLog(state, `【${getGeneralName(target)}】可发动【遗计】（${amount}次）`)
})

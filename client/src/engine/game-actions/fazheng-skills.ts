/**
 * 法正 · 恩怨（受到 1 点伤害后，伤害来源选择交给你一张手牌，否则失去 1 点体力）。
 *
 * 原在 `damage.ts` 的「造成或受到伤害后的触发」段开头内联，位置在「存活且未濒死段」之外
 * （目标已濒死但尚未结算时仍会问），挂 `afterDamageBoth` order 10，仍是该段第一块。
 */
import { ResponseType } from 'sgsoffline-shared'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageBoth', 10, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    if (!attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(target, 'fazheng_enyuan')) return
    if (attacker.hand.length === 0) return
    for (let ei = 0; ei < Math.min(amount, 3); ei++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(attacker),
            context: {
                skillId: 'fazheng_enyuan',
                skillName: '恩怨',
                description: `交给【${getGeneralName(target)}】一张手牌，否则失去1点体力`,
                options: [
                    { action: 'give', label: '交给其一张手牌' },
                    { action: 'loseHp', label: '失去1点体力' },
                ],
                fazheng_enyuan_targetIndex: state.generals.indexOf(target),
            },
        })
    }
})

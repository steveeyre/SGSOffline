/**
 * 李通 / 界李通 · 推锋。
 *
 * 两侧触发都归这里：
 *   - 造成伤害后（界李通，`afterDamageSettled` 50）：先摸一张再把一张牌置于武将牌上；
 *   - 受到伤害后（李通与界李通，`afterDamageAliveTail` 40）：每 1 点伤害一次，界版先摸一张再置牌、
 *     手牌与装备都空时只要有牌堆 / 弃牌堆仍可发动（原内联判据 `tuifengCanPay` 原样保留）。
 * 两块原先都在 `damage.ts` 的伤害结算里内联。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

// 造成伤害侧：界李通
registerDamageAftershock('afterDamageSettled', 50, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(attacker, 'litong_jie_tuifeng')) return
    const tuifengTimes = Math.min(Math.max(1, amount), 3)
    for (let ti = 0; ti < tuifengTimes; ti++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(attacker),
            context: {
                skillId: 'litong_jie_tuifeng',
                skillName: '推锋',
                description: `造成伤害后：摸一张牌，然后将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`,
            },
        })
    }
    addLog(state, `【${getGeneralName(attacker)}】可发动【推锋】（${tuifengTimes}次）`)
})

// 受到伤害侧：李通 / 界李通
registerDamageAftershock('afterDamageAliveTail', 40, ({ state, target, amount }) => {
    // 原内联块没有 amount 门槛：0 点伤害时 `Math.max(1, amount)` 仍会问一次
    if (!target.alive) return
    const tuifengJie = hasSkill(target, 'litong_jie_tuifeng')
    const tuifengCanPay = target.hand.length > 0 || Object.values(target.equip).some(Boolean)
    if (!hasSkill(target, 'litong_tuifeng')) return
    if (!(tuifengJie ? (tuifengCanPay || state.deck.length > 0 || state.discard.length > 0) : tuifengCanPay)) return
    const tuifengTimes = Math.min(Math.max(1, amount), 3)
    const tgtName = getGeneralName(target)
    for (let ti = 0; ti < tuifengTimes; ti++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: tuifengJie ? 'litong_jie_tuifeng' : 'litong_tuifeng',
                skillName: '推锋',
                description: tuifengJie
                    ? `摸一张牌，然后将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`
                    : `将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`,
            },
        })
    }
    addLog(state, `【${tgtName}】可发动【推锋】（${tuifengTimes}次）`)
})

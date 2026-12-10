/**
 * 陆抗 · 恪守（伤害侧实现）。
 *
 * 恪守：当你造成或受到伤害时，你可以弃置两张颜色相同的手牌，令此伤害 +1（造成）/ -1（受到），
 * 然后进行判定，若结果为红色，你摸一张牌。
 *
 * 原为 `damage.ts` 中段的内联块，位置在「绝烈之后、竭缘之前」。询问后中断结算，
 * 恢复时靠 `keshouDone`（opts 里的已结算侧别）避免同一侧重复询问。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral, sameColorPairAvailable } from './base'
import { registerDamagePreventHook } from './damage-prevent-hooks'

registerDamagePreventHook('keshou', 10, (ctx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (amount <= 0 || !attacker || attacker === target) return false
    if (!attacker.alive || !target.alive) return false
    const done = opts?.keshouDone ?? []
    const canAtk = !done.includes('atk') && hasSkill(attacker, 'lukang_keshou')
        && sameColorPairAvailable(attacker)
    const canDef = !done.includes('def') && hasSkill(target, 'lukang_keshou')
        && sameColorPairAvailable(target)
    const owner = canAtk ? attacker : (canDef ? target : null)
    if (!owner) return false
    const side: 'atk' | 'def' = owner === attacker ? 'atk' : 'def'
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'lukang_keshou',
            skillName: '恪守',
            description: `弃置两张颜色相同的手牌，令此伤害${side === 'atk' ? '+1' : '-1'}，然后判定，红色摸一张牌`,
            lukang_keshou_side: side,
            lukang_keshou_amount: amount,
            lukang_keshou_attackerIndex: indexOfGeneral(state, attacker),
            lukang_keshou_targetIndex: indexOfGeneral(state, target),
            lukang_keshou_cardId: damageCardId,
            lukang_keshou_opts: resume({ keshouDone: [...done, side] }),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【恪守】`)
    return true
})

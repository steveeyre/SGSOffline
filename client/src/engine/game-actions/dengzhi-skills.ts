/**
 * 邓芝 · 修好（伤害侧实现）。
 *
 * 修好：每回合限一次，当你造成或受到其他角色的伤害时，你可以防止此伤害，然后伤害来源摸两张牌。
 *
 * 原为 `damage.ts` 里「同协之后、潜袭之前」的内联块。这段位置很关键：同协已经先跑过，
 * 所以不能并进 `damage-prevent-hooks.ts` 的早期 stage；这里只开一个 `xiuhao` stage，
 * 由核心在原位置调用一次。
 *
 * 返回 true 表示本次伤害已被接走（弹出询问并中断结算），与原内联的 `return` 等价；
 * 询问带 `dengzhi_xiuhao_opts`（含 `skipXiuhao`），确认后从同一位置恢复，不会重复询问。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamagePreventHook } from './damage-prevent-hooks'

registerDamagePreventHook('xiuhao', 10, (ctx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (opts?.skipXiuhao) return false
    if (amount <= 0 || !attacker || attacker === target) return false
    if (!attacker.alive || !target.alive) return false
    const owner = hasSkill(target, 'dengzhi_xiuhao') ? target
        : hasSkill(attacker, 'dengzhi_xiuhao') ? attacker : null
    if (!owner || owner.xiuhaoTurn === state.turnSerial) return false

    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'dengzhi_xiuhao',
            skillName: '修好',
            description: `防止此伤害，然后【${getGeneralName(attacker)}】摸两张牌？`,
            dengzhi_xiuhao_ownerIndex: indexOfGeneral(state, owner),
            dengzhi_xiuhao_attackerIndex: indexOfGeneral(state, attacker),
            dengzhi_xiuhao_targetIndex: indexOfGeneral(state, target),
            dengzhi_xiuhao_amount: amount,
            dengzhi_xiuhao_cardId: damageCardId,
            dengzhi_xiuhao_opts: resume({ skipXiuhao: true }),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【修好】`)
    return true
})

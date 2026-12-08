/**
 * 马谡 · 制蛮（对其他角色造成伤害时，可防止此伤害并获得其区域里的一张牌）。
 *
 * 原为 `damage.ts` `dealDamage` 里的内联块，位置在「利熏」之后、「倾袭（曹休）」之前。
 * 搬走后由 `damage-prevent-hooks.ts` 的 `zhiman` stage 在原位置接回。
 * 响应处理（`masu_zhiman` 的确认与取牌）原本就不在核心，未动。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasCardInArea, hasSkill } from './base'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'

registerDamagePreventHook('zhiman', 10, (ctx: DamagePreventCtx) => {
    const { state, attacker, target, amount, opts, damageCardId, nature, resume } = ctx
    if (opts?.skipZhiman || amount <= 0) return false
    if (!attacker || attacker === target || !attacker.alive) return false
    if (!hasSkill(attacker, 'masu_zhiman') || !hasCardInArea(target)) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'masu_zhiman',
            skillName: '制蛮',
            description: `防止对【${getGeneralName(target)}】的伤害，然后获得其区域里的一张牌`,
            zhimanTargetIndex: state.generals.indexOf(target),
            zhimanAmount: amount,
            zhimanCardId: damageCardId,
            zhimanNature: nature,
            zhimanFromSlash: !!opts?.fromSlash,
            zhimanResumeOpts: resume({ skipZhiman: true }),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【制蛮】`)
    return true
})

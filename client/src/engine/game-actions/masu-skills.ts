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
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasCardInArea, hasSkill } from './base'
import { dealDamage } from './damage'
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
            masu_zhiman_targetIndex: state.generals.indexOf(target),
            masu_zhiman_amount: amount,
            masu_zhiman_cardId: damageCardId,
            masu_zhiman_resumeOpts: resume({ skipZhiman: true }),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【制蛮】`)
    return true
})

/** 散谣（马谡）：对选中的至多 X 名目标各造成 1 点伤害 */
const respondMasuSanyaoTarget: ResponseHandler = (state, general, pending, data) => {
    const syCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const syCands = syCtx.candidateIndices ?? []
    const syMax = Math.max(1, syCtx.maxPicks ?? 1)
    const syPicks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : []))
        .filter((i: number) => syCands.includes(i)))].slice(0, syMax)
    if (syPicks.length === 0) return
    for (const idx of syPicks) {
        const victim = state.generals[idx]
        if (!victim?.alive) continue
        addLog(state, `【${getGeneralName(general)}】【散谣】对【${getGeneralName(victim)}】造成1点伤害`)
        dealDamage(state, general, victim, 1)
    }
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'masu_sanyao_target', respondMasuSanyaoTarget)

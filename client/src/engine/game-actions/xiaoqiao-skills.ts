/**
 * 小乔 / 界小乔 · 天香（弃一张♥牌防止伤害，再选择另一角色与其后续效果）。
 *
 * 原为 `damage.ts` `dealDamage` 里的内联块，位置在「弘仪之后、别君之前」。
 * 搬走后由 `damage-prevent-hooks.ts` 的 `tianxiang` stage 在原位置接回。
 * 响应处理（`xiaoqiao_jie_tianxiang` 的挑牌与后续结算）本来就在 `index.ts`，不在核心，未动。
 *
 * 界小乔的「一张♥牌」含装备区；普通小乔仍只弃手牌。
 */
import { ResponseType } from 'sgsoffline-shared'
import type { Card } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { hasSkill, isHongyanHeart } from './base'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'

/**
 * 红颜（界小乔）：游戏开始时的「获得其他男性角色的一个含颜色或花色的技能」。
 * 期望值由 setup.ts 的 `triggerHongyanChoose` 生成（选项 action 形如 `gain:<技能id>`）。
 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xiaoqiao_jie_hongyan', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general?.alive) return
    general.hongyanSkillPicked = true
    const action = String(data.action ?? '')
    if (!action.startsWith('gain:')) return
    const skillId = action.slice(5)
    const options = ((ctx.options as { action: string }[] | undefined) ?? [])
    if (!options.some((o) => o.action === action)) return
    if (hasSkill(general, skillId)) return
    general.acquiredSkills = [...(general.acquiredSkills ?? []), skillId]
    const pick = ((ctx.options as { action: string; label?: string; desc?: string }[] | undefined) ?? [])
        .find((o) => o.action === action)
    addLog(state, `【${getGeneralName(general)}】【红颜】获得技能${pick?.label ?? skillId}`)
})

registerDamagePreventHook('tianxiang', 10, (ctx: DamagePreventCtx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (opts?.skipTianxiang) return false
    const jieTianxiang = hasSkill(target, 'xiaoqiao_jie_tianxiang')
    if (!jieTianxiang && !hasSkill(target, 'xiaoqiao_tianxiang')) return false
    const txHearts = [
        ...target.hand,
        ...(jieTianxiang
            ? Object.values(target.equip).filter((c): c is Card => !!c)
            : []),
    ].filter(c => isHongyanHeart(target, c))
    if (txHearts.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: jieTianxiang ? 'xiaoqiao_jie_tianxiang' : 'xiaoqiao_tianxiang',
            skillName: '天香',
            description: jieTianxiang
                ? '弃1张♥牌（手牌或装备区），防止此伤害并选择另一角色'
                : '弃1张♥手牌，将此伤害转移给另一角色，然后其摸X张牌（X为其已损失体力值）',
            damageAmount: amount,
            attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
            damageCardId,
            xiaoqiao_tianxiang_resumeOpts: resume({ skipArmor: true, skipTianxiang: true }),
        },
    })
    return true // 中断伤害，等待响应
})

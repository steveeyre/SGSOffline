/**
 * 界庞统 · 覆火（伤害侧实现）。
 *
 * 覆火①：造成伤害时，可改为等量火焰伤害（伤害结算前询问，属性变化会影响藤甲等后续判定）；
 * 覆火②：造成或受到火焰伤害后，摸一张牌（扣血后锚点）。
 *
 * 这里的两个回调由 `damage.ts` 通过注册表调用，核心结算不再出现 `pangtong_jie_fuhuo` 字样。
 * 响应处理仍在 `skill-response.ts`（`pangtong_jie_fuhuo_convert`），
 * 连锁 / 涅槃 仍在 `card-play-tail.ts` / `skill-use.ts` / `dying.ts`——本轮只搬伤害侧。
 */
import { ResponseType } from 'sgsoffline-shared'
import type { GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDamageNatureAsk } from './damage-hooks'
import { registerDyingQueueHook } from './dying-hooks'
import { isSkillSuppressedByWansha } from '../skill-state'

// 覆火①：造成伤害时可改为火焰伤害。条件原先写在 damage.ts 的 if 里，这里原样搬入钩子。
registerDamageNatureAsk(({ state, attacker, target, amount, damageCardId, nature, opts, resume }) => {
    if (nature === 'fire' || opts?.skipFuhuo) return false
    if (!attacker || attacker === target || !attacker.alive) return false
    if (!hasSkill(attacker, 'pangtong_jie_fuhuo')) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'pangtong_jie_fuhuo_convert',
            skillName: '覆火',
            description: `将对此伤害改为等量火焰伤害（${amount}点）`,
            pangtong_jie_fuhuo_attackerIndex: state.generals.indexOf(attacker),
            pangtong_jie_fuhuo_targetIndex: state.generals.indexOf(target),
            pangtong_jie_fuhuo_amount: amount,
            pangtong_jie_fuhuo_cardId: damageCardId,
            pangtong_jie_fuhuo_opts: resume({ skipFuhuo: true }),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【覆火】`)
    return true
})

// 覆火②：火焰伤害后，造成者与受伤者各自摸一张（同一角色只摸一次）
registerDamageAftershock('afterHp', 50, ({ state, attacker, target, amount, nature }) => {
    if (amount <= 0 || nature !== 'fire') return
    const drawers = new Set<GeneralInstance>()
    if (attacker && attacker.alive && hasSkill(attacker, 'pangtong_jie_fuhuo')) drawers.add(attacker)
    if (target.alive && hasSkill(target, 'pangtong_jie_fuhuo')) drawers.add(target)
    for (const owner of drawers) {
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【覆火】因火焰伤害摸${drawn.length}张牌`)
    }
})

// 濒死入队 10：涅槃（限定技，原在涅槃块之后入队）
registerDyingQueueHook(10, (state, target) => {
    if (!target.alive || !hasSkill(target, 'pangtong_jie_niepan')) return
    if (target.usedLimitedSkills.includes('pangtong_jie_niepan')) return
    if (isSkillSuppressedByWansha(state, target)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'pangtong_jie_niepan',
            skillName: '涅槃',
            description: '弃置区域内的所有牌，摸三张牌，将体力回复至3点，复原武将牌并获得技能“覆火”',
            niepanDyingIndex: state.generals.indexOf(target),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【涅槃】`)
})
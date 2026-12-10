/**
 * 界吴国太 · 补益（一名角色进入濒死状态时，可展示其一张手牌；若不为基本牌则其弃置之并回复 1 点体力）。
 *
 * 原在 `dying.ts` enterDyingState 里内联，位置在 保族（`maybeBaozu`）之后，
 * 因此挂 `dyingRescueAskTail` order 10，而不是 `dyingRescueAsk`。
 * 完杀②（界贾诩）在濒死期间压制其他角色的非锁定技，照原样先判一次。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { isSkillSuppressedByWansha } from '../skill-state'
import { hasSkill } from './base'
import { registerDyingRescueAskTailHook } from './dying-hooks'

registerDyingRescueAskTailHook(10, (state, dying) => {
    for (const byOwner of state.generals) {
        if (!byOwner.alive || !hasSkill(byOwner, 'wuguotai_jie_buyi')) continue
        if (isSkillSuppressedByWansha(state, byOwner)) continue
        if (dying.hand.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(byOwner),
            context: {
                skillId: 'wuguotai_jie_buyi',
                skillName: '补益',
                description: `展示【${getGeneralName(dying)}】的一张手牌，若不为基本牌则其弃置之并回复1点体力`,
                wuguotai_jie_buyi_dyingIndex: state.generals.indexOf(dying),
            },
        })
        addLog(state, `【${getGeneralName(byOwner)}】可发动【补益】`)
    }
})

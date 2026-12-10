/** 特殊类武将的响应条目（许劭 / 界许劭） */
import type { ResponseHandler } from '../../skill-registry'
import { addLog } from '../../game-state'
import { getGeneralName, getSkillDefById } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { advanceAfterTurn, resumeAdvanceAfterTurn, runTurnStart } from '../../turn-manager'
import { pingjianSkillPool } from '../damage'
import { ResponseType } from 'sgsoffline-shared'

export const SPECIAL_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_ACTIVATE_CONFIRM|xushao_pingjian': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const pjTiming = (ctx.xushao_pingjian_timing as 'action' | 'end' | 'damage') ?? 'action'
        if (!action || !pingjianSkillPool(state, pjTiming).includes(action)) return
        general.acquiredSkills = [...(general.acquiredSkills ?? []), action]
        general.pingjianGained = [...(general.pingjianGained ?? []), action]
        general.pingjianGranted = action
        general.xushao_pingjian_timing = pjTiming
        general.pingjianTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【评荐】获得技能【${getSkillDefById(action)?.name ?? action}】直到时机结束`)
        if (general.xushao_pingjian_timing === 'damage') {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: { skillId: 'xushao_pingjian_expire', autoExecute: true },
            })
        }
        return
    },

    // 连破（神司马懿）：非锁定技，必须真正给出「发动 / 放弃」两条路。
    // 放弃时要接回收尾推进，否则回合停在 TURN_END 只能靠 resumeStalledTurn 兜底。
    'SKILL_ACTIVATE_CONFIRM|simayi_shen_lianpo': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'confirm' && general.alive) {
            addLog(state, `【${getGeneralName(general)}】【连破】本回合杀死过角色，执行一个额外回合`)
            state.activeGeneralIndex = state.generals.indexOf(general)
            runTurnStart(state)
            return
        }
        resumeAdvanceAfterTurn(state)
    },
}

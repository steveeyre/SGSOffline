/** 特殊类武将的响应条目（许劭 / 界许劭） */
import type { ResponseHandler } from '../../skill-registry'
import { addLog } from '../../game-state'
import { getGeneralName, getSkillDefById } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { pingjianSkillPool } from '../damage'
import { ResponseType } from 'sgs3v3-shared'

export const SPECIAL_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_ACTIVATE_CONFIRM|xushao_pingjian': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const pjTiming = (ctx.pingjianTiming as 'action' | 'end' | 'damage') ?? 'action'
        if (!action || !pingjianSkillPool(pjTiming).includes(action)) return
        general.acquiredSkills = [...(general.acquiredSkills ?? []), action]
        general.pingjianGained = [...(general.pingjianGained ?? []), action]
        general.pingjianGranted = action
        general.pingjianTiming = pjTiming
        general.pingjianTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【评荐】获得技能【${getSkillDefById(action)?.name ?? action}】直到时机结束`)
        if (general.pingjianTiming === 'damage') {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: { skillId: 'xushao_pingjian_expire', autoExecute: true },
            })
        }
        return
    },

    // jiangwei_mou_ranji
}

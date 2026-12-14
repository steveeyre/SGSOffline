/**
 * 陈琳 · 笔伐（选目标后选择一张手牌扣置于目标的武将牌上）。
 *
 * 2026-12-09 从 `game-actions/index.ts` 迁出：登记与处理器同处一文件。
 */
import { Card, ResponseType } from 'sgsoffline-shared'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { indexOfGeneral } from './base'
import { registerSkillResponseMatched, ResponseHandler } from '../skill-registry'

const chenlinBifaMatched: ResponseHandler = (state, general, pending, data) => {
    const action = data.action as string | undefined
    const selfIdx = indexOfGeneral(state, general)
    const chosenIdx = data.targetIndex as number | undefined
    const targetIdx = chosenIdx ?? (pending.context?.targetIndex as number | undefined)
    const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
    state.pendingResponseQueue.shift()
    if (action === 'decline' || !chosen) return
    // 「一张牌」含装备区：手牌与装备都可以扣置（generals.ts 文本是权威）
    const pool = [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)].map(c => c.id)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'chenlin_bifa', skillName: '笔伐',
            description: `选择一张牌扣置于【${getGeneralName(chosen)}】的武将牌上`,
            count: 1, mode: 'bifa', allowEquip: true, candidateCardIds: pool,
            chenlin_bifa_targetIndex: targetIdx as number,
        },
    })
    return
}

registerSkillResponseMatched(ResponseType.SKILL_CHOOSE_TARGET, 'chenlin_bifa',
    (pending) => { const ctx = pendingCtx(pending); return ctx.chenlin_bifa_stage === 'target' },
    chenlinBifaMatched)

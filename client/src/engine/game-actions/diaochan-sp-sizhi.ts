/**
 * 技能实现：死志（SP貂蝉）的拼点流程部分。
 *
 * 技能文本：准备阶段或当你受到伤害后，你可摸两张牌并拼点：除非赢的拼点牌为红色，
 * 否则须重复此流程；然后此回合结束阶段，你失去没赢次数点体力。
 *
 * 拆成两半的原因（依赖方向）：
 * - 询问 / 摸牌 / 结束阶段扣体力在 jiaxu-sp-skills（不碰 pindian），可由 damage、
 *   turn-start-phase、turn-end-phase 直接 import；
 * - 本文件要用 pindianStart，而 pindian 会经 responses/shared → responses/control 回到
 *   index 的响应表，属于「晚初始化」模块。所以本文件只能在 index 的响应表建好之后被 import，
 *   并且绝不能被 damage 的静态依赖拉到（受伤后的询问由 index 通过 initDiaochanSpSizhi 注入）。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { sizhiDrawAndAsk } from './jiaxu-sp-skills'
import { pindianStart } from './pindian'

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'diaochan_sp_sizhi', (state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    sizhiDrawAndAsk(state, general)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'diaochan_sp_sizhi_target', (state: GameState, general: GeneralInstance, pending, data) => {
    const ctx = skillPendingCtx(pending, 'diaochan_sp_sizhi')
    const foeIdx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (foeIdx === undefined || !candidates.includes(foeIdx)) {
        return { error: '请选择一名有手牌的其他角色拼点' }
    }
    state.pendingResponseQueue.shift()
    const foe = state.generals[foeIdx]
    if (!foe?.alive || foe.hand.length === 0 || general.hand.length === 0) {
        addLog(state, '【死志】对手已无手牌，本次流程结束')
        return
    }
    pindianStart(state, general, foe, 'diaochan_sp_sizhi', '死志', {})
})

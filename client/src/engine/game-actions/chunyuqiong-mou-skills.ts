/**
 * 谋淳于琼 · 领戍（伤害侧实现）。
 *
 * 领戍②：每回合首次造成或受到伤害后，可随机获得一张本回合进入弃牌堆的牌。
 * 原先这段实现（含确认响应）写在 `damage.ts` 里，核心结算因此认识 `chunyuqiong_mou_lingshu`；
 * 现在搬到本文件，由 `damage.ts` 的 `afterDamage` 锚点（order 5 / 7，均在还施 10 之前）调用。
 *
 * 顽抗（同一武将的另一个技能）仍在 `damage.ts` / `dying.ts` 的内联块里，属下一批 P1c。
 */
import { ResponseType } from 'sgsoffline-shared'
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDyingQueueHook } from './dying-hooks'

/** 每回合首次造成或受到伤害后，可随机获得一张本回合进入弃牌堆的牌 */
function maybeLingshuDamageGain(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'chunyuqiong_mou_lingshu')) return
    if (general.lingshuTurn === state.turnSerial) return
    general.lingshuTurn = state.turnSerial
    const pool = state.discard.filter(c => c.discardTurn === state.turnSerial)
    if (pool.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'chunyuqiong_mou_lingshu',
            skillName: '领戍',
            description: '随机获得一张本回合进入弃牌堆的牌',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【领戍】`)
}

const confirmLingshuDamageGain: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const pool = state.discard.filter(c => c.discardTurn === state.turnSerial)
    if (pool.length === 0) return
    const card = pool[randomInt(pool.length)]
    const idx = state.discard.indexOf(card)
    if (idx >= 0) state.discard.splice(idx, 1)
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【领戍】获得本回合进入弃牌堆的${cardFullName(card)}`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_lingshu', confirmLingshuDamageGain)

// 领戍的伤害后触发：先来源（且不是自己）、后受伤者，保持在「还施」之前
registerDamageAftershock('afterDamage', 5, ({ state, attacker, target }) => {
    if (attacker && attacker !== target) maybeLingshuDamageGain(state, attacker)
})
registerDamageAftershock('afterDamage', 7, ({ state, target }) => {
    maybeLingshuDamageGain(state, target)
})

// 顽抗：记录本回合对其造成过伤害的角色（排在还施之后、忍戒之前）
registerDamageAftershock('afterDamage', 15, ({ state, attacker, target }) => {
    if (!attacker || attacker === target || !hasSkill(target, 'chunyuqiong_mou_wankang')) return
    target.wankangSources = [...new Set([
        ...(target.wankangSources ?? []), indexOfGeneral(state, attacker),
    ])]
})
// 濒死入队 20：顽抗（每回合一次）
registerDyingQueueHook(20, (state, target) => {
    if (!target.alive || !hasSkill(target, 'chunyuqiong_mou_wankang')) return
    if (target.wankangTurn === state.turnSerial) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'chunyuqiong_mou_wankang',
            skillName: '顽抗',
            description: '回复1点体力，获得一个“抗”并摸两张牌；本回合结束时须用【杀】消尽所有“抗”，否则阵亡',
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【顽抗】`)
})
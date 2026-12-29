/**
 * 谋于禁 · 狭援（受伤后、护甲被打空时的救援询问）。
 *
 * 这一段原在 `damage.ts` 的受伤后段落里内联：本次伤害打空目标护甲后，
 * 其余每名存活角色可弃两张手牌，令目标重新获得失去的护甲。
 * 挂 `afterDamageSettled` order 10，位置与原来的内联块一致（牌生效、伤害日志之后）。
 * 弃置的两张手牌必须由于禁本人人工选择（选牌询问），不能引擎按点数代选。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, discardCardsOf, hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

export const YUJIN_MOU_XIAYUAN_COST = 'yujin_mou_xiayuan_cost'

registerDamageAftershock('afterDamageSettled', 10, ({ state, target, armorBroken }) => {
    if (!armorBroken || armorBroken <= 0 || !target.alive) return
    const tgtName = getGeneralName(target)
    for (const yj of state.generals) {
        if (!yj.alive || yj === target) continue
        if (!hasSkill(yj, 'yujin_mou_xiayuan')) continue
        if (yj.hand.length < 2) continue
        if (yj.xiayuanRound === (state.roundSerial ?? 0)) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(yj),
            context: {
                skillId: 'yujin_mou_xiayuan',
                skillName: '狭援',
                description: `弃置两张手牌，令【${tgtName}】重新获得失去的${armorBroken}点护甲`,
                yujin_mou_xiayuan_targetIndex: state.generals.indexOf(target),
                yujin_mou_xiayuan_armor: armorBroken,
            },
        })
        addLog(state, `【${getGeneralName(yj)}】可发动【狭援】`)
    }
})

// 狭援代价：于禁本人从自己的手牌中选两张弃置
registerSkillResponse(ResponseType.SKILL_PICK_CARD, YUJIN_MOU_XIAYUAN_COST, ((
    state: GameState,
    general: GeneralInstance,
    pending: any,
    data: any,
) => {
    const ctx = skillPendingCtx(pending, YUJIN_MOU_XIAYUAN_COST)
    const rawIds: string[] = Array.isArray(data.cardIds) && data.cardIds.length > 0
        ? data.cardIds
        : data.cardId ? [String(data.cardId)] : []
    const ids = [...new Set(rawIds)]
    if (ids.length !== 2) return { error: '【狭援】需选择两张手牌弃置' }
    if (ids.some(id => !general.hand.some(c => c.id === id))) {
        return { error: '请选择你的两张手牌' }
    }
    const detached: Card[] = []
    for (const id of ids) {
        const d = detachCardFromHandOrEquip(state, general, id)
        if ('error' in d) return { error: d.error }
        detached.push(d)
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, detached)
    const target = state.generals[ctx.yujin_mou_xiayuan_cost_targetIndex ?? -1]
    if (target?.alive) {
        const restore = (ctx.yujin_mou_xiayuan_cost_armor as number) || 1
        target.armorPoints = (target.armorPoints ?? 0) + restore
        // 狭援「每轮限一次」：轮 = roundSerial
        general.xiayuanRound = state.roundSerial ?? 0
        addLog(state, `【${getGeneralName(general)}】发动【狭援】，弃置${detached.length}张手牌，令【${getGeneralName(target)}】重新获得${restore}点护甲`)
    }
}) as ResponseHandler)
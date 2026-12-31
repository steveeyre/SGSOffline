/**
 * 技能实现：刘琦（乱斗池）。
 *
 * 问计：出牌阶段开始时，你可以令一名其他角色交给你一张牌，然后你本回合使用与此牌类别相同的牌
 *       不能被其他角色响应。
 *   —— 交出方从手牌或装备区自选一张；本回合按 `liuqiWenjiCategories` 记录类别，
 *      `dispatchCardUse` 给同类别牌打 `unavoidable`（无懈、闪、南蛮/万箭/决斗的响应都拦）。
 * 屯江：结束阶段，若你本回合未造成过伤害，你可以摸X张牌（X为全场势力数）。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, hasSkill, indexOfGeneral, kingdomCount } from './base'
import { askChooseTarget, askSkill, cardCategoryLabel, drawForGeneral } from './damage'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerCardUseUnavoidableHook } from './card-use-unavoidable'
import { skillPendingCtx } from '../pending-context'
import { resolveSkillX } from './skill-x'

export const WENJI = 'liuqi_wenji'
export const WENJI_TARGET = 'liuqi_wenji_target'
export const WENJI_GIVE = 'liuqi_wenji_give'
export const TUNJIANG = 'liuqi_tunjiang'

/** 可作为「交给你一张牌」目标的其他角色：存活且至少有一张手牌/装备牌 */
function wenjiTargets(state: GameState, general: GeneralInstance): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && ownPickableIds(g, true).length > 0)
        .map(({ i }) => i)
}

/** 出牌阶段开始时询问【问计】 */
export function maybeLiuqiWenjiStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, WENJI)) return
    const serial = state.actionPhaseSerial ?? 0
    if (general.liuqiWenjiStartSerial === serial) return
    if (wenjiTargets(state, general).length === 0) return
    if (state.pendingResponseQueue.some((p) => p.context?.skillId === WENJI)) return
    general.liuqiWenjiStartSerial = serial
    askSkill(state, general, 'liuqi_wenji', '问计',
        '出牌阶段开始时：你可以令一名其他角色交给你一张牌，然后你本回合使用与此牌类别相同的牌不能被其他角色响应。',
        {}, false)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WENJI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    if (!general?.alive || !hasSkill(general, WENJI)) return
    const candidates = wenjiTargets(state, general)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'liuqi_wenji_target', '问计',
        '选择一名其他角色，令其交给你一张牌',
        candidates, { liuqi_wenji_owner: indexOfGeneral(state, general) })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, WENJI_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WENJI)
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    const ownerIdx = Number(ctx.liuqi_wenji_owner ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return { error: '刘琦已死亡' }
    state.pendingResponseQueue.shift()
    const asked = pushPickOwnCardAsk(state, target, {
        skillId: WENJI_GIVE,
        skillName: '问计',
        description: `交给【${getGeneralName(owner)}】一张牌`,
        count: 1,
        allowEquip: true,
        extraContext: { liuqi_wenji_owner: ownerIdx },
    })
    if (!asked) addLog(state, `【${getGeneralName(target)}】没有牌可以交给【${getGeneralName(owner)}】`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, WENJI_GIVE, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = skillPendingCtx(pending, WENJI)
    const ownerIdx = Number(ctx.liuqi_wenji_owner ?? -1)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return { error: '刘琦已死亡' }
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    const card: Card = detached
    state.pendingResponseQueue.shift()
    owner.hand.push(card)
    const turn = state.turnSerial ?? 0
    if (owner.liuqiWenjiTurn !== turn) {
        owner.liuqiWenjiTurn = turn
        owner.liuqiWenjiCategories = []
    }
    const categories = owner.liuqiWenjiCategories ?? (owner.liuqiWenjiCategories = [])
    if (!categories.includes(String(card.category))) categories.push(String(card.category))
    addLog(state, `【${getGeneralName(owner)}】发动【问计】，【${getGeneralName(general)}】交给其一张${cardCategoryLabel(card.category)}；【${getGeneralName(owner)}】本回合使用${cardCategoryLabel(card.category)}不能被其他角色响应`)
    return
}) as ResponseHandler)

/** 出牌使用入口：问计获得牌的类别在本回合不能被其他角色响应 */
export function maybeLiuqiWenjiUnavoidable(state: GameState, general: GeneralInstance, card: Card): void {
    if (!general?.alive || !hasSkill(general, WENJI)) return
    if (general.liuqiWenjiTurn !== (state.turnSerial ?? 0)) return
    const categories = general.liuqiWenjiCategories ?? []
    if (!categories.includes(String(card.category))) return
    if (card.unavoidable === true) return
    card.unavoidable = true
    addLog(state, `【${getGeneralName(general)}】【问计】本回合使用此${cardCategoryLabel(card.category)}不能被其他角色响应`)
}

registerCardUseUnavoidableHook((state, general, card) => {
    maybeLiuqiWenjiUnavoidable(state, general, card)
})

/** 结束阶段：本回合未造成过伤害则询问【屯江】摸全场势力数张牌 */
export function maybeLiuqiTunjiangEnd(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, TUNJIANG)) return
    if ((general.damageDealtThisTurn ?? 0) > 0) return
    const x = resolveSkillX(state, general, TUNJIANG, 'x', kingdomCount(state))
    if (x <= 0) return
    if (state.pendingResponseQueue.some((p) => p.context?.skillId === TUNJIANG)) return
    askSkill(state, general, 'liuqi_tunjiang', '屯江',
        `结束阶段：若你本回合未造成过伤害，你可以摸${x}张牌（X为全场势力数）`,
        { liuqi_tunjiang_x: x }, false)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TUNJIANG, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    if (!general?.alive || !hasSkill(general, TUNJIANG)) return
    if ((general.damageDealtThisTurn ?? 0) > 0) return
    const x = resolveSkillX(state, general, TUNJIANG, 'x', kingdomCount(state))
    if (x <= 0) return
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【屯江】摸${drawn.length}张牌（全场势力数 ${x}）`)
}) as ResponseHandler)
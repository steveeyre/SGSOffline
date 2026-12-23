/**
 * 技能实现：SP刘琦。
 *
 * 问计：出牌阶段限一次，你可以令一名其他角色交给你一张牌，然后你选择一项：
 *   1.你本回合使用与此牌类别相同的牌不能被其他角色响应；
 *   2.其不计入距离和座次的计算，不能使用牌且不能成为任何牌的目标，直到回合结束。
 * 屯江：锁定技，回合结束时，你弃置“问计”牌；当你手牌中有“问计”牌时，你视为拥有来源角色的技能。
 *
 * 实现说明：
 *  - 选项 1 以 state.wenjiNoRespond 记录（持有者、类别、回合序号），在 card-use.ts 用牌时
 *    给同类别的第一张牌打上 unavoidable（不可被【闪】/【无懈可击】响应），用后清除。
 *  - 选项 2 沿用 `wenjiShadow` 标记；语义改为「直到回合结束」，由 maybeClearWenjiShadow 在下个回合开始时统一清除。
 *  - “问计”牌带 `wenjiCard: true` 与 `wenjiSourceGeneralId`；屯江在回合结束时弃置这些牌，
 *    技能继承判据仍在 skill-state.ts 的 computeGeneralHasSkill。
 */
import {
    Card,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { hasSkill, indexOfGeneral } from './base'
import { askChooseTarget } from './damage'
import { findOwnCard, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'

export const WENJI = 'liuqi_sp_wenji'
export const WENJI_CHOICE = 'liuqi_sp_wenji_choice'
export const WENJI_GIVE = 'liuqi_sp_wenji_give'
export const TUNJIANG = 'liuqi_sp_tunjiang'

/** 问计本回合已发动次数 */
function wenjiUsed(general: GeneralInstance): number {
    return (general.skillsUsedThisTurn ?? []).filter(id => id === WENJI).length
}

/** 问计是否可发：出牌阶段、本回合未发动过、有其他存活角色 */
export function wenjiAvailable(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, WENJI)) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (wenjiUsed(general) >= 1) return false
    return state.generals.some(g => g.alive && g !== general)
}

const runWenji: SkillHandler = (state, general) => {
    if (!hasSkill(general, WENJI)) return { error: '你没有此技能' }
    if (!wenjiAvailable(state, general)) {
        return { error: wenjiUsed(general) >= 1 ? '【问计】本回合已发动过' : '只能在你的出牌阶段发动' }
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他角色' }
    general.skillsUsedThisTurn.push(WENJI)
    addLog(state, `【${getGeneralName(general)}】发动【问计】`)
    askChooseTarget(state, general, 'liuqi_sp_wenji_target', '问计',
        '令一名其他角色交给你一张牌',
        candidates, { liuqi_sp_wenji_owner: indexOfGeneral(state, general) })
    return
}

registerSkillHandler(WENJI, runWenji)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liuqi_sp_wenji_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WENJI)
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    const own = [...target.hand, ...Object.values(target.equip ?? {}).filter((c): c is Card => !!c)]
    if (own.length === 0) {
        askWenjiChoice(state, ctx.liuqi_sp_wenji_owner ?? -1, idx, undefined)
        return
    }
    pushPickOwnCardAsk(state, target, {
        skillId: WENJI_GIVE,
        skillName: '问计',
        description: `交给【${getGeneralName(general)}】一张牌`,
        count: 1,
        extraContext: { liuqi_sp_wenji_owner: ctx.liuqi_sp_wenji_owner, liuqi_sp_wenji_target: idx },
    })
    return
}) as ResponseHandler)

function askWenjiChoice(state: GameState, ownerIdx: number, targetIdx: number, givenCard: Card | undefined): void {
    const owner = state.generals[ownerIdx]
    const target = state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) return
    const catText = givenCard
        ? (givenCard.category === 'basic' ? '基本牌' : givenCard.category === 'trick' ? '锦囊牌' : '装备牌')
        : '同类别'
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: WENJI_CHOICE, skillName: '问计',
            description: '请选择一项：1.你本回合使用与此牌类别相同的牌不能被其他角色响应；2.其不计入距离和座次、不能使用牌且不能成为目标，直到回合结束',
            options: [
                { action: 'no_respond', label: `本回合使用的${catText}不能被响应` },
                { action: 'hide', label: '令其不计入距离和座次、不能用牌不能被指定直到回合结束' },
            ],
            liuqi_sp_wenji_owner: ownerIdx,
            liuqi_sp_wenji_target: targetIdx,
            liuqi_sp_wenji_category: givenCard?.category,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, WENJI_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WENJI)
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return { error: picked.error }
    const ownerIdx = ctx.liuqi_sp_wenji_owner ?? -1
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return { error: 'SP刘琦已死亡' }
    const id = picked.ids[0]
    const card = findOwnCard(general, id)
    if (!card) return { error: '找不到该牌' }
    state.pendingResponseQueue.shift()
    const handIdx = general.hand.findIndex(c => c.id === id)
    if (handIdx >= 0) {
        general.hand.splice(handIdx, 1)
    } else {
        for (const slot of Object.keys(general.equip ?? {}) as (keyof typeof general.equip)[]) {
            if (general.equip[slot]?.id === id) general.equip[slot] = undefined as any
        }
    }
    const marked: Card = { ...card, wenjiCard: true, wenjiSourceGeneralId: general.generalId }
    owner.hand.push(marked)
    addLog(state, `【${getGeneralName(general)}】【问计】交给【${getGeneralName(owner)}】一张牌`)
    askWenjiChoice(state, ownerIdx, indexOfGeneral(state, general), marked)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WENJI_CHOICE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WENJI)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const target = state.generals[ctx.liuqi_sp_wenji_target ?? -1]
    const ownerIdx = ctx.liuqi_sp_wenji_owner ?? -1
    if (action === 'hide') {
        if (target?.alive) {
            target.wenjiShadow = true
            addLog(state, `【${getGeneralName(target)}】不计入距离和座次的计算，不能使用牌且不能成为任何牌的目标，直到回合结束`)
        }
        return
    }
    const category = ctx.liuqi_sp_wenji_category
    if (category) {
        state.wenjiNoRespond = { ownerIdx, category, turnSerial: state.turnSerial ?? 0 }
        addLog(state, `【${getGeneralName(general)}】【问计】本回合使用相同类别的牌不能被其他角色响应`)
    } else if (target?.alive) {
        target.wenjiShadow = true
    }
}) as ResponseHandler)

/** 调虎离山：新回合开始时清除上一回合留下的隐身标记 */
export function clearDiaohuShadows(state: GameState): void {
    for (const g of state.generals) {
        if (!g.diaohuShadow) continue
        g.diaohuShadow = false
        addLog(state, `【${getGeneralName(g)}】的【调虎离山】效果结束`)
    }
}

/** 问计隐身「直到回合结束」：新回合开始时统一清除 */
export function maybeClearWenjiShadow(state: GameState, _general: GeneralInstance): void {
    for (const g of state.generals) {
        if (!g.wenjiShadow) continue
        g.wenjiShadow = false
        addLog(state, `【${getGeneralName(g)}】【问计】的效果结束`)
    }
}

/** 屯江：回合结束时，SP刘琦弃置手牌与装备区中的“问计”牌（标记为 wenjiCard 的牌） */
export function discardWenjiCardsAtTurnEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const hasTunjiang = hasSkill(general, TUNJIANG) || general.generalId === 'liuqi_sp'
    if (!hasTunjiang) return
    const removed: Card[] = []
    for (const c of [...general.hand]) {
        if (!(c as any).wenjiCard) continue
        const idx = general.hand.indexOf(c)
        if (idx >= 0) general.hand.splice(idx, 1)
        removed.push(c)
    }
    for (const slot of Object.keys(general.equip ?? {}) as (keyof typeof general.equip)[]) {
        const c = general.equip[slot]
        if (c && (c as any).wenjiCard) {
            removed.push(c)
            general.equip[slot] = undefined as any
        }
    }
    if (removed.length > 0) {
        state.discard.push(...removed)
        addLog(state, `【${getGeneralName(general)}】【屯江】弃置${removed.length}张“问计”牌`)
    }
    if (state.wenjiNoRespond && state.wenjiNoRespond.turnSerial < (state.turnSerial ?? 0)) {
        state.wenjiNoRespond = undefined
    }
}
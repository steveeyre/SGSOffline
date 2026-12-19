/**
 * 技能实现：SP刘琦（第二十七批，2026-12-14）。
 *
 * 问计：出牌阶段限两次，令一名其他角色选择一项：①交给你一张牌；②其不计入距离和座次的计算、
 *       不能使用牌且不能成为任何牌的目标，直到其回合开始。
 *   —— ②的「隐身」用 `wenjiShadow` 一个标记贯穿三处：
 *      `getSeatDistance` 不计其座次；`card-use` 拦其用牌；`kongchengBlocksTarget`（目标谓词）拦其被指定。
 *      标记在其自己的回合开始时清掉。
 * 屯江：锁定技，当你手牌中有「问计」牌时，你视为拥有来源角色的技能。
 *   —— 判据写在 `skill-state.ts` 的 `computeGeneralHasSkill`（按手牌上的
 *      `wenjiSourceGeneralId` 查来源武将的定义），这样「视为拥有」接进既有技能查询，
 *      不需要另开一层技能表。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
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

/** 问计是否可发：出牌阶段、本回合未满两次、有其他存活角色 */
export function wenjiAvailable(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, WENJI)) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (wenjiUsed(general) >= 2) return false
    return state.generals.some(g => g.alive && g !== general)
}

const runWenji: SkillHandler = (state, general) => {
    if (!hasSkill(general, WENJI)) return { error: '你没有此技能' }
    if (!wenjiAvailable(state, general)) {
        return { error: wenjiUsed(general) >= 2 ? '【问计】本回合已发动两次' : '只能在你的出牌阶段发动' }
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他角色' }
    general.skillsUsedThisTurn.push(WENJI)
    addLog(state, `【${getGeneralName(general)}】发动【问计】`)
    askChooseTarget(state, general, 'liuqi_sp_wenji_target', '问计',
        '令一名其他角色选择：交给你一张牌；或不计入距离与座次、不能使用牌且不能成为任何牌的目标直到其回合开始',
        candidates, { wenjiOwner: indexOfGeneral(state, general) })
    return
}

registerSkillHandler(WENJI, runWenji)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liuqi_sp_wenji_target', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const idx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: WENJI_CHOICE, skillName: '问计',
            description: '【问计】：交给SP刘琦一张牌，或直到你的回合开始时隐身（不计座次、不能用牌、不能被指定为目标）',
            options: [
                { action: 'give', label: '交给其一张牌' },
                { action: 'hide', label: '隐身上榜（不能用牌、不能被指定）' },
            ],
            wenjiOwner: ctx.wenjiOwner,
            wenjiTarget: idx,
        },
    })
    return
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WENJI_CHOICE, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'hide') {
        general.wenjiShadow = true
        addLog(state, `【${getGeneralName(general)}】【问计】选择隐身：不计入距离和座次，不能使用牌且不能成为目标，直到其回合开始`)
        return
    }
    // 默认走「交牌」这一项；身上一张牌都没有时只能隐身
    const own = [...general.hand, ...Object.values(general.equip ?? {}).filter((c): c is Card => !!c)]
    if (own.length === 0) {
        general.wenjiShadow = true
        addLog(state, `【${getGeneralName(general)}】【问计】没有牌可交，改为隐身`)
        return
    }
    pushPickOwnCardAsk(state, general, {
        skillId: WENJI_GIVE,
        skillName: '问计',
        description: '交给SP刘琦一张牌',
        count: 1,
        extraContext: { wenjiOwner: ctx.wenjiOwner },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, WENJI_GIVE, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return { error: picked.error }
    const owner = state.generals[Number(ctx.wenjiOwner ?? -1)]
    if (!owner?.alive) return { error: 'SP刘琦已死亡' }
    const id = picked.ids[0]
    const card = findOwnCard(general, id)
    if (!card) return { error: '找不到该牌' }
    state.pendingResponseQueue.shift()
    // 从手牌或装备区摘下
    const handIdx = general.hand.findIndex(c => c.id === id)
    if (handIdx >= 0) {
        general.hand.splice(handIdx, 1)
    } else {
        for (const slot of Object.keys(general.equip ?? {}) as (keyof typeof general.equip)[]) {
            if (general.equip[slot]?.id === id) general.equip[slot] = undefined as any
        }
    }
    // 「问计」牌：屯江按这张牌记来源角色的技能
    const marked: Card = { ...card, wenjiSourceGeneralId: general.generalId }
    owner.hand.push(marked)
    addLog(state, `【${getGeneralName(general)}】【问计】交给【${getGeneralName(owner)}】一张${card.name === 'attack' ? '【杀】' : card.name}`)
}) as ResponseHandler)

/** 隐身标记：回合开始时清（在其自己的准备阶段调用） */
export function maybeClearWenjiShadow(state: GameState, general: GeneralInstance): void {
    if (!general.wenjiShadow) return
    general.wenjiShadow = false
    addLog(state, `【${getGeneralName(general)}】回合开始，【问计】的隐身结束`)
}
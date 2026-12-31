/**
 * 乱斗池：司马徽（荐才 / 隐士）。
 *
 * - 荐才：游戏开始时，令一名角色获得技能“火计”（一回合限2次），然后令一名角色获得“连环”（一回合限2次）。
 * - 隐士①：当一名角色受到属性伤害时，若其处于连环状态且是此次伤害传导的起点，
 *   司马徽可观看牌堆顶X张牌并分配给任意角色（X为横置的角色数量）。
 * - 隐士②：锁定技，当司马徽受到属性伤害或锦囊牌造成的伤害时，若他未同时拥有技能“火计”和“连环”，防止此伤害。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { findCardAnywhere, hasSkill, indexOfGeneral } from './base'
import { virtualCardRegistry } from './damage'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageAftershock } from './damage-aftershock'

export const SIMA_HUI_JIANCAI = 'sima_hui_jiancai'
export const SIMA_HUI_YINSHI = 'sima_hui_yinshi'
export const SIMA_HUI_YINSHI_DISTRIBUTE = 'sima_hui_yinshi_distribute'
export const SIMA_HUI_HUOJI = 'wolong_huoji'
export const SIMA_HUI_LIANHUAN = 'pangtong_lianhuan'

function aliveIndices(state: GameState): number[] {
    return state.generals
        .map((g, i) => (g.alive ? i : -1))
        .filter((i) => i >= 0)
}

function grantSkill(target: GeneralInstance, skillId: string): void {
    target.acquiredSkills = [...new Set([...(target.acquiredSkills ?? []), skillId])]
}

function pushJiancaiPrompt(state: GameState, ownerIdx: number, stage: 1 | 2): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: SIMA_HUI_JIANCAI,
            skillName: '荐才',
            description: stage === 1
                ? '选择一名角色：其获得技能【火计】（一回合限2次）'
                : '选择一名角色：其获得技能【连环】（一回合限2次）',
            candidateIndices: aliveIndices(state),
            sima_hui_jiancai_stage: stage,
        },
    })
}

/** 游戏开始时：荐才依次询问火计目标、连环目标 */
export function triggerSimaHuiJiancaiGameStart(state: GameState, onlyIndex?: number): void {
    const indices = onlyIndex === undefined
        ? state.generals.map((_, i) => i)
        : [onlyIndex]
    for (const i of indices) {
        const general = state.generals[i]
        if (!general?.alive || !hasSkill(general, SIMA_HUI_JIANCAI)) continue
        if (general.simaHuiJiancaiStage !== undefined) continue
        general.simaHuiJiancaiStage = 1
        pushJiancaiPrompt(state, i, 1)
        addLog(state, `【${getGeneralName(general)}】发动【荐才】`)
    }
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, SIMA_HUI_JIANCAI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = data.targetIndex ?? (Array.isArray(data.targetIndices) ? data.targetIndices[0] : undefined)
    const targetIdx = raw === undefined || raw === null ? undefined : Number(raw)
    const target = targetIdx !== undefined && Number.isInteger(targetIdx)
        ? state.generals[targetIdx]
        : undefined
    if (!target?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    const ownerIdx = indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const stage = Number(ctx.sima_hui_jiancai_stage ?? owner.simaHuiJiancaiStage ?? 1)
    if (stage === 1) {
        grantSkill(target, SIMA_HUI_HUOJI)
        addLog(state, `【${getGeneralName(owner)}】【荐才】令【${getGeneralName(target)}】获得技能【火计】（一回合限2次）`)
        owner.simaHuiJiancaiStage = 2
        pushJiancaiPrompt(state, ownerIdx, 2)
        return
    }
    grantSkill(target, SIMA_HUI_LIANHUAN)
    addLog(state, `【${getGeneralName(owner)}】【荐才】令【${getGeneralName(target)}】获得技能【连环】（一回合限2次）`)
    owner.simaHuiJiancaiStage = 3
}) as ResponseHandler)

function askSimaHuiYinshiDistribute(state: GameState, ownerIdx: number): void {
    const owner = state.generals[ownerIdx]
    const cards = owner?.simaHuiPendingCards ?? []
    if (!owner?.alive || cards.length === 0) {
        if (owner) owner.simaHuiPendingCards = undefined
        return
    }
    const card = cards[0]
    const options = state.generals
        .map((g, idx) => g.alive
            ? { action: `to_${idx}`, label: `将${cardFullName(card)}分配给【${getGeneralName(g)}】` }
            : undefined)
        .filter((o): o is { action: string; label: string } => !!o)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: SIMA_HUI_YINSHI_DISTRIBUTE,
            skillName: '隐士',
            description: `观看牌堆顶：将${cardFullName(card)}分配给任意角色（剩余${cards.length}张）`,
            options,
            sima_hui_yinshi_ownerIndex: ownerIdx,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SIMA_HUI_YINSHI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    if (action !== 'confirm') return
    const ownerIdx = Number(ctx.sima_hui_yinshi_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const x = Math.max(0, Math.floor(Number(ctx.sima_hui_yinshi_x ?? 0)))
    if (x <= 0) return
    const shown: Card[] = []
    for (let i = 0; i < x && state.deck.length > 0; i++) shown.push(state.deck.pop()!)
    if (shown.length === 0) return
    owner.simaHuiPendingCards = shown
    addLog(state, `【${getGeneralName(owner)}】【隐士】观看牌堆顶${shown.length}张牌并分配`)
    askSimaHuiYinshiDistribute(state, ownerIdx)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SIMA_HUI_YINSHI_DISTRIBUTE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.sima_hui_yinshi_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const cards = owner?.simaHuiPendingCards ?? []
    const card = cards.shift()
    if (!owner?.alive || !card) {
        if (owner) owner.simaHuiPendingCards = undefined
        return
    }
    owner.simaHuiPendingCards = cards
    const action = String(data.action ?? '')
    let target = owner
    if (action.startsWith('to_')) {
        const idx = Number(action.slice(3))
        const chosen = state.generals[idx]
        if (chosen?.alive) target = chosen
    }
    target.hand.push(card)
    addLog(state, `【${getGeneralName(owner)}】【隐士】将${cardFullName(card)}分配给【${getGeneralName(target)}】`)
    if (cards.length > 0) askSimaHuiYinshiDistribute(state, ownerIdx)
    else owner.simaHuiPendingCards = undefined
}) as ResponseHandler)

// 隐士①：受到属性伤害且处于连环状态、是本次传导的起点时，观看牌堆顶并分配
registerDamageAftershock('afterDamageBothTail', 60, (ctx) => {
    const { state, target, amount, nature, chainTransmit } = ctx
    if (amount <= 0 || chainTransmit) return
    if (nature !== 'fire' && nature !== 'thunder') return
    if (!target.chained) return
    const owner = state.generals.find((g) => g.alive && hasSkill(g, SIMA_HUI_YINSHI))
    if (!owner) return
    const x = state.generals.filter((g) => g.alive && g.chained).length
    if (x <= 0) return
    const ownerIdx = indexOfGeneral(state, owner)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: SIMA_HUI_YINSHI,
            skillName: '隐士',
            description: `观看牌堆顶的${x}张牌并分配给任意角色`,
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            mandatory: false,
            sima_hui_yinshi_ownerIndex: ownerIdx,
            sima_hui_yinshi_x: x,
        },
    })
})

function cardObjOf(state: GameState, cardId?: string): Card | undefined {
    if (!cardId) return undefined
    return findCardAnywhere(state, cardId) ?? virtualCardRegistry.get(cardId)
}

// 隐士②：受到属性伤害或锦囊牌伤害时，若未同时拥有【火计】和【连环】，防止此伤害
registerDamagePreventHook('weimu', 240, (ctx) => {
    const { state, target, amount, damageCardId, nature } = ctx
    if (amount <= 0 || !target?.alive || !hasSkill(target, SIMA_HUI_YINSHI)) return false
    const attr = nature === 'fire' || nature === 'thunder'
    const card = cardObjOf(state, damageCardId)
    const trick = card?.category === CardCategory.TRICK
    if (!attr && !trick) return false
    if (hasSkill(target, SIMA_HUI_HUOJI) && hasSkill(target, SIMA_HUI_LIANHUAN)) return false
    addLog(state, `【${getGeneralName(target)}】【隐士】防止了${attr ? '属性' : '锦囊牌'}伤害`)
    return true
})

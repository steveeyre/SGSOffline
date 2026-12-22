/**
 * 箜声（界周妃）
 *
 * 文本：准备阶段、当你失去或回复体力时，你可以将当前回合角色的任意张牌扣置于其武将牌上。
 * 若如此做，该角色的结束阶段，你可以使用其中一张牌，然后其获得其余的牌。
 *
 * 实现口径：
 * - 取得牌是「当前回合角色」的手牌 + 装备区里的牌（detachCardFromHandOrEquip，照常触发枭姬等）；
 * - 扣置在「当前回合角色」的 generalPile 上，kongshengCardIds 记录属于「声」的牌，kongshengOwnerIndex 记录界周妃；
 * - 结束阶段由界周妃决定是否使用其中一张（quoteVirtualUse 判可用性：借刀杀人 / 延时锦囊不列为选项），
 *   使用后 holder 获得其余的牌；若选择不使用，牌留在武将牌上，下次结束阶段仍可再选。
 */
import {
    Card, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { quoteVirtualUse } from '../legal-actions'
import { registerSkillResponse } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { askPickCard } from './skill-primitives'
import { hasSkill, indexOfGeneral, detachCardFromHandOrEquip, registerHealHook } from './base'
import { registerHpLostHook } from './hp-lost-hooks'
import { triggerLiangyin, advanceTurnGuarded } from './skill-core'
import { dispatchCardUse } from './card-play'

/** 需要玩家点目标的牌（其余交给引擎自行展开） */
const KONGSHENG_SINGLE_TARGET_TRICKS = new Set<string>([
    TrickCardName.DUEL,
    TrickCardName.DISMANTLE,
    TrickCardName.STEAL,
    TrickCardName.FIRE_ATTACK,
    TrickCardName.OVERINDULGENCE,
    TrickCardName.SUPPLY_SHORTAGE,
    TrickCardName.NEAR_FAR,
    TrickCardName.IRON_CHAIN,
])

/** 当前回合角色可被【箜声】扣置的牌：手牌 + 装备区 */
export function kongshengCandidateIds(holder: GeneralInstance): string[] {
    const ids = holder.hand.map(c => c.id)
    for (const slot of Object.keys(holder.equip ?? {}) as Array<keyof GeneralInstance['equip']>) {
        const c = holder.equip[slot]
        if (c) ids.push(c.id)
    }
    return ids
}

/** 该角色的武将牌上属于「声」的牌 */
export function kongshengPileCards(holder: GeneralInstance): Card[] {
    const ids = holder.kongshengCardIds ?? []
    if (ids.length === 0) return []
    return (holder.generalPile ?? []).filter(c => ids.includes(c.id))
}

/** 其余角色获得其余「声」 */
export function giveKongshengRest(state: GameState, holder: GeneralInstance | undefined): void {
    if (!holder) return
    const ids = holder.kongshengCardIds ?? []
    if (ids.length === 0) {
        holder.kongshengActive = false
        holder.kongshengOwnerIndex = undefined
        return
    }
    const pile = holder.generalPile ?? []
    const rest = pile.filter(c => ids.includes(c.id))
    holder.generalPile = pile.filter(c => !ids.includes(c.id))
    holder.kongshengCardIds = []
    holder.kongshengActive = false
    holder.kongshengOwnerIndex = undefined
    if (rest.length > 0) {
        holder.hand.push(...rest)
        addLog(state, `【箜声】【${getGeneralName(holder)}】获得其余 ${rest.length} 张牌`)
        triggerLiangyin(state, 'in')
    }
}

/** 失去或回复体力后的询问（界周妃本人） */
export function maybeAskZhoufeiKongshengOnHp(state: GameState, owner: GeneralInstance, resume: 'lose' | 'heal'): void {
    if (!owner.alive || owner.hp <= 0) return
    if (!hasSkill(owner, 'zhoufei_kongsheng')) return
    const holder = state.generals[state.activeGeneralIndex]
    if (!holder || !holder.alive) return
    if (kongshengCandidateIds(holder).length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhoufei_kongsheng',
            skillName: '箜声',
            description: `将【${getGeneralName(holder)}】的任意张牌扣置于其武将牌上`,
            zhoufei_kongsheng_holderIndex: indexOfGeneral(state, holder),
            zhoufei_kongsheng_resume: resume,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【箜声】`)
}

registerHpLostHook(50, ({ state, target }) => {
    if (target.alive && target.hp > 0) maybeAskZhoufeiKongshengOnHp(state, target, 'lose')
})
registerHealHook((state, target, healed) => {
    if (healed > 0) maybeAskZhoufeiKongshengOnHp(state, target, 'heal')
})

/** 结束阶段的询问（界周妃） */
export function maybeAskZhoufeiKongshengEnd(state: GameState, holder: GeneralInstance): void {
    const ownerIdx = holder.kongshengOwnerIndex
    const owner = ownerIdx !== undefined ? state.generals[ownerIdx] : undefined
    if (!owner?.alive || !hasSkill(owner, 'zhoufei_kongsheng')) return
    if (kongshengPileCards(holder).length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx!,
        context: {
            skillId: 'zhoufei_kongsheng_end',
            skillName: '箜声',
            description: `结束阶段：你可以使用【${getGeneralName(holder)}】武将牌上的一张牌，然后其获得其余的牌`,
            zhoufei_kongsheng_holderIndex: indexOfGeneral(state, holder),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【箜声】`)
}

/**
 * 界周妃使用一张「声」。
 * 返回 'deferred' 表示这张牌要先选目标，目标询问已经入队。
 */
export function useKongshengCard(
    state: GameState,
    user: GeneralInstance,
    holder: GeneralInstance,
    cardId: string,
    targetIdx?: number,
): 'deferred' | 'used' | 'failed' {
    if (!user.alive || !holder.alive) return 'failed'
    const ids = holder.kongshengCardIds ?? []
    if (!ids.includes(cardId)) return 'failed'
    const pile = holder.generalPile ?? []
    const pileIdx = pile.findIndex(c => c.id === cardId)
    if (pileIdx < 0) return 'failed'
    const card = pile[pileIdx]
    const info = quoteVirtualUse(state, user, card)
    if (!info.usable) {
        addLog(state, `【${getGeneralName(user)}】【箜声】无法使用${cardFullName(card)}（${info.reason ?? '当前不能使用'}）`)
        return 'failed'
    }
    const needsTarget = isSlashLikeCard(card) || KONGSHENG_SINGLE_TARGET_TRICKS.has(card.name)
    if (needsTarget && targetIdx === undefined) {
        if (info.targets.length === 0) return 'failed'
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, user),
            context: {
                skillId: 'zhoufei_kongsheng_use_target',
                skillName: '箜声',
                description: `选择${cardFullName(card)}的目标`,
                candidateIndices: info.targets,
                zhoufei_kongsheng_cardId: cardId,
                zhoufei_kongsheng_holderIndex: indexOfGeneral(state, holder),
            },
        })
        return 'deferred'
    }
    // 从武将牌上移出，暂放到使用者手牌里走正常用牌结算
    pile.splice(pileIdx, 1)
    holder.kongshengCardIds = ids.filter(id => id !== cardId)
    user.hand.push(card)
    const handIdx = user.hand.length - 1
    const targets = needsTarget
        ? [state.generals[targetIdx as number]].filter(Boolean)
        : info.targets.map(i => state.generals[i]).filter(Boolean)
    const outcome = dispatchCardUse(state, user, card, handIdx, targets)
    if (outcome && 'error' in outcome) {
        const hi = user.hand.findIndex(c => c.id === cardId)
        if (hi >= 0) user.hand.splice(hi, 1)
        pile.push(card)
        holder.kongshengCardIds = [...holder.kongshengCardIds, cardId]
        addLog(state, `【${getGeneralName(user)}】【箜声】无法使用${cardFullName(card)}（${outcome.error}）`)
        return 'failed'
    }
    // 牌没离手说明被取消，退回武将牌上，留给下次
    const left = user.hand.findIndex(c => c.id === cardId)
    if (left >= 0) {
        user.hand.splice(left, 1)
        pile.push(card)
        holder.kongshengCardIds = [...holder.kongshengCardIds, cardId]
        return 'failed'
    }
    addLog(state, `【${getGeneralName(user)}】【箜声】使用了${cardFullName(card)}`)
    return 'used'
}

// ── 结束阶段：是否使用其中一张 ──
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoufei_kongsheng_end',
    (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const holder = state.generals[(ctx.zhoufei_kongsheng_holderIndex as number) ?? -1]
        if (!general.alive || !holder?.alive || kongshengPileCards(holder).length === 0) {
            advanceTurnGuarded(state)
            return
        }
        const action = data.action
        if (!action || action === 'decline') {
            addLog(state, `【${getGeneralName(general)}】【箜声】选择不使用其中的牌`)
            advanceTurnGuarded(state)
            return
        }
        const options = kongshengPileCards(holder)
            .filter(c => quoteVirtualUse(state, general, c).usable)
            .map(c => c.id)
        if (options.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【箜声】没有可使用的牌`)
            advanceTurnGuarded(state)
            return
        }
        askPickCard(state, general, 'zhoufei_kongsheng_use', '箜声',
            `选择一张牌使用，然后【${getGeneralName(holder)}】获得其余的牌`,
            { count: 1, mode: 'kongsheng_use', candidateCardIds: options, immediate: true,
                extra: { zhoufei_kongsheng_holderIndex: indexOfGeneral(state, holder) } })
    })

// ── 结束阶段：选牌使用 ──
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoufei_kongsheng_use',
    (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId] : [])
        const action = data.action
        const holder = state.generals[(ctx.zhoufei_kongsheng_holderIndex as number) ?? -1]
        const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
        const cardId = ids[0]
        // 校验在出队之前
        if (action !== 'decline' && cardId && cands.length > 0 && !cands.includes(cardId)) {
            return { error: '该牌不可选' }
        }
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !cardId || !holder?.alive) {
            advanceTurnGuarded(state)
            return
        }
        const r = useKongshengCard(state, general, holder, cardId)
        if (r === 'deferred') return
        giveKongshengRest(state, holder)
        advanceTurnGuarded(state)
    })

// ── 结束阶段：为使用的牌指定目标 ──
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoufei_kongsheng_use_target',
    (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const holderIdx = ctx.zhoufei_kongsheng_holderIndex as number | undefined
        const holder = holderIdx !== undefined ? state.generals[holderIdx] : undefined
        const cardId = ctx.zhoufei_kongsheng_cardId as string | undefined
        const cands = (ctx.candidateIndices as number[] | undefined) ?? []
        if (targetIdx === undefined || !cands.includes(targetIdx) || !state.generals[targetIdx]?.alive) {
            return { error: '请选择一名合法目标' }
        }
        state.pendingResponseQueue.shift()
        if (holder?.alive && cardId) {
            useKongshengCard(state, general, holder, cardId, targetIdx)
        }
        if (holder) giveKongshengRest(state, holder)
        advanceTurnGuarded(state)
    })
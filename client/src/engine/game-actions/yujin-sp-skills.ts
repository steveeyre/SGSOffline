/**
 * 技能实现：SP 于禁（第二十六批，2026-12-14）。
 *
 * 厉行②：当一名角色成为其他角色使用牌的目标时，若其判定区里有同色的牌，你可以取消之。
 *   —— 走用牌拦截钩子（`card-use-intercept`）：在一切结算与手牌移除之前接管，
 *      确认后把「判定区有同色牌」的目标从这次用牌的目标里摘掉再重跑；
 *      放弃则原样重跑。重跑带 `__lixingResume`，钩子不再重复询问。
 *      ①「黑色基本/装备当兵粮寸断」是转化技，结算在 `skill-use.ts` 的
 *      `case 'yujin_sp_lixing'`（与徐晃【断粮】同一条通道，但没有距离限制、可对自己用）。
 * 贪生：当一名角色跳过摸牌阶段后，你可以与其各摸一张牌。
 *   —— 挂在 `notifyDrawPhaseSkipped`（界徐晃【截輜】用的同一个通知点）。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { drawForGeneral } from './damage'
import { registerCardUseInterceptHook } from './card-use-intercept'

export const LIXING = 'yujin_sp_lixing'
export const TANSHENG = 'yujin_sp_tansheng'

interface YujinSpDeps {
    /** 厉行②：带标记重新进入用牌流程 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => unknown
}

let deps: YujinSpDeps

export function initYujinSpSkills(injected: YujinSpDeps): void {
    deps = injected
}

/** 红/黑：判定区里的牌与使用的牌比较颜色 */
function isRedSuit(suit: CardSuit): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

/** 判定区里有没有与这张牌同色的牌 */
function judgeZoneHasSameColor(target: GeneralInstance, card: Card): boolean {
    const red = isRedSuit(card.suit)
    return target.judgeZone.some(c => isRedSuit(c.suit) === red)
}

// ── 厉行②：取消「判定区里有同色牌」的目标 ─────────────────
registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    // 任何技能的续跑都跳过（不只认自己那个键）：续跑是「已经问过的那次用牌」的下一段，
    // 再问一遍就会和上一步互相把对方重新触发，步数无限（实测 SP于禁 单局 8000 步未终局）。
    const resuming = Object.keys(extra ?? {}).some(k => /^__[A-Za-z0-9_]+Resume$/.test(k))
    if (resuming) return false
    // 虚拟牌没有实体牌可摘目标，容易连锁；无懈可击本身也不该被拦
    if (card.virtual) return false
    // 只拦真实的手牌：兵粮寸断之类会先把牌移出手中再二次派发，此处不接管就不会空转
    if (cardIdx < 0 || user.hand[cardIdx]?.id !== card.id) return false
    const owner = state.generals.find(g => g.alive && g !== user && hasSkill(g, LIXING))
    if (!owner) return false
    const voidTargets = targets.filter(t => t.alive && t !== user && judgeZoneHasSameColor(t, card))
    if (voidTargets.length === 0) return false
    const voidIndices = voidTargets.map(t => indexOfGeneral(state, t))
    // 同一张牌同一组目标只问一次：答完若这张牌没被用出去（AI 会重试同一个动作），
    // 第二次直接放行，让这张牌按原样结算，避免「问一次→放弃→再问」的死循环。
    const askKey = `${user.playerId}:${card.id}:${voidIndices.join(',')}`
    const askedKeys = state.lixingAskedKeys ?? []
    if (askedKeys.includes(askKey)) return false
    state.lixingAskedKeys = [...askedKeys, askKey].slice(-32)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: LIXING, skillName: '厉行',
            description: `【${getGeneralName(user)}】使用的牌指定了判定区有同色牌的角色（${voidTargets.map(t => getGeneralName(t)).join('、')}），是否取消之？`,
            options: [{ action: 'confirm', label: '取消之' }, { action: 'decline', label: '不发动' }],
            lixingCardId: card.id,
            lixingCardIdx: cardIdx,
            lixingUserIndex: indexOfGeneral(state, user),
            lixingTargetIndices: targets.map(t => indexOfGeneral(state, t)),
            lixingVoidIndices: voidIndices,
            lixingResumeExtra: extra ? { ...extra } : {},
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【厉行】取消此牌对${voidTargets.map(t => `【${getGeneralName(t)}】`).join('')}的效果`)
    return true
})

/** 每个回合开始时清空「已问过」的键：同一张牌换一个回合再用，仍可再问一次厉行 */
export function maybeClearLixingAsked(state: GameState): void {
    if (state.lixingAskedKeys?.length) state.lixingAskedKeys = []
}

/** 按（可能已摘掉目标的）目标列表重跑这次用牌 */
function resumeLixingUse(
    state: GameState,
    userId: string,
    cardId: string,
    cardIdx: number,
    targetIndices: number[],
    extra: Record<string, unknown>,
): void {
    const user = state.generals.find(g => g.playerId === userId)
    if (!user) return
    const idx = cardIdx >= 0 && user.hand[cardIdx]?.id === cardId
        ? cardIdx
        : user.hand.findIndex(c => c.id === cardId)
    const card = idx >= 0 ? user.hand[idx] : undefined
    if (!card) {
        addLog(state, `【厉行】这张牌已不在【${getGeneralName(user)}】的手牌里`)
        return
    }
    const targets = targetIndices.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    // 目标被全部取消时，这张牌已经用不出去：按「此牌无效」处理，直接进弃牌堆
    if (targets.length === 0) {
        user.hand.splice(idx, 1)
        state.discard.push(card)
        addLog(state, `【厉行】取消此牌的全部目标，${card.name} 置入弃牌堆`)
        return
    }
    deps.dispatchCardUse(state, user, card, idx, targets, { ...extra, __lixingResume: true })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIXING, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    const cardId = String(ctx.lixingCardId ?? '')
    const userIdx = Number(ctx.lixingUserIndex ?? -1)
    const user = state.generals[userIdx]
    const cardIdx = Number(ctx.lixingCardIdx ?? -1)
    const all = (ctx.lixingTargetIndices as number[]) ?? []
    const voided = (ctx.lixingVoidIndices as number[]) ?? []
    const extra = (ctx.lixingResumeExtra as Record<string, unknown>) ?? {}
    if (!cardId || !user) return
    if (String(data.action ?? '') === 'decline') {
        resumeLixingUse(state, user.playerId, cardId, cardIdx, all, extra)
        return
    }
    const kept = all.filter(i => !voided.includes(i))
    addLog(state, `【${getGeneralName(general)}】【厉行】取消${voided.map(i => `【${getGeneralName(state.generals[i])}】`).join('')}成为此牌目标的结算`)
    resumeLixingUse(state, user.playerId, cardId, cardIdx, kept, extra)
}) as ResponseHandler)

// ── 贪生：有人跳过摸牌阶段后，于禁与其各摸一张 ─────────────
export function maybeTansheng(state: GameState, skipper: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner === skipper) continue
        if (!hasSkill(owner, TANSHENG)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: TANSHENG, skillName: '贪生',
                description: `【${getGeneralName(skipper)}】跳过了摸牌阶段：你与其各摸一张牌`,
                options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
                tanshengSkipperIndex: indexOfGeneral(state, skipper),
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【贪生】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TANSHENG, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const skipper = state.generals[Number(ctx.tanshengSkipperIndex ?? -1)]
    const mine = drawForGeneral(state, general, 1)
    general.hand.push(...mine)
    let otherCount = 0
    if (skipper?.alive) {
        const theirs = drawForGeneral(state, skipper, 1)
        skipper.hand.push(...theirs)
        otherCount = theirs.length
    }
    addLog(state, `【${getGeneralName(general)}】【贪生】自己摸${mine.length}张牌${skipper?.alive ? `，【${getGeneralName(skipper)}】摸${otherCount}张牌` : ''}`)
}) as ResponseHandler)

/** 这些牌属于「判定区同色」的判据，导出给检查用 */
export function lixingAppliesTo(target: GeneralInstance, card: Card): boolean {
    return judgeZoneHasSameColor(target, card)
}
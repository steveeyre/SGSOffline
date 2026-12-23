/**
 * 技能实现：界孙鲁班。
 *
 * 谮毁（出牌阶段，当你使用【杀】或黑色普通锦囊牌指定唯一目标时）：
 *   可令另一名角色选择：1.交给你一张牌，然后代替你成为此牌的使用者；
 *   2.也成为此牌的目标（然后此技能本回合失效）。
 * 骄矜（当你成为男性角色使用【杀】或普通锦囊牌的目标后）：
 *   可弃置一张装备牌，令此牌对你无效并获得此牌。
 *
 * 两个技能都走 `card-use-intercept`：在牌离开手牌、进入结算之前接管，
 * 处理完询问后带 `__sunlubanJie...Resume` 重新进入 `dispatchCardUse`。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, SkillType, TrickType,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerCardUsedHook } from './card-used-hooks'
import { registerSkillResponse as _rs } from '../skill-registry'
import {
    detachCardFromHandOrEquip, equipCardsOf, findCardAnywhere, hasSkill, indexOfGeneral, virtualCardRegistry,
} from './base'
import { askChooseTarget, removeCardFromHandOrEquip } from './damage'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { askPickCard } from './skill-primitives'

void _rs

export interface SunlubanJieSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
}

let deps: SunlubanJieSkillDeps
export function initSunlubanJieSkills(d: SunlubanJieSkillDeps): void {
    deps = d
}

export const ZENGLING = 'sunluban_jie_zengling'
export const JIAOJIN = 'sunluban_jie_jiaojin'
const ZENGLING_TARGET = 'sunluban_jie_zengling_target'
const ZENGLING_CHOICE = 'sunluban_jie_zengling_choice'
const ZENGLING_GIVE = 'sunluban_jie_zengling_give'
const JIAOJIN_ASK = 'sunluban_jie_jiaojin'
const JIAOJIN_PICK = 'sunluban_jie_jiaojin_pick'

function isZenglingCard(card: Card): boolean {
    if (isSlashLikeCard(card)) return true
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return false
    return card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
}

function isJiaojinCard(card: Card): boolean {
    if (isSlashLikeCard(card)) return true
    return card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
}

function locateCard(state: GameState, user: GeneralInstance, cardId: string): { card?: Card; handIdx: number } {
    const handIdx = user.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) return { card: user.hand[handIdx], handIdx }
    const discarded = state.discard.find(c => c.id === cardId)
    if (discarded) return { card: discarded, handIdx: -1 }
    const vc = virtualCardRegistry.get(cardId) ?? findCardAnywhere(state, cardId)
    if (vc) return { card: vc, handIdx: -1 }
    return { handIdx: -1 }
}

function resumeDispatch(
    state: GameState,
    user: GeneralInstance,
    cardId: string,
    targetIdxs: number[],
    extra: Record<string, unknown>,
    flag: string,
): void {
    const found = locateCard(state, user, cardId)
    if (!found.card) return
    const targets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    const outcome = deps.dispatchCardUse(state, user, found.card, found.handIdx, targets, {
        ...extra,
        [flag]: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(user)}】重放${cardFullName(found.card)}未成立：${outcome.error}`)
}

/** 供 骄矜 结算后从弃牌堆获得此牌 */
export function sunlubanJieJiaojinOnUsed(state: GameState, card: Card): boolean {
    const idx = card.sunlubanJieJiaojinOwner
    if (idx === undefined) return false
    const owner = state.generals[idx]
    if (!owner) return false
    const at = state.discard.findIndex(c => c.id === card.id)
    if (at < 0) return false
    const gained = state.discard.splice(at, 1)[0]
    owner.hand.push(gained)
    addLog(state, `【${getGeneralName(owner)}】【骄矜】获得${cardFullName(gained)}`)
    card.sunlubanJieJiaojinOwner = undefined
    return true
}

registerCardUsedHook((state, _user, card) => {
    sunlubanJieJiaojinOnUsed(state, card)
})

// ── 谮毁 ─────────────────────────────────────────────────────
registerCardUseInterceptHook((state, general, card, _cardIdx, targets, extra) => {
    if (extra?.__sunlubanJieZenglingResume) return false
    if (!hasSkill(general, ZENGLING)) return false
    if (state.turnPhase !== 'action' || state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (general.sunlubanJieZenglingInvalidTurn === state.turnSerial) return false
    if (targets.length !== 1) return false
    if (!isZenglingCard(card)) return false
    const ownerIdx = indexOfGeneral(state, general)
    const targetIdx = indexOfGeneral(state, targets[0])
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownerIdx && i !== targetIdx)
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    askChooseTarget(state, general, ZENGLING_TARGET, '谮毁',
        '选择另一名角色：其可交给你一张牌并代替你成为此牌的使用者，或也成为此牌的目标',
        candidates, {
            sunluban_jie_zengling_ownerIndex: ownerIdx,
            sunluban_jie_zengling_targetIndices: [targetIdx],
            sunluban_jie_zengling_cardId: card.id,
            sunluban_jie_zengling_extra: extra ?? {},
        })
    addLog(state, `【${getGeneralName(general)}】可发动【谮毁】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZENGLING_TARGET, ((state, _general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZENGLING)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.sunluban_jie_zengling_ownerIndex ?? -1]
    const targetIdxs = ctx.sunluban_jie_zengling_targetIndices ?? []
    const cardId = ctx.sunluban_jie_zengling_cardId ?? ''
    const extra = ctx.sunluban_jie_zengling_extra ?? {}
    if (!owner?.alive) return
    const action = String(data.action ?? '')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (action === 'decline' || action === 'cancel' || idx === undefined || !candidates.includes(idx)) {
        resumeDispatch(state, owner, cardId, targetIdxs, extra, '__sunlubanJieZenglingResume')
        return
    }
    const chooser = state.generals[idx]
    if (!chooser?.alive) return
    const options: { action: string; label: string }[] = []
    if (chooser.hand.length > 0 || equipCardsOf(chooser).length > 0) {
        options.push({ action: 'give', label: '交给界孙鲁班一张牌，然后代替其成为此牌的使用者' })
    }
    options.push({ action: 'join', label: '也成为此牌的目标（谮毁本回合失效）' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: ZENGLING_CHOICE, skillName: '谮毁',
            description: '请选择一项：1.交给界孙鲁班一张牌，然后代替其成为此牌的使用者；2.也成为此牌的目标',
            options,
            sunluban_jie_zengling_ownerIndex: ctx.sunluban_jie_zengling_ownerIndex,
            sunluban_jie_zengling_chooserIndex: idx,
            sunluban_jie_zengling_targetIndices: targetIdxs,
            sunluban_jie_zengling_cardId: cardId,
            sunluban_jie_zengling_extra: extra,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZENGLING_CHOICE, ((state, _general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZENGLING)
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunluban_jie_zengling_ownerIndex ?? -1
    const chooserIdx = ctx.sunluban_jie_zengling_chooserIndex ?? -1
    const owner = state.generals[ownerIdx]
    const chooser = state.generals[chooserIdx]
    const targetIdxs = ctx.sunluban_jie_zengling_targetIndices ?? []
    const cardId = ctx.sunluban_jie_zengling_cardId ?? ''
    const extra = ctx.sunluban_jie_zengling_extra ?? {}
    if (!owner?.alive || !chooser?.alive) return
    const action = String(data.action ?? '')
    if (action === 'give') {
        const asked = pushPickOwnCardAsk(state, chooser, {
            skillId: ZENGLING_GIVE,
            skillName: '谮毁',
            description: '交给界孙鲁班一张牌，然后代替其成为此牌的使用者',
            count: 1,
            allowEquip: true,
            extraContext: {
                sunluban_jie_zengling_ownerIndex: ownerIdx,
                sunluban_jie_zengling_chooserIndex: chooserIdx,
                sunluban_jie_zengling_targetIndices: targetIdxs,
                sunluban_jie_zengling_cardId: cardId,
                sunluban_jie_zengling_extra: extra,
            },
        })
        if (asked) return
        // 无牌可交时退化为选项2
    }
    // 选项2：也成为目标，本回合此技能失效
    owner.sunlubanJieZenglingInvalidTurn = state.turnSerial
    const nextTargets = [...new Set([...targetIdxs, chooserIdx])]
    addLog(state, `【${getGeneralName(chooser)}】选择也成为${cardFullName(locateCard(state, owner, cardId).card ?? ({ name: BasicCardName.ATTACK } as Card))}的目标`)
    const extraTargetCard = locateCard(state, owner, cardId).card
    if (extraTargetCard) {
        extraTargetCard.sunlubanJieExtraTarget = true
        // 谮毁追加的目标不受原使用者攻击范围/距离限制
        extraTargetCard.noRange = true
    }
    resumeDispatch(state, owner, cardId, nextTargets, extra, '__sunlubanJieZenglingResume')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZENGLING_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZENGLING)
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunluban_jie_zengling_ownerIndex ?? -1
    const chooserIdx = ctx.sunluban_jie_zengling_chooserIndex ?? -1
    const owner = state.generals[ownerIdx]
    const chooser = state.generals[chooserIdx]
    if (!owner?.alive || !chooser?.alive) return
    const targetIdxs = ctx.sunluban_jie_zengling_targetIndices ?? []
    const cardId = ctx.sunluban_jie_zengling_cardId ?? ''
    const extra = ctx.sunluban_jie_zengling_extra ?? {}
    const detached = detachCardFromHandOrEquip(state, chooser, picked.ids[0])
    if (detached && typeof detached === 'object' && 'error' in detached) return { error: detached.error }
    owner.hand.push(detached as Card)
    addLog(state, `【${getGeneralName(chooser)}】【谮毁】交给【${getGeneralName(owner)}】${cardFullName(detached as Card)}`)
    // 原牌从界孙鲁班手里交给选择者，由其代替成为使用者
    const original = locateCard(state, owner, cardId)
    if (!original.card) return
    if (original.handIdx >= 0) {
        owner.hand.splice(original.handIdx, 1)
        chooser.hand.push(original.card)
        // 原使用者已经过合法性校验；代替成为使用者不因距离/范围不足而使此牌作废
        original.card.noRange = true
        const newIdx = chooser.hand.findIndex(c => c.id === original.card!.id)
        const targets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
        deps.dispatchCardUse(state, chooser, original.card, newIdx, targets, {
            ...extra,
            __sunlubanJieZenglingResume: true,
        })
    } else {
        resumeDispatch(state, chooser, cardId, targetIdxs, extra, '__sunlubanJieZenglingResume')
    }
}) as ResponseHandler)

// ── 骄矜 ─────────────────────────────────────────────────────
registerCardUseInterceptHook((state, general, card, _cardIdx, targets, extra) => {
    if (extra?.__sunlubanJieJiaojinResume) return false
    if (getGeneralById(general.generalId)?.gender !== 'male') return false
    if (!isJiaojinCard(card)) return false
    const owner = targets.find(t => t?.alive && hasSkill(t, JIAOJIN) && t !== general)
    if (!owner) return false
    if (equipCardsOf(owner).length === 0) return false
    const ownerIdx = indexOfGeneral(state, owner)
    const userIdx = indexOfGeneral(state, general)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: JIAOJIN_ASK, skillName: '骄矜',
            description: `【${getGeneralName(general)}】对你使用${cardFullName(card)}：可弃置一张装备牌，令此牌对你无效并获得此牌`,
            options: [
                { action: 'confirm', label: '发动（弃置一张装备牌，令此牌对你无效并获得此牌）' },
                { action: 'decline', label: '不发动' },
            ],
            sunluban_jie_jiaojin_ownerIndex: ownerIdx,
            sunluban_jie_jiaojin_userIndex: userIdx,
            sunluban_jie_jiaojin_cardId: card.id,
            sunluban_jie_jiaojin_targetIndices: targets.map(t => indexOfGeneral(state, t)),
            sunluban_jie_jiaojin_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【骄矜】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIAOJIN_ASK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIAOJIN)
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunluban_jie_jiaojin_ownerIndex ?? -1
    const userIdx = ctx.sunluban_jie_jiaojin_userIndex ?? -1
    const owner = state.generals[ownerIdx]
    const user = state.generals[userIdx]
    if (!owner?.alive || !user?.alive) return
    const targetIdxs = ctx.sunluban_jie_jiaojin_targetIndices ?? []
    const cardId = ctx.sunluban_jie_jiaojin_cardId ?? ''
    const extra = ctx.sunluban_jie_jiaojin_extra ?? {}
    if (String(data.action ?? '') !== 'confirm') {
        resumeDispatch(state, user, cardId, targetIdxs, extra, '__sunlubanJieJiaojinResume')
        return
    }
    const pool = equipCardsOf(owner).map(c => c.id)
    if (pool.length === 0) {
        resumeDispatch(state, user, cardId, targetIdxs, extra, '__sunlubanJieJiaojinResume')
        return
    }
    askPickCard(state, general, JIAOJIN_PICK, '骄矜',
        '弃置一张装备牌，令此牌对你无效并获得此牌', {
            count: 1, mode: 'discard',
            candidateCardIds: pool,
            extra: {
                allowEquip: true, mandatory: true,
                sunluban_jie_jiaojin_ownerIndex: ownerIdx,
                sunluban_jie_jiaojin_userIndex: userIdx,
                sunluban_jie_jiaojin_cardId: cardId,
                sunluban_jie_jiaojin_targetIndices: targetIdxs,
                sunluban_jie_jiaojin_extra: extra,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, JIAOJIN_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIAOJIN)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== 1) return { error: '请选择一张装备牌' }
    const pick = ids[0]
    if (!equipCardsOf(general).some(c => c.id === pick)) return { error: '只能弃置自己装备区的牌' }
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunluban_jie_jiaojin_ownerIndex ?? -1
    const userIdx = ctx.sunluban_jie_jiaojin_userIndex ?? -1
    const owner = state.generals[ownerIdx]
    const user = state.generals[userIdx]
    if (!owner?.alive || !user?.alive) return
    const targetIdxs = ctx.sunluban_jie_jiaojin_targetIndices ?? []
    const cardId = ctx.sunluban_jie_jiaojin_cardId ?? ''
    const extra = ctx.sunluban_jie_jiaojin_extra ?? {}
    const removed = removeCardFromHandOrEquip(state, owner, pick)
    if (removed && typeof removed === 'object' && 'error' in removed) return { error: removed.error }
    addLog(state, `【${getGeneralName(owner)}】【骄矜】弃置${cardFullName(removed as Card)}，令此牌对自己无效`)
    const remaining = targetIdxs.filter(i => i !== ownerIdx)
    const located = locateCard(state, user, cardId)
    if (!located.card) return
    if (remaining.length === 0) {
        // 唯一目标：此牌不结算，直接从使用者处转移到界孙鲁班手里
        let gained = located.card
        if (located.handIdx >= 0) {
            user.hand.splice(located.handIdx, 1)
        } else {
            const at = state.discard.findIndex(c => c.id === cardId)
            if (at >= 0) state.discard.splice(at, 1)
        }
        if (gained.virtual) gained = { ...gained, virtual: false }
        owner.hand.push(gained)
        user.cardsUsedThisTurn = (user.cardsUsedThisTurn ?? 0) + 1
        if (isSlashLikeCard(gained)) state.attackUsedThisTurn = (state.attackUsedThisTurn ?? 0) + 1
        addLog(state, `【${getGeneralName(owner)}】【骄矜】此牌对其无效，${getGeneralName(owner)}获得${cardFullName(gained)}`)
        return
    }
    if (located.handIdx >= 0) located.card.sunlubanJieJiaojinOwner = ownerIdx
    else located.card.sunlubanJieJiaojinOwner = ownerIdx
    resumeDispatch(state, user, cardId, remaining, extra, '__sunlubanJieJiaojinResume')
}) as ResponseHandler)

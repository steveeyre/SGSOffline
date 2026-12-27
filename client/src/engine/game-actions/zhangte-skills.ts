/**
 * 技能实现：张特（诳城 / 量资 / 缮垣）。
 *
 * 诳城：受到其他角色对你造成的伤害时，走 `registerDamageInterceptHook` 拦截；
 *   令其观看你若干张手牌并二选一：获得其中一张并防止此伤害（本阶段不能再对你发动），
 *   或交给你一张与这些牌类别均不同的牌（伤害照常结算）。
 * 量资：出牌阶段限一次，弃置一张手牌，随机获得此牌类别外的牌各一张（从牌堆随机取）。
 * 缮垣：按手牌中最多类别分别生效：
 *   锦囊最多 → 使用非伤害牌指定唯一目标后，可对其造成 1 点伤害；
 *   装备最多 → 使用基本/普通锦囊牌可指定攻击范围内所有角色为目标（结算侧接入 legal-actions / card-play）；
 *   基本最多 → 可将两张手牌当【顺手牵羊】使用，每回合每种花色限一次。
 */
import {
    Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, zhangteHasMostCategory } from '../game-state'
import { getGeneralName } from '../generals'
import { currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, askSkill, dealDamage } from './damage'
import { askPickCard } from './skill-primitives'
import { registerDamageInterceptHook } from './damage-hook-registry'
import { registerCardUsedHook } from './card-used-hooks'
import { engineDeps, isDamageCard } from './generals-shared'
import { cardLegalTargets } from '../legal-actions'
import { ensureDeck } from '../deck'
import { randomInt } from '../rng'

export const ZHANGTE_KUANGCHENG = 'zhangte_kuangcheng'
export const ZHANGTE_LIANGZI = 'zhangte_liangzi'
export const ZHANGTE_SHANYUAN = 'zhangte_shanyuan'

// 子询问使用同一前缀，便于 context 统一收窄
const KUANGCHENG_GAIN = 'zhangte_kuangcheng_gain'
const KUANGCHENG_GIVE = 'zhangte_kuangcheng_give'

type DamageOptsLike = Record<string, unknown>

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

function mostCat(general: GeneralInstance, cat: CardCategory): boolean {
    return zhangteHasMostCategory(general, cat)
}

function kuangchengSourceBlocked(state: GameState, owner: GeneralInstance, sourceIdx: number): boolean {
    return owner.zhangteKuangchengPhaseKey === currentPhaseKey(state)
        && (owner.zhangteKuangchengBlockedIndices ?? []).includes(sourceIdx)
}

function addKuangchengBlock(state: GameState, owner: GeneralInstance, sourceIdx: number): void {
    const key = currentPhaseKey(state)
    if (owner.zhangteKuangchengPhaseKey !== key) {
        owner.zhangteKuangchengPhaseKey = key
        owner.zhangteKuangchengBlockedIndices = []
    }
    const list = owner.zhangteKuangchengBlockedIndices ?? []
    if (!list.includes(sourceIdx)) owner.zhangteKuangchengBlockedIndices = [...list, sourceIdx]
}

// ── 诳城：伤害拦截 ──
registerDamageInterceptHook(({ state, attacker, target, amount, damageCardId, resumeOpts }) => {
    if (amount <= 0) return false
    if ((resumeOpts as DamageOptsLike | undefined)?.skipKuangcheng) return false
    if (!hasSkill(target, ZHANGTE_KUANGCHENG)) return false
    if (!attacker || attacker === target || !attacker.alive) return false
    if (target.hand.length === 0) return false
    const sourceIdx = indexOfGeneral(state, attacker)
    if (sourceIdx < 0 || kuangchengSourceBlocked(state, target, sourceIdx)) return false
    const ownerIdx = indexOfGeneral(state, target)
    askSkill(
        state, target, ZHANGTE_KUANGCHENG, '诳城',
        `【${getGeneralName(attacker)}】将对你造成 ${amount} 点伤害：是否发动【诳城】？`,
        {
            options: [
                { action: 'confirm', label: '发动：令其观看若干手牌并选择一项' },
                { action: 'decline', label: '不发动' },
            ],
            zhangte_kuangcheng_stage: 'owner_confirm',
            zhangte_kuangcheng_owner: ownerIdx,
            zhangte_kuangcheng_source: sourceIdx,
            zhangte_kuangcheng_cardId: damageCardId,
            zhangte_kuangcheng_count: amount,
            zhangte_kuangcheng_opts: resumeOpts,
        },
    )
    addLog(state, `【${getGeneralName(target)}】可发动【诳城】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGTE_KUANGCHENG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.zhangte_kuangcheng_stage === 'source_choice') {
        const owner = state.generals[ctx.zhangte_kuangcheng_owner ?? -1]
        const source = state.generals[ctx.zhangte_kuangcheng_source ?? -1]
        const amount = ctx.zhangte_kuangcheng_count ?? 1
        const cardId = ctx.zhangte_kuangcheng_cardId
        const opts = (ctx.zhangte_kuangcheng_opts ?? {}) as DamageOptsLike
        const action = String(data.action ?? '')
        state.pendingResponseQueue.shift()
        if (!owner?.alive || !source?.alive) {
            if (owner?.alive && source) {
                dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
            }
            return
        }
        const shownIds = ctx.zhangte_kuangcheng_shownIds ?? []
        const shown = shownIds
            .map(id => owner.hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
        if (shown.length === 0) {
            dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
            return
        }
        if (action === 'gain') {
            askPickCard(state, source, KUANGCHENG_GAIN, '诳城', '选择获得展示牌中的一张，防止此伤害', {
                count: 1,
                mode: 'gain',
                candidateCardIds: shown.map(c => c.id),
                extra: {
                    minCount: 1,
                    exactCount: true,
                    mandatory: true,
                    zhangte_kuangcheng_owner: ctx.zhangte_kuangcheng_owner,
                    zhangte_kuangcheng_source: ctx.zhangte_kuangcheng_source,
                    zhangte_kuangcheng_count: amount,
                    zhangte_kuangcheng_cardId: cardId,
                    zhangte_kuangcheng_opts: opts,
                    zhangte_kuangcheng_shownIds: shown.map(c => c.id),
                    zhangte_kuangcheng_shownCats: ctx.zhangte_kuangcheng_shownCats,
                    watchHandCards: shown.map(c => ({ ...c })),
                    watchHandOwnerIndex: ctx.zhangte_kuangcheng_owner,
                },
            })
            return
        }
        if (action === 'give') {
            const shownCats = new Set(ctx.zhangte_kuangcheng_shownCats ?? [])
            const candidates = source.hand
                .filter(c => !shownCats.has(String(c.category)))
                .map(c => c.id)
            if (candidates.length === 0) {
                dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
                return
            }
            askPickCard(state, source, KUANGCHENG_GIVE, '诳城', '交给张特一张与展示牌类别均不同的牌', {
                count: 1,
                mode: 'give',
                candidateCardIds: candidates,
                extra: {
                    minCount: 1,
                    exactCount: true,
                    mandatory: true,
                    zhangte_kuangcheng_owner: ctx.zhangte_kuangcheng_owner,
                    zhangte_kuangcheng_source: ctx.zhangte_kuangcheng_source,
                    zhangte_kuangcheng_count: amount,
                    zhangte_kuangcheng_cardId: cardId,
                    zhangte_kuangcheng_opts: opts,
                    zhangte_kuangcheng_shownIds: shown.map(c => c.id),
                    zhangte_kuangcheng_shownCats: ctx.zhangte_kuangcheng_shownCats,
                },
            })
            return
        }
        dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
        return
    }

    // 张特确认是否发动诳城
    const ownerIdx = ctx.zhangte_kuangcheng_owner ?? indexOfGeneral(state, general)
    const sourceIdx = ctx.zhangte_kuangcheng_source ?? -1
    const amount = ctx.zhangte_kuangcheng_count ?? 1
    const cardId = ctx.zhangte_kuangcheng_cardId
    const opts = (ctx.zhangte_kuangcheng_opts ?? {}) as DamageOptsLike
    const owner = state.generals[ownerIdx] ?? general
    const source = state.generals[sourceIdx]
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    const resume = () => {
        if (owner?.alive && source?.alive) {
            dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
        }
    }
    if (action !== 'confirm' || !owner?.alive || !source?.alive || owner.hand.length === 0) {
        addLog(state, `【${getGeneralName(owner ?? general)}】放弃发动【诳城】`)
        resume()
        return
    }
    askPickCard(state, owner, ZHANGTE_KUANGCHENG, '诳城', '选择若干张手牌展示给伤害来源', {
        count: owner.hand.length,
        mode: 'show',
        candidateCardIds: owner.hand.map(c => c.id),
        extra: {
            minCount: 1,
            maxCount: owner.hand.length,
            mandatory: true,
            zhangte_kuangcheng_owner: ownerIdx,
            zhangte_kuangcheng_source: sourceIdx,
            zhangte_kuangcheng_count: amount,
            zhangte_kuangcheng_cardId: cardId,
            zhangte_kuangcheng_opts: opts,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHANGTE_KUANGCHENG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    const shown = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (shown.length === 0 || shown.length !== ids.length) return { error: '请选择至少一张手牌' }
    if (new Set(ids).size !== ids.length) return { error: '选择的牌不能重复' }
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.zhangte_kuangcheng_owner ?? indexOfGeneral(state, general)
    const sourceIdx = ctx.zhangte_kuangcheng_source ?? -1
    const owner = state.generals[ownerIdx]
    const source = state.generals[sourceIdx]
    const amount = ctx.zhangte_kuangcheng_count ?? 1
    const cardId = ctx.zhangte_kuangcheng_cardId
    const opts = (ctx.zhangte_kuangcheng_opts ?? {}) as DamageOptsLike
    if (!owner?.alive || !source?.alive) {
        if (owner?.alive && source) dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
        return
    }
    const cats = [...new Set(shown.map(c => String(c.category)))]
    const shownIds = shown.map(c => c.id)
    const allowedGive = source.hand.filter(c => !cats.includes(String(c.category)))
    addLog(state, `【${getGeneralName(owner)}】发动【诳城】，展示${shown.map(cardFullName).join('、')}`)
    const options: Array<Record<string, unknown>> = [
        { action: 'gain', label: '获得其中一张牌，防止此伤害' },
    ]
    if (allowedGive.length > 0) {
        options.push({ action: 'give', label: '交给张特一张与这些牌类别均不同的牌' })
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: sourceIdx,
        context: {
            skillId: ZHANGTE_KUANGCHENG,
            skillName: '诳城',
            description: `【${getGeneralName(owner)}】展示了${shown.map(cardFullName).join('、')}，请选择一项`,
            options,
            zhangte_kuangcheng_stage: 'source_choice',
            zhangte_kuangcheng_owner: ownerIdx,
            zhangte_kuangcheng_source: sourceIdx,
            zhangte_kuangcheng_count: amount,
            zhangte_kuangcheng_cardId: cardId,
            zhangte_kuangcheng_opts: opts,
            zhangte_kuangcheng_shownIds: shownIds,
            zhangte_kuangcheng_shownCats: cats,
            watchHandCards: shown.map(c => ({ ...c })),
            watchHandOwnerIndex: ownerIdx,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, KUANGCHENG_GAIN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张牌' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.zhangte_kuangcheng_owner ?? -1]
    const source = state.generals[ctx.zhangte_kuangcheng_source ?? -1] ?? general
    const shownIds = ctx.zhangte_kuangcheng_shownIds ?? []
    if (!owner?.alive || !source?.alive) return
    if (!shownIds.includes(ids[0])) return { error: '只能获得展示牌中的一张' }
    const card = owner.hand.find(c => c.id === ids[0])
    if (card) {
        owner.hand.splice(owner.hand.findIndex(c => c.id === card.id), 1)
        source.hand.push(card)
        addLog(state, `【${getGeneralName(source)}】【诳城】获得【${getGeneralName(owner)}】的${cardFullName(card)}，防止了此伤害`)
    }
    addKuangchengBlock(state, owner, indexOfGeneral(state, source))
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, KUANGCHENG_GIVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张牌' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.zhangte_kuangcheng_owner ?? -1]
    const source = state.generals[ctx.zhangte_kuangcheng_source ?? -1] ?? general
    const amount = ctx.zhangte_kuangcheng_count ?? 1
    const cardId = ctx.zhangte_kuangcheng_cardId
    const opts = (ctx.zhangte_kuangcheng_opts ?? {}) as DamageOptsLike
    if (!owner?.alive || !source?.alive) return
    const shownCats = new Set(ctx.zhangte_kuangcheng_shownCats ?? [])
    const card = source.hand.find(c => c.id === ids[0])
    if (!card || shownCats.has(String(card.category))) return { error: '只能选择与展示牌类别均不同的牌' }
    source.hand.splice(source.hand.findIndex(c => c.id === card.id), 1)
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(source)}】【诳城】交给【${getGeneralName(owner)}】${cardFullName(card)}`)
    dealDamage(state, source, owner, amount, cardId, { ...opts, skipKuangcheng: true } as any)
}) as ResponseHandler)

// ── 量资：出牌阶段限一次，弃一张牌，随机获得类别外的牌各一张 ──
registerSkillHandler(ZHANGTE_LIANGZI, (state, general) => {
    if (!hasSkill(general, ZHANGTE_LIANGZI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.zhangteLiangziPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【量资】' }
    if (general.hand.length === 0) return { error: '没有手牌可以弃置' }
    askPickCard(state, general, ZHANGTE_LIANGZI, '量资', '弃置一张手牌，随机获得此牌类别外的牌各一张', {
        count: 1,
        mode: 'discard',
        candidateCardIds: general.hand.map(c => c.id),
        extra: {
            minCount: 1,
            exactCount: true,
            mandatory: true,
            zhangte_liangzi_phaseKey: currentPhaseKey(state),
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHANGTE_LIANGZI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return { error: '请选择一张手牌' }
    if (general.zhangteLiangziPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【量资】' }
    state.pendingResponseQueue.shift()
    general.hand.splice(general.hand.findIndex(c => c.id === card.id), 1)
    discardCardsOf(state, general, [card])
    general.zhangteLiangziPhaseKey = String(ctx.zhangte_liangzi_phaseKey ?? currentPhaseKey(state))
    addLog(state, `【${getGeneralName(general)}】发动【量资】，弃置${cardFullName(card)}`)
    ensureDeck(state)
    const categories = [CardCategory.BASIC, CardCategory.TRICK, CardCategory.EQUIPMENT]
    for (const cat of categories) {
        if (cat === card.category) continue
        const candidates = state.deck
            .map((c, i) => ({ c, i }))
            .filter(x => x.c.category === cat)
        if (candidates.length === 0) continue
        const pick = candidates[randomInt(candidates.length)]
        state.deck.splice(pick.i, 1)
        general.hand.push(pick.c)
        addLog(state, `【${getGeneralName(general)}】【量资】随机获得${cardFullName(pick.c)}`)
    }
}) as ResponseHandler)

// ── 缮垣：基本牌最多，两张手牌当【顺手牵羊】使用 ──
registerSkillHandler(ZHANGTE_SHANYUAN, (state, general) => {
    if (!hasSkill(general, ZHANGTE_SHANYUAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (!mostCat(general, CardCategory.BASIC)) return { error: '手牌中基本牌须为最多' }
    const turn = state.turnSerial ?? 0
    if (general.zhangteShanyuanSuitTurn !== turn) {
        general.zhangteShanyuanSuitTurn = turn
        general.zhangteShanyuanUsedSuits = []
    }
    const used = new Set(general.zhangteShanyuanUsedSuits ?? [])
    const candidates = general.hand.filter(c => !used.has(String(c.suit)))
    if (candidates.length < 2) return { error: '没有足够的手牌（两牌花色不能是本回合此前发动过的花色）' }
    askPickCard(state, general, ZHANGTE_SHANYUAN, '缮垣', '选择两张手牌当【顺手牵羊】使用', {
        count: 2,
        mode: 'recast',
        candidateCardIds: candidates.map(c => c.id),
        extra: {
            minCount: 2,
            exactCount: true,
            mandatory: true,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHANGTE_SHANYUAN, ((state, general, pending, data) => {
    const ids = readIds(data)
    if (ids.length !== 2) return { error: '请选择两张手牌' }
    const cards: Card[] = []
    for (const id of ids) {
        const c = general.hand.find(x => x.id === id)
        if (!c) return { error: '请选择两张手牌' }
        cards.push(c)
    }
    const used = new Set(general.zhangteShanyuanUsedSuits ?? [])
    if (cards.some(c => used.has(String(c.suit)))) return { error: '不能使用本回合此前发动过【缮垣】的花色' }
    const fake: Card = {
        id: `zhangte_shanyuan_${state.log.length}`,
        suit: cards[0].suit,
        value: cards[0].value,
        category: CardCategory.TRICK,
        name: TrickCardName.STEAL,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    const targets = cardLegalTargets(state, general, fake)
    if (targets.length === 0) return { error: '距离 1 以内没有可获得牌的角色' }
    state.pendingResponseQueue.shift()
    const extra = {
        zhangte_shanyuan_cardIds: ids,
        zhangte_shanyuan_suit: cards[0].suit,
        zhangte_shanyuan_value: cards[0].value,
    }
    askChooseTarget(
        state, general, ZHANGTE_SHANYUAN, '缮垣',
        `将${cardFullName(cards[0])}、${cardFullName(cards[1])}当【顺手牵羊】使用，选择目标`,
        targets, extra,
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHANGTE_SHANYUAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (tIdx === undefined) return { error: '请选择一名目标' }
    const target = state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名存活角色' }
    const ids = ctx.zhangte_shanyuan_cardIds ?? []
    const cards = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (cards.length !== 2) return { error: '转化牌已不存在' }
    const suit = (ctx.zhangte_shanyuan_suit ?? cards[0].suit) as CardSuit
    const value = ctx.zhangte_shanyuan_value ?? cards[0].value
    const fake: Card = {
        id: `zhangte_shanyuan_${state.log.length}`,
        suit, value,
        category: CardCategory.TRICK,
        name: TrickCardName.STEAL,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    if (!cardLegalTargets(state, general, fake).includes(tIdx)) return { error: '该角色不是【顺手牵羊】的合法目标' }
    const used = (general.zhangteShanyuanSuitTurn === (state.turnSerial ?? 0))
        ? [...(general.zhangteShanyuanUsedSuits ?? [])]
        : []
    if (used.includes(String(suit))) return { error: '不能使用本回合此前发动过【缮垣】的花色' }
    state.pendingResponseQueue.shift()
    general.hand.splice(general.hand.findIndex(c => c.id === cards[0].id), 1)
    general.hand.splice(general.hand.findIndex(c => c.id === cards[1].id), 1)
    general.zhangteShanyuanSuitTurn = state.turnSerial ?? 0
    general.zhangteShanyuanUsedSuits = [...used, String(suit)]
    addLog(state, `【${getGeneralName(general)}】发动【缮垣】，将${cardFullName(cards[0])}、${cardFullName(cards[1])}当【顺手牵羊】使用`)
    engineDeps().executeVirtualTrick(state, general, TrickCardName.STEAL, suit, value, [tIdx], false)
    discardCardsOf(state, general, cards)
}) as ResponseHandler)

// ── 缮垣：锦囊牌最多，使用非伤害牌指定唯一目标后造成 1 点伤害 ──
registerCardUsedHook((state, user, card, targets) => {
    if (!user.alive || !hasSkill(user, ZHANGTE_SHANYUAN)) return
    if (isDamageCard(card)) return
    if (!targets || targets.length !== 1) return
    const target = targets[0]
    if (!target?.alive || target === user) return
    if (!mostCat(user, CardCategory.TRICK)) return
    const ownerIdx = indexOfGeneral(state, user)
    const targetIdx = indexOfGeneral(state, target)
    askSkill(
        state, user, ZHANGTE_SHANYUAN, '缮垣',
        `手牌中锦囊牌最多：是否对【${getGeneralName(target)}】造成 1 点伤害？`,
        {
            options: [
                { action: 'yes', label: '发动：对其造成1点伤害' },
                { action: 'decline', label: '不发动' },
            ],
            zhangte_shanyuan_damage_owner: ownerIdx,
            zhangte_shanyuan_damage_target: targetIdx,
        },
    )
    addLog(state, `【${getGeneralName(user)}】可发动【缮垣】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGTE_SHANYUAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yes') return
    const owner = state.generals[ctx.zhangte_shanyuan_damage_owner ?? indexOfGeneral(state, general)]
    const target = state.generals[ctx.zhangte_shanyuan_damage_target ?? -1]
    if (!owner?.alive || !target?.alive) return
    if (!mostCat(owner, CardCategory.TRICK)) return
    addLog(state, `【${getGeneralName(owner)}】发动【缮垣】，对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, owner, target, 1)
}) as ResponseHandler)
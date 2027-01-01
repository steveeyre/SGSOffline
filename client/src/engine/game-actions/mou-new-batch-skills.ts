/**
 * 乱斗池 · 谋许攸 / 谋董昭 / 郭图 / 逄纪 / 谋田丰。
 * 技能文本以 generals.ts 为准。
 */
import {
    Card, CardCategory, CardSuit, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    applyFieldMove, currentPhaseKey, currentRound, discardCardsOf, hasSkill,
    indexOfGeneral, movableFieldCards,
} from './base'
import { enterDiscardPile } from './card-loss-hooks'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { registerCardResolvedHook, registerCardUsedHook, registerCardDeclaredHook, registerSlashTargetsHook, registerSlashSettledHook } from './card-used-hooks'
import { registerCardLostHook } from './card-loss-hooks'
import { registerCardTargetedHook } from '../rule-hooks'
import { registerCardUseUnavoidableHook } from './card-use-unavoidable'
import { registerRangeFreeHook } from './legal-target-hooks'
import { registerDrawAmountHook } from './draw-event-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { engineDeps } from './generals-shared'
import { cardLegalTargets } from '../legal-actions'
import { pindianStart } from './pindian'
import { finishDrawPhaseTail } from '../turn-phase-flow'

export const XUYOU_MOU_MOUYOU = 'xuyou_mou_mouyou'
export const XUYOU_MOU_SHIAO = 'xuyou_mou_shiao'
export const DONGZHAO_MOU_SHUNJI = 'dongzhao_mou_shunji'
export const DONGZHAO_MOU_YISHI = 'dongzhao_mou_yishi'
export const GUOTU_QUSHI = 'guotu_qushi'
export const GUOTU_WEIJIE = 'guotu_weijie'
export const PANGJI_BIGUO = 'pangji_biguo'
export const PANGJI_DOUYU = 'pangji_douyu'
export const TIANFENG_MOU_ZHIJIAN = 'tianfeng_mou_zhijian'
export const TIANFENG_MOU_XIAOJIE = 'tianfeng_mou_xiaojie'

const ASK_GUOTU_QUSHI_PICK = 'guotu_qushi_pick'
const ASK_GUOTU_QUSHI_TARGET = 'guotu_qushi_target'
const ASK_SHUNJI_GIVE = 'dongzhao_mou_shunji_give'
const ASK_YISHI_SRC = 'dongzhao_mou_yishi_src'
const ASK_YISHI_DEST = 'dongzhao_mou_yishi_dest'
const ASK_YISHI_CARD = 'dongzhao_mou_yishi_card'
const ASK_ZHIJIAN_TARGET = 'tianfeng_mou_zhijian_target'
const ASK_ZHIJIAN_GIVE = 'tianfeng_mou_zhijian_give'
const ASK_XIAOJIE_RESOLVE = 'tianfeng_mou_xiaojie_resolve'
const ASK_PANGJI_BIGUO_DISCARD = 'pangji_biguo_discard'

const SUITS: string[] = [CardSuit.SPADE, CardSuit.CLUB, CardSuit.HEART, CardSuit.DIAMOND]
const SUIT_LABEL: Record<string, string> = {
    [CardSuit.SPADE]: '♠', [CardSuit.CLUB]: '♣', [CardSuit.HEART]: '♥', [CardSuit.DIAMOND]: '♦',
}

function readIds(data: Record<string, unknown>): string[] {
    const arr = data.cardIds
    if (Array.isArray(arr)) return arr.map(String)
    if (typeof data.cardId === 'string' && data.cardId) return [data.cardId]
    return []
}

function handAndEquip(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

function othersAlive(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== self)
}

// ═════════════════════════════════════════════════════════════
// 谋许攸 · 谟猷
// ═════════════════════════════════════════════════════════════

registerCardResolvedHook((state, user, _card, _targets) => {
    if (!hasSkill(user, XUYOU_MOU_MOUYOU)) return
    const turn = state.turnSerial ?? 0
    if (user.xuyouMouMouyouTurn !== turn) {
        user.xuyouMouMouyouTurn = turn
        user.xuyouMouMouyouCount = 0
    }
    user.xuyouMouMouyouCount = (user.xuyouMouMouyouCount ?? 0) + 1
    if (user.xuyouMouMouyouCount % 2 !== 0) return
    askSkill(state, user, XUYOU_MOU_MOUYOU, '谟猷',
        '本回合已累计使用两张牌：摸三张牌且本回合使用牌无距离限制，然后弃置一种花色的手牌？', {
            options: [
                ...SUITS.map(s => ({ action: s, label: `弃置${SUIT_LABEL[s]}花色的手牌` })),
                { action: 'decline', label: '不发动' },
            ],
            xuyou_mou_mouyou_turn: turn,
        })
    addLog(state, `【${getGeneralName(user)}】可发动【谟猷】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUYOU_MOU_MOUYOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!SUITS.includes(action)) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【谟猷】`)
        return
    }
    const turn = state.turnSerial ?? 0
    if (ctx.xuyou_mou_mouyou_turn !== undefined && ctx.xuyou_mou_mouyou_turn !== turn) {
        return { error: '已经进入下个回合' }
    }
    const drawn = drawForGeneral(state, general, 3)
    general.hand.push(...drawn)
    general.xuyouMouMouyouNoRangeTurn = turn
    const toDiscard = general.hand.filter(c => c.suit === action)
    if (toDiscard.length > 0) {
        const ids = new Set(toDiscard.map(c => c.id))
        general.hand = general.hand.filter(c => !ids.has(c.id))
        discardCardsOf(state, general, toDiscard)
    }
    addLog(state, `【${getGeneralName(general)}】【谟猷】摸${drawn.length}张牌，本回合使用牌无距离限制，弃置${toDiscard.length}张${SUIT_LABEL[action]}花色手牌`)
    const categories = new Set(general.hand.map(c => String(c.category)))
    if (categories.size < 3) {
        general.xuyouMouMouyouFreeBasicTurn = turn
        general.xuyouMouMouyouUnavTrickTurn = turn
        addLog(state, `【${getGeneralName(general)}】【谟猷】手牌类别数小于3：本回合下一张基本牌无次数限制、下一张锦囊牌不能被响应`)
    }
}) as ResponseHandler)

registerRangeFreeHook((state, active) =>
    hasSkill(active, XUYOU_MOU_MOUYOU) && active.xuyouMouMouyouNoRangeTurn === state.turnSerial)

registerCardUseUnavoidableHook((state, general, card, _targets) => {
    if (!hasSkill(general, XUYOU_MOU_MOUYOU)) return
    if (general.xuyouMouMouyouUnavTrickTurn !== state.turnSerial) return
    if (card.category !== CardCategory.TRICK) return
    card.unavoidable = true
    general.xuyouMouMouyouUnavTrickTurn = undefined
})

registerCardResolvedHook((state, user, card, _targets) => {
    if (!hasSkill(user, XUYOU_MOU_MOUYOU)) return
    if (card.category !== CardCategory.BASIC) return
    if (user.xuyouMouMouyouFreeBasicTurn === undefined || user.xuyouMouMouyouFreeBasicTurn !== state.turnSerial) return
    user.xuyouMouMouyouFreeBasicTurn = undefined
})

// ═════════════════════════════════════════════════════════════
// 谋许攸 · 恃傲
// ═════════════════════════════════════════════════════════════

function bumpShiao(state: GameState, owner: GeneralInstance, delta: number): void {
    const turn = state.turnSerial ?? 0
    if (owner.xuyouMouShiaoTurn !== turn) {
        owner.xuyouMouShiaoTurn = turn
        owner.xuyouMouShiaoDelta = 0
    }
    owner.xuyouMouShiaoDelta = (owner.xuyouMouShiaoDelta ?? 0) + delta
}

registerCardResolvedHook((state, user, card, _targets) => {
    if (!hasSkill(user, XUYOU_MOU_SHIAO)) return
    if (card.category === CardCategory.EQUIPMENT) return
    if (card.didDamage !== true) return
    bumpShiao(state, user, 1)
    addLog(state, `【${getGeneralName(user)}】【恃傲】${cardFullName(card)}被使用且造成过伤害：本回合摸牌数+1`)
})

registerCardLostHook((state, owner, cards) => {
    if (!hasSkill(owner, XUYOU_MOU_SHIAO)) return
    const count = cards.filter(c => c.category !== CardCategory.EQUIPMENT).length
    if (count <= 0) return
    bumpShiao(state, owner, -count)
    addLog(state, `【${getGeneralName(owner)}】【恃傲】${count}张非装备牌被弃置：本回合摸牌数-${count}`)
})

registerDrawAmountHook((state, general, count) => {
    if (!hasSkill(general, XUYOU_MOU_SHIAO)) return count
    if (general.xuyouMouShiaoTurn !== state.turnSerial) return count
    const delta = general.xuyouMouShiaoDelta ?? 0
    if (delta === 0) return count
    return Math.max(0, count + delta)
})

// ═════════════════════════════════════════════════════════════
// 谋董昭 · 顺机
// ═════════════════════════════════════════════════════════════

registerDamageAftershock('afterDamageAliveAsk', 300, ({ state, target, amount }) => {
    if (amount <= 0 || !target?.alive) return
    const targetIdx = indexOfGeneral(state, target)
    const round = currentRound(state)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DONGZHAO_MOU_SHUNJI)) continue
        if (owner.dongzhaoMouShunjiRound !== round) {
            owner.dongzhaoMouShunjiRound = round
            owner.dongzhaoMouShunjiUsed = []
        }
        if ((owner.dongzhaoMouShunjiUsed ?? []).includes(targetIdx)) continue
        askSkill(state, owner, DONGZHAO_MOU_SHUNJI, '顺机',
            `【${getGeneralName(target)}】受到${amount}点伤害：摸至多两张牌，然后交给其等量张牌？`, {
                options: [
                    { action: '1', label: '摸一张牌并交给其一张' },
                    { action: '2', label: '摸两张牌并交给其两张' },
                    { action: 'decline', label: '不发动' },
                ],
                dongzhao_mou_shunji_target: targetIdx,
            })
        addLog(state, `【${getGeneralName(owner)}】可发动【顺机】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DONGZHAO_MOU_SHUNJI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action !== '1' && action !== '2') return
    const targetIdx = Number(ctx.dongzhao_mou_shunji_target ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const round = currentRound(state)
    if (general.dongzhaoMouShunjiRound !== round) {
        general.dongzhaoMouShunjiRound = round
        general.dongzhaoMouShunjiUsed = []
    }
    const used = general.dongzhaoMouShunjiUsed ?? []
    if (used.includes(targetIdx)) return { error: '本轮已对其发动过【顺机】' }
    general.dongzhaoMouShunjiUsed = [...used, targetIdx]
    const n = Number(action)
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    const candIds = general.hand.map(c => c.id)
    if (candIds.length === 0) return
    // 摸 n 张后手牌必不少于 n 张，直接按等量（n）交牌，不再按手牌数截断
    const giveCount = n
    askPickCard(state, general, ASK_SHUNJI_GIVE, '顺机',
        `选择${giveCount}张手牌交给【${getGeneralName(target)}】`, {
            count: giveCount, minCount: giveCount, mode: 'give',
            candidateCardIds: candIds,
            extra: { dongzhao_mou_shunji_target: targetIdx, dongzhao_mou_shunji_count: giveCount },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_SHUNJI_GIVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data as Record<string, unknown>)
    const targetIdx = Number(ctx.dongzhao_mou_shunji_target ?? -1)
    const target = state.generals[targetIdx]
    const need = Number(ctx.dongzhao_mou_shunji_count ?? 1)
    if (!target?.alive) { state.pendingResponseQueue.shift(); return }
    if (ids.length !== need) return { error: `请选择${need}张手牌` }
    const picked: Card[] = []
    for (const id of ids) {
        const c = general.hand.find(x => x.id === id)
        if (!c) return { error: '选择的牌不在你的手牌中' }
        if (!picked.some(p => p.id === id)) picked.push(c)
    }
    if (picked.length !== need) return { error: `请选择${need}张不同的手牌` }
    state.pendingResponseQueue.shift()
    const pickedIds = new Set(picked.map(c => c.id))
    const remaining = handAndEquip(general).filter(c => !pickedIds.has(c.id))
    general.hand = general.hand.filter(c => !pickedIds.has(c.id))
    target.hand.push(...picked)
    addLog(state, `【${getGeneralName(general)}】【顺机】将${picked.map(cardFullName).join('、')}交给【${getGeneralName(target)}】`)
    const names = [...new Set(picked.map(c => String(c.name)))]
    const lostNames = general.dongzhaoMouShunjiLostNames ?? []
    const newlyLost: string[] = []
    for (const name of names) {
        if (lostNames.includes(name)) continue
        if (remaining.some(c => String(c.name) === name)) continue
        lostNames.push(name)
        newlyLost.push(name)
    }
    if (newlyLost.length > 0) {
        general.dongzhaoMouShunjiLostNames = lostNames
        for (const n of newlyLost) {
            addLog(state, `【${getGeneralName(general)}】【顺机】因交出所有“${n}”牌，对【${getGeneralName(target)}】造成1点伤害`)
            dealDamage(state, general, target, 1)
        }
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谋董昭 · 移势
// ═════════════════════════════════════════════════════════════

function clearYishiEffect(owner: GeneralInstance): void {
    owner.dongzhaoMouYishiSuit = undefined
    owner.dongzhaoMouYishiMarkTurn = undefined
    owner.dongzhaoMouYishiMarkSeat = undefined
}

function yishiActive(state: GameState, owner: GeneralInstance): boolean {
    if (!hasSkill(owner, DONGZHAO_MOU_YISHI)) return false
    if (owner.dongzhaoMouYishiSuit === undefined || owner.dongzhaoMouYishiMarkTurn === undefined) return false
    const selfIdx = indexOfGeneral(state, owner)
    if (state.activeGeneralIndex === selfIdx && state.turnSerial !== owner.dongzhaoMouYishiMarkTurn) {
        clearYishiEffect(owner)
        return false
    }
    return true
}

function allFieldMoveSourceIndices(state: GameState, moverIdx: number): number[] {
    const mover = state.generals[moverIdx]
    if (!mover) return []
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== moverIdx && movableFieldCards(g, mover).length > 0)
        .map(({ i }) => i)
}

registerSkillHandler(DONGZHAO_MOU_YISHI, (state, general) => {
    if (!hasSkill(general, DONGZHAO_MOU_YISHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const selfIdx = indexOfGeneral(state, general)
    if (state.activeGeneralIndex !== selfIdx) return { error: '只能在自己的出牌阶段发动' }
    const key = currentPhaseKey(state)
    if (general.dongzhaoMouYishiPhaseKey === key) return { error: '本阶段已发动过【移势】' }
    const suits = [...new Set(general.hand.map(c => c.suit).filter(s => s !== CardSuit.NONE))]
    const count = Math.max(1, suits.length)
    askPickCard(state, general, DONGZHAO_MOU_YISHI, '移势',
        '选择每个花色各一张牌保留并展示（其余手牌置入弃牌堆）', {
            count, minCount: count, mode: 'pick',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { dongzhao_mou_yishi_owner: selfIdx },
            immediate: true,
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, DONGZHAO_MOU_YISHI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (general.dongzhaoMouYishiPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【移势】' }
    const ids = readIds(data as Record<string, unknown>)
    if (ids.length === 0) return { error: '请选择要保留的手牌' }
    const keep = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (keep.length !== ids.length) return { error: '选择的牌不在你的手牌中' }
    const needSuits = new Set(general.hand.map(c => c.suit).filter(s => s !== CardSuit.NONE))
    const keepSuits = new Set(keep.map(c => c.suit))
    for (const s of needSuits) {
        if (!keepSuits.has(s)) return { error: '每个已有花色必须保留一张牌' }
    }
    for (const s of keepSuits) {
        if (keep.filter(c => c.suit === s).length !== 1) return { error: '每个已有花色只能保留一张牌' }
    }
    const keepIds = new Set(ids)
    const discarded = general.hand.filter(c => !keepIds.has(c.id))
    general.hand = general.hand.filter(c => keepIds.has(c.id))
    if (discarded.length > 0) discardCardsOf(state, general, discarded)
    general.dongzhaoMouYishiPhaseKey = currentPhaseKey(state)
    clearYishiEffect(general)
    addLog(state, `【${getGeneralName(general)}】【移势】保留并展示${keep.map(cardFullName).join('、')}${discarded.length > 0 ? `，将其余${discarded.length}张牌置入弃牌堆` : '，未失去手牌'}`)
    const ownerIdx = indexOfGeneral(state, general)
    const srcCands = allFieldMoveSourceIndices(state, ownerIdx)
    if (srcCands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【移势】场上没有可移动的牌`)
        return
    }
    askChooseTarget(state, general, ASK_YISHI_SRC, '移势',
        '选择一名角色，移动其场上一张牌', srcCands, {
            dongzhao_mou_yishi_owner: ownerIdx,
            dongzhao_mou_yishi_no_loss: discarded.length === 0 ? 1 : 0,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YISHI_SRC, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = Number(((data.targetIndices ?? []) as number[])[0] ?? data.targetIndex ?? -1)
    if (!cands.includes(idx)) return { error: '请选择一名有可移动场上牌的角色' }
    state.pendingResponseQueue.shift()
    const src = state.generals[idx]
    if (!src?.alive) return
    const owner = state.generals[Number(ctx.dongzhao_mou_yishi_owner ?? -1)] ?? general
    const destCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== idx && movableFieldCards(src, g).length > 0)
        .map(({ i }) => i)
    if (destCands.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【移势】没有可移动到的合法位置`)
        return
    }
    askChooseTarget(state, owner, ASK_YISHI_DEST, '移势',
        `选择将【${getGeneralName(src)}】的场上牌移动到谁的区域`, destCands, {
            dongzhao_mou_yishi_owner: indexOfGeneral(state, owner),
            dongzhao_mou_yishi_src: idx,
            dongzhao_mou_yishi_no_loss: ctx.dongzhao_mou_yishi_no_loss ?? 0,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YISHI_DEST, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = Number(((data.targetIndices ?? []) as number[])[0] ?? data.targetIndex ?? -1)
    if (!cands.includes(idx)) return { error: '请选择合法的去向角色' }
    state.pendingResponseQueue.shift()
    const srcIdx = Number(ctx.dongzhao_mou_yishi_src ?? -1)
    const src = state.generals[srcIdx]
    const dest = state.generals[idx]
    const owner = state.generals[Number(ctx.dongzhao_mou_yishi_owner ?? -1)] ?? general
    if (!src?.alive || !dest?.alive) return
    const cards = movableFieldCards(src, dest)
    if (cards.length === 0) return
    askPickCard(state, owner, ASK_YISHI_CARD, '移势',
        `选择【${getGeneralName(src)}】的一张牌移动到【${getGeneralName(dest)}】`, {
            count: 1, minCount: 1, mode: 'pick',
            candidateCardIds: cards.map(c => c.id),
            extra: {
                dongzhao_mou_yishi_owner: indexOfGeneral(state, owner),
                dongzhao_mou_yishi_src: srcIdx,
                dongzhao_mou_yishi_dest: idx,
                dongzhao_mou_yishi_no_loss: ctx.dongzhao_mou_yishi_no_loss ?? 0,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YISHI_CARD, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data as Record<string, unknown>)
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const cardId = ids[0]
    const allowed = ctx.candidateCardIds ?? []
    if (!allowed.includes(cardId)) return { error: '请选择一张可移动的场上牌' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.dongzhao_mou_yishi_owner ?? -1)] ?? general
    const srcIdx = Number(ctx.dongzhao_mou_yishi_src ?? -1)
    const destIdx = Number(ctx.dongzhao_mou_yishi_dest ?? -1)
    const src = state.generals[srcIdx]
    const movedCard = src ? [...Object.values(src.equip), ...src.judgeZone].find((c): c is Card => !!c && c.id === cardId) : undefined
    const movedSuit = movedCard?.suit
    const ok = applyFieldMove(state, owner, srcIdx, destIdx, cardId, '移势')
    if (!ok) return { error: '这张牌无法移动' }
    if (Number(ctx.dongzhao_mou_yishi_no_loss ?? 0) === 1 && movedSuit && movedSuit !== CardSuit.NONE) {
        owner.dongzhaoMouYishiSuit = movedSuit
        owner.dongzhaoMouYishiMarkTurn = state.turnSerial
        owner.dongzhaoMouYishiMarkSeat = indexOfGeneral(state, owner)
        addLog(state, `【${getGeneralName(owner)}】【移势】直到你的下个回合开始，你因使用失去${SUIT_LABEL[movedSuit] ?? movedSuit}花色的牌后摸一张牌`)
    }
}) as ResponseHandler)

registerCardUsedHook((state, user, card, _targets) => {
    if (!yishiActive(state, user)) return
    if (card.suit !== user.dongzhaoMouYishiSuit) return
    const anyCard = card as Card & { dongzhaoYishiTriggered?: boolean }
    if (anyCard.dongzhaoYishiTriggered) return
    anyCard.dongzhaoYishiTriggered = true
    const drawn = drawForGeneral(state, user, 1)
    user.hand.push(...drawn)
    addLog(state, `【${getGeneralName(user)}】【移势】因使用失去${SUIT_LABEL[card.suit] ?? card.suit}花色的牌，摸${drawn.length}张牌`)
})

// ═════════════════════════════════════════════════════════════
// 郭图 · 趋势 / 诿解
// ═════════════════════════════════════════════════════════════

registerSkillHandler(GUOTU_QUSHI, (state, general) => {
    if (!hasSkill(general, GUOTU_QUSHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const selfIdx = indexOfGeneral(state, general)
    if (state.activeGeneralIndex !== selfIdx) return { error: '只能在自己的出牌阶段发动' }
    const key = currentPhaseKey(state)
    if (general.guotuQushiPhaseKey === key) return { error: '本阶段已发动过【趋势】' }
    const others = othersAlive(state, general)
    if (others.length === 0) return { error: '没有其他角色' }
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    if (general.hand.length === 0) return { error: '没有手牌可以扣置' }
    askPickCard(state, general, ASK_GUOTU_QUSHI_PICK, '趋势',
        '选择一张手牌扣置于一名其他角色的武将牌上，称为“趋”', {
            count: 1, minCount: 1, mode: 'pick',
            candidateCardIds: general.hand.map(c => c.id),
            
            immediate: true,
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_GUOTU_QUSHI_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data as Record<string, unknown>)
    if (ids.length !== 1 || !general.hand.some(c => c.id === ids[0])) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const others = othersAlive(state, general).map(g => indexOfGeneral(state, g))
    if (others.length === 0) return
    const ownerIdx = indexOfGeneral(state, general)
    askChooseTarget(state, general, ASK_GUOTU_QUSHI_TARGET, '趋势',
        '选择一名其他角色，将这张牌扣置于其武将牌上', others, {
            guotu_qushi_card_id: ids[0],
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_GUOTU_QUSHI_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = Number(((data.targetIndices ?? []) as number[])[0] ?? data.targetIndex ?? -1)
    if (!cands.includes(idx)) return { error: '请选择一名其他角色' }
    const cardId = String(ctx.guotu_qushi_card_id ?? '')
    const card = general.hand.find(c => c.id === cardId)
    if (!card) return { error: '这张牌已不在你的手牌中' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    general.hand = general.hand.filter(c => c.id !== cardId)
    general.guotuQushiPhaseKey = currentPhaseKey(state)
    target.guotuQushiCard = { ...card }
    target.guotuQushiEndTurn = undefined
    target.guotuQushiOwnerIndex = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【趋势】将一张手牌扣置于【${getGeneralName(target)}】的武将牌上，称为“趋”`)
}) as ResponseHandler)

// 记录每名角色本回合使用过的牌的类别与指定过的目标数（供“趋”结束阶段结算）
registerCardDeclaredHook((state, user, card, targets) => {
    const turn = state.turnSerial ?? 0
    if (user.guotuUsedTurn !== turn) {
        user.guotuUsedTurn = turn
        user.guotuUsedCategories = []
        user.guotuUsedTargetCount = 0
    }
    const cats = user.guotuUsedCategories ?? []
    if (!cats.includes(String(card.category))) cats.push(String(card.category))
    user.guotuUsedCategories = cats
    user.guotuUsedTargetCount = (user.guotuUsedTargetCount ?? 0) + (targets?.length ?? 0)
})

/** 趋势：有“趋”的角色的结束阶段，移去“趋”；若其本回合使用过与“趋”同类型的牌，郭图摸X张牌 */
export function maybeGuotuQushiEnd(state: GameState, holder: GeneralInstance): void {
    const card = holder.guotuQushiCard
    if (!holder.alive || !card) return
    if (holder.guotuQushiEndTurn === state.turnSerial) return
    holder.guotuQushiEndTurn = state.turnSerial
    const ownerIdx = holder.guotuQushiOwnerIndex
    holder.guotuQushiCard = undefined
    holder.guotuQushiOwnerIndex = undefined
    enterDiscardPile(state, card)
    addLog(state, `【${getGeneralName(holder)}】移去武将牌上的“趋”${cardFullName(card)}`)
    const owner = ownerIdx !== undefined ? state.generals[ownerIdx] : undefined
    if (!owner?.alive || !hasSkill(owner, GUOTU_QUSHI)) return
    const usedCats = holder.guotuUsedTurn === state.turnSerial ? (holder.guotuUsedCategories ?? []) : []
    if (!usedCats.includes(String(card.category))) return
    const x = Math.min(5, Math.max(0, holder.guotuUsedTargetCount ?? 0))
    const drawn = drawForGeneral(state, owner, x)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【趋势】【${getGeneralName(holder)}】本回合使用过与“趋”同类型的牌，你摸${drawn.length}张牌`)
}

registerSkillHandler(GUOTU_WEIJIE, () => {
    return { error: '【诿解】只能在回合外需要使用或打出基本牌时发动' }
})

/** 响应期用：由 respond.ts / respond-batch 调用 */

// ═════════════════════════════════════════════════════════════
// 逄纪 · 愎果 / 斗誉
// ═════════════════════════════════════════════════════════════

function maybePangjiBiguoDrawEnd(state: GameState, general: GeneralInstance, skipAction: boolean): boolean {
    if (!hasSkill(general, PANGJI_BIGUO)) return false
    if (general.hand.length === 0) return false
    if (state.deck.length === 0) return false
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === PANGJI_BIGUO && p.targetGeneralIndex === indexOfGeneral(state, general))) return true
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: PANGJI_BIGUO, skillName: '愎果',
            description: '摸牌阶段结束时：弃置一张牌，改为从牌堆中展示并获得每个类型的牌各一张？',
            options: [
                { action: 'confirm', label: '发动【愎果】' },
                { action: 'decline', label: '不发动' },
            ],
            pangji_biguo_skip_action: skipAction,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【愎果】`)
    return true
}

/** 供 turn-phase-flow 的 runDrawPhaseEndSkills 调用 */
export { maybePangjiBiguoDrawEnd }

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, PANGJI_BIGUO, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action !== 'confirm') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【愎果】`)
        finishDrawPhaseTail(state, general, Boolean(ctx.pangji_biguo_skip_action))
        return
    }
    if (general.hand.length === 0) {
        finishDrawPhaseTail(state, general, Boolean(ctx.pangji_biguo_skip_action))
        return
    }
    askPickCard(state, general, ASK_PANGJI_BIGUO_DISCARD, '愎果',
        '弃置一张牌，然后从牌堆中展示并获得每个类型的牌各一张', {
            count: 1, minCount: 1, mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { pangji_biguo_skip_action: Boolean(ctx.pangji_biguo_skip_action) },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_PANGJI_BIGUO_DISCARD, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data as Record<string, unknown>)
    if (ids.length !== 1) return { error: '请选择一张牌弃置' }
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return { error: '选择的牌不在你的手牌中' }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter(c => c.id !== card.id)
    discardCardsOf(state, general, [card])
    addLog(state, `【${getGeneralName(general)}】【愎果】弃置${cardFullName(card)}，改为从牌堆中展示并获得每个类型的牌各一张`)
    const gained: Card[] = []
    for (const cat of [CardCategory.BASIC, CardCategory.TRICK, CardCategory.EQUIPMENT]) {
        const idx = state.deck.findIndex(c => c.category === cat)
        if (idx < 0) continue
        const [taken] = state.deck.splice(idx, 1)
        if (taken) {
            gained.push(taken)
            general.hand.push(taken)
        }
    }
    general.pangjiBiguoActiveTurn = state.turnSerial
    addLog(state, gained.length > 0
        ? `【${getGeneralName(general)}】【愎果】展示并获得${gained.map(cardFullName).join('、')}`
        : `【${getGeneralName(general)}】【愎果】牌堆中已没有可按类别获得的牌`)
    finishDrawPhaseTail(state, general, Boolean(ctx.pangji_biguo_skip_action))
}) as ResponseHandler)

// 成为牌的目标后，若本回合发动过愎果，可与使用者拼点
registerCardTargetedHook((state, user, card, targets) => {
    if (!targets || targets.length === 0) return
    const rawCard = card as Card & { pangjiBiguoAskedTargets?: number[] }
    for (const target of targets) {
        if (!target?.alive || target === user) continue
        if (!hasSkill(target, PANGJI_BIGUO)) continue
        if (target.pangjiBiguoActiveTurn !== state.turnSerial) continue
        if (target.hand.length === 0 || user.hand.length === 0) continue
        const targetIdx = indexOfGeneral(state, target)
        const asked = rawCard.pangjiBiguoAskedTargets ?? []
        if (asked.includes(targetIdx)) continue
        rawCard.pangjiBiguoAskedTargets = [...asked, targetIdx]
        askSkill(state, target, PANGJI_BIGUO + '_pindian_ask', '愎果',
            `你于本回合成为【${getGeneralName(user)}】的${cardFullName(card)}的目标：与其迸点？（没赢的角色本回合不能使用或打出与双方迸点牌类型相同的牌）`, {
                options: [
                    { action: 'confirm', label: '与其迸点' },
                    { action: 'decline', label: '不发动' },
                ],
                pangji_biguo_user: indexOfGeneral(state, user),
            })
        addLog(state, `【${getGeneralName(target)}】可发动【愎果】`)
    }
})

// 拼点询问处理器（实际 pindianStart 在 respond 中触发，避免 hook 内直接改队列顺序）
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, PANGJI_BIGUO + '_pindian_ask', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const user = state.generals[Number(ctx.pangji_biguo_user ?? -1)]
    if (!user?.alive || user === general) return
    if (!hasSkill(general, PANGJI_BIGUO)) return
    if (general.hand.length === 0 || user.hand.length === 0) return
    pindianStart(state, general, user, PANGJI_BIGUO, '愎果', { pangji_biguo: true })
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谋田丰 · 执谏 / 效竭
// ═════════════════════════════════════════════════════════════

registerSkillHandler(TIANFENG_MOU_ZHIJIAN, (state, general) => {
    if (!hasSkill(general, TIANFENG_MOU_ZHIJIAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    const key = currentPhaseKey(state)
    const repeatIdx = general.tianfengMouZhijianRepeatIdx
    if (general.tianfengMouZhijianPhaseKey === key && (repeatIdx === undefined || repeatIdx < 0)) {
        return { error: '本阶段已发动过【执谏】' }
    }
    let cands = othersAlive(state, general).map(g => indexOfGeneral(state, g))
    if (repeatIdx !== undefined && repeatIdx >= 0) {
        cands = state.generals[repeatIdx]?.alive ? [repeatIdx] : []
    }
    if (cands.length === 0) return { error: '没有可以选择的角色' }
    askChooseTarget(state, general, ASK_ZHIJIAN_TARGET, '执谏',
        repeatIdx !== undefined && repeatIdx >= 0
            ? `再次对【${getGeneralName(state.generals[repeatIdx])}】发动【执谏】`
            : '选择一名其他角色，摸3-X张牌并交给其一张牌，称为“谏”', cands, {
            tianfeng_mou_zhijian_repeat: repeatIdx !== undefined && repeatIdx >= 0 ? 1 : 0,
        })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ZHIJIAN_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = Number(((data.targetIndices ?? []) as number[])[0] ?? data.targetIndex ?? -1)
    if (!cands.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const turn = state.turnSerial ?? 0
    if (general.tianfengMouZhijianTurn !== turn) {
        general.tianfengMouZhijianTurn = turn
        general.tianfengMouZhijianCount = 0
    }
    if (Number(ctx.tianfeng_mou_zhijian_repeat ?? 0) === 1) {
        if (general.tianfengMouZhijianRepeatIdx !== idx) return { error: '只能对原角色再次发动【执谏】' }
        general.tianfengMouZhijianRepeatIdx = undefined
    } else if (general.tianfengMouZhijianPhaseKey === currentPhaseKey(state)) {
        return { error: '本阶段已发动过【执谏】' }
    }
    const x = general.tianfengMouZhijianCount ?? 0
    const drawN = Math.max(0, 3 - x)
    general.tianfengMouZhijianCount = x + 1
    general.tianfengMouZhijianPhaseKey = currentPhaseKey(state)
    const drawn = drawForGeneral(state, general, drawN)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【执谏】摸${drawn.length}张牌（X=${x}）`)
    if (general.hand.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【执谏】没有手牌可以交给【${getGeneralName(target)}】`)
        return
    }
    askPickCard(state, general, ASK_ZHIJIAN_GIVE, '执谏',
        `选择一张手牌交给【${getGeneralName(target)}】，称为“谏”`, {
            count: 1, minCount: 1, mode: 'give',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { tianfeng_mou_zhijian_target: idx },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_ZHIJIAN_GIVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data as Record<string, unknown>)
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return { error: '选择的牌不在你的手牌中' }
    const targetIdx = Number(ctx.tianfeng_mou_zhijian_target ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter(c => c.id !== card.id)
    card.tianfengMouJian = true
    target.hand.push(card)
    target.tianfengMouZhijianWatchActive = true
    target.tianfengMouZhijianWatchOwnerIdx = indexOfGeneral(state, general)
    target.tianfengMouZhijianWatchTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【执谏】将${cardFullName(card)}交给【${getGeneralName(target)}】，称为“谏”`)
}) as ResponseHandler)

// 目标使用下一张牌：若是“谏”则结束；若不是则允许原角色再次对其发动【执谏】
registerCardDeclaredHook((state, user, card, _targets) => {
    if (!user.tianfengMouZhijianWatchActive) return
    const owner = user.tianfengMouZhijianWatchOwnerIdx !== undefined ? state.generals[user.tianfengMouZhijianWatchOwnerIdx] : undefined
    user.tianfengMouZhijianWatchActive = false
    const wasJian = card.tianfengMouJian === true
    if (wasJian) {
        delete card.tianfengMouJian
        if (owner?.alive) addLog(state, `【${getGeneralName(user)}】使用了“谏”${cardFullName(card)}`)
        return
    }
    if (owner?.alive && hasSkill(owner, TIANFENG_MOU_ZHIJIAN)) {
        owner.tianfengMouZhijianRepeatIdx = indexOfGeneral(state, user)
        addLog(state, `【${getGeneralName(user)}】使用的下一张牌不是“谏”，【${getGeneralName(owner)}】可再次对其发动【执谏】`)
    }
})

/** 目标下个回合结束时清除仍留在其手里的“谏”标记 */
export function maybeTianfengMouJianExpireEnd(state: GameState, active: GeneralInstance): void {
    if (!active.alive) return
    for (const c of active.hand) {
        if (c.tianfengMouJian) delete c.tianfengMouJian
    }
}

// 效竭：成为【杀】目标后，可令此【杀】对其不可响应；结算后视为使用上一张普通锦囊牌或摸一张牌
registerSlashTargetsHook((state, _general, card, targets) => {
    for (const target of targets) {
        if (!target?.alive || !hasSkill(target, TIANFENG_MOU_XIAOJIE)) continue
        const targetIdx = indexOfGeneral(state, target)
        const dodgePending = state.pendingResponseQueue.find(p => p.type === ResponseType.DODGE
            && p.targetGeneralIndex === targetIdx
            && (pendingCtx(p).attackCard as Card | undefined)?.id === card.id)
        if (!dodgePending) continue
        askSkill(state, target, TIANFENG_MOU_XIAOJIE, '效竭',
            `你成为${cardFullName(card)}的目标：令此牌对你不可响应？`, {
                options: [
                    { action: 'confirm', label: '令此牌不可响应' },
                    { action: 'decline', label: '不发动' },
                ],
                tianfeng_mou_xiaojie_card: card.id,
            })
        addLog(state, `【${getGeneralName(target)}】可发动【效竭】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TIANFENG_MOU_XIAOJIE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const cardId = String(ctx.tianfeng_mou_xiaojie_card ?? '')
    const selfIdx = indexOfGeneral(state, general)
    const dodgePending = state.pendingResponseQueue.find(p => p.type === ResponseType.DODGE
        && p.targetGeneralIndex === selfIdx
        && (pendingCtx(p).attackCard as Card | undefined)?.id === cardId)
    if (!dodgePending) return
    const attackCard = pendingCtx(dodgePending).attackCard as Card
    dodgePending.context = { ...(dodgePending.context ?? {}), unavoidable: true }
    attackCard.tianfengMouXiaojieChoosers = [...new Set([...(attackCard.tianfengMouXiaojieChoosers ?? []), selfIdx])]
    addLog(state, `【${getGeneralName(general)}】【效竭】令${cardFullName(attackCard)}对其不可响应`)
}) as ResponseHandler)

// 记录每名角色最后使用的普通锦囊牌（供效竭使用）
registerCardUsedHook((state, user, card, _targets) => {
    if (isSkillOrdinaryTrickCard(card)) {
        user.tianfengMouLastNormalTrick = String(card.name)
    }
})

registerSlashSettledHook((state, card) => {
    const choosers = card.tianfengMouXiaojieChoosers ?? []
    for (const idx of choosers) {
        const general = state.generals[idx]
        if (!general?.alive || !hasSkill(general, TIANFENG_MOU_XIAOJIE)) continue
        const last = general.tianfengMouLastNormalTrick
        if (last) {
            askSkill(state, general, ASK_XIAOJIE_RESOLVE, '效竭',
                `此【杀】结算完毕：视为使用你使用的上一张普通锦囊牌${last}，或摸一张牌？`, {
                    options: [
                        { action: 'trick', label: `视为使用【${last}】` },
                        { action: 'draw', label: '摸一张牌' },
                        { action: 'decline', label: '不发动' },
                    ],
                    tianfeng_mou_xiaojie_last: last,
                    })
        } else {
            askSkill(state, general, ASK_XIAOJIE_RESOLVE, '效竭',
                '此【杀】结算完毕：摸一张牌？', {
                    options: [{ action: 'draw', label: '摸一张牌' }, { action: 'decline', label: '不发动' }],
                    tianfeng_mou_xiaojie_last: '',
                    })
        }
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIAOJIE_RESOLVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const last = String(ctx.tianfeng_mou_xiaojie_last ?? '')
    if (action === 'trick' && last) {
        const fake: Card = {
            id: `xiaojie_fake_${last}_${state.log.length}`,
            suit: CardSuit.NONE, value: 1,
            category: CardCategory.TRICK, name: last as TrickCardName,
            trickType: TrickType.INSTANT,
        }
        const legal = cardLegalTargets(state, general, fake)
        if (legal.length > 0) {
            askChooseTarget(state, general, ASK_XIAOJIE_RESOLVE + '_target', '效竭',
                `视为使用【${last}】选择目标`, legal, {
                    tianfeng_mou_xiaojie_last: last,
                })
            return
        }
        // 无目标普通锦囊（或无合法目标）：直接按无目标使用，无合法目标时改为摸一张牌
        if (legal.length === 0 && needsSingleTargetTrickName(last)) {
            const drawn = drawForGeneral(state, general, 1)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【效竭】没有合法的锦囊目标，改为摸${drawn.length}张牌`)
            return
        }
        engineDeps().executeVirtualTrick(state, general, last as TrickCardName, CardSuit.NONE, 1, [], false)
        addLog(state, `【${getGeneralName(general)}】【效竭】视为使用【${last}】`)
        return
    }
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【效竭】摸${drawn.length}张牌`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIAOJIE_RESOLVE + '_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = Number(((data.targetIndices ?? []) as number[])[0] ?? data.targetIndex ?? -1)
    if (!cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const last = String(ctx.tianfeng_mou_xiaojie_last ?? '')
    if (!last) return
    engineDeps().executeVirtualTrick(state, general, last as TrickCardName, CardSuit.NONE, 1, [idx], false)
    addLog(state, `【${getGeneralName(general)}】【效竭】视为对【${getGeneralName(state.generals[idx])}】使用【${last}】`)
}) as ResponseHandler)

function needsSingleTargetTrickName(name: string): boolean {
    return [String(TrickCardName.DISMANTLE), String(TrickCardName.STEAL), String(TrickCardName.DUEL),
        String(TrickCardName.FIRE_ATTACK), String(TrickCardName.BORROW_SWORD), String(TrickCardName.IRON_CHAIN)]
        .includes(name)
}

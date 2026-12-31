/**
 * 协力机制 + 乱斗池新武将：谋张飞（咆哮 / 协击）、谋赵云（积著）、
 * 杨婉（诱言 / 追还）、谋杨婉（暝眩 / 陷仇）。
 *
 * 协力（用户口径）：若发起者有牌（手牌或装备区的牌都行），可以选择指定数量名有手牌的角色，
 * 这些角色同时亮出至少一张牌；发起者根据亮出牌的信息（花色和、点数和、张数等）执行对应效果。
 * 亮出的牌不离开持有者，除非后续技能另有效果（如谋赵云【积著】）。
 */
import { BasicCardName, Card, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral, recoverHp } from './base'
import { dealDamage, drawForGeneral } from './damage'
import { engineDeps } from './generals-shared'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerCardLostHook } from './card-loss-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerSlashSettledHook } from './card-used-hooks'
import { noteZhaoyunMouReveal } from './zhaoyun-mou-skills'

const ZHANGFEI_MOU_PAOXIAO = 'zhangfei_mou_paoxiao'
const ZHANGFEI_MOU_XIEJI = 'zhangfei_mou_xieji'
const ZHAOYUN_MOU_JIZHU = 'zhaoyun_mou_jizhu'
const YANGWAN_YOUYAN = 'yangwan_youyan'
const YANGWAN_ZHAOHUAN = 'yangwan_zhuihuan'
const YANGWAN_MOU_MINGXUAN = 'yangwan_mou_mingxuan'
const YANGWAN_MOU_MINGXUAN_GIVE = 'yangwan_mou_mingxuan_give'
const YANGWAN_MOU_XIANCHOU = 'yangwan_mou_xianchou'
const YANGWAN_MOU_XIANCHOU_DISCARD = 'yangwan_mou_xianchou_discard'

function anyG(g: any): any {
    return g as any
}

function equipCount(g: GeneralInstance): number {
    return Object.values(g.equip).filter(Boolean).length
}

/** 谋赵云【积著】的牌堆（独立于手牌 / 装备区，可用于协力亮牌） */
function jizhuCards(g: GeneralInstance): Card[] {
    const raw = anyG(g).zhaoyunMouJizhuCards
    return Array.isArray(raw) ? raw : []
}

/** 可亮出的协力牌：手牌 + 谋赵云的“积著”牌 */
function xieliRevealCandidates(g: GeneralInstance): Card[] {
    const pile = hasSkill(g, ZHAOYUN_MOU_JIZHU) ? jizhuCards(g) : []
    return [...g.hand, ...pile]
}

/** 发起者是否有牌（手牌 / 装备区 / 积著） */
function initiatorHasXieliCard(g: GeneralInstance): boolean {
    return g.hand.length > 0 || equipCount(g) > 0 || (hasSkill(g, ZHAOYUN_MOU_JIZHU) && jizhuCards(g).length > 0)
}

function aliveIndices(state: GameState): number[] {
    return state.generals.map((g, i) => (g.alive ? i : -1)).filter((i) => i >= 0)
}

function readIds(data: unknown): string[] {
    const d = data as { cardIds?: string[]; cardId?: string }
    if (Array.isArray(d?.cardIds)) return d.cardIds.map(String)
    if (typeof d?.cardId === 'string') return [d.cardId]
    return []
}

function readTargets(data: unknown): number[] {
    const d = data as { targetIndices?: number[]; targetIndex?: number }
    if (Array.isArray(d?.targetIndices)) return d.targetIndices.filter((i) => typeof i === 'number')
    if (typeof d?.targetIndex === 'number') return [d.targetIndex]
    return []
}

function pushXieliReveal(
    state: GameState,
    initiator: GeneralInstance,
    partnerIdx: number,
    skillId: string,
    skillName: string,
    mode: string,
): boolean {
    const partner = state.generals[partnerIdx]
    if (!partner || !partner.alive || partner.hand.length === 0) return false
    const candidates = xieliRevealCandidates(partner)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: partnerIdx,
        context: {
            skillId,
            skillName,
            description: `与【${getGeneralName(initiator)}】协力：亮出至少一张牌`,
            mode,
            count: indexOfGeneral(state, initiator),
            targetIndices: [partnerIdx],
            cardSelectOnActivate: true,
            minCards: 1,
            maxCards: candidates.length,
            candidateCardIds: candidates.map((c) => c.id),
        },
    })
    addLog(state, `【${getGeneralName(initiator)}】【${skillName}】与【${getGeneralName(partner)}】协力，等待其亮出牌`)
    return true
}

// ─────────────────────────────────────────────────────────────
// 谋张飞【协击】
// ─────────────────────────────────────────────────────────────

function startXiejiSlashes(
    state: GameState,
    initiator: GeneralInstance,
    partnerIdx: number,
    extraTargets: number[],
): void {
    const ownerIdx = indexOfGeneral(state, initiator)
    const targets = [partnerIdx, ...extraTargets]
        .filter((i, k, arr) => arr.indexOf(i) === k)
        .filter((i) => i !== ownerIdx && state.generals[i]?.alive)
    if (targets.length === 0) return
    const batch = { remaining: 0, damage: 0 }
    anyG(initiator).zhangfeiMouXiejiBatch = batch
    for (const targetIdx of targets) {
        const res = engineDeps().useVirtualSlash(state, initiator, targetIdx, {
            noRange: true,
            noLimit: true,
            label: '【协击】',
            onCreated: (card: Card) => {
                anyG(card).__xiejiOwner = ownerIdx
            },
        })
        if (res && (res as { error?: string }).error) {
            addLog(state, `【${getGeneralName(initiator)}】【协击】的【杀】未能使用：${(res as { error: string }).error}`)
            continue
        }
        batch.remaining += 1
    }
    if (batch.remaining <= 0) delete anyG(initiator).zhangfeiMouXiejiBatch
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHANGFEI_MOU_XIEJI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode !== 'xieji_partner') return { error: '未知的协击阶段' }
    const partnerIdx = readTargets(data)[0]
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (partnerIdx === undefined || !candidates.includes(partnerIdx)) return { error: '请选择一名有手牌的其他角色' }
    const partner = state.generals[partnerIdx]
    if (!partner?.alive || partner.hand.length === 0) return { error: '该角色没有手牌' }
    if (!initiatorHasXieliCard(general)) return { error: '你没有可用于协力的牌' }
    state.pendingResponseQueue.shift()
    anyG(general).zhangfeiMouXiejiUsedTurn = state.turnSerial
    pushXieliReveal(state, general, partnerIdx, ZHANGFEI_MOU_XIEJI, '协击', 'xieji_reveal')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGFEI_MOU_XIEJI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode === 'xieji_reveal') {
        const partnerIdx = indexOfGeneral(state, general)
        const ownerIdx = Number(ctx.count ?? -1)
        const initiator = state.generals[ownerIdx]
        if (!initiator?.alive) return { error: '发起者已死亡' }
        const ids = readIds(data)
        const candidates = (ctx.candidateCardIds as string[] | undefined) ?? []
        const cards = ids
            .filter((id) => candidates.includes(id))
            .map((id) => xieliRevealCandidates(general).find((c) => c.id === id))
            .filter((c): c is Card => !!c)
        if (cards.length === 0) return { error: '至少亮出一张牌' }
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】亮出${cards.map((c) => cardFullName(c)).join('、')}`)
        if (hasSkill(general, 'zhaoyun_mou_longdan')) noteZhaoyunMouReveal(state, general, cards.length)
        if (hasSkill(initiator, 'zhaoyun_mou_longdan')) noteZhaoyunMouReveal(state, initiator, cards.length)

        const sum = cards.reduce((acc, c) => acc + (Number(c.value) || 0), 0)
        const X = Math.floor(sum / 9)
        addLog(state, `【${getGeneralName(initiator)}】【协击】协力点数和为${sum}，可额外选择至多${X}名角色`)
        const cands = aliveIndices(state).filter((i) => i !== ownerIdx && i !== partnerIdx)
        if (X <= 0 || cands.length === 0) {
            startXiejiSlashes(state, initiator, partnerIdx, [])
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: ZHANGFEI_MOU_XIEJI,
                skillName: '协击',
                description: `选择至多${Math.min(X, cands.length)}名其他角色（与${getGeneralName(state.generals[partnerIdx])}一起成为【杀】目标）`,
                mode: 'xieji_targets',
                count: X,
                targetIndices: [partnerIdx],
                targetSelectOnActivate: true,
                minTargets: 0,
                maxTargets: Math.min(X, cands.length),
                targetCandidates: cands,
                options: [{ action: 'confirm', label: '确定' }],
            },
        })
        return
    }
    if (ctx.mode === 'xieji_targets') {
        const ownerIdx = Number(ctx.count ?? -1)
        const initiator = state.generals[ownerIdx]
        const partnerIdx = ((ctx.targetIndices as number[] | undefined) ?? [])[0]
        if (!initiator?.alive || partnerIdx === undefined) return { error: '协击状态无效' }
        if (String((data as { action?: string }).action ?? 'confirm') === 'decline') {
            state.pendingResponseQueue.shift()
            startXiejiSlashes(state, initiator, partnerIdx, [])
            return
        }
        const cands = (ctx.targetCandidates as number[] | undefined) ?? []
        const max = Math.min(Number(ctx.count ?? 0), cands.length)
        const chosen = readTargets(data).filter((i) => cands.includes(i)).slice(0, max)
        state.pendingResponseQueue.shift()
        startXiejiSlashes(state, initiator, partnerIdx, chosen)
        return
    }
    return { error: '未知的协击阶段' }
}) as ResponseHandler)

// 协击：累计这批【杀】造成的伤害，全部结算完毕后摸伤害数张牌
registerDamageAftershock('afterDamageCard', 45, ({ state, card, amount }) => {
    if (!card || amount <= 0) return
    const ownerIdx = Number(anyG(card).__xiejiOwner)
    if (!Number.isFinite(ownerIdx) || ownerIdx < 0) return
    const owner = state.generals[ownerIdx]
    const batch = owner ? anyG(owner).zhangfeiMouXiejiBatch : undefined
    if (batch) batch.damage += amount
})

registerSlashSettledHook((state, card) => {
    const ownerIdx = Number(anyG(card).__xiejiOwner)
    if (!Number.isFinite(ownerIdx) || ownerIdx < 0) return
    delete anyG(card).__xiejiOwner
    const owner = state.generals[ownerIdx]
    const batch = owner ? anyG(owner).zhangfeiMouXiejiBatch : undefined
    if (!batch) return
    batch.remaining -= 1
    if (batch.remaining > 0) return
    const dmg = batch.damage
    delete anyG(owner).zhangfeiMouXiejiBatch
    if (dmg > 0 && owner.alive) {
        const drawn = drawForGeneral(state, owner, dmg)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【协击】这些【杀】共造成${dmg}点伤害，摸${drawn.length}张牌`)
    }
})

// ─────────────────────────────────────────────────────────────
// 谋赵云【积著】
// ─────────────────────────────────────────────────────────────

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHAOYUN_MOU_JIZHU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode !== 'jizhu_partner') return { error: '未知的积著阶段' }
    const partnerIdx = readTargets(data)[0]
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (partnerIdx === undefined || !candidates.includes(partnerIdx)) return { error: '请选择一名有手牌的其他角色' }
    const partner = state.generals[partnerIdx]
    if (!partner?.alive || partner.hand.length === 0) return { error: '该角色没有手牌' }
    if (!initiatorHasXieliCard(general)) return { error: '你没有可用于协力的牌' }
    state.pendingResponseQueue.shift()
    anyG(general).zhaoyunMouJizhuUsedTurn = state.turnSerial
    pushXieliReveal(state, general, partnerIdx, ZHAOYUN_MOU_JIZHU, '积著', 'jizhu_reveal')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHAOYUN_MOU_JIZHU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode === 'jizhu_reveal') {
        const partnerIdx = indexOfGeneral(state, general)
        const ownerIdx = Number(ctx.count ?? -1)
        const initiator = state.generals[ownerIdx]
        if (!initiator?.alive) return { error: '发起者已死亡' }
        const ids = readIds(data)
        const candidates = (ctx.candidateCardIds as string[] | undefined) ?? []
        const cards = ids
            .filter((id) => candidates.includes(id))
            .map((id) => xieliRevealCandidates(general).find((c) => c.id === id))
            .filter((c): c is Card => !!c)
        if (cards.length === 0) return { error: '至少亮出一张牌' }
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】亮出${cards.map((c) => cardFullName(c)).join('、')}`)

        if (cards.length > 3) {
            const targets = aliveIndices(state)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: ownerIdx,
                context: {
                    skillId: ZHAOYUN_MOU_JIZHU,
                    skillName: '积著',
                    description: '协力牌数量大于3：对一名角色造成1点伤害',
                    mode: 'jizhu_damage',
                    count: ownerIdx,
                    targetSelectOnActivate: true,
                    minTargets: 1,
                    maxTargets: 1,
                    targetCandidates: targets,
                    options: [{ action: 'confirm', label: '确定' }, { action: 'decline', label: '不发动' }],
                },
            })
            if (hasSkill(general, 'zhaoyun_mou_longdan')) noteZhaoyunMouReveal(state, general, cards.length)
            if (hasSkill(initiator, 'zhaoyun_mou_longdan')) noteZhaoyunMouReveal(state, initiator, cards.length)
            return
        }
        const names = Array.from(new Set(cards.map((c) => String(c.name))))
        const options = names.map((name) => ({
            action: `name:${name}`,
            label: `将【${name}】置为“积著”牌`,
        }))
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: ZHAOYUN_MOU_JIZHU,
                skillName: '积著',
                description: '选择一种亮出的牌名，将其所有牌置为“积著”牌',
                mode: 'jizhu_name',
                count: ownerIdx,
                targetIndices: [partnerIdx],
                zhaoyun_mou_jizhu_revealIds: cards.map((c) => c.id),
                options,
            },
        })
        if (hasSkill(general, 'zhaoyun_mou_longdan')) noteZhaoyunMouReveal(state, general, cards.length)
        if (hasSkill(initiator, 'zhaoyun_mou_longdan')) noteZhaoyunMouReveal(state, initiator, cards.length)
        return
    }
    if (ctx.mode === 'jizhu_damage') {
        state.pendingResponseQueue.shift()
        const ownerIdx = Number(ctx.count ?? -1)
        const initiator = state.generals[ownerIdx]
        if (!initiator?.alive) return
        if (String((data as { action?: string }).action ?? 'confirm') === 'decline') return
        const targetIdx = readTargets(data)[0]
        const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
        if (!target?.alive) return { error: '请选择一名存活角色' }
        addLog(state, `【${getGeneralName(initiator)}】【积著】对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, initiator, target, 1)
        return
    }
    if (ctx.mode === 'jizhu_name') {
        state.pendingResponseQueue.shift()
        const ownerIdx = Number(ctx.count ?? -1)
        const owner = state.generals[ownerIdx]
        const partnerIdx = ((ctx.targetIndices as number[] | undefined) ?? [])[0]
        const partner = partnerIdx !== undefined ? state.generals[partnerIdx] : undefined
        const action = String((data as { action?: string }).action ?? '')
        const chosen = action.startsWith('name:') ? action.slice(5) : ''
        if (!owner?.alive || !partner?.alive || !chosen) return
        // 原文：将“协力”牌中一种牌名的所有牌置为“积著”牌——只移动本次亮出的那些牌，
        // 不能顺手把伙伴手里未亮出的同名牌也一起拿走
        const revealIds = (ctx.zhaoyun_mou_jizhu_revealIds as string[] | undefined) ?? []
        const takeRevealed = (cards: Card[]) => {
            const moved: Card[] = []
            const kept: Card[] = []
            for (const c of cards) {
                const selected = revealIds.length === 0 || revealIds.includes(c.id)
                if (selected && String(c.name) === chosen) moved.push(c)
                else kept.push(c)
            }
            return { moved, kept }
        }
        const handPart = takeRevealed(partner.hand)
        const pilePart = takeRevealed(jizhuCards(partner))
        const moved = [...handPart.moved, ...pilePart.moved]
        if (moved.length === 0) return
        partner.hand = handPart.kept
        if (pilePart.moved.length > 0) anyG(partner).zhaoyunMouJizhuCards = pilePart.kept
        const pile = [...jizhuCards(owner), ...moved]
        anyG(owner).zhaoyunMouJizhuCards = pile
        addLog(state, `【${getGeneralName(owner)}】【积著】将${moved.length}张【${chosen}】置为“积著”牌`)
        return
    }
    return { error: '未知的积著阶段' }
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 杨婉【诱言】
// ─────────────────────────────────────────────────────────────

const SUIT_ORDER: CardSuit[] = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
const SUIT_NAMES: Record<string, string> = {
    [CardSuit.SPADE]: '♠', [CardSuit.HEART]: '♥', [CardSuit.CLUB]: '♣', [CardSuit.DIAMOND]: '♦',
}

registerCardLostHook((state, owner, cards) => {
    if (!owner?.alive || !hasSkill(owner, YANGWAN_YOUYAN)) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, owner)) return
    if (cards.length === 0) return
    const g = anyG(owner)
    const usedTurn = g.yangwanYouyanUsedTurn === state.turnSerial
    const usedDiscard = g.yangwanYouyanUsedDiscard === state.turnSerial
    if (usedTurn && (state.turnPhase !== TurnPhase.DISCARD || usedDiscard)) return
    if (g.yangwanYouyanPending) return
    const lostSuits = new Set(cards.map((c) => c.suit))
    const missingSuits = SUIT_ORDER.filter((s) => !lostSuits.has(s))
    if (missingSuits.length === 0) return
    g.yangwanYouyanPending = true
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: YANGWAN_YOUYAN,
            skillName: '诱言',
            description: `你的牌置入弃牌堆，可从牌堆获得其它花色牌各一张（${missingSuits.map((s) => SUIT_NAMES[s]).join('')}）`,
            mode: 'youyan',
            candidateIndices: missingSuits.map((s) => SUIT_ORDER.indexOf(s)),
            options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【诱言】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANGWAN_YOUYAN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const g = anyG(general)
    g.yangwanYouyanPending = false
    if (String((data as { action?: string }).action ?? 'confirm') === 'decline') return
    const ctx = pendingCtx(pending)
    const missingIdx = (ctx.candidateIndices as number[] | undefined) ?? []
    if (state.turnPhase === TurnPhase.DISCARD) g.yangwanYouyanUsedDiscard = state.turnSerial
    else g.yangwanYouyanUsedTurn = state.turnSerial
    const gained: Card[] = []
    for (const idx of missingIdx) {
        const suit = SUIT_ORDER[idx]
        const deckIdx = state.deck.findIndex((c) => c.suit === suit)
        if (deckIdx < 0) continue
        const [card] = state.deck.splice(deckIdx, 1)
        if (card) gained.push(card)
    }
    general.hand.push(...gained)
    addLog(state, `【${getGeneralName(general)}】【诱言】从牌堆获得${gained.length}张牌${gained.length > 0 ? `（${gained.map((c) => cardFullName(c)).join('、')}）` : ''}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 杨婉【追还】
// ─────────────────────────────────────────────────────────────

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANGWAN_ZHAOHUAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode !== 'zhuihuan_pick') return { error: '未知的追还阶段' }
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? 'confirm') === 'decline') return
    const targetIdx = readTargets(data)[0]
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '请选择一名存活角色' }
    anyG(target).yangwanZhuihuan = { ownerIdx: indexOfGeneral(state, general), sources: [] }
    addLog(state, `【${getGeneralName(general)}】【追还】选择【${getGeneralName(target)}】，其下个准备阶段结算`)
}) as ResponseHandler)

registerDamageAftershock('afterHp', 55, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !attacker || attacker === target) return
    const rec = anyG(target).yangwanZhuihuan
    if (!rec) return
    const idx = indexOfGeneral(state, attacker)
    if (idx >= 0 && !rec.sources.includes(idx)) rec.sources.push(idx)
})

// ─────────────────────────────────────────────────────────────
// 谋杨婉【暝眩】
// ─────────────────────────────────────────────────────────────

export function maybeYangwanMouMingxuanStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, YANGWAN_MOU_MINGXUAN)) return
    if (general.hand.length === 0) return
    const selfIdx = indexOfGeneral(state, general)
    const recorded: number[] = anyG(general).yangwanMouMingxuanRecorded ?? []
    const unrecorded = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && !recorded.includes(i))
    if (unrecorded.length === 0) return
    const X = unrecorded.length
    const chosen: Card[] = []
    const suits = new Set<CardSuit>()
    for (const card of general.hand) {
        if (chosen.length >= X) break
        if (!suits.has(card.suit)) {
            suits.add(card.suit)
            chosen.push(card)
        }
    }
    if (chosen.length === 0) return
    const recipients = [...unrecorded].sort(() => Math.random() - 0.5).slice(0, chosen.length)
    if (recipients.length === 0) return
    for (const card of chosen) {
        const idx = general.hand.findIndex((h) => h.id === card.id)
        if (idx >= 0) general.hand.splice(idx, 1)
    }
    chosen.forEach((card, k) => {
        const r = recipients[k]
        if (r) {
            r.g.hand.push(card)
            addLog(state, `【${getGeneralName(general)}】【暝眩】将${cardFullName(card)}交给【${getGeneralName(r.g)}】`)
        } else {
            general.hand.push(card)
        }
    })
    for (const r of recipients) {
        const hasSlash = r.g.hand.some((c) => isSlashCard(c) || String(c.name) === String(BasicCardName.ATTACK))
        const canGive = r.g.hand.length > 0
        if (!hasSlash && !canGive) continue
        const options: Array<{ action: string; label: string }> = []
        if (hasSlash) options.push({ action: 'slash', label: '对谋杨婉使用一张【杀】，然后记录该角色' })
        if (canGive) options.push({ action: 'give', label: '交给谋杨婉一张牌，并令其摸一张牌' })
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: r.i,
            context: {
                skillId: YANGWAN_MOU_MINGXUAN,
                skillName: '暝眩',
                description: '选择一项：1.对谋杨婉使用一张【杀】，然后记录该角色；2.交给谋杨婉一张牌，并令其摸一张牌',
                mode: 'mingxuan_choose',
                count: selfIdx,
                mandatory: true,
                options,
            },
        })
    }
}

function finishMingxuanGive(state: GameState, giver: GeneralInstance, owner: GeneralInstance, card?: Card): void {
    if (card) {
        owner.hand.push(card)
        addLog(state, `【${getGeneralName(giver)}】交给【${getGeneralName(owner)}】${cardFullName(card)}`)
    }
    const drawn = drawForGeneral(state, owner, 1)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【暝眩】摸${drawn.length}张牌`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANGWAN_MOU_MINGXUAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode !== 'mingxuan_choose') return { error: '未知的暝眩阶段' }
    state.pendingResponseQueue.shift()
    const ownerIdx = Number(ctx.count ?? -1)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'give')
    if (action === 'slash') {
        const card = general.hand.find((c) => isSlashCard(c) || String(c.name) === String(BasicCardName.ATTACK))
        if (card) {
            const idx = general.hand.findIndex((c) => c.id === card.id)
            const res = engineDeps().dispatchCardUse(state, general, card, idx, [owner])
            if (!res || !(res as { error?: string }).error) {
                const rec: number[] = anyG(owner).yangwanMouMingxuanRecorded ?? []
                const gi = indexOfGeneral(state, general)
                if (!rec.includes(gi)) rec.push(gi)
                anyG(owner).yangwanMouMingxuanRecorded = rec
                addLog(state, `【${getGeneralName(owner)}】【暝眩】记录【${getGeneralName(general)}】`)
                return
            }
            addLog(state, `【${getGeneralName(general)}】无法使用【杀】响应【暝眩】，改为选择另一项`)
        }
    }
    if (ownPickableIds(general, true).length > 0) {
        pushPickOwnCardAsk(state, general, {
            skillId: YANGWAN_MOU_MINGXUAN_GIVE,
            skillName: '暝眩',
            description: `交给【${getGeneralName(owner)}】一张牌`,
            count: 1,
            allowEquip: true,
            extraContext: { yangwan_mou_mingxuan_owner_index: ownerIdx },
        })
        return
    }
    finishMingxuanGive(state, general, owner)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, YANGWAN_MOU_MINGXUAN_GIVE, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.yangwan_mou_mingxuan_owner_index ?? -1)]
    if (!owner?.alive) { state.pendingResponseQueue.shift(); return }
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    finishMingxuanGive(state, general, owner, detached as Card)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 谋杨婉【陷仇】
// ─────────────────────────────────────────────────────────────

registerDamageAftershock('afterDamageSettled', 62, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !attacker || !target || attacker === target) return
    if (!target.alive || !hasSkill(target, YANGWAN_MOU_XIANCHOU)) return
    const candidates = aliveIndices(state).filter((i) => i !== indexOfGeneral(state, target) && state.generals[i] !== attacker)
    if (candidates.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: YANGWAN_MOU_XIANCHOU,
            skillName: '陷仇',
            description: '选择一名其他角色（伤害来源除外），令其选择是否弃置一张牌，然后视为对伤害来源使用一张【杀】',
            mode: 'xianchou_pick',
            count: indexOfGeneral(state, attacker),
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: candidates,
            options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【陷仇】`)
})

registerDamageAftershock('afterDamageCard', 55, ({ card, amount }) => {
    if (!card || amount <= 0) return
    if (anyG(card).__xianchou) anyG(card).__xianchouDamaged = true
})

registerSlashSettledHook((state, card) => {
    const mark = anyG(card).__xianchou
    if (!mark) return
    const damaged = anyG(card).__xianchouDamaged === true
    delete anyG(card).__xianchou
    delete anyG(card).__xianchouDamaged
    if (!mark.chose || !damaged) return
    const helper = state.generals[mark.helperIdx]
    const owner = state.generals[mark.ownerIdx]
    if (helper?.alive) {
        const drawn = drawForGeneral(state, helper, 1)
        helper.hand.push(...drawn)
        addLog(state, `【${getGeneralName(helper)}】【陷仇】的【杀】造成过伤害，摸${drawn.length}张牌`)
    }
    if (owner?.alive) {
        const healed = recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【陷仇】回复${healed}点体力`)
    }
})

function finishXianchouSlash(state: GameState, helper: GeneralInstance, ownerIdx: number, attackerIdx: number, chose: boolean): void {
    const attacker = state.generals[attackerIdx]
    if (!attacker?.alive || !helper.alive) return
    const res = engineDeps().useVirtualSlash(state, helper, attackerIdx, {
        noRange: true,
        noLimit: true,
        label: '【陷仇】',
        onCreated: (card: Card) => {
            anyG(card).__xianchou = {
                ownerIdx,
                helperIdx: indexOfGeneral(state, helper),
                chose,
            }
        },
    })
    if (res && (res as { error?: string }).error) {
        addLog(state, `【${getGeneralName(helper)}】【陷仇】的【杀】未能使用：${(res as { error: string }).error}`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANGWAN_MOU_XIANCHOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.mode === 'xianchou_pick') {
        state.pendingResponseQueue.shift()
        if (String((data as { action?: string }).action ?? 'confirm') === 'decline') return
        const helperIdx = readTargets(data)[0]
        const helper = helperIdx !== undefined ? state.generals[helperIdx] : undefined
        const attackerIdx = Number(ctx.count ?? -1)
        const attacker = state.generals[attackerIdx]
        if (!helper?.alive || !attacker?.alive) return { error: '请选择一名存活的其他角色' }
        const options: Array<{ action: string; label: string }> = []
        if (helper.hand.length > 0 || equipCount(helper) > 0) {
            options.push({ action: 'discard', label: '弃置一张牌，然后视为对伤害来源使用一张【杀】' })
        }
        options.push({ action: 'no_discard', label: '不弃置牌，然后视为对伤害来源使用一张【杀】' })
        // 陷仇的后续阶段紧接在伤害后询问之后结算，不能被群伤余下目标插队
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: helperIdx,
            context: {
                skillId: YANGWAN_MOU_XIANCHOU,
                skillName: '陷仇',
                description: '是否弃置一张牌？然后视为对伤害来源使用一张无距离次数限制的普通【杀】',
                mode: 'xianchou_choose',
                count: indexOfGeneral(state, general),
                targetIndices: [attackerIdx],
                options,
            },
        })
        return
    }
    if (ctx.mode === 'xianchou_choose') {
        state.pendingResponseQueue.shift()
        const ownerIdx = Number(ctx.count ?? -1)
        const attackerIdx = ((ctx.targetIndices as number[] | undefined) ?? [])[0]
        const attacker = attackerIdx !== undefined ? state.generals[attackerIdx] : undefined
        const action = String((data as { action?: string }).action ?? 'no_discard')
        if (action === 'discard' && ownPickableIds(general, true).length > 0) {
            pushPickOwnCardAsk(state, general, {
                skillId: YANGWAN_MOU_XIANCHOU_DISCARD,
                skillName: '陷仇',
                description: '弃置一张牌，然后视为对伤害来源使用一张【杀】',
                count: 1,
                allowEquip: true,
                extraContext: {
                    yangwan_mou_xianchou_owner_index: ownerIdx,
                    yangwan_mou_xianchou_attacker_index: attackerIdx ?? -1,
                },
            })
            return
        }
        if (attackerIdx === undefined) return
        finishXianchouSlash(state, general, ownerIdx, attackerIdx, false)
        return
    }
    return { error: '未知的陷仇阶段' }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, YANGWAN_MOU_XIANCHOU_DISCARD, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.yangwan_mou_xianchou_owner_index ?? -1)
    const attackerIdx = Number(ctx.yangwan_mou_xianchou_attacker_index ?? -1)
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    const card = detached as Card
    discardCardsOf(state, general, [card])
    addLog(state, `【${getGeneralName(general)}】弃置${cardFullName(card)}`)
    finishXianchouSlash(state, general, ownerIdx, attackerIdx, true)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 回合钩子（由 turn-start-phase / turn-action-phase / turn-end-phase 调用）
// ─────────────────────────────────────────────────────────────

/** 回合开始时：重置谋赵云【龙胆】每回合额度；处理杨婉【追还】的到期结算 */
export function resetCoopTurnState(state: GameState): void {
    for (const g of state.generals) {
        if (!g) continue
        anyG(g).zhaoyunMouLongdanUsed = false
    }
}

/** 准备阶段：谋张飞【协击】、谋赵云【积著】、杨婉【追还】结算 */
export function maybeCoopTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive) return
    const idx = indexOfGeneral(state, general)

    // 追还：该角色下个准备阶段结算
    const rec = anyG(general).yangwanZhuihuan
    if (rec) {
        delete anyG(general).yangwanZhuihuan
        const sources: number[] = Array.isArray(rec.sources) ? rec.sources : []
        const qualifying = sources
            .map((i) => state.generals[i])
            .filter((g): g is GeneralInstance => !!g && g.alive && g.hp > general.hp)
        if (qualifying.length > 0) {
            const src = qualifying.sort((a, b) => b.hp - a.hp)[0]
            addLog(state, `【${getGeneralName(general)}】的【追还】到期，受到【${getGeneralName(src)}】造成的2点伤害`)
            dealDamage(state, src, general, 2)
        } else {
            const hand = [...general.hand]
            const picked: Card[] = []
            while (picked.length < 2 && hand.length > 0) {
                const r = Math.floor(Math.random() * hand.length)
                picked.push(...hand.splice(r, 1))
            }
            if (picked.length > 0) {
                general.hand = general.hand.filter((c) => !picked.some((p) => p.id === c.id))
                discardCardsOf(state, general, picked)
            }
            addLog(state, `【${getGeneralName(general)}】的【追还】到期，随机弃置${picked.length}张手牌`)
        }
        if (!general.alive) return
    }

    // 准备阶段技能：仅当前回合行动者
    if (state.activeGeneralIndex !== idx) return
    if (state.pendingResponseQueue.length > 0) return

    // 谋张飞【协击】
    if (hasSkill(general, ZHANGFEI_MOU_XIEJI) && anyG(general).zhangfeiMouXiejiAskedTurn !== state.turnSerial) {
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== idx && g.hand.length > 0)
            .map(({ i }) => i)
        if (candidates.length > 0 && initiatorHasXieliCard(general)) {
            anyG(general).zhangfeiMouXiejiAskedTurn = state.turnSerial
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: idx,
                context: {
                    skillId: ZHANGFEI_MOU_XIEJI,
                    skillName: '协击',
                    description: '准备阶段：选择一名有手牌的其他角色协力',
                    mode: 'xieji_partner',
                    candidateIndices: candidates,
                },
            })
            addLog(state, `【${getGeneralName(general)}】【协击】选择一名其他角色协力`)
            return
        }
    }

    // 谋赵云【积著】
    if (hasSkill(general, ZHAOYUN_MOU_JIZHU) && anyG(general).zhaoyunMouJizhuAskedTurn !== state.turnSerial) {
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== idx && g.hand.length > 0)
            .map(({ i }) => i)
        if (candidates.length > 0 && initiatorHasXieliCard(general)) {
            anyG(general).zhaoyunMouJizhuAskedTurn = state.turnSerial
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: idx,
                context: {
                    skillId: ZHAOYUN_MOU_JIZHU,
                    skillName: '积著',
                    description: '准备阶段：选择一名有手牌的其他角色协力',
                    mode: 'jizhu_partner',
                    candidateIndices: candidates,
                },
            })
            addLog(state, `【${getGeneralName(general)}】【积著】选择一名其他角色协力`)
        }
    }
}

/** 结束阶段：杨婉【追还】选择目标 */
export function maybeCoopEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, YANGWAN_ZHAOHUAN)) return
    if (anyG(general).yangwanZhuihuanAskedTurn === state.turnSerial) return
    anyG(general).yangwanZhuihuanAskedTurn = state.turnSerial
    const candidates = aliveIndices(state)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: YANGWAN_ZHAOHUAN,
            skillName: '追还',
            description: '结束阶段：选择一名角色，其下个准备阶段结算',
            mode: 'zhuihuan_pick',
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: candidates,
            options: [{ action: 'confirm', label: '确定' }, { action: 'decline', label: '不发动' }],
        },
    })
    addLog(state, `【${getGeneralName(general)}】【追还】选择一名角色`)
}
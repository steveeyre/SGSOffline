/**
 * 技能实现：王粲（散文 / 七哀 / 登楼）。
 *
 * 散文：每回合限一次，获得牌时若已有同名牌，可展示并弃置新获得的同名牌，摸两倍于弃置数的牌。
 * 七哀：限定技，进入濒死时令所有其他角色同时交给自己一张牌。
 * 登楼：限定技，结束阶段若没有手牌，观看牌堆顶四张，获得基本牌，按任意顺序使用非基本牌（不能用则弃置）。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { ensureDeck } from '../deck'
import { registerSkillResponse } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { registerCardGainHook } from './card-gain-hooks'
import { registerDyingAskHook } from './dying-hooks'
import { registerPhaseEndHook } from './phase-end-hooks'
import { borrowSwordPairOk, cardUseInfoOutsideAction } from '../legal-actions'
import { askPickCard } from './skill-primitives'
import { detachCardFromHandOrEquip, discardCardsOf, hasSkill } from './base'
import { drawForGeneral } from './damage'

const SANWEN = 'wangcan_sanwen'
const QIAI = 'wangcan_qiai'
const DENGLOU = 'wangcan_denglou'

let advanceTurnImpl: (state: GameState) => void = () => undefined
let dispatchCardUseImpl: (
    state: GameState,
    user: GeneralInstance,
    card: Card,
    cardIndexInHand: number,
    targets: GeneralInstance[],
) => unknown = () => undefined

export function initWangcanSkills(deps: {
    advanceTurnGuarded: (state: GameState) => void
    dispatchCardUse: (
        state: GameState,
        user: GeneralInstance,
        card: Card,
        cardIndexInHand: number,
        targets: GeneralInstance[],
    ) => unknown
}): void {
    advanceTurnImpl = deps.advanceTurnGuarded
    dispatchCardUseImpl = deps.dispatchCardUse
}

function readFirstCardId(data: unknown): string | undefined {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined)?.[0] ?? d.cardId
    return raw === undefined ? undefined : String(raw)
}

// ─────────────────────────────────────────────────────────────
// 散文
// ─────────────────────────────────────────────────────────────

registerCardGainHook((state, receiver, addedCardIds) => {
    if (!receiver.alive || !hasSkill(receiver, SANWEN)) return
    if (receiver.wangcanSanwenTurn === state.turnSerial) return
    if (addedCardIds.length === 0) return
    const addedSet = new Set(addedCardIds)
    const added = receiver.hand.filter(c => addedSet.has(c.id))
    const existing = receiver.hand.filter(c => !addedSet.has(c.id))
    const discardIds: string[] = []
    const showIds: string[] = []
    for (const card of added) {
        const same = existing.filter(c => c.name === card.name)
        if (same.length === 0) continue
        discardIds.push(card.id)
        for (const c of same) if (!showIds.includes(c.id)) showIds.push(c.id)
    }
    if (discardIds.length === 0) return
    // 同牌名可能有别的获得钩子/询问正在处理，放到队首立即询问
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(receiver),
        context: {
            skillId: SANWEN,
            skillName: '散文',
            description: `是否发动【散文】？展示已有的同名牌，弃置新获得的${discardIds.length}张同名牌并摸${discardIds.length * 2}张牌`,
            options: [
                { action: 'confirm', label: '发动散文' },
                { action: 'decline', label: '取消' },
            ],
            wangcan_sanwen_ownerIndex: state.generals.indexOf(receiver),
            wangcan_sanwen_discardIds: discardIds,
            wangcan_sanwen_showIds: showIds,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SANWEN, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String((data as Record<string, unknown>).action ?? '')
    if (action === 'decline' || action === 'cancel') return
    const owner = state.generals[pendingCtx(pending).wangcan_sanwen_ownerIndex ?? -1]
    if (!owner || owner !== general || !owner.alive) return
    if (owner.wangcanSanwenTurn === state.turnSerial) return
    const idSet = new Set(pendingCtx(pending).wangcan_sanwen_discardIds ?? [])
    const cards = owner.hand.filter(c => idSet.has(c.id))
        .filter(c => owner.hand.some(o => o.id !== c.id && !idSet.has(o.id) && o.name === c.name))
    if (cards.length === 0) return
    const shown: Card[] = []
    for (const c of cards) {
        const same = owner.hand.filter(o => o.id !== c.id && !idSet.has(o.id) && o.name === c.name)
        for (const s of same) if (!shown.some(x => x.id === s.id)) shown.push(s)
    }
    // 先走弃牌原语（尊重鸾锁等「不能弃置手牌」效果），再把真正进弃牌堆的从手牌移除
    discardCardsOf(state, owner, cards)
    const discarded = cards.filter(c => state.discard.some(x => x.id === c.id))
    for (const c of discarded) {
        const idx = owner.hand.findIndex(h => h.id === c.id)
        if (idx >= 0) owner.hand.splice(idx, 1)
    }
    if (discarded.length === 0) return
    owner.wangcanSanwenTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】发动【散文】，展示${shown.map(cardFullName).join('、')}，弃置${discarded.map(cardFullName).join('、')}`)
    const drawn = drawForGeneral(state, owner, discarded.length * 2)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【散文】摸了${drawn.length}张牌`)
})

// ─────────────────────────────────────────────────────────────
// 七哀
// ─────────────────────────────────────────────────────────────

function qiaiGivers(state: GameState, owner: GeneralInstance): number[] {
    const selfIdx = state.generals.indexOf(owner)
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => idx !== selfIdx && g.alive && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
        .map(({ idx }) => idx)
}

function resolveQiaiNext(state: GameState, ownerIdx: number, givers: number[]): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    let rest = [...givers]
    while (rest.length > 0) {
        const giverIdx = rest[0]
        const giver = state.generals[giverIdx]
        const ids = giver?.alive
            ? [...giver.hand.map(c => c.id), ...Object.values(giver.equip).filter((c): c is Card => !!c).map(c => c.id)]
            : []
        if (!giver?.alive || ids.length === 0) {
            rest = rest.slice(1)
            continue
        }
        askPickCard(state, giver, QIAI, '七哀', `交给【${getGeneralName(owner)}】一张牌`, {
            count: 1,
            mode: 'give',
            candidateCardIds: ids,
            immediate: true,
            extra: {
                wangcan_qiai_ownerIndex: ownerIdx,
                wangcan_qiai_givers: rest,
            },
        })
        return
    }
}

registerDyingAskHook(100, (state, target, askOrder) => {
    if (!target.alive || !hasSkill(target, QIAI)) return
    if (target.usedLimitedSkills?.includes(QIAI)) return
    if (qiaiGivers(state, target).length === 0) return
    const ownerIdx = state.generals.indexOf(target)
    const pending = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: QIAI,
            skillName: '七哀',
            description: '是否发动限定技【七哀】？令所有其他角色同时交给你一张牌',
            options: [
                { action: 'confirm', label: '发动七哀' },
                { action: 'decline', label: '取消' },
            ],
            wangcan_qiai_ownerIndex: ownerIdx,
        },
    }
    // 排在当前求桃询问之前
    state.pendingResponseQueue.unshift(pending)
    void askOrder
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, QIAI, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String((data as Record<string, unknown>).action ?? '')
    if (action === 'decline' || action === 'cancel') return
    const ownerIdx = pendingCtx(pending).wangcan_qiai_ownerIndex ?? state.generals.indexOf(general)
    const owner = state.generals[ownerIdx]
    if (!owner || owner !== general || !owner.alive || !hasSkill(owner, QIAI)) return
    if (owner.usedLimitedSkills?.includes(QIAI)) return
    if (!owner.usedLimitedSkills) owner.usedLimitedSkills = []
    owner.usedLimitedSkills.push(QIAI)
    addLog(state, `【${getGeneralName(owner)}】发动限定技【七哀】`)
    resolveQiaiNext(state, ownerIdx, qiaiGivers(state, owner))
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QIAI, (state, general, pending, data) => {
    const givers = pendingCtx(pending).wangcan_qiai_givers ?? []
    if (givers.length === 0 || givers[0] !== state.generals.indexOf(general)) {
        return { error: '七哀：当前不是待交牌角色' }
    }
    const cardId = readFirstCardId(data)
    if (!cardId) return { error: '七哀：请选择一张牌' }
    const ownerIdx = pendingCtx(pending).wangcan_qiai_ownerIndex ?? -1
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return { error: '七哀：发动者已不在场' }
    const result = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in result) return { error: `七哀：${result.error}` }
    state.pendingResponseQueue.shift()
    owner.hand.push(result)
    addLog(state, `【${getGeneralName(general)}】因【${getGeneralName(owner)}】【七哀】交给其一张牌`)
    resolveQiaiNext(state, ownerIdx, givers.slice(1))
    return
})

// ─────────────────────────────────────────────────────────────
// 登楼
// ─────────────────────────────────────────────────────────────

function denglouCanUse(state: GameState, owner: GeneralInstance, card: Card): boolean {
    if (card.category === CardCategory.BASIC) return false
    if (card.category === CardCategory.TRICK && card.name === TrickCardName.NEGATE) return false
    if (state.discard.some(c => c.id === card.id)) return false
    if (card.name === TrickCardName.BORROW_SWORD) {
        return denglouBorrowPairs(state, owner, card).length > 0
    }
    return cardUseInfoOutsideAction(state, owner, card).usable
}

function denglouBorrowPairs(state: GameState, owner: GeneralInstance, card: Card): number[][] {
    const pairs: number[][] = []
    for (let i = 0; i < state.generals.length; i++) {
        for (let j = 0; j < state.generals.length; j++) {
            if (i === j) continue
            if (borrowSwordPairOk(state, owner, card, i, j)) pairs.push([i, j])
        }
    }
    return pairs
}

function discardDenglouCards(state: GameState, owner: GeneralInstance, cards: Card[]): void {
    if (cards.length === 0) return
    for (const c of cards) {
        const idx = owner.hand.findIndex(h => h.id === c.id)
        if (idx >= 0) owner.hand.splice(idx, 1)
    }
    discardCardsOf(state, owner, cards)
    addLog(state, `【${getGeneralName(owner)}】【登楼】弃置${cards.map(cardFullName).join('、')}`)
}

function continueDenglou(state: GameState, ownerIdx: number, remaining: Card[]): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const rest = remaining.filter(c => !state.discard.some(d => d.id === c.id))
    if (rest.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【登楼】结算完毕`)
        advanceTurnImpl(state)
        return
    }
    const usable = rest.filter(c => denglouCanUse(state, owner, c))
    if (usable.length === 0) {
        discardDenglouCards(state, owner, rest)
        advanceTurnImpl(state)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: DENGLOU,
            skillName: '登楼',
            description: `按任意顺序使用一张非基本牌（还有${rest.length}张待处理；不能使用的牌最后弃置）`,
            options: usable.map(c => ({ action: `use:${c.id}`, label: `使用${cardFullName(c)}` })),
            wangcan_denglou_ownerIndex: ownerIdx,
            wangcan_denglou_stage: 'choose',
            wangcan_denglou_remaining: rest,
        },
    })
}

function useDenglouCard(
    state: GameState,
    ownerIdx: number,
    card: Card,
    targets: GeneralInstance[],
    remaining: Card[],
): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    // 临时置于手牌末尾，复用正常用牌入口（距离/次数/合法性均按正常用牌校验）
    owner.hand.push(card)
    const cardIdx = owner.hand.length - 1
    const useTargets = targets.filter(t => t?.alive)
    const res = dispatchCardUseImpl(state, owner, card, cardIdx, useTargets)
    const failed = !!res && typeof res === 'object' && 'error' in (res as Record<string, unknown>)
    if (failed) {
        const stillInHand = owner.hand.findIndex(c => c.id === card.id)
        if (stillInHand >= 0) owner.hand.splice(stillInHand, 1)
        if (!state.discard.some(c => c.id === card.id)
            && !Object.values(owner.equip).some(c => c?.id === card.id)) {
            discardCardsOf(state, owner, [card])
        }
        addLog(state, `【${getGeneralName(owner)}】【登楼】无法使用${cardFullName(card)}，置入弃牌堆`)
        continueDenglou(state, ownerIdx, remaining)
        return
    }
    const targetText = useTargets.length > 0
        ? `，目标：${useTargets.map(t => `【${getGeneralName(t)}】`).join('、')}`
        : ''
    addLog(state, `【${getGeneralName(owner)}】【登楼】使用${cardFullName(card)}${targetText}`)
    continueDenglou(state, ownerIdx, remaining)
}

function beginDenglouUse(
    state: GameState,
    ownerIdx: number,
    card: Card,
    remaining: Card[],
): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (card.name === TrickCardName.BORROW_SWORD) {
        const pairs = denglouBorrowPairs(state, owner, card)
        if (pairs.length === 0) {
            discardDenglouCards(state, owner, [card])
            continueDenglou(state, ownerIdx, remaining)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: DENGLOU,
                skillName: '登楼',
                description: '选择【借刀杀人】的两名目标：持武器者与【杀】的目标',
                options: pairs.map(([h, v]) => ({
                    action: `pair:${h}:${v}`,
                    label: `令【${getGeneralName(state.generals[h])}】对【${getGeneralName(state.generals[v])}】使用【杀】`,
                })),
                wangcan_denglou_ownerIndex: ownerIdx,
                wangcan_denglou_stage: 'borrow',
                wangcan_denglou_cardId: card.id,
                wangcan_denglou_remaining: [card, ...remaining],
                wangcan_denglou_borrowPairs: pairs,
            },
        })
        return
    }
    const info = cardUseInfoOutsideAction(state, owner, card)
    if (!info.usable) {
        discardDenglouCards(state, owner, [card])
        continueDenglou(state, ownerIdx, remaining)
        return
    }
    if (info.targets.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: `${DENGLOU}_target`,
                skillName: '登楼',
                description: `为${cardFullName(card)}选择目标`,
                candidateIndices: info.targets,
                wangcan_denglou_ownerIndex: ownerIdx,
                wangcan_denglou_cardId: card.id,
                wangcan_denglou_remaining: [card, ...remaining],
            },
        })
        return
    }
    useDenglouCard(state, ownerIdx, card, [], remaining)
}

registerPhaseEndHook((state) => {
    const owner = state.generals[state.activeGeneralIndex]
    if (!owner?.alive || !hasSkill(owner, DENGLOU)) return
    if (owner.usedLimitedSkills?.includes(DENGLOU)) return
    if (owner.hand.length > 0) return
    if (state.deck.length + state.discard.length === 0) return
    const ownerIdx = state.generals.indexOf(owner)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: DENGLOU,
            skillName: '登楼',
            description: '结束阶段且你没有手牌，是否发动限定技【登楼】？观看牌堆顶四张牌，获得其中基本牌并使用非基本牌',
            options: [
                { action: 'confirm', label: '发动登楼' },
                { action: 'decline', label: '取消' },
            ],
            wangcan_denglou_ownerIndex: ownerIdx,
            wangcan_denglou_stage: 'initial',
        },
    })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DENGLOU, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = ctx.wangcan_denglou_ownerIndex ?? state.generals.indexOf(general)
    const owner = state.generals[ownerIdx]
    const d = data as Record<string, unknown>
    const action = String(d.action ?? '')
    const stage = ctx.wangcan_denglou_stage ?? 'initial'

    if (stage === 'choose') {
        if (!owner?.alive || owner !== general) return
        const remaining = ctx.wangcan_denglou_remaining ?? []
        if (action === 'decline' || action === 'cancel') {
            state.pendingResponseQueue.shift()
            discardDenglouCards(state, owner, remaining)
            advanceTurnImpl(state)
            return
        }
        const cardId = action.startsWith('use:') ? action.slice(4) : ''
        const card = remaining.find(c => c.id === cardId)
        if (!card) return
        if (!denglouCanUse(state, owner, card)) {
            // 选项已过期：保持询问由调用方刷新；这里直接按不可用弃置避免卡死
            state.pendingResponseQueue.shift()
            discardDenglouCards(state, owner, [card])
            continueDenglou(state, ownerIdx, remaining.filter(c => c.id !== card.id))
            return
        }
        state.pendingResponseQueue.shift()
        beginDenglouUse(state, ownerIdx, card, remaining.filter(c => c.id !== card.id))
        return
    }

    if (stage === 'borrow') {
        if (!owner?.alive || owner !== general) return
        const cardId = ctx.wangcan_denglou_cardId ?? ''
        const card = (ctx.wangcan_denglou_remaining ?? []).find(c => c.id === cardId)
            ?? owner.hand.find(c => c.id === cardId)
        if (!card) {
            state.pendingResponseQueue.shift()
            continueDenglou(state, ownerIdx, ctx.wangcan_denglou_remaining ?? [])
            return
        }
        if (!action.startsWith('pair:')) return
        const [, hi, vi] = action.split(':')
        const h = Number(hi)
        const v = Number(vi)
        const allowed = ctx.wangcan_denglou_borrowPairs ?? denglouBorrowPairs(state, owner, card)
        if (!allowed.some(p => p[0] === h && p[1] === v)) return
        const holder = state.generals[h]
        const victim = state.generals[v]
        if (!holder?.alive || !victim?.alive) return
        state.pendingResponseQueue.shift()
        useDenglouCard(state, ownerIdx, card, [holder, victim],
            (ctx.wangcan_denglou_remaining ?? []).filter(c => c.id !== card.id))
        return
    }

    // initial
    state.pendingResponseQueue.shift()
    if (!owner?.alive || owner !== general) {
        advanceTurnImpl(state)
        return
    }
    if (action === 'decline' || action === 'cancel') {
        advanceTurnImpl(state)
        return
    }
    if (!hasSkill(owner, DENGLOU) || owner.usedLimitedSkills?.includes(DENGLOU)
        || owner.hand.length > 0) {
        advanceTurnImpl(state)
        return
    }
    if (!owner.usedLimitedSkills) owner.usedLimitedSkills = []
    owner.usedLimitedSkills.push(DENGLOU)
    addLog(state, `【${getGeneralName(owner)}】发动限定技【登楼】`)
    const top: Card[] = []
    while (top.length < 4) {
        ensureDeck(state)
        const card = state.deck.shift()
        if (!card) break
        top.push(card)
    }
    if (top.length === 0) {
        advanceTurnImpl(state)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【登楼】观看牌堆顶的${top.length}张牌`)
    const basics = top.filter(c => c.category === CardCategory.BASIC)
    const nonBasics = top.filter(c => c.category !== CardCategory.BASIC)
    if (basics.length > 0) {
        owner.hand.push(...basics)
        addLog(state, `【${getGeneralName(owner)}】【登楼】获得其中的基本牌：${basics.map(cardFullName).join('、')}`)
    }
    if (nonBasics.length === 0) {
        advanceTurnImpl(state)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: DENGLOU,
            skillName: '登楼',
            description: `按任意顺序使用一张非基本牌（还有${nonBasics.length}张待处理；不能使用的牌最后弃置）`,
            options: (() => {
                const usable = nonBasics.filter(c => denglouCanUse(state, owner, c))
                return usable.map(c => ({ action: `use:${c.id}`, label: `使用${cardFullName(c)}` }))
            })(),
            wangcan_denglou_ownerIndex: ownerIdx,
            wangcan_denglou_stage: 'choose',
            wangcan_denglou_remaining: nonBasics,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${DENGLOU}_target`, (state, general, pending, data) => {
    if (!general.alive) return
    const ctx = pendingCtx(pending)
    const owner = state.generals[ctx.wangcan_denglou_ownerIndex ?? state.generals.indexOf(general)]
    if (!owner || owner !== general) return
    const remaining = ctx.wangcan_denglou_remaining ?? []
    const card = remaining.find(c => c.id === ctx.wangcan_denglou_cardId)
    if (!card) {
        state.pendingResponseQueue.shift()
        continueDenglou(state, state.generals.indexOf(owner), remaining.filter(c => c.id !== ctx.wangcan_denglou_cardId))
        return
    }
    if (String(data.action ?? '') === 'decline' || String(data.action ?? '') === 'cancel') return
    const pickIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const allowed = cardUseInfoOutsideAction(state, owner, card).targets
    if (pickIdx === undefined || !allowed.includes(pickIdx)) return
    const target = state.generals[pickIdx]
    if (!target?.alive) return
    state.pendingResponseQueue.shift()
    useDenglouCard(state, state.generals.indexOf(owner), card, [target], remaining.filter(c => c.id !== card.id))
})
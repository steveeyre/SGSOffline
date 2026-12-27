/**
 * 技能实现：族荀淑（神君 / 八龙）、族荀灌（遁迹 / 云影）。
 *
 * 口径说明（原文见 generals.ts，差异处在此标注）：
 *
 * 神君（族荀淑）
 *   - 任意角色使用【杀】或普通锦囊牌后，若荀淑手牌中有同名牌，询问是否展示并记为“神君”；
 *     记录挂在 shenjunCards / shenjunNames 上，牌离开手牌后记录保留但不再参与转化（与官方 FAQ 一致）。
 *   - 原文「本阶段结束时，你可以将 X 张牌当任意神君牌使用」：本实现把可用时点放到**荀淑自己的出牌阶段**
 *     （见 CHANGELOG 的差异说明）。使用时一次性消耗手里仍在的“神君”牌（X = 这些牌的数量），
 *     当作任一已记录的牌名使用；【杀】走虚拟杀，锦囊走 executeVirtualTrick。
 *
 * 八龙（族荀淑）
 *   - 每回合体力首次变化后（compare turnSerial），若手牌里锦囊牌数量严格多于基本牌与装备牌，
 *     展示手牌并摸至存活角色数。
 *
 * 遁迹（族荀灌）
 *   - 每回合首次使用黑色牌后，令一名角色用一张手牌与此牌交换；只要指定目标就记下
 *     「上次遁迹目标」（供云影读取），无论目标是否真的失去/获得了牌。
 *   - 目标无手牌时不执行交换；所用牌未进入弃牌堆（装备牌、延时锦囊、被蹈节回收等）时，
 *     目标只弃一张手牌、拿不到此牌（荀灌也拿不到该手牌）。
 *
 * 云影（族荀灌）
 *   - 每个结束阶段检查上次遁迹目标本回合的两项状态：
 *     ① 扣减过体力（HP 减少，含失去体力与伤害）→ 荀灌将所有黑色手牌当无距离限制的【杀】使用
 *        （一次性消耗这些黑牌，指定一名其他角色）；
 *     ② 失去过手牌（弃置 / 交给他人等不因使用的失去）→ 将手牌摸至 X 张，
 *        X = 本回合进入弃牌堆的黑色牌数，至多 5。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerCardStateSyncHook } from './card-state-sync-hooks'
import { registerCardUsedHook } from './card-used-hooks'
import { registerResponseCardUseHook } from './response-card-use-hooks'
import { registerPhaseEndHook } from './phase-end-hooks'
import { registerHpChangeHook, currentPhaseKey, discardCardsOf, getCentralCards, hasSkill, indexOfGeneral, markCentralCard } from './base'
import { detachCardFromHandOrEquip } from './base'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'

export const SHENJUN = 'xunshu_zu_shenjun'
export const BALONG = 'xunshu_zu_balong'
export const DUNJI = 'xunguan_zu_dunji'
export const YUNYING = 'xunguan_zu_yunying'

interface XunshuZuDeps {
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
}

let deps: XunshuZuDeps = {
    executeVirtualTrick: () => undefined,
    useVirtualSlash: () => ({ error: '技能依赖未初始化' }),
    slashTargetIndices: () => [],
    trickTargetIndices: () => [],
}

export function initXunshuZuSkills(d: XunshuZuDeps): void {
    deps = d
}

const SLASH_NAMES = new Set<string>([
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE,
])

const TRICKS_NEED_TARGET = new Set<string>([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN, TrickCardName.BORROW_SWORD,
])

const CARD_NAME_LABEL: Partial<Record<string, string>> = {
    [BasicCardName.ATTACK]: '杀',
    [BasicCardName.FIRE_SLASH]: '火【杀】',
    [BasicCardName.THUNDER_SLASH]: '雷【杀】',
    [BasicCardName.ICE_SLASH]: '冰【杀】',
    [BasicCardName.ASSASSINATE]: '刺杀',
    [TrickCardName.DRAW_TWO]: '无中生有',
    [TrickCardName.DISMANTLE]: '过河拆桥',
    [TrickCardName.STEAL]: '顺手牵羊',
    [TrickCardName.DUEL]: '决斗',
    [TrickCardName.BARBARIANS]: '南蛮入侵',
    [TrickCardName.ARROWS]: '万箭齐发',
    [TrickCardName.PEACH_GARDEN]: '桃园结义',
    [TrickCardName.HARVEST]: '五谷丰登',
    [TrickCardName.FIRE_ATTACK]: '火攻',
    [TrickCardName.IRON_CHAIN]: '铁索连环',
    [TrickCardName.BORROW_SWORD]: '借刀杀人',
}

const labelOfName = (name: string) => CARD_NAME_LABEL[name] ?? name

// ═════════════════════════════════════════════════════════════
// 族荀淑 · 神君
// ═════════════════════════════════════════════════════════════

function noteShenjunCardUsed(state: GameState, user: GeneralInstance, card: Card): void {
    const isSlash = SLASH_NAMES.has(String(card.name))
    const isInstantTrick = card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
    if (!isSlash && !isInstantTrick) return
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, SHENJUN)) continue
        const same = g.hand.filter(c => c.name === card.name)
        if (same.length === 0) continue
        askSkill(state, g, SHENJUN, '神君',
            `【${getGeneralName(user)}】使用了${cardFullName(card)}：可将手里${same.length}张同名牌记为“神君”`,
            {
                xunshu_zu_shenjun_ids: same.map(c => c.id),
                xunshu_zu_shenjun_name: String(card.name),
            })
    }
}

registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card): void => {
    noteShenjunCardUsed(state, user, card)
})
// 响应牌（出闪 / 桃 / 无懈等）不走 dispatchCardUse：无懈可击等普通锦囊同样触发神君。
// 响应杀会走 handleSlashUse → notifySlashSettled → runCardUsedHooks，这里跳过避免重复。
registerResponseCardUseHook((state: GameState, user: GeneralInstance, card: Card): void => {
    if (SLASH_NAMES.has(String(card.name))) return
    noteShenjunCardUsed(state, user, card)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SHENJUN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SHENJUN)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const ids = ctx.xunshu_zu_shenjun_ids ?? []
    const name = ctx.xunshu_zu_shenjun_name ?? ''
    if (!name) return
    const kept = ids.filter(id => general.hand.some(c => c.id === id))
    if (kept.length === 0) return
    general.shenjunCards = [...new Set([...(general.shenjunCards ?? []), ...kept])]
    general.shenjunNames = [...new Set([...(general.shenjunNames ?? []), name])]
    addLog(state, `【${getGeneralName(general)}】【神君】展示${kept.map(id => cardFullName(general.hand.find(c => c.id === id)!)).join('、')}，记为“神君”`)
}) as ResponseHandler)

/** 神君：任意阶段结束时，把仍在手里的“神君”牌当任一已记录牌名使用（每阶段一次） */
registerPhaseEndHook((state: GameState): void => {
    const phaseKey = currentPhaseKey(state)
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, SHENJUN)) continue
        if (general.shenjunPhaseKey === phaseKey) continue
        const marks = (general.shenjunCards ?? []).filter(id => general.hand.some(c => c.id === id))
        if (marks.length === 0) continue
        const names = [...new Set(general.shenjunNames ?? [])]
        if (names.length === 0) continue
        general.shenjunPhaseKey = phaseKey
        const options = names.map((n, i) => ({
            action: `shenjun_${i}`,
            label: `将${marks.length}张“神君”牌当【${labelOfName(n)}】使用`,
        }))
        options.push({ action: 'decline', label: '不发动' })
        askSkill(state, general, `${SHENJUN}_use`, '神君',
            `阶段结束时可将${marks.length}张“神君”牌当已记录的牌使用`,
            { xunshu_zu_shenjun_names: names, options })
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${SHENJUN}_use`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SHENJUN)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('shenjun_')) return
    const idx = Number(action.slice('shenjun_'.length))
    const names = ctx.xunshu_zu_shenjun_names ?? []
    const name = names[idx]
    if (!name) return
    const marks = (general.shenjunCards ?? []).filter(id => general.hand.some(c => c.id === id))
    if (marks.length === 0) return
    const paid: Card[] = []
    for (const id of marks) {
        const removed = detachCardFromHandOrEquip(state, general, id)
        if ('error' in removed) continue
        paid.push(removed)
    }
    if (paid.length === 0) return
    state.discard.push(...paid)
    addLog(state, `【${getGeneralName(general)}】【神君】将${paid.map(c => cardFullName(c)).join('、')}当【${labelOfName(name)}】使用`)
    resolveShenjunUse(state, general, name, paid[0])
}) as ResponseHandler)

function resolveShenjunUse(state: GameState, general: GeneralInstance, name: string, sample: Card): void {
    if (SLASH_NAMES.has(name)) {
        const cands = deps.slashTargetIndices(state, general)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【神君】没有合法【杀】目标`)
            return
        }
        askChooseTarget(state, general, `${SHENJUN}_target`, '神君', '选择【杀】的目标', cands, {
            xunshu_zu_shenjun_trick: '',
            xunshu_zu_shenjun_suit: sample.suit,
            xunshu_zu_shenjun_value: sample.value,
        })
        return
    }
    const trick = name as TrickCardName
    if (TRICKS_NEED_TARGET.has(name)) {
        const cands = deps.trickTargetIndices(state, general, trick)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【神君】没有合法锦囊目标`)
            return
        }
        askChooseTarget(state, general, `${SHENJUN}_target`, '神君',
            `选择【${labelOfName(name)}】的目标`, cands, {
                xunshu_zu_shenjun_trick: trick,
                xunshu_zu_shenjun_suit: sample.suit,
                xunshu_zu_shenjun_value: sample.value,
            })
        return
    }
    deps.executeVirtualTrick(state, general, trick, sample.suit, sample.value, [], true)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${SHENJUN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SHENJUN)
    const cands = ctx.candidateIndices ?? []
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const trick = ctx.xunshu_zu_shenjun_trick ?? ''
    const suit = ctx.xunshu_zu_shenjun_suit ?? CardSuit.SPADE
    const value = ctx.xunshu_zu_shenjun_value ?? 1
    if (!trick) {
        const result = deps.useVirtualSlash(state, general, idx, { label: '（神君）' })
        if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】【神君】${result.error}`)
        return
    }
    deps.executeVirtualTrick(state, general, trick as TrickCardName, suit, value, [idx], true)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 族荀淑 · 八龙
// ═════════════════════════════════════════════════════════════

registerHpChangeHook((state: GameState, general: GeneralInstance, before: number, after: number): void => {
    if (!general.alive || !hasSkill(general, BALONG)) return
    if (before === after) return
    if (general.balongTurn === state.turnSerial) return
    general.balongTurn = state.turnSerial
    const count = { basic: 0, trick: 0, equip: 0 }
    for (const c of general.hand) {
        if (c.category === CardCategory.BASIC) count.basic += 1
        else if (c.category === CardCategory.TRICK) count.trick += 1
        else if (c.category === CardCategory.EQUIPMENT) count.equip += 1
    }
    if (!(count.trick > count.basic && count.trick > count.equip)) return
    addLog(state, `【${getGeneralName(general)}】【八龙】展示手牌（${general.hand.map(c => cardFullName(c)).join('、') || '无'}）`)
    const alive = state.generals.filter(g => g.alive).length
    if (general.hand.length >= alive) return
    const drawn = drawForGeneral(state, general, alive - general.hand.length)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【八龙】将手牌摸至${alive}张，摸${drawn.length}张牌`)
})

// ═════════════════════════════════════════════════════════════
// 族荀灌 · 遁迹
// ═════════════════════════════════════════════════════════════

function noteDunjiCardUsed(state: GameState, user: GeneralInstance, card: Card): void {
    if (!user.alive || !hasSkill(user, DUNJI)) return
    if (!isBlackCard(card)) return
    if (user.dunjiTurn === state.turnSerial) return
    user.dunjiTurn = state.turnSerial
    // 「令一名角色」：无手牌的角色也可以指定；指定即获得遁迹标记，只是不执行交换。
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    // 转化牌（如奇策）可能由多张实体牌组成：记录全部实体牌，结算交换时整体处理。
    const cardIds = card.linkedCardIds?.length ? [...card.linkedCardIds] : [card.id]
    addLog(state, `【${getGeneralName(user)}】【遁迹】令一名角色用一张手牌与${cardFullName(card)}交换`)
    askChooseTarget(state, user, DUNJI, '遁迹', `令一名角色用一张手牌与${cardFullName(card)}交换`, candidates, {
        xunguan_zu_dunji_cardId: cardIds[0],
        xunguan_zu_dunji_cardIds: cardIds,
    })
}

registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card): void => {
    noteDunjiCardUsed(state, user, card)
})
// 回合外响应黑牌同样算「每回合首次使用黑色牌」；响应杀由 handleSlashUse 结算后统一触发，已覆盖。
registerResponseCardUseHook((state: GameState, user: GeneralInstance, card: Card): void => {
    if (SLASH_NAMES.has(String(card.name))) return
    noteDunjiCardUsed(state, user, card)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, DUNJI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DUNJI)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive) {
        addLog(state, `【${getGeneralName(general)}】【遁迹】目标已失效，本次不交换`)
        return
    }
    const target = state.generals[idx]
    const ownerIdx = indexOfGeneral(state, general)
    // 只要指定目标就记下「上次遁迹目标」，即使目标无手牌或所用牌已无法交换。
    general.dunjiTargetIdx = idx
    target.dunjiOwnerIdx = ownerIdx
    const cardId = ctx.xunguan_zu_dunji_cardId ?? ''
    const rawCardIds = ctx.xunguan_zu_dunji_cardIds
    const cardIds = Array.isArray(rawCardIds) && rawCardIds.length > 0 ? rawCardIds : [cardId]
    if (target.hand.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【遁迹】指定【${getGeneralName(target)}】，其无手牌，不执行交换`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: idx,
        context: {
            skillId: DUNJI,
            skillName: '遁迹',
            description: '选择一张手牌与遁迹所用的牌交换（此牌未进入弃牌堆时只弃置该手牌）',
            count: 1,
            minCount: 1,
            candidateCardIds: target.hand.map(c => c.id),
            xunguan_zu_dunji_cardId: cardId,
            xunguan_zu_dunji_cardIds: cardIds,
            xunguan_zu_dunji_ownerIdx: ownerIdx,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, DUNJI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DUNJI)
    const ids = (data.cardIds as string[] | undefined) ?? []
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const picked = general.hand.find(c => c.id === ids[0])
    if (!picked) return { error: '手牌中没有此牌' }
    const ownerIdx = ctx.xunguan_zu_dunji_ownerIdx ?? -1
    const owner = state.generals[ownerIdx]
    const cardId = ctx.xunguan_zu_dunji_cardId ?? ''
    const rawCardIds = ctx.xunguan_zu_dunji_cardIds
    const wantedIds = Array.isArray(rawCardIds) && rawCardIds.length > 0 ? rawCardIds : [cardId]
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    const pickedIdx = general.hand.findIndex(c => c.id === picked.id)
    if (pickedIdx < 0) {
        addLog(state, `【${getGeneralName(owner)}】【遁迹】目标手牌已变化，本次不交换`)
        return
    }
    general.hand.splice(pickedIdx, 1)
    // 只从弃牌堆找所用牌：装备区、判定区或已被蹈节收回的牌都不算「进入弃牌堆」。
    // 转化的多张黑牌以 linkedCardIds 记录，整体交换。
    const moved: Card[] = []
    for (const id of [...new Set(wantedIds)]) {
        if (!id) continue
        const discardIdx = state.discard.findIndex(c => c.id === id)
        if (discardIdx < 0) continue
        moved.push(state.discard.splice(discardIdx, 1)[0])
    }
    if (moved.length === 0) {
        discardCardsOf(state, general, [picked])
        general.yunyingHandLossTurn = state.turnSerial
        addLog(state, `【${getGeneralName(owner)}】【遁迹】所用的牌未进入弃牌堆，【${getGeneralName(general)}】只弃置${cardFullName(picked)}，拿不到此牌`)
        return
    }
    owner.hand.push(picked)
    general.hand.push(...moved)
    general.yunyingHandLossTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】【遁迹】令【${getGeneralName(general)}】用${cardFullName(picked)}交换${moved.map(cardFullName).join('、')}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 族荀灌 · 云影
// ═════════════════════════════════════════════════════════════

registerHpChangeHook((state: GameState, general: GeneralInstance, before: number, after: number): void => {
    if (after < before) general.yunyingHpTurn = state.turnSerial
})

/** 云影：失去过手牌的全入口跟踪（任意来源导致手牌 id 从手牌区消失都记录） */
const yunyingHandBaselines = new WeakMap<GameState, Map<number, Set<string>>>()

registerCardStateSyncHook((state: GameState): void => {
    const current = new Map<number, Set<string>>()
    state.generals.forEach((g, idx) => current.set(idx, new Set(g.hand.map(c => c.id))))
    const previous = yunyingHandBaselines.get(state)
    yunyingHandBaselines.set(state, current)
    if (!previous) return
    state.generals.forEach((g, idx) => {
        if (!g.alive) return
        const prev = previous.get(idx)
        if (!prev) return
        const cur = current.get(idx) ?? new Set<string>()
        let lost = false
        for (const id of prev) {
            if (!cur.has(id)) {
                lost = true
                break
            }
        }
        if (lost) g.yunyingHandLossTurn = state.turnSerial
    })
})

function applyYunyingDraw(state: GameState, owner: GeneralInstance): void {
    const x = Math.min(5, getCentralCards(state).filter(c => isBlackCard(c)).length)
    if (owner.hand.length < x) {
        const drawn = drawForGeneral(state, owner, x - owner.hand.length)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【云影】本回合弃牌堆黑色牌${x}张，将手牌摸至${x}张（摸${drawn.length}张）`)
    } else {
        addLog(state, `【${getGeneralName(owner)}】【云影】本回合弃牌堆黑色牌${x}张，手牌已不少于${x}张`)
    }
}

function startYunyingSlash(state: GameState, owner: GeneralInstance, thenDraw: boolean): void {
    const ownerIdx = indexOfGeneral(state, owner)
    const blacks = owner.hand.filter(isBlackCard)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownerIdx)
        .map(({ i }) => i)
    if (blacks.length === 0 || candidates.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【云影】没有黑色手牌或没有合法【杀】目标，无法将黑色手牌当【杀】使用`)
        if (thenDraw) applyYunyingDraw(state, owner)
        return
    }
    askChooseTarget(state, owner, YUNYING, '云影',
        `将${blacks.length}张黑色手牌当无距离限制的【杀】使用，选择目标`, candidates, {
            xunguan_zu_yunying_thenDraw: thenDraw,
        })
}

/** 每个结束阶段：上次遁迹目标的两项状态各结算一项（锁定；两项均满足时可自选先后顺序） */
export function maybeYunyingEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, YUNYING)) continue
        const targetIdx = owner.dunjiTargetIdx
        const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
        if (!target || !target.alive) continue
        if (target.dunjiOwnerIdx !== indexOfGeneral(state, owner)) continue
        const hpLost = target.yunyingHpTurn === state.turnSerial
        const handLost = target.yunyingHandLossTurn === state.turnSerial
        if (!hpLost && !handLost) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const canSlash = owner.hand.some(isBlackCard)
            && state.generals.some((g, i) => g.alive && i !== ownerIdx)
        if (hpLost && handLost && canSlash) {
            askSkill(state, owner, YUNYING, '云影',
                '两项均满足：选择先结算哪一项（两项都会执行）', {
                    options: [
                        { action: 'slash_first', label: '先将黑色手牌当【杀】使用，再摸牌' },
                        { action: 'draw_first', label: '先摸牌，再将黑色手牌当【杀】使用' },
                    ],
                    xunguan_zu_yunying_hpLost: true,
                    xunguan_zu_yunying_handLost: true,
                    xunguan_zu_yunying_ownerIdx: ownerIdx,
                    xunguan_zu_yunying_targetIdx: targetIdx,
                }, true)
            addLog(state, `【${getGeneralName(owner)}】【云影】两项均满足，选择结算顺序`)
            continue
        }
        if (hpLost) startYunyingSlash(state, owner, false)
        if (handLost) applyYunyingDraw(state, owner)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YUNYING, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YUNYING)
    const action = String(data.action ?? '')
    if (action !== 'slash_first' && action !== 'draw_first') return { error: '请选择结算顺序' }
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.xunguan_zu_yunying_ownerIdx ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx] ?? general
    if (!owner.alive) return
    const handLost = ctx.xunguan_zu_yunying_handLost === true
    if (action === 'draw_first') {
        if (handLost) applyYunyingDraw(state, owner)
        startYunyingSlash(state, owner, false)
        return
    }
    startYunyingSlash(state, owner, handLost)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, YUNYING, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YUNYING)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择【杀】的目标' }
    state.pendingResponseQueue.shift()
    const blacks = general.hand.filter(isBlackCard)
    if (blacks.length === 0) return
    state.discard.push(...blacks)
    for (const card of blacks) markCentralCard(state, card)
    general.hand = general.hand.filter(c => !blacks.includes(c))
    addLog(state, `【${getGeneralName(general)}】【云影】将${blacks.length}张黑色手牌当无距离限制的【杀】使用`)
    const result = deps.useVirtualSlash(state, general, idx, { noRange: true, label: '（云影）' })
    if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】【云影】${result.error}`)
    // 先杀后摸：杀结算完后执行另一项「摸牌」
    if (ctx.xunguan_zu_yunying_thenDraw === true && general.alive) applyYunyingDraw(state, general)
}) as ResponseHandler)

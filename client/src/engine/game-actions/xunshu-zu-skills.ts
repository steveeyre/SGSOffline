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
 *   - 每回合首次使用黑色实体牌后，令一名有手牌的角色用一张手牌与此牌交换：
 *     此牌从弃牌堆（装备牌则从装备区）取出交给目标，目标选的那张手牌交给荀灌；
 *     该目标记为「上次遁迹目标」，供云影读取。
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
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerCardLostHook } from './card-loss-hooks'
import { registerCardUsedHook } from './card-used-hooks'
import { registerHpChangeHook, findCardAnywhere, getCentralCards, hasSkill, indexOfGeneral, markCentralCard } from './base'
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

registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card): void => {
    if (card.virtual) return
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

/** 神君：出牌阶段把仍在手里的“神君”牌当任一已记录牌名使用 */
const runShenjun: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, SHENJUN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const marks = (general.shenjunCards ?? []).filter(id => general.hand.some(c => c.id === id))
    if (marks.length === 0) return { error: '你手里没有“神君”牌' }
    const names = [...new Set(general.shenjunNames ?? [])]
    if (names.length === 0) return { error: '还没有记录过“神君”牌名' }
    const options = names.map((n, i) => ({
        action: `shenjun_${i}`,
        label: `将${marks.length}张“神君”牌当【${labelOfName(n)}】使用`,
    }))
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, `${SHENJUN}_use`, '神君',
        `选择要转化的牌名（本次将消耗${marks.length}张“神君”牌）`,
        { xunshu_zu_shenjun_names: names, options })
    return
}

registerSkillHandler(SHENJUN, runShenjun)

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

registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card): void => {
    if (card.virtual) return
    if (!user.alive || !hasSkill(user, DUNJI)) return
    if (!isBlackCard(card)) return
    if (user.dunjiTurn === state.turnSerial) return
    user.dunjiTurn = state.turnSerial
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    addLog(state, `【${getGeneralName(user)}】【遁迹】可令一名角色用一张手牌与${cardFullName(card)}交换`)
    askChooseTarget(state, user, DUNJI, '遁迹', `令一名角色用一张手牌与${cardFullName(card)}交换`, candidates, {
        xunguan_zu_dunji_cardId: card.id,
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, DUNJI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DUNJI)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    // 候选是「这次用牌之后」的快照，而这条询问排在队尾：轮到这里之前，排在它前面的
    // 濒死救援 / 响应可能已经把手牌用掉（seed 2690 的 4 次拒绝就是这种过期）。
    // 所以按当前手牌重新筛一次：先认选择，其次按座次取第一个仍有手牌的角色；
    // 全都空手就跳过这次遁迹，不再返回错误（错误会让同一条询问被反复重试）。
    const live = cands.filter(i => state.generals[i]?.alive && state.generals[i].hand.length > 0)
    const pick = (typeof idx === 'number' && live.includes(idx)) ? idx : live[0]
    if (pick === undefined) {
        addLog(state, `【${getGeneralName(general)}】【遁迹】没有仍有手牌的角色可交换，本次取消`)
        return
    }
    const target = state.generals[pick]
    const cardId = ctx.xunguan_zu_dunji_cardId ?? ''
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: pick,
        context: {
            skillId: DUNJI,
            skillName: '遁迹',
            description: '选择一张手牌与遁迹所用的牌交换',
            count: 1,
            minCount: 1,
            candidateCardIds: target.hand.map(c => c.id),
            xunguan_zu_dunji_cardId: cardId,
            xunguan_zu_dunji_ownerIdx: indexOfGeneral(state, general),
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
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    let used = findCardAnywhere(state, cardId)
    if (!used) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(owner)}】【遁迹】所用的牌已不在场上，交换取消`)
        return
    }
    // 从弃牌堆 / 原持有者的手牌或装备区取出这张牌
    const di = state.discard.findIndex(c => c.id === cardId)
    if (di >= 0) {
        used = state.discard.splice(di, 1)[0]
    } else {
        const removed = detachCardFromHandOrEquip(state, owner, cardId)
        if ('error' in removed) {
            for (const g of state.generals) {
                const found = detachCardFromHandOrEquip(state, g, cardId)
                if (!('error' in found)) { used = found; break }
            }
        } else {
            used = removed
        }
    }
    if (!used) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(owner)}】【遁迹】所用的牌已不在场上，交换取消`)
        return
    }
    state.pendingResponseQueue.shift()
    const pickedIdx = general.hand.findIndex(c => c.id === picked.id)
    if (pickedIdx >= 0) general.hand.splice(pickedIdx, 1)
    owner.hand.push(picked)
    general.hand.push(used)
    owner.dunjiTargetIdx = indexOfGeneral(state, general)
    general.dunjiOwnerIdx = ownerIdx
    general.yunyingHandLossTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】【遁迹】令【${getGeneralName(general)}】用${cardFullName(picked)}交换${cardFullName(used)}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 族荀灌 · 云影
// ═════════════════════════════════════════════════════════════

registerHpChangeHook((state: GameState, general: GeneralInstance, before: number, after: number): void => {
    if (general.dunjiOwnerIdx === undefined) return
    if (after < before) general.yunyingHpTurn = state.turnSerial
})

registerCardLostHook((state: GameState, general: GeneralInstance, cards: Card[]): void => {
    if (general.dunjiOwnerIdx === undefined) return
    if (cards.length > 0) general.yunyingHandLossTurn = state.turnSerial
})

/** 每个结束阶段：上次遁迹目标的两项状态各结算一项（锁定） */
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
        if (hpLost) {
            const blacks = owner.hand.filter(isBlackCard)
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, owner))
                .map(({ i }) => i)
            if (blacks.length > 0 && candidates.length > 0) {
                askChooseTarget(state, owner, YUNYING, '云影',
                    `将${blacks.length}张黑色手牌当无距离限制的【杀】使用，选择目标`, candidates)
            }
        }
        if (handLost) {
            const x = Math.min(5, getCentralCards(state).filter(c => isBlackCard(c)).length)
            if (owner.hand.length < x) {
                const drawn = drawForGeneral(state, owner, x - owner.hand.length)
                owner.hand.push(...drawn)
                addLog(state, `【${getGeneralName(owner)}】【云影】本回合弃牌堆黑色牌${x}张，将手牌摸至${x}张（摸${drawn.length}张）`)
            } else {
                addLog(state, `【${getGeneralName(owner)}】【云影】本回合弃牌堆黑色牌${x}张，手牌已不少于${x}张`)
            }
        }
    }
}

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
}) as ResponseHandler)

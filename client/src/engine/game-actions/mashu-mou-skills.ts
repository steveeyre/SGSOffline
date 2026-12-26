/**
 * 谋马谡（蜀·3 体力·男）：呈策 / 心战（乱斗池）。
 *
 * 呈策：每轮开始时，观看牌堆顶两张牌，可用手牌逐张替换，然后令一名其他角色选择其中一张获得。
 *   获得非伤害牌：谋马谡从牌堆获得三张非伤害牌，并令其获得“心战”直到本轮结束；
 *   获得伤害牌：谋马谡从牌堆获得三张伤害牌，并令其随机三张非伤害手牌视为【杀】直到本轮结束。
 * 心战：每回合首次使用【杀】或首次使用普通锦囊牌指定其他角色为唯一目标时，猜测此牌是否会被响应；
 *   结算后猜对观看目标手牌并获得一张，猜错则目标视为对谋马谡使用一张【决斗】。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askPickCard } from './skill-primitives'
import { askChooseTarget, drawForGeneral } from './damage'
import { ensureDeck } from '../deck'
import { randomInt } from '../rng'
import { hasSkill, indexOfGeneral } from './base'
import { engineDeps, isDamageCard, othersAlive } from './generals-shared'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerCardUsedHook } from './card-used-hooks'
import { registerNegateCanceledHook, registerSlashDodgedHook } from '../rule-hooks'
import { registerSlashConversion, registerSlashUseConversion } from './legal-gates'

export const MASHU_MOU_CHENGCE = 'masu_mou_chengce'
export const MASHU_MOU_XINZHAN = 'masu_mou_xinzhan'

const CHENGCE_PICK = 'masu_mou_chengce_pick'
const CHENGCE_CHOOSE = 'masu_mou_chengce_choose'
const XINZHAN_GAIN = 'masu_mou_xinzhan_gain'
/** 心战询问结束后恢复用牌的牌 id（避免再次触发拦截） */
const resumingXinzhanCards = new Set<string>()

function readTargets(data: Record<string, unknown>): number[] {
    const raw = data.targetIndices ?? data.targetIndex
    if (Array.isArray(raw)) return raw.map((n) => Number(n)).filter((n) => Number.isInteger(n))
    if (raw === undefined) return []
    const n = Number(raw)
    return Number.isInteger(n) ? [n] : []
}

function readFirstCardId(data: Record<string, unknown>): string | undefined {
    const raw = data.cardIds
    if (Array.isArray(raw) && raw.length > 0) return String(raw[0])
    if (data.cardId !== undefined) return String(data.cardId)
    return undefined
}

// ─────────────────────────────────────────────────────────────
// 回合 / 轮次清理
// ─────────────────────────────────────────────────────────────

/** 每轮结束时（下一轮开始前）清掉呈策授予的心战与“视为【杀】”标记 */
export function cleanupMashuMouRoundEnd(state: GameState): void {
    const currentRound = state.roundSerial ?? 0
    for (const g of state.generals) {
        if (g.mashuMouXinzhanRound !== undefined && g.mashuMouXinzhanRound <= currentRound) {
            g.tempSkills = (g.tempSkills ?? []).filter((id) => id !== MASHU_MOU_XINZHAN)
            g.mashuMouXinzhanRound = undefined
        }
        if (g.mashuMouSlashRound !== undefined && g.mashuMouSlashRound <= currentRound) {
            g.mashuMouSlashCardIds = undefined
            g.mashuMouSlashRound = undefined
        }
        if (g.mashuMouChengceTop && (state.roundSerial ?? 0) > currentRound) {
            g.mashuMouChengceTop = undefined
        }
    }
}

// ─────────────────────────────────────────────────────────────
// 呈策
// ─────────────────────────────────────────────────────────────

/** 每轮开始时：询问所有拥有【呈策】的角色是否发动 */
export function maybeMashuMouChengceRoundStart(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, MASHU_MOU_CHENGCE)) continue
        const idx = indexOfGeneral(state, g)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                skillId: MASHU_MOU_CHENGCE,
                skillName: '呈策',
                description: '观看牌堆顶两张牌并可用手牌替换，然后令一名其他角色选择其中一张获得',
                options: [
                    { action: 'confirm', label: '发动呈策' },
                    { action: 'decline', label: '不发动' },
                ],
            },
        })
    }
}

/** 询问是否替换第 idx 张牌堆顶牌；全部处理完后把牌放回牌堆顶并令其他角色选牌 */
function askChengceReplace(state: GameState, owner: GeneralInstance, idx: number): void {
    const top = owner.mashuMouChengceTop ?? []
    if (idx >= top.length) {
        if (top.length > 0) state.deck.unshift(...top)
        const cands = othersAlive(state, owner).map((g) => indexOfGeneral(state, g))
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(owner)}】【呈策】没有其他角色，牌堆顶${top.length}张牌放回牌堆顶`)
            owner.mashuMouChengceTop = undefined
            return
        }
        askChooseTarget(state, owner, 'masu_mou_chengce_target', '呈策',
            '选择一名其他角色，令其选择牌堆顶两张牌中的一张获得', cands, {
                masu_mou_chengce_ownerIndex: indexOfGeneral(state, owner),
            })
        return
    }
    const handIds = owner.hand.map((c) => c.id)
    if (handIds.length === 0) {
        askChengceReplace(state, owner, idx + 1)
        return
    }
    askPickCard(state, owner, CHENGCE_PICK, '呈策',
        `观看牌堆顶：${top.map(cardFullName).join('、')}。是否用一张手牌替换${cardFullName(top[idx])}？`, {
            count: 1,
            mode: 'replace',
            candidateCardIds: handIds,
            immediate: true,
            extra: {
                mandatory: false,
                masu_mou_chengce_ownerIndex: indexOfGeneral(state, owner),
                masu_mou_chengce_replaceIndex: idx,
            },
        })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MASHU_MOU_CHENGCE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.action === 'cancel') return
    if (!general.alive) return
    ensureDeck(state)
    const count = Math.min(2, state.deck.length)
    const top = state.deck.splice(0, count)
    if (top.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【呈策】牌堆中没有牌`)
        return
    }
    general.mashuMouChengceTop = top
    addLog(state, `【${getGeneralName(general)}】【呈策】观看牌堆顶${top.length}张牌：${top.map(cardFullName).join('、')}`)
    askChengceReplace(state, general, 0)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHENGCE_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ownerIdx = Number(ctx.masu_mou_chengce_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const replaceIdx = Number(ctx.masu_mou_chengce_replaceIndex ?? 0)
    if (!owner?.alive) return
    const top = owner.mashuMouChengceTop ?? []
    const picked = data.action === 'decline' || data.action === 'cancel'
        ? undefined
        : readFirstCardId(data as Record<string, unknown>)
    if (picked && replaceIdx < top.length) {
        const hIdx = owner.hand.findIndex((c) => c.id === picked)
        if (hIdx >= 0) {
            const [handCard] = owner.hand.splice(hIdx, 1)
            const replaced = top[replaceIdx]
            top[replaceIdx] = handCard
            owner.hand.push(replaced)
            addLog(state, `【${getGeneralName(owner)}】【呈策】用${cardFullName(handCard)}替换牌堆顶的${cardFullName(replaced)}`)
        }
    }
    askChengceReplace(state, owner, replaceIdx + 1)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'masu_mou_chengce_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.masu_mou_chengce_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const targetIdx = readTargets(data as Record<string, unknown>)[0]
    if (targetIdx === undefined || !owner?.alive || !state.generals[targetIdx]?.alive) {
        return { error: '请选择一名合法的其他角色' }
    }
    state.pendingResponseQueue.shift()
    const top = owner.mashuMouChengceTop ?? []
    if (top.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: CHENGCE_CHOOSE,
            skillName: '呈策',
            description: '选择牌堆顶的一张牌获得',
            options: top.map((c, i) => ({ action: String(i), label: cardFullName(c) })),
            masu_mou_chengce_ownerIndex: ownerIdx,
            masu_mou_chengce_targetIndex: targetIdx,
        },
    })
}) as ResponseHandler)

/** 从牌堆中取至多 count 张满足条件的牌 */
function takeMatchingDeckCards(state: GameState, owner: GeneralInstance, count: number, damage: boolean): Card[] {
    ensureDeck(state)
    const taken: Card[] = []
    for (let i = 0; i < state.deck.length && taken.length < count;) {
        const c = state.deck[i]
        if (isDamageCard(c) === damage) {
            state.deck.splice(i, 1)
            taken.push(c)
        } else {
            i += 1
        }
    }
    if (taken.length > 0) {
        owner.hand.push(...taken)
        addLog(state, `【${getGeneralName(owner)}】【呈策】从牌堆获得${taken.length}张${damage ? '伤害牌' : '非伤害牌'}：${taken.map(cardFullName).join('、')}`)
    }
    return taken
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGCE_CHOOSE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ownerIdx = Number(ctx.masu_mou_chengce_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const targetIdx = Number(ctx.masu_mou_chengce_targetIndex ?? indexOfGeneral(state, general))
    const target = state.generals[targetIdx]
    const top = owner?.mashuMouChengceTop ?? []
    if (!owner?.alive || !target?.alive || top.length === 0) {
        if (owner) owner.mashuMouChengceTop = undefined
        return
    }
    const pick = data.action === 'decline' || data.action === 'cancel' ? -1 : Number(data.action)
    const selectedIndex = Number.isInteger(pick) && pick >= 0 && pick < top.length ? pick : 0
    const selected = top[selectedIndex]
    const remaining = top.filter((_, i) => i !== selectedIndex)
    // 把两张暂存的牌从牌堆顶的当前位置取走，再把未获得的那张放回牌堆顶
    for (const c of top) {
        const di = state.deck.findIndex((d) => d.id === c.id)
        if (di >= 0) state.deck.splice(di, 1)
    }
    if (remaining.length > 0) state.deck.unshift(...remaining)
    owner.mashuMouChengceTop = undefined
    target.hand.push(selected)
    addLog(state, `【${getGeneralName(owner)}】【呈策】令【${getGeneralName(target)}】获得${cardFullName(selected)}`)

    if (!isDamageCard(selected)) {
        takeMatchingDeckCards(state, owner, 3, false)
        if (!target.tempSkills) target.tempSkills = []
        if (!target.tempSkills.includes(MASHU_MOU_XINZHAN)) target.tempSkills.push(MASHU_MOU_XINZHAN)
        target.mashuMouXinzhanRound = state.roundSerial ?? 0
        addLog(state, `【${getGeneralName(owner)}】【呈策】令【${getGeneralName(target)}】获得“心战”直到本轮结束`)
    } else {
        takeMatchingDeckCards(state, owner, 3, true)
        const pool = target.hand.filter((c) => !isDamageCard(c))
        const chosen: Card[] = []
        for (let i = 0; i < 3 && pool.length > 0; i++) {
            const idx = randomInt(pool.length)
            chosen.push(pool.splice(idx, 1)[0])
        }
        target.mashuMouSlashCardIds = chosen.map((c) => c.id)
        target.mashuMouSlashRound = state.roundSerial ?? 0
        if (chosen.length > 0) {
            addLog(state, `【${getGeneralName(owner)}】【呈策】令【${getGeneralName(target)}】随机${chosen.length}张非伤害手牌（${chosen.map(cardFullName).join('、')}）视为【杀】直到本轮结束`)
        }
    }
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 心战
// ─────────────────────────────────────────────────────────────

registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__xinzhanResume) return false
    if (resumingXinzhanCards.has(card.id)) {
        resumingXinzhanCards.delete(card.id)
        return false
    }
    if (!hasSkill(user, MASHU_MOU_XINZHAN)) return false
    if (cardIdx < 0 || user.hand[cardIdx]?.id !== card.id) return false
    const isSlash = card.category === CardCategory.BASIC && isSlashLikeCard(card)
    const isTrick = card.category === CardCategory.TRICK
        && card.trickType === TrickType.INSTANT
        && targets.length === 1
        && targets[0] !== user
        && targets[0]?.alive === true
    if (!isSlash && !isTrick) return false
    if (isSlash && user.mashuMouXinzhanSlashTurn === state.turnSerial) return false
    if (isTrick && user.mashuMouXinzhanTrickTurn === state.turnSerial) return false
    if (isSlash) user.mashuMouXinzhanSlashTurn = state.turnSerial
    else user.mashuMouXinzhanTrickTurn = state.turnSerial

    const userIdx = indexOfGeneral(state, user)
    const targetIdx = targets[0] ? indexOfGeneral(state, targets[0]) : undefined
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: userIdx,
        context: {
            skillId: MASHU_MOU_XINZHAN,
            skillName: '心战',
            description: `猜测${cardFullName(card)}是否会被响应`,
            options: [
                { action: 'guess_yes', label: '猜会被响应' },
                { action: 'guess_no', label: '猜不会被响应' },
                { action: 'decline', label: '不发动' },
            ],
            masu_mou_xinzhan_cardId: card.id,
            masu_mou_xinzhan_userIndex: userIdx,
            masu_mou_xinzhan_ownerIndex: userIdx,
            masu_mou_xinzhan_targetIndex: targetIdx,
            masu_mou_xinzhan_targetIndices: targets.map((t) => indexOfGeneral(state, t)),
        },
    })
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MASHU_MOU_XINZHAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const userIdx = Number(ctx.masu_mou_xinzhan_userIndex ?? indexOfGeneral(state, general))
    const user = state.generals[userIdx]
    const cardId = String(ctx.masu_mou_xinzhan_cardId ?? '')
    const cardIdx = user?.hand.findIndex((c) => c.id === cardId) ?? -1
    if (!user?.alive || cardIdx < 0) return
    const card = user.hand[cardIdx]
    const targetIds = (ctx.masu_mou_xinzhan_targetIndices ?? []).map((n) => Number(n))
    const targets = targetIds.map((i) => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    const action = String(data.action ?? '')
    if (action === 'guess_yes' || action === 'guess_no') {
        card.mashuMouXinzhanOwnerIndex = Number(ctx.masu_mou_xinzhan_ownerIndex ?? userIdx)
        card.mashuMouXinzhanTargetIndex = Number(ctx.masu_mou_xinzhan_targetIndex ?? -1)
        card.mashuMouXinzhanGuess = action === 'guess_yes'
        card.mashuMouXinzhanResponded = false
        addLog(state, `【${getGeneralName(user)}】【心战】猜测${cardFullName(card)}${card.mashuMouXinzhanGuess ? '会' : '不会'}被响应`)
    }
    resumingXinzhanCards.add(card.id)
    engineDeps().dispatchCardUse(state, user, card, cardIdx, targets)
}) as ResponseHandler)

// 响应记录：闪 / 无懈可击实际响应了这张牌
registerSlashDodgedHook((state, attacker, target, card) => {
    void state
    void attacker
    void target
    if (card && card.mashuMouXinzhanOwnerIndex !== undefined) card.mashuMouXinzhanResponded = true
})

registerNegateCanceledHook((state, nw) => {
    if (!nw.trickCardId) return
    const hit = state.discard.find((c) => c.id === nw.trickCardId)
    if (hit && hit.mashuMouXinzhanOwnerIndex !== undefined) hit.mashuMouXinzhanResponded = true
})

registerCardUsedHook((state, user, card) => {
    void user
    if (card.mashuMouXinzhanOwnerIndex === undefined) return
    const ownerIdx = card.mashuMouXinzhanOwnerIndex
    const targetIdx = card.mashuMouXinzhanTargetIndex ?? -1
    const guess = card.mashuMouXinzhanGuess === true
    const responded = card.mashuMouXinzhanResponded === true
    // 清理本次心战标记，避免同一张牌再次结算重复触发
    delete card.mashuMouXinzhanOwnerIndex
    delete card.mashuMouXinzhanTargetIndex
    delete card.mashuMouXinzhanGuess
    delete card.mashuMouXinzhanResponded
    const owner = state.generals[ownerIdx]
    const target = state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) return
    if (guess === responded) {
        addLog(state, `【${getGeneralName(owner)}】【心战】猜中（${guess ? '会被响应' : '不会被响应'}）`)
        if (target.hand.length > 0) {
            askPickCard(state, owner, XINZHAN_GAIN, '心战',
                `观看【${getGeneralName(target)}】的手牌并获得其中一张`, {
                    count: 1,
                    mode: 'gain',
                    candidateCardIds: target.hand.map((c) => c.id),
                    immediate: true,
                    extra: {
                        watchHandCards: target.hand.map((c) => ({ ...c })),
                        watchHandOwnerIndex: targetIdx,
                        masu_mou_xinzhan_targetIndex: targetIdx,
                    },
                })
        }
    } else {
        addLog(state, `【${getGeneralName(owner)}】【心战】猜错，【${getGeneralName(target)}】视为对其使用一张【决斗】`)
        engineDeps().useVirtualDuel(state, target, ownerIdx, '心战')
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XINZHAN_GAIN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.masu_mou_xinzhan_targetIndex ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const pickedId = readFirstCardId(data as Record<string, unknown>)
    if (!pickedId) return { error: '请选择一张手牌' }
    const hIdx = target.hand.findIndex((c) => c.id === pickedId)
    if (hIdx < 0) return { error: '【心战】只能选择目标的手牌' }
    state.pendingResponseQueue.shift()
    const [picked] = target.hand.splice(hIdx, 1)
    general.hand.push(picked)
    addLog(state, `【${getGeneralName(general)}】【心战】观看【${getGeneralName(target)}】手牌并获得${cardFullName(picked)}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 呈策：非伤害手牌视为【杀】的合法性
// ─────────────────────────────────────────────────────────────

function asMashuMouSlash(card: Card): Card {
    return {
        ...card,
        name: BasicCardName.ATTACK,
        category: CardCategory.BASIC,
        trickType: undefined,
        nature: undefined,
    }
}

function isMashuMouMarkedSlash(general: GeneralInstance, card: Card): boolean {
    return (general.mashuMouSlashCardIds ?? []).includes(card.id)
}

registerSlashConversion({
    matches: isMashuMouMarkedSlash,
    convert: asMashuMouSlash,
})

registerSlashUseConversion({
    matches: isMashuMouMarkedSlash,
    convert: asMashuMouSlash,
})
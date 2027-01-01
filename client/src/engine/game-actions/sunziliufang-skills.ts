/**
 * 孙资刘放：勤慎 / 伪谠。
 *
 * 勤慎——弃牌阶段结束时，摸 X 张牌（X = 本回合没有进入过弃牌堆的花色数量，最多 4）。
 *   挂在 finishDiscardPhaseTail（弃牌阶段收尾）里询问；X 为 0 时不询问。
 *
 * 伪谠——其他角色的结束阶段。X 同上：手里有字数为 X 的牌时，选一张置于牌堆底，
 *   再从牌堆里找第一张同字数的牌获得；若能使用则询问后使用（走统一的 useHandCard 流程）。
 */
import { CardCategory, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askSkill, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { hasSkill, indexOfGeneral } from './base'
import {
    QINSHEN,
    WEIDANG,
    resolveUseHandCardTarget,
    suitsAbsentFromDiscard,
    useHandCard,
} from './generals-shared'

/** 由 turn-discard-phase 注入弃牌收尾续跑（回答完勤慎询问后继续走弃牌阶段结束流程） */
let qinshenContinuation: ((state: GameState) => void) | undefined
export function setQinshenDiscardContinuation(fn: (state: GameState) => void): void {
    qinshenContinuation = fn
}

/** 弃牌阶段结束时：勤慎（返回 true 表示已挂起询问，调用方应暂停后续收尾） */
export function maybeQinshenDiscardEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, QINSHEN)) return false
    if (general.qinshenTurn === state.turnSerial) return false
    const x = suitsAbsentFromDiscard(state)
    if (x <= 0) return false
    general.qinshenTurn = state.turnSerial
    askSkill(state, general, QINSHEN, '勤慎', `本回合有${x}种花色没有进入过弃牌堆：摸${x}张牌？`, {
        sunziliufang_qinshen_count: x,
        options: [{ action: 'qinshen', label: `摸${x}张牌` }, { action: 'decline', label: '不发动' }],
    }, false)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, QINSHEN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, QINSHEN)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'qinshen') {
        qinshenContinuation?.(state)
        return
    }
    const x = ctx.sunziliufang_qinshen_count ?? 0
    if (x > 0) {
        const drawn = drawForGeneral(state, general, x)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【勤慎】摸${drawn.length}张牌`)
    }
    qinshenContinuation?.(state)
}) as ResponseHandler)

/** 结束阶段（任一角色）：伪谠 */
export function maybeWeidangEnd(state: GameState, endedGeneral: GeneralInstance): void {
    for (const g of state.generals) {
        if (!g.alive || g === endedGeneral) continue
        if (!hasSkill(g, WEIDANG)) continue
        if (g.weidangAskedTurn === state.turnSerial) continue
        const x = suitsAbsentFromDiscard(state)
        if (x <= 0) continue
        const cands = g.hand.filter((c) => cardNameLength(c) === x)
        if (cands.length === 0) continue
        g.weidangAskedTurn = state.turnSerial
        askPickCard(state, g, `${WEIDANG}_pick`, '伪谠',
            `本回合有${x}种花色没有进入过弃牌堆：将一张字数为${x}的牌置于牌堆底，然后获得牌堆中相同字数的牌`, {
                count: 1,
                mode: 'top',
                candidateCardIds: cands.map((c) => c.id),
                extra: { sunziliufang_weidang_x: x },
            })
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${WEIDANG}_pick`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WEIDANG)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const x = ctx.sunziliufang_weidang_x ?? 0
    const cardIdx = general.hand.findIndex((c) => c.id === ids[0])
    if (cardIdx < 0) return { error: '手牌中没有这张牌' }
    const card = general.hand[cardIdx]
    if (cardNameLength(card) !== x) return { error: `请选择字数为${x}的牌` }
    state.pendingResponseQueue.shift()
    general.hand.splice(cardIdx, 1)
    state.deck.push(card)
    addLog(state, `【${getGeneralName(general)}】【伪谠】将${cardFullName(card)}置于牌堆底`)
    const deckIdx = state.deck.findIndex((c) => cardNameLength(c) === x && c.id !== card.id)
    if (deckIdx < 0) {
        addLog(state, `【${getGeneralName(general)}】【伪谠】牌堆里没有字数为${x}的牌`)
        return
    }
    const gained = state.deck.splice(deckIdx, 1)[0]
    general.hand.push(gained)
    addLog(state, `【${getGeneralName(general)}】【伪谠】获得牌堆中的${cardFullName(gained)}`)
    if (gained.category === CardCategory.EQUIPMENT) {
        useHandCard(state, general, gained, WEIDANG, '伪谠')
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${WEIDANG}_use`,
            skillName: '伪谠',
            description: `是否使用${cardFullName(gained)}？`,
            sunziliufang_weidang_useCardId: gained.id,
            options: [{ action: 'weidang_use', label: '使用这张牌' }, { action: 'decline', label: '不使用' }],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${WEIDANG}_use`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WEIDANG)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'weidang_use') return
    const card = general.hand.find((c) => c.id === String(ctx.sunziliufang_weidang_useCardId ?? ''))
    if (!card) return
    useHandCard(state, general, card, WEIDANG, '伪谠')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${WEIDANG}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WEIDANG)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    resolveUseHandCardTarget(state, general, ctx as unknown as Record<string, unknown>, idx)
}) as ResponseHandler)

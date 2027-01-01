import { enterDiscardPile } from './card-loss-hooks'
/**
 * SP郭嘉（乱斗池）：
 *   先谋：转换技，一名角色的回合结束时，若你本回合失去过牌，
 *     阳：观看牌堆顶五张牌，获得其中至多 X 张；获得数小于 X 时获得“遗计”直到下一次发动此状态效果。
 *     阴：观看一名角色的手牌并弃置其中至多 X 张；弃置数等于 X 时执行一次【闪电】判定。
 *   论世：普通锦囊即将对除使用者外的目标生效时，黑色手牌数等于红色手牌数，
 *     可将一张手牌当不能被响应的【无懈可击】使用（结算分支见 respond-batch.ts / card-utils.ts）。
 *   ☆遗计：复用界郭嘉【遗计】的摸两张并分配实现。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill } from './base'
import { askChooseTarget, askSkill } from './damage'
import { performSkillJudge } from './judge'
import { askPickCard } from './skill-primitives'

export const GUOJIA_SP_XIANMOU = 'guojia_sp_xianmou'
export const GUOJIA_SP_LUNSHI = 'guojia_sp_lunshi'
export const GUOJIA_SP_YIJI = 'guojia_sp_yiji'
const XIANMOU_YANG_PICK = 'guojia_sp_xianmou_yang_gain'
const XIANMOU_YIN_TARGET = 'guojia_sp_xianmou_yin_target'
const XIANMOU_YIN_PICK = 'guojia_sp_xianmou_yin_pick'

/** 先谋·阳若在上次发动时获得了遗计，这次发动此状态效果前先失去它 */
function removeGrantedYiji(general: GeneralInstance): void {
    if (!(general.acquiredSkills ?? []).includes(GUOJIA_SP_YIJI)) return
    general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== GUOJIA_SP_YIJI)
}

function grantYiji(general: GeneralInstance): void {
    const list = general.acquiredSkills ?? (general.acquiredSkills = [])
    if (!list.includes(GUOJIA_SP_YIJI)) list.push(GUOJIA_SP_YIJI)
}

function lostCountThisTurn(state: GameState, general: GeneralInstance): number {
    if (general.cardLossTurn !== state.turnSerial) return 0
    return Math.max(0, general.cardLossCount ?? 0)
}

/**
 * 回合结束时统一检查所有拥有【先谋】的角色。
 * 由 turn-end-phase 在结束阶段技能收尾时调用（每回合只询问一次）。
 */
export function maybeGuojiaSpXianmouTurnEnd(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, GUOJIA_SP_XIANMOU)) continue
        if (general.guojiaSpXianmouAskedTurn === state.turnSerial) continue
        const x = lostCountThisTurn(state, general)
        if (x <= 0) continue

        const isYang = general.guojiaSpXianmouYang !== false
        if (isYang) {
            if (state.deck.length === 0) continue
        } else {
            const candidates = state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive && g.hand.length > 0)
                .map(({ idx }) => idx)
            if (candidates.length === 0) continue
        }

        general.guojiaSpXianmouAskedTurn = state.turnSerial
        const description = isYang
            ? `观看牌堆顶${Math.min(5, state.deck.length)}张牌并获得其中至多${x}张（获得少于${x}张则获得“遗计”）`
            : `观看一名角色的手牌并弃置其中至多${x}张（弃置${x}张则执行【闪电】判定）`
        askSkill(
            state, general, GUOJIA_SP_XIANMOU, '先谋', description,
            {
                guojia_sp_xianmou_form: isYang ? 'yang' : 'yin',
                guojia_sp_xianmou_x: x,
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
            },
            false,
        )
        addLog(state, `【${getGeneralName(general)}】可发动【先谋】（${isYang ? '阳' : '阴'}，X=${x}）`)
    }
}

// ─────────────────────────── 先谋：确认 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUOJIA_SP_XIANMOU, ((state, general, pending, data) => {
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const ctx = skillPendingCtx(pending, GUOJIA_SP_XIANMOU)
    const x = Math.max(0, Number(ctx.guojia_sp_xianmou_x ?? 0))
    const form = ctx.guojia_sp_xianmou_form === 'yin' ? 'yin' : 'yang'
    state.pendingResponseQueue.shift()
    if (!general.alive) return

    if (form === 'yang') {
        // 下一次发动此状态效果：先失去上次获得的遗计，再按本次获得数判断是否重新获得
        removeGrantedYiji(general)
        general.guojiaSpXianmouYang = false
        if (state.deck.length === 0) return
        const top = state.deck.slice(0, 5)
        const topIds = top.map(c => c.id)
        const drawCap = Math.min(x, top.length)
        askPickCard(state, general, XIANMOU_YANG_PICK, '先谋', `观看牌堆顶${top.map(cardFullName).join('、')}，选择至多${drawCap}张获得（可不选）`, {
            count: drawCap,
            mode: 'gain',
            candidateCardIds: topIds,
            immediate: true,
            extra: {
                minCount: 1,
                exactCount: false,
                mandatory: false,
                watchHandCards: top,
                watchHandOwnerIndex: -1,
                guojia_sp_xianmou_form: 'yang',
                guojia_sp_xianmou_x: x,
                guojia_sp_xianmou_top_ids: topIds,
                guojia_sp_xianmou_source_label: '牌堆顶',
            },
        })
        return
    }

    // 阴：先选择一名有手牌的角色，再观看其手牌弃牌
    general.guojiaSpXianmouYang = true
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    askChooseTarget(
        state, general, XIANMOU_YIN_TARGET, '先谋',
        `选择一名有手牌的角色，观看并弃置其至多${x}张手牌（弃置${x}张则执行【闪电】判定）`,
        candidates,
        { guojia_sp_xianmou_form: 'yin', guojia_sp_xianmou_x: x },
    )
}) as ResponseHandler)

// ─────────────────────────── 先谋·阳：选牌获得 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIANMOU_YANG_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUOJIA_SP_XIANMOU)
    const x = Math.max(0, Number(ctx.guojia_sp_xianmou_x ?? 0))
    const topIds = ctx.guojia_sp_xianmou_top_ids ?? []
    const rawIds = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const pickedIds = data.action === 'decline' ? [] : rawIds
    if (pickedIds.length > Math.min(x, topIds.length)) {
        return { error: `【先谋】最多选择${Math.min(x, topIds.length)}张牌` }
    }
    if (new Set(pickedIds).size !== pickedIds.length) return { error: '【先谋】不能重复选择同一张牌' }
    for (const id of pickedIds) {
        if (!topIds.includes(id)) return { error: '【先谋】只能选择观看的牌堆顶牌' }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive) return

    const gained: Card[] = []
    for (const id of pickedIds) {
        const idx = state.deck.findIndex(c => c.id === id)
        if (idx < 0) continue
        const [card] = state.deck.splice(idx, 1)
        gained.push(card)
    }
    general.hand.push(...gained)
    addLog(state, gained.length > 0
        ? `【${getGeneralName(general)}】【先谋】观看牌堆顶${topIds.length}张牌，获得${gained.map(cardFullName).join('、')}`
        : `【${getGeneralName(general)}】【先谋】观看牌堆顶${topIds.length}张牌，未获得牌`)
    if (gained.length < x) {
        grantYiji(general)
        addLog(state, `【${getGeneralName(general)}】【先谋】获得的牌数小于X（${x}），获得技能“遗计”直到下一次发动此状态效果`)
    }
}) as ResponseHandler)

// ─────────────────────────── 先谋·阴：选目标 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIANMOU_YIN_TARGET, ((state, general, pending, data) => {
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const ctx = skillPendingCtx(pending, GUOJIA_SP_XIANMOU)
    const x = Math.max(0, Number(ctx.guojia_sp_xianmou_x ?? 0))
    const candidateIndices = (pendingCtx(pending).candidateIndices as number[] | undefined) ?? []
    const targetIdx = Number(data.targetIndex)
    if (!candidateIndices.includes(targetIdx)) return { error: '【先谋】请选择一名有手牌的角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target.hand.length === 0) return { error: '【先谋】目标没有手牌或已阵亡' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return

    const handIds = target.hand.map(c => c.id)
    const cap = Math.min(x, handIds.length)
    askPickCard(state, general, XIANMOU_YIN_PICK, '先谋',
        `观看【${getGeneralName(target)}】的手牌，选择至多${cap}张弃置（弃置${x}张则执行【闪电】判定）`, {
            count: cap,
            mode: 'discard',
            candidateCardIds: handIds,
            immediate: true,
            extra: {
                minCount: 1,
                exactCount: false,
                mandatory: false,
                watchHandCards: target.hand.map(c => ({ ...c })),
                watchHandOwnerIndex: targetIdx,
                guojia_sp_xianmou_form: 'yin',
                guojia_sp_xianmou_x: x,
                guojia_sp_xianmou_target: targetIdx,
            },
        })
}) as ResponseHandler)

// ─────────────────────────── 先谋·阴：选牌弃置 + 闪电判定 ───────────────────────────

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIANMOU_YIN_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUOJIA_SP_XIANMOU)
    const x = Math.max(0, Number(ctx.guojia_sp_xianmou_x ?? 0))
    const targetIdx = Number(ctx.guojia_sp_xianmou_target ?? -1)
    const target = state.generals[targetIdx]
    const rawIds = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const pickedIds = data.action === 'decline' ? [] : rawIds
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const candidateIds = target.hand.map(c => c.id)
    if (pickedIds.length > Math.min(x, candidateIds.length)) {
        return { error: `【先谋】最多弃置${Math.min(x, candidateIds.length)}张牌` }
    }
    if (new Set(pickedIds).size !== pickedIds.length) return { error: '【先谋】不能重复选择同一张牌' }
    for (const id of pickedIds) {
        if (!candidateIds.includes(id)) return { error: '【先谋】只能弃置观看的手牌' }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive) return

    const discarded: Card[] = []
    for (const id of pickedIds) {
        const idx = target.hand.findIndex(c => c.id === id)
        if (idx < 0) continue
        const [card] = target.hand.splice(idx, 1)
        discarded.push(card)
    }
    if (discarded.length > 0) enterDiscardPile(state, ...discarded)
    addLog(state, discarded.length > 0
        ? `【${getGeneralName(general)}】【先谋】观看【${getGeneralName(target)}】手牌，弃置${discarded.map(cardFullName).join('、')}`
        : `【${getGeneralName(general)}】【先谋】观看【${getGeneralName(target)}】手牌，未弃置牌`)
    if (discarded.length === x) {
        addLog(state, `【${getGeneralName(general)}】【先谋】弃置了${x}张牌，执行一次【闪电】判定`)
        performSkillJudge(state, general, 'thunder', '闪电', {})
    }
}) as ResponseHandler)
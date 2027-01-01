import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：SP蒋干 · 纵横。
 *
 * 纵横：准备阶段，观看两名其他角色的手牌，展示并获得其中一名角色一张手牌，
 *   然后弃置另一名角色与展示牌类别 / 花色 / 点数相同的至多各一张手牌。
 *   观看、获得与弃置均由发动者本人在窗口里选择（不再随机拿牌或按价值自动弃牌）。
 *
 * 单独成文件、且不 import pindian / responses：准备阶段在 turn-start-phase 里调用本文件，
 * 若把【对辩】（要进拼点与响应表）也放在这里，会提前拉起响应表导致 registerResponseTables 读到未初始化对象。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askPickCard } from './skill-primitives'

// ═════════════════════════════════════════════════════════════
// 纵横
// ═════════════════════════════════════════════════════════════

/** 准备阶段：观看两名其他角色的手牌 */
export function maybeJiangganSpZongheng(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'jianggan_sp_zongheng')) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length < 2) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'jianggan_sp_zongheng',
            skillName: '纵横',
            description: '选择两名有手牌的其他角色，观看其手牌',
            candidateIndices: candidates,
            multi: true,
            maxPicks: 2,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【纵横】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_sp_zongheng', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【纵横】`)
        return
    }
    const ctx = skillPendingCtx(pending, 'jianggan_sp_zongheng')
    const allowed = ctx.candidateIndices ?? []
    const picks = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k && allowed.includes(i))
    if (picks.length !== 2) return { error: '请选择两名不同的其他角色' }
    for (const idx of picks) {
        const g = state.generals[idx]
        addLog(state, `【${getGeneralName(general)}】【纵横】观看【${getGeneralName(g)}】的手牌：`
            + `${g.hand.map(cardFullName).join('、') || '无'}`)
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'jianggan_sp_zongheng_gain',
            skillName: '纵横',
            description: '选择其中一名角色，展示并获得其一张手牌',
            candidateIndices: picks,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_sp_zongheng_gain', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_zongheng')
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const allowed = ctx.candidateIndices ?? []
    const pickIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (pickIdx === undefined || !allowed.includes(pickIdx)) return
    const source = state.generals[pickIdx]
    const otherIdx = allowed.find(i => i !== pickIdx)
    if (!source?.alive || source.hand.length === 0) return
    // 展示并获得其哪一张手牌由蒋干自己选（观看过两人的手牌）
    askPickCard(state, general, 'jianggan_sp_zongheng_gain_card', '纵横',
        `选择展示并获得【${getGeneralName(source)}】的一张手牌`,
        {
            count: 1,
            candidateCardIds: source.hand.map(c => c.id),
            extra: {
                jianggan_sp_zongheng_source: pickIdx,
                jianggan_sp_zongheng_other: otherIdx,
            },
        })
}) as ResponseHandler)

function askZonghengDiscardNext(
    state: GameState,
    general: GeneralInstance,
    otherIdx: number,
    attr: string,
    rest: string[],
    gainedAttrs: { category: string; suit: string; value: number },
): void {
    const other = state.generals[otherIdx]
    if (!other?.alive || other.hand.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【纵横】【${getGeneralName(other ?? general)}】没有可弃置的手牌`)
        return
    }
    if (!attr) {
        addLog(state, `【${getGeneralName(general)}】【纵横】未弃置【${getGeneralName(other)}】与展示牌同类别 / 花色 / 点数的手牌`)
        return
    }
    const attrLabel = attr === 'category' ? '类别' : attr === 'suit' ? '花色' : '点数'
    const cands = other.hand.filter(c => (c as any)[attr] === (gainedAttrs as any)[attr])
    if (cands.length === 0) {
        const nextAttr = rest[0] ?? ''
        askZonghengDiscardNext(state, general, otherIdx, nextAttr, rest.slice(1), gainedAttrs)
        return
    }
    askPickCard(state, general, 'jianggan_sp_zongheng_discard', '纵横',
        `选择弃置【${getGeneralName(other)}】与展示牌${attrLabel}相同的一张手牌（可不弃）`,
        {
            count: 1,
            minCount: 0,
            candidateCardIds: cands.map(c => c.id),
            extra: {
                jianggan_sp_zongheng_other: otherIdx,
                jianggan_sp_zongheng_attr: attr,
                jianggan_sp_zongheng_attr_rest: rest,
                jianggan_sp_zongheng_category: gainedAttrs.category,
                jianggan_sp_zongheng_suit: gainedAttrs.suit,
                jianggan_sp_zongheng_value: gainedAttrs.value,
            },
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_sp_zongheng_gain_card', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_zongheng')
    const cardIds = (data.cardIds ?? []) as string[]
    if (cardIds.length !== 1) return { error: '请选择一张手牌' }
    const allowed = ctx.candidateCardIds ?? []
    if (!allowed.includes(cardIds[0])) return { error: '请选择一张合法的手牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const sourceIdx = ctx.jianggan_sp_zongheng_source ?? -1
    const source = state.generals[sourceIdx]
    const otherIdx = ctx.jianggan_sp_zongheng_other ?? -1
    if (!source?.alive) return
    const gi = source.hand.findIndex(c => c.id === cardIds[0])
    if (gi < 0) return
    const gained = source.hand.splice(gi, 1)[0]
    general.hand.push(gained)
    addLog(state, `【${getGeneralName(general)}】【纵横】展示并获得了【${getGeneralName(source)}】的${cardFullName(gained)}`)
    if (otherIdx < 0 || !state.generals[otherIdx]?.alive) return
    askZonghengDiscardNext(state, general, otherIdx, 'category', ['suit', 'value'], {
        category: gained.category,
        suit: gained.suit,
        value: gained.value,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_sp_zongheng_discard', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_zongheng')
    const action = String((data as any)?.action ?? '')
    const cardIds = (data.cardIds ?? []) as string[]
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const otherIdx = ctx.jianggan_sp_zongheng_other ?? -1
    const other = state.generals[otherIdx]
    const attr = ctx.jianggan_sp_zongheng_attr ?? ''
    const rest = ctx.jianggan_sp_zongheng_attr_rest ?? []
    const gainedAttrs = {
        category: ctx.jianggan_sp_zongheng_category ?? '',
        suit: ctx.jianggan_sp_zongheng_suit ?? '',
        value: ctx.jianggan_sp_zongheng_value ?? 0,
    }
    if (action !== 'decline' && cardIds.length > 0) {
        if (cardIds.length !== 1) return { error: '至多选择一张牌' }
        const allowed = ctx.candidateCardIds ?? []
        if (!allowed.includes(cardIds[0])) return { error: '请选择一张合法的牌' }
        if (!other?.alive) return
        const di = other.hand.findIndex(c => c.id === cardIds[0])
        if (di >= 0) {
            const [dropped] = other.hand.splice(di, 1)
            enterDiscardPile(state, dropped)
            addLog(state, `【${getGeneralName(general)}】【纵横】弃置【${getGeneralName(other)}】的${cardFullName(dropped)}`)
        }
    }
    if (!other?.alive) return
    askZonghengDiscardNext(state, general, otherIdx, rest[0] ?? '', rest.slice(1), gainedAttrs)
}) as ResponseHandler)
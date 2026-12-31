/**
 * 闪张角：相濡 / 悟道 / 惊雷。
 *
 * 相濡（未觉醒）——当一名已受伤的其他角色 / 你受到致命伤害时，你 / 已受伤的其他角色
 *   可以交给伤害来源一张牌防止此伤害；本回合此后发动改为弃置两张。
 * 悟道——觉醒技：一名角色进入濒死状态时，若你没有手牌，加 1 点体力上限并回复 1 点体力，
 *   获得「惊雷」并修改「相濡」。
 * 相濡（觉醒后）——每回合各限一次：一名已受伤的其他角色 / 你受到致命伤害时，
 *   你 / 已受伤的其他角色可以弃置两张牌防止此伤害；若有角色因此失去所有手牌，
 *   其他角色可依次交给其一张牌。
 * 惊雷——准备阶段，或有角色死亡后，你可以选择一名角色，令任意名手牌数之和小于其的角色
 *   各对其造成 1 点雷电伤害。
 *
 * 实现说明（与文本的偏差）：
 *   - 相濡的「谁出牌 / 谁弃两张」在引擎里难以让「另一个玩家」代付代价并发询问，
 *     因此确认询问一律发给闪张角本人，代价从实际应付出的一方扣（未觉醒时给牌方 /
 *     觉醒后弃两张的一方）；觉醒后「其他角色可依次交给其一张牌」会给手牌不为空的每名
 *     其他角色依次弹出 `SKILL_PICK_CARD('zhangjiao_shan_xiangru_gift')` 自行选牌（可放弃）。
 *   - 相濡的「致命伤害」判定为 `target.hp - amount <= 0`（引擎没有单独的致命伤钩子）。
 */
import {
    GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    discardCardsOf, hasSkill, indexOfGeneral, recoverHp,
} from './base'
import { askChooseTarget, dealDamage } from './damage';
import { registerDamageInterceptHook } from './damage-hook-registry';
import { askPickCard } from './skill-primitives'
import { registerDyingRescueAskHook, registerDeathBeforeDiscardHook } from './dying-hooks'

export const XIANGRU = 'zhangjiao_shan_xiangru'
export const WUDAO = 'zhangjiao_shan_wudao'
export const JINGLEI = 'zhangjiao_shan_jinglei'

// ── 相濡 ────────────────────────────────────────────────────

/** 把「因相濡失去所有手牌」的补偿发下去：其他有手牌的角色依次自己决定是否交一张 */
function giftAfterHandEmptied(state: GameState, receiver: GeneralInstance): void {
    if (receiver.hand.length > 0) return
    const contributors = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== receiver && g.hand.length > 0)
        .map(({ i }) => i)
    if (contributors.length === 0) return
    askXiangruGiftNext(state, receiver, contributors, 0, 0)
}

function askXiangruGiftNext(
    state: GameState,
    receiver: GeneralInstance,
    contributors: number[],
    pos: number,
    given: number,
): void {
    while (pos < contributors.length) {
        const giver = state.generals[contributors[pos]]
        if (!giver?.alive || giver.hand.length === 0) { pos += 1; continue }
        if (!receiver.alive) return
        askPickCard(state, giver, `${XIANGRU}_gift`, '相濡',
            `选择交给【${getGeneralName(receiver)}】一张手牌（可放弃）`, {
                count: 1, mode: 'give',
                candidateCardIds: giver.hand.map(c => c.id),
                extra: {
                    zhangjiao_shan_xiangru_giftReceiverIndex: indexOfGeneral(state, receiver),
                    zhangjiao_shan_xiangru_giftContributors: contributors,
                    zhangjiao_shan_xiangru_giftPos: pos,
                    zhangjiao_shan_xiangru_giftGiven: given,
                },
            })
        return
    }
    if (given > 0) addLog(state, `【${getGeneralName(receiver)}】因【相濡】失去所有手牌，其他角色共交给其${given}张牌`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${XIANGRU}_gift`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIANGRU)
    const receiver = state.generals[ctx.zhangjiao_shan_xiangru_giftReceiverIndex ?? -1]
    const contributors = ctx.zhangjiao_shan_xiangru_giftContributors ?? []
    const pos = ctx.zhangjiao_shan_xiangru_giftPos ?? 0
    const given = ctx.zhangjiao_shan_xiangru_giftGiven ?? 0
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    if (!receiver?.alive) return
    if (data.action !== 'decline' && ids.length > 0) {
        const id = ids[0]
        if (!general.hand.some(c => c.id === id)) return { error: '只能选择自己的手牌' }
        const i = general.hand.findIndex(c => c.id === id)
        const [card] = general.hand.splice(i, 1)
        receiver.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【相濡】交给【${getGeneralName(receiver)}】${card.name}`)
        askXiangruGiftNext(state, receiver, contributors, pos + 1, given + 1)
    } else {
        askXiangruGiftNext(state, receiver, contributors, pos + 1, given)
    }
}) as ResponseHandler)

/** 相濡：致命伤害的拦截（`registerDamageInterceptHook`） */
export function maybeXiangruIntercept(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    resumeOpts?: Record<string, unknown>,
): boolean {
    if (amount <= 0 || !target.alive) return false
    if ((resumeOpts as Record<string, unknown> | undefined)?.skipXiangru) return false
    // 非致命伤害不触发
    if (target.hp - amount > 0) return false
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === XIANGRU)) return false
    const owner = state.generals.find((g) => g.alive && hasSkill(g, XIANGRU))
    if (!owner) return false

    let payer: GeneralInstance | null = null
    if (target === owner) {
        // 觉醒后：每回合限一次；未觉醒：不额外限次（改为弃两张）
        if (owner.xiangruAwakened && owner.xiangruSelfTurn === state.turnSerial) return false
        payer = state.generals.find((g) => g.alive && g !== owner && g.hp < g.maxHp
            && g.hand.length >= (owner.xiangruAwakened ? 2 : 1)) ?? null
    } else {
        if (target.hp >= target.maxHp) return false
        if (owner.xiangruAwakened && owner.xiangruTurn === state.turnSerial) return false
        if (owner.hand.length < (owner.xiangruAwakened ? 2 : 1)) return false
        payer = owner
    }
    if (!payer) return false

    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: XIANGRU,
            skillName: '相濡',
            description: owner.xiangruAwakened
                ? `令【${getGeneralName(payer)}】弃置两张牌，防止【${getGeneralName(target)}】受到的 ${amount} 点致命伤害`
                : `令【${getGeneralName(payer)}】交给伤害来源一张牌，防止【${getGeneralName(target)}】受到的 ${amount} 点致命伤害`,
            options: [
                { action: 'confirm', label: '发动：防止此伤害' },
                { action: 'decline', label: '不发动' },
            ],
            zhangjiao_shan_xiangru_targetIndex: indexOfGeneral(state, target),
            zhangjiao_shan_xiangru_payerIndex: indexOfGeneral(state, payer),
            zhangjiao_shan_xiangru_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
            zhangjiao_shan_xiangru_amount: amount,
            zhangjiao_shan_xiangru_opts: resumeOpts,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【相濡】，防止【${getGeneralName(target)}】受到的致命伤害`)
    return true
}

registerDamageInterceptHook(({ state, attacker, target, amount, resumeOpts }) =>
    maybeXiangruIntercept(state, attacker, target, amount, resumeOpts as Record<string, unknown> | undefined))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIANGRU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIANGRU)
    state.pendingResponseQueue.shift()
    const target = state.generals[ctx.zhangjiao_shan_xiangru_targetIndex ?? -1]
    const attacker = state.generals[ctx.zhangjiao_shan_xiangru_attackerIndex ?? -1] ?? null
    if (data.action !== 'confirm' || !general.alive) {
        // 放弃：把这次致命伤害原样结算回去（拦截钩子已把这次结算吞掉）
        if (target?.alive && attacker) {
            dealDamage(state, attacker, target, ctx.zhangjiao_shan_xiangru_amount ?? 1, undefined,
                { ...((ctx.zhangjiao_shan_xiangru_opts as Record<string, unknown> | undefined) ?? {}), skipXiangru: true } as any)
        }
        return
    }
    const payer = state.generals[ctx.zhangjiao_shan_xiangru_payerIndex ?? -1]
    if (!target?.alive || !payer?.alive) return

    const resumeBase = {
        zhangjiao_shan_xiangru_targetIndex: ctx.zhangjiao_shan_xiangru_targetIndex,
        zhangjiao_shan_xiangru_payerIndex: ctx.zhangjiao_shan_xiangru_payerIndex,
        zhangjiao_shan_xiangru_attackerIndex: ctx.zhangjiao_shan_xiangru_attackerIndex,
        zhangjiao_shan_xiangru_amount: ctx.zhangjiao_shan_xiangru_amount,
        zhangjiao_shan_xiangru_opts: ctx.zhangjiao_shan_xiangru_opts,
    }
    if (general.xiangruAwakened) {
        // 觉醒后：弃哪两张由付款方自己选
        if (payer.hand.length < 2) return
        askPickCard(state, payer, `${XIANGRU}_pay`, '相濡',
            `弃置两张手牌，防止【${getGeneralName(target)}】受到的致命伤害`, {
                count: 2, mode: 'discard',
                candidateCardIds: payer.hand.map(c => c.id),
                extra: {
                    ...resumeBase, mandatory: true, minCount: 2,
                    zhangjiao_shan_xiangru_payKind: 'awakened', zhangjiao_shan_xiangru_ownerIndex: indexOfGeneral(state, general),
                },
            })
        return
    }

    // 未觉醒：本回合首次为交一张牌给伤害来源，此后改为弃两张
    const first = general.xiangruCountTurn !== state.turnSerial
    const need = first ? 1 : 2
    if (payer.hand.length < need) return
    const source = state.generals[ctx.zhangjiao_shan_xiangru_attackerIndex ?? -1] ?? null
    const fallback = state.generals.find((g) => g.alive && g !== payer && g !== target) ?? payer
    const receiverIdx = indexOfGeneral(state, source?.alive ? source : fallback)
    askPickCard(state, payer, `${XIANGRU}_pay`, '相濡',
        first
            ? `选择交给【${getGeneralName(state.generals[receiverIdx] ?? payer)}】一张手牌，防止【${getGeneralName(target)}】受到的致命伤害`
            : `弃置两张手牌，防止【${getGeneralName(target)}】受到的致命伤害`, {
            count: need, mode: 'discard',
            candidateCardIds: payer.hand.map(c => c.id),
            extra: {
                ...resumeBase, mandatory: true, minCount: need,
                zhangjiao_shan_xiangru_payKind: first ? 'give' : 'discard',
                zhangjiao_shan_xiangru_ownerIndex: indexOfGeneral(state, general),
                zhangjiao_shan_xiangru_receiverIndex: receiverIdx,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${XIANGRU}_pay`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIANGRU)
    const kind = ctx.zhangjiao_shan_xiangru_payKind ?? ''
    const need = kind === 'awakened' || kind === 'discard' ? 2 : 1
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== need) return { error: `请选择${need}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    const target = state.generals[ctx.zhangjiao_shan_xiangru_targetIndex ?? -1]
    const owner = state.generals[ctx.zhangjiao_shan_xiangru_ownerIndex ?? -1]
    if (!target?.alive || !owner?.alive) { state.pendingResponseQueue.shift(); return }
    state.pendingResponseQueue.shift()
    const cards: any[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) cards.push(general.hand.splice(i, 1)[0])
    }
    if (cards.length < need) return
    if (kind === 'awakened') {
        discardCardsOf(state, general, cards)
        if (ctx.zhangjiao_shan_xiangru_targetIndex === ctx.zhangjiao_shan_xiangru_payerIndex) owner.xiangruSelfTurn = state.turnSerial
        else owner.xiangruTurn = state.turnSerial
        addLog(state, `【${getGeneralName(owner)}】【相濡】令【${getGeneralName(general)}】弃置两张牌，`
            + `防止了【${getGeneralName(target)}】受到的致命伤害`)
        giftAfterHandEmptied(state, general)
        return
    }
    if (kind === 'give') {
        owner.xiangruCountTurn = state.turnSerial
        const receiver = state.generals[ctx.zhangjiao_shan_xiangru_receiverIndex ?? -1]
        if (receiver?.alive && receiver !== general) {
            receiver.hand.push(cards[0])
            addLog(state, `【${getGeneralName(owner)}】【相濡】令【${getGeneralName(general)}】`
                + `交给【${getGeneralName(receiver)}】一张牌，防止了致命伤害`)
        } else {
            discardCardsOf(state, general, cards)
            addLog(state, `【${getGeneralName(owner)}】【相濡】令【${getGeneralName(general)}】弃置一张牌，防止了致命伤害`)
        }
        return
    }
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(owner)}】【相濡】令【${getGeneralName(general)}】弃置两张牌，防止了致命伤害`)
    giftAfterHandEmptied(state, general)
}) as ResponseHandler)

// ── 悟道 ────────────────────────────────────────────────────

/** 悟道：一名角色进入濒死状态时，若你没有手牌 → 觉醒 */
export function maybeWudaoAwaken(state: GameState, dying: GeneralInstance): void {
    const zj = state.generals.find((g) => g.alive && hasSkill(g, WUDAO) && !g.xiangruAwakened)
    if (!zj) return
    if (zj.hand.length > 0) return
    zj.xiangruAwakened = true
    zj.maxHp += 1
    recoverHp(state, zj, 1)
    zj.acquiredSkills = [...(zj.acquiredSkills ?? []), JINGLEI]
    addLog(state, `【${getGeneralName(zj)}】【悟道】觉醒：体力上限+1并回复1点体力，获得【惊雷】，【相濡】已修改`)
}

registerDyingRescueAskHook(5, (state, dying) => maybeWudaoAwaken(state, dying))

// ── 惊雷 ────────────────────────────────────────────────────

/** 准备阶段 / 有角色死亡后：可以选一人挨打 */
export function maybeJingleiAsk(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, JINGLEI)) return
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === JINGLEI)) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (cands.length < 2) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: JINGLEI,
            skillName: '惊雷',
            description: '选择一名角色，令任意名手牌数之和小于其的角色各对其造成 1 点雷电伤害',
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            zhangjiao_shan_jinglei_cands: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【惊雷】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JINGLEI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JINGLEI)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    const cands = (ctx.zhangjiao_shan_jinglei_cands ?? [])
        .filter((i) => state.generals[i]?.alive)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${JINGLEI}_target`, '惊雷', '选择受到雷电伤害的角色', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JINGLEI}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JINGLEI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    // 候选：手牌数小于目标手牌数的其他角色（可多选，合计仍要小于目标）
    const group = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== idx && g.hand.length < target.hand.length)
        .map(({ i }) => i)
    if (group.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【惊雷】没有手牌数之和小于目标的其他角色`)
        return
    }
    askChooseTarget(state, general, `${JINGLEI}_group`, '惊雷',
        `选择合计手牌数小于【${getGeneralName(target)}】手牌数（${target.hand.length}）的任意名角色`,
        group, {
            maxCount: group.length,
            zhangjiao_shan_jinglei_targetIndex: idx,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JINGLEI}_group`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JINGLEI)
    const cands = ctx.candidateIndices ?? []
    const picked = (data.targetIndices ?? []) as number[]
    if (picked.length === 0) return { error: '至少选择一名角色' }
    if (picked.some((i) => !cands.includes(i))) return { error: '选择了不合法的角色' }
    const targetIdx = ctx.zhangjiao_shan_jinglei_targetIndex ?? -1
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const sum = picked.reduce((acc, i) => acc + (state.generals[i]?.hand.length ?? 0), 0)
    if (sum >= target.hand.length) return { error: '所选角色的手牌数之和不小于目标的手牌数' }
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【惊雷】令${picked.length}名角色各对【${getGeneralName(target)}】造成1点雷电伤害`)
    for (const i of picked) {
        const src = state.generals[i]
        if (!src?.alive || !target.alive) continue
        dealDamage(state, src, target, 1, undefined, { nature: 'thunder' } as any)
    }
}) as ResponseHandler)

// 死亡后触发：阵亡弃牌前询问（死亡结算结束后再问会丢掉时机）
registerDeathBeforeDiscardHook(30, (state) => {
    for (const g of state.generals) {
        if (g.alive && hasSkill(g, JINGLEI)) maybeJingleiAsk(state, g)
    }
})

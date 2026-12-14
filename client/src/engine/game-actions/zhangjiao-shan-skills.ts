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
 * 实现说明（与文本的偏差，只此一处）：
 *   - 相濡的「谁出牌 / 谁弃两张」在引擎里难以让「另一个玩家」代付代价并发询问，
 *     因此确认询问一律发给闪张角本人，代价从实际应付出的一方扣（未觉醒时给牌方 /
 *     觉醒后弃两张的一方）；觉醒后「其他角色可依次交给其一张牌」按「每个手牌不为空的
 *     其他角色各交一张」自动结算，不做逐个询问。
 *   - 相濡的「致命伤害」判定为 `target.hp - amount <= 0`（引擎没有单独的致命伤钩子）。
 */
import {
    GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    cardKeepValue, discardCardsOf, hasSkill, indexOfGeneral, recoverHp,
} from './base'
import {
    askChooseTarget, dealDamage, registerDamageInterceptHook,
} from './damage'
import { registerDyingRescueAskHook, registerDeathBeforeDiscardHook } from './dying-hooks'

export const XIANGRU = 'zhangjiao_shan_xiangru'
export const WUDAO = 'zhangjiao_shan_wudao'
export const JINGLEI = 'zhangjiao_shan_jinglei'

// ── 相濡 ────────────────────────────────────────────────────

function lowestCards(general: GeneralInstance, count: number): GeneralInstance['hand'] {
    return [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b)).slice(0, count)
}

/** 把「因相濡失去所有手牌」的补偿发下去：其他每个有手牌的角色各交一张 */
function giftAfterHandEmptied(state: GameState, receiver: GeneralInstance): void {
    if (receiver.hand.length > 0) return
    let given = 0
    for (const g of state.generals) {
        if (!g.alive || g === receiver || g.hand.length === 0) continue
        const [c] = lowestCards(g, 1)
        if (!c) continue
        g.hand = g.hand.filter((x) => x.id !== c.id)
        receiver.hand.push(c)
        given += 1
    }
    if (given > 0) addLog(state, `【${getGeneralName(receiver)}】因【相濡】失去所有手牌，其他角色共交给其${given}张牌`)
}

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
    let selfSave = false
    if (target === owner) {
        // 觉醒后：每回合限一次；未觉醒：不额外限次（改为弃两张）
        if (owner.xiangruAwakened && owner.xiangruSelfTurn === state.turnSerial) return false
        payer = state.generals.find((g) => g.alive && g !== owner && g.hp < g.maxHp
            && g.hand.length >= (owner.xiangruAwakened ? 2 : 1)) ?? null
        selfSave = true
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
            xiangru_targetIndex: indexOfGeneral(state, target),
            xiangru_payerIndex: indexOfGeneral(state, payer),
            xiangru_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
            xiangru_amount: amount,
            xiangru_self: selfSave,
            xiangru_opts: resumeOpts,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【相濡】，防止【${getGeneralName(target)}】受到的致命伤害`)
    return true
}

registerDamageInterceptHook(({ state, attacker, target, amount, resumeOpts }) =>
    maybeXiangruIntercept(state, attacker, target, amount, resumeOpts as Record<string, unknown> | undefined))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIANGRU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const target = state.generals[(ctx.xiangru_targetIndex as number) ?? -1]
    const attacker = state.generals[(ctx.xiangru_attackerIndex as number) ?? -1] ?? null
    if (data.action !== 'confirm' || !general.alive) {
        // 放弃：把这次致命伤害原样结算回去（拦截钩子已把这次结算吞掉）
        if (target?.alive && attacker) {
            dealDamage(state, attacker, target, (ctx.xiangru_amount as number) ?? 1, undefined,
                { ...((ctx.xiangru_opts as Record<string, unknown> | undefined) ?? {}), skipXiangru: true } as any)
        }
        return
    }
    const payer = state.generals[(ctx.xiangru_payerIndex as number) ?? -1]
    if (!target?.alive || !payer?.alive) return

    if (general.xiangruAwakened) {
        const cost = lowestCards(payer, 2)
        if (cost.length < 2) return
        payer.hand = payer.hand.filter((c) => !cost.some((x) => x.id === c.id))
        discardCardsOf(state, payer, cost)
        if (ctx.xiangru_self) general.xiangruSelfTurn = state.turnSerial
        else general.xiangruTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【相濡】令【${getGeneralName(payer)}】弃置两张牌，`
            + `防止了【${getGeneralName(target)}】受到的致命伤害`)
        giftAfterHandEmptied(state, payer)
        return
    }

    // 未觉醒：本回合首次为交一张牌给伤害来源，此后改为弃两张
    const first = general.xiangruCountTurn !== state.turnSerial
    general.xiangruCountTurn = state.turnSerial
    const source = state.generals[(ctx.xiangru_attackerIndex as number) ?? -1] ?? null
    if (first) {
        const [c] = lowestCards(payer, 1)
        if (c) {
            payer.hand = payer.hand.filter((x) => x.id !== c.id)
            const receiver = source ?? state.generals.find((g) => g.alive && g !== payer && g !== target)
            receiver?.hand.push(c)
            addLog(state, `【${getGeneralName(general)}】【相濡】令【${getGeneralName(payer)}】`
                + `交给【${getGeneralName(receiver ?? payer)}】一张牌，防止了致命伤害`)
        }
    } else {
        const cost = lowestCards(payer, 2)
        if (cost.length < 2) return
        payer.hand = payer.hand.filter((c) => !cost.some((x) => x.id === c.id))
        discardCardsOf(state, payer, cost)
        addLog(state, `【${getGeneralName(general)}】【相濡】令【${getGeneralName(payer)}】弃置两张牌，防止了致命伤害`)
        giftAfterHandEmptied(state, payer)
    }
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
            jinglei_cands: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【惊雷】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JINGLEI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    const cands = ((ctx.jinglei_cands as number[] | undefined) ?? [])
        .filter((i) => state.generals[i]?.alive)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${JINGLEI}_target`, '惊雷', '选择受到雷电伤害的角色', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JINGLEI}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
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
        group, { maxCount: group.length, jinglei_targetIndex: idx })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JINGLEI}_group`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const picked = (data.targetIndices ?? []) as number[]
    if (picked.length === 0) return { error: '至少选择一名角色' }
    if (picked.some((i) => !cands.includes(i))) return { error: '选择了不合法的角色' }
    const targetIdx = ((ctx as any).jinglei_targetIndex as number | undefined) ?? -1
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

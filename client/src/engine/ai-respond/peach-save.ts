/**
 * 濒死求桃的 AI 取值：先问队友还是自己吃、出哪张桃，以及酒/技能当桃时的替代顺序。
 *
 * 依赖从 `./deps` 取（见该文件里的活绑定），本文件不自己 import 结算层。
 */
import { zhenyuReady } from './shared'
import { isEnemy, xiaofanResponseCandidates } from './deps'
import { keepValue } from '../ai-keep-context'
import { planPeachSave } from '../ai-respond-helpers'
import type { PendingContext } from '../pending-context'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { CardCategory } from 'sgsoffline-shared'
import type { GameState, PendingResponse } from 'sgsoffline-shared'

/** 求桃（PEACH_SAVE_ASK）：挑付款人、方法与牌，返回应记入 trace 的候选 key */
export function respondPeachSave(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{
        key: string; score: number; note?: string
        act?: { payload: Record<string, unknown> }
    }>,
    traceMeta: Record<string, unknown>,
): string | undefined {
    let traceChosenKey: string | undefined
    const declineKey = `${pending.type}:decline`
    // 领戍（谋淳于琼）：本回合未受伤时把非基本手牌当【桃】救己方
    const lsPeachSelf = state.generals[targetIndex]
    const lsDying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
    const lsPeachCard = lsPeachSelf?.hand
        .filter((c) => c.category !== CardCategory.BASIC)
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (knowsSkill(lsPeachSelf, 'chunyuqiong_mou_lingshu') && lsPeachSelf && lsPeachCard
        && (lsPeachSelf.damageDealtThisTurn ?? 0) === 0 && (lsPeachSelf.damageTakenThisTurn ?? 0) === 0
        && (lsPeachSelf === lsDying || (lsDying && !isEnemy(state, lsDying, playerId)))) {
        traceCandidates.push({
            key: `${pending.type}:lingshu`, score: 100,
            act: { payload: { action: 'lingshu', cardId: lsPeachCard.id } },
        })
        traceCandidates.push({ key: declineKey, score: 12, act: { payload: { action: 'decline' } } })
        payload.action = 'lingshu'
        payload.cardId = lsPeachCard.id
        return `${pending.type}:lingshu`
    }
    // 镇御（谋朱然）：可免费视为【桃】时优先用
    if (zhenyuReady(state, state.generals[targetIndex])
        && !!lsDying && (lsDying === state.generals[targetIndex] || !isEnemy(state, lsDying, playerId))) {
        traceCandidates.push({
            key: `${pending.type}:zhenyu_peach`, score: 108,
            act: { payload: { action: 'zhenyu_peach' } },
        })
        traceCandidates.push({ key: declineKey, score: 12, act: { payload: { action: 'decline' } } })
        payload.action = 'zhenyu_peach'
        return `${pending.type}:zhenyu_peach`
    }
    const plan = planPeachSave(state, playerId, targetIndex, ctx)
    if (!plan) {
        traceCandidates.push({
            key: declineKey, score: 80, note: '无人可救',
            act: { payload: { action: 'decline' } },
        })
        return
    }
    // 嚣翻（彭羕）：轮到自己出桃时，牌堆底有桃/酒就免手牌救援
    const xfPeachSelf = state.generals[targetIndex]
    const xfDying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
    if (plan.payerIndex === targetIndex && knowsSkill(xfPeachSelf, 'pengyang_xiaofan')
        && xiaofanResponseCandidates(state, xfPeachSelf!, 'peach', xfDying).length > 0) {
        traceCandidates.push({
            key: `${pending.type}:xiaofan`, score: 118,
            act: { payload: { action: 'xiaofan' } },
        })
        traceCandidates.push({ key: declineKey, score: 12, act: { payload: { action: 'decline' } } })
        traceChosenKey = `${pending.type}:xiaofan`
        payload.action = 'xiaofan'
        return
    }
    traceMeta.dying = ctx.dyingGeneralIndex
    traceMeta.askers = [targetIndex, ...(ctx.remainingAskers ?? [])]
    traceMeta.payer = plan.payerIndex
    traceMeta.chosenMethod = plan.method.label
    traceMeta.options = plan.options.map((o) => ({
        index: o.index,
        label: o.method.label,
        cost: o.method.cost,
    }))
    // 每条候选带一份「选它要发的 payload」，离线 A/B 才有得比。
    // 求桃是应答期唯一「规则分几乎没区分度」的类型（前两名分差 <10 占 88%），
    // 所以这一批只给它补；其余 pending 的候选仍然没有 act，统计里算不可比。
    const methodPayload = (method: typeof plan.method): Record<string, unknown> => {
        const out: Record<string, unknown> = { action: method.action }
        if (method.cardId) out.cardId = method.cardId
        if (method.cardIds) out.cardIds = method.cardIds
        if (method.targetIndex !== undefined) out.targetIndex = method.targetIndex
        return out
    }
    for (const option of plan.options) {
        const key = `${pending.type}:${option.method.action}:${option.method.label}@${option.index}`
        traceCandidates.push({
            key, score: 120 - option.method.cost, note: option.method.label,
            act: { payload: methodPayload(option.method) },
        })
        if (option.index === plan.payerIndex) traceMeta.payerKey = key
    }
    traceCandidates.push({ key: declineKey, score: 12, act: { payload: { action: 'decline' } } })
    if (plan.payerIndex === targetIndex) {
        traceChosenKey = traceMeta.payerKey as string
        payload.action = plan.method.action
        if (plan.method.cardId) payload.cardId = plan.method.cardId
        if (plan.method.cardIds) payload.cardIds = plan.method.cardIds
        if (plan.method.targetIndex !== undefined) payload.targetIndex = plan.method.targetIndex
    } else {
        traceChosenKey = declineKey
    }
    return traceChosenKey
}

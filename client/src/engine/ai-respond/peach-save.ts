/**
 * 濒死求桃的 AI 取值：先问队友还是自己吃、出哪张桃，以及酒/技能当桃时的替代顺序。
 *
 * 依赖从 `./deps` 取（见该文件里的活绑定），本文件不自己 import 结算层。
 */
import { zhenyuReady } from './shared'
import { isEnemy, xiaofanResponseCandidates } from './deps'
import { keepValue } from '../ai-keep-context'
import { doomedFlankInfo } from '../ai-forecast'
import { planPeachSave } from '../ai-respond-helpers'
import type { PendingContext } from '../pending-context'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { BasicCardName, CardCategory } from 'sgsoffline-shared'
import type { GameState, PendingResponse } from 'sgsoffline-shared'
import { getCentralCards } from '../game-actions/base'
import { zhaoyunMouLongdanOutput } from '../game-actions/zhaoyun-mou-skills'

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
    // 统率三军：己方边锋已被队友收掉并进入濒死，且判定下次行动前必死——不救：
    // 桃留给能继续行动的队友；击杀奖励由队友拿（摸 2 张），避免敌方收掉后摸牌。
    {
        const dyingIndex = typeof ctx.dyingGeneralIndex === 'number' ? ctx.dyingGeneralIndex : -1
        const dying = dyingIndex >= 0 ? state.generals[dyingIndex] : undefined
        const attackerIndex = typeof ctx.attackerGeneralIndex === 'number' ? ctx.attackerGeneralIndex : -1
        const attacker = attackerIndex >= 0 ? state.generals[attackerIndex] : undefined
        const asker = state.generals[targetIndex]
        const hasPeach = !!asker?.hand.some(
            (c) => c.category === CardCategory.BASIC && c.name === BasicCardName.PEACH,
        )
        const hasSaveSkill = !!asker && (
            knowsSkill(asker, 'chunyuqiong_mou_lingshu')
            || knowsSkill(asker, 'wangmingshan_zu_shengmo')
            || knowsSkill(asker, 'pengyang_xiaofan')
            || zhenyuReady(state, asker)
            || (knowsSkill(asker, 'zhaoyun_mou_longdan')
                && zhaoyunMouLongdanOutput(asker).includes(String(BasicCardName.PEACH)))
        )
        if (dying?.alive && dyingIndex !== targetIndex && attacker?.alive
            && attacker.faction === dying.faction && attackerIndex !== dyingIndex
            && !isEnemy(state, attacker, playerId) && (hasPeach || hasSaveSkill)
            && doomedFlankInfo(state, playerId, dyingIndex)?.doomed) {
            traceCandidates.push({
                key: declineKey, score: 96,
                note: '不救必死边锋：留住【桃】',
                act: { payload: { action: 'decline' } },
            })
            payload.action = 'decline'
            return declineKey
        }
    }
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
    // 剩墨（族王明山）：需要使用基本牌时从本回合弃牌堆取一张牌，视为使用【桃】救援
    {
        const smSelf = state.generals[targetIndex]
        const smDying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
        if (knowsSkill(smSelf, 'wangmingshan_zu_shengmo') && smSelf
            && (smSelf === smDying || (smDying && !isEnemy(state, smDying, playerId)))
            && smSelf.shengmoRound !== (state.roundSerial ?? 0)
            && !(smSelf.shengmoUsedBasics ?? []).includes('peach')) {
            const usedPts = smSelf.shengmoUsedPoints ?? []
            const turnDiscard = getCentralCards(state)
            const vals = turnDiscard.map(c => c.value)
            const maxV = Math.max(...vals)
            const minV = Math.min(...vals)
            const pick = turnDiscard.find(c => !usedPts.includes(c.value) && c.value > minV && c.value < maxV)
            if (pick) {
                traceCandidates.push({
                    key: `${pending.type}:shengmo`, score: 105,
                    act: { payload: { action: 'shengmo', cardId: pick.id } },
                })
                traceCandidates.push({ key: declineKey, score: 12, act: { payload: { action: 'decline' } } })
                payload.action = 'shengmo'
                payload.cardId = pick.id
                return `${pending.type}:shengmo`
            }
        }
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

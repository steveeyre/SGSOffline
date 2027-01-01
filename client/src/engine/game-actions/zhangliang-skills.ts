import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池：张梁（群 / 男 / 4 体力）。
 *
 * 集军：当你使用牌指定自己为目标后，你可以进行一次判定，然后你获得判定牌或
 *       将判定牌置于你的武将牌上，称为“方”。
 * 方统：结束阶段，你可以将一张手牌置入“方”中，然后你可以移去任意张“方”，
 *       对一名其他角色造成 1 点雷电伤害（若移去的“方”的点数之和等于 36，
 *       改为造成 3 点雷电伤害）。
 */
import {
    BasicCardName,
    ResponseType,
    TrickCardName,
    type Card,
    type GameState,
    type GeneralInstance,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { skillPendingCtx } from '../pending-context'
import { registerCardTargetedHook } from '../rule-hooks'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { advanceTurnGuarded } from './skill-core'
import { dealDamage } from './damage'
import { askPickCard } from './skill-primitives'
import { performSkillJudge } from './judge'

export const ZHANGLIANG_JIJUN = 'zhangliang_jijun'
export const ZHANGLIANG_FANGTONG = 'zhangliang_fangtong'

const JIJUN_CARD = 'zhangliang_jijun_place'
const FANGTONG_PUT = 'zhangliang_fangtong_put'
const FANGTONG_TARGET = 'zhangliang_fangtong_target'
const FANGTONG_REMOVE = 'zhangliang_fangtong_remove'

function fangOf(g: GeneralInstance): Card[] {
    return g.zhangliangFang ?? (g.zhangliangFang = [])
}

// ── 集军：使用牌指定自己为目标后 ────────────────────────────────

registerCardTargetedHook((state, user, card, targets) => {
    if (!user.alive || !hasSkill(user, ZHANGLIANG_JIJUN)) return
    // 桃、酒与无中生有在自己使用时引擎不要求选择目标（targets 为空），按“指定自己为目标”处理
    const implicitSelf = targets.length === 0
        && (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE
            || card.name === TrickCardName.DRAW_TWO)
    if (!targets.includes(user) && !implicitSelf) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: ZHANGLIANG_JIJUN,
            skillName: '集军',
            description: '使用牌指定自己为目标：进行一次判定，然后获得判定牌或将其置于武将牌上，称为“方”？',
            options: [
                { action: 'yes', label: '发动集军（判定）' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【集军】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGLIANG_JIJUN, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yes') return
    if (!hasSkill(general, ZHANGLIANG_JIJUN)) return
    performSkillJudge(state, general, 'zhangliang_jijun', '集军', {
        zhangliang_jijun_ownerIndex: indexOfGeneral(state, general),
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIJUN_CARD, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHANGLIANG_JIJUN)
    const cardId = String(ctx.zhangliang_jijun_placeId ?? '')
    const idx = state.discard.findIndex(c => c.id === cardId)
    if (idx < 0) return
    const card = state.discard[idx]
    state.discard.splice(idx, 1)
    if (String(data.action ?? '') === 'fang') {
        fangOf(general).push(card)
        addLog(state, `【${getGeneralName(general)}】【集军】将判定牌${cardFullName(card)}置于武将牌上，称为“方”`)
    } else {
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【集军】获得判定牌${cardFullName(card)}`)
    }
}) as ResponseHandler)

// ── 方统：结束阶段 ────────────────────────────────────────────

export function maybeZhangliangFangtongEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, ZHANGLIANG_FANGTONG)) return
    const key = currentPhaseKey(state)
    if (general.zhangliangFangtongEndKey === key) return
    general.zhangliangFangtongEndKey = key
    if (general.hand.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHANGLIANG_FANGTONG,
            skillName: '方统',
            description: '结束阶段：将一张手牌置入“方”中，然后可以移去若干张“方”，对一名其他角色造成雷电伤害？',
            options: [
                { action: 'yes', label: '发动方统' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【方统】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGLIANG_FANGTONG, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yes') {
        advanceTurnGuarded(state)
        return
    }
    if (!general.alive || general.hand.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    askPickCard(state, general, FANGTONG_PUT, '方统',
        '选择一张手牌置入“方”中', {
            count: 1,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, FANGTONG_PUT, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ids = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))
    const cardId = ids[0]
    const handIdx = cardId ? general.hand.findIndex(c => c.id === cardId) : -1
    if (handIdx < 0) {
        addLog(state, `【${getGeneralName(general)}】【方统】未选择手牌，放弃发动`)
        advanceTurnGuarded(state)
        return
    }
    const [card] = general.hand.splice(handIdx, 1)
    fangOf(general).push(card)
    addLog(state, `【${getGeneralName(general)}】【方统】将${cardFullName(card)}置入“方”中（现有${fangOf(general).length}张“方”）`)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && g !== general && idx !== indexOfGeneral(state, general))
        .map(({ idx }) => idx)
    if (candidates.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: FANGTONG_TARGET,
            skillName: '方统',
            description: '选择一名其他角色（然后移去若干张“方”对其造成雷电伤害）',
            candidateIndices: candidates,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, FANGTONG_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHANGLIANG_FANGTONG)
    const targetIdx = data.targetIndex as number | undefined
    const cands = ctx.candidateIndices ?? []
    if (data.action === 'decline' || targetIdx === undefined || !cands.includes(targetIdx)) {
        advanceTurnGuarded(state)
        return
    }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) {
        advanceTurnGuarded(state)
        return
    }
    const fang = fangOf(general)
    if (fang.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: FANGTONG_REMOVE,
            skillName: '方统',
            description: `选择要移去的“方”（至少一张；点数之和等于 36 时伤害改为 3 点）`,
            options: [
                ...fang.map(c => ({ action: `card:${c.id}`, label: `移去${cardFullName(c)}（点数${c.value}）` })),
                ...(Number(ctx.zhangliang_fangtong_removedCount ?? 0) > 0
                    ? [{ action: 'stop', label: '结束移去并造成伤害' }]
                    : []),
            ],
            zhangliang_fangtong_targetIndex: targetIdx,
            zhangliang_fangtong_removedSum: ctx.zhangliang_fangtong_removedSum ?? 0,
            zhangliang_fangtong_removedCount: ctx.zhangliang_fangtong_removedCount ?? 0,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FANGTONG_REMOVE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHANGLIANG_FANGTONG)
    const action = String(data.action ?? '')
    const targetIdx = ctx.zhangliang_fangtong_targetIndex ?? -1
    const target = state.generals[targetIdx]
    let removedSum = ctx.zhangliang_fangtong_removedSum ?? 0
    let removedCount = ctx.zhangliang_fangtong_removedCount ?? 0

    if (action.startsWith('card:')) {
        const cardId = action.slice('card:'.length)
        const fang = fangOf(general)
        const idx = fang.findIndex(c => c.id === cardId)
        if (idx < 0) return
        const [card] = fang.splice(idx, 1)
        enterDiscardPile(state, card)
        removedSum += card.value
        removedCount += 1
        addLog(state, `【${getGeneralName(general)}】【方统】移去“方”${cardFullName(card)}（点数${card.value}，累计${removedSum}）`)
        if (fang.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: FANGTONG_REMOVE,
                    skillName: '方统',
                    description: '可继续移去“方”，或结束移去并造成伤害',
                    options: [
                        ...fang.map(c => ({ action: `card:${c.id}`, label: `移去${cardFullName(c)}（点数${c.value}）` })),
                        { action: 'stop', label: '结束移去并造成伤害' },
                    ],
                    zhangliang_fangtong_targetIndex: targetIdx,
                    zhangliang_fangtong_removedSum: removedSum,
                    zhangliang_fangtong_removedCount: removedCount,
                },
            })
            return
        }
        // 没有剩余“方”则自动结算
    } else if (action !== 'stop') {
        advanceTurnGuarded(state)
        return
    }

    if (removedCount === 0) {
        advanceTurnGuarded(state)
        return
    }
    if (!target?.alive) {
        advanceTurnGuarded(state)
        return
    }
    const amount = removedSum === 36 ? 3 : 1
    addLog(state, `【${getGeneralName(general)}】【方统】移去${removedCount}张“方”（点数和${removedSum}），对【${getGeneralName(target)}】造成${amount}点雷电伤害`)
    dealDamage(state, general, target, amount, undefined, { nature: 'thunder' })
    advanceTurnGuarded(state)
}) as ResponseHandler)
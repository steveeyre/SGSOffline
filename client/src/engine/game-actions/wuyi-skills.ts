/**
 * 吴懿（改版）。
 *   奔袭：每轮开始时选一名其他角色，本轮内其攻击范围视为你的，你使用【杀】/普通锦囊可额外指定其攻击范围内一名其他角色。
 *   识变：当你距离1以内的角色每回合首次使用【杀】或普通锦囊牌结算结束后，你可摸一张牌，然后可视为使用此牌。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { isSlashName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { currentRound, hasSkill, hasWeimu, indexOfGeneral, isWithinDistanceOne } from './base'
import { engineDeps } from './generals-shared'
import { handleTrickCard } from './card-play-tricks'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerSkillResponse, resolveTargets, type ResponseHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { drawForGeneral } from './damage'

export const BENXI = 'wuyi_benxi'
export const SHIBIAN = 'wuyi_shibian'

const ASK_BENXI = 'wuyi_benxi_ask'
const CHOOSE_BENXI = 'wuyi_benxi_target'
const ASK_SHIBIAN_COPY = 'wuyi_shibian_copy'
const ASK_SHIBIAN_COPY_USE = 'wuyi_shibian_copy_use'

function hasBenxi(g: GeneralInstance): boolean {
    return hasSkill(g, BENXI)
}

function hasShibian(g: GeneralInstance): boolean {
    return hasSkill(g, SHIBIAN)
}

/** 本轮选定的同伴（死亡或跨轮即失效） */
function benxiAlly(state: GameState, g: GeneralInstance): GeneralInstance | undefined {
    if (!hasBenxi(g)) return undefined
    if (g.shibianRound !== currentRound(state)) return undefined
    const ally = state.generals[g.shibianAllyIndex ?? -1]
    return ally?.alive ? ally : undefined
}

/** 奔袭①：目标是否落在「同伴的攻击范围」里 */
export function wuyiShibianCovers(state: GameState, g: GeneralInstance, target: GeneralInstance): boolean {
    const ally = benxiAlly(state, g)
    if (!ally || ally === target || target === g) return false
    return getAttackRange(ally, target, state.generals).inRange
}

/** 奔袭是否已生效（供 `slashMaxTargets` 判额度） */
export function wuyiShibianActive(state: GameState, g: GeneralInstance): boolean {
    return !!benxiAlly(state, g)
}

/** 每轮开始：问一次奔袭（在自己的回合开始处调用，按轮去重） */
export function maybeWuyiShibian(state: GameState, general: GeneralInstance): void {
    if (!hasBenxi(general)) return
    const round = currentRound(state)
    if (general.shibianRound === round) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_BENXI, skillName: '奔袭',
            description: '选择一名其他角色：本轮内其攻击范围视为你的攻击范围，且你使用【杀】或普通锦囊时可额外指定其攻击范围内的一名角色',
            options: [
                { action: 'execute', label: '选一名角色' },
                { action: 'decline', label: '放弃' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【奔袭】`)
}

function isSlashOrNormalTrick(card: Card): boolean {
    if (isSlashName(String(card.name))) return true
    return isSkillOrdinaryTrickCard(card)
}

/** 新识变：距离1以内的角色每回合首次使用杀/普通锦囊，结算结束后摸一，然后可视为使用此牌 */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    if (!isSlashOrNormalTrick(card)) return false
    const turn = state.turnSerial ?? 0
    for (const wy of state.generals) {
        if (!wy.alive || !hasShibian(wy)) continue
        if (!isWithinDistanceOne(state, wy, user)) continue
        if (wy.wuyiShibianCopyTurn !== turn) {
            wy.wuyiShibianCopyTurn = turn
            wy.wuyiShibianCopyUsers = []
        }
        const ui = indexOfGeneral(state, user)
        if (wy.wuyiShibianCopyUsers?.includes(ui)) continue
        wy.wuyiShibianCopyUsers = [...(wy.wuyiShibianCopyUsers ?? []), ui]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, wy),
            context: {
                skillId: ASK_SHIBIAN_COPY, skillName: '识变',
                description: `【${getGeneralName(user)}】的${card.name === 'attack' ? '【杀】' : '牌'}结算结束：摸一张牌`,
                options: [
                    { action: 'confirm', label: '摸一张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                wuyi_shibian_cardId: card.id,
                pibuUserIndex: ui,
                wuyi_shibian_targetIndices: targets.map(t => indexOfGeneral(state, t)),
            },
        })
        addLog(state, `【${getGeneralName(wy)}】可发动【识变】`)
    }
    return false
})

/** 奔袭②：普通锦囊额外目标的询问（由 `handleTrickCard` 在结算前调用） */
export const ASK_SHIBIAN_EXTRA_TRICK = 'wuyi_shibian_extra'

/** 这些锦囊的目标由引擎内部展开（群体/全场），额外目标不适用 */
const SELF_EXPAND_NAMES: readonly string[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
]

export function maybeWuyiShibianExtraTrick(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (!hasBenxi(caster)) return false
    if (extra?.__wuyiShibianExtra) return false
    const ally = benxiAlly(state, caster)
    if (!ally) return false
    if (card.category !== CardCategory.TRICK || card.trickType === TrickType.DELAYED) return false
    if (SELF_EXPAND_NAMES.includes(String(card.name))) return false
    const casterIdx = indexOfGeneral(state, caster)
    const baseIndices = targets.map(t => indexOfGeneral(state, t))
    const isBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || idx === casterIdx) return false
            if (g === ally) return false
            if (baseIndices.includes(idx)) return false
            if (!getAttackRange(ally, g, state.generals).inRange) return false
            if (isBlack && hasWeimu(g)) return false
            return true
        })
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: casterIdx,
        context: {
            skillId: ASK_SHIBIAN_EXTRA_TRICK, skillName: '奔袭',
            description: '额外指定同伴攻击范围内的一名角色为这张锦囊的目标',
            candidateIndices: candidates,
            wuyi_extra_cardId: card.id,
            wuyi_extra_casterIndex: casterIdx,
            wuyi_extra_baseTargets: baseIndices,
            wuyi_extra_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(caster)}】可发动【奔袭】为${card.name === 'attack' ? '【杀】' : '此锦囊'}额外指定一名目标`)
    return true
}

export function resumeWuyiShibianExtra(
    state: GameState,
    ctx: Record<string, any>,
    chosenIndex?: number,
): void {
    const caster = state.generals[Number(ctx.wuyi_extra_casterIndex ?? -1)]
    if (!caster?.alive) return
    const cardId = String(ctx.wuyi_extra_cardId ?? '')
    const cardIdx = caster.hand.findIndex(c => c.id === cardId)
    if (cardIdx < 0) return
    const card = caster.hand[cardIdx]
    const baseIndices = (ctx.wuyi_extra_baseTargets as number[]) ?? []
    const baseTargets = resolveTargets(state, { targetIndices: baseIndices })
    const resumeExtra = {
        ...((ctx.wuyi_extra_extra as Record<string, unknown>) ?? {}),
        __wuyiShibianExtra: true,
    }
    const chosen = chosenIndex === undefined ? undefined : state.generals[chosenIndex]
    if (chosen && !baseIndices.includes(chosenIndex as number)) {
        addLog(state, `【${getGeneralName(caster)}】【奔袭】令此锦囊对【${getGeneralName(chosen)}】也生效`)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: chosenIndex as number,
            context: {
                autoExecute: true,
                skillId: 'wuyi_shibian_extra_resolve',
                wuyi_extra_casterIndex: ctx.wuyi_extra_casterIndex,
                wuyi_extra_targetIndex: chosenIndex,
                wuyi_extra_cardId: cardId,
                wuyi_extra_extra: ctx.wuyi_extra_extra ?? {},
            },
        })
    }
    handleTrickCard(state, caster, card, cardIdx, baseTargets, resumeExtra)
}

export function resumeWuyiShibianExtraTrick(state: GameState, ctx: Record<string, any>): void {
    const caster = state.generals[Number(ctx.wuyi_extra_casterIndex ?? -1)]
    const target = state.generals[Number(ctx.wuyi_extra_targetIndex ?? -1)]
    if (!caster?.alive || !target?.alive) return
    const cardId = String(ctx.wuyi_extra_cardId ?? '')
    const card = state.discard.find(c => c.id === cardId) ?? caster.hand.find(c => c.id === cardId)
    if (!card) return
    const outcome = handleTrickCard(state, caster, card, -1, [target], {
        ...((ctx.wuyi_extra_extra as Record<string, unknown>) ?? {}),
        __wuyiShibianExtra: true,
        __sheyanSecond: true,
        __sheyanAdded: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【奔袭】${outcome.error}`)
}

/** 奔袭 / 识变的响应 */
export function handleWuyiAsk(
    state: GameState,
    general: GeneralInstance,
    pending: { context?: Record<string, unknown> },
    data: any,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const skillId = String(ctx.skillId ?? '')
    if (skillId === ASK_BENXI) {
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') !== 'execute') {
            addLog(state, `【${getGeneralName(general)}】放弃【奔袭】`)
            return
        }
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ i }) => i)
        if (candidates.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: CHOOSE_BENXI, skillName: '奔袭',
                description: '选择一名其他角色，本轮内其攻击范围视为你的攻击范围',
                candidateIndices: candidates,
            },
        })
        return
    }
    if (skillId === ASK_SHIBIAN_EXTRA_TRICK) {
        const idx = data.targetIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        state.pendingResponseQueue.shift()
        const picked = idx !== undefined && candidates.includes(idx) ? idx : undefined
        resumeWuyiShibianExtra(state, ctx, picked)
        return
    }
    if (skillId === CHOOSE_BENXI) {
        const idx = data.targetIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
        state.pendingResponseQueue.shift()
        general.shibianAllyIndex = idx
        general.shibianRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【奔袭】本轮以【${getGeneralName(state.generals[idx])}】的攻击范围为攻击范围`)
        return
    }
    if (skillId === ASK_SHIBIAN_COPY) {
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') !== 'confirm') return
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【识变】摸${drawn.length}张牌`)
        const card = state.discard.find(c => c.id === ctx.wuyi_shibian_cardId)
        if (!card) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_SHIBIAN_COPY_USE, skillName: '识变',
                description: `是否视为使用${card.name === 'attack' ? '【杀】' : '此锦囊'}`,
                options: [
                    { action: 'confirm', label: '视为使用' },
                    { action: 'decline', label: '不使用' },
                ],
                wuyi_shibian_cardId: card.id,
                wuyi_shibian_targetIndices: ctx.wuyi_shibian_targetIndices ?? [],
            },
        })
        return
    }
    if (skillId === ASK_SHIBIAN_COPY_USE) {
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') !== 'confirm') return
        const card = state.discard.find(c => c.id === ctx.wuyi_shibian_cardId)
        if (!card) return
        const targets: number[] = (ctx.wuyi_shibian_targetIndices ?? []).filter(
            (i) => state.generals[i]?.alive && state.generals[i] !== general,
        )
        if (isSlashName(String(card.name))) {
            const t = targets[0] ?? state.generals.findIndex((g) => g.alive && g !== general)
            if (t >= 0) {
                engineDeps().useVirtualSlash(state, general, t, { label: '【识变】', noRange: true, noLimit: true })
                addLog(state, `【${getGeneralName(general)}】【识变】视为使用${card.name === 'attack' ? '【杀】' : '杀'}`)
            }
            return
        }
        if (targets.length === 0) return
        engineDeps().executeVirtualTrick(
            state, general, card.name as any, card.suit, card.value, targets, false,
        )
        addLog(state, `【${getGeneralName(general)}】【识变】视为使用【${getGeneralName(state.generals[targets[0]])}】为目标的锦囊`)
        return
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_BENXI,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHOOSE_BENXI,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_SHIBIAN_EXTRA_TRICK,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHIBIAN_COPY,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHIBIAN_COPY_USE,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
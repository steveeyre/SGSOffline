/**
 * 技能实现：吴懿（第二十九批，2026-12-14）。4 体力 · 蜀。
 *
 * 识变：每轮开始时可选一名其他角色（`shibianAllyIndex` / `shibianRound` 按轮记），本轮内：
 *   ①其攻击范围内的其他角色视为在你的攻击范围内 —— `wuyiShibianCovers` 接进 `card-play` 的距离判定；
 *   ②你使用【杀】时可额外指定其攻击范围内的一名其他角色为目标 —— `slashMaxTargets` +1。
 * 庇部①：上家/下家用【杀】或普通锦囊**唯一**指到你（且不是你自己用的）时，摸一张并把目标改成你；
 *   走 `registerCardUseInterceptHook`，在一切结算之前接管，确认后用 `engineDeps().dispatchCardUse` 续跑。
 * 庇部②：上家/下家每回合首次使用【杀】/普通锦囊结算结束后，摸一张，然后可以视为使用此牌。
 *   「结算结束后」用挂在队尾的询问表示：当前这次用牌的结算同步跑完，队列里的询问紧接着处理。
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
import { hasSkill, hasWeimu, indexOfGeneral } from './base'
import { engineDeps } from './generals-shared'
import { handleTrickCard } from './card-play-tricks'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerSkillResponse, resolveTargets, type ResponseHandler } from '../skill-registry'
import { currentRound } from './base'
import { drawCards } from '../deck'

export const SHIBIAN = 'wuyi_shibian'
export const PIBU = 'wuyi_pibu'

const ASK_SHIBIAN = 'wuyi_shibian_ask'
const CHOOSE_SHIBIAN = 'wuyi_shibian_target'
const ASK_PIBU_REDIRECT = 'wuyi_pibu_redirect'
const ASK_PIBU_COPY = 'wuyi_pibu_copy'
const ASK_PIBU_COPY_USE = 'wuyi_pibu_copy_use'

function hasShibian(g: GeneralInstance): boolean {
    return hasSkill(g, SHIBIAN)
}

function hasPibu(g: GeneralInstance): boolean {
    return hasSkill(g, PIBU)
}

/** 本轮选定的同伴（死亡或跨轮即失效） */
function shibianAlly(state: GameState, g: GeneralInstance): GeneralInstance | undefined {
    if (!hasShibian(g)) return undefined
    if (g.shibianRound !== currentRound(state)) return undefined
    const ally = state.generals[g.shibianAllyIndex ?? -1]
    return ally?.alive ? ally : undefined
}

/** 识变①：目标是否落在「同伴的攻击范围」里 */
export function wuyiShibianCovers(state: GameState, g: GeneralInstance, target: GeneralInstance): boolean {
    const ally = shibianAlly(state, g)
    if (!ally || ally === target || target === g) return false
    return getAttackRange(ally, target, state.generals).inRange
}

/** 识变是否已生效（供 `slashMaxTargets` 判额度） */
export function wuyiShibianActive(state: GameState, g: GeneralInstance): boolean {
    return !!shibianAlly(state, g)
}

/** 每轮开始：问一次识变（在自己的回合开始处调用，按轮去重） */
export function maybeWuyiShibian(state: GameState, general: GeneralInstance): void {
    if (!hasShibian(general)) return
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
            skillId: ASK_SHIBIAN, skillName: '识变',
            description: '选择一名其他角色：本轮内其攻击范围视为你的攻击范围，且你使用【杀】时可额外指定其攻击范围内的一名角色',
            options: [
                { action: 'execute', label: '选一名角色' },
                { action: 'decline', label: '放弃' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【识变】`)
}

/** 上家/下家（按存活角色的数组顺序取前后） */
function neighboursOf(state: GameState, g: GeneralInstance): GeneralInstance[] {
    const alive = state.generals.filter(x => x.alive)
    const i = alive.indexOf(g)
    if (i < 0 || alive.length < 2) return []
    const prev = alive[(i - 1 + alive.length) % alive.length]
    const next = alive[(i + 1) % alive.length]
    return [...new Set([prev, next])].filter(x => x !== g)
}

function isSlashOrNormalTrick(card: Card): boolean {
    if (card.category === CardCategory.BASIC && String(card.name) === 'attack') return true
    // 普通锦囊：只排掉延时锦囊（装备走 EQUIPMENT 类别，不在这里）
    return card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED
}

/** 庇部：拦截上家/下家的用牌（两个分支都在这里） */
registerCardUseInterceptHook((state, general, card, cardIdx, targets) => {
    if (!isSlashOrNormalTrick(card)) return false
    const flag = card as unknown as { __wuyiPibu?: boolean }
    if (flag.__wuyiPibu) return false
    const wuyi = state.generals.find(g => g.alive && hasPibu(g))
    if (!wuyi || wuyi === general) return false
    const isNeighbour = neighboursOf(state, wuyi).includes(general)
    if (!isNeighbour) return false
    // ①唯一目标且就是自己 → 摸一张并把目标改成我
    if (targets.length === 1 && targets[0] === wuyi
        && wuyi.pibuRedirectKey !== state.turnSerial) {
        wuyi.pibuRedirectKey = state.turnSerial
        flag.__wuyiPibu = true
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, wuyi),
            context: {
                skillId: ASK_PIBU_REDIRECT, skillName: '庇部',
                description: `【${getGeneralName(general)}】对你使用${card.name === 'attack' ? '【杀】' : '锦囊'}：摸一张牌，把目标改回自己承受`,
                options: [
                    { action: 'confirm', label: '摸一张并代其承受' },
                    { action: 'decline', label: '不发动' },
                ],
                pibuCardId: card.id,
                pibuCardIdx: cardIdx,
                pibuUserIndex: indexOfGeneral(state, general),
            },
        })
        return true
    }
    // ②每回合首次：结算结束后摸一张，然后可以视为使用此牌
    if (wuyi.pibuCopyKey !== state.turnSerial) {
        wuyi.pibuCopyKey = state.turnSerial
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, wuyi),
            context: {
                skillId: ASK_PIBU_COPY, skillName: '庇部',
                description: `【${getGeneralName(general)}】的${card.name === 'attack' ? '【杀】' : '锦囊'}结算结束：摸一张牌`,
                options: [
                    { action: 'confirm', label: '摸一张' },
                    { action: 'decline', label: '不发动' },
                ],
                pibuCardId: card.id,
                pibuUserIndex: indexOfGeneral(state, general),
                pibuTargetIndices: targets.map(t => indexOfGeneral(state, t)),
            },
        })
        addLog(state, `【${getGeneralName(wuyi)}】可发动【庇部】`)
    }
    return false
})

/** 识变②：普通锦囊额外目标的询问（由 `handleTrickCard` 在结算前调用） */
export const ASK_SHIBIAN_EXTRA_TRICK = 'wuyi_shibian_extra'

/** 这些锦囊的目标由引擎内部展开（群体/全场），额外目标不适用 */
const SELF_EXPAND_NAMES: readonly string[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
]

/**
 * 识变②（普通锦囊部分）：使用普通锦囊时，可以把「同伴攻击范围内」的一名其他角色作为额外目标。
 *
 * 做法与【舍宴】同构（`maybeSheyanDefer` / `resumeSheyanExtra`）：结算前先问一次，
 * 答完按原目标正常结算，额外目标在本次结算之后再单开一段结算（各自有无懈窗口）。
 */
export function maybeWuyiShibianExtraTrick(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (!hasShibian(caster)) return false
    if (extra?.__wuyiShibianExtra) return false
    const ally = shibianAlly(state, caster)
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
            // 「其攻击范围内的**其他**角色」：同伴自己不算
            if (g === ally) return false
            if (baseIndices.includes(idx)) return false
            // 只能是「同伴攻击范围内」的角色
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
            skillId: ASK_SHIBIAN_EXTRA_TRICK, skillName: '识变',
            description: '额外指定同伴攻击范围内的一名角色为这张锦囊的目标',
            candidateIndices: candidates,
            wuyi_extra_cardId: card.id,
            wuyi_extra_casterIndex: casterIdx,
            wuyi_extra_baseTargets: baseIndices,
            wuyi_extra_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(caster)}】可发动【识变】为${card.name === 'attack' ? '【杀】' : '此锦囊'}额外指定一名目标`)
    return true
}

/** 识变②的锦囊部分：答完（或放弃）后按新目标继续本次用牌 */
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
        addLog(state, `【${getGeneralName(caster)}】【识变】令此锦囊对【${getGeneralName(chosen)}】也生效`)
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

/** 识变②的额外目标：在本次结算之后单独生效一次（与【舍宴】的额外目标同一口径） */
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
    if (outcome && 'error' in outcome) addLog(state, `【识变】${outcome.error}`)
}

/** 识变 / 庇部的响应 */
export function handleWuyiAsk(
    state: GameState,
    general: GeneralInstance,
    pending: { context?: unknown },
    data: any,
): { error: string } | void {
    const ctx = (pending.context ?? {}) as Record<string, any>
    const skillId = String(ctx.skillId ?? '')
    if (skillId === ASK_SHIBIAN) {
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') !== 'execute') {
            addLog(state, `【${getGeneralName(general)}】放弃【识变】`)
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
                skillId: CHOOSE_SHIBIAN, skillName: '识变',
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
    if (skillId === CHOOSE_SHIBIAN) {
        const idx = data.targetIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
        state.pendingResponseQueue.shift()
        general.shibianAllyIndex = idx
        general.shibianRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【识变】本轮以【${getGeneralName(state.generals[idx])}】的攻击范围为攻击范围`)
        return
    }
    if (skillId === ASK_PIBU_REDIRECT) {
        state.pendingResponseQueue.shift()
        const user = state.generals[Number(ctx.pibuUserIndex ?? -1)]
        const card = state.discard.find(c => c.id === ctx.pibuCardId)
            ?? user?.hand.find(c => c.id === ctx.pibuCardId)
            ?? user?.hand.find(c => c.id === (ctx as any).pibuCardId)
        const confirm = String(data.action ?? '') === 'confirm'
        if (!confirm) {
            // 放弃：原样续跑
            if (user && card) {
                ;(card as any).__wuyiPibu = true
                engineDeps().dispatchCardUse(state, user, card, Number(ctx.pibuCardIdx ?? -1), [general])
            }
            return
        }
        general.hand.push(...drawCards(state, 1))
        addLog(state, `【${getGeneralName(general)}】【庇部】摸一张牌，并将目标改为自己`)
        if (user && card) {
            ;(card as any).__wuyiPibu = true
            engineDeps().dispatchCardUse(state, user, card, Number(ctx.pibuCardIdx ?? -1), [general])
        }
        return
    }
    if (skillId === ASK_PIBU_COPY) {
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') !== 'confirm') return
        const drawn = state.deck.shift()
        if (drawn) general.hand.push(drawn)
        addLog(state, `【${getGeneralName(general)}】【庇部】摸一张牌`)
        const card = state.discard.find(c => c.id === ctx.pibuCardId)
        if (!card) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_PIBU_COPY_USE, skillName: '庇部',
                description: `是否视为使用${card.name === 'attack' ? '【杀】' : '此锦囊'}`,
                options: [
                    { action: 'confirm', label: '视为使用' },
                    { action: 'decline', label: '不使用' },
                ],
                pibuCardId: card.id,
                pibuTargetIndices: (ctx.pibuTargetIndices as number[]) ?? [],
            },
        })
        return
    }
    if (skillId === ASK_PIBU_COPY_USE) {
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') !== 'confirm') return
        const card = state.discard.find(c => c.id === ctx.pibuCardId)
        if (!card) return
        const targets: number[] = ((ctx.pibuTargetIndices as number[]) ?? []).filter(
            (i) => state.generals[i]?.alive && state.generals[i] !== general,
        )
        if (card.category === CardCategory.BASIC && String(card.name) === 'attack') {
            const t = targets[0] ?? state.generals.findIndex((g) => g.alive && g !== general)
            if (t >= 0) {
                engineDeps().useVirtualSlash(state, general, t, { label: '【庇部】', noRange: true, noLimit: true })
                addLog(state, `【${getGeneralName(general)}】【庇部】视为使用【杀】`)
            }
            return
        }
        if (targets.length === 0) return
        engineDeps().executeVirtualTrick(
            state, general, card.name as any, card.suit, card.value, targets, false,
        )
        addLog(state, `【${getGeneralName(general)}】【庇部】视为使用【${getGeneralName(state.generals[targets[0]])}】为目标的锦囊`)
        return
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHIBIAN,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHOOSE_SHIBIAN,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_SHIBIAN_EXTRA_TRICK,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_PIBU_REDIRECT,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_PIBU_COPY,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_PIBU_COPY_USE,
    ((state, general, pending, data) => handleWuyiAsk(state, general, pending as any, data)) as ResponseHandler)


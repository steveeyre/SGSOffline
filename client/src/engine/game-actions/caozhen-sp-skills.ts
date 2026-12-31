/**
 * SP曹真：司敌（乱斗池）。
 *
 * 游戏开始时和结束阶段，可将一张非基本牌置于武将牌上称为“司”。
 * 其他角色出牌阶段开始时，移去一张“司”，令其本阶段不能使用/打出与该“司”同色的牌。
 * 此阶段结束时：若其没有使用【杀】，曹真视为对其使用一张【杀】；若其没有使用锦囊牌，曹真摸两张牌。
 */
import {
    Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askSkill, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { currentPhaseKey, detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { engineDeps } from './generals-shared'
import { registerCardUsedHook, registerSlashSettledHook } from './card-used-hooks'

export const CAOZHEN_SP_SIDI = 'caozhen_sp_sidi'

let resumeActionEnd: ((state: GameState, general: GeneralInstance) => void) | undefined
let resumeTurnEndTail: ((state: GameState) => void) | undefined

export function initCaozhenSpSidiSkills(deps: {
    resumeActionEnd: (state: GameState, general: GeneralInstance) => void
    resumeTurnEndTail: (state: GameState) => void
}): void {
    resumeActionEnd = deps.resumeActionEnd
    resumeTurnEndTail = deps.resumeTurnEndTail
}

function nonBasicOwnCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
        .filter((c) => c.category !== CardCategory.BASIC)
}

function cardColor(card: Card): 'red' | 'black' | undefined {
    if (card.suit === CardSuit.NONE) return undefined
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND ? 'red' : 'black'
}

function ownPile(g: GeneralInstance): Card[] {
    if (!g.generalPile) g.generalPile = []
    return g.generalPile
}

function moveOwnCardToSidi(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const detached = detachCardFromHandOrEquip(state, owner, cardId)
    if ('error' in detached) return undefined
    ownPile(owner).push(detached)
    addLog(state, `【${getGeneralName(owner)}】【司敌】将${cardFullName(detached)}置于武将牌上，称为“司”`)
    return detached
}

function askSidiPlace(state: GameState, owner: GeneralInstance, mode: 'start' | 'end'): boolean {
    const pool = nonBasicOwnCards(owner)
    if (pool.length === 0) return false
    askSkill(state, owner, CAOZHEN_SP_SIDI, '司敌',
        '你可以将一张非基本牌置于武将牌上，称为“司”', {
            options: [{ action: 'accept', label: '放置“司”' }, { action: 'decline', label: '放弃' }],
            caozhen_sp_sidi_mode: mode,
        })
    addLog(state, `【${getGeneralName(owner)}】可发动【司敌】放置“司”`)
    return true
}

/** 游戏开始时：SP曹真放置“司” */
export function maybeCaozhenSpSidiGameStart(state: GameState, onlyIndex?: number): void {
    for (let i = 0; i < state.generals.length; i++) {
        if (onlyIndex !== undefined && i !== onlyIndex) continue
        const g = state.generals[i]
        if (!g.alive || !hasSkill(g, CAOZHEN_SP_SIDI)) continue
        if (g.caozhenSpSidiGameStartDone) continue
        g.caozhenSpSidiGameStartDone = true
        askSidiPlace(state, g, 'start')
    }
}

/** 结束阶段：SP曹真放置“司” */
export function maybeCaozhenSpSidiEndPhase(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, CAOZHEN_SP_SIDI)) return false
    if (general.caozhenSpSidiEndPhaseTurn === state.turnSerial) return false
    if (nonBasicOwnCards(general).length === 0) return false
    general.caozhenSpSidiEndPhaseTurn = state.turnSerial
    return askSidiPlace(state, general, 'end')
}

/** 其他角色的出牌阶段开始时：可移去一张“司”令其本阶段不能使用/打出同色牌 */
export function maybeCaozhenSpSidiOtherActionStart(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    active.caozhenSpSidiBanColor = undefined
    active.caozhenSpSidiBanOwnerIndex = undefined
    active.caozhenSpSidiBanPhaseKey = undefined
    active.caozhenSpSidiSlashPhaseKey = undefined
    active.caozhenSpSidiTrickPhaseKey = undefined
    const key = currentPhaseKey(state)
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        if (!owner.alive || owner === active || !hasSkill(owner, CAOZHEN_SP_SIDI)) continue
        if (ownPile(owner).length === 0) continue
        const askKey = `${key}:${activeIdx}`
        if (owner.caozhenSpSidiAskActionKey === askKey) continue
        owner.caozhenSpSidiAskActionKey = askKey
        askSkill(state, owner, CAOZHEN_SP_SIDI, '司敌',
            `移去一张“司”，令【${getGeneralName(active)}】此阶段不能使用或打出同色牌；此阶段结束时若其未使用【杀】你视为对其使用【杀】，若其未使用锦囊牌你摸两张牌`, {
                options: [{ action: 'accept', label: '移去一张“司”' }, { action: 'decline', label: '放弃' }],
                caozhen_sp_sidi_mode: 'actionStart',
                caozhen_sp_sidi_actionIndex: activeIdx,
                caozhen_sp_sidi_phaseKey: key,
            })
        addLog(state, `【${getGeneralName(owner)}】可发动【司敌】`)
    }
}

/** 出牌阶段结束时：结算移去“司”后的回头杀 / 摸两张牌 */
export function maybeCaozhenSpSidiActionEnd(state: GameState, active: GeneralInstance): boolean {
    const phaseKey = active.caozhenSpSidiBanPhaseKey
    const ownerIdx = active.caozhenSpSidiBanOwnerIndex
    const slashUsed = phaseKey !== undefined && active.caozhenSpSidiSlashPhaseKey === phaseKey
    const trickUsed = phaseKey !== undefined && active.caozhenSpSidiTrickPhaseKey === phaseKey
    active.caozhenSpSidiBanColor = undefined
    active.caozhenSpSidiBanOwnerIndex = undefined
    active.caozhenSpSidiBanPhaseKey = undefined
    active.caozhenSpSidiSlashPhaseKey = undefined
    active.caozhenSpSidiTrickPhaseKey = undefined
    if (!phaseKey || ownerIdx === undefined) return false
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return false
    if (!trickUsed) {
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【司敌】${getGeneralName(active)}未使用锦囊牌，摸两张牌`)
    }
    if (!slashUsed) {
        active.caozhenSpSidiSlashResumeKey = phaseKey
        const res = engineDeps().useVirtualSlash(state, owner, indexOfGeneral(state, active), {
            label: '（司敌）', noRange: true, noLimit: true,
            onCreated: (vc: Card) => { active.caozhenSpSidiSlashCardId = vc.id },
        })
        if (res && 'error' in res) {
            active.caozhenSpSidiSlashResumeKey = undefined
            active.caozhenSpSidiSlashCardId = undefined
            addLog(state, `【${getGeneralName(owner)}】【司敌】${res.error}`)
            return false
        }
        if (state.pendingResponseQueue.length > 0) return true
    }
    return false
}

/** 供 turn-discard-phase 调用 */
export const triggerCaozhenSpSidiActionEnd = maybeCaozhenSpSidiActionEnd
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOZHEN_SP_SIDI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOZHEN_SP_SIDI)
    const mode = ctx.caozhen_sp_sidi_mode ?? 'start'
    state.pendingResponseQueue.shift()
    const action = String((data as { action?: string }).action ?? '')
    if (mode === 'actionStart') {
        if (action !== 'accept') return
        if (!general.alive || ownPile(general).length === 0) return
        askPickCard(state, general, `${CAOZHEN_SP_SIDI}_pick`, '司敌', '选择一张“司”移去', {
            count: 1,
            mode: 'pick',
            candidateCardIds: ownPile(general).map((c) => c.id),
            extra: {
                caozhen_sp_sidi_mode: 'actionStart',
                caozhen_sp_sidi_actionIndex: ctx.caozhen_sp_sidi_actionIndex,
                caozhen_sp_sidi_phaseKey: ctx.caozhen_sp_sidi_phaseKey,
            },
            immediate: true,
        })
        return
    }
    if (action !== 'accept') {
        if (mode === 'end' && state.pendingResponseQueue.length === 0) resumeTurnEndTail?.(state)
        return
    }
    if (!general.alive) {
        if (mode === 'end' && state.pendingResponseQueue.length === 0) resumeTurnEndTail?.(state)
        return
    }
    const pool = nonBasicOwnCards(general)
    if (pool.length === 0) {
        if (mode === 'end' && state.pendingResponseQueue.length === 0) resumeTurnEndTail?.(state)
        return
    }
    askPickCard(state, general, `${CAOZHEN_SP_SIDI}_pick`, '司敌', '选择一张非基本牌置于武将牌上，称为“司”', {
        count: 1,
        mode: 'pick',
        candidateCardIds: pool.map((c) => c.id),
        extra: { caozhen_sp_sidi_mode: mode },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${CAOZHEN_SP_SIDI}_pick`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOZHEN_SP_SIDI)
    const mode = ctx.caozhen_sp_sidi_mode ?? 'start'
    const rawIds = ((data.cardIds as string[] | undefined) ?? [])
    const singleId = (data as { cardId?: string }).cardId
    const pickedId = rawIds[0] ?? singleId
    if (!pickedId) return { error: '请选择一张牌' }
    if (mode === 'actionStart') {
        const pile = ownPile(general)
        const pos = pile.findIndex((c) => c.id === pickedId)
        if (pos < 0) return { error: '请选择一张“司”' }
        const activeIdx = Number(ctx.caozhen_sp_sidi_actionIndex ?? -1)
        const active = state.generals[activeIdx]
        if (!active?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        const [removed] = pile.splice(pos, 1)
        discardCardsOf(state, general, [removed])
        const color = cardColor(removed)
        if (color) {
            active.caozhenSpSidiBanColor = color
            active.caozhenSpSidiBanOwnerIndex = indexOfGeneral(state, general)
            active.caozhenSpSidiBanPhaseKey = ctx.caozhen_sp_sidi_phaseKey ?? currentPhaseKey(state)
            active.caozhenSpSidiSlashPhaseKey = undefined
            active.caozhenSpSidiTrickPhaseKey = undefined
        }
        addLog(state, `【${getGeneralName(general)}】【司敌】移去${cardFullName(removed)}，令【${getGeneralName(active)}】本阶段不能使用或打出${color === 'red' ? '红' : color === 'black' ? '黑' : '无色'}色牌`)
        return
    }
    const pool = nonBasicOwnCards(general)
    if (!pool.some((c) => c.id === pickedId)) return { error: '请选择一张非基本牌' }
    state.pendingResponseQueue.shift()
    moveOwnCardToSidi(state, general, pickedId)
    if (mode === 'end' && state.pendingResponseQueue.length === 0) resumeTurnEndTail?.(state)
}) as ResponseHandler)

// 记录目标本阶段有没有使用【杀】/锦囊牌
registerCardUsedHook((state, user, card) => {
    if (state.turnPhase !== TurnPhase.ACTION) return
    const active = state.generals[state.activeGeneralIndex]
    if (active !== user) return
    const key = currentPhaseKey(state)
    if (active.caozhenSpSidiBanPhaseKey !== key) return
    if (isSlashLikeCard(card)) active.caozhenSpSidiSlashPhaseKey = key
    if (card.category === CardCategory.TRICK) active.caozhenSpSidiTrickPhaseKey = key
})

// 回头杀结算完毕且队列清空：续接被暂停的出牌阶段结束流程
registerSlashSettledHook((state, card) => {
    if (state.pendingResponseQueue.length > 0) return
    for (const g of state.generals) {
        if (g.caozhenSpSidiSlashCardId !== card.id) continue
        const resumeKey = g.caozhenSpSidiSlashResumeKey
        g.caozhenSpSidiSlashCardId = undefined
        g.caozhenSpSidiSlashResumeKey = undefined
        if (!resumeKey) return
        if (state.generals[state.activeGeneralIndex] === g) resumeActionEnd?.(state, g)
        return
    }
})
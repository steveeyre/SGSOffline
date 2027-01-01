import { enterDiscardPile } from './card-loss-hooks'
/**
 * 高定：叛探 / 蛮异。
 *
 * 叛探——出牌阶段限一次。把一张手牌当【知己知彼】使用。本引擎没有【知己知彼】这张锦囊，
 *   落地为「交出这张牌 + 观看目标全部手牌（写入日志）」，随后按原文判定：
 *   转化牌或观看牌里有伤害牌 → 摸一张；有与转化牌同名的牌 → 视为对该目标使用【决斗】；
 *   两项都满足 → 变更势力（魏 → 蜀 → 吴 → 群 轮换，跳过蛮异背水禁回的势力）。
 *
 * 蛮异——结束阶段三选一（1 / 2 / 背水=两项都做）：
 *   1. 对「势力等于高定本回合开始时势力」的角色造成 1 点伤害（自己势力没变时没有合法目标）；
 *   2. 令一名与高定当前势力相同的角色摸两张牌；
 *   背水：记下本回合开始时的势力，此后不得变更回该势力。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { askChooseTarget, drawForGeneral, dealDamage } from './damage'
import { askPickCard } from './skill-primitives'
import { currentPhaseKey, hasSkill, indexOfGeneral, kingdomOf, KINGDOM_NAMES } from './base'
import { engineDeps, isDamageCard, othersAlive, MANYI, PANTAN } from './generals-shared'

const KINGDOM_CYCLE = ['wei', 'shu', 'wu', 'qun']

registerSkillHandler(PANTAN, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const phaseKey = currentPhaseKey(state)
    if (general.pantanPhaseKey === phaseKey) return { error: '本阶段已发动过【叛探】' }
    if (general.hand.length === 0) return { error: '你没有手牌' }
    if (othersAlive(state, general).length === 0) return { error: '没有其他角色' }
    askPickCard(state, general, `${PANTAN}_pick`, '叛探', '选择一张牌当【知己知彼】使用', {
        count: 1,
        mode: 'use',
        candidateCardIds: general.hand.map((c) => c.id),
    })
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${PANTAN}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    askChooseTarget(state, general, `${PANTAN}_target`, '叛探',
        `将${cardFullName(card)}当【知己知彼】使用，观看目标手牌`,
        othersAlive(state, general).map((g) => state.generals.indexOf(g)),
        { gaoding_pantan_cardId: card.id })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${PANTAN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, PANTAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const cardId = String(ctx.gaoding_pantan_cardId ?? '')
    const cardIdx = general.hand.findIndex((c) => c.id === cardId)
    if (cardIdx < 0) return { error: '手牌中没有这张牌' }
    const card = general.hand.splice(cardIdx, 1)[0]
    enterDiscardPile(state, card)
    general.pantanPhaseKey = currentPhaseKey(state)
    general.pantanCardId = card.id
    general.pantanTargetIndex = idx
    addLog(state, `【${getGeneralName(general)}】【叛探】将${cardFullName(card)}当【知己知彼】使用，观看【${getGeneralName(target)}】的手牌：`
        + `${target.hand.map((c) => cardFullName(c)).join('、') || '（无手牌）'}`)
    const hasDamage = isDamageCard(card) || target.hand.some((c) => isDamageCard(c))
    const sameName = target.hand.some((c) => c.name === card.name)
    if (hasDamage) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【叛探】转化或观看的牌中有伤害牌，摸${drawn.length}张牌`)
    }
    if (sameName) {
        addLog(state, `【${getGeneralName(general)}】【叛探】出现同名牌${cardFullName(card)}，视为对【${getGeneralName(target)}】使用【决斗】`)
        const duel = engineDeps().useVirtualDuel(state, general, idx, '叛探')
        if (duel && 'error' in duel) addLog(state, `【${getGeneralName(general)}】【叛探】${duel.error}`)
    }
    if (hasDamage && sameName) {
        const current = kingdomOf(general)
        let next = current
        for (let step = 1; step <= KINGDOM_CYCLE.length; step += 1) {
            const candidate = KINGDOM_CYCLE[(KINGDOM_CYCLE.indexOf(current) + step) % KINGDOM_CYCLE.length]
            if (candidate !== general.gaodingNoRevert) {
                next = candidate
                break
            }
        }
        general.kingdomOverride = next as typeof general.kingdomOverride
        addLog(state, `【${getGeneralName(general)}】【叛探】变更势力：${KINGDOM_NAMES[current] ?? current} → ${KINGDOM_NAMES[next] ?? next}`)
    }
}) as ResponseHandler)

/** 回合开始时记录势力（蛮异用） */
export function noteGaodingTurnStart(general: GeneralInstance): void {
    if (!hasSkill(general, MANYI)) return
    general.gaodingTurnStartKingdom = kingdomOf(general)
}

/** 结束阶段：蛮异 */
export function maybeManyiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, MANYI)) return
    if (general.manyiTurn === state.turnSerial) return
    const startKingdom = general.gaodingTurnStartKingdom
    const current = kingdomOf(general)
    const damageCands = othersAlive(state, general)
        .filter((g) => startKingdom !== undefined && kingdomOf(g) === startKingdom)
        .map((g) => state.generals.indexOf(g))
    const drawCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && kingdomOf(g) === current)
        .map(({ i }) => i)
    if (damageCands.length === 0 && drawCands.length === 0) return
    const options: Array<{ action: string; label: string }> = []
    if (damageCands.length > 0) {
        options.push({ action: 'damage', label: '对一名与高定本回合开始时势力相同的角色造成1点伤害' })
    }
    if (drawCands.length > 0) {
        options.push({ action: 'draw', label: '令一名与你当前势力相同的角色摸两张牌' })
    }
    if (options.length === 2) {
        options.push({ action: 'both', label: '背水：两项都执行（此后不能变更回本回合开始时的势力）' })
    }
    general.manyiTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: MANYI,
            skillName: '蛮异',
            description: '选择一项（或背水）',
            options,
            gaoding_manyi_damageCands: damageCands,
            gaoding_manyi_drawCands: drawCands,
            gaoding_manyi_startKingdom: startKingdom,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【蛮异】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MANYI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MANYI)
    const action = String(data.action ?? '')
    const damageCands = ctx.gaoding_manyi_damageCands ?? []
    const drawCands = ctx.gaoding_manyi_drawCands ?? []
    const startKingdom = String(ctx.gaoding_manyi_startKingdom ?? '')
    state.pendingResponseQueue.shift()
    if (!['damage', 'draw', 'both'].includes(action)) return
    if (action === 'both' || action === 'damage') {
        if (action === 'both' && startKingdom) {
            general.gaodingNoRevert = startKingdom
            addLog(state, `【${getGeneralName(general)}】【蛮异】背水：此后不能变更至${KINGDOM_NAMES[startKingdom] ?? startKingdom}势力`)
        }
        if (damageCands.length > 0) {
            askChooseTarget(state, general, `${MANYI}_damage`, '蛮异', '选择一名与高定本回合开始时势力相同的角色',
                damageCands, {
                    gaoding_manyi_drawCands: drawCands,
                    gaoding_manyi_both: action === 'both',
                })
        } else if (action === 'both') {
            askManyiDraw(state, general, drawCands)
        }
        return
    }
    askManyiDraw(state, general, drawCands)
}) as ResponseHandler)

function askManyiDraw(state: GameState, general: GeneralInstance, cands: number[]): void {
    if (cands.length === 0) return
    askChooseTarget(state, general, `${MANYI}_draw`, '蛮异', '选择一名与高定当前势力相同的角色摸两张牌', cands)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${MANYI}_damage`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MANYI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (target?.alive) {
        addLog(state, `【${getGeneralName(general)}】【蛮异】对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, general, target, 1)
    }
    if (ctx.gaoding_manyi_both) {
        askManyiDraw(state, general, ctx.gaoding_manyi_drawCands ?? [])
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${MANYI}_draw`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MANYI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    const drawn = drawForGeneral(state, target, 2)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【蛮异】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
}) as ResponseHandler)

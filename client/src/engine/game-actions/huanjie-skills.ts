/**
 * 技能实现。
 *
 * 与 wangyun-zu-skills.ts 相同：不 import index.ts，主动技走技能注册表，
 * 触发型技能由 turn-* / damage-* 调用本文件导出的 maybe* 函数。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { cardFullName, cardNameOf } from '../card-utils'
import { getGeneralName } from '../generals'
import { shuffleInPlace } from '../rng'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, discardCardsOf, equipCardsOf, hasCardInArea, hasSkill, indexOfGeneral, isLimitedSkillSpent, recoverHp, clearEquipSlot, triggerXiaoji } from './base'
import { askSkill, dealDamage, drawForGeneral, loseHp, triggerNishou } from './damage'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { askPickCard } from './skill-primitives'
import { registerDamageModifyHook } from './damage-modify-hooks'

const ctxOf = (pending: unknown): Record<string, any> =>
    (pending as { context: Record<string, any> }).context

const otherAlive = (state: GameState, self: GeneralInstance, pred?: (g: GeneralInstance) => boolean): GeneralInstance[] =>
    state.generals.filter(g => g.alive && g !== self && (!pred || pred(g)))

const draw = (state: GameState, general: GeneralInstance, n: number): number => {
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn.length
}

// ─────────────────────────────────────────────────────────────
// 谋大乔 · 国色 / 流离
// ─────────────────────────────────────────────────────────────

/** 国色（谋大乔）：一张牌当【乐不思蜀】或弃置场上的【乐不思蜀】，然后摸一张，出牌阶段限两次 */
const runDaqiaoMouGuose: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'daqiao_mou_guose')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.filter(id => id === 'daqiao_mou_guose').length >= 2) {
        return { error: '本阶段【国色】已发动两次' }
    }
    const cardId = (data.cardIds ?? [])[0]
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) return { error: '请选择一名目标角色' }
    const existing = target.judgeZone.findIndex(c => c.name === TrickCardName.OVERINDULGENCE)
    if (cardId) {
        if (target.abolishedJudgeZone) return { error: '目标的判定区已废除' }
        if (existing >= 0) return { error: '目标已有乐不思蜀' }
        const removed = detachCardFromHandOrEquip(state, general, cardId)
        if ('error' in removed) return removed
        target.judgeZone.push({
            ...removed,
            originalName: removed.name,
            originalCategory: removed.category,
            originalTrickType: removed.trickType,
            name: TrickCardName.OVERINDULGENCE,
            category: CardCategory.TRICK,
            trickType: 'delayed' as any,
        })
        general.skillsUsedThisTurn.push('daqiao_mou_guose')
        draw(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【国色】将${cardFullName(removed)}当【乐不思蜀】置于【${getGeneralName(target)}】判定区，摸一张牌`)
        return
    }
    if (existing < 0) return { error: '该角色判定区没有乐不思蜀' }
    const picked = target.judgeZone.splice(existing, 1)[0]
    state.discard.push(picked)
    general.skillsUsedThisTurn.push('daqiao_mou_guose')
    draw(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【国色】弃置【${getGeneralName(target)}】判定区的${cardFullName(picked)}，摸一张牌`)
}
registerSkillHandler('daqiao_mou_guose', runDaqiaoMouGuose)

/** 流离（谋大乔）：成为【杀】目标时询问，确认后由大乔自己选弃哪张牌，再选转移目标 */
export function maybeDaqiaoMouLiuli(
    state: GameState,
    target: GeneralInstance,
    attacker: GeneralInstance,
    attackCard?: Card,
    requiredDodges = 1,
): boolean {
    if (!hasSkill(target, 'daqiao_mou_liuli')) return false
    if (target.daqiaoMouLiuliTurn === state.turnSerial) return false
    if (!hasCardInArea(target)) return false
    if (otherAlive(state, target).length === 0) return false
    // 攻击范围内没有任何可转移的对象，且身上没有“流离”标记：问了也只能白弃一张牌，直接不问
    const hasTransferTarget = otherAlive(state, target, g => g !== attacker
        && getAttackRange(target, g, state.generals).inRange).length > 0
    const markSeat = target.liuliMarkSeat
    const hasMark = markSeat !== undefined && !!state.generals[markSeat]?.alive && state.generals[markSeat] !== target
    if (!hasTransferTarget && !hasMark) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'daqiao_mou_liuli',
            skillName: '流离',
            description: `弃置一张牌，将此【杀】转移给你攻击范围内的另一名其他角色${attacker ? `（使用者：【${getGeneralName(attacker)}】）` : ''}`,
            attackerIndex: indexOfGeneral(state, attacker),
            requiredDodges,
            attackCard,
            options: [
                { action: 'confirm', label: '发动【流离】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【流离】`)
    return true
}

/** 流离转移落地（确认阶段与选目标阶段共用）：把【杀】交给出闪对象，再结算红桃牌的“流离”标记 */
function finishDaqiaoMouLiuliTransfer(
    state: GameState,
    general: GeneralInstance,
    to: GeneralInstance,
    discarded: Card,
    attackerIdx: number,
    requiredDodges: number,
    attackCard: Card | undefined,
): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: indexOfGeneral(state, to),
        context: {
            attackerGeneralIndex: attackerIdx,
            requiredDodges,
            dodgesReceived: 0,
            attackCard,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【流离】弃置${cardFullName(discarded)}，将此【杀】转移给【${getGeneralName(to)}】`)
    if (discarded.suit !== CardSuit.HEART) return
    const receiver = otherAlive(state, general, g => state.generals.indexOf(g) !== attackerIdx)[0]
    if (!receiver) return
    general.liuliMarkSeat = indexOfGeneral(state, receiver)
    addLog(state, `【${getGeneralName(general)}】【流离】令【${getGeneralName(receiver)}】获得“流离”标记`)
}

const confirmDaqiaoMouLiuli: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const selfIdx = indexOfGeneral(state, general)
    state.pendingResponseQueue.shift()
    const attackerIdx = ctx.attackerIndex as number
    const attacker = state.generals[attackerIdx]
    const requiredDodges = (ctx.requiredDodges as number) ?? 1
    const attackCard = ctx.attackCard as Card | undefined
    const restoreDodge = (toIdx: number) => {
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: toIdx,
            context: {
                attackerGeneralIndex: attackerIdx,
                requiredDodges,
                dodgesReceived: 0,
                attackCard,
            },
        })
    }
    const action = data.action as string | undefined
    if (action !== 'confirm') {
        restoreDodge(indexOfGeneral(state, general))
        return
    }
    const pool = [...general.hand, ...equipCardsOf(general)]
    if (pool.length === 0) {
        restoreDodge(indexOfGeneral(state, general))
        return
    }
    // 先确认「弃了牌能不能真的转出去」：没有合法目标就一张都不该弃，
    // 否则玩家白掉一张牌且本回合限次也被用掉（文本要求「将此【杀】转移给……另一名其他角色」）。
    const markedSeat = general.liuliMarkSeat
    const markedHolder = markedSeat === undefined ? undefined : state.generals[markedSeat]
    const canTransferToMark = !!markedHolder?.alive && markedHolder !== general
    const candidates = otherAlive(state, general, g => g !== attacker
        && getAttackRange(general, g, state.generals).inRange)
    if (!canTransferToMark && candidates.length === 0) {
        restoreDodge(selfIdx)
        addLog(state, `【${getGeneralName(general)}】【流离】没有合格的转移目标`)
        return
    }
    askPickCard(state, general, 'daqiao_mou_liuli_pick', '流离',
        '选择一张牌弃置，将此【杀】转移给你攻击范围内的另一名其他角色', {
            count: 1,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            immediate: true,
            extra: {
                allowEquip: true,
                mandatory: true,
                exactCount: true,
                attackerIndex: attackerIdx,
                requiredDodges,
                attackCard,
            },
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'daqiao_mou_liuli_pick', ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张牌弃置' }
    const pool = [...general.hand, ...equipCardsOf(general)]
    if (!pool.some(c => c.id === ids[0])) return { error: '只能选择自己的牌' }
    const attackerIdx = ctx.attackerIndex as number
    const requiredDodges = (ctx.requiredDodges as number) ?? 1
    const attackCard = ctx.attackCard as Card | undefined
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, ids[0])
    if ('error' in detached) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: { attackerGeneralIndex: attackerIdx, requiredDodges, dodgesReceived: 0, attackCard },
        })
        return
    }
    state.discard.push(detached)
    general.daqiaoMouLiuliTurn = state.turnSerial
    const markedSeat = general.liuliMarkSeat
    const markedHolder = markedSeat === undefined ? undefined : state.generals[markedSeat]
    const canTransferToMark = !!markedHolder?.alive && markedHolder !== general
    const candidates = otherAlive(state, general, g => g !== state.generals[attackerIdx]
        && getAttackRange(general, g, state.generals).inRange)
    if (canTransferToMark) {
        finishDaqiaoMouLiuliTransfer(state, general, markedHolder!, detached, attackerIdx, requiredDodges, attackCard)
        return
    }
    if (candidates.length === 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: { attackerGeneralIndex: attackerIdx, requiredDodges, dodgesReceived: 0, attackCard },
        })
        addLog(state, `【${getGeneralName(general)}】【流离】没有合格的转移目标`)
        return
    }
    if (candidates.length === 1) {
        finishDaqiaoMouLiuliTransfer(state, general, candidates[0], detached, attackerIdx, requiredDodges, attackCard)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'daqiao_mou_liuli_target',
            skillName: '流离',
            description: '选择将此【杀】转移给攻击范围内的一名其他角色',
            candidateIndices: candidates.map(g => indexOfGeneral(state, g)),
            attackerIndex: attackerIdx,
            requiredDodges,
            attackCard,
            liuliDiscardedCardId: detached.id,
        },
    })
}) as ResponseHandler)

/** 流离选目标：把【杀】转移给指定角色；放弃时仍由自己出闪 */
const chooseDaqiaoMouLiuliTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const attackerIdx = ctx.attackerIndex as number
    const requiredDodges = (ctx.requiredDodges as number) ?? 1
    const attackCard = ctx.attackCard as Card | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    const chosenIdx = data.targetIndex as number | undefined
    const to = chosenIdx === undefined ? undefined : state.generals[chosenIdx]
    if (!to?.alive || !candidates.includes(chosenIdx!)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: { attackerGeneralIndex: attackerIdx, requiredDodges, dodgesReceived: 0, attackCard },
        })
        addLog(state, `【${getGeneralName(general)}】【流离】放弃转移`)
        return
    }
    const discarded = state.discard.find(c => c.id === ctx.liuliDiscardedCardId)
    if (!discarded) return { error: '找不到弃置的牌' }
    finishDaqiaoMouLiuliTransfer(state, general, to, discarded, attackerIdx, requiredDodges, attackCard)
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'daqiao_mou_liuli_target', chooseDaqiaoMouLiuliTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'daqiao_mou_liuli', confirmDaqiaoMouLiuli)

/** 流离标记：拥有者回合开始时执行一个额外的出牌阶段（回合结束时补出牌阶段）并移去标记 */
export function maybeLiuliMarkTurnStart(state: GameState, general: GeneralInstance): void {
    const idx = indexOfGeneral(state, general)
    if (general.liuliMarkSeat !== idx) return
    general.liuliMarkSeat = undefined
    general.liuliMarkTurn = state.turnSerial
    general.extraActionPhase = true
    addLog(state, `【${getGeneralName(general)}】的“流离”标记：本回合额外执行一个出牌阶段`)
}

// ─────────────────────────────────────────────────────────────
// 谋吕布 · 利驭（无双向伤害+1 在 damage.ts 内联）
// ─────────────────────────────────────────────────────────────

/** 利驭（谋吕布）：使用【杀】造成伤害后，可获得其至多伤害数张牌 */
export function maybeLvbuMouLiyu(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    fromSlash: boolean,
): void {
    if (!attacker || attacker === target || !attacker.alive || !target.alive) return
    if (!fromSlash || !hasSkill(attacker, 'lvbu_mou_liyu')) return
    if (!hasCardInArea(target)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: 'lvbu_mou_liyu',
            skillName: '利驭',
            description: `获得【${getGeneralName(target)}】区域里至多${amount}张牌；若不含装备牌，其摸一张，否则视为你对其指定的另一名其他角色使用一张【决斗】`,
            lvbu_liyu_targetIndex: indexOfGeneral(state, target),
            liyuGainCount: amount,
            options: [
                { action: 'confirm', label: '发动【利驭】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【利驭】`)
}

const confirmLvbuMouLiyu: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    const victimIdx = ctx.lvbu_liyu_targetIndex as number
    const victim = state.generals[victimIdx]
    if (!victim?.alive) return
    const want = Math.max(1, (ctx.liyuGainCount as number) ?? 1)
    const pool = [...victim.hand, ...equipCardsOf(victim)]
    if (pool.length === 0) return
    askPickCard(state, general, 'lvbu_mou_liyu_pick', '利驭',
        `选择获得【${getGeneralName(victim)}】至多${Math.min(want, pool.length)}张牌`, {
            count: Math.min(want, pool.length),
            mode: 'gain',
            candidateCardIds: pool.map(c => c.id),
            immediate: true,
            extra: {
                allowEquip: true,
                minCount: 1,
                mandatory: true,
                lvbu_liyu_targetIndex: victimIdx,
                liyuGainCount: want,
            },
        })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_mou_liyu', confirmLvbuMouLiyu)

function finishLvbuMouLiyu(state: GameState, general: GeneralInstance, victim: GeneralInstance, gained: Card[]): void {
    addLog(state, `【${getGeneralName(general)}】【利驭】获得【${getGeneralName(victim)}】的${gained.length}张牌`)
    if (!gained.some(c => c.category === CardCategory.EQUIPMENT)) {
        draw(state, victim, 1)
        addLog(state, `【${getGeneralName(victim)}】因【利驭】摸一张牌`)
        return
    }
    const duelTargets = otherAlive(state, victim, g => g !== general)
    if (duelTargets.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, victim),
        context: {
            skillId: 'lvbu_mou_liyu_duel',
            skillName: '利驭',
            description: '选择另一名其他角色：谋吕布视为对其使用一张【决斗】',
            candidateIndices: duelTargets.map(g => indexOfGeneral(state, g)),
            liyuOwnerIndex: indexOfGeneral(state, general),
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvbu_mou_liyu_pick', ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const victimIdx = Number(ctx.lvbu_liyu_targetIndex)
    const victim = state.generals[victimIdx]
    const want = Math.max(1, Number(ctx.liyuGainCount ?? 1))
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (!victim?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (ids.length === 0) return { error: '至少选择一张牌' }
    if (ids.length > want) return { error: `至多获得${want}张牌` }
    const owned = new Set([...victim.hand.map(c => c.id), ...equipCardsOf(victim).map(c => c.id)])
    if (!ids.every(id => owned.has(id))) return { error: '只能选择目标区域里的牌' }
    state.pendingResponseQueue.shift()
    const gained: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, victim, id)
        if ('error' in detached) continue
        gained.push(detached)
        general.hand.push(detached)
    }
    finishLvbuMouLiyu(state, general, victim, gained)
}) as ResponseHandler)

const chooseLvbuMouLiyuDuel: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.liyuOwnerIndex as number) ?? -1]
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) return
    const duel: Card = {
        id: `liyu_duel_${state.turnSerial}_${targetIdx}`,
        name: TrickCardName.DUEL,
        category: CardCategory.TRICK,
        // 凭空视为使用：无色，不按黑色锦囊吃帷幕
        suit: CardSuit.NONE,
        value: 1,
    } as Card
    addLog(state, `【${getGeneralName(owner)}】【利驭】视为对【${getGeneralName(target)}】使用【决斗】`)
    const result = (deferredHandleTrick as any)?.(state, owner, duel, -1, [target], { label: '【利驭】' })
    return result
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lvbu_mou_liyu_duel', chooseLvbuMouLiyuDuel)

// ─────────────────────────────────────────────────────────────
// 桓阶 · 谏立 / 清政
// ─────────────────────────────────────────────────────────────

let deferredHandleTrick: ((...args: any[]) => any) | undefined

/** 由 index.ts 注入：决斗等锦囊的通用结算入口 */
export function initHuanjieSkills(deps: { handleTrickCard: (...args: any[]) => any }): void {
    deferredHandleTrick = deps.handleTrickCard
}

/** 桓阶清政的 X：体力值、手牌数、装备区牌数中为 1 的数量 */
export function huanjieQingzhengX(general: GeneralInstance): number {
    return [general.hp === 1, general.hand.length === 1, equipCardsOf(general).length === 1]
        .filter(Boolean).length
}

/** 谏立（桓阶）：出牌阶段限两次，交给一名其他角色至多两张牌，令其可以使用一张手牌 */
const runHuanjieJianli: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'huanjie_jianli')) return { error: '你没有此技能' }
    const used = general.skillsUsedThisTurn.filter(id => id === 'huanjie_jianli').length
    if (used >= 2) return { error: '本阶段【谏立】已发动两次' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    if (general.hand.length === 0) return { error: '你没有手牌可以交给其' }
    const ids = (data.cardIds ?? []).slice(0, 2)
    if (ids.length === 0) return { error: '请选择至多两张手牌交给其' }
    const moved: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) continue
        moved.push(detached)
        target.hand.push(detached)
    }
    if (moved.length === 0) return { error: '手牌中找不到指定的牌' }
    general.skillsUsedThisTurn.push('huanjie_jianli')
    general.jianliTargetIndex = targetIdx
    general.jianliTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【谏立】将${moved.length}张牌交给【${getGeneralName(target)}】`)
    const slashIds = target.hand.filter(c => c.name === BasicCardName.ATTACK
        || c.name === BasicCardName.FIRE_SLASH || c.name === BasicCardName.THUNDER_SLASH).map(c => c.id)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'huanjie_jianli_use',
            skillName: '谏立',
            description: '你可以使用一张手牌（视为对其指定的另一名角色使用【杀】）；若未使用，你必须对桓阶造成1点伤害',
            options: [
                ...slashIds.map(id => ({ action: `use:${id}`, label: `使用${cardFullName(target.hand.find(c => c.id === id)!)}` })),
                { action: 'give_up', label: '不使用（对其造成1点伤害）' },
            ],
            jianliOwnerIndex: indexOfGeneral(state, general),
            jianliTargetIndex: targetIdx,
        },
    })
}
registerSkillHandler('huanjie_jianli', runHuanjieJianli)

const confirmHuanjieJianliUse: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.jianliOwnerIndex as number) ?? -1]
    const action = String(data.action ?? '')
    if (action.startsWith('use:') && owner?.alive) {
        const cardId = action.slice(4)
        const card = general.hand.find(c => c.id === cardId)
        if (card) {
            general.hand.splice(general.hand.indexOf(card), 1)
            state.discard.push(card)
            const candidates = otherAlive(state, general, g => g !== owner
                && getAttackRange(general, g, state.generals).inRange)
            const victim = candidates.sort((a, b) => a.hp - b.hp)[0]
            if (victim) {
                addLog(state, `【${getGeneralName(general)}】【谏立】使用${cardFullName(card)}，视为对【${getGeneralName(victim)}】使用【杀】`)
                dealDamage(state, general, victim, 1)
                return
            }
        }
    }
    if (owner?.alive) {
        addLog(state, `【${getGeneralName(general)}】【谏立】未使用牌，对【${getGeneralName(owner)}】造成1点伤害`)
        dealDamage(state, null, owner, 1)
    }
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'huanjie_jianli_use', confirmHuanjieJianliUse)

/** 清政（桓阶）：X 增大时可三选一，每回合每项限一次 */
export function maybeHuanjieQingzheng(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'huanjie_qingzheng')) return
    const x = huanjieQingzhengX(general)
    const last = general.qingzhengLastX ?? 0
    if (x <= last) {
        general.qingzhengLastX = x
        return
    }
    general.qingzhengLastX = x
    const used = general.qingzhengItems ?? []
    const options = [
        { action: 'draw', label: `摸${x}张牌` },
        { action: 'heal', label: `回复${x}点体力` },
        { action: 'equip', label: `随机将牌堆中的${x}张装备牌置入装备区` },
    ].filter((_, i) => !used.includes(i + 1))
    if (options.length === 0) return
    askSkill(state, general, 'huanjie_qingzheng', '清政',
        `X增大至${x}，选择一项`, { qingzhengX: x, options })
    addLog(state, `【${getGeneralName(general)}】可发动【清政】（X=${x}）`)
}

const confirmHuanjieQingzheng: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const x = Math.max(1, (ctx.qingzhengX as number) ?? 1)
    const action = String(data.action ?? '')
    const used = general.qingzhengItems ?? []
    if (action === 'draw') {
        draw(state, general, x)
        general.qingzhengItems = [...used, 1]
        addLog(state, `【${getGeneralName(general)}】【清政】摸${x}张牌`)
    } else if (action === 'heal') {
        for (let i = 0; i < x; i++) recoverHp(state, general, 1)
        general.qingzhengItems = [...used, 2]
        addLog(state, `【${getGeneralName(general)}】【清政】回复${x}点体力`)
    } else if (action === 'equip') {
        const equips = state.deck.filter(c => c.category === CardCategory.EQUIPMENT).slice(0, x)
        for (const c of equips) {
            const i = state.deck.indexOf(c)
            if (i >= 0) state.deck.splice(i, 1)
            const slot = c.equipSlot as keyof GeneralInstance['equip'] | undefined
            if (slot) general.equip[slot] = c
            else state.discard.push(c)
        }
        general.qingzhengItems = [...used, 3]
        addLog(state, `【${getGeneralName(general)}】【清政】将${equips.length}张装备牌置入装备区`)
    } else {
        return
    }
    if (x === 3) {
        general.qingzhengItems = []
        general.handLimitOverride = general.hand.length + 99
        // 本回合使用当前手牌无次数限制：手牌【杀】不计入出杀次数（slashIgnoresQuota），
        // 【酒】也不受「每回合一次」限制（wineUsableThisTurn）
        general.qingzhengFreeHandTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【清政】X为3：技能视为未发动过，本回合使用手牌不限次数（【杀】不计入出杀次数，【酒】可重复使用）`)
    }
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'huanjie_qingzheng', confirmHuanjieQingzheng)

// ─────────────────────────────────────────────────────────────
// 势桓阶 · 共谋 / 正朔
// ─────────────────────────────────────────────────────────────

/** 共谋（势桓阶）：准备阶段，与一名其他角色交换手牌，然后双方各获得临时技能 */
export function triggerHuanjieShiGongmou(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'huanjie_shi_gongmou')) return
    if (general.gongmouTurn === state.turnSerial) return
    const candidates = otherAlive(state, general)
    if (candidates.length === 0) return
    general.gongmouTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'huanjie_shi_gongmou',
            skillName: '共谋',
            description: '与一名其他角色交换手牌，然后你获得“奇策”，其获得“看破”直到本回合结束',
            candidateIndices: candidates.map(g => indexOfGeneral(state, g)),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【共谋】`)
}

const chooseHuanjieShiGongmou: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const partner = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!partner?.alive || partner === general) return
    const mine = [...general.hand]
    general.hand = [...partner.hand]
    partner.hand = mine
    general.acquiredSkills = [...(general.acquiredSkills ?? []), 'xunyou_qice']
    partner.acquiredSkills = [...(partner.acquiredSkills ?? []), 'wolong_kanpo']
    general.gongmouTurn = state.turnSerial
    general.gongmouGrantTurn = state.turnSerial
    partner.gongmouGrantTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【共谋】与【${getGeneralName(partner)}】交换手牌，双方获得“奇策”“看破”直到本回合结束`)
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'huanjie_shi_gongmou', chooseHuanjieShiGongmou)

/** 共谋的临时技能在回合结束时移除（发动者与交换对象都要收回） */
export function maybeClearGongmou(state: GameState, general: GeneralInstance): void {
    for (const g of state.generals) {
        if (g.gongmouGrantTurn !== state.turnSerial) continue
        g.acquiredSkills = (g.acquiredSkills ?? []).filter(id => id !== 'xunyou_qice' && id !== 'wolong_kanpo')
        g.gongmouGrantTurn = undefined
    }
    void general
}

/** 正朔（势桓阶）：限定技，所有角色弃置所有手牌并洗牌，然后各摸四张牌 */
const runHuanjieShiZhengshuo: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'huanjie_shi_zhengshuo')) return { error: '你没有此技能' }
    if (isLimitedSkillSpent(general, 'huanjie_shi_zhengshuo')) return { error: '此限定技已使用' }
    general.usedLimitedSkills.push('huanjie_shi_zhengshuo')
    for (const g of state.generals) {
        if (!g.alive) continue
        discardCardsOf(state, g, g.hand)
        g.hand = []
    }
    shuffleInPlace(state.deck)
    for (const g of state.generals) {
        if (!g.alive) continue
        draw(state, g, 4)
    }
    addLog(state, `【${getGeneralName(general)}】【正朔】所有角色弃置所有手牌并洗牌，然后各摸四张牌`)
}
registerSkillHandler('huanjie_shi_zhengshuo', runHuanjieShiZhengshuo)

// ─────────────────────────────────────────────────────────────
// 阳球 · 扫奸
// ─────────────────────────────────────────────────────────────

/** 扫奸（阳球）：观看一名其他角色手牌并秘密选择一张，然后其重复弃置直至弃了五张或该牌 */
const runYangqiuSaojian: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'yangqiu_saojian')) return { error: '你没有此技能' }
    if (general.saojianUsed) return { error: '本阶段【扫奸】已发动' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    if (target.hand.length === 0) return { error: '该角色没有手牌' }
    general.saojianUsed = true
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'yangqiu_saojian_pick',
            skillName: '扫奸',
            description: `观看【${getGeneralName(target)}】的手牌，秘密选择其中一张`,
            count: 1,
            minCount: 1,
            mode: 'reuse',
            candidateCardIds: target.hand.map(c => c.id),
            saojianTargetIndex: targetIdx,
            // 观看手牌：对手手牌在客户端视图里是脱敏的（只有张数），
            // 被观看的这几张必须随询问一起下发，界面才有牌可显示、可点选
            watchHandCards: target.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【扫奸】，观看【${getGeneralName(target)}】的手牌`)
}
registerSkillHandler('yangqiu_saojian', runYangqiuSaojian)

const pickYangqiuSaojian: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.saojianTargetIndex as number
    const target = state.generals[targetIdx]
    const chosenId = (data.cardIds ?? [])[0] ?? data.cardId
    if (!target?.alive || !chosenId) return
    let discarded = 0
    while (discarded < 5 && target.hand.length > 0) {
        const card = target.hand[0]
        target.hand.splice(0, 1)
        state.discard.push(card)
        discarded += 1
        if (card.id === chosenId) break
    }
    addLog(state, `【${getGeneralName(general)}】【扫奸】令【${getGeneralName(target)}】弃置${discarded}张手牌`)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yangqiu_saojian_pick', pickYangqiuSaojian)

// ─────────────────────────────────────────────────────────────
// 陈登 · 周旋 / 丰积
// ─────────────────────────────────────────────────────────────

const ZHOUXUAN_OPTIONS = [
    { action: 'trick', label: '记录类别：锦囊牌' },
    { action: 'equip', label: '记录类别：装备牌' },
    { action: 'attack', label: '记录牌名：【杀】' },
    { action: 'dodge', label: '记录牌名：【闪】' },
    { action: 'peach', label: '记录牌名：【桃】' },
]

/** 周旋（陈登）：出牌阶段限一次，弃一张牌并记录一名敌方角色的牌类别/牌名 */
const runChendengZhouxuan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'chendeng_zhouxuan')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('chendeng_zhouxuan')) return { error: '本阶段【周旋】已发动' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const cardId = (data.cardIds ?? [])[0]
    if (!cardId) return { error: '请弃置一张牌' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return detached
    state.discard.push(detached)
    general.skillsUsedThisTurn.push('chendeng_zhouxuan')
    general.zhouxuanTargetIndex = targetIdx
    general.zhouxuanTurn = state.turnSerial
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'chendeng_zhouxuan_record',
            skillName: '周旋',
            description: `记录【${getGeneralName(target)}】的一种非基本牌类别或基本牌牌名`,
            options: ZHOUXUAN_OPTIONS,
            zhouxuanTargetIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【周旋】弃置${cardFullName(detached)}，选择【${getGeneralName(target)}】`)
}
registerSkillHandler('chendeng_zhouxuan', runChendengZhouxuan)

const RECORD_OF: Record<string, string> = {
    trick: 'trick', equip: 'equip',
    attack: String(BasicCardName.ATTACK),
    dodge: String(BasicCardName.DODGE),
    peach: String(BasicCardName.PEACH),
}

const confirmChendengZhouxuanRecord: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const record = RECORD_OF[action]
    if (!record) return
    general.zhouxuanRecord = record
    general.zhouxuanTargetIndex = ctx.zhouxuanTargetIndex as number
    addLog(state, `【${getGeneralName(general)}】【周旋】记录了${cardNameOf(record) || record}`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chendeng_zhouxuan_record', confirmChendengZhouxuanRecord)

/** 周旋触发：被记录的角色使用或打出一张牌时，若符合记录则观看牌堆顶三张并交给自己（简化） */
export function maybeChendengZhouxuanOnCard(
    state: GameState,
    user: GeneralInstance,
    card: Card,
): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner === user) continue
        if (!hasSkill(owner, 'chendeng_zhouxuan')) continue
        if (owner.zhouxuanTargetIndex !== indexOfGeneral(state, user)) continue
        const record = owner.zhouxuanRecord
        if (!record) continue
        const name = String(card.name)
        const matched = record === 'trick' ? card.category === CardCategory.TRICK
            : record === 'equip' ? card.category === CardCategory.EQUIPMENT
                : record === name || record === 'attack' && (card.name === BasicCardName.FIRE_SLASH
                    || card.name === BasicCardName.THUNDER_SLASH)
        if (!matched) continue
        owner.zhouxuanRecord = undefined
        owner.zhouxuanTargetIndex = undefined
        const shown: Card[] = []
        for (let i = 0; i < 3 && state.deck.length > 0; i++) shown.push(state.deck.pop()!)
        owner.hand.push(...shown)
        addLog(state, `【${getGeneralName(owner)}】【周旋】记录的牌名命中，观看牌堆顶三张并收入手牌（${shown.length}张）`)
    }
}

/** 丰积（陈登）：回合开始时，若手牌数不小于上个回合结束时的数量，摸两张且手牌上限等于体力上限 */
export function maybeChendengFengjiStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'chendeng_fengji')) return
    const baseline = general.fengjiHandCount ?? 0
    if (general.hand.length < baseline) return
    draw(state, general, 2)
    general.handLimitOverride = general.maxHp
    addLog(state, `【${getGeneralName(general)}】【丰积】手牌数不少于上回合结束时（${baseline}），摸两张牌，本回合手牌上限等于体力上限`)
}

/** 丰积：回合结束时记录手牌数 */
export function maybeChendengFengjiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'chendeng_fengji')) return
    general.fengjiHandCount = general.hand.length
}

// ─────────────────────────────────────────────────────────────
// 神张辽 · 猝袭 / 夺锐 / 止啼
// ─────────────────────────────────────────────────────────────

/** 猝袭（神张辽）：其他角色的回合开始时，可弃一张牌令其二选一 */
export function triggerZhangliaoShenCuxi(state: GameState, active: GeneralInstance): void {
    const owner = state.generals.find(g => g.alive && g !== active
        && hasSkill(g, 'zhangliao_shen_cuxi'))
    if (!owner) return
    if (owner.cuxiTurn === state.turnSerial) return
    if (!hasCardInArea(owner)) return
    owner.cuxiTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhangliao_shen_cuxi',
            skillName: '猝袭',
            description: `弃置一张牌，令【${getGeneralName(active)}】选择一项`,
            options: [
                { action: 'confirm', label: '发动【猝袭】' },
                { action: 'decline', label: '不发动' },
            ],
            cuxiTargetIndex: indexOfGeneral(state, active),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【猝袭】`)
}

const pushCuxiChoice = (state: GameState, owner: GeneralInstance, targetIdx: number): void => {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'zhangliao_shen_cuxi_choice',
            skillName: '猝袭',
            description: '选择一项：①跳过本回合的摸牌阶段（令神张辽摸两张牌）②受到1点伤害',
            cuxiOwnerIndex: indexOfGeneral(state, owner),
            options: [
                { action: 'cuxi_skip', label: '①跳过摸牌阶段，令神张辽摸两张牌' },
                { action: 'cuxi_damage', label: '②受到1点伤害' },
            ],
        },
    })
}

const confirmZhangliaoShenCuxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    const targetIdx = ctx.cuxiTargetIndex as number
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    // 「弃置一张牌」由神张辽本人挑：手牌或装备区都行
    if (!pushPickOwnCardAsk(state, general, {
        skillId: 'zhangliao_shen_cuxi_pay',
        skillName: '猝袭',
        description: '弃置一张牌，令对方选择一项',
        extraContext: { cuxiTargetIndex: targetIdx },
    })) return
    addLog(state, `【${getGeneralName(general)}】【猝袭】需弃置一张牌作为代价`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhangliao_shen_cuxi', confirmZhangliaoShenCuxi)

/** 猝袭的代价：神张辽自己选牌弃置，然后再把①②交给被猝袭者 */
const payZhangliaoShenCuxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return detached
    state.discard.push(detached)
    const targetIdx = Number(ctx.cuxiTargetIndex)
    addLog(state, `【${getGeneralName(general)}】【猝袭】弃置${cardFullName(detached)}，令【${getGeneralName(state.generals[targetIdx])}】选择一项`)
    pushCuxiChoice(state, general, targetIdx)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhangliao_shen_cuxi_pay', payZhangliaoShenCuxi)

/** 猝袭的二选一：由被猝袭的角色自己决定 */
const confirmZhangliaoShenCuxiChoice: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const action = String(data.action ?? '')
    if (action !== 'cuxi_skip' && action !== 'cuxi_damage') return
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.cuxiOwnerIndex ?? -1)]
    if (action === 'cuxi_skip') {
        general.skipDrawNextTurn = true
        general.skipDrawReason = '猝袭'
        addLog(state, `【${getGeneralName(general)}】【猝袭】选择跳过本回合的摸牌阶段`)
        if (owner?.alive) {
            const got = draw(state, owner, 2)
            addLog(state, `【${getGeneralName(owner)}】因【猝袭】摸${got}张牌`)
        }
        return
    }
    addLog(state, `【${getGeneralName(general)}】【猝袭】选择受到1点伤害`)
    dealDamage(state, owner ?? null, general, 1)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhangliao_shen_cuxi_choice', confirmZhangliaoShenCuxiChoice)

const DUORUI_SLOTS: EquipSlot[] = [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE]
const DUORUI_SLOT_NAMES: Record<string, string> = {
    [EquipSlot.WEAPON]: '武器栏',
    [EquipSlot.ARMOR]: '防具栏',
    [EquipSlot.PLUS_HORSE]: '坐骑栏（+1）',
    [EquipSlot.MINUS_HORSE]: '坐骑栏（-1）',
}

/** 夺锐（神张辽）：造成伤害时，由神张辽自己选一个装备栏废除，直到其下个出牌阶段开始 */
export function maybeZhangliaoShenDuorui(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
): void {
    if (!attacker || attacker === target || !attacker.alive || !target.alive) return
    // 这一下把人打死了就不再问：濒死流程还没走完时 target.hp 已经是 ≤0
    if (target.hp <= 0) return
    if (!hasSkill(attacker, 'zhangliao_shen_duorui')) return
    const abolished = (target.abolishedSlots ?? []) as string[]
    const slots = DUORUI_SLOTS.filter(s => !abolished.includes(s))
    if (slots.length === 0) return
    const ownerIdx = indexOfGeneral(state, attacker)
    if (state.pendingResponseQueue.some(p => p.targetGeneralIndex === ownerIdx
        && ctxOf(p).skillId === 'zhangliao_shen_duorui')) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'zhangliao_shen_duorui',
            skillName: '夺锐',
            mandatory: true,
            description: `选择废除【${getGeneralName(target)}】的一个装备栏（直到你的下个出牌阶段开始）`,
            duoruiTargetIndex: indexOfGeneral(state, target),
            options: slots.map(s => ({ action: `duorui:${s}`, label: DUORUI_SLOT_NAMES[s] })),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【夺锐】废除【${getGeneralName(target)}】的一个装备栏`)
}

const confirmZhangliaoShenDuorui: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const action = String(data.action ?? '')
    if (!action.startsWith('duorui:')) return
    const slot = action.slice('duorui:'.length) as EquipSlot
    if (!DUORUI_SLOTS.includes(slot)) return { error: '装备栏无效' }
    const target = state.generals[Number(ctx.duoruiTargetIndex ?? -1)]
    if (!target?.alive || target.hp <= 0) {
        state.pendingResponseQueue.shift()
        return
    }
    const abolished = (target.abolishedSlots ?? []) as string[]
    if (abolished.includes(slot)) return { error: '该装备栏已被废除' }
    state.pendingResponseQueue.shift()
    // 栏里本来有装备：废除装备栏时该牌进入弃牌堆（与雄乱同口径）
    const oldEquip = target.equip[slot]
    if (oldEquip) {
        clearEquipSlot(state, target, slot)
        state.discard.push(oldEquip)
        triggerXiaoji(state, target)
        triggerNishou(state, target, oldEquip)
        addLog(state, `【${getGeneralName(target)}】的${DUORUI_SLOT_NAMES[slot]}被废除，${cardFullName(oldEquip)}进入弃牌堆`)
    }
    target.abolishedSlots = [...abolished, slot] as any
    general.duoruiSeats = [...(general.duoruiSeats ?? []), {
        seat: indexOfGeneral(state, target), slots: [slot], restoreTurn: state.turnSerial ?? 0,
    }]
    addLog(state, `【${getGeneralName(general)}】【夺锐】废除【${getGeneralName(target)}】的${DUORUI_SLOT_NAMES[slot]}`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhangliao_shen_duorui', confirmZhangliaoShenDuorui)

/** 夺锐：谋／神张辽的下个出牌阶段开始时恢复被废除的装备栏 */
export function maybeRestoreDuorui(state: GameState, general: GeneralInstance): void {
    const entries = general.duoruiSeats ?? []
    if (entries.length === 0) return
    const keep: typeof entries = []
    let restored = 0
    for (const e of entries) {
        const victim = state.generals[e.seat]
        if (!victim?.alive) continue
        victim.abolishedSlots = ((victim.abolishedSlots ?? []) as string[]).filter(s => !e.slots.includes(s)) as any
        restored += e.slots.length
    }
    general.duoruiSeats = keep
    if (restored > 0) addLog(state, `【${getGeneralName(general)}】【夺锐】恢复${restored}个装备栏`)
}

/** 止啼①：摸牌阶段多摸 X 张（X为场上被废除的装备栏数，至多5） */
export function zhangliaoShenZhitiDrawBonus(state: GameState): number {
    // 阵亡角色的装备栏随之消失，不能继续给止啼供数
    const n = state.generals.reduce((sum, g) => sum + (g.alive ? ((g.abolishedSlots ?? []) as string[]).length : 0), 0)
    return Math.min(5, n)
}

/** 止啼②：其他角色的弃牌阶段结束时，若其有被废除的装备栏，弃置其区域内的等量张牌 */
export function triggerZhangliaoShenZhiti(state: GameState, ending: GeneralInstance): void {
    const owner = state.generals.find(g => g.alive && g !== ending
        && hasSkill(g, 'zhangliao_shen_zhiti'))
    if (!owner) return
    const count = ((ending.abolishedSlots ?? []) as string[]).length
    if (count <= 0) return
    let discarded = 0
    for (let i = 0; i < count; i++) {
        const pool = [...ending.hand, ...equipCardsOf(ending)]
        if (pool.length === 0) break
        const card = pool[0]
        const detached = detachCardFromHandOrEquip(state, ending, card.id)
        if ('error' in detached) break
        state.discard.push(detached)
        discarded += 1
    }
    if (discarded > 0) {
        addLog(state, `【${getGeneralName(owner)}】【止啼】弃置【${getGeneralName(ending)}】的${discarded}张牌`)
    }
}

// ─────────────────────────────────────────────────────────────
// 文聘 / 文聘-竞 · 守御
// ─────────────────────────────────────────────────────────────

/** 守御（文聘 / 文聘-竞）：体力值小于你的其他角色成为【杀】/黑色锦囊唯一目标时，可弃一张牌转移或无效 */
export function maybeWenpinShouyu(
    state: GameState,
    user: GeneralInstance,
    target: GeneralInstance,
    card: Card,
): void {
    if (user === target) return
    const blackTrick = card.category === CardCategory.TRICK
        && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)
    if (card.name !== BasicCardName.ATTACK && !blackTrick) return
    const owner = state.generals.find(g => g.alive && g !== user && g !== target
        && hasSkill(g, 'wenpin_yushou') && g.hp > target.hp
        && g.shouyuTurn !== state.turnSerial && hasCardInArea(g))
    if (!owner) return
    owner.shouyuTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'wenpin_yushou',
            skillName: '守御',
            description: `弃置一张牌，令【${getGeneralName(target)}】成为此牌的转移目标或令此牌无效`,
            options: [
                { action: 'transfer', label: '摸一张牌，将此牌转移给你' },
                { action: 'nullify', label: '令此牌无效，使用者于当前回合结束时重新获得之' },
            ],
            shouyuTargetIndex: indexOfGeneral(state, target),
            shouyuUserId: indexOfGeneral(state, user),
            shouyuCardId: card.id,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【守御】`)
}

const confirmWenpinShouyu: ResponseHandler = (state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    // 点「不发动」：不弃牌、不转移也不令此牌无效（原先 decline 会落到 nullify 分支）
    if (data.action === 'decline') return
    const targetIdx = ctx.shouyuTargetIndex as number
    const cardId = ctx.shouyuCardId as string
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const pool = [...general.hand, ...equipCardsOf(general)]
    const cheapest = [...pool].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
    if (!cheapest) return
    const detached = detachCardFromHandOrEquip(state, general, cheapest.id)
    if ('error' in detached) return
    state.discard.push(detached)
    const action = String(data.action ?? 'nullify')
    if (action === 'transfer') {
        draw(state, general, 1)
        state.pendingResponseQueue = state.pendingResponseQueue.filter(p =>
            !(p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx))
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                attackerGeneralIndex: ctx.shouyuUserId,
                requiredDodges: 1,
                dodgesReceived: 0,
                attackCard: state.discard.find(c => c.id === cardId),
            },
        })
        addLog(state, `【${getGeneralName(general)}】【守御】摸一张牌，将此牌转移给自己`)
        return
    }
    state.pendingResponseQueue = state.pendingResponseQueue.filter(p =>
        !(p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx))
    const user = state.generals[(ctx.shouyuUserId as number) ?? -1]
    const card = state.discard.find(c => c.id === cardId)
    if (user?.alive && card) {
        state.discard.splice(state.discard.indexOf(card), 1)
        user.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【守御】令此牌无效，${cardFullName(card)}回到【${getGeneralName(user)}】手中`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【守御】令此牌无效`)
    }
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wenpin_yushou', confirmWenpinShouyu)

// ─────────────────────────────────────────────────────────────
// 界徐庶 · 荐言的追加维度（颜色/类别各限一次）
// ─────────────────────────────────────────────────────────────

/** 荐言已用维度：类别（basic/trick/equip）与颜色（red/black）各限一次 */
export function jianyanUsedLabel(general: GeneralInstance, label: string): boolean {
    return (general.jianyanUsed ?? []).includes(label)
}

// ─────────────────────────────────────────────────────────────
// 谋吕布 · 无双②（伤害值修正）
// ─────────────────────────────────────────────────────────────

/**
 * 无双②：每回合限一次，对方未使用或打出【杀】/【闪】时此【杀】/【决斗】伤害 +1。
 *
 * 原为 `damage.ts` 中段的内联块，位置在「凌人之后、绝烈之前」。
 * 这里单独一个 `wushuang` stage，由核心在原位置调一次；返回增量为 +1。
 */
registerDamageModifyHook('wushuang', 10, ({ state, attacker, target, amount, opts, staticDone }) => {
    if (amount <= 0 || !attacker || attacker === target) return 0
    if (!(opts?.fromSlash || opts?.fromDuel)) return 0
    if (!hasSkill(attacker, 'lvbu_mou_wushuang')) return 0
    if (attacker.wushuangBonusTurn === state.turnSerial) return 0
    if (staticDone.has('lvbuMouWushuang')) return 0
    staticDone.add('lvbuMouWushuang')
    attacker.wushuangBonusTurn = state.turnSerial
    addLog(state, `【${getGeneralName(attacker)}】【无双】对方未使用【杀】或【闪】，此伤害+1`)
    return 1
})

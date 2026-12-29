/**
 * 技能实现：祖逖（积谷 / 铸兵）、卢植（克坚 / 溃蟒）。
 *
 * 祖逖：
 * - 积谷：若你在出牌阶段没有使用【杀】，你跳过弃牌阶段，并且之后每个出牌阶段的出杀次数 +1。
 * - 铸兵：出牌阶段限一次，将弃牌堆中的所有【杀】洗回牌堆，然后摸牌直至摸到的不是【杀】。
 * 卢植：
 * - 克坚：每名角色的回合限一次，当你使用牌指定目标后，若此牌与上一张牌有相同目标，
 *   可弃置共同目标至多两张牌，并获得其中的【杀】。
 * - 溃蟒：一名角色死亡时，若你对其造成过伤害，可摸两张牌。
 */
import {
    BasicCardName, Card, CardCategory, EquipSlot, GameState, GeneralInstance,
    ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { drawCards } from '../deck'
import { shuffleInPlace } from '../rng'
import { askChooseTarget, askSkill, drawForGeneral, triggerNishou } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, discardCardsOf, getDiscardPileCards, hasSkill, indexOfGeneral,
    luansuoBlocksHandDiscard, triggerXiaoji,
} from './base'
import { jileiLocksCard, xiahuiLocksCard } from './legal-gates'
import { registerCardDeclaredHook, registerCardTargetsExpandedHook, registerSlashUsedHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook } from './dying-hooks'

export const ZUTI_JIGU = 'zuti_jigu'
export const ZUTI_ZHUBING = 'zuti_zhubing'
export const LUZHI_LU_KEJIAN = 'luzhi_lu_kejian'
export const LUZHI_LU_KUIMANG = 'luzhi_lu_kuimang'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

// ─────────────────────────────────────────────────────────────
// 祖逖 · 积谷 / 铸兵
// ─────────────────────────────────────────────────────────────

/** 记录祖逖本回合在自己的出牌阶段使用过【杀】 */
function noteZutiJiguSlash(state: GameState, user: GeneralInstance): void {
    if (!hasSkill(user, ZUTI_JIGU)) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, user)) return
    user.zutiJiguSlashTurn = state.turnSerial
}
registerSlashUsedHook((state, user) => noteZutiJiguSlash(state, user))
registerCardDeclaredHook((state, user, card) => {
    if (card.category !== CardCategory.BASIC || !isSlashLikeCard(card)) return
    noteZutiJiguSlash(state, user)
})

/** 积谷：弃牌阶段跳过判断。返回 true 表示已跳过，调用方负责 finishTurn。 */
export function maybeZutiJiguSkipDiscard(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, ZUTI_JIGU)) return false
    if (general.zutiJiguSlashTurn === state.turnSerial) return false
    general.zutiJiguSlashBonus = (general.zutiJiguSlashBonus ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【积谷】本出牌阶段未使用【杀】，跳过弃牌阶段；之后每个出牌阶段出杀次数+1（当前+${general.zutiJiguSlashBonus}）`)
    return true
}

registerSkillHandler(ZUTI_ZHUBING, (state, general) => {
    if (!hasSkill(general, ZUTI_ZHUBING)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.zutiZhubingPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【铸兵】' }
    const slashes = getDiscardPileCards(state).filter(isSlashLikeCard)
    if (slashes.length === 0) return { error: '弃牌堆中没有【杀】' }

    general.zutiZhubingPhaseKey = currentPhaseKey(state)
    const slashIds = new Set(slashes.map(c => c.id))
    state.discard = state.discard.filter(c => !slashIds.has(c.id))
    state.deck = shuffleInPlace([...state.deck, ...slashes])
    addLog(state, `【${getGeneralName(general)}】【铸兵】将弃牌堆中的${slashes.length}张【杀】洗回牌堆`)

    const drawn: Card[] = []
    for (let i = 0; i < 1000; i++) {
        const got = drawCards(state, 1)
        if (got.length === 0) break
        drawn.push(got[0])
        if (!isSlashLikeCard(got[0])) break
    }
    general.hand.push(...drawn)
    addLog(state, drawn.length > 0
        ? `【${getGeneralName(general)}】【铸兵】摸${drawn.length}张牌：${drawn.map(cardFullName).join('、')}`
        : `【${getGeneralName(general)}】【铸兵】没有摸到牌`)
})

// ─────────────────────────────────────────────────────────────
// 卢植 · 克坚
// ─────────────────────────────────────────────────────────────

function discardPoolOf(state: GameState, target: GeneralInstance): Card[] {
    if (!target?.alive) return []
    const canDiscard = (c: Card) => !xiahuiLocksCard(target, c) && !jileiLocksCard(target, c)
    const hand = luansuoBlocksHandDiscard(state) ? [] : target.hand.filter(canDiscard)
    const equips = Object.values(target.equip ?? {}).filter((c): c is Card => !!c && canDiscard(c))
    const judge = target.judgeZone.filter(canDiscard)
    return [...hand, ...equips, ...judge]
}

function detachFromTarget(state: GameState, target: GeneralInstance, id: string): { card: Card; from: 'hand' | 'equip' | 'judge' } | undefined {
    const handIdx = target.hand.findIndex(c => c.id === id)
    if (handIdx >= 0) return { card: target.hand.splice(handIdx, 1)[0], from: 'hand' }
    for (const slot of Object.values(EquipSlot)) {
        const equip = target.equip[slot]
        if (equip?.id !== id) continue
        clearEquipSlot(state, target, slot)
        triggerXiaoji(state, target)
        triggerNishou(state, target, equip)
        return { card: equip, from: 'equip' }
    }
    const judgeIdx = target.judgeZone.findIndex(c => c.id === id)
    if (judgeIdx >= 0) return { card: target.judgeZone.splice(judgeIdx, 1)[0], from: 'judge' }
    return undefined
}

function askLuzhiLuKejianPick(state: GameState, general: GeneralInstance, targetIdx: number): void {
    const target = state.generals[targetIdx]
    const pool = discardPoolOf(state, target)
    if (!target?.alive || pool.length === 0) return
    askPickCard(state, general, LUZHI_LU_KEJIAN, '克坚',
        `弃置【${getGeneralName(target)}】至多两张牌，并获得其中的【杀】`, {
            count: Math.min(2, pool.length),
            minCount: 0,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            extra: {
                mandatory: false,
                exactCount: false,
                allowEquip: true,
                luzhi_lu_kejian_targetIndex: targetIdx,
            },
        })
}

/** 克坚：使用牌指定目标后，与此前使用的上一张牌比较共同目标。 */
export function maybeLuzhiLuKejian(
    state: GameState,
    general: GeneralInstance,
    targets: GeneralInstance[],
): void {
    if (!general?.alive || !hasSkill(general, LUZHI_LU_KEJIAN)) return
    const now = [...new Set(targets.filter(t => t?.alive).map(t => indexOfGeneral(state, t)))]
    if (now.length === 0) return
    const prev = general.luzhiLuLastTargets ?? []
    general.luzhiLuLastTargets = now
    if (general.luzhiLuKejianTurn === state.turnSerial) return
    const shared = now.filter(i => prev.includes(i) && discardPoolOf(state, state.generals[i]).length > 0)
    if (shared.length === 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === LUZHI_LU_KEJIAN)) return
    askSkill(state, general, LUZHI_LU_KEJIAN, '克坚',
        '此牌与此前使用的上一张牌有相同目标，可弃置其至多两张牌并获得其中的【杀】', {
            options: [
                { action: 'confirm', label: '发动【克坚】' },
                { action: 'decline', label: '不发动' },
            ],
            luzhi_lu_kejian_sharedIndices: shared,
        }, true)
    addLog(state, `【${getGeneralName(general)}】可发动【克坚】`)
}

registerCardDeclaredHook((state, general, _card, targets) => {
    // 群体锦囊的目标由 handleTrickCard 展开后再补记，避免用空目标集覆盖上一张牌
    if (targets.length === 0) return
    maybeLuzhiLuKejian(state, general, targets)
})

registerCardTargetsExpandedHook((state, general, _card, targets) => {
    maybeLuzhiLuKejian(state, general, targets)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LUZHI_LU_KEJIAN, (state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    if (!general?.alive || !hasSkill(general, LUZHI_LU_KEJIAN)) return
    if (general.luzhiLuKejianTurn === state.turnSerial) return
    const ctx = pendingCtx(pending)
    const raw = (ctx.luzhi_lu_kejian_sharedIndices as number[] | undefined) ?? []
    const shared = raw.filter(i => state.generals[i]?.alive && discardPoolOf(state, state.generals[i]).length > 0)
    if (shared.length === 0) return
    general.luzhiLuKejianTurn = state.turnSerial
    if (shared.length === 1) {
        askLuzhiLuKejianPick(state, general, shared[0])
        return
    }
    askChooseTarget(state, general, LUZHI_LU_KEJIAN, '克坚',
        '选择一名与此牌及上一张牌均有相同目标的角色，弃置其至多两张牌', shared, { mandatory: true })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, LUZHI_LU_KEJIAN, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    const targetIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(targetIdx) || !cands.includes(targetIdx)) return { error: '请选择一名共同目标' }
    const target = state.generals[targetIdx]
    if (!target?.alive || discardPoolOf(state, target).length === 0) return { error: '目标没有可弃置的牌' }
    state.pendingResponseQueue.shift()
    askLuzhiLuKejianPick(state, general, targetIdx)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LUZHI_LU_KEJIAN, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.luzhi_lu_kejian_targetIndex ?? -1)
    const target = state.generals[targetIdx]
    const ids = (data as { action?: string }).action === 'decline' ? [] : readIds(data)
    if (ids.length > 2) return { error: '【克坚】至多弃置两张牌' }
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const pool = new Map(discardPoolOf(state, target).map(c => [c.id, c]))
    if (ids.some(id => !pool.has(id))) return { error: '只能弃置目标区域内的牌' }
    state.pendingResponseQueue.shift()
    const moved: Card[] = []
    for (const id of ids) {
        const detached = detachFromTarget(state, target, id)
        if (detached) moved.push(detached.card)
    }
    const gained = moved.filter(c => isSlashLikeCard(c))
    const discarded = moved.filter(c => !isSlashLikeCard(c))
    if (gained.length > 0) general.hand.push(...gained)
    if (discarded.length > 0) discardCardsOf(state, target, discarded)
    addLog(state, `【${getGeneralName(general)}】【克坚】弃置【${getGeneralName(target)}】${moved.map(cardFullName).join('、') || '0张牌'}${gained.length > 0 ? `，获得其中的${gained.map(cardFullName).join('、')}` : ''}`)
})

// ─────────────────────────────────────────────────────────────
// 卢植 · 溃蟒
// ─────────────────────────────────────────────────────────────

registerDamageAftershock('afterDamage', 245, ({ state, attacker, target, amount }) => {
    if (!attacker || !target || amount <= 0 || attacker === target) return
    if (!hasSkill(attacker, LUZHI_LU_KUIMANG)) return
    const idx = indexOfGeneral(state, target)
    const list = attacker.luzhiLuDamagedIndices ?? []
    if (!list.includes(idx)) attacker.luzhiLuDamagedIndices = [...list, idx]
})

registerDeathRecordedHook(100, (state, dead) => {
    const deadIdx = indexOfGeneral(state, dead)
    for (const owner of state.generals) {
        if (!owner.alive || owner === dead || !hasSkill(owner, LUZHI_LU_KUIMANG)) continue
        if (!(owner.luzhiLuDamagedIndices ?? []).includes(deadIdx)) continue
        askSkill(state, owner, LUZHI_LU_KUIMANG, '溃蟒',
            `【${getGeneralName(dead)}】死亡，你对其造成过伤害，可以摸两张牌`, {
                options: [
                    { action: 'confirm', label: '摸两张牌' },
                    { action: 'decline', label: '不发动' },
                ],
            }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【溃蟒】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LUZHI_LU_KUIMANG, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    if (!general?.alive || !hasSkill(general, LUZHI_LU_KUIMANG)) return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【溃蟒】摸${drawn.length}张牌`)
})
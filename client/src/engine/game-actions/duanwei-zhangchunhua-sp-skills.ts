/**
 * 技能实现：段煨（狼灭）、SP张春华（绝情 / 伤逝复用界张春华实现）。
 */
import {
    BasicCardName, Card, CardCategory, EquipSlot, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { askSkill, dealDamage, loseHp } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral, triggerXiaoji,
} from './base'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { drawCards } from '../deck'
import { currentRound } from './base'
import { finishTurnTail } from '../turn-finish'

export const DUANWEI_LANGMIE = 'duanwei_langmie'
export const ZHANGCHUNHUA_SP_JUEQING = 'zhangchunhua_sp_jueqing'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}
function equipCards(g: GeneralInstance): Card[] {
    return Object.values(g.equip ?? {}).filter((c): c is Card => !!c)
}
function ownAreaCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...equipCards(g)]
}
function detachOwnCard(state: GameState, owner: GeneralInstance, id: string): Card | undefined {
    const hi = owner.hand.findIndex(c => c.id === id)
    if (hi >= 0) return owner.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const eq = owner.equip[slot]
        if (eq?.id !== id) continue
        clearEquipSlot(state, owner, slot)
        triggerXiaoji(state, owner)
        return eq
    }
    return undefined
}

// ─────────────────────────────────────────────────────────────
// 段煨 · 狼灭
// ─────────────────────────────────────────────────────────────

/** 记录每名角色本回合造成的伤害总量（供狼灭②判断“造成了2点或更多伤害”） */
registerDamageAftershock('afterDamageSettled', 8, ({ state, attacker, amount }) => {
    if (!attacker || amount <= 0) return
    if (attacker.duanweiDamageTurn === state.turnSerial) {
        attacker.duanweiDamageAmount = (attacker.duanweiDamageAmount ?? 0) + amount
    } else {
        attacker.duanweiDamageTurn = state.turnSerial
        attacker.duanweiDamageAmount = amount
    }
})

/** 记录出牌阶段内使用过的牌的类型（基本 / 锦囊 / 装备） */
registerCardUsedHook((state, user, card) => {
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.generals[state.activeGeneralIndex] !== user) return
    const key = currentPhaseKey(state)
    if (user.duanweiUsedPhaseKey !== key) {
        user.duanweiUsedPhaseKey = key
        user.duanweiUsedKinds = {}
    }
    const cat = card.category === CardCategory.BASIC ? 'basic'
        : card.category === CardCategory.TRICK ? 'trick' : 'equip'
    const counts = user.duanweiUsedKinds ?? {}
    counts[cat] = (counts[cat] ?? 0) + 1
    user.duanweiUsedKinds = counts
})

/** 出牌阶段结束时（其他角色）：其此阶段使用过两张或更多同类型的牌，段煨可以摸一张牌 */
export function triggerDuanweiLangmieActionEnd(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const key = currentPhaseKey(state)
    const kinds = active.duanweiUsedPhaseKey === key ? (active.duanweiUsedKinds ?? {}) : {}
    if (!Object.values(kinds).some(n => n >= 2)) return
    for (const owner of state.generals) {
        if (!owner?.alive || owner === active || !hasSkill(owner, DUANWEI_LANGMIE)) continue
        if (owner.duanweiLangmieActionKey === key) continue
        owner.duanweiLangmieActionKey = key
        askSkill(state, owner, DUANWEI_LANGMIE, '狼灭',
            `【${getGeneralName(active)}】此阶段使用过两张或更多同类型的牌，你可以摸一张牌`, {
                options: [
                    { action: 'confirm', label: '摸一张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                duanwei_langmie_kind: 'action',
            }, true)
        addLog(state, `【${getGeneralName(owner)}】可发动【狼灭】`)
    }
}

/** 其他角色的结束阶段：其此回合造成了2点或更多伤害，段煨可弃置一张牌对其造成1点伤害 */
export function maybeDuanweiLangmieEndPhase(state: GameState, ending: GeneralInstance): boolean {
    if (!ending?.alive) return false
    const endIdx = indexOfGeneral(state, ending)
    if (ending.duanweiDamageTurn !== state.turnSerial || (ending.duanweiDamageAmount ?? 0) < 2) return false
    for (const owner of state.generals) {
        if (!owner?.alive || owner === ending || !hasSkill(owner, DUANWEI_LANGMIE)) continue
        if (owner.duanweiLangmieEndTurn === state.turnSerial) continue
        if (ownAreaCards(owner).length === 0) continue
        owner.duanweiLangmieEndTurn = state.turnSerial
        askSkill(state, owner, DUANWEI_LANGMIE, '狼灭',
            `【${getGeneralName(ending)}】此回合造成了${ending.duanweiDamageAmount}点伤害，你可以弃置一张牌对其造成1点伤害`, {
                options: [
                    { action: 'confirm', label: '弃置一张牌并对其造成1点伤害' },
                    { action: 'decline', label: '不发动' },
                ],
                duanwei_langmie_kind: 'end',
                duanwei_langmie_target: endIdx,
            }, true)
        addLog(state, `【${getGeneralName(owner)}】可发动【狼灭】`)
        return true
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DUANWEI_LANGMIE, (state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    const ctx = pendingCtx(pending)
    const kind = String(ctx.duanwei_langmie_kind ?? '')
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, DUANWEI_LANGMIE)) {
        if (kind === 'end') finishTurnTail(state)
        return
    }
    if (kind === 'action') {
        if (action !== 'confirm') return
        const drawn = drawCards(state, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【狼灭】摸${drawn.length}张牌`)
        return
    }
    if (kind === 'end') {
        const targetIdx = Number(ctx.duanwei_langmie_target ?? -1)
        const target = state.generals[targetIdx]
        if (action !== 'confirm' || !target?.alive) {
            finishTurnTail(state)
            return
        }
        const pool = ownAreaCards(general)
        if (pool.length === 0) {
            finishTurnTail(state)
            return
        }
        askPickCard(state, general, `${DUANWEI_LANGMIE}_pick`, '狼灭',
            `弃置一张牌，对【${getGeneralName(target)}】造成1点伤害`, {
                count: 1,
                minCount: 1,
                mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                extra: { allowEquip: true, duanwei_langmie_target: targetIdx },
            })
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${DUANWEI_LANGMIE}_pick`, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.duanwei_langmie_target ?? -1)
    const target = state.generals[targetIdx]
    const ids = readIds(data)
    const pool = ownAreaCards(general)
    if (ids.length !== 1 || !pool.some(c => c.id === ids[0])) return { error: '请选择一张要弃置的牌' }
    state.pendingResponseQueue.shift()
    const card = detachOwnCard(state, general, ids[0])
    if (card) {
        discardCardsOf(state, general, [card])
        addLog(state, `【${getGeneralName(general)}】【狼灭】弃置${cardFullName(card)}`)
    }
    if (target?.alive) {
        addLog(state, `【${getGeneralName(general)}】【狼灭】对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, general, target, 1)
    }
    if (state.pendingResponseQueue.length === 0) finishTurnTail(state)
})

// ─────────────────────────────────────────────────────────────
// SP张春华 · 绝情
// ─────────────────────────────────────────────────────────────

/** 锁定态：即将造成的伤害视为失去体力（在其它伤害结算前处理） */
registerDamagePreventHook('lixun', 1, (ctx) => {
    const { state, attacker, target, amount, opts } = ctx
    if (amount <= 0 || !attacker || !attacker.alive || !target) return false
    if (!hasSkill(attacker, ZHANGCHUNHUA_SP_JUEQING)) return false
    if (attacker.zhangchunhuaSpJueqingMode !== 'locked') return false
    if (opts?.skipZhangchunhuaSpJueqingLocked) return false
    addLog(state, `【${getGeneralName(attacker)}】【绝情】将即将造成的${amount}点伤害视为失去${amount}点体力`)
    ctx.loseHp(state, target, amount)
    return true
})

/** 普通态：造成伤害时可以失去等量体力，令此伤害值翻倍 */
registerDamagePreventHook('lixun', 10, (ctx) => {
    const { state, attacker, target, amount, opts } = ctx
    if (opts?.skipZhangchunhuaSpJueqing || amount <= 0) return false
    if (!attacker || !attacker.alive || attacker === target) return false
    if (!hasSkill(attacker, ZHANGCHUNHUA_SP_JUEQING)) return false
    if (attacker.zhangchunhuaSpJueqingMode === 'locked') return false
    if (attacker.zhangchunhuaSpJueqingActive) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: ZHANGCHUNHUA_SP_JUEQING,
            skillName: '绝情',
            description: `失去${amount}点体力，令此伤害值翻倍（改为${amount * 2}点）；伤害结算完毕后，“绝情”改为锁定技`,
            options: [
                { action: 'confirm', label: `失去${amount}点体力，令伤害翻倍` },
                { action: 'decline', label: '不发动' },
            ],
            zhangchunhua_sp_jueqing_target: state.generals.indexOf(target),
            zhangchunhua_sp_jueqing_amount: amount,
            zhangchunhua_sp_jueqing_resumeOpts: ctx.resume({ skipZhangchunhuaSpJueqing: true }),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【绝情】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGCHUNHUA_SP_JUEQING, (state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, ZHANGCHUNHUA_SP_JUEQING)) return
    if (general.zhangchunhuaSpJueqingMode === 'locked') return
    const targetIdx = Number(ctx.zhangchunhua_sp_jueqing_target ?? -1)
    const target = state.generals[targetIdx]
    const amount = Number(ctx.zhangchunhua_sp_jueqing_amount ?? 1)
    const resumeOpts = ctx.zhangchunhua_sp_jueqing_resumeOpts as Record<string, unknown> | undefined
    if (!target?.alive) return
    if (action !== 'confirm') {
        dealDamage(state, general, target, amount, undefined, resumeOpts as never)
        return
    }
    loseHp(state, general, amount)
    general.zhangchunhuaSpJueqingActive = true
    addLog(state, `【${getGeneralName(general)}】【绝情】失去${amount}点体力，令对【${getGeneralName(target)}】的伤害翻倍为${amount * 2}点`)
    dealDamage(state, general, target, amount * 2, undefined, resumeOpts as never)
})

registerDamageAftershock('afterDamageSettled', 36, ({ state, attacker }) => {
    if (!attacker?.alive) return
    if (!attacker.zhangchunhuaSpJueqingActive) return
    attacker.zhangchunhuaSpJueqingActive = false
    if (!hasSkill(attacker, ZHANGCHUNHUA_SP_JUEQING)) return
    attacker.zhangchunhuaSpJueqingMode = 'locked'
    addLog(state, `【${getGeneralName(attacker)}】【绝情】伤害结算完毕，改为锁定技：即将造成的伤害视为失去体力`)
})
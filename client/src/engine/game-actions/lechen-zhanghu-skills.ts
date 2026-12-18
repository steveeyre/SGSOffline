/**
 * 乱斗池第三十九批（2026-12-17）：乐綝 / 张虎。
 *
 * 文本（generals.ts 为权威）：
 *   乐綝·破锐：每轮限一次，其他角色的结束阶段，你可以弃置一张牌并选择本回合失去过牌的
 *     另一名其他角色，视为对其使用X+1张【杀】，然后你交给其X张手牌（X为其本回合失去的
 *     牌数且至多为5，不足则全给）。
 *   乐綝·共护：锁定技，①你的回合外，当你于一回合内失去第二张基本牌后，“破锐”改为
 *     “每轮限两次”；②你的回合外，当你于一回合内造成或受到第2点伤害后，你删去“破锐”
 *     中“然后你交给其X张手牌”的描述。当以上两个效果均被触发后，你接下来使用红色基本牌
 *     不能被响应、使用红色普通锦囊牌可以额外指定一个目标。
 *   张虎·摧坚：出牌阶段限一次，你可以选择一名有手牌的角色，若其手牌中有【闪】，其将
 *     所有【闪】和防具牌交给你，然后你交给其等量的牌。
 *   张虎·同援：锁定技，①当你使用红色锦囊牌后，“摧坚”增加描述“若其没有【闪】，你摸
 *     两张牌”；②当你使用或打出红色基本牌后，你删去“摧坚”中“然后你交给其等量的牌”
 *     的描述。当以上两个效果均被触发后，你接下来使用红色普通锦囊牌不能被响应、使用
 *     红色基本牌可以额外指定一个目标。
 *
 * 口径：
 * - 破锐的“另一名其他角色”排除乐綝与当前结束阶段角色；X取该角色本回合 cardLossCount
 *   （上限5），X+1张【杀】逐张视为使用（无距离、不计次数），全部结算后再交X张手牌
 *   （不足则全给）。
 * - 共护两个效果均为永久触发；①统计回合外累计失去的基本牌张数，②统计回合外累计
 *   造成或受到的伤害点数（同一角色自伤只记一次）。
 * - 摧坚的“防具牌”包含目标手牌与装备区的防具牌；目标没有【闪】时默认无事发生，
 *   同援①触发后改为摸两张牌；同援②触发后不再回给等量手牌。
 * - 同援①的“红色锦囊牌”按红色锦囊牌（含延时锦囊）计；最终增益的额外目标只对
 *   红色普通锦囊生效。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    GameState,
    GeneralInstance,
    PendingResponse,
    ResponseType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerAutoExecute } from './auto-execute'
import { registerCardUsedHook, registerCardPlayedHook, registerSlashSettledHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerGeneralTriggerHook } from './general-trigger-hooks'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot,
    currentPhaseKey,
    currentRound,
    detachCardFromHandOrEquip,
    discardCardsOf,
    hasSkill,
    indexOfGeneral,
    triggerXiaoji,
} from './base'
import { kongchengBlocksTarget } from '../target-predicates'
import {
    LECHEN_GONGHU,
    LECHEN_PORUI,
    ZHANGHU_CUIJIAN,
    ZHANGHU_TONGYUAN,
    isRedCard,
    lechenGonghuEmpowered,
    zhanghuTongyuanEmpowered,
} from './lechen-zhanghu-state'

export {
    LECHEN_GONGHU,
    LECHEN_PORUI,
    ZHANGHU_CUIJIAN,
    ZHANGHU_TONGYUAN,
    lechenGonghuEmpowered,
    zhanghuTongyuanEmpowered,
}

export interface LechenZhanghuSkillDeps {
    handleTrickCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: {
            noRange?: boolean
            unavoidable?: boolean
            label?: string
            nature?: 'normal' | 'fire' | 'thunder'
            liushi?: boolean
            ignoreArmor?: boolean
            noLimit?: boolean
            requiredDodges?: number
            suit?: CardSuit
            onCreated?: (card: Card) => void
        },
    ) => { error: string } | void
}

let deps: LechenZhanghuSkillDeps

export function initLechenZhanghuSkills(d: LechenZhanghuSkillDeps): void {
    deps = d
}

type CardMark = {
    lechenPorui?: {
        ownerIndex: number
        targetIndex: number
        remaining: number
        giveCount: number
    }
    lechenPoruiDone?: boolean
}

const ASK_PORUI_TARGET = 'lechen_porui_target'
const ASK_PORUI_GIVE = 'lechen_porui_give'
const ASK_PORUI_COST = 'lechen_porui_cost'
const ASK_CUIJIAN_TARGET = 'zhanghu_cuijian_target'
const ASK_CUIJIAN_GIVE = 'zhanghu_cuijian_give'
const ASK_LECHEN_EXTRA = 'lechen_empower_extra'
const AUTO_LECHEN_EXTRA_RESOLVE = 'lechen_empower_extra_resolve'

function isDodgeCard(c: Card): boolean {
    return String(c.name) === String(BasicCardName.DODGE)
}

function isArmorCard(c: Card): boolean {
    return c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.ARMOR
}

function handAndEquipCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

function pickIds(data: { cardIds?: string[]; cardId?: string }): string[] {
    if (Array.isArray(data.cardIds) && data.cardIds.length > 0) return data.cardIds
    return data.cardId && data.cardId !== 'decline' ? [data.cardId] : []
}

function finishLechenEmpowerLog(state: GameState, g: GeneralInstance): void {
    if (!g.alive || g.lechenGonghuEmpoweredLogged) return
    if (!lechenGonghuEmpowered(g)) return
    g.lechenGonghuEmpoweredLogged = true
    addLog(state, `【${getGeneralName(g)}】【共护】两个效果均已触发：接下来使用红色基本牌不能被响应、使用红色普通锦囊牌可以额外指定一个目标`)
}

// ── 乐綝 · 破锐：其他角色的结束阶段询问 ────────────────────────────

/** 其他角色的结束阶段：对每名存活且可发动的乐綝询问是否发动【破锐】 */
export function maybeLechenPoruiEnd(state: GameState, ended: GeneralInstance): void {
    const turn = state.turnSerial ?? 0
    const round = currentRound(state)
    for (const g of state.generals) {
        if (!g.alive || g === ended || !hasSkill(g, LECHEN_PORUI)) continue
        if (g.lechenPoruiAskedTurn === turn) continue
        const used = g.lechenPoruiRound === round ? (g.lechenPoruiCount ?? 0) : 0
        const limit = g.lechenGonghuBasicDone ? 2 : 1
        if (used >= limit) continue
        if (handAndEquipCards(g).length === 0) continue
        const selfIdx = indexOfGeneral(state, g)
        const endedIdx = indexOfGeneral(state, ended)
        const cands = state.generals
            .map((x, i) => ({ x, i }))
            .filter(({ x, i }) => x.alive && i !== selfIdx && i !== endedIdx
                && x.cardLossTurn === turn && (x.cardLossCount ?? 0) > 0)
            .map(({ i }) => i)
        if (cands.length === 0) continue
        g.lechenPoruiAskedTurn = turn
        askSkill(state, g, LECHEN_PORUI, '破锐',
            '弃置一张牌，选择本回合失去过牌的另一名其他角色，视为对其使用X+1张【杀】，然后交给其X张手牌（X至多为5）',
            { lechen_porui_candidates: cands }, false)
        addLog(state, `【${getGeneralName(g)}】可发动【破锐】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LECHEN_PORUI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline' || !general.alive) return
    const ctx = pending.context as Record<string, any>
    const turn = state.turnSerial ?? 0
    const round = currentRound(state)
    const used = general.lechenPoruiRound === round ? (general.lechenPoruiCount ?? 0) : 0
    const limit = general.lechenGonghuBasicDone ? 2 : 1
    if (used >= limit) return
    const pool = handAndEquipCards(general).map(c => c.id)
    if (pool.length === 0) return
    const cands = (ctx.lechen_porui_candidates as number[] | undefined) ?? []
    askPickCard(state, general, ASK_PORUI_COST, '破锐', '弃置一张牌以发动【破锐】', {
        count: 1, mode: 'discard', candidateCardIds: pool,
        extra: { allowEquip: true, exactCount: true, lechen_porui_candidates: cands, lechen_porui_turn: turn },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_PORUI_COST, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const ids = pickIds(data)
    if (ids.length !== 1) return { error: '请弃置一张牌' }
    const card = handAndEquipCards(general).find(c => c.id === ids[0])
    if (!card) return { error: '你没有这张牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const detached = detachCardFromHandOrEquip(state, general, card.id)
    if ('error' in detached) return { error: detached.error }
    discardCardsOf(state, general, [detached])
    const round = currentRound(state)
    if (general.lechenPoruiRound !== round) {
        general.lechenPoruiRound = round
        general.lechenPoruiCount = 0
    }
    general.lechenPoruiCount = (general.lechenPoruiCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【破锐】弃置${cardFullName(detached)}`)

    const turn = state.turnSerial ?? 0
    const selfIdx = indexOfGeneral(state, general)
    const activeIdx = state.activeGeneralIndex
    const cands = ((ctx.lechen_porui_candidates as number[] | undefined) ?? [])
        .filter(i => i !== selfIdx && i !== activeIdx
            && state.generals[i]?.alive
            && state.generals[i].cardLossTurn === turn
            && (state.generals[i].cardLossCount ?? 0) > 0)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: ASK_PORUI_TARGET, skillName: '破锐',
            description: '选择本回合失去过牌的另一名其他角色',
            candidateIndices: cands,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_PORUI_TARGET, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? data.targetIndex
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive) {
        return { error: '请选择一名合法的目标' }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const target = state.generals[idx]
    const turn = state.turnSerial ?? 0
    const x = Math.min(5, target.cardLossTurn === turn ? (target.cardLossCount ?? 0) : 0)
    if (x <= 0) return
    const ownerIndex = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【破锐】选择【${getGeneralName(target)}】视为对其使用${x + 1}张【杀】`)
    const res = deps.useVirtualSlash(state, general, idx, {
        noRange: true, noLimit: true, label: '【破锐】',
        onCreated: (vc) => {
            ;(vc as unknown as CardMark).lechenPorui = {
                ownerIndex, targetIndex: idx, remaining: x, giveCount: x,
            }
        },
    })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【破锐】${res.error}`)
}) as ResponseHandler)

function continueLechenPoruiAfterSlash(state: GameState, card: Card): void {
    const mark = card as unknown as CardMark
    const info = mark.lechenPorui
    if (!info || mark.lechenPoruiDone) return
    mark.lechenPoruiDone = true
    const owner = state.generals[info.ownerIndex]
    const target = state.generals[info.targetIndex]
    if (!owner?.alive || !target?.alive) return
    if (info.remaining > 0) {
        const nextRemaining = info.remaining - 1
        const res = deps.useVirtualSlash(state, owner, info.targetIndex, {
            noRange: true, noLimit: true, label: '【破锐】',
            onCreated: (vc) => {
                ;(vc as unknown as CardMark).lechenPorui = {
                    ownerIndex: info.ownerIndex,
                    targetIndex: info.targetIndex,
                    remaining: nextRemaining,
                    giveCount: info.giveCount,
                }
            },
        })
        if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【破锐】${res.error}`)
        return
    }
    // 全部【杀】结算完：然后你交给其X张手牌（不足则全给；共护②触发后删去此描述）
    if (owner.lechenGonghuDamageDone) {
        addLog(state, `【${getGeneralName(owner)}】【共护】已删去交牌描述，不再交给【${getGeneralName(target)}】手牌`)
        return
    }
    const give = Math.min(info.giveCount, owner.hand.length)
    if (give <= 0) return
    askPickCard(state, owner, ASK_PORUI_GIVE, '破锐',
        `交给【${getGeneralName(target)}】${give}张手牌`, {
            count: give, mode: 'give', candidateCardIds: owner.hand.map(c => c.id),
            extra: { lechen_give_target: info.targetIndex, lechen_give_count: give, exactCount: true },
            immediate: true,
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_PORUI_GIVE, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const targetIdx = Number(ctx.lechen_give_target ?? -1)
    const target = state.generals[targetIdx]
    const expected = Number(ctx.lechen_give_count ?? 0)
    const ids = [...new Set(pickIds(data))]
    if (ids.length !== expected) return { error: `请选择${expected}张手牌` }
    if (ids.some(id => !general.hand.some(c => c.id === id))) return { error: '只能交出手牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive || !target?.alive) return
    const moved: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) continue
        target.hand.push(detached)
        moved.push(detached)
    }
    if (moved.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【破锐】交给【${getGeneralName(target)}】${moved.length}张手牌（${moved.map(c => cardFullName(c)).join('、')}）`)
    }
}) as ResponseHandler)

// ── 乐綝 · 共护：基本牌失去 / 伤害点数累计 ─────────────────────────

function noteLechenBasicLoss(state: GameState, g: GeneralInstance, count: number): void {
    if (count <= 0 || !g.alive || !hasSkill(g, LECHEN_GONGHU)) return
    const idx = indexOfGeneral(state, g)
    if (state.activeGeneralIndex === idx) return
    const turn = state.turnSerial ?? 0
    if (g.lechenGonghuBasicTurn !== turn) {
        g.lechenGonghuBasicTurn = turn
        g.lechenGonghuBasicCount = 0
    }
    const before = g.lechenGonghuBasicCount ?? 0
    const after = before + count
    g.lechenGonghuBasicCount = after
    if (!g.lechenGonghuBasicDone && before < 2 && after >= 2) {
        g.lechenGonghuBasicDone = true
        addLog(state, `【${getGeneralName(g)}】【共护】于回合外一回合内失去第二张基本牌：“破锐”改为每轮限两次`)
        finishLechenEmpowerLog(state, g)
    }
}

registerGeneralTriggerHook((state) => {
    for (const g of state.generals) {
        const pending = g.lechenBasicLossPending
        if (!pending) continue
        g.lechenBasicLossPending = undefined
        noteLechenBasicLoss(state, g, pending)
    }
})

registerDamageAftershock('afterDamageSettled', 95, ({ state, attacker, target, amount }) => {
    if (!amount || amount <= 0) return
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, LECHEN_GONGHU)) continue
        const idx = indexOfGeneral(state, g)
        if (state.activeGeneralIndex === idx) continue
        if (attacker !== g && target !== g) continue
        const turn = state.turnSerial ?? 0
        if (g.lechenGonghuDamageTurn !== turn) {
            g.lechenGonghuDamageTurn = turn
            g.lechenGonghuDamageCount = 0
        }
        const before = g.lechenGonghuDamageCount ?? 0
        const after = before + amount
        g.lechenGonghuDamageCount = after
        if (!g.lechenGonghuDamageDone && before < 2 && after >= 2) {
            g.lechenGonghuDamageDone = true
            addLog(state, `【${getGeneralName(g)}】【共护】于回合外一回合内造成或受到第2点伤害：删去“破锐”中“然后你交给其X张手牌”`)
            finishLechenEmpowerLog(state, g)
        }
    }
})

// ── 张虎 · 摧坚（出牌阶段限一次的主动技） ───────────────────────────

registerSkillHandler(ZHANGHU_CUIJIAN, (state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, ZHANGHU_CUIJIAN)) return { error: '你没有【摧坚】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动【摧坚】' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在你的回合发动【摧坚】' }
    const phaseKey = currentPhaseKey(state)
    if (general.zhanghuCuijianPhaseKey === phaseKey) return { error: '本阶段已发动过【摧坚】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有有手牌的角色' }
    general.zhanghuCuijianPhaseKey = phaseKey
    askChooseTarget(state, general, ASK_CUIJIAN_TARGET, '摧坚',
        '选择一名有手牌的角色：若其手牌中有【闪】，其将所有【闪】和防具牌交给你，然后你交给其等量的牌', cands)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CUIJIAN_TARGET, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? data.targetIndex
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive) {
        return { error: '请选择一名有手牌的角色' }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const target = state.generals[idx]
    const hasDodge = target.hand.some(isDodgeCard)
    if (!hasDodge) {
        if (general.zhanghuTongyuanTrickDone) {
            const drawn = drawForGeneral(state, general, 2)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【摧坚】选择的【${getGeneralName(target)}】没有【闪】，摸${drawn.length}张牌`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【摧坚】选择的【${getGeneralName(target)}】手牌中没有【闪】，无事发生`)
        }
        return
    }
    if (target === general) {
        addLog(state, `【${getGeneralName(general)}】【摧坚】选择自己：交给自己等量的牌，牌不变化`)
        return
    }
    const take = [
        ...target.hand.filter(c => isDodgeCard(c) || isArmorCard(c)),
    ]
    const equippedArmor = target.equip[EquipSlot.ARMOR]
    if (equippedArmor) take.push(equippedArmor)
    const moved: Card[] = []
    for (const c of take) {
        const detached = detachCardFromHandOrEquip(state, target, c.id)
        if ('error' in detached) continue
        general.hand.push(detached)
        moved.push(detached)
    }
    if (moved.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【摧坚】获得【${getGeneralName(target)}】的${moved.map(c => cardFullName(c)).join('、')}`)
    if (general.zhanghuTongyuanBasicDone) {
        addLog(state, `【${getGeneralName(general)}】【同援】已删去“然后你交给其等量的牌”`)
        return
    }
    const give = Math.min(moved.length, general.hand.length)
    if (give <= 0) return
    askPickCard(state, general, ASK_CUIJIAN_GIVE, '摧坚',
        `交给【${getGeneralName(target)}】${give}张牌`, {
            count: give, mode: 'give', candidateCardIds: general.hand.map(c => c.id),
            extra: { zhanghu_give_target: idx, zhanghu_give_count: give, exactCount: true },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_CUIJIAN_GIVE, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const targetIdx = Number(ctx.zhanghu_give_target ?? -1)
    const target = state.generals[targetIdx]
    const expected = Number(ctx.zhanghu_give_count ?? 0)
    const ids = [...new Set(pickIds(data))]
    if (ids.length !== expected) return { error: `请选择${expected}张牌` }
    if (ids.some(id => !general.hand.some(c => c.id === id))) return { error: '只能交出手牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive || !target?.alive) return
    const moved: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) continue
        target.hand.push(detached)
        moved.push(detached)
    }
    if (moved.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【摧坚】交给【${getGeneralName(target)}】${moved.length}张牌（${moved.map(c => cardFullName(c)).join('、')}）`)
    }
}) as ResponseHandler)

// ── 张虎 · 同援：使用/打出红牌记录与最终增益 ───────────────────────

function logZhanghuEmpowerOnce(state: GameState, g: GeneralInstance): void {
    if (!g.alive || g.zhanghuTongyuanEmpoweredLogged) return
    if (!zhanghuTongyuanEmpowered(g)) return
    g.zhanghuTongyuanEmpoweredLogged = true
    addLog(state, `【${getGeneralName(g)}】【同援】两个效果均已触发：接下来使用红色普通锦囊牌不能被响应、使用红色基本牌可以额外指定一个目标`)
}

registerSlashSettledHook((state, card) => {
    // 破锐：上一张视为【杀】结算完毕后继续下一张，或进入交牌
    const mark = card as unknown as CardMark
    if (mark.lechenPorui) continueLechenPoruiAfterSlash(state, card)
})

registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, ZHANGHU_TONGYUAN) || !isRedCard(card)) return
    if (card.category === CardCategory.TRICK && !user.zhanghuTongyuanTrickDone) {
        user.zhanghuTongyuanTrickDone = true
        addLog(state, `【${getGeneralName(user)}】【同援】使用红色锦囊牌：“摧坚”增加描述“若其没有【闪】，你摸两张牌”`)
        logZhanghuEmpowerOnce(state, user)
    } else if (card.category === CardCategory.BASIC && !user.zhanghuTongyuanBasicDone) {
        user.zhanghuTongyuanBasicDone = true
        addLog(state, `【${getGeneralName(user)}】【同援】使用红色基本牌：删去“摧坚”中“然后你交给其等量的牌”`)
        logZhanghuEmpowerOnce(state, user)
    }
})

registerCardPlayedHook((general, card) => {
    if (!hasSkill(general, ZHANGHU_TONGYUAN)) return
    if (card.category !== CardCategory.BASIC || !isRedCard(card)) return
    if (general.zhanghuTongyuanBasicDone) return
    general.zhanghuTongyuanBasicDone = true
})

// ── 最终增益其一：乐綝红普通锦囊可额外指定一个目标 ─────────────────

const LECHEN_EXTRA_TARGET_NAMES = new Set<string>([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.NEAR_FAR, TrickCardName.BINGLIN,
    TrickCardName.CHUYI, TrickCardName.SHUIYAN, TrickCardName.CHENHUO,
    TrickCardName.TUIXIN,
])

function lechenExtraTrickCandidates(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): number[] {
    const casterIdx = indexOfGeneral(state, caster)
    const base = new Set(targets.map(t => indexOfGeneral(state, t)))
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => {
            if (!g.alive || i === casterIdx || base.has(i)) return false
            switch (String(card.name)) {
                case TrickCardName.DUEL:
                    return !kongchengBlocksTarget(g)
                case TrickCardName.FIRE_ATTACK:
                case TrickCardName.CHENHUO:
                    return g.hand.length > 0
                case TrickCardName.SHUIYAN:
                    return Object.values(g.equip).some(Boolean)
                case TrickCardName.STEAL:
                case TrickCardName.TUIXIN:
                    return getAttackRange(caster, g, state.generals).distance <= 1
                default:
                    return true
            }
        })
        .map(({ i }) => i)
}

/**
 * 共护最终增益：使用红色普通锦囊时，可额外指定一名目标。
 * 返回 true 表示已挂起询问，本次结算等玩家选完（或放弃）后再继续。
 */
export function maybeLechenEmpowerExtraTrick(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (!caster.alive || !hasSkill(caster, LECHEN_GONGHU)) return false
    if (!lechenGonghuEmpowered(caster)) return false
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return false
    if (!isRedCard(card)) return false
    if (extra?.__lechenExtra || extra?.__lechenExtraResolve) return false
    if (!LECHEN_EXTRA_TARGET_NAMES.has(String(card.name))) return false
    if (targets.length !== 1 || targets[0] === caster) return false
    const cands = lechenExtraTrickCandidates(state, caster, card, targets)
    if (cands.length === 0) return false
    const casterIdx = indexOfGeneral(state, caster)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: casterIdx,
        context: {
            skillId: ASK_LECHEN_EXTRA, skillName: '共护',
            description: '可以为此红色普通锦囊额外指定一名目标',
            candidateIndices: cands,
            lechen_extra_cardId: card.id,
            lechen_extra_casterIndex: casterIdx,
            lechen_extra_baseTargets: targets.map(t => indexOfGeneral(state, t)),
            lechen_extra_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(caster)}】【共护】可为此红色普通锦囊额外指定一名目标`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_LECHEN_EXTRA, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    const caster = state.generals[Number(ctx.lechen_extra_casterIndex ?? -1)]
    if (!caster?.alive) return
    const cardId = String(ctx.lechen_extra_cardId ?? '')
    const cardIdx = caster.hand.findIndex(c => c.id === cardId)
    if (cardIdx < 0) return
    const card = caster.hand[cardIdx]
    const baseIndices = ((ctx.lechen_extra_baseTargets as number[] | undefined) ?? [])
    const baseTargets = baseIndices.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    const decline = String(data.action ?? '') === 'decline'
    const chosenIdx = decline ? undefined : ((data.targetIndices ?? [])[0] ?? data.targetIndex)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const chosen = chosenIdx !== undefined && cands.includes(chosenIdx) && state.generals[chosenIdx]?.alive
        ? state.generals[chosenIdx] : undefined
    const resumeExtra = { ...((ctx.lechen_extra_extra as Record<string, unknown>) ?? {}), __lechenExtra: true }
    if (chosen) {
        addLog(state, `【${getGeneralName(caster)}】【共护】令此锦囊对【${getGeneralName(chosen)}】也生效`)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(chosen),
            context: {
                autoExecute: true,
                skillId: AUTO_LECHEN_EXTRA_RESOLVE,
                lechen_extra_casterIndex: ctx.lechen_extra_casterIndex,
                lechen_extra_targetIndex: state.generals.indexOf(chosen),
                lechen_extra_cardId: cardId,
                lechen_extra_extra: ctx.lechen_extra_extra ?? {},
            },
        })
    }
    const outcome = deps.handleTrickCard(state, caster, card, cardIdx, baseTargets, resumeExtra)
    if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(caster)}】【共护】${outcome.error}`)
}) as ResponseHandler)

registerAutoExecute(AUTO_LECHEN_EXTRA_RESOLVE, (state, _general, _pending, rawCtx) => {
    const ctx = rawCtx as Record<string, any>
    const caster = state.generals[Number(ctx.lechen_extra_casterIndex ?? -1)]
    const target = state.generals[Number(ctx.lechen_extra_targetIndex ?? -1)]
    if (!caster?.alive || !target?.alive) return
    const cardId = String(ctx.lechen_extra_cardId ?? '')
    const card = state.discard.find(c => c.id === cardId) ?? caster.hand.find(c => c.id === cardId)
    if (!card) return
    const outcome = deps.handleTrickCard(state, caster, card, -1, [target], {
        ...((ctx.lechen_extra_extra as Record<string, unknown>) ?? {}),
        __lechenExtra: true,
        __lechenExtraResolve: true,
        __sheyanSecond: true,
        __sheyanAdded: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【${getGeneralName(caster)}】【共护】${outcome.error}`)
})

// 保留导出防止未使用告警（帮助测试直接调用）
export const LECHEN_ZHANGHU_SKILL_IDS = [
    LECHEN_PORUI, LECHEN_GONGHU, ZHANGHU_CUIJIAN, ZHANGHU_TONGYUAN,
] as const
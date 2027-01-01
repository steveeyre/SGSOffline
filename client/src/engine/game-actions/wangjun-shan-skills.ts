/**
 * 闪王濬：乘流 / 舰楼。
 *
 * 乘流——准备阶段：对一名装备区内牌数小于你的角色造成 1 点伤害或视为对其使用火【杀】，
 *   然后可以弃置装备区内的一张牌，对一名本回合未以此法选择过的角色重复此流程。
 *   循环三段询问：选目标 → 选方式（伤害 / 火杀）→ 是否弃装备，弃完再回到选目标。
 *
 * 舰楼——①当你使用装备牌时，你可以摸一张牌；
 *   ②每回合每个副类别限一次，当一张装备牌进入弃牌堆时，你可以获得之；
 *   若不为本回合第一次，你弃置一张牌；然后若此牌对应的装备栏中没有牌，你使用之。
 *   ②用「进入弃牌堆当刻」的即时钩子结算：装备牌一进入弃牌堆就询问，
 *   副类别按装备槽位（武器/防具/+1马/-1马）区分；不再等出牌阶段/回合结束懒扫描。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    clearCentralMark, clearEquipSlot, currentPhaseKey, discardCardsOf, getCentralCards, hasSkill, indexOfGeneral, equipCountOf
} from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { engineDeps } from './generals-shared'
import { registerCardEnterDiscardFlushHook, registerCardEnterDiscardHook } from './card-loss-hooks'

export const CHENGLIU = 'wangjun_shan_chengliu'
export const JIANLOU = 'wangjun_shan_jianlou'

/** 是否装备牌：转化牌可能改写 category/name，需同时认原类别、原牌名与装备槽 */
function isEquipCard(card: Card): boolean {
    return card.category === CardCategory.EQUIPMENT
        || card.originalCategory === CardCategory.EQUIPMENT
        || !!card.equipSlot
}

/** 装备牌的副类别（按槽位） */
function equipSlotOf(card: Card): string | undefined {
    if (card.equipSlot) return String(card.equipSlot)
    const name = String(card.originalName ?? card.name)
    if (name.includes('马')) return name.includes('+') || name.includes('＋') ? 'plus_horse' : 'minus_horse'
    if (['八卦阵', '仁王盾', '藤甲', '白银狮子', '护心镜', '明光铠'].includes(name)) return 'armor'
    return 'weapon'
}

// ── 乘流 ────────────────────────────────────────────────────

/** 本回合尚未被乘流选择过的合法目标 */
function chengliuCandidates(state: GameState, general: GeneralInstance): number[] {
    const chosen = general.chengliuChosen ?? []
    const selfEquip = equipCountOf(general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && g !== general && !chosen.includes(i) && equipCountOf(g) < selfEquip)
        .map(({ i }) => i)
}

registerSkillHandler(CHENGLIU, ((state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, CHENGLIU)) return { error: '你没有【乘流】' }
    if (state.turnPhase !== TurnPhase.TURN_START) return { error: '只能在准备阶段发动【乘流】' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在你的回合发动【乘流】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    if (general.chengliuTurn === state.turnSerial) return { error: '本回合已发动过【乘流】' }
    const cands = chengliuCandidates(state, general)
    if (cands.length === 0) return { error: '没有装备区内牌数少于你的角色' }
    beginChengliu(state, general, cands)
}) as any)

/** 乘流第一段：记录本回合已发动，问第一名目标（准备阶段询问与主动发动共用） */
export function beginChengliu(state: GameState, general: GeneralInstance, cands?: number[]): void {
    const list = cands ?? chengliuCandidates(state, general)
    if (list.length === 0) return
    general.chengliuTurn = state.turnSerial
    general.chengliuChosen = []
    askChooseTarget(state, general, `${CHENGLIU}_target`, '乘流',
        '选择一名装备区内牌数少于你的角色：造成1点伤害或视为对其使用火【杀】', list)
}

/** 准备阶段的自动询问（turn-start-phase 调用）：有合法目标就问一次是否发动 */
export function maybeChengliuTurnStartAsk(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, CHENGLIU)) return false
    if (general.chengliuTurn === state.turnSerial) return false
    if (state.pendingResponseQueue.length > 0) return false
    const cands = chengliuCandidates(state, general)
    if (cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${CHENGLIU}_ask`,
            skillName: '乘流',
            description: '准备阶段：对一名装备区内牌数少于你的角色造成1点伤害或视为使用火【杀】',
            options: [
                { action: 'accept', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            // 给 AI 侧判「值不值得发」用：自己是第几个、这次能打谁
            wangjun_shan_chengliu_self: indexOfGeneral(state, general),
            wangjun_shan_chengliu_cands: cands,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${CHENGLIU}_ask`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'accept') return
    beginChengliu(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${CHENGLIU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGLIU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    general.chengliuTargetIndex = idx
    general.chengliuPending = true
    askSkill(state, general, `${CHENGLIU}_mode`, '乘流',
        `对【${getGeneralName(target)}】造成1点伤害，或视为对其使用火【杀】`,
        {
            options: [
                { action: 'damage', label: '造成1点伤害' },
                { action: 'fire_slash', label: '视为使用火【杀】' },
            ],
            wangjun_shan_chengliu_target: idx,
        }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${CHENGLIU}_mode`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGLIU)
    state.pendingResponseQueue.shift()
    const idx = Number(ctx.wangjun_shan_chengliu_target ?? -1)
    const target = state.generals[idx]
    if (!general.alive || !target?.alive) return
    const action = String(data.action ?? '')
    if (action === 'damage') {
        addLog(state, `【${getGeneralName(general)}】【乘流】对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, general, target, 1)
    } else if (action === 'fire_slash') {
        addLog(state, `【${getGeneralName(general)}】【乘流】视为对【${getGeneralName(target)}】使用火【杀】`)
        // 原文「视为对其使用火【杀】」，点名目标 ⇒ 无距离、不计次数
        const res = engineDeps().useVirtualSlash(state, general, idx, {
            nature: 'fire', label: '乘流', noRange: true, noLimit: true,
        })
        if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【乘流】${res.error}`)
    } else {
        return
    }
    general.chengliuChosen = [...(general.chengliuChosen ?? []), idx]
    general.chengliuPending = false
    // 然后可以弃置装备区内的一张牌，再换目标重复
    const equips = Object.values(general.equip).filter((c): c is Card => !!c)
    if (equips.length === 0) {
        continueChengliu(state, general)
        return
    }
    askSkill(state, general, `${CHENGLIU}_discardAsk`, '乘流',
        '可以弃置装备区内的一张牌，然后对一名本回合未以此法选择过的角色重复此流程',
        {
            options: [
                { action: 'yes', label: '弃置一张装备牌并继续' },
                { action: 'no', label: '结束' },
            ],
            // 继续这一段要弃掉一张装备（永久的栏位），AI 判断代价时需要知道自己是谁、还能打谁
            wangjun_shan_chengliu_self: indexOfGeneral(state, general),
            wangjun_shan_chengliu_remaining: chengliuCandidates(state, general),
        }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${CHENGLIU}_discardAsk`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yes') return
    const equips = Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id)
    if (equips.length === 0) return
    askPickCard(state, general, `${CHENGLIU}_discardCard`, '乘流', '选择一张装备牌弃置', {
        count: 1,
        mode: 'discard',
        candidateCardIds: equips,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${CHENGLIU}_discardCard`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张装备牌' }
    const slot = (Object.keys(general.equip) as Array<keyof typeof general.equip>)
        .find((k) => general.equip[k]?.id === ids[0])
    if (!slot) return { error: '装备区里没有这张牌' }
    state.pendingResponseQueue.shift()
    const card = general.equip[slot]
    if (card) {
        clearEquipSlot(state, general, slot)
        addLog(state, `【${getGeneralName(general)}】【乘流】弃置装备牌${cardFullName(card)}`)
    }
    continueChengliu(state, general)
}) as ResponseHandler)

/** 弃完装备后：还有合法目标就回到选目标，否则结束 */
function continueChengliu(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const cands = chengliuCandidates(state, general)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【乘流】没有可以继续选择的角色，流程结束`)
        return
    }
    askChooseTarget(state, general, `${CHENGLIU}_target`, '乘流',
        '选择一名装备区内牌数少于你的角色，重复此流程', cands)
}

// ── 舰楼 ────────────────────────────────────────────────────

/** ①使用装备牌时，可以先确认是否摸一张牌（人工确认窗口） */
export const JIANLOU_EQUIP_ASK = 'wangjun_shan_jianlou_equip_confirm'

export function maybeJianlouEquipUse(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, JIANLOU)) return
    if (!state.generals.includes(general)) return
    askSkill(state, general, JIANLOU_EQUIP_ASK, '舰楼', '是否发动【舰楼】摸一张牌？', {
        options: [
            { action: 'confirm', label: '摸一张牌' },
            { action: 'decline', label: '不发动' },
        ],
    }, true)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIANLOU_EQUIP_ASK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'confirm' && general?.alive && hasSkill(general, JIANLOU)) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【舰楼】使用装备牌，摸${drawn.length}张牌`)
    }
    maybeJianlouGain(state)
}) as ResponseHandler)

const JIANLOU_GAIN_ASK = 'wangjun_shan_jianlou_gain_confirm'
const JIANLOU_GAIN_DISCARD = 'wangjun_shan_jianlou_discard'

/**
 * ②装备牌进入弃牌堆时立即询问：每个副类别限一次，可确认获得之。
 * 每次只向技能拥有者发一个「是否获得」的人工确认窗口，确认结算若需弃牌再开选牌窗口，
 * 不自动获得装备、不自动替玩家弃牌。
 */
export function maybeJianlouGain(state: GameState): void {
    // 已有待响应窗口时先不排队，等该窗口结算完后由对应响应处理继续调用本函数
    if (state.pendingResponseQueue.length > 0) return
    const turn = state.turnSerial ?? 0
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, JIANLOU)) continue
        if (general.jianlouTurn !== state.turnSerial) {
            general.jianlouTurn = state.turnSerial
            general.jianlouSubtypes = []
            general.jianlouCount = 0
        }
        const owner = indexOfGeneral(state, general)
        const alreadyAsked = state.pendingResponseQueue.some((p) => {
            const c = (p.context ?? {}) as Record<string, unknown>
            return String(c.skillId ?? '') === JIANLOU_GAIN_ASK
                && Number(c.wangjun_shan_jianlou_owner ?? -1) === owner
        })
        if (alreadyAsked) continue
        const fresh = state.discard.filter((c) => !c.jianlouSeen && isEquipCard(c)
            && (c.centralTurn === turn || c.jianlouDiscardTurn === turn))
        for (const card of fresh) {
            card.jianlouSeen = true
            const slot = equipSlotOf(card)
            if (!slot) continue
            if ((general.jianlouSubtypes ?? []).includes(slot)) continue
            const first = (general.jianlouCount ?? 0) === 0
            askSkill(state, general, JIANLOU_GAIN_ASK, '舰楼',
                first
                    ? `是否获得进入弃牌堆的装备牌${cardFullName(card)}（${slot}）`
                    : `是否获得进入弃牌堆的装备牌${cardFullName(card)}（${slot}）？若不为本回合第一次，需弃置一张牌`,
                {
                    options: [
                        { action: 'confirm', label: '获得' },
                        { action: 'decline', label: '不获得' },
                    ],
                    wangjun_shan_jianlou_owner: owner,
                    wangjun_shan_jianlou_cardId: card.id,
                    wangjun_shan_jianlou_slot: slot,
                    wangjun_shan_jianlou_first: first,
                }, true)
            break
        }
    }
}

/** 获得装备牌后：该装备栏为空则使用之（再触发舰楼①确认摸牌），并继续扫描后续候选 */
function finishJianlouGain(state: GameState, general: GeneralInstance, cardId: string, slot: string): void {
    const card = general.hand.find((c) => c.id === cardId)
    if (!card) return
    const key = slot as 'weapon' | 'armor' | 'plus_horse' | 'minus_horse'
    if (!general.equip[key]) {
        general.hand = general.hand.filter((c) => c.id !== card.id)
        general.equip[key] = card
        addLog(state, `【${getGeneralName(general)}】【舰楼】该装备栏没有牌，使用之`)
        maybeJianlouEquipUse(state, general)
        return
    }
    maybeJianlouGain(state)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIANLOU_GAIN_ASK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const ownerIdx = Number(ctx.wangjun_shan_jianlou_owner ?? -1)
    const owner = state.generals[ownerIdx]
    const cardId = String(ctx.wangjun_shan_jianlou_cardId ?? '')
    const slot = String(ctx.wangjun_shan_jianlou_slot ?? '')
    const action = String(data.action ?? '')
    if (action !== 'confirm' || !owner?.alive || !hasSkill(owner, JIANLOU) || !cardId || !slot) {
        maybeJianlouGain(state)
        return
    }
    if ((owner.jianlouSubtypes ?? []).includes(slot)) {
        maybeJianlouGain(state)
        return
    }
    const card = state.discard.find((c) => c.id === cardId)
        ?? getCentralCards(state).find((c) => c.id === cardId)
    if (!card) return
    const first = (owner.jianlouCount ?? 0) === 0
    owner.jianlouSubtypes = [...(owner.jianlouSubtypes ?? []), slot]
    owner.jianlouCount = (owner.jianlouCount ?? 0) + 1
    state.discard = state.discard.filter((c) => c.id !== card.id)
    clearCentralMark(card)
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(owner)}】【舰楼】获得进入弃牌堆的装备牌${cardFullName(card)}（${slot}）`)
    if (!first && owner.hand.length > 1) {
        const others = owner.hand.filter((c) => c.id !== card.id).map((c) => c.id)
        askPickCard(state, owner, JIANLOU_GAIN_DISCARD, '舰楼', '本回合不是第一次获得装备牌，弃置一张手牌', {
            count: 1,
            mode: 'discard',
            candidateCardIds: others,
            extra: {
                wangjun_shan_jianlou_owner: ownerIdx,
                wangjun_shan_jianlou_cardId: cardId,
                wangjun_shan_jianlou_slot: slot,
            },
            immediate: true,
        })
        return
    }
    finishJianlouGain(state, owner, cardId, slot)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, JIANLOU_GAIN_DISCARD, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const ownerIdx = Number(ctx.wangjun_shan_jianlou_owner ?? -1)
    const owner = state.generals[ownerIdx]
    const cardId = String(ctx.wangjun_shan_jianlou_cardId ?? '')
    const slot = String(ctx.wangjun_shan_jianlou_slot ?? '')
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const valid = (ctx.candidateCardIds as string[] | undefined) ?? []
    if (ids.length !== 1 || !valid.includes(ids[0])) return { error: '请选择一张手牌弃置' }
    if (!owner) return
    state.pendingResponseQueue.shift()
    const picked = owner.hand.find((c) => c.id === ids[0])
    if (picked) {
        owner.hand = owner.hand.filter((c) => c.id !== picked.id)
        discardCardsOf(state, owner, [picked])
        addLog(state, `【${getGeneralName(owner)}】【舰楼】本回合不是第一次获得，弃置${cardFullName(picked)}`)
    }
    finishJianlouGain(state, owner, cardId, slot)
}) as ResponseHandler)

// ②即时触发：任何装备牌进入弃牌堆的当刻就给舰楼拥有者挂确认窗口（不再等阶段结束扫描）
registerCardEnterDiscardHook((state, cards) => {
    const equips = cards.filter(isEquipCard)
    if (equips.length === 0) return
    for (const c of equips) c.jianlouDiscardTurn = state.turnSerial
    maybeJianlouGain(state)
})

// 入弃牌堆当刻若正有其它响应待处理，延迟到统一出口队列空闲时补问，避免漏触发
registerCardEnterDiscardFlushHook((state) => {
    maybeJianlouGain(state)
})

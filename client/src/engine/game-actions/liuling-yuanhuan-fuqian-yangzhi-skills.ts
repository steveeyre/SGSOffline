/**
 * 技能实现：刘伶（酾醉 / 啸野）、袁涣（取书 / 厉名）、傅佥（破降 / 绝勇）、杨芷（怀霜 / 婉嫕）。
 *
 * 这一批武将的触发点分散在：
 * - card-use：刘伶【酾醉】、傅佥【绝勇】的目标拦截；
 * - turn-action-phase：袁涣【取书】；
 * - turn-start-phase / turn-end-phase / turn-finish：啸野、厉名、怀霜、婉嫕；
 * - turn-discard-phase：取书的弃牌阶段回收；
 * - damage / card-used：辅助记账。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashCard } from '../card-utils'
import { isSkillOrdinaryTrickCard, isExTrickName } from '../cards'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { askChooseTarget, askSkill, drawForGeneral, loseHp } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, detachCardFromHandOrEquip, discardCardsOf,
    drinkVirtualWine, findCardInHandOrEquip, getDiscardPileCards, hasSkill,
    indexOfGeneral, markCentralCard, recoverHp,
} from './base'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
import { registerCardUsedHook } from './card-used-hooks'
import { engineDeps } from './generals-shared'

export const LIULING_SHIZUI = 'liuling_shizui'
export const LIULING_XIAOYE = 'liuling_xiaoye'
export const YUANHUAN_QUSHU = 'yuanhuan_qushu'
export const YUANHUAN_LIMING = 'yuanhuan_liming'
export const FUQIAN_POJIANG = 'fuqian_pojiang'
export const FUQIAN_JUEYONG = 'fuqian_jueyong'
export const YANGZHI_HUAISHUANG = 'yangzhi_huaishuang'
export const YANGZHI_WANYI = 'yangzhi_wanyi'

const BASIC_NAMES: Array<{ action: string; name: string; label: string }> = [
    { action: 'basic:attack', name: BasicCardName.ATTACK, label: '【杀】' },
    { action: 'basic:fire_slash', name: BasicCardName.FIRE_SLASH, label: '火【杀】' },
    { action: 'basic:thunder_slash', name: BasicCardName.THUNDER_SLASH, label: '雷【杀】' },
    { action: 'basic:dodge', name: BasicCardName.DODGE, label: '【闪】' },
    { action: 'basic:peach', name: BasicCardName.PEACH, label: '【桃】' },
    { action: 'basic:wine', name: BasicCardName.WINE, label: '【酒】' },
]

const SELF_OR_AOE_TRICKS: ReadonlySet<string> = new Set([
    TrickCardName.DRAW_TWO, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.IRON_CHAIN,
])

const TARGET_TRICKS: ReadonlySet<string> = new Set([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE,
    TrickCardName.BORROW_SWORD, TrickCardName.NEAR_FAR, TrickCardName.CHENHUO,
])

function ownCards(general: GeneralInstance): Card[] {
    return [
        ...general.hand,
        ...Object.values(general.equip ?? {}).filter((c): c is Card => !!c),
    ]
}

function takeOwnCard(state: GameState, general: GeneralInstance, cardId: string): Card | undefined {
    const handIdx = general.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) return general.hand.splice(handIdx, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const card = general.equip[slot]
        if (card?.id !== cardId) continue
        clearEquipSlot(state, general, slot)
        return card
    }
    return undefined
}

function drawCardsToHand(state: GameState, general: GeneralInstance, n: number): Card[] {
    const drawn = drawForGeneral(state, general, Math.max(0, n))
    general.hand.push(...drawn)
    return drawn
}

// ═════════════════════════════════════════════════════════════
// 刘伶 · 酾醉
// ═════════════════════════════════════════════════════════════

interface ShizuiUse {
    playerId: string
    userIndex: number
    cardId: string
    cardName: string
    cardSuit: CardSuit
    cardCategory: CardCategory
    cardValue: number
    cardTrickType?: TrickType
    cardNature?: 'normal' | 'fire' | 'thunder' | 'ice'
    replayTargetIndices: number[]
    targetPositions: number[]
    extra: Record<string, unknown>
    invalid: number[]
    asked: number[]
    /** 弃置♣牌时记下原牌的归属，恢复结算后再获得 */
    clubGainIndex?: number
}

function shizuiCandidates(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    useAsked: number[] = [],
): GeneralInstance[] {
    if (card.virtual) return []
    // 酾醉：EX 锦囊（以逸待劳 / 调虎离山）不计入技能口径的普通锦囊牌
    const okCategory = card.category === CardCategory.BASIC || isSkillOrdinaryTrickCard(card)
    if (!okCategory) return []
    if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return []
    return targets.filter(t => t && t.alive && t !== user && hasSkill(t, LIULING_SHIZUI)
        && t.liulingShizuiTurn !== state.turnSerial
        && !useAsked.includes(indexOfGeneral(state, t))
        && ownCards(t).length > 0)
}

export function maybeLiulingShizuiDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
    targetIndices: number[],
): boolean {
    if (extra?.__liulingShizuiResume) return false
    if (targets.length === 0) return false
    const first = shizuiCandidates(state, user, card, targets)
    if (first.length === 0) return false
    const use: ShizuiUse = {
        playerId: user.playerId,
        userIndex: indexOfGeneral(state, user),
        cardId: card.id,
        cardName: String(card.name),
        cardSuit: card.suit,
        cardCategory: card.category,
        cardValue: card.value,
        cardTrickType: card.trickType,
        cardNature: card.nature,
        replayTargetIndices: [...targetIndices],
        targetPositions: targets.map(t => indexOfGeneral(state, t)).filter(i => i >= 0),
        extra: { ...(extra ?? {}) },
        invalid: [],
        asked: [],
    }
    return askNextShizui(state, use)
}

function askNextShizui(state: GameState, use: ShizuiUse): boolean {
    const user = state.generals[use.userIndex]
    const card: Card = {
        id: use.cardId, name: use.cardName as Card['name'], suit: use.cardSuit,
        value: use.cardValue, category: use.cardCategory, trickType: use.cardTrickType,
        nature: use.cardNature, virtual: false,
    }
    const candidates = shizuiCandidates(
        state, user ?? ({} as GeneralInstance), card,
        use.targetPositions.map(i => state.generals[i]), use.asked,
    )
    const owner = candidates[0]
    if (!owner) return false
    const ownerIdx = indexOfGeneral(state, owner)
    use.asked.push(ownerIdx)
    // 记录本次触发来自哪名刘伶：恢复时用同名角色反查
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: LIULING_SHIZUI,
            skillName: '酾醉',
            description: `是否弃置一张牌并视为使用【酒】？（${cardFullName(card)}）`,
            options: [
                { action: 'confirm', label: '发动酾醉' },
                { action: 'decline', label: '不发动' },
            ],
            liuling_shizui_use: use,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【酾醉】`)
    return true
}

function resumeShizuiUse(state: GameState, use: ShizuiUse): void {
    const user = state.generals[use.userIndex]
    if (!user?.alive) return
    const kept = use.targetPositions.filter(i => !use.invalid.includes(i))
    if (kept.length === 0) {
        let card = user.hand.find(c => c.id === use.cardId)
        if (card) {
            user.hand.splice(user.hand.indexOf(card), 1)
            if (!card.virtual) {
                enterDiscardPile(state, card)
                markCentralCard(state, card)
            }
        } else {
            card = state.discard.find(c => c.id === use.cardId)
        }
        if (card && use.clubGainIndex !== undefined) {
            const liuling = state.generals[use.clubGainIndex]
            if (liuling?.alive) {
                const idx = state.discard.findIndex(c => c.id === card.id)
                if (idx >= 0) state.discard.splice(idx, 1)
                liuling.hand.push(card)
                liuling.liulingShizuiClubPending = (liuling.liulingShizuiClubPending ?? [])
                    .filter(p => p.cardId !== card.id)
                addLog(state, `【${getGeneralName(liuling)}】【酾醉】获得${cardFullName(card)}`)
            }
        }
        addLog(state, `【${getGeneralName(user)}】的${use.cardName}因目标均被【酾醉】无效/获得而被取消`)
        return
    }
    engineDeps().resumeCardUse?.(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: use.replayTargetIndices,
        extra: { ...use.extra, __liulingShizuiResume: true, __liulingShizuiInvalid: use.invalid },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIULING_SHIZUI, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    state.pendingResponseQueue.shift()
    const use = ctx.liuling_shizui_use as ShizuiUse | undefined
    if (!use) return
    if (String(data.action ?? '') !== 'confirm') {
        if (askNextShizui(state, use)) return
        resumeShizuiUse(state, use)
        return
    }
    const cands = ownCards(general).map(c => c.id)
    if (cands.length === 0) {
        if (askNextShizui(state, use)) return
        resumeShizuiUse(state, use)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: LIULING_SHIZUI,
            skillName: '酾醉',
            description: '弃置一张牌，然后视为使用一张【酒】',
            count: 1, minCount: 1, mode: 'discard',
            candidateCardIds: cands,
            allowEquip: true,
            liuling_shizui_use: use,
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LIULING_SHIZUI, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    state.pendingResponseQueue.shift()
    const use = ctx.liuling_shizui_use as ShizuiUse | undefined
    if (!use) return
    const ids = [...new Set(((data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])))]
    const id = ids[0]
    if (!id) return { error: '请弃置一张牌' }
    const card = takeOwnCard(state, general, id)
    if (!card) return { error: '没有这张牌' }
    general.liulingShizuiTurn = state.turnSerial
    discardCardsOf(state, general, [card])
    const wineOk = drinkVirtualWine(state, general)
    if (wineOk) general.liulingWineTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【酾醉】弃置${cardFullName(card)}，视为使用一张【酒】${wineOk ? '' : '（本阶段已使用过【酒】）'}`)

    const ownerIdx = indexOfGeneral(state, general)
    if (card.suit === use.cardSuit) {
        use.invalid.push(ownerIdx)
        if (card.suit === CardSuit.CLUB) {
            use.clubGainIndex = ownerIdx
            general.liulingShizuiClubPending = [
                ...(general.liulingShizuiClubPending ?? []).filter(p => p.turn === state.turnSerial),
                { cardId: use.cardId, turn: state.turnSerial ?? 0 },
            ]
            addLog(state, `【${getGeneralName(general)}】【酾醉】弃置♣牌，此牌对其无效并获得之`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【酾醉】弃置同花色牌，此牌对其无效`)
        }
        // 同花色牌本身已结算完成，如果原牌还在手里则由恢复流程移入弃牌堆/交出
    }
    if (askNextShizui(state, use)) return
    resumeShizuiUse(state, use)
}) as any)

// 通用恢复：把 __liulingShizuiInvalid 从目标中剔除
export function applyLiulingShizuiInvalidFlags(state: GameState): void {
    // 实际剔除在 card-use 中按 extra 标记完成；这里保留导出供流程显式调用
    void state
}

// ═════════════════════════════════════════════════════════════
// 刘伶 · 啸野
// ═════════════════════════════════════════════════════════════

function isUsableXiaoyeName(name: string): boolean {
    if (isSlashCard({ name: name as Card['name'], category: CardCategory.BASIC } as Card)) return true
    if (name === TrickCardName.NEGATE || name === TrickCardName.LIGHTNING) return false
    return SELF_OR_AOE_TRICKS.has(name) || TARGET_TRICKS.has(name)
}

export function maybeLiulingXiaoyeEndPhase(state: GameState, general: GeneralInstance): boolean {
    const owner = state.generals.find(g => g.alive && hasSkill(g, LIULING_XIAOYE)
        && g.liulingWineTurn === state.turnSerial)
    if (!owner) return false
    if (owner.liulingXiaoyeAskedTurn === state.turnSerial) return false
    owner.liulingXiaoyeAskedTurn = state.turnSerial
    const names = [...new Set(state.usedCardNamesThisTurn ?? [])].filter(isUsableXiaoyeName)
    if (names.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: LIULING_XIAOYE,
            skillName: '啸野',
            description: '本回合你使用过【酒】，可视为使用本回合其使用过的一张【杀】或普通锦囊牌',
            options: [
                { action: 'decline', label: '不发动' },
                ...names.map(n => ({ action: `use:${n}`, label: `视为使用【${n}】` })),
            ],
            liuling_xiaoye_names: names,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【啸野】`)
    return true
}

function continueXiaoyeUse(state: GameState, owner: GeneralInstance, name: string, targetIndex?: number): void {
    if (!owner.alive) return
    if (isSlashCard({ name: name as Card['name'], category: CardCategory.BASIC } as Card)) {
        if (targetIndex === undefined) {
            const cands = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, owner))
                .map(({ i }) => i)
            if (cands.length === 0) return
            askChooseTarget(state, owner, 'liuling_xiaoye_target', '啸野',
                '选择【杀】的目标', cands, { liuling_xiaoye_name: name }, true)
            return
        }
        engineDeps().useVirtualSlash(state, owner, targetIndex, {
            noRange: true, noLimit: true, suit: CardSuit.NONE, label: '【啸野】',
        })
        addLog(state, `【${getGeneralName(owner)}】【啸野】视为使用一张【杀】`)
        return
    }
    if (TARGET_TRICKS.has(name)) {
        if (targetIndex === undefined) {
            const cands = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, owner))
                .map(({ i }) => i)
            if (cands.length === 0) return
            askChooseTarget(state, owner, 'liuling_xiaoye_target', '啸野',
                `选择【${name}】的目标`, cands, { liuling_xiaoye_name: name }, true)
            return
        }
        engineDeps().executeVirtualTrick(state, owner, name as TrickCardName, CardSuit.NONE, 1, [targetIndex], false)
        addLog(state, `【${getGeneralName(owner)}】【啸野】视为使用【${name}】`)
        return
    }
    if (SELF_OR_AOE_TRICKS.has(name)) {
        engineDeps().executeVirtualTrick(state, owner, name as TrickCardName, CardSuit.NONE, 1, [], false)
        addLog(state, `【${getGeneralName(owner)}】【啸野】视为使用【${name}】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIULING_XIAOYE, ((state: GameState, general: GeneralInstance, _pending: any, data: any) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) return
    const name = action.slice(4)
    continueXiaoyeUse(state, general, name)
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liuling_xiaoye_target', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    state.pendingResponseQueue.shift()
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const idx = raw[0]
    const name = String(ctx.liuling_xiaoye_name ?? '')
    if (idx === undefined || !state.generals[idx]?.alive || !name) return { error: '请选择目标' }
    continueXiaoyeUse(state, general, name, idx)
}) as any)

// ═════════════════════════════════════════════════════════════
// 袁涣 · 取书
// ═════════════════════════════════════════════════════════════

export function maybeYuanhuanQushuActionStart(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, YUANHUAN_QUSHU)) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    if (general.yuanhuanQushuPhaseKey === currentPhaseKey(state)) return false
    // 取书：EX 锦囊不进候选（按作者口径的「普通锦囊」之外处理）
    const pile = getDiscardPileCards(state).filter(c => c.category !== CardCategory.BASIC && !isExTrickName(c.name))
    if (pile.length === 0) return false
    general.yuanhuanQushuPhaseKey = currentPhaseKey(state)
    general.yuanhuanQushuTurnSerial = state.turnSerial
    general.yuanhuanQushuActionPhaseSerial = state.actionPhaseSerial ?? 0
    askPickCard(state, general, YUANHUAN_QUSHU, '取书',
        '从弃牌堆中获得一张非基本牌；然后本阶段不能使用基本牌', {
            count: 1, minCount: 1, mode: 'gain',
            candidateCardIds: pile.map(c => c.id),
            extra: { allowEquip: true },
            immediate: true,
        })
    addLog(state, `【${getGeneralName(general)}】可发动【取书】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, YUANHUAN_QUSHU, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, YUANHUAN_QUSHU)) return
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    if (!id) return { error: '请选择弃牌堆中的一张非基本牌' }
    const pile = getDiscardPileCards(state)
    const card = pile.find(c => c.id === id)
    if (!card || card.category === CardCategory.BASIC || isExTrickName(card.name)) return { error: '只能获得非基本牌' }
    const idx = state.discard.findIndex(c => c.id === id)
    if (idx < 0) return { error: '牌不在弃牌堆' }
    state.discard.splice(idx, 1)
    general.hand.push(card)
    general.yuanhuanQushuTurn = state.turnSerial
    general.yuanhuanQushuDiscardIds = []
    general.yuanhuanQushuAskedDiscardTurn = undefined
    addLog(state, `【${getGeneralName(general)}】【取书】从弃牌堆获得${cardFullName(card)}，本阶段不能使用基本牌`)
}) as any)

function basicCardCanBeUsedByQushu(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (isSlashCard(card)) {
        return state.generals.some((g, i) => g.alive && i !== indexOfGeneral(state, general))
    }
    if (card.name === BasicCardName.PEACH) return general.hp < general.maxHp
    if (card.name === BasicCardName.WINE) return true
    return false
}

export function maybeYuanhuanQushuDiscardBasics(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, YUANHUAN_QUSHU)) return false
    if (general.yuanhuanQushuTurn !== state.turnSerial) return false
    if (general.yuanhuanQushuAskedDiscardTurn === state.turnSerial) return false
    const ids = general.yuanhuanQushuDiscardIds ?? []
    if (ids.length === 0) return false
    const usable = ids.filter(id => {
        const c = state.discard.find(x => x.id === id)
        return !!c && c.category === CardCategory.BASIC && basicCardCanBeUsedByQushu(state, general, c)
    })
    general.yuanhuanQushuAskedDiscardTurn = state.turnSerial
    if (usable.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: YUANHUAN_QUSHU,
            skillName: '取书',
            description: `是否依次使用本阶段弃置的${usable.length}张基本牌？`,
            options: [
                { action: 'confirm', label: '依次使用' },
                { action: 'decline', label: '不发动' },
            ],
            yuanhuan_qushu_use_ids: usable,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【取书】依次使用本阶段弃置的基本牌`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YUANHUAN_QUSHU, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm' || !general?.alive || !hasSkill(general, YUANHUAN_QUSHU)) return
    const ids = (ctx.yuanhuan_qushu_use_ids as string[] | undefined) ?? []
    for (const id of ids) {
        const idx = state.discard.findIndex(c => c.id === id)
        if (idx < 0) continue
        const card = state.discard[idx]
        if (card.category !== CardCategory.BASIC) continue
        state.discard.splice(idx, 1)
        if (isSlashCard(card)) {
            const target = state.generals.find(g => g.alive && g !== general)
            const targetIdx = target ? indexOfGeneral(state, target) : -1
            if (targetIdx >= 0) {
                engineDeps().useVirtualSlash(state, general, targetIdx, {
                    noRange: true, noLimit: true, suit: card.suit,
                    nature: card.nature as any, label: '【取书】',
                })
            }
        } else if (card.name === BasicCardName.PEACH) {
            if (general.hp < general.maxHp) recoverHp(state, general, 1)
        } else if (card.name === BasicCardName.WINE) {
            drinkVirtualWine(state, general)
        }
        enterDiscardPile(state, card)
        markCentralCard(state, card)
        addLog(state, `【${getGeneralName(general)}】【取书】使用${cardFullName(card)}`)
    }
    general.yuanhuanQushuDiscardIds = []
}) as any)

// ═════════════════════════════════════════════════════════════
// 袁涣 · 厉名
// ═════════════════════════════════════════════════════════════

function maybeYuanhuanLimingOnUse(state: GameState, user: GeneralInstance, card: Card): void {
    if (!hasSkill(user, YUANHUAN_LIMING)) return
    if (state.generals[state.activeGeneralIndex] !== user) return
    if (card.category !== CardCategory.TRICK && card.category !== CardCategory.EQUIPMENT) return
    if (user.yuanhuanLimingTurn !== state.turnSerial) {
        user.yuanhuanLimingTurn = state.turnSerial
        user.yuanhuanLimingPenalty = 0
        user.yuanhuanLimingExemptNames = []
    }
    user.yuanhuanLimingPenalty = (user.yuanhuanLimingPenalty ?? 0) + 1
    const options = [
        { action: 'draw_basic', label: '从牌堆获得一张基本牌' },
        ...BASIC_NAMES.map(b => ({ action: b.action, label: `令${b.label}本回合不计入手牌上限` })),
    ]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: YUANHUAN_LIMING,
            skillName: '厉名',
            description: '本回合手牌上限-1，并选择一项',
            options,
        },
    })
    addLog(state, `【${getGeneralName(user)}】【厉名】手牌上限-1（本回合累计-${user.yuanhuanLimingPenalty}），选择一项`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YUANHUAN_LIMING, ((state: GameState, general: GeneralInstance, _pending: any, data: any) => {
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, YUANHUAN_LIMING)) return
    const action = String(data.action ?? '')
    if (action === 'draw_basic') {
        const idx = state.deck.findIndex(c => c.category === CardCategory.BASIC)
        if (idx >= 0) {
            const [card] = state.deck.splice(idx, 1)
            general.hand.push(card)
            addLog(state, `【${getGeneralName(general)}】【厉名】从牌堆获得${cardFullName(card)}`)
        }
        return
    }
    const picked = BASIC_NAMES.find(b => b.action === action)
    if (!picked) return
    if (general.yuanhuanLimingTurn !== state.turnSerial) {
        general.yuanhuanLimingTurn = state.turnSerial
        general.yuanhuanLimingExemptNames = []
    }
    const names = general.yuanhuanLimingExemptNames ?? []
    if (!names.includes(picked.name)) general.yuanhuanLimingExemptNames = [...names, picked.name]
    addLog(state, `【${getGeneralName(general)}】【厉名】本回合${picked.label}不计入手牌上限`)
}) as any)

// ═════════════════════════════════════════════════════════════
// 傅佥 · 破降 / 绝勇
// ═════════════════════════════════════════════════════════════

registerSkillHandler(FUQIAN_POJIANG, (state, general) => {
    if (!general?.alive || !hasSkill(general, FUQIAN_POJIANG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.fuqianPojianPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【破降】' }
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (others.length === 0) return { error: '没有其他角色' }
    if (ownCards(general).length === 0) return { error: '没有可以交出的牌' }
    askChooseTarget(state, general, 'fuqian_pojiang_target', '破降',
        '选择一名其他角色，交给其一张牌并摸三张牌', others, undefined, true)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'fuqian_pojiang_target', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const tIdx = raw.find(i => candidates.includes(i) && state.generals[i]?.alive)
    if (tIdx === undefined) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const pool = ownCards(general)
    if (pool.length === 0) return { error: '没有可以交出的牌' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: FUQIAN_POJIANG,
            skillName: '破降',
            description: '交给其一张牌，然后摸三张牌',
            count: 1, minCount: 1, mode: 'give',
            candidateCardIds: pool.map(c => c.id),
            allowEquip: true,
            fuqian_pojiang_targetIndex: tIdx,
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, FUQIAN_POJIANG, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, FUQIAN_POJIANG)) return
    const target = state.generals[Number(ctx.fuqian_pojiang_targetIndex ?? -1)]
    if (!target?.alive) return { error: '目标已不在场' }
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    if (!id) return { error: '请选择一张牌' }
    const card = takeOwnCard(state, general, id)
    if (!card) return { error: '没有这张牌' }
    general.fuqianPojianPhaseKey = currentPhaseKey(state)
    target.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【破降】交给【${getGeneralName(target)}】${cardFullName(card)}`)
    const drawn = drawCardsToHand(state, general, 3)
    general.fuqianPojianDrawTurn = state.turnSerial
    general.fuqianPojianDrawIds = drawn.map(c => c.id)
    addLog(state, `【${getGeneralName(general)}】【破降】摸${drawn.length}张牌，本回合不计入手牌上限`)
    const jue = general.fuqianJueCards ?? []
    if (jue.length > 0) {
        for (const c of jue) {
            enterDiscardPile(state, c)
            markCentralCard(state, c)
        }
        addLog(state, `【${getGeneralName(general)}】【破降】移去所有“绝”（${jue.length}张）`)
        general.fuqianJueCards = []
        general.fuqianJueOwnerIndices = []
    }
    loseHp(state, general, 1)
}) as any)

/** 绝勇①：成为唯一目标的非转换非虚拟牌（桃、酒除外）→ 取消并置于武将牌上为“绝” */
export function resolveFuqianJueyongIntercept(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): boolean {
    if (targets.length !== 1) return false
    const target = targets[0]
    if (!target?.alive || target === user) return false
    if (!hasSkill(target, FUQIAN_JUEYONG)) return false
    if (target.fuqianJueyongResolving) return false
    if (card.virtual) return false
    if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return false
    const targetable = isSlashCard(card)
        || card.category === CardCategory.TRICK
    if (!targetable) return false
    if ((target.fuqianJueCards?.length ?? 0) >= target.hp) return false
    const handIdx = user.hand.findIndex(c => c.id === card.id)
    if (handIdx < 0) return false
    user.hand.splice(handIdx, 1)
    const cardCopy = card
    target.fuqianJueCards = [...(target.fuqianJueCards ?? []), cardCopy]
    target.fuqianJueOwnerIndices = [...(target.fuqianJueOwnerIndices ?? []), indexOfGeneral(state, user)]
    addLog(state, `【${getGeneralName(target)}】【绝勇】取消${cardFullName(card)}并置于武将牌上，称为“绝”`)
    return true
}

export function maybeFuqianJueyongEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, FUQIAN_JUEYONG)) return
    const cards = general.fuqianJueCards ?? []
    if (cards.length === 0) return
    if (general.fuqianJueyongEndTurn === state.turnSerial) return
    general.fuqianJueyongEndTurn = state.turnSerial
    const owners = general.fuqianJueOwnerIndices ?? []
    general.fuqianJueCards = []
    general.fuqianJueOwnerIndices = []
    const fIdx = indexOfGeneral(state, general)
    for (let i = 0; i < cards.length; i++) {
        const card = cards[i]
        const owner = state.generals[owners[i] ?? -1]
        if (!owner?.alive) {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
            addLog(state, `【${getGeneralName(general)}】【绝勇】原使用者不在场，${cardFullName(card)}置入弃牌堆`)
            continue
        }
        general.fuqianJueyongResolving = true
        if (isSlashCard(card)) {
            engineDeps().useVirtualSlash(state, owner, fIdx, {
                noRange: true, noLimit: true, suit: card.suit,
                nature: card.nature as any, label: '【绝勇】',
            })
        } else if (card.category === CardCategory.TRICK) {
            const targetIndices = SELF_OR_AOE_TRICKS.has(String(card.name)) ? [] : [fIdx]
            engineDeps().executeVirtualTrick(state, owner, card.name as TrickCardName,
                card.suit, card.value, targetIndices, false)
        }
        general.fuqianJueyongResolving = false
        enterDiscardPile(state, card)
        markCentralCard(state, card)
        addLog(state, `【${getGeneralName(general)}】【绝勇】结算“绝”${cardFullName(card)}（原使用者【${getGeneralName(owner)}】）`)
    }
}

// ═════════════════════════════════════════════════════════════
// 杨芷 · 怀霜 / 婉嫕
// ═════════════════════════════════════════════════════════════

export function maybeYangzhiHuaishuangEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, YANGZHI_HUAISHUANG)) return
    if (general.yangzhiHuaishuangTurn === state.turnSerial) return
    general.yangzhiHuaishuangTurn = state.turnSerial
    let peach: Card | undefined
    const deckIdx = state.deck.findIndex(c => c.name === BasicCardName.PEACH)
    if (deckIdx >= 0) {
        peach = state.deck.splice(deckIdx, 1)[0]
    } else {
        const discardIdx = state.discard.findIndex(c => c.name === BasicCardName.PEACH)
        if (discardIdx >= 0) peach = state.discard.splice(discardIdx, 1)[0]
    }
    if (peach) {
        general.hand.push(peach)
        addLog(state, `【${getGeneralName(general)}】【怀霜】获得${cardFullName(peach)}`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【怀霜】牌堆与弃牌堆均没有【桃】`)
    }
    loseHp(state, general, 1)
}

function syncYangzhiRevealed(general: GeneralInstance): void {
    if (!general.yangzhiWanyiActive) return
    const ids = general.yangzhiRevealedCardIds ?? []
    for (const c of general.hand) {
        if (!ids.includes(c.id)) ids.push(c.id)
    }
    general.yangzhiRevealedCardIds = ids
}

export function maybeYangzhiWanyiTurnEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, YANGZHI_WANYI)) return false
    if (state.generals[state.activeGeneralIndex] !== general) return false
    if (general.yangzhiWanyiAskedTurn === state.turnSerial) return false
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (others.length === 0) return false
    general.yangzhiWanyiAskedTurn = state.turnSerial
    askChooseTarget(state, general, 'yangzhi_wanyi_target', '婉嫕',
        '选择一名其他角色：展示所有手牌直到你的下回合开始', others, undefined, true)
    addLog(state, `【${getGeneralName(general)}】可发动【婉嫕】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'yangzhi_wanyi_target', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const tIdx = raw.find(i => candidates.includes(i) && state.generals[i]?.alive)
    if (tIdx === undefined) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, YANGZHI_WANYI)) return
    general.yangzhiWanyiActive = true
    general.yangzhiWanyiTargetIndex = tIdx
    general.yangzhiWanyiOwnerIndex = indexOfGeneral(state, general)
    general.yangzhiRevealedCardIds = general.hand.map(c => c.id)
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), ...general.hand.map(c => c.id)])]
    addLog(state, `【${getGeneralName(general)}】【婉嫕】选择【${getGeneralName(state.generals[tIdx])}】，展示所有手牌直到你的下回合开始`)
}) as any)

/** 自己下回合开始时结束婉嫕的展示与代替响应 */
export function clearYangzhiWanyiAtTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general) return
    if (general.yangzhiWanyiActive) {
        general.yangzhiWanyiActive = false
        general.yangzhiWanyiTargetIndex = undefined
        general.yangzhiRevealedCardIds = []
        general.revealedCardIds = (general.revealedCardIds ?? [])
            .filter(id => !(general.yangzhiRevealedCardIds ?? []).includes(id))
        addLog(state, `【${getGeneralName(general)}】【婉嫕】效果结束，恢复手牌展示`)
    }
    // 袁涣厉名：自己的新回合开始清理上一回合的临时记录
    if (hasSkill(general, YUANHUAN_LIMING)) {
        general.yuanhuanLimingTurn = undefined
        general.yuanhuanLimingPenalty = 0
        general.yuanhuanLimingExemptNames = []
    }
    if (hasSkill(general, YUANHUAN_QUSHU)) {
        general.yuanhuanQushuPhaseKey = undefined
        general.yuanhuanQushuTurnSerial = undefined
        general.yuanhuanQushuActionPhaseSerial = undefined
        general.yuanhuanQushuDiscardIds = []
        general.yuanhuanQushuAskedDiscardTurn = undefined
    }
    if (hasSkill(general, FUQIAN_POJIANG)) {
        // 破降摸牌不计上限只在获得的那一回合有效，回合开始清理
        const drawnTurn = general.fuqianPojianDrawTurn
        if (drawnTurn !== undefined && drawnTurn !== state.turnSerial) {
            general.fuqianPojianDrawIds = undefined
            general.fuqianPojianDrawTurn = undefined
        }
    }
}

/** 明置手牌减少后的可选摸牌：令一名手牌数小于杨芷的角色摸一张 */
function triggerYangzhiRevealReduced(state: GameState, owner: GeneralInstance): void {
    if (!owner?.alive || !owner.yangzhiWanyiActive) return
    const ownerIdx = indexOfGeneral(state, owner)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length < owner.hand.length)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'yangzhi_wanyi_draw',
            skillName: '婉嫕',
            description: '明置手牌减少：令一名手牌数小于你的角色摸一张牌',
            candidateIndices: candidates,
            yangzhi_wanyi_ownerIndex: ownerIdx,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'yangzhi_wanyi_draw', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = (pendingCtx(pending) as any)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const tIdx = raw.find(i => candidates.includes(i) && state.generals[i]?.alive)
    state.pendingResponseQueue.shift()
    if (tIdx === undefined || !general?.alive) return { error: '请选择一名角色' }
    const target = state.generals[tIdx]
    const drawn = drawCardsToHand(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【婉嫕】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
}) as any)

function removeYangzhiRevealedCard(state: GameState, owner: GeneralInstance, cardId: string): boolean {
    const ids = owner.yangzhiRevealedCardIds ?? []
    if (!ids.includes(cardId)) return false
    owner.yangzhiRevealedCardIds = ids.filter(id => id !== cardId)
    owner.revealedCardIds = (owner.revealedCardIds ?? []).filter(id => id !== cardId)
    triggerYangzhiRevealReduced(state, owner)
    return true
}

/** 婉嫕：目标角色于回合外可用杨芷的一张明置手牌视为使用/打出该牌（目前接入【闪】响应） */
export function tryYangzhiWanyiDodge(state: GameState, responder: GeneralInstance, cardId: string): boolean {
    const responderIdx = indexOfGeneral(state, responder)
    const owner = state.generals.find(g => g.alive && g.yangzhiWanyiActive
        && g.yangzhiWanyiTargetIndex === responderIdx)
    if (!owner || !owner.alive || !owner.yangzhiWanyiActive) return false
    if (state.generals[state.activeGeneralIndex] === responder) return false
    if (!(owner.yangzhiRevealedCardIds ?? []).includes(cardId)) return false
    const handIdx = owner.hand.findIndex(c => c.id === cardId)
    if (handIdx < 0) return false
    const card = owner.hand[handIdx]
    if (card.name !== BasicCardName.DODGE) return false
    owner.hand.splice(handIdx, 1)
    enterDiscardPile(state, card)
    markCentralCard(state, card)
    removeYangzhiRevealedCard(state, owner, cardId)
    addLog(state, `【${getGeneralName(responder)}】【婉嫕】暗置【${getGeneralName(owner)}】的${cardFullName(card)}并视为使用【闪】`)
    return true
}

// ═════════════════════════════════════════════════════════════
// 通用钩子登记
// ═════════════════════════════════════════════════════════════

/** 回合结束清理只在本回合生效的临时记录（厉名 / 破降 / 取书 / 酾醉·♣待获得） */
export function clearNewBatchTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        if (g.yuanhuanLimingTurn !== undefined) {
            g.yuanhuanLimingTurn = undefined
            g.yuanhuanLimingPenalty = 0
            g.yuanhuanLimingExemptNames = []
        }
        if (g.fuqianPojianDrawTurn !== undefined) {
            g.fuqianPojianDrawTurn = undefined
            g.fuqianPojianDrawIds = undefined
        }
        if (g.liulingShizuiClubPending?.length) {
            g.liulingShizuiClubPending = g.liulingShizuiClubPending.filter(p => p.turn === state.turnSerial)
        }
        if (g.yuanhuanQushuPhaseKey && g.yuanhuanQushuTurn === state.turnSerial) {
            g.yuanhuanQushuPhaseKey = undefined
            g.yuanhuanQushuDiscardIds = []
            g.yuanhuanQushuAskedDiscardTurn = undefined
        }
    }
}

registerCardUsedHook((state, user, card) => {
    // 刘伶：实体【酒】也要能触发【啸野】
    if (hasSkill(user, LIULING_XIAOYE) && card.name === BasicCardName.WINE) {
        user.liulingWineTurn = state.turnSerial
    }
    // 刘伶：♣酾醉获得原牌延迟到结算后；若牌已进中央区/弃牌堆则取回
    // 由事件处写入的待领取记录处理
    for (const g of state.generals) {
        const pending = g.liulingShizuiClubPending
        if (!pending) continue
        const match = pending.find(p => p.cardId === card.id)
        if (!match) continue
        g.liulingShizuiClubPending = pending.filter(p => p.cardId !== card.id)
        if (!g.alive) continue
        const idx = state.discard.findIndex(c => c.id === card.id)
        if (idx >= 0) {
            const [gained] = state.discard.splice(idx, 1)
            g.hand.push(gained)
            addLog(state, `【${getGeneralName(g)}】【酾醉】获得${cardFullName(gained)}`)
        }
    }
    // 袁涣：使用锦囊/装备后发动厉名
    maybeYuanhuanLimingOnUse(state, user, card)
})

registerCardLostHook((state, owner, cards) => {
    // 袁涣取书：出牌阶段内弃置的基本牌记录下来，弃牌阶段结束时依次使用
    if (hasSkill(owner, YUANHUAN_QUSHU)
        && state.generals[state.activeGeneralIndex] === owner
        && state.turnPhase === TurnPhase.ACTION
        && owner.yuanhuanQushuPhaseKey === currentPhaseKey(state)
        && owner.yuanhuanQushuTurn === state.turnSerial) {
        const basics = cards.filter(c => c.category === CardCategory.BASIC).map(c => c.id)
        if (basics.length > 0) {
            owner.yuanhuanQushuDiscardIds = [...new Set([...(owner.yuanhuanQushuDiscardIds ?? []), ...basics])]
        }
    }
    // 杨芷婉嫕：明置手牌减少（弃置/被移走）
    if (owner.yangzhiWanyiActive) {
        for (const c of cards) removeYangzhiRevealedCard(state, owner, c.id)
    }
})

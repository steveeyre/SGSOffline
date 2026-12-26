/**
 * 张翼（技能实现：暮锐 / 鏖刃。
 *
 * 口径说明：
 *
 * 暮锐
 *   - 三个时机：①每轮开始时；②有角色死亡的回合结束后；③你的回合开始时。
 *     ① 在 turn-manager 的每轮开始处调用；② 在本回合结束阶段检查 turnDeathCount > 0；
 *     ③ 在准备阶段开头调用（见 turn-start-phase）。
 *   - 「使用一张牌」走通用流程：选一张手牌 → 按牌名决定是否需要目标（杀 / 指定目标的锦囊）
 *     → dispatchCardUse 结算。意味着这张牌可以是基本牌、锦囊或装备，按各自的正常结算执行。
 *   - 若此牌造成了伤害（伤害钩子按 cardId 比对），摸 2 张牌并删除对应选项；同一张牌只结算一次。
 *
 * 鏖刃
 *   - 每轮限 X 次（X = 暮锐已删除的选项数），你使用的基本牌结算后可将之收回手牌。
 *     实体基本牌进弃牌堆后询问；收回后从弃牌堆取出放回手牌。
 *   - 每轮计数（aorenRound / aorenCount）。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerCardUsedHook } from './card-used-hooks'
import { askChooseTarget, askSkill, drawForGeneral } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { hasSkill, indexOfGeneral } from './base'

export const MURUI = 'zhangyi_murui'
export const AOREN = 'zhangyi_aoren'

interface ZhangyiDeps {
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
}

let deps: ZhangyiDeps = {
    dispatchCardUse: () => ({ error: '技能依赖未初始化' }),
    slashTargetIndices: () => [],
    trickTargetIndices: () => [],
}

export function initZhangyiSkills(d: ZhangyiDeps): void {
    deps = d
}

const SLASH_NAMES = new Set<string>([
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE,
])

const TRICKS_NEED_TARGET = new Set<string>([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN, TrickCardName.BORROW_SWORD,
    TrickCardName.CHUYI, TrickCardName.NEAR_FAR, TrickCardName.BINGLIN,
    TrickCardName.SHUIYAN, TrickCardName.CHENHUO, TrickCardName.TUIXIN,
])

const SLOT_LABEL: Record<number, string> = {
    1: '每轮开始时',
    2: '有角色死亡的回合结束后',
    3: '你的回合开始时',
}

/** 询问暮锐（slot: 1/2/3），已删除或本回合已问过则跳过 */
export function maybeMurui(state: GameState, general: GeneralInstance, slot: number): void {
    if (!general.alive || !hasSkill(general, MURUI)) return
    if ((general.muruiDeleted ?? []).includes(slot)) return
    if (general.hand.length === 0) return
    const key = `${state.turnSerial}:${slot}`
    if (general.muruiAsked === key) return
    general.muruiAsked = key
    askSkill(state, general, MURUI, '暮锐', `【${SLOT_LABEL[slot]}】你可以使用一张牌`,
        { zhangyi_murui_slot: slot, options: [{ action: 'murui_use', label: '使用一张牌' }, { action: 'decline', label: '不发动' }] })
}

/** 每轮开始（由 turn-manager 调用） */
export function maybeMuruiRoundStart(state: GameState): void {
    for (const g of state.generals) maybeMurui(state, g, 1)
}

/** 回合结束后（runEndPhaseSkills 调用）：本回合有角色死亡 */
export function maybeMuruiDeathTurnEnd(state: GameState): void {
    if ((state.turnDeathCount ?? 0) <= 0) return
    for (const g of state.generals) maybeMurui(state, g, 2)
}

/** 你的回合开始时（准备阶段调用） */
export function maybeMuruiTurnStart(state: GameState, general: GeneralInstance): void {
    maybeMurui(state, general, 3)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MURUI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MURUI)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'murui_use') return
    const slot = ctx.zhangyi_murui_slot ?? 0
    if (!slot) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: MURUI,
            skillName: '暮锐',
            description: `选择一张手牌使用（${SLOT_LABEL[slot]}）`,
            count: 1,
            minCount: 1,
            candidateCardIds: general.hand.map(c => c.id),
            zhangyi_murui_slot: slot,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MURUI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MURUI)
    const ids = (data.cardIds as string[] | undefined) ?? []
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const cardIdx = general.hand.findIndex(c => c.id === ids[0])
    if (cardIdx < 0) return { error: '手牌中没有此牌' }
    const card = general.hand[cardIdx]
    const slot = ctx.zhangyi_murui_slot ?? 0
    state.pendingResponseQueue.shift()
    // 需要目标：杀 / 指定目标的锦囊
    if (SLASH_NAMES.has(String(card.name))) {
        const cands = deps.slashTargetIndices(state, general)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【暮锐】没有合法【杀】目标`)
            return
        }
        askChooseTarget(state, general, MURUI, '暮锐', '选择【杀】的目标', cands,
            { zhangyi_murui_cardId: card.id, zhangyi_murui_slot: slot })
        return
    }
    if (card.category === CardCategory.TRICK && TRICKS_NEED_TARGET.has(String(card.name))) {
        const cands = deps.trickTargetIndices(state, general, card.name as TrickCardName)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【暮锐】没有合法锦囊目标`)
            return
        }
        askChooseTarget(state, general, MURUI, '暮锐', '选择锦囊的目标', cands,
            { zhangyi_murui_cardId: card.id, zhangyi_murui_slot: slot })
        return
    }
    useMuruiCard(state, general, card.id, [], slot)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, MURUI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MURUI)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const cardId = ctx.zhangyi_murui_cardId ?? ''
    useMuruiCard(state, general, cardId, [idx], ctx.zhangyi_murui_slot ?? 0)
}) as ResponseHandler)

function useMuruiCard(state: GameState, general: GeneralInstance, cardId: string, targetIdxs: number[], slot: number): void {
    const cardIdx = general.hand.findIndex(c => c.id === cardId)
    if (cardIdx < 0) return
    const card = general.hand[cardIdx]
    const targets = card.category === CardCategory.BASIC && !SLASH_NAMES.has(String(card.name))
        ? [general]
        : targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    general.muruiCardId = card.id
    general.muruiSlot = slot
    general.muruiDamaged = false
    addLog(state, `【${getGeneralName(general)}】【暮锐】于「${SLOT_LABEL[slot] ?? '此时'}」使用${cardFullName(card)}`)
    const result = deps.dispatchCardUse(state, general, card, cardIdx, targets)
    if (result && 'error' in result) {
        general.muruiCardId = undefined
        addLog(state, `【${getGeneralName(general)}】【暮锐】${result.error}`)
        return
    }
    if (card.category === CardCategory.EQUIPMENT) general.muruiCardId = undefined
}

/** 暮锐造成伤害：摸 2 张并删除对应选项 */
registerDamageHook((state, attacker, target, amount, info) => {
    if (!attacker || !info?.cardId) return amount
    if (!hasSkill(attacker, MURUI)) return amount
    if (attacker.muruiCardId !== info.cardId) return amount
    if (attacker.muruiDamaged) return amount
    attacker.muruiDamaged = true
    const slot = Number(attacker.muruiSlot ?? 0)
    attacker.muruiCardId = undefined
    const drawn = drawForGeneral(state, attacker, 2)
    attacker.hand.push(...drawn)
    const deleted = [...(attacker.muruiDeleted ?? [])]
    if (slot && !deleted.includes(slot)) {
        deleted.push(slot)
        attacker.muruiDeleted = deleted
        attacker.muruiAsked = undefined
        addLog(state, `【${getGeneralName(attacker)}】【暮锐】造成伤害，摸${drawn.length}张牌并删除选项「${SLOT_LABEL[slot]}」`)
    } else {
        addLog(state, `【${getGeneralName(attacker)}】【暮锐】造成伤害，摸${drawn.length}张牌`)
    }
    return amount
})

// ═════════════════════════════════════════════════════════════
// 鏖刃
// ═════════════════════════════════════════════════════════════

registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card): void => {
    if (card.virtual) return
    if (!user.alive || !hasSkill(user, AOREN)) return
    if (card.category !== CardCategory.BASIC) return
    const round = state.roundSerial ?? 0
    if (user.aorenRound !== round) {
        user.aorenRound = round
        user.aorenCount = 0
    }
    const limit = (user.muruiDeleted ?? []).length
    if (limit <= 0 || (user.aorenCount ?? 0) >= limit) return
    const di = state.discard.findIndex(c => c.id === card.id)
    if (di < 0) return
    askSkill(state, user, AOREN, '鏖刃',
        `可将${cardFullName(card)}收回手牌（本轮第${(user.aorenCount ?? 0) + 1}/${limit}次）`,
        {
            zhangyi_aoren_cardId: card.id,
            options: [{ action: 'aoren_take', label: '收回此牌' }, { action: 'decline', label: '不收回' }],
        })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, AOREN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, AOREN)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'aoren_take') return
    const cardId = ctx.zhangyi_aoren_cardId ?? ''
    const di = state.discard.findIndex(c => c.id === cardId)
    if (di < 0) return
    const card = state.discard.splice(di, 1)[0]
    general.hand.push(card)
    general.aorenCount = (general.aorenCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【鏖刃】收回${cardFullName(card)}（本轮第${general.aorenCount}次）`)
}) as ResponseHandler)

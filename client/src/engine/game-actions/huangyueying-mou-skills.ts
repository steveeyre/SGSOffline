import { enterDiscardPile } from './card-loss-hooks'
/**
 * 谋黄月英（蜀·3 体力·女）：理贤 / 并才（乱斗池）。
 *
 * 理贤：①受到伤害后，可将一张牌当【无中生有】使用；
 *   ②以此法使用过三种不同牌名的锦囊牌后，可以于结束阶段发动此技能。
 * 并才：每回合第一张基本牌被使用时，可重铸一张牌。若这两张牌均为伤害牌或非伤害牌，
 *   令第一张基本牌对目标角色再结算一次；若重铸了锦囊牌，为“理贤”添加一种牌名：
 *   【顺手牵羊】/【过河拆桥】/【铁索连环】；若以上牌名均已添加，可以于准备阶段发动“理贤”。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askPickCard, takeCardFromArea } from './skill-primitives'
import { drawForGeneral } from './damage'
import { hasSkill, findCardInHandOrEquip, indexOfGeneral, markCentralCard } from './base'
import { engineDeps, isDamageCard } from './generals-shared'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamageAftershock } from './damage-aftershock'
import { registerPhaseEndHook } from './phase-end-hooks'

export const HUANGYUEYING_MOU_LIXIAN = 'huangyueying_mou_lixian'
export const HUANGYUEYING_MOU_BINGCAI = 'huangyueying_mou_bingcai'

const LIXIAN_ADD_NAME = 'huangyueying_mou_lixian_add'
const LIXIAN_PICK = 'huangyueying_mou_lixian_pick'
const LIXIAN_TARGET = 'huangyueying_mou_lixian_target'
const BINGCAI_PICK = 'huangyueying_mou_bingcai_pick'
/** 并才询问结束后恢复用牌的牌 id（避免再次触发拦截） */
const resumingBingcaiCards = new Set<string>()

const ADDABLE_NAMES: TrickCardName[] = [
    TrickCardName.STEAL,
    TrickCardName.DISMANTLE,
    TrickCardName.IRON_CHAIN,
]

const TRICK_LABEL: Record<string, string> = {
    [String(TrickCardName.DRAW_TWO)]: '无中生有',
    [String(TrickCardName.STEAL)]: '顺手牵羊',
    [String(TrickCardName.DISMANTLE)]: '过河拆桥',
    [String(TrickCardName.IRON_CHAIN)]: '铁索连环',
}

function trickLabel(name: string): string {
    return TRICK_LABEL[name] ?? name
}

function availableLixianNames(owner: GeneralInstance): string[] {
    const added = (owner.huangyueyingMouLixianNames ?? []).filter((n) => ADDABLE_NAMES.map(String).includes(n))
    return [String(TrickCardName.DRAW_TWO), ...added]
}

function hasCardToUse(owner: GeneralInstance): boolean {
    return owner.hand.length > 0
        || Object.values(owner.equip).some((c) => !!c)
        || (owner.judgeZone?.length ?? 0) > 0
}

function readFirstCardId(data: Record<string, unknown>): string | undefined {
    const raw = data.cardIds
    if (Array.isArray(raw) && raw.length > 0) return String(raw[0])
    if (data.cardId !== undefined) return String(data.cardId)
    return undefined
}

function readTargets(data: Record<string, unknown>): number[] {
    const raw = data.targetIndices ?? data.targetIndex
    if (Array.isArray(raw)) return raw.map((n) => Number(n)).filter((n) => Number.isInteger(n))
    if (raw === undefined) return []
    const n = Number(raw)
    return Number.isInteger(n) ? [n] : []
}

// ─────────────────────────────────────────────────────────────
// 理贤：询问与结算
// ─────────────────────────────────────────────────────────────

function askLixian(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, HUANGYUEYING_MOU_LIXIAN)) return
    if (!hasCardToUse(owner)) return
    const names = availableLixianNames(owner)
    const options = names.map((name) => ({
        action: `use_${name}`,
        label: `将一张牌当【${trickLabel(name)}】使用`,
    }))
    options.push({ action: 'decline', label: '不发动' } as { action: string; label: string })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: HUANGYUEYING_MOU_LIXIAN,
            skillName: '理贤',
            description: '选择一张牌视为使用的锦囊牌',
            options,
            huangyueying_mou_lixian_ownerIndex: indexOfGeneral(state, owner),
        },
    })
}

/** 受到伤害后：询问理贤 */
registerDamageAftershock('afterDamageAlive', 940, (ctx) => {
    const { state, target, amount } = ctx
    if (amount <= 0 || !target.alive) return
    if (!hasSkill(target, HUANGYUEYING_MOU_LIXIAN)) return
    askLixian(state, target)
})

export function maybeHuangyueyingMouLixianPrep(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, HUANGYUEYING_MOU_LIXIAN)) return
    if (general.huangyueyingMouLixianPrepTurn === state.turnSerial) return
    const added = (general.huangyueyingMouLixianNames ?? []).map(String)
    if (!ADDABLE_NAMES.every((n) => added.includes(String(n)))) return
    if (!hasCardToUse(general)) return
    general.huangyueyingMouLixianPrepTurn = state.turnSerial
    askLixian(state, general)
}

/** 结束阶段：以此法使用过三种不同牌名的锦囊牌后可发动理贤 */
registerPhaseEndHook((state) => {
    const owner = state.generals[state.activeGeneralIndex]
    if (!owner?.alive || !hasSkill(owner, HUANGYUEYING_MOU_LIXIAN)) return
    if (owner.huangyueyingMouLixianEndTurn === state.turnSerial) return
    const used = new Set((owner.huangyueyingMouLixianUsedNames ?? []).map(String))
    if (used.size < 3) return
    if (!hasCardToUse(owner)) return
    owner.huangyueyingMouLixianEndTurn = state.turnSerial
    askLixian(state, owner)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUANGYUEYING_MOU_LIXIAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.huangyueying_mou_lixian_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const action = String(data.action ?? '')
    if (action === 'decline' || action === 'cancel') {
        state.pendingResponseQueue.shift()
        return
    }
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const name = action.startsWith('use_') ? action.slice(4) : ''
    if (!availableLixianNames(owner).includes(name)) return { error: '【理贤】不能使用该牌名' }
    if (!hasCardToUse(owner)) {
        state.pendingResponseQueue.shift()
        return
    }
    const cardIds = [
        ...owner.hand.map((c) => c.id),
        ...Object.values(owner.equip).filter((c): c is Card => !!c).map((c) => c.id),
    ]
    state.pendingResponseQueue.shift()
    askPickCard(state, owner, LIXIAN_PICK, '理贤',
        `选择一张牌当【${trickLabel(name)}】使用`, {
            count: 1,
            mode: 'use',
            candidateCardIds: cardIds,
            immediate: true,
            extra: {
                allowEquip: true,
                huangyueying_mou_lixian_ownerIndex: ownerIdx,
                huangyueying_mou_lixian_name: name,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LIXIAN_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.huangyueying_mou_lixian_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const name = String(ctx.huangyueying_mou_lixian_name ?? '')
    const pickedId = readFirstCardId(data as Record<string, unknown>)
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (!pickedId) return { error: '请选择一张牌作为【理贤】的牌' }
    if (!findCardInHandOrEquip(owner, pickedId)) return { error: '找不到所选的牌' }
    state.pendingResponseQueue.shift()

    if (name === String(TrickCardName.DRAW_TWO)) {
        useLixianCard(state, owner, pickedId, name, [owner])
        return
    }
    let cands: number[] = []
    if (name === String(TrickCardName.IRON_CHAIN)) {
        cands = state.generals.map((g, i) => (g.alive ? i : -1)).filter((i) => i >= 0)
    } else {
        cands = engineDeps().trickTargetIndices(state, owner, name as TrickCardName)
    }
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【理贤】没有合法目标`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: LIXIAN_TARGET,
            skillName: '理贤',
            description: `选择【${trickLabel(name)}】的目标`,
            candidateIndices: cands,
            huangyueying_mou_lixian_ownerIndex: ownerIdx,
            huangyueying_mou_lixian_name: name,
            huangyueying_mou_lixian_cardId: pickedId,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, LIXIAN_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.huangyueying_mou_lixian_ownerIndex ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    const name = String(ctx.huangyueying_mou_lixian_name ?? '')
    const cardId = String(ctx.huangyueying_mou_lixian_cardId ?? '')
    const targetIdx = readTargets(data as Record<string, unknown>)[0]
    if (!owner?.alive || targetIdx === undefined || !state.generals[targetIdx]?.alive) {
        return { error: '请选择合法目标' }
    }
    const cands = engineDeps().trickTargetIndices(state, owner, name as TrickCardName)
    if (name !== String(TrickCardName.IRON_CHAIN) && !cands.includes(targetIdx)) {
        return { error: '请选择合法目标' }
    }
    state.pendingResponseQueue.shift()
    useLixianCard(state, owner, cardId, name, [state.generals[targetIdx]])
}) as ResponseHandler)

/** 实际把一张手牌 / 装备当指定锦囊使用 */
function useLixianCard(
    state: GameState,
    owner: GeneralInstance,
    cardId: string,
    name: string,
    targets: GeneralInstance[],
): void {
    const original = findCardInHandOrEquip(owner, cardId)
    if (!original) return
    const hIdx = owner.hand.findIndex((c) => c.id === cardId)
    let base: Card | undefined
    if (hIdx >= 0) {
        base = owner.hand.splice(hIdx, 1)[0]
    } else {
        base = takeCardFromArea(state, owner, cardId, false)
    }
    if (!base) return
    // 实体牌进入弃牌堆；随后视为使用对应锦囊
    enterDiscardPile(state, base)
    markCentralCard(state, base)
    addLog(state, `【${getGeneralName(owner)}】【理贤】将${cardFullName(base)}当【${trickLabel(name)}】使用`)
    engineDeps().executeVirtualTrick(
        state,
        owner,
        name as TrickCardName,
        base.suit,
        base.value ?? 1,
        targets.map((t) => indexOfGeneral(state, t)).filter((i) => i >= 0),
        false,
    )
    owner.huangyueyingMouLixianUsedNames = [
        ...new Set([...(owner.huangyueyingMouLixianUsedNames ?? []).map(String), name]),
    ]
}

// ─────────────────────────────────────────────────────────────
// 并才：每回合第一张基本牌
// ─────────────────────────────────────────────────────────────

function targetIndicesOf(state: GameState, targets: GeneralInstance[]): number[] {
    return targets.map((t) => indexOfGeneral(state, t)).filter((i) => i >= 0)
}

function resumeBingcaiUse(
    state: GameState,
    userIdx: number,
    cardId: string,
    targetIndices: number[],
): void {
    const user = state.generals[userIdx]
    if (!user?.alive) return
    const idx = user.hand.findIndex((c) => c.id === cardId)
    if (idx < 0) return
    const targets = targetIndices
        .map((i) => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    resumingBingcaiCards.add(cardId)
    engineDeps().dispatchCardUse(state, user, user.hand[idx], idx, targets)
}

registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__bingcaiResume) return false
    if (resumingBingcaiCards.has(card.id)) {
        resumingBingcaiCards.delete(card.id)
        return false
    }
    if (card.category !== CardCategory.BASIC) return false
    if (cardIdx < 0 || user.hand[cardIdx]?.id !== card.id) return false
    const owner = state.generals.find((g) =>
        g.alive && hasSkill(g, HUANGYUEYING_MOU_BINGCAI) && g.huangyueyingMouBingcaiTurn !== state.turnSerial)
    if (!owner) return false
    owner.huangyueyingMouBingcaiTurn = state.turnSerial
    const candidates = owner.hand
        .filter((c) => !(owner === user && c.id === card.id))
        .map((c) => c.id)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: HUANGYUEYING_MOU_BINGCAI,
            skillName: '并才',
            description: `每回合第一张基本牌${cardFullName(card)}被使用：是否重铸一张牌？`,
            options: [
                { action: 'confirm', label: '发动并才' },
                { action: 'decline', label: '不发动' },
            ],
            huangyueying_mou_bingcai_ownerIndex: indexOfGeneral(state, owner),
            huangyueying_mou_bingcai_userIndex: indexOfGeneral(state, user),
            huangyueying_mou_bingcai_cardId: card.id,
            huangyueying_mou_bingcai_targetIndices: targetIndicesOf(state, targets),
        },
    })
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUANGYUEYING_MOU_BINGCAI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.huangyueying_mou_bingcai_ownerIndex ?? indexOfGeneral(state, general))
    const userIdx = Number(ctx.huangyueying_mou_bingcai_userIndex ?? ownerIdx)
    const cardId = String(ctx.huangyueying_mou_bingcai_cardId ?? '')
    const targetIndices = (ctx.huangyueying_mou_bingcai_targetIndices ?? []).map((n) => Number(n))
    const owner = state.generals[ownerIdx]
    const user = state.generals[userIdx]
    state.pendingResponseQueue.shift()
    if (!owner?.alive || !user?.alive) return
    if (data.action === 'decline' || data.action === 'cancel') {
        resumeBingcaiUse(state, userIdx, cardId, targetIndices)
        return
    }
    const candidates = owner.hand
        .filter((c) => !(owner === user && c.id === cardId))
        .map((c) => c.id)
    if (candidates.length === 0) {
        resumeBingcaiUse(state, userIdx, cardId, targetIndices)
        return
    }
    askPickCard(state, owner, BINGCAI_PICK, '并才', '选择一张牌重铸', {
        count: 1,
        mode: 'discard',
        candidateCardIds: candidates,
        immediate: true,
        extra: {
            mandatory: false,
            huangyueying_mou_bingcai_ownerIndex: ownerIdx,
            huangyueying_mou_bingcai_userIndex: userIdx,
            huangyueying_mou_bingcai_cardId: cardId,
            huangyueying_mou_bingcai_targetIndices: targetIndices,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, BINGCAI_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.huangyueying_mou_bingcai_ownerIndex ?? indexOfGeneral(state, general))
    const userIdx = Number(ctx.huangyueying_mou_bingcai_userIndex ?? ownerIdx)
    const cardId = String(ctx.huangyueying_mou_bingcai_cardId ?? '')
    const targetIndices = (ctx.huangyueying_mou_bingcai_targetIndices ?? []).map((n) => Number(n))
    const owner = state.generals[ownerIdx]
    const user = state.generals[userIdx]
    state.pendingResponseQueue.shift()
    const pickedId = data.action === 'decline' || data.action === 'cancel'
        ? undefined
        : readFirstCardId(data as Record<string, unknown>)
    if (!owner?.alive || !user?.alive || !pickedId || (owner === user && pickedId === cardId)) {
        if (user?.alive) resumeBingcaiUse(state, userIdx, cardId, targetIndices)
        return
    }
    const hIdx = owner.hand.findIndex((c) => c.id === pickedId)
    if (hIdx < 0) {
        resumeBingcaiUse(state, userIdx, cardId, targetIndices)
        return
    }
    const [recastCard] = owner.hand.splice(hIdx, 1)
    enterDiscardPile(state, recastCard)
    addLog(state, `【${getGeneralName(owner)}】【并才】重铸${cardFullName(recastCard)}`)
    const drawn = drawForGeneral(state, owner, 1)
    if (drawn.length > 0) owner.hand.push(...drawn)
    if (drawn.length > 0) {
        addLog(state, `【${getGeneralName(owner)}】【并才】摸了${drawn.map(cardFullName).join('、')}`)
    }

    const firstCard = user.hand.find((c) => c.id === cardId)
    if (firstCard && (isDamageCard(firstCard) === isDamageCard(recastCard))) {
        firstCard.mashuMouBingcaiExtra = true
        firstCard.mashuMouBingcaiOwnerIndex = ownerIdx
        firstCard.mashuMouBingcaiResolved = false
        addLog(state, `【${getGeneralName(owner)}】【并才】令${cardFullName(firstCard)}对目标角色再结算一次`)
    }

    if (recastCard.category === CardCategory.TRICK) {
        const added = (owner.huangyueyingMouLixianNames ?? []).map(String)
        const missing = ADDABLE_NAMES
            .map(String)
            .filter((n) => !added.includes(n))
        if (missing.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: ownerIdx,
                context: {
                    skillId: LIXIAN_ADD_NAME,
                    skillName: '理贤',
                    description: '并才重铸了锦囊牌：为“理贤”添加一种牌名',
                    options: missing.map((n) => ({ action: n, label: `添加【${trickLabel(n)}】` })),
                    huangyueying_mou_lixian_ownerIndex: ownerIdx,
                    huangyueying_mou_bingcai_userIndex: userIdx,
                    huangyueying_mou_bingcai_cardId: cardId,
                    huangyueying_mou_bingcai_targetIndices: targetIndices,
                },
            })
            return
        }
    }
    resumeBingcaiUse(state, userIdx, cardId, targetIndices)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIXIAN_ADD_NAME, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.huangyueying_mou_lixian_ownerIndex ?? indexOfGeneral(state, general))
    const userIdx = Number(ctx.huangyueying_mou_bingcai_userIndex ?? ownerIdx)
    const cardId = String(ctx.huangyueying_mou_bingcai_cardId ?? '')
    const targetIndices = (ctx.huangyueying_mou_bingcai_targetIndices ?? []).map((n) => Number(n))
    const owner = state.generals[ownerIdx]
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    const chosen = String(data.action ?? '')
    if (ADDABLE_NAMES.map(String).includes(chosen)) {
        const names = new Set((owner.huangyueyingMouLixianNames ?? []).map(String))
        names.add(chosen)
        owner.huangyueyingMouLixianNames = [...names] as TrickCardName[]
        addLog(state, `【${getGeneralName(owner)}】【理贤】添加牌名【${trickLabel(chosen)}】`)
    }
    resumeBingcaiUse(state, userIdx, cardId, targetIndices)
}) as ResponseHandler)
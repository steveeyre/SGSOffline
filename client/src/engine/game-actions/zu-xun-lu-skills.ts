/**
 * 乱斗池：族荀爽 / 族荀粲 / 族陆昙。
 *
 * 族荀爽（3 体力 · 魏 · 男）
 *   佯疾：准备阶段，或你已损体力值变化过的阶段结束时，你可以使用一张牌。若此牌未造成伤害，
 *         你可以将一张牌当做【乐不思蜀】对当前回合角色使用。
 *   耽道：锁定技，每名角色首次判定后，你的体力上限 +1。
 *   清励：锁定技，每回合结束时，你将手牌摸至已损失体力值（至多摸至 5）。
 *   蹈节：宗族技（后缀 `_daojie` 通用实现，选项已登记 xunshuang_zu_daojie）。
 * 族荀粲（3 体力 · 魏 · 男）
 *   熨身：出牌阶段限一次，令一名其他角色回复1点体力，然后选择一项：
 *         1.其视为对你使用一张冰【杀】；2.视为对其使用一张冰【杀】。
 *   伤神：当每回合第一次有角色受到属性伤害后，你可以执行一次【闪电】判定，令其将手牌摸至四张。
 *   分钗：锁定技，若首次成为你技能目标的异性角色存活，你的判定牌视为♥，否则视为♠。
 *   蹈节：宗族技（xuncan_zu_daojie）。
 * 族陆昙（3 体力 · 吴 · 男）
 *   款曲：出牌阶段开始时，可执行至多两项：1 弃置至多两张牌；2 受到1点伤害；3 回复1点体力。
 *         然后若你手牌数等于体力值，你获得一名角色一张牌，令其依次执行剩余项。
 *   暗流：当你受到伤害后，你可以令至多X名角色各弃置一张牌，然后你摸X张牌
 *         （X为与你手牌数相同的角色数，至多为5）。
 *   泽烈：宗族技（后缀 `_zelie` 通用实现，lutan_zu_zelie）。
 *
 * 口径：
 * - 佯疾：准备阶段与已损体力值变化过的阶段结束入口均已接入；使用牌由玩家选牌与选目标，
 *   未造成伤害时按「可以」询问是否转化【乐不思蜀】。
 * - 伤神：按「可以」确认后执行【闪电】判定（受分钗/耽道影响），随后令受伤角色摸至四张。
 * - 分钗：记录首次成为技能目标的异性角色；判定的花色在判定结算处统一改写（不改牌面）。
 * - 款曲：以「选择项组合」的方式询问（12/13/23/单 1/2/3）；「获得一名角色一张牌」按当前局面选择目标；
 *   剩余项对其依次执行。
 * - 暗流：每回合限一次由伤害触发，选至多 X 名角色自动询问（SKILL_CHOOSE_TARGET 多选）。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerAutoExecute } from './auto-execute'
import { registerDamageAftershock } from './damage-aftershock'
import { askPickCard } from './skill-primitives'
import {
    currentPhaseKey, currentRound, discardCardsOf, equipCardsOf, hasSkill, indexOfGeneral, lowValueCard,
    recoverHp, registerHpChangeHook, virtualCardRegistry,
} from './base'
import { dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip, askChooseTarget } from './damage'
import { cardLegalTargets } from '../legal-actions'
import { registerPhaseEndHook } from './phase-end-hooks'
import { performSkillJudge } from './judge'
import { resolveSkillX } from './skill-x'

export interface XunLuZuSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    enterDiscardPhase: typeof import('../turn-manager').enterDiscardPhaseOrSkip
}

let deps: XunLuZuSkillDeps

export function initXunLuZuSkills(d: XunLuZuSkillDeps): void {
    deps = d
}

function makeVirtualCard(
    state: GameState, owner: GeneralInstance, key: string, partial: Partial<Card> & { name: string },
): Card {
    const idx = indexOfGeneral(state, owner)
    const id = `${key}_${state.turnSerial ?? 0}_${state.log?.length ?? 0}_${idx}`
    const vc = {
        suit: CardSuit.NONE, value: 1, virtual: true, ...partial, id,
    } as Card
    virtualCardRegistry.set(id, vc)
    return vc
}

// ═════════════════════════════════════════════════════════════
// 族荀爽
// ═════════════════════════════════════════════════════════════

const BANJI = 'xunshuang_zu_banji'
const ASK_BANJI = 'xunshuang_zu_banji'
const ASK_BANJI_CARD = 'xunshuang_zu_banji_card'
const ASK_BANJI_LE = 'xunshuang_zu_banji_le'
const QINGLI = 'xunshuang_zu_qingli'

export function maybeXunshuangBanjiPrep(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, BANJI)) return
    if (general.banjiTurn === state.turnSerial) return
    if (general.hand.length === 0) return
    general.banjiTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_BANJI, skillName: '佯疾',
            description: '你可以使用一张牌；若此牌未造成伤害，你可以将一张牌当做【乐不思蜀】对当前回合角色使用',
            options: [
                { action: 'confirm', label: '使用一张牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【佯疾】`)
}

/** 阶段结束时：若本阶段你的已损体力值变化过，可发动【佯疾】 */
export function maybeXunshuangBanjiPhaseEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, BANJI)) return
    const key = currentPhaseKey(state)
    if (general.banjiLossChangedPhase !== key) return
    if (general.banjiPhaseKey === key) return
    if (general.hand.length === 0) return
    general.banjiPhaseKey = key
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_BANJI, skillName: '佯疾',
            description: '本阶段你的已损体力值变化过：可以使用一张牌；若此牌未造成伤害，可以将一张牌当做【乐不思蜀】对当前回合角色使用',
            options: [
                { action: 'confirm', label: '使用一张牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】【佯疾】阶段结束时（已损体力值变化过）可发动`)
}

// 佯疾：记录已损体力值变化的阶段（受伤、失去体力【蹈节】、回复体力等所有 HP 变化入口）
registerHpChangeHook((state, target, before, after) => {
    if (before === after) return
    if (target.alive && hasSkill(target, BANJI)) {
        target.banjiLossChangedPhase = currentPhaseKey(state)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_BANJI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const ids = general.hand.map(c => c.id)
    if (ids.length === 0) return
    askPickCard(state, general, ASK_BANJI_CARD, '佯疾', '【佯疾】：选择一张手牌使用',
        { count: 1, mode: 'banji', candidateCardIds: ids, immediate: true })
}) as ResponseHandler)

const banjiHeldCards = new WeakMap<GameState, Map<string, Card>>()

function holdBanjiCard(state: GameState, card: Card): void {
    let map = banjiHeldCards.get(state)
    if (!map) { map = new Map(); banjiHeldCards.set(state, map) }
    map.set(card.id, card)
}

function takeBanjiCard(state: GameState, cardId: string): Card | undefined {
    const map = banjiHeldCards.get(state)
    const card = map?.get(cardId)
    map?.delete(cardId)
    return card
}

/** 佯疾：把选定的牌真正用出去；若此牌未造成伤害再询问转化【乐不思蜀】 */
function finishBanjiCardUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    const beforeDmg = general.damageDealtThisTurn ?? 0
    addLog(state, `【${getGeneralName(general)}】【佯疾】使用${cardFullName(card)}`)
    const outcome = deps.dispatchCardUse(state, general, card, -1, targets)
    const afterDmg = general.damageDealtThisTurn ?? 0
    const dealt = afterDmg > beforeDmg
        || (outcome === undefined && isSlashLikeCard(card) && targets.length > 0 && targets[0] && !targets[0].alive)
    if (outcome && 'error' in outcome) {
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【佯疾】无法使用：${outcome.error}`)
        return
    }
    if (dealt) return
    if (general.hand.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_BANJI_LE, skillName: '佯疾',
            description: '此牌未造成伤害：可以将一张牌当做【乐不思蜀】对当前回合角色使用',
            options: [
                { action: 'confirm', label: '当【乐不思蜀】使用' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_BANJI_CARD, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds ?? []).filter((x): x is string => typeof x === 'string')
    const id = ids[0]
    if (!id) return
    const hi = general.hand.findIndex(c => c.id === id)
    const card = hi >= 0 ? general.hand[hi] : undefined
    if (!card) return
    let targets: GeneralInstance[] = []
    let targetIndices: number[] = []
    if (card.category === CardCategory.BASIC) {
        if (isSlashLikeCard(card)) {
            targetIndices = cardLegalTargets(state, general, card)
            if (targetIndices.length === 0) {
                addLog(state, `【${getGeneralName(general)}】【佯疾】${cardFullName(card)}没有合法目标`)
                return
            }
        } else if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) {
            targets = [general]
        } else {
            return
        }
    } else if (card.category === CardCategory.TRICK) {
        const noTarget = ['draw_two', 'barbarians', 'arrows', 'peach_garden', 'harvest'].includes(String(card.name))
        if (!noTarget) {
            targetIndices = cardLegalTargets(state, general, card)
            if (targetIndices.length === 0) {
                addLog(state, `【${getGeneralName(general)}】【佯疾】${cardFullName(card)}没有合法目标`)
                return
            }
        } else {
            targets = state.generals.filter(g => g.alive && g !== general)
        }
    } else if (card.category !== CardCategory.EQUIPMENT) {
        return
    }
    // 装备与无目标牌直接使用；需要目标且候选多于一个时交给玩家/AI 选择
    general.hand.splice(hi, 1)
    if (targetIndices.length > 1) {
        holdBanjiCard(state, card)
        askChooseTarget(state, general, 'xunshuang_zu_banji_target', '佯疾',
            `为${cardFullName(card)}选择目标`, targetIndices, {
                xunshuang_zu_banji_cardId: card.id,
                xunshuang_zu_banji_cardName: String(card.name),
            }, true)
        return
    }
    if (targetIndices.length === 1) targets = [state.generals[targetIndices[0]]]
    finishBanjiCardUse(state, general, card, targets)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xunshuang_zu_banji_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const cardId = String(ctx.xunshuang_zu_banji_cardId ?? '')
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        const card = takeBanjiCard(state, cardId)
        if (card && general.alive) general.hand.push(card)
        return
    }
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive) {
        return { error: '请选择合法目标' }
    }
    state.pendingResponseQueue.shift()
    const card = takeBanjiCard(state, cardId)
    if (!card) return
    finishBanjiCardUse(state, general, card, [state.generals[idx]])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_BANJI_LE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const target = state.generals[state.activeGeneralIndex]
    if (!target?.alive) return
    if (general.hand.length === 0) return
    // 将哪张牌当【乐不思蜀】由玩家自己选，不再按价值代选
    askPickCard(state, general, `${ASK_BANJI_LE}_pick`, '佯疾',
        `选择一张手牌当【乐不思蜀】对【${getGeneralName(target)}】使用`, {
            count: 1, mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { mandatory: true, xunshuang_zu_banji_targetIndex: state.activeGeneralIndex },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_BANJI_LE}_pick`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[Number(ctx.xunshuang_zu_banji_targetIndex)]
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张手牌' }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    state.pendingResponseQueue.shift()
    if (!target?.alive) return
    const sentId = ids[0]
    const hi = general.hand.findIndex(c => c.id === sentId)
    if (hi < 0) return
    const sent = general.hand.splice(hi, 1)[0]
    discardCardsOf(state, general, [sent])
    const leCard: Card = {
        id: `xunshuang_banji_le_${state.turnSerial ?? 0}_${sent.id}`,
        name: TrickCardName.OVERINDULGENCE, category: CardCategory.TRICK, trickType: TrickType.DELAYED,
        suit: sent.suit, value: sent.value, virtual: true,
    } as Card
    target.judgeZone.push(leCard)
    addLog(state, `【${getGeneralName(general)}】【佯疾】将${cardFullName(sent)}当【乐不思蜀】对【${getGeneralName(target)}】使用`)
}) as ResponseHandler)

/** 清励：每回合结束时（由 turn-end-phase 统一调用一次，作用对象为持有者自己） */
export function maybeXunshuangQingliAll(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, QINGLI)) continue
        if (g.qingliTurn === state.turnSerial) continue
        g.qingliTurn = state.turnSerial
        const lost = g.maxHp - g.hp
        const target = Math.min(5, Math.max(0, lost))
        const need = target - g.hand.length
        if (need <= 0) continue
        const drawn = drawForGeneral(state, g, need)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【清励】将手牌摸至${target}张（摸${drawn.length}张）`)
    }
}

// ═════════════════════════════════════════════════════════════
// 族荀粲
// ═════════════════════════════════════════════════════════════

const FUSHEN = 'xuncan_zu_fushen'
const SHANGSHEN = 'xuncan_zu_shangshen'
const FENCHAI = 'xuncan_zu_fenchai'
const ASK_FUSHEN_TARGET = 'xuncan_zu_fushen_target'
const ASK_FUSHEN_MODE = 'xuncan_zu_fushen_mode'

const runFushen: SkillHandler = (state, general) => {
    if (!hasSkill(general, FUSHEN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【熨身】只能在你的出牌阶段发动' }
    }
    if (general.skillsUsedThisTurn.includes(FUSHEN)) return { error: '本回合已发动过【熨身】' }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '【熨身】：没有其他角色' }
    general.skillsUsedThisTurn.push(FUSHEN)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUSHEN_TARGET, skillName: '熨身',
            description: '令一名其他角色回复1点体力，然后选择：其视为对你使用一张冰【杀】，或视为对其使用一张冰【杀】',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【熨身】`)
    return undefined
}
registerSkillHandler(FUSHEN, runFushen)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUSHEN_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return
    if (target.hp < target.maxHp) recoverHp(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【熨身】令【${getGeneralName(target)}】回复1点体力`)
    // 分钗：首次成为技能目标的异性角色（同性目标不算）
    const tGender = getGeneralById(target.generalId)?.gender
    const selfGender = getGeneralById(general.generalId)?.gender
    if (!general.fenchaiSeen && tGender && selfGender && tGender !== selfGender) {
        general.fenchaiSeen = true
        general.fenchaiFirst = tIdx
    }
    general.fushenTarget = tIdx
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUSHEN_MODE, skillName: '熨身',
            description: '选择一项：1.其视为对你使用一张冰【杀】；2.视为对其使用一张冰【杀】',
            options: [
                { action: 'self', label: '其视为对你使用一张冰【杀】' },
                { action: 'other', label: '视为对其使用一张冰【杀】' },
            ],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUSHEN_MODE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const tIdx = general.fushenTarget
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    general.fushenTarget = undefined
    if (!target?.alive) return
    const user = action === 'self' ? target : general
    const victim = action === 'self' ? general : target
    const vc = makeVirtualCard(state, user, 'xuncan_fushen_ice', {
        name: BasicCardName.ICE_SLASH, category: CardCategory.BASIC, nature: 'ice',
    } as Partial<Card> & { name: string })
    addLog(state, `【${getGeneralName(user)}】视为对【${getGeneralName(victim)}】使用一张冰【杀】（熨身）`)
    const outcome = deps.dispatchCardUse(state, user, vc, -1, [victim])
    if (outcome && 'error' in outcome) addLog(state, `【熨身】冰【杀】使用失败：${outcome.error}`)
}) as ResponseHandler)

// 伤神：每回合第一次有角色受到属性伤害后（可选；按【闪电】判定流程处理，受【分钗】影响）
registerDamageAftershock('afterDamageAny', 25, ({ state, target, nature, amount }) => {
    if (amount <= 0) return
    if (nature !== 'fire' && nature !== 'thunder' && nature !== 'ice') return
    const owner = state.generals.find(g => g.alive && hasSkill(g, SHANGSHEN))
    if (!owner) return
    if (owner.shangshenTurn === state.turnSerial) return
    // 每回合只有第一次属性伤害会给出询问；不发动也不再补触发
    owner.shangshenTurn = state.turnSerial
    const targetIdx = indexOfGeneral(state, target)
    if (targetIdx < 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: SHANGSHEN,
            skillName: '伤神',
            description: `本回合首次有角色受到属性伤害：可执行一次【闪电】判定，并令【${getGeneralName(target)}】将手牌摸至四张`,
            options: [
                { action: 'confirm', label: '发动【伤神】' },
                { action: 'decline', label: '不发动' },
            ],
            xuncan_zu_shangshen_ownerIndex: indexOfGeneral(state, owner),
            xuncan_zu_shangshen_targetIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【伤神】可发动：执行【闪电】判定，令【${getGeneralName(target)}】将手牌摸至四张`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SHANGSHEN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const ctx = pendingCtx(pending)
    const ownerIdx = (ctx.xuncan_zu_shangshen_ownerIndex as number) ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    const targetIdx = ctx.xuncan_zu_shangshen_targetIndex as number | undefined
    if (!owner?.alive || targetIdx === undefined || !state.generals[targetIdx]?.alive) return
    addLog(state, `【${getGeneralName(owner)}】【伤神】发动：执行【闪电】判定，令【${getGeneralName(state.generals[targetIdx])}】将手牌摸至四张`)
    // 走统一技能判定流程：分钗的♥/♠改写、耽道、天妒等都在这里生效
    performSkillJudge(state, owner, 'shangshen', '伤神', { xuncan_zu_shangshen_targetIndex: targetIdx })
}) as ResponseHandler)

void FENCHAI

// ═════════════════════════════════════════════════════════════
// 族陆昙
// ═════════════════════════════════════════════════════════════

const KUQU = 'lutan_zu_kuqu'
const ANLIU = 'lutan_zu_anliu'
const ASK_KUQU = 'lutan_zu_kuqu'
const ASK_KUQU_DISCARD = 'lutan_zu_kuqu_discard'
const ASK_ANLIU_TARGET = 'lutan_zu_anliu_target'

export function maybeLutanKuquStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, KUQU)) return
    if (general.kuquTurn === state.turnSerial) return
    general.kuquTurn = state.turnSerial
    general.kuquItemsTurn = []
    // 满体力时不能选择回复体力项（包含 3 的组合与单独 3 一并隐藏）
    const allOptions = [
        { action: '12', label: '1+2：弃两张牌并受到1点伤害' },
        { action: '13', label: '1+3：弃两张牌并回复1点体力' },
        { action: '23', label: '2+3：受到1点伤害并回复1点体力' },
        { action: '1', label: '1：弃置至多两张牌' },
        { action: '2', label: '2：受到1点伤害' },
        { action: '3', label: '3：回复1点体力' },
        { action: 'decline', label: '不发动' },
    ]
    const options = general.hp >= general.maxHp
        ? allOptions.filter(o => !o.action.includes('3'))
        : allOptions
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_KUQU, skillName: '款曲',
            description: '出牌阶段开始时，可执行至多两项：1.弃置至多两张牌；2.受到1点伤害；3.回复1点体力',
            options,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【款曲】`)
}

interface KuquChain {
    ownerIndex: number
    actorIndex: number
    items: number[]
    then: 'owner-check' | 'finish'
}

function kuquCardsOf(actor: GeneralInstance): Card[] {
    return [...actor.hand, ...equipCardsOf(actor)]
}

/** 款曲：依次执行项（1 弃牌需执行者自选，通过选牌询问异步续接；2/3 立即结算） */
function runKuquChain(state: GameState, chain: KuquChain): void {
    const items = [...chain.items]
    const owner = state.generals[chain.ownerIndex]
    const actor = state.generals[chain.actorIndex]
    while (items.length > 0) {
        if (!actor?.alive) break
        const item = items.shift()!
        if (item === 1) {
            const pool = kuquCardsOf(actor)
            if (pool.length === 0) continue
            askPickCard(state, actor, ASK_KUQU_DISCARD, '款曲', '选择至多两张牌弃置（可不选）', {
                count: Math.min(2, pool.length),
                mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    minCount: 0, maxCount: Math.min(2, pool.length),
                    mandatory: false, allowEquip: true,
                    lutan_zu_kuqu_chain_owner: chain.ownerIndex,
                    lutan_zu_kuqu_chain_actor: chain.actorIndex,
                    lutan_zu_kuqu_chain_rest: items,
                    lutan_zu_kuqu_chain_then: chain.then,
                },
            })
            return
        }
        if (item === 2) {
            addLog(state, `【款曲】令【${getGeneralName(actor)}】受到1点伤害`)
            dealDamage(state, null, actor, 1)
        } else if (item === 3) {
            addLog(state, `【款曲】令【${getGeneralName(actor)}】回复1点体力`)
            if (actor.hp < actor.maxHp) recoverHp(state, actor, 1)
        }
    }
    if (chain.then === 'owner-check') kuquAfterOwnerItems(state, owner)
}

/** 款曲：自己执行完所选项目后，若手牌数等于体力值，则选一名其他角色获得其一张牌并令其执行剩余项 */
function kuquAfterOwnerItems(state: GameState, owner: GeneralInstance | undefined): void {
    if (!owner?.alive) return
    if (owner.hand.length !== owner.hp) return
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== owner && (g.hand.length > 0 || equipCardsOf(g).length > 0))
        .map(({ i }) => i)
    if (others.length === 0) return
    const remain = [1, 2, 3].filter(i => !(owner.kuquItemsTurn ?? []).includes(i))
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: `${ASK_KUQU}_target`, skillName: '款曲',
            description: '你手牌数等于体力值：选择一名角色，获得其一张牌，然后其依次执行剩余项',
            candidateIndices: others,
            lutan_zu_kuqu_remainItems: remain,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_KUQU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'decline') return
    const items = [...new Set(action.split('').map(Number).filter(n => n >= 1 && n <= 3))].sort((a, b) => a - b)
    if (items.length === 0) return
    if (items.length > 2) return { error: '至多执行两项' }
    if (items.includes(3) && general.hp >= general.maxHp) return { error: '满体力时不能选择回复体力' }
    general.kuquItemsTurn = [...items]
    runKuquChain(state, {
        ownerIndex: indexOfGeneral(state, general),
        actorIndex: indexOfGeneral(state, general),
        items,
        then: 'owner-check',
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_KUQU_DISCARD, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length > 2) return { error: '至多弃置两张牌' }
    const pool = new Map(kuquCardsOf(general).map(c => [c.id, c]))
    if (!ids.every(id => pool.has(id))) return { error: '只能弃置自己的牌' }
    state.pendingResponseQueue.shift()
    let discarded = 0
    for (const id of ids) {
        const res = removeCardFromHandOrEquip(state, general, id)
        if (res && typeof res === 'object' && 'error' in res) continue
        discarded += 1
    }
    if (discarded > 0) addLog(state, `【${getGeneralName(general)}】弃置${discarded}张牌`)
    runKuquChain(state, {
        ownerIndex: Number(ctx.lutan_zu_kuqu_chain_owner ?? indexOfGeneral(state, general)),
        actorIndex: Number(ctx.lutan_zu_kuqu_chain_actor ?? indexOfGeneral(state, general)),
        items: [...((ctx.lutan_zu_kuqu_chain_rest as number[] | undefined) ?? [])],
        then: (ctx.lutan_zu_kuqu_chain_then as 'owner-check' | 'finish' | undefined) ?? 'finish',
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ASK_KUQU}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = ctx.candidateIndices ?? []
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (targetIdx === undefined || !candidates.includes(targetIdx)) return { error: '请选择一名合法角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const remain = ctx.lutan_zu_kuqu_remainItems ?? []
    const pool = kuquCardsOf(target)
    if (pool.length === 0) {
        runKuquChain(state, {
            ownerIndex: indexOfGeneral(state, general), actorIndex: targetIdx, items: [...remain], then: 'finish',
        })
        return
    }
    askPickCard(state, general, `${ASK_KUQU}_pick`, '款曲',
        `选择获得【${getGeneralName(target)}】的一张牌`, {
            count: 1, mode: 'snatch',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, mandatory: true, lutan_zu_kuqu_targetIndex: targetIdx, lutan_zu_kuqu_remainItems: remain },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_KUQU}_pick`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[Number(ctx.lutan_zu_kuqu_targetIndex)]
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张牌' }
    if (!target?.alive) { state.pendingResponseQueue.shift(); return }
    const pool = new Set([...target.hand, ...equipCardsOf(target)].map(c => c.id))
    if (!ids.every(id => pool.has(id))) return { error: '只能选择目标区域里的牌' }
    state.pendingResponseQueue.shift()
    const cardId = ids[0]
    const handIdx = target.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) {
        const [card] = target.hand.splice(handIdx, 1)
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【款曲】获得【${getGeneralName(target)}】一张牌`)
    } else {
        for (const slot of Object.keys(target.equip) as Array<keyof typeof target.equip>) {
            if (target.equip[slot]?.id === cardId) {
                const card = target.equip[slot] as Card
                target.equip[slot] = undefined as any
                general.hand.push(card)
                addLog(state, `【${getGeneralName(general)}】【款曲】获得【${getGeneralName(target)}】一张装备牌`)
                break
            }
        }
    }
    const remain = ctx.lutan_zu_kuqu_remainItems ?? []
    runKuquChain(state, {
        ownerIndex: indexOfGeneral(state, general),
        actorIndex: indexOfGeneral(state, target),
        items: [...remain],
        then: 'finish',
    })
}) as ResponseHandler)

// 暗流：受到伤害后（无每回合次数限制）
registerDamageAftershock('afterDamageAliveAsk', 31, ({ state, target, amount }) => {
    if (amount <= 0) return
    const owner = target
    if (!owner.alive || !hasSkill(owner, ANLIU)) return
    const x = resolveSkillX(state, owner, ANLIU, 'x',
        Math.min(5, state.generals.filter(g => g.alive && g.hand.length === owner.hand.length).length))
    if (x <= 0) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (g.hand.length > 0 || equipCardsOf(g).length > 0))
        .map(({ i }) => i)
    if (cands.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_ANLIU_TARGET, skillName: '暗流',
            description: `令至多${x}名角色各弃置一张牌，然后你摸${x}张牌`,
            candidateIndices: cands,
            multi: true,
            maxPicks: Math.min(x, cands.length),
            lutan_zu_anliu_x: x,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【暗流】`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ANLIU_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const ctx = pendingCtx(pending)
    const maxPicks = Number(ctx.maxPicks ?? 0)
    const x = Math.max(0, Number(ctx.lutan_zu_anliu_x ?? maxPicks))
    if (x <= 0) return
    const picked = ((data.targetIndices ?? []) as number[]).filter((i, k, arr) => arr.indexOf(i) === k).slice(0, maxPicks)
    // 摸牌数按发动时的原始 X 结算，不因实际弃牌数减少
    askAnliuDiscardNext(state, general, picked, 0, x)
}) as ResponseHandler)

/** 暗流：被选中的角色依次自己选一张牌弃置，全部弃完后暗流拥有者摸 X 张 */
function askAnliuDiscardNext(
    state: GameState,
    owner: GeneralInstance,
    picked: number[],
    pos: number,
    x: number,
): void {
    while (pos < picked.length) {
        const target = state.generals[picked[pos]]
        if (target?.alive) {
            const pool = [...target.hand, ...equipCardsOf(target)]
            if (pool.length > 0) {
                askPickCard(state, target, `${ASK_ANLIU_TARGET}_discard`, '暗流',
                    '选择弃置自己的一张牌', {
                        count: 1, mode: 'discard',
                        candidateCardIds: pool.map(c => c.id),
                        immediate: true,
                        extra: {
                            allowEquip: true, mandatory: true,
                            lutan_zu_anliu_ownerIndex: indexOfGeneral(state, owner),
                            lutan_zu_anliu_picked: picked, lutan_zu_anliu_pos: pos, lutan_zu_anliu_x: x,
                        },
                    })
                return
            }
        }
        pos += 1
    }
    const drawn = drawForGeneral(state, owner, x)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【暗流】令${picked.length}名角色各弃置一张牌，摸${drawn.length}张牌`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_ANLIU_TARGET}_discard`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择弃置一张牌' }
    const pool = new Set([...general.hand, ...equipCardsOf(general)].map(c => c.id))
    if (!ids.every(id => pool.has(id))) return { error: '只能选择自己的牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, ids[0])
    if (removed && typeof removed === 'object' && 'error' in removed) return
    const owner = state.generals[Number(ctx.lutan_zu_anliu_ownerIndex)]
    const picked = ctx.lutan_zu_anliu_picked ?? []
    if (!owner?.alive) return
    askAnliuDiscardNext(state, owner, picked, Number(ctx.lutan_zu_anliu_pos ?? 0) + 1, Number(ctx.lutan_zu_anliu_x ?? picked.length))
}) as ResponseHandler)

void currentRound
void registerAutoExecute
void TurnPhase
void loseHp
registerPhaseEndHook((state) => {
    for (const g of state.generals) {
        if (g.alive && hasSkill(g, 'xunshuang_zu_banji')) maybeXunshuangBanjiPhaseEnd(state, g)
    }
})

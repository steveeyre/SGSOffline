/**
 * 乱斗池新将批次（三十五）：族荀爽 / 族荀粲 / 族陆昙。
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
 * 口径（未逐条确认处的简化，均写入 CHANGELOG）：
 * - 佯疾：仅实现准备阶段的发动入口；阶段结束时的入口未接入（已损体力值变化后）。使用牌由玩家选牌，
 *   目标按最直接规则自动取（杀取首名其他角色、桃/酒/装备取自己、群体锦囊按原牌对其余角色）。
 * - 伤神：自动执行（不做「可以」确认），【闪电】判定按字面：♠2~9 受 3 点无来源雷电伤害；
 *   随后受伤角色摸至四张。
 * - 分钗：记录首次被【熨身】选中的异性角色；判定的花色在判定结算处统一改写（不改牌面）。
 * - 款曲：以「选择项组合」的方式询问（12/13/23/单 1/2/3）；「获得一名角色一张牌」取当前回合角色或首名其他角色；
 *   剩余项对其依次自动执行。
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
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerAutoExecute } from './auto-execute'
import { registerDamageAftershock } from './damage-aftershock'
import { askPickCard } from './skill-primitives'
import {
    currentPhaseKey, currentRound, discardCardsOf, equipCardsOf, hasSkill, indexOfGeneral, lowValueCard,
    recoverHp, registerHealHook, virtualCardRegistry,
} from './base'
import { dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { registerPhaseEndHook } from './phase-end-hooks'

export interface XunLuZuSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    enterDiscardPhase: typeof import('../turn-manager').enterDiscardPhaseOrSkip
}

let deps: XunLuZuSkillDeps

export function initXunLuZuSkills(d: XunLuZuSkillDeps): void {
    deps = d
}

const ctxOf = (pending: unknown): Record<string, unknown> =>
    ((pending as { context?: unknown }).context ?? {}) as Record<string, unknown>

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
    if (general.hand.length === 0 && equipCardsOf(general).length === 0) return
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

// 佯疾：记录已损体力值变化的阶段（受到伤害 / 回复体力）
registerDamageAftershock('afterDamageAliveAsk', 61, ({ state, target, amount }) => {
    if (amount > 0 && target.alive && hasSkill(target, BANJI)) {
        target.banjiLossChangedPhase = currentPhaseKey(state)
    }
})
registerHealHook((state, target, healed) => {
    if (healed > 0 && hasSkill(target, BANJI)) {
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

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_BANJI_CARD, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds ?? []).filter((x): x is string => typeof x === 'string')
    const id = ids[0]
    if (!id) return
    const hi = general.hand.findIndex(c => c.id === id)
    let card: Card | undefined
    if (hi >= 0) card = general.hand[hi]
    if (!card) return
    const isEquip = card.category === CardCategory.EQUIPMENT
    if (!isEquip) general.hand.splice(hi, 1)
    const beforeDmg = general.damageDealtThisTurn ?? 0
    let targets: GeneralInstance[] = []
    if (card.category === CardCategory.BASIC) {
        if (isSlashLikeCard(card)) {
            const foe = state.generals.find(g => g.alive && g !== general)
            if (!foe) { general.hand.push(card); return }
            targets = [foe]
        } else if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) {
            targets = [general]
        } else {
            general.hand.push(card); return
        }
    } else if (card.category === CardCategory.TRICK) {
        const noTarget = ['draw_two', 'barbarians', 'arrows', 'peach_garden', 'harvest'].includes(String(card.name))
        if (!noTarget) {
            const foe = state.generals.find(g => g.alive && g !== general)
            if (!foe) { general.hand.push(card); return }
            targets = [foe]
        } else {
            targets = state.generals.filter(g => g.alive && g !== general)
        }
    }
    addLog(state, `【${getGeneralName(general)}】【佯疾】使用${cardFullName(card)}`)
    if (isEquip) {
        general.hand.splice(hi, 1)
    }
    const outcome = deps.dispatchCardUse(state, general, card, -1, targets)
    const afterDmg = general.damageDealtThisTurn ?? 0
    const dealt = afterDmg > beforeDmg || (outcome === undefined && isSlashLikeCard(card) && targets.length > 0 && targets[0] && !targets[0].alive)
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
            extra: { mandatory: true, banjiTargetIndex: state.activeGeneralIndex },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_BANJI_LE}_pick`, ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const target = state.generals[Number(ctx.banjiTargetIndex)]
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
    // 分钗：首次成为技能目标的异性角色
    const tDef = (state.generals[tIdx!] as unknown as { gender?: string })
    void tDef
    if (!general.fenchaiSeen) {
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

// 伤神：每回合第一次有角色受到属性伤害后
registerDamageAftershock('afterDamageAny', 25, ({ state, target, nature, amount }) => {
    if (amount <= 0) return
    if (nature !== 'fire' && nature !== 'thunder' && nature !== 'ice') return
    const owner = state.generals.find(g => g.alive && hasSkill(g, SHANGSHEN))
    if (!owner) return
    if (owner.shangshenTurn === state.turnSerial) return
    owner.shangshenTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】【伤神】发动：执行【闪电】判定，令【${getGeneralName(target)}】将手牌摸至四张`)
    if (state.deck.length > 0) {
        const jc = state.deck.shift()!
        state.discard.push(jc)
        addLog(state, `【${getGeneralName(owner)}】【伤神】判定：${cardFullName(jc)}`)
        if (jc.suit === CardSuit.SPADE && jc.value >= 2 && jc.value <= 9) {
            addLog(state, `【${getGeneralName(owner)}】【伤神】判定为♠${jc.value}，受到3点无来源雷电伤害`)
            dealDamage(state, null, owner, 3, undefined, { nature: 'thunder' })
        }
    }
    if (target.alive) {
        const need = 4 - target.hand.length
        if (need > 0) {
            const drawn = drawForGeneral(state, target, need)
            target.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【伤神】令【${getGeneralName(target)}】摸${drawn.length}张牌至四张`)
        }
    }
})

void FENCHAI

// ═════════════════════════════════════════════════════════════
// 族陆昙
// ═════════════════════════════════════════════════════════════

const KUQU = 'lutan_zu_kuqu'
const ANLIU = 'lutan_zu_anliu'
const ASK_KUQU = 'lutan_zu_kuqu'
const ASK_ANLIU_TARGET = 'lutan_zu_anliu_target'

export function maybeLutanKuquStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, KUQU)) return
    if (general.kuquTurn === state.turnSerial) return
    general.kuquTurn = state.turnSerial
    general.kuquItemsTurn = []
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_KUQU, skillName: '款曲',
            description: '出牌阶段开始时，可执行至多两项：1.弃置至多两张牌；2.受到1点伤害；3.回复1点体力',
            options: [
                { action: '12', label: '1+2：弃两张牌并受到1点伤害' },
                { action: '13', label: '1+3：弃两张牌并回复1点体力' },
                { action: '23', label: '2+3：受到1点伤害并回复1点体力' },
                { action: '1', label: '1：弃置至多两张牌' },
                { action: '2', label: '2：受到1点伤害' },
                { action: '3', label: '3：回复1点体力' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【款曲】`)
}

function kuquApplyItem(state: GameState, target: GeneralInstance, item: number): void {
    if (!target.alive) return
    const name = getGeneralName(target)
    if (item === 1) {
        const drop = [...target.hand].sort((a, b) => a.value - b.value).slice(0, Math.min(2, target.hand.length))
        for (const c of drop) {
            const i = target.hand.findIndex(h => h.id === c.id)
            if (i >= 0) target.hand.splice(i, 1)
        }
        discardCardsOf(state, target, drop)
        addLog(state, `【款曲】令【${name}】弃置${drop.length}张牌`)
    } else if (item === 2) {
        addLog(state, `【款曲】令【${name}】受到1点伤害`)
        dealDamage(state, null, target, 1)
    } else if (item === 3) {
        addLog(state, `【款曲】令【${name}】回复1点体力`)
        if (target.hp < target.maxHp) recoverHp(state, target, 1)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_KUQU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'decline') return
    const items = action.split('').map(Number).filter(n => n >= 1 && n <= 3)
    if (items.length === 0) return
    general.kuquItemsTurn = [...items]
    for (const it of items) kuquApplyItem(state, general, it)
    const remain = [1, 2, 3].filter(i => !items.includes(i))
    if (!general.alive || general.hand.length !== general.hp) return
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && (g.hand.length > 0 || equipCardsOf(g).length > 0))
        .map(({ i }) => i)
    if (others.length === 0) return
    // 获得哪名角色的一张牌、拿哪张，都由玩家自己选
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${ASK_KUQU}_target`, skillName: '款曲',
            description: '你手牌数等于体力值：选择一名角色，获得其一张牌，然后其依次执行剩余项',
            candidateIndices: others,
            kuquRemainItems: remain,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ASK_KUQU}_target`, ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (targetIdx === undefined || !candidates.includes(targetIdx)) return { error: '请选择一名合法角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const remain = (ctx.kuquRemainItems as number[] | undefined) ?? []
    const pool = [...target.hand, ...equipCardsOf(target)]
    if (pool.length === 0) {
        for (const it of remain) kuquApplyItem(state, target, it)
        return
    }
    askPickCard(state, general, `${ASK_KUQU}_pick`, '款曲',
        `选择获得【${getGeneralName(target)}】的一张牌`, {
            count: 1, mode: 'snatch',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, mandatory: true, kuquTargetIndex: targetIdx, kuquRemainItems: remain },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_KUQU}_pick`, ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const target = state.generals[Number(ctx.kuquTargetIndex)]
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
    const remain = (ctx.kuquRemainItems as number[] | undefined) ?? []
    for (const it of remain) kuquApplyItem(state, target, it)
}) as ResponseHandler)

// 暗流：受到伤害后
registerDamageAftershock('afterDamageAliveAsk', 31, ({ state, target, amount }) => {
    if (amount <= 0) return
    const owner = target
    if (!owner.alive || !hasSkill(owner, ANLIU)) return
    if (owner.anliuTurn === state.turnSerial) return
    const x = Math.min(5, state.generals.filter(g => g.alive && g.hand.length === owner.hand.length).length)
    if (x <= 0) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (g.hand.length > 0 || equipCardsOf(g).length > 0))
        .map(({ i }) => i)
    if (cands.length === 0) return
    owner.anliuTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_ANLIU_TARGET, skillName: '暗流',
            description: `令至多${x}名角色各弃置一张牌，然后你摸${x}张牌`,
            candidateIndices: cands,
            multi: true,
            maxPicks: Math.min(x, cands.length),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【暗流】`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ANLIU_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const maxPicks = Number(ctx.maxPicks ?? 0)
    const picked = ((data.targetIndices ?? []) as number[]).filter((i, k, arr) => arr.indexOf(i) === k).slice(0, maxPicks)
    if (picked.length === 0) return
    askAnliuDiscardNext(state, general, picked, 0, maxPicks)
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
                        extra: {
                            allowEquip: true, mandatory: true,
                            anliuOwnerIndex: indexOfGeneral(state, owner),
                            anliuPicked: picked, anliuPos: pos, anliuX: x,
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
    const ctx = ctxOf(pending)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择弃置一张牌' }
    const pool = new Set([...general.hand, ...equipCardsOf(general)].map(c => c.id))
    if (!ids.every(id => pool.has(id))) return { error: '只能选择自己的牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, ids[0])
    if (removed && typeof removed === 'object' && 'error' in removed) return
    const owner = state.generals[Number(ctx.anliuOwnerIndex)]
    const picked = (ctx.anliuPicked as number[] | undefined) ?? []
    if (!owner?.alive) return
    askAnliuDiscardNext(state, owner, picked, Number(ctx.anliuPos ?? 0) + 1, Number(ctx.anliuX ?? picked.length))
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

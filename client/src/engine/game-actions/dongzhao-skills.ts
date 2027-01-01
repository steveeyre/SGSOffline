import { enterDiscardPile } from './card-loss-hooks'
/**
 * 董昭。4 体力 · 魏。
 *
 * 妙略①：游戏开始时获得两张【瞒天过海】——衍生牌，只在董昭手里生成，不进牌堆。
 * 妙略②：受到伤害后，二选一：摸两张牌 / 从牌堆或弃牌堆获得一张指定牌名的
 *   【过河拆桥】·【无懈可击】·【无中生有】。
 * 迎驾：限定技，一名角色的回合结束后，若你本回合使用了至少两张同名锦囊牌，
 *   可弃置一张手牌，令一名角色执行一个额外回合；该额外回合开始时其摸两张牌。
 *   「同名」按董昭本回合实际使用过的锦囊牌名计数（`dongzhaoTrickUses` 随回合号刷新）。
 *
 * 【瞒天过海】的结算也放在本文件：取一张（TRICK_TARGET_CARD_PICK）→ 交一张
 * （SKILL_GIVE_CARDS）逐目标进行，与爬塔模式的【推心置腹】同构。锦囊的无懈窗口在
 * `card-play` 的 resolveTrickMantian 里只开一次（一张牌一次无懈），之后的目标在这里续跑。
 *
 * 依赖方向：只依赖 base / deck / 判定层，不 import index；回合推进走注入的 advanceTurnGuarded。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { noteDeckDraws } from '../combat-stats'
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    checkTuntian, clearEquipSlot, getDiscardPileCards, hasCardInArea, hasSkill, indexOfGeneral, triggerXiaoji,
} from './base'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { askPickCard } from './skill-primitives'
import { pendingCtx } from '../pending-context'

export const MIAOLUE = 'dongzhao_miaolue'
export const YINGJIA = 'dongzhao_yingjia'

const ASK_MIAOLUE = 'dongzhao_miaolue'
const PICK_YINGJIA_COST = 'dongzhao_yingjia_cost'
const PICK_YINGJIA_TARGET = 'dongzhao_yingjia_target'

/** 装备栏顺序：取牌时按固定顺序遍历，保证日志与随机结果稳定 */
const EQUIP_SLOTS = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const

/** 妙略②可指定的三个牌名 */
const MIAOLUE_NAMES = [
    TrickCardName.DISMANTLE,
    TrickCardName.NEGATE,
    TrickCardName.DRAW_TWO,
] as const

let advanceTurnGuardedImpl: (state: GameState) => void = () => {}

export function initDongzhaoSkills(deps: { advanceTurnGuarded: (state: GameState) => void }): void {
    advanceTurnGuardedImpl = deps.advanceTurnGuarded
}

function hasMiaolue(g: GeneralInstance): boolean {
    return hasSkill(g, MIAOLUE)
}

function hasYingjia(g: GeneralInstance): boolean {
    return hasSkill(g, YINGJIA)
}

/** 造一张【瞒天过海】衍生牌 */
function makeMantianCard(state: GameState, n: number): Card {
    return {
        id: `mantian_${state.log.length}_${n}_${state.turnSerial ?? 0}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.TRICK,
        name: TrickCardName.MANTIAN_GUOHAI,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
}

/** 妙略①：游戏开始时获得两张【瞒天过海】 */
export function initDongzhaoMiaolueState(state: GameState, onlyIndex?: number): void {
    for (let i = 0; i < state.generals.length; i++) {
        if (onlyIndex !== undefined && i !== onlyIndex) continue
        const general = state.generals[i]
        if (!general.alive || !hasMiaolue(general)) continue
        if (onlyIndex === undefined && general.generalPile?.some(c => c.name === 'mantian_guohai')) continue
        if (general.miaolueStarted) continue
        general.miaolueStarted = true
        const cards = [makeMantianCard(state, 0), makeMantianCard(state, 1)]
        general.hand.push(...cards)
        addLog(state, `【${getGeneralName(general)}】【妙略】游戏开始时获得两张【瞒天过海】`)
    }
}

/** 妙略②：受到伤害后，摸两张牌或按牌名从牌堆 / 弃牌堆取一张 */
registerDamageAftershock('afterDamageAlive', 900, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive || !hasMiaolue(target)) return
    if (state.pendingResponseQueue.some(p => p.context?.skillId === ASK_MIAOLUE)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: ASK_MIAOLUE,
            skillName: '妙略',
            description: '选择一项：摸两张牌，或从牌堆/弃牌堆获得一张指定牌名的【过河拆桥】/【无懈可击】/【无中生有】',
            options: [
                { action: 'draw2', label: '摸两张牌' },
                { action: 'dismantle', label: '获得【过河拆桥】' },
                { action: 'negate', label: '获得【无懈可击】' },
                { action: 'draw_two', label: '获得【无中生有】' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【妙略】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_MIAOLUE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'decline') return
    if (action === 'draw2' || !(MIAOLUE_NAMES as readonly string[]).includes(action)) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【妙略】摸 ${drawn.length} 张牌`)
        return
    }
    const want = action
    const fromDeck = state.deck.findIndex(c => c.name === want)
    const discardCard = fromDeck < 0 ? getDiscardPileCards(state).find(c => c.name === want) : undefined
    const fromDiscard = discardCard ? state.discard.findIndex(c => c.id === discardCard.id) : -1
    if (fromDeck < 0 && fromDiscard < 0) {
        addLog(state, `【${getGeneralName(general)}】【妙略】牌堆与弃牌堆里没有【${{ dismantle: '过河拆桥', negate: '无懈可击', draw_two: '无中生有' }[want] ?? want}】，改摸两张牌`)
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        return
    }
    const card = fromDeck >= 0
        ? state.deck.splice(fromDeck, 1)[0]
        : state.discard.splice(fromDiscard, 1)[0]
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【妙略】从${fromDeck >= 0 ? '牌堆' : '弃牌堆'}获得一张${cardFullName(card)}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────
// 【瞒天过海】结算
// ─────────────────────────────────────────────

/** 把「下一个目标」的取牌询问压进队列；没有可结算目标时直接结束 */
export function pushMantianStep(
    state: GameState,
    user: GeneralInstance,
    targetIndex: number,
    rest: number[],
): void {
    const target = state.generals[targetIndex]
    if (!target?.alive || !hasCardInArea(target)) {
        if (target) {
            addLog(state, `【${getGeneralName(target)}】区域里没有牌，【瞒天过海】对其无事发生`)
        }
        const next = rest[0]
        if (next === undefined) return
        pushMantianStep(state, user, next, rest.slice(1))
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'dongzhao_mantian_pick',
            trickType: 'mantian',
            label: '瞒天过海',
            targetIndex,
            dongzhao_mantian_pick_rest: rest,
            description: `获得【${getGeneralName(target)}】区域内的一张牌`,
        },
    })
}

/** respond-confirm 的 'mantian' 分支：从延迟效果进入第一个目标的取牌 */
export function executeDeferredMantian(
    state: GameState,
    user: GeneralInstance,
    targetIndex: number,
    rest: number[],
): void {
    pushMantianStep(state, user, targetIndex, rest)
}

/** 取牌：董昭从目标区域内拿走一张，然后必须交给其一张手牌 */
registerSkillResponse(ResponseType.TRICK_TARGET_CARD_PICK, 'dongzhao_mantian_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[ctx.targetIndex ?? -1]
    const rest = ctx.dongzhao_mantian_pick_rest ?? []
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        pushMantianStep(state, general, rest[0] ?? -1, rest.slice(1))
        return
    }
    let card: Card | undefined
    const action = String(data.action ?? '')
    if (action === 'judge') {
        const id = data.cardId as string | undefined
        const idx = id ? target.judgeZone.findIndex(c => c.id === id) : -1
        if (idx >= 0) card = target.judgeZone.splice(idx, 1)[0]
    } else if (action === 'hand') {
        const id = data.cardId as string | undefined
        const idx = id ? target.hand.findIndex(c => c.id === id) : -1
        card = idx >= 0 ? target.hand.splice(idx, 1)[0]
            : target.hand.length > 0 ? target.hand.shift() : undefined
    } else if ((EQUIP_SLOTS as readonly string[]).includes(action)) {
        card = clearEquipSlot(state, target, action)
    }
    if (!card) {
        // 与目标区域对不上：按「手牌 → 判定区 → 装备」的顺序兜底，避免询问卡死
        card = target.hand.shift()
            ?? target.judgeZone.shift()
            ?? EQUIP_SLOTS.map(s => clearEquipSlot(state, target, s)).find(Boolean)
    }
    state.pendingResponseQueue.shift()
    if (!card) return
    general.hand.push(card)
    triggerXiaoji(state, target)
    checkTuntian(state, target, card)
    addLog(state, `【${getGeneralName(general)}】【瞒天过海】获得【${getGeneralName(target)}】的${cardFullName(card)}`)
    // 交给其一张手牌（可以是刚拿到的那张）
    if (general.hand.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【瞒天过海】手上没有牌可交`)
        pushMantianStep(state, general, rest[0] ?? -1, rest.slice(1))
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_GIVE_CARDS,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'dongzhao_mantian_give',
            skillName: '瞒天过海',
            description: `交给【${getGeneralName(target)}】一张手牌`,
            count: 1,
            targetIndex: indexOfGeneral(state, target),
            dongzhao_mantian_pick_rest: rest,
        },
    })
}) as ResponseHandler)

/** 交牌：交给该目标一张手牌，然后处理下一个目标 */
registerSkillResponse(ResponseType.SKILL_GIVE_CARDS, 'dongzhao_mantian_give', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[ctx.targetIndex ?? -1]
    const rest = ctx.dongzhao_mantian_pick_rest ?? []
    state.pendingResponseQueue.shift()
    const given: Card[] = []
    for (const id of (data.cardIds ?? []).slice(0, 1)) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx >= 0) given.push(general.hand.splice(idx, 1)[0])
    }
    if (target?.alive && given.length > 0) {
        target.hand.push(...given)
        addLog(state, `【${getGeneralName(general)}】【瞒天过海】交给【${getGeneralName(target)}】${given.map(cardFullName).join('、')}`)
    }
    pushMantianStep(state, general, rest[0] ?? -1, rest.slice(1))
}) as ResponseHandler)

// ─────────────────────────────────────────────
// 迎驾
// ─────────────────────────────────────────────

/** 迎驾：记录本回合使用过的锦囊牌名（按回合号刷新） */
export function noteDongzhaoYingjiaTrick(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasYingjia(general)) return
    if (card.category !== CardCategory.TRICK) return
    const turn = state.turnSerial ?? 0
    if (general.dongzhaoTrickTurn !== turn) {
        general.dongzhaoTrickTurn = turn
        general.dongzhaoTrickUses = {}
    }
    const uses = { ...(general.dongzhaoTrickUses ?? {}) }
    uses[card.name] = (uses[card.name] ?? 0) + 1
    general.dongzhaoTrickUses = uses
}

/** 本回合出现的最大同名锦囊张数 */
function maxSameNameTricks(general: GeneralInstance): number {
    return Object.values(general.dongzhaoTrickUses ?? {}).reduce((m, n) => Math.max(m, n), 0)
}

/**
 * 迎驾：一名角色的回合结束后询问。
 * 返回 true 表示已挂上询问，调用方不要再往下推进回合。
 */
export function maybeDongzhaoYingjia(state: GameState): boolean {
    for (const general of state.generals) {
        if (!general.alive || !hasYingjia(general) || general.yingjiaUsed) continue
        if (general.yingjiaLastTurn === (state.turnSerial ?? 0)) continue
        if (maxSameNameTricks(general) < 2) continue
        if (general.hand.length === 0) continue
        const candidates = state.generals.map((g, idx) => (g.alive ? idx : -1)).filter(idx => idx >= 0)
        if (candidates.length === 0) continue
        general.yingjiaLastTurn = state.turnSerial ?? 0
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'dongzhao_yingjia',
                skillName: '迎驾',
                description: '弃置一张手牌，令一名角色执行一个额外的回合（该回合开始时其摸两张牌）',
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                endPhaseSkill: true,
                dongzhao_yingjia_candidates: candidates,
            },
        })
        addLog(state, `【${getGeneralName(general)}】本回合使用了至少两张同名锦囊牌，可发动【迎驾】`)
        return true
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhao_yingjia', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        advanceTurnGuardedImpl(state)
        return
    }
    const ids = general.hand.map(c => c.id)
    if (ids.length === 0) {
        advanceTurnGuardedImpl(state)
        return
    }
    general.yingjiaUsed = true
    askPickCard(state, general, PICK_YINGJIA_COST, '迎驾', '弃置一张手牌，令一名角色执行一个额外回合', {
        count: 1,
        mode: 'discard',
        candidateCardIds: ids,
        extra: { endPhaseSkill: true, dongzhao_yingjia_candidates: pendingCtx(pending).dongzhao_yingjia_candidates },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, PICK_YINGJIA_COST, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const id = (data.cardIds ?? [])[0]
    const idx = id ? general.hand.findIndex(c => c.id === id) : -1
    if (idx >= 0) {
        const [card] = general.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(general)}】【迎驾】弃置${cardFullName(card)}`)
    }
    const candidates = ctx.dongzhao_yingjia_candidates ?? []
    if (candidates.length === 0) {
        advanceTurnGuardedImpl(state)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: PICK_YINGJIA_TARGET,
            skillName: '迎驾',
            description: '选择执行额外回合的角色（该回合开始时其摸两张牌）',
            candidateIndices: candidates,
            endPhaseSkill: true,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, PICK_YINGJIA_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = data.targetIndex
        ?? (data.targetIndices as number[] | undefined)?.[0]
    if (idx === undefined || !state.generals[idx]?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    const extra = state.generals[idx]
    state.fangquanFor = idx
    state.fangquanLabel = '迎驾'
    state.fangquanDraw = 2
    addLog(state, `【${getGeneralName(general)}】【迎驾】令【${getGeneralName(extra)}】执行一个额外回合，其在该回合开始时摸两张牌`)
    if (ctx.endPhaseSkill) advanceTurnGuardedImpl(state)
}) as ResponseHandler)

/** 额外回合开始时补的摸牌（由 turn-advance 消费后清零） */
export function consumeFangquanDraw(state: GameState, general: GeneralInstance): void {
    const n = state.fangquanDraw ?? 0
    if (n <= 0) return
    state.fangquanDraw = undefined
    const drawn = drawCards(state, n)
    noteDeckDraws(state, drawn, { cause: 'card' })
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】额外回合开始时摸 ${drawn.length} 张牌（【${state.fangquanLabel ?? '额外回合'}】）`)
}

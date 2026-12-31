/**
 * 技能实现：阮瑀（兴作 / 妙弦）。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 兴作①（出牌阶段开始）：观看牌堆底三张，然后用若干张手牌替换其中等量的牌。
 *   - 描述写「若干张手牌」= 至少 1 张：替换数 k = 选中的手牌数（1~3；不想替换在确认阶段点不发动）；
 *   - 换回的手牌取观看的三张里**靠牌堆顶方向的 k 张**（`viewed.slice(0, k)`）；
 *     原文只说「其中等量」，没有点选顺序，这里是本实现约定的取法；
 *   - 选中的手牌依次压到牌堆底（先选的更靠上）。
 *
 * 兴作②（本回合的结束阶段）：令一名有手牌的角色用所有手牌替换牌堆底三张。
 *   - 目标手牌整批进牌堆底、三张进其手牌；
 *   - 若替换前目标手牌数 > 3，阮瑀失去 1 点体力（体力流失，不触发伤害）。
 *   - 只有本回合发动过兴作①才提供这个选项（`xingzuoActiveTurn` 记录回合数）。
 *
 * 妙弦①：使用一张红色手牌后，若手里已没有红色手牌（即它是「最后一张红色手牌」），摸一张。
 *   锁定，自动结算；使用装备牌同样计入，打出（响应）不算「使用」。
 *
 * 妙弦②：每回合限一次，将「最后一张黑色手牌」当任意一种普通锦囊使用。
 *   - 「最后一张黑色手牌」按字面取「手里恰有一张黑色牌」；转化前该牌进弃牌堆；
 *   - 锦囊在奇策同款面板里选，选定后再选目标（无中/南蛮/万箭/桃园/五谷/铁索不需要点目标）；
 *   - 借刀杀人分两步选目标：先选持有武器的其他角色，再选其攻击范围内的另一名角色。
 */
import {
    Card, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { drawCards } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askChooseTarget } from './damage'

export const XINGZUO = 'ruanyu_xingzuo'
export const MIAOXIAN = 'ruanyu_miaoxian'

interface RuanyuDeps {
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    loseHp: (state: GameState, general: GeneralInstance, amount: number) => void
}

let deps: RuanyuDeps = {
    executeVirtualTrick: () => undefined,
    loseHp: () => undefined,
}

export function initRuanyuSkills(d: RuanyuDeps): void {
    deps = d
}

const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
const isBlack = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB

// ═════════════════════════════════════════════════════════════
// 兴作
// ═════════════════════════════════════════════════════════════

/** 出牌阶段开始时询问【兴作】①（每个出牌阶段一次，用 actionPhaseSerial 去重） */
export function maybeXingzuoStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, XINGZUO)) return
    if (state.deck.length < 3 || general.hand.length === 0) return
    const serial = state.actionPhaseSerial ?? 0
    if (general.xingzuoSerial === serial) return
    general.xingzuoSerial = serial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XINGZUO,
            skillName: '兴作',
            description: '观看牌堆底的三张牌，用若干张手牌替换其中等量的牌（至少 1 张）；本回合结束阶段可令一名有手牌的角色用所有手牌替换牌堆底的三张牌',
            xingzuoStage: 'start',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【兴作】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XINGZUO, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    if (!general.alive || state.deck.length < 3) return
    general.xingzuoActiveTurn = state.turnSerial
    const viewed = state.deck.slice(-3)
    addLog(state, `【${getGeneralName(general)}】【兴作】观看牌堆底三张牌：${viewed.map(c => cardFullName(c)).join('、')}`)
    const handIds = general.hand.map(c => c.id)
    if (handIds.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XINGZUO,
            skillName: '兴作',
            description: `选择若干张手牌替换牌堆底的牌（至少 1 张，至多 ${Math.min(3, handIds.length)} 张）`,
            count: Math.min(3, handIds.length),
            // 文本是「用若干张手牌替换」：若干张 = 至少 1 张；不替换应在确认阶段点不发动
            minCount: 1,
            mandatory: true,
            candidateCardIds: handIds,
            ruanyu_xingzuo_viewedIds: viewed.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XINGZUO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XINGZUO)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length > 3) return { error: `至多替换 3 张（当前选了${ids.length}张）` }
    // 先整批校验，避免校验到一半把手牌拿掉
    for (const id of ids) {
        if (!general.hand.some(c => c.id === id)) return { error: '手牌中没有此牌' }
    }
    if (state.deck.length < 3) return { error: '牌堆不足三张' }
    if (ids.length === 0) return { error: '请选择至少一张手牌替换' }
    state.pendingResponseQueue.shift()
    const chosen: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        chosen.push(general.hand.splice(i, 1)[0])
    }
    // 观看的三张在入队后可能被动过（摸牌 / 判定），这里按入队时记录 id 取；取不到就退回当前牌堆底三张
    const viewedIds = ctx.ruanyu_xingzuo_viewedIds ?? []
    const bottom: Card[] = []
    for (const id of viewedIds) {
        const i = state.deck.findIndex(c => c.id === id)
        if (i >= 0) bottom.push(state.deck.splice(i, 1)[0])
    }
    while (bottom.length < 3) {
        if (state.deck.length === 0) break
        bottom.push(state.deck.pop()!)
    }
    const taken = bottom.slice(0, chosen.length)
    if (taken.length < chosen.length) {
        // 牌堆不够：把手牌放回
        general.hand.push(...chosen)
        return { error: '牌堆不足三张' }
    }
    // 换回的手牌进手牌；没换走的仍留在牌堆底（按原顺序），选中的手牌压到最底下（先选的更靠上）
    general.hand.push(...taken)
    state.deck.push(...bottom.slice(chosen.length), ...chosen)
    addLog(state, `【${getGeneralName(general)}】【兴作】将${chosen.length}张手牌置于牌堆底，换回${taken.map(c => cardFullName(c)).join('、')}`)
}) as ResponseHandler)

/** 本回合结束阶段询问【兴作】②（只有发动过①才有） */
export function maybeXingzuoEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, XINGZUO)) return
    if (general.xingzuoActiveTurn !== state.turnSerial) return
    if (general.xingzuoEndTurn === state.turnSerial) return
    if (state.deck.length < 3) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    general.xingzuoEndTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XINGZUO,
            skillName: '兴作',
            description: '令一名有手牌的角色用所有手牌替换牌堆底的三张牌（其手牌数大于 3 时你失去 1 点体力）',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【兴作】的结束阶段效果`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XINGZUO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃【兴作】的结束阶段效果`)
        return
    }
    const ctx = skillPendingCtx(pending, XINGZUO)
    const idx = data.targetIndex as number | undefined
    const cands = ctx.candidateIndices ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名有手牌的角色' }
    const target = state.generals[idx]
    if (!target?.alive || target.hand.length === 0) return { error: '该角色没有手牌' }
    if (state.deck.length < 3) return { error: '牌堆不足三张' }
    const handCount = target.hand.length
    const bottom = state.deck.splice(state.deck.length - 3, 3)
    const hand = target.hand
    target.hand = bottom
    state.deck.push(...hand)
    addLog(state, `【${getGeneralName(general)}】【兴作】令【${getGeneralName(target)}】用${handCount}张手牌替换牌堆底的三张牌`)
    if (handCount > 3) {
        deps.loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【兴作】：其替换前手牌数大于 3，失去 1 点体力`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 妙弦
// ═════════════════════════════════════════════════════════════

/** 妙弦①：使用最后一张红色手牌后摸一张（锁定、自动） */
export function maybeMiaoxianRedDraw(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
): void {
    if (!hasSkill(general, MIAOXIAN)) return
    // 只认从手牌使用；打出（响应）走别的通道
    if (cardIdx < 0) return
    if (!isRed(card)) return
    // 手牌里还有别的红色牌，就不是「最后一张红色手牌」
    if (general.hand.some(isRed)) return
    const drawn = drawCards(state, 1)
    if (drawn.length === 0) return
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【妙弦】使用最后一张红色手牌${cardFullName(card)}，摸${drawn.length}张牌`)
}

/** 妙弦②可当的普通锦囊（借刀杀人分两步选目标） */
const MIAOXIAN_TRICKS: TrickCardName[] = [
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN, TrickCardName.BORROW_SWORD,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN,
    TrickCardName.HARVEST, TrickCardName.DRAW_TWO,
]

const TRICK_NEEDS_TARGET = new Set<string>([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN,
])

const TRICK_LABEL: Partial<Record<string, string>> = {
    [TrickCardName.DISMANTLE]: '过河拆桥',
    [TrickCardName.STEAL]: '顺手牵羊',
    [TrickCardName.DUEL]: '决斗',
    [TrickCardName.FIRE_ATTACK]: '火攻',
    [TrickCardName.IRON_CHAIN]: '铁索连环',
    [TrickCardName.BORROW_SWORD]: '借刀杀人',
    [TrickCardName.DRAW_TWO]: '无中生有',
}

function miaoxianCandidates(state: GameState, general: GeneralInstance, trick: string): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && (trick === TrickCardName.IRON_CHAIN || i !== selfIdx))
        .filter(({ g }) => {
            if (trick === TrickCardName.DISMANTLE) {
                return g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean) || g.judgeZone.length > 0
            }
            if (trick === TrickCardName.STEAL) {
                return g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean)
            }
            if (trick === TrickCardName.FIRE_ATTACK) return g.hand.length > 0
            return true
        })
        .map(({ i }) => i)
}

registerSkillResponse(ResponseType.SKILL_QICE_PICK, MIAOXIAN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MIAOXIAN)
    const trick = String(data.action ?? '') as TrickCardName
    if (!MIAOXIAN_TRICKS.includes(trick)) return { error: '请选择要使用的普通锦囊' }
    state.pendingResponseQueue.shift()
    const suit = ctx.ruanyu_miaoxian_suit ?? CardSuit.SPADE
    const value = ctx.ruanyu_miaoxian_value ?? 1
    const label = TRICK_LABEL[trick] ?? '锦囊'
    if (trick === TrickCardName.BORROW_SWORD) {
        const selfIdx = indexOfGeneral(state, general)
        const holders = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== selfIdx && !!g.equip.weapon)
            .map(({ i }) => i)
        if (holders.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【妙弦】没有${label}的合法目标`)
            return
        }
        askChooseTarget(state, general, MIAOXIAN, '妙弦', `选择${label}中持有武器牌的角色（其须对另一名角色使用【杀】）`, holders, {
            ruanyu_miaoxian_trick: trick,
            ruanyu_miaoxian_suit: suit,
            ruanyu_miaoxian_value: value,
            ruanyu_miaoxian_stage: 'holder',
        })
        return
    }
    if (TRICK_NEEDS_TARGET.has(trick)) {
        const cands = miaoxianCandidates(state, general, trick)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【妙弦】没有${label}的合法目标`)
            return
        }
        askChooseTarget(state, general, MIAOXIAN, '妙弦', `选择${label}的目标`, cands, {
            ruanyu_miaoxian_trick: trick,
            ruanyu_miaoxian_suit: suit,
            ruanyu_miaoxian_value: value,
        })
        return
    }
    addLog(state, `【${getGeneralName(general)}】【妙弦】视为使用${label}`)
    deps.executeVirtualTrick(state, general, trick, suit, value, [], true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, MIAOXIAN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MIAOXIAN)
    const cands = ctx.candidateIndices ?? []
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】放弃【妙弦】的锦囊目标`)
        return
    }
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    const trick = String(ctx.ruanyu_miaoxian_trick ?? '') as TrickCardName
    const suit = ctx.ruanyu_miaoxian_suit ?? CardSuit.SPADE
    const value = ctx.ruanyu_miaoxian_value ?? 1
    if (trick === TrickCardName.BORROW_SWORD && ctx.ruanyu_miaoxian_stage !== 'victim') {
        const holder = state.generals[idx]
        if (!holder?.alive || !holder.equip.weapon) return { error: '该角色没有武器牌' }
        const victims = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== idx && getAttackRange(holder, g, state.generals).inRange)
            .map(({ i }) => i)
        state.pendingResponseQueue.shift()
        if (victims.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【妙弦】没有${TRICK_LABEL[trick] ?? '借刀杀人'}的合法目标`)
            return
        }
        askChooseTarget(state, general, MIAOXIAN, '妙弦', `选择被【${getGeneralName(holder)}】使用【杀】的角色`, victims, {
            ruanyu_miaoxian_trick: trick,
            ruanyu_miaoxian_suit: suit,
            ruanyu_miaoxian_value: value,
            ruanyu_miaoxian_stage: 'victim',
            ruanyu_miaoxian_holder: idx,
        })
        return
    }
    state.pendingResponseQueue.shift()
    if (trick === TrickCardName.BORROW_SWORD) {
        const holderIdx = ctx.ruanyu_miaoxian_holder as number | undefined
        const holder = holderIdx === undefined ? undefined : state.generals[holderIdx]
        if (!holder?.alive || !holder.equip.weapon) return { error: '该角色没有武器牌' }
        const victim = state.generals[idx]
        addLog(state, `【${getGeneralName(general)}】【妙弦】视为使用【借刀杀人】，令【${getGeneralName(holder)}】对【${getGeneralName(victim)}】使用【杀】`)
        deps.executeVirtualTrick(state, general, trick, suit, value, [holderIdx!, idx], true)
        return
    }
    const target = state.generals[idx]
    addLog(state, `【${getGeneralName(general)}】【妙弦】视为对【${getGeneralName(target)}】使用${TRICK_LABEL[trick] ?? '锦囊'}`)
    deps.executeVirtualTrick(state, general, trick, suit, value, [idx], true)
}) as ResponseHandler)

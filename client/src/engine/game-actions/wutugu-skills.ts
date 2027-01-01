/**
 * 技能实现：兀突骨 / 谋黄权 / 族荀莳。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 燃殇（兀突骨）：锁定技。①「受到 1 点火焰伤害后获得 1 枚燃」挂在
 *   `damage-aftershock` 的 afterDamageSettled 锚点（只看 nature==='fire' 且实际掉血）；
 *   ②结束阶段在 turn-end-phase 里询问：失去 X 点体力（X 为燃标记数），
 *   然后若 X > 2 再减 2 点体力上限并摸两张牌。标记不放回牌堆，只是状态位。
 *
 * 悍勇（兀突骨）：使用【南蛮入侵】【万箭齐发】或普通【杀】指定目标后（由
 *   card-play.ts 的「指定目标后」链调用），已受伤则二选一：摸两张 / 此牌伤害 +1；
 *   背水同时执行两项并获得 1 枚燃。「此牌伤害 +1」写在牌面 hanyongBonus（剩余次数 =
 *   目标数，群体锦囊对每个目标各 +1），由伤害钩子逐个消耗；询问压到队首，
 *   因此在闪/伤害结算之前就能答完。
 *
 * 巧对（谋黄权）：两半共用每回合一次。
 *   ①自己使用牌指定其他角色为目标后：交给一名其他角色至多两张牌，然后此牌额外结算一次
 *     （额外结算复用 dispatchCardUse 的同一张牌：杀走 handleSlashUse(skipAttackLimit)、
 *     普通锦囊走 handleTrickCard，与【狭策】同一套口径）。
 *   ②成为其他角色使用牌的目标后：交给一名其他角色至多两张牌，令此牌无效。
 *     在出牌拦截钩子里先于整张牌结算询问；发动则整张牌从使用者手里置入弃牌堆，
 *     对其他目标的后续结算也一并跳过；放弃则重派发原牌继续结算。
 *
 * 推诚（谋黄权）：锁定技。挂在 give-hooks 的「交给之后」：接收者二选一——
 *   交回等量张（排除本回合你交给他的牌）或令你摸等量张。
 *
 * 清绝（族荀莳）：锁定技。①每个花色仅一张的手牌不计入手牌上限（写在
 *   game-state.ts 的 getHandLimit）；②每回合体力值首次变化后挂在 registerHpChangeHook：
 *   可弃置任意张「手牌中该花色数量不为一」的牌，然后按张数依次执行前 N 项：
 *   1. 把这些牌交给一名其他角色；2. 获得手牌中未拥有花色的牌各一张（从牌堆找）。
 *
 * 萦香（族荀莳）：锁定技。其他角色从你处获得牌时给牌面打 yingxiangOwnerIndex：
 *   ①「交给」走 give-hooks（最精确，含清绝的给牌）；
 *   ②其余获得路径（顺手牵羊 / 突袭 / 借刀杀人 / 技能夺牌 / 装备区被拿走）没有统一 move
 *     入口，统一挂在 `respond-batch.ts` 的 `noteGainedHandCards` 手牌增量基线上，
 *     由「该牌此前在某人手牌或装备区、现在不在、而出现在接收者手牌」认原持有者。
 *     判定区的牌不属于该角色，因此从判定区拿走牌不算「你的牌」，不触发萦香。
 *   该牌被使用后（card-used-hooks）你与其各摸一张；若该牌不因使用而失去
 *   （card-loss-hooks），你补发一次【清绝】（每轮限一次）。
 *
 * 蹈节（族荀莳）：沿用引擎已有的通用实现（card-play.ts 的 maybeDaojie 按 `_daojie`
 *   后缀识别、options.ts 的 xunyouZuDaojieOption 共享一份结算），这里只登记 id。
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
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx, type SkillPendingContext } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { resolveSkillX } from './skill-x'
import {
    changeMaxHp,
    currentRound,
    discardCardsOf,
    findCardAnywhere,
    hasSkill,
    indexOfGeneral,
    registerHpChangeHook,
    virtualCardRegistry,
} from './base'
import { drawForGeneral, loseHp } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { registerDamageAftershock } from './damage-aftershock'
import { registerCardUsedHook } from './card-used-hooks'
import { registerResponseCardUseHook } from './response-card-use-hooks'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
import { registerCardGainHook } from './card-gain-hooks'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerGiveCardsHook, runGiveCardsHooks } from './give-hooks'

export const RANSHANG = 'wutugu_ranshang'
export const HANYONG = 'wutugu_hanyong'
export const QIAODUI = 'huangquan_mou_qiaodui'
export const QIAODUI_PICK = 'huangquan_mou_qiaodui_pick'
export const TUICHENG = 'huangquan_mou_tuicheng'
export const TUICHENG_PICK = 'huangquan_mou_tuicheng_pick'
export const QINGJUE = 'xunshi_zu_qingjue'
export const YINGXIANG = 'xunshi_zu_yingxiang'
export const XUNSHI_DAOJIE = 'xunshi_zu_daojie'

interface WutuguDeps {
    /** 巧对②：前置无效取消/放弃后，按原目标继续结算这张牌 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    /** 额外结算：杀 / 基本牌 / 锦囊（与【狭策】同一套入口） */
    handleSlashUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        nativePlayable: boolean,
        opts?: { skipAttackLimit?: boolean },
    ) => { error: string } | void
    handleTrickCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: WutuguDeps = {
    dispatchCardUse: () => undefined,
    handleSlashUse: () => undefined,
    handleTrickCard: () => undefined,
}

export function initWutuguSkills(d: WutuguDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 公共小工具
// ─────────────────────────────────────────────────────────────

function suitCountsOf(general: GeneralInstance): Map<CardSuit, number> {
    const counts = new Map<CardSuit, number>()
    for (const card of general.hand) counts.set(card.suit, (counts.get(card.suit) ?? 0) + 1)
    return counts
}

// ═════════════════════════════════════════════════════════════
// 燃殇
// ═════════════════════════════════════════════════════════════

/** 燃殇①：受到火焰伤害后获得 1 枚“燃” */
registerDamageAftershock('afterDamageSettled', 9000, (ctx) => {
    if (ctx.nature !== 'fire' || ctx.amount <= 0) return
    const target = ctx.target
    if (!target?.alive || !hasSkill(target, RANSHANG)) return
    target.ranshangMarks = (target.ranshangMarks ?? 0) + 1
    addLog(ctx.state, `【${getGeneralName(target)}】【燃殇】获得1枚“燃”（共${target.ranshangMarks}枚）`)
})

/** 燃殇②：结束阶段失去 X 点体力，X > 2 时再减 2 点上限并摸两张牌 */
export function maybeRanshangEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, RANSHANG)) return
    const x = resolveSkillX(state, general, RANSHANG, 'x', general.ranshangMarks ?? 0)
    if (x <= 0) return
    addLog(state, `【${getGeneralName(general)}】【燃殇】结束阶段：失去${x}点体力`)
    loseHp(state, general, x)
    if (!general.alive) return
    if (x > 2) {
        changeMaxHp(state, general, -2)
        if (!general.alive) return
        const drawn = drawForGeneral(state, general, 2)
        if (drawn.length > 0) general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【燃殇】减2点体力上限并摸${drawn.length}张牌`)
    }
}

// ═════════════════════════════════════════════════════════════
// 悍勇
// ═════════════════════════════════════════════════════════════

function hanyongCardApplies(card: Card): boolean {
    if (card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.ARROWS) return true
    // 文本写【杀】：普通、火、雷及爬塔变体【杀】都算
    return card.category === CardCategory.BASIC && isSlashLikeCard(card)
}

/** 悍勇：使用【南蛮】【万箭】或【杀】指定目标后，选择一项；背水额外获得1枚“燃” */
export function maybeHanyong(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general.alive || !hasSkill(general, HANYONG)) return
    if (!hanyongCardApplies(card)) return
    if (card.hanyongAsked) return
    const living = targets.filter(t => t.alive && t !== general)
    if (living.length === 0) return
    card.hanyongAsked = true
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: HANYONG,
            skillName: '悍勇',
            description: '选择一项；背水则两项都执行并获得1枚“燃”',
            options: [
                { action: 'draw', label: '摸两张牌' },
                { action: 'damage', label: '令此牌造成的伤害+1' },
                { action: 'beishui', label: '背水：两项都执行并获1枚“燃”' },
            ],
            wutugu_hanyong_cardId: card.id,
            wutugu_hanyong_targetCount: living.length,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【悍勇】（${cardFullName(card)}）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HANYONG, ((state, general, pending, data) => {
    finalizeHanyong(state, general, String(data.action ?? ''), skillPendingCtx(pending, HANYONG))
}) as ResponseHandler)

function finalizeHanyong(
    state: GameState,
    general: GeneralInstance,
    action: string,
    ctx: SkillPendingContext<typeof HANYONG>,
): void {
    state.pendingResponseQueue.shift()
    const cardId = String(ctx.wutugu_hanyong_cardId ?? '')
    const targetCount = Math.max(1, ctx.wutugu_hanyong_targetCount ?? 1)
    if (action === 'decline' || !cardId) return
    const card = findCardAnywhere(state, cardId) ?? virtualCardRegistry.get(cardId)
    const drawTwo = action === 'draw' || action === 'beishui'
    const plusOne = action === 'damage' || action === 'beishui'
    if (plusOne && card) {
        card.hanyongBonus = targetCount
        addLog(state, `【${getGeneralName(general)}】【悍勇】${cardFullName(card)}的伤害+1`)
    }
    if (action === 'beishui') {
        general.ranshangMarks = (general.ranshangMarks ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【悍勇】背水，获得1枚“燃”`)
    }
    if (drawTwo && general.alive) {
        const drawn = drawForGeneral(state, general, 2)
        if (drawn.length > 0) general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【悍勇】摸${drawn.length}张牌`)
    }
}

/** 悍勇 / 巧对的伤害侧：悍勇加伤逐个消耗；巧对的「无效」按 0 结算 */
function wutuguDamageHook(
    state: GameState,
    _attacker: GeneralInstance | null,
    _target: GeneralInstance,
    amount: number,
    info?: { cardId?: string },
): number {
    if (!info?.cardId) return amount
    const card = findCardAnywhere(state, info.cardId) ?? virtualCardRegistry.get(info.cardId)
    if (!card) return amount
    if (card.qiaoduiVoid && amount > 0) return 0
    if ((card.hanyongBonus ?? 0) > 0) {
        card.hanyongBonus = (card.hanyongBonus ?? 0) - 1
        return amount + 1
    }
    return amount
}

registerDamageHook(wutuguDamageHook)

// ═════════════════════════════════════════════════════════════
// 巧对
// ═════════════════════════════════════════

/** 巧对①：自己使用牌指定其他角色为目标后 */
export function maybeQiaoduiOnUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general.alive || !hasSkill(general, QIAODUI)) return
    if (general.qiaoduiTurn === state.turnSerial) return
    if (general.hand.length === 0) return
    if (general.qiaoduiPendingCardId !== undefined) return
    const others = targets.filter(t => t.alive && t !== general).map(t => indexOfGeneral(state, t))
    if (others.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QIAODUI,
            skillName: '巧对',
            description: '交给一名其他角色至多两张牌，令此牌额外结算一次',
            huangquan_mou_qiaodui_cardId: card.id,
            huangquan_mou_qiaodui_targets: others,
            huangquan_mou_qiaodui_kind: 'extra',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【巧对】（${cardFullName(card)}额外结算一次）`)
}

/** 巧对②：其他角色使用牌指定你为目标后 —— 统一由下方用牌拦截钩子在结算前询问 */
export function maybeQiaoduiIncoming(
    _state: GameState,
    _user: GeneralInstance,
    _card: Card,
    _targets: GeneralInstance[],
): void {
    // 已由 registerCardUseInterceptHook 的前置拦截接管（含伤害牌与【杀】），此处保留空实现避免重复询问
}

/** 巧对②（前置拦截）：其他角色的牌指定谋黄权为目标时，在整张牌结算前询问是否令此牌无效 */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (extra?.__qiaoduiResume || extra?.__qiaoduiSkip) return false
    if (targets.length === 0) return false
    if (targets.every(t => t === user)) return false
    const target = targets.find(t => t !== user && t.alive && hasSkill(t, QIAODUI))
    if (!target) return false
    if (target.qiaoduiTurn === state.turnSerial) return false
    if (target.hand.length === 0) return false
    if (target.qiaoduiPendingCardId !== undefined) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: QIAODUI,
            skillName: '巧对',
            description: '交给一名其他角色至多两张牌，令此牌无效',
            huangquan_mou_qiaodui_cardId: card.id,
            huangquan_mou_qiaodui_targets: [],
            huangquan_mou_qiaodui_kind: 'voidPre',
            huangquan_mou_qiaodui_userIndex: indexOfGeneral(state, user),
            huangquan_mou_qiaodui_cardIdx: _cardIdx,
            huangquan_mou_qiaodui_targetIndices: targets.map(t => indexOfGeneral(state, t)),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【巧对】（令${cardFullName(card)}无效）`)
    return true
})

/** 巧对②前置无效：放弃/选错目标时按原样继续结算这张牌 */
function resumeQiaoduiPreVoid(
    state: GameState,
    general: GeneralInstance,
    userIdx: number | undefined,
    cardId: string | undefined,
    cardIdx: number | undefined,
    targetIndices: number[] | undefined,
): void {
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    if (!user || !cardId) return
    const handIdx = user.hand.findIndex(c => c.id === cardId)
    const card = handIdx >= 0 ? user.hand[handIdx] : virtualCardRegistry.get(cardId)
    if (!card) return
    const targets = (targetIndices ?? []).map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    deps.dispatchCardUse(state, user, card, handIdx, targets, { __qiaoduiResume: true })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, QIAODUI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, QIAODUI)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline' || !general.alive) {
        if (String(ctx.huangquan_mou_qiaodui_kind ?? '') === 'voidPre') {
            resumeQiaoduiPreVoid(state, general, ctx.huangquan_mou_qiaodui_userIndex,
                ctx.huangquan_mou_qiaodui_cardId, ctx.huangquan_mou_qiaodui_cardIdx,
                ctx.huangquan_mou_qiaodui_targetIndices)
        }
        return
    }
    const cardId = String(ctx.huangquan_mou_qiaodui_cardId ?? '')
    const kind = String(ctx.huangquan_mou_qiaodui_kind ?? 'extra')
    const others = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    if (others.length === 0 || !cardId) return
    general.qiaoduiPendingCardId = cardId
    general.qiaoduiPendingKind = kind
    general.qiaoduiPendingTargets = ctx.huangquan_mou_qiaodui_targets ?? []
    general.qiaoduiPendingUserIndex = ctx.huangquan_mou_qiaodui_userIndex
    general.qiaoduiPendingCardIdx = ctx.huangquan_mou_qiaodui_cardIdx
    general.qiaoduiPendingTargetIndices = ctx.huangquan_mou_qiaodui_targetIndices
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QIAODUI,
            skillName: '巧对',
            description: '选择一名其他角色，把至多两张牌交给他',
            candidateIndices: others,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, QIAODUI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const receiver = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!receiver?.alive || receiver === general) {
        const kind = general.qiaoduiPendingKind
        const userIdx = general.qiaoduiPendingUserIndex
        const cardId = general.qiaoduiPendingCardId
        const cardIdx = general.qiaoduiPendingCardIdx
        const tIdx = general.qiaoduiPendingTargetIndices
        general.qiaoduiPendingCardId = undefined
        general.qiaoduiPendingKind = undefined
        general.qiaoduiPendingTargets = undefined
        general.qiaoduiPendingUserIndex = undefined
        general.qiaoduiPendingCardIdx = undefined
        general.qiaoduiPendingTargetIndices = undefined
        if (kind === 'voidPre') resumeQiaoduiPreVoid(state, general, userIdx, cardId, cardIdx, tIdx)
        return
    }
    general.qiaoduiPendingToIndex = targetIdx
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QIAODUI_PICK,
            skillName: '巧对',
            description: `选择至多两张手牌交给【${getGeneralName(receiver)}】`,
            mode: 'give',
            count: Math.min(2, general.hand.length),
            minCount: 1,
            exactCount: false,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QIAODUI_PICK, ((state, general, _pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length < 1) return { error: '请至少选择1张手牌' }
    if (ids.length > 2) return { error: '至多选择2张手牌' }
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    state.pendingResponseQueue.shift()
    const receiverIdx = general.qiaoduiPendingToIndex
    const receiver = receiverIdx !== undefined ? state.generals[receiverIdx] : undefined
    const cardId = general.qiaoduiPendingCardId
    const kind = general.qiaoduiPendingKind
    const targets = general.qiaoduiPendingTargets ?? []
    const preUserIdx = general.qiaoduiPendingUserIndex
    const preCardIdx = general.qiaoduiPendingCardIdx
    const preTargetIndices = general.qiaoduiPendingTargetIndices
    general.qiaoduiPendingCardId = undefined
    general.qiaoduiPendingKind = undefined
    general.qiaoduiPendingTargets = undefined
    general.qiaoduiPendingUserIndex = undefined
    general.qiaoduiPendingCardIdx = undefined
    general.qiaoduiPendingTargetIndices = undefined
    if (!receiver?.alive) {
        if (kind === 'voidPre') {
            general.qiaoduiPendingToIndex = undefined
            resumeQiaoduiPreVoid(state, general, preUserIdx, cardId, preCardIdx, preTargetIndices)
        } else {
            general.qiaoduiPendingToIndex = undefined
        }
        return
    }
    receiver.hand.push(...cards)
    addLog(state, `【${getGeneralName(general)}】【巧对】将${cards.map(c => cardFullName(c)).join('、')}交给【${getGeneralName(receiver)}】`)
    runGiveCardsHooks(state, general, receiver, cards, QIAODUI)
    general.qiaoduiTurn = state.turnSerial
    if (!cardId) return
    if (kind === 'voidPre') {
        // 前置无效：牌尚未结算，直接把这张牌从使用者手里置入弃牌堆（虚拟牌仅作废）
        const user = preUserIdx !== undefined ? state.generals[preUserIdx] : undefined
        const card = findCardAnywhere(state, cardId) ?? virtualCardRegistry.get(cardId)
        if (user) {
            const i = user.hand.findIndex(c => c.id === cardId)
            if (i >= 0) {
                const used = user.hand.splice(i, 1)[0]
                used.usedTurnSerial = state.turnSerial
                enterDiscardPile(state, used)
            }
        }
        addLog(state, `【${getGeneralName(general)}】【巧对】令${card ? cardFullName(card) : '此牌'}无效`)
        return
    }
    // ①：此牌额外结算一次
    const card = findCardAnywhere(state, cardId) ?? virtualCardRegistry.get(cardId)
    if (!card) return
    const repeatTargets = targets.map(i => state.generals[i]).filter(t => t?.alive)
    if (repeatTargets.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【巧对】${cardFullName(card)}额外结算一次`)
    if (card.category === CardCategory.BASIC && isSlashLikeCard(card)) {
        deps.handleSlashUse(state, general, card, -1, repeatTargets, false, { skipAttackLimit: true })
    } else if (card.category === CardCategory.TRICK) {
        deps.handleTrickCard(state, general, card, -1, repeatTargets, { __qiaoduiRepeat: true })
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 推诚
// ═════════════════════════════════════════

/** 推诚：交给其他角色牌后，接收者二选一（锁定技，自动询问） */
registerGiveCardsHook((state, giver, receiver, cards, _skillId) => {
    if (!giver.alive || !receiver.alive) return
    if (!hasSkill(giver, TUICHENG)) return
    const turn = state.turnSerial ?? 0
    if (giver.tuichengTurn !== turn) {
        giver.tuichengTurn = turn
        giver.tuichengGiven = {}
    }
    const key = String(indexOfGeneral(state, receiver))
    const record = giver.tuichengGiven ?? {}
    record[key] = [...(record[key] ?? []), ...cards.map(c => c.id)]
    giver.tuichengGiven = record
    const count = cards.length
    const excluded = record[key] ?? []
    const canReturn = receiver.hand.filter(c => !excluded.includes(c.id)).length >= count
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, receiver),
        context: {
            skillId: TUICHENG,
            skillName: '推诚',
            description: `【${getGeneralName(giver)}】交给你${count}张牌：交回等量张，或令其摸${count}张`,
            options: [
                ...(canReturn ? [{ action: 'return', label: `交回${count}张牌（不含其本回合刚给你的牌）` }] : []),
                { action: 'draw', label: `令其摸${count}张牌` },
            ],
            huangquan_mou_tuicheng_giverIndex: indexOfGeneral(state, giver),
            huangquan_mou_tuicheng_count: count,
            huangquan_mou_tuicheng_excluded: excluded,
        },
    })
    addLog(state, `【${getGeneralName(receiver)}】因【推诚】可交回${count}张牌或令【${getGeneralName(giver)}】摸${count}张牌`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TUICHENG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUICHENG)
    state.pendingResponseQueue.shift()
    const giver = state.generals[ctx.huangquan_mou_tuicheng_giverIndex ?? -1]
    const count = Math.max(0, ctx.huangquan_mou_tuicheng_count ?? 0)
    if (!giver?.alive || count <= 0) return
    const excluded = ctx.huangquan_mou_tuicheng_excluded ?? []
    const action = String(data.action ?? '')
    const returnable = general.hand.filter(c => !excluded.includes(c.id))
    if (action !== 'return' || returnable.length < count) {
        const drawn = drawForGeneral(state, giver, count)
        if (drawn.length > 0) giver.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】选择【推诚】令【${getGeneralName(giver)}】摸${drawn.length}张牌`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: TUICHENG_PICK,
            skillName: '推诚',
            description: `交回${count}张牌给【${getGeneralName(giver)}】`,
            mode: 'give',
            count,
            exactCount: true,
            candidateCardIds: returnable.map(c => c.id),
            huangquan_mou_tuicheng_giverIndex: indexOfGeneral(state, giver),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, TUICHENG_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUICHENG)
    const giver = state.generals[ctx.huangquan_mou_tuicheng_giverIndex ?? -1]
    const count = Math.max(0, ctx.huangquan_mou_tuicheng_count ?? ctx.count ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length !== count) return { error: `需要交回${count}张牌（当前选了${ids.length}张）` }
    if (!giver?.alive) return
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    state.pendingResponseQueue.shift()
    giver.hand.push(...cards)
    addLog(state, `【${getGeneralName(general)}】因【推诚】交回${cards.map(c => cardFullName(c)).join('、')}给【${getGeneralName(giver)}】`)
    runGiveCardsHooks(state, general, giver, cards, TUICHENG)
}) as ResponseHandler)

// ═════════════════════════════════════════
// 清绝
// ═════════════════════════════════════════

/** 清绝②：弃置任意张「手牌中该花色数量不为一」的牌 */
export function triggerQingjueDiscard(state: GameState, general: GeneralInstance, reason = '体力变化'): void {
    if (!general.alive || !hasSkill(general, QINGJUE)) return
    const counts = suitCountsOf(general)
    const eligible = general.hand.filter(c => (counts.get(c.suit) ?? 0) !== 1)
    if (eligible.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【清绝】${reason}，弃置至多${eligible.length}张花色数量不为一的手牌`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QINGJUE,
            skillName: '清绝',
            description: '选择若干张花色数量不为一的手牌（至少一张；第一项：交给一名其他角色；两项及以上：再获得缺少花色的牌）',
            mode: 'pick',
            count: eligible.length,
            minCount: 1,
            mandatory: true,
            exactCount: false,
            candidateCardIds: eligible.map(c => c.id),
        },
    })
}

const QINGJUE_FX = `${QINGJUE}_one_effect`

/** 清绝②：当前手牌（排除刚选中的牌后）还能从牌堆获得的缺花色列表 */
function qingjueMissingSuits(state: GameState, general: GeneralInstance, excludeIds: readonly string[]): CardSuit[] {
    const keep = general.hand.filter(c => !excludeIds.includes(c.id))
    const have = new Set(keep.map(c => c.suit))
    return [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
        .filter(s => !have.has(s) && state.deck.some(c => c.suit === s))
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QINGJUE, ((state, general, _pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    const cards = ids
        .map(id => general.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (cards.length === 0) return { error: '【清绝】请至少弃置一张花色数量不为一的手牌' }
    state.pendingResponseQueue.shift()
    const others = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    // 「执行等量项」：只弃 1 张时，可在「交给一名其他角色」与「获得缺花色牌」二选一；
    // 弃 2 张及以上时两项都执行。旧实现只弃 1 张也强制走第一项，吞掉了单牌的第二种选择。
    if (cards.length === 1) {
        const missing = qingjueMissingSuits(state, general, ids)
        const canGive = others.length > 0
        const canGain = missing.length > 0
        if (canGive && canGain) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: QINGJUE_FX, skillName: '清绝',
                    description: '只弃置了一张牌，选择执行一项：交给一名其他角色，或获得手牌中缺少花色的牌各一张',
                    options: [
                        { action: 'give', label: '交给一名其他角色' },
                        { action: 'gain', label: '获得缺少花色的牌各一张' },
                    ],
                    xunshi_zu_qingjue_cardIds: ids,
                },
            })
            return
        }
        if (!canGive) {
            const removed = general.hand.filter(c => ids.includes(c.id))
            general.hand = general.hand.filter(c => !ids.includes(c.id))
            discardCardsOf(state, general, removed)
            addLog(state, `【${getGeneralName(general)}】【清绝】弃置${removed.length}张牌`)
            if (canGain) gainMissingSuits(state, general)
            return
        }
    }
    if (others.length === 0) {
        // 没有可交付的对象：第一项执行不了，第二项（两张以上）照常
        const removed: Card[] = []
        for (const c of cards) {
            const i = general.hand.findIndex(h => h.id === c.id)
            if (i >= 0) removed.push(general.hand.splice(i, 1)[0])
        }
        discardCardsOf(state, general, removed)
        addLog(state, `【${getGeneralName(general)}】【清绝】弃置${removed.length}张牌`)
        if (removed.length >= 2) gainMissingSuits(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QINGJUE,
            skillName: '清绝',
            description: `选择一名其他角色，把这${cards.length}张牌交给他`,
            candidateIndices: others,
            xunshi_zu_qingjue_cardIds: cards.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, QINGJUE_FX, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    const ids = ctx.xunshi_zu_qingjue_cardIds ?? []
    state.pendingResponseQueue.shift()
    const cards = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (cards.length === 0) return
    if (action === 'gain') {
        general.hand = general.hand.filter(c => !ids.includes(c.id))
        discardCardsOf(state, general, cards)
        addLog(state, `【${getGeneralName(general)}】【清绝】弃置${cards.length}张牌`)
        gainMissingSuits(state, general)
        return
    }
    // 交给一名其他角色
    const others = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    if (others.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QINGJUE,
            skillName: '清绝',
            description: `选择一名其他角色，把这${cards.length}张牌交给他`,
            candidateIndices: others,
            xunshi_zu_qingjue_cardIds: cards.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, QINGJUE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, QINGJUE)
    const targetIdx = data.targetIndex as number | undefined
    const receiver = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    const ids = ctx.xunshi_zu_qingjue_cardIds ?? []
    state.pendingResponseQueue.shift()
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) cards.push(general.hand.splice(i, 1)[0])
    }
    if (cards.length === 0) return
    if (receiver?.alive && receiver !== general) {
        receiver.hand.push(...cards)
        addLog(state, `【${getGeneralName(general)}】【清绝】将${cards.map(c => cardFullName(c)).join('、')}交给【${getGeneralName(receiver)}】`)
        runGiveCardsHooks(state, general, receiver, cards, QINGJUE)
    } else {
        discardCardsOf(state, general, cards)
        addLog(state, `【${getGeneralName(general)}】【清绝】弃置${cards.length}张牌`)
    }
    if (ids.length >= 2) gainMissingSuits(state, general)
}) as ResponseHandler)

/** 清绝②第二项：获得手牌中未拥有花色的牌各一张（从牌堆里找同花色的牌） */
function gainMissingSuits(state: GameState, general: GeneralInstance): void {
    const have = new Set(general.hand.map(c => c.suit))
    const gained: Card[] = []
    for (const suit of [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]) {
        if (have.has(suit)) continue
        const i = state.deck.findIndex(c => c.suit === suit)
        if (i < 0) continue
        gained.push(state.deck.splice(i, 1)[0])
    }
    if (gained.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【清绝】牌堆里没有缺少花色的牌`)
        return
    }
    general.hand.push(...gained)
    addLog(state, `【${getGeneralName(general)}】【清绝】获得${gained.map(c => cardFullName(c)).join('、')}`)
}

registerHpChangeHook((state, general, before, after) => {
    if (before === after) return
    if (!general.alive || !hasSkill(general, QINGJUE)) return
    const turn = state.turnSerial ?? 0
    if (general.qingjueHpTurn === turn) return
    general.qingjueHpTurn = turn
    triggerQingjueDiscard(state, general)
})

// ═════════════════════════════════════
// 萦香
// ═════════════════════

/** 萦香：其他角色获得你的牌记为“萦香” */
registerGiveCardsHook((state, giver, receiver, cards) => {
    if (!giver.alive || !hasSkill(giver, YINGXIANG)) return
    const idx = indexOfGeneral(state, giver)
    for (const card of cards) card.yingxiangOwnerIndex = idx
})

/**
 * 萦香：其他角色「获得」你的牌时打标记。
 * 「交给」之外的获得路径（顺手牵羊 / 突袭 / 借刀杀人 / 技能夺牌 / 装备区被拿走等）没有
 * 统一 move 入口，因此挂到 `respond-batch.ts` 的 `noteGainedHandCards`——
 * 那里本来就是全引擎唯一的手牌增量基线（恩怨 / 突袭 / 伪诚都吃这一份），
 * 用「该牌此前在某人手牌或装备区、现在不在、而出现在接收者手牌」来认原持有者。
 */
registerCardGainHook((state, receiver, addedIds, prevOwn, curOwn) => {
    if (addedIds.length === 0) return
    const receiverIdx = indexOfGeneral(state, receiver)
    for (const id of addedIds) {
        const card = receiver.hand.find(c => c.id === id)
        // give-hooks 已经打过标记的牌不再重复登记
        if (!card || card.yingxiangOwnerIndex !== undefined) continue
        let donorIdx = -1
        for (const [j, ids] of prevOwn) {
            if (j === receiverIdx || !ids.has(id)) continue
            if (curOwn.get(j)?.has(id) === true) continue
            donorIdx = j
            break
        }
        if (donorIdx < 0) continue
        const donor = state.generals[donorIdx]
        if (!donor?.alive || !hasSkill(donor, YINGXIANG)) continue
        card.yingxiangOwnerIndex = donorIdx
        addLog(state, `【${getGeneralName(receiver)}】获得【${getGeneralName(donor)}】的${cardFullName(card)}，记为“萦香”`)
    }
})

/** 萦香：「萦香」被使用后，你与其各摸一张 */
function noteYingxiangUsed(state: GameState, user: GeneralInstance, card: Card): void {
    if (card.yingxiangOwnerIndex === undefined) return
    const owner = state.generals[card.yingxiangOwnerIndex]
    card.yingxiangOwnerIndex = undefined
    if (!owner?.alive || !hasSkill(owner, YINGXIANG)) return
    const a = drawForGeneral(state, owner, 1)
    const b = user.alive ? drawForGeneral(state, user, 1) : []
    if (a.length > 0) owner.hand.push(...a)
    if (b.length > 0) user.hand.push(...b)
    addLog(state, `【萦香】${cardFullName(card)}被使用：【${getGeneralName(owner)}】摸${a.length}张，【${getGeneralName(user)}】摸${b.length}张`)
}
registerCardUsedHook((state, user, card) => {
    noteYingxiangUsed(state, user, card)
})
// 萦香牌作为响应牌（闪 / 桃 / 无懈等）被使用也要触发摸牌；响应杀由 handleSlashUse 结算后统一通知，跳过避免重复。
registerResponseCardUseHook((state, user, card) => {
    if (isSlashLikeCard(card)) return
    noteYingxiangUsed(state, user, card)
})

/** 萦香：「萦香」不因使用而失去，你发动一次【清绝】（每轮限一次）
 *
 *  注意这里记的是 `qingjueRound`（轮序号），与清绝本体「每回合体力值首次变化」用的
 *  `qingjueHpTurn`（回合序号）是**两套独立字段**：一个回合级、一个轮级，不能合并。
 *  合并后「清绝本回合已发过」会把同轮里的萦香补发吞掉（反之亦然），而这种偏差
 *  只在「一回合内既掉血又丢萦香牌」的对局里露头。隔离由 checks/engine/_checks-skills-21.ts 守着。 */
registerCardLostHook((state, owner, cards) => {
    if (!owner.alive || !hasSkill(owner, YINGXIANG)) return
    if (!cards.some(c => c.yingxiangOwnerIndex !== undefined)) return
    for (const card of cards) card.yingxiangOwnerIndex = undefined
    const round = currentRound(state)
    if (owner.qingjueRound === round) return
    owner.qingjueRound = round
    addLog(state, `【${getGeneralName(owner)}】【萦香】“萦香”不因使用失去，发动【清绝】（每轮限一次）`)
    triggerQingjueDiscard(state, owner, '萦香')
})



import { enterDiscardPile } from './card-loss-hooks'
/**
 * 杨修【啖酪】【鸡肋】 / 严白虎【雉盗】【寄篱】
 *
 * 杨修·啖酪：成为【杀】或普通锦囊牌的目标后，若此牌不止一个目标，可摸一张并令此牌对其无效。
 *   与【贞烈】同路：触发点覆盖【杀】循环、延迟锦囊（executeDeferredTrickEffect）与多目标锦囊待响应；
 *   “此牌对其无效”统一记在 card.danlaoInvalidTargets 上，后续结算据此跳过该目标。
 *
 * 杨修·鸡肋：受到伤害后声明一种牌的类别，伤害来源直到自己的下个回合开始不能使用、打出或弃置此类手牌。
 *   限制写在伤害来源的 `jileiCategory` 上，由 turn-start-phase 在来源自己的回合开始清空；
 *   使用 / 打出 / 弃置三条路统一走 legal-gates 的 jileiLocksCard 判据。
 *
 * 严白虎·雉盗：锁定技，出牌阶段内第一次对其他角色造成伤害后，获得其手牌区、装备区、判定区各一张牌。
 *   每个区域逐次处理；只需选择时（同阵营明置多张手牌 / 多个装备 / 多张判定牌）走 SKILL_AREA_PICK，
 *   其余（单张或敌方暗置手牌）直接拿。
 *
 * 严白虎·寄篱：锁定技，距离1的角色成为红色基本牌或红色普通锦囊牌的目标时，若严白虎不是目标，
 *   严白虎也成为目标。单目标锦囊走既有 extra_target_use 二次结算；铁索 / 调虎等直接追加到目标列表。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import type { DeferredTrickEffect } from '../negate'
import { executeDeferredTrickEffect } from './respond-confirm'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { takeCardFromArea } from './skill-primitives'

export const YANGXIU_DANLAO = 'yangxiu_danlao'
export const YANGXIU_JILEI = 'yangxiu_jilei'
export const YANBAIHU_ZHIDAO = 'yanbaihu_zhidao'
export const YANBAIHU_JILI = 'yanbaihu_jili'

const isRedSuit = (suit: CardSuit | undefined): boolean =>
    suit === CardSuit.HEART || suit === CardSuit.DIAMOND

const isOrdinaryTrick = (card: Card): boolean => isSkillOrdinaryTrickCard(card)

const isDanlaoCard = (card: Card): boolean =>
    isSlashLikeCard(card) || isOrdinaryTrick(card)

/** 给杨修摸【啖酪】的一张牌 */
function drawDanlaoCard(state: GameState, general: GeneralInstance): void {
    const drawn = drawForGeneral(state, general, 1)
    if (drawn.length > 0) general.hand.push(...drawn)
}

export function danlaoAsked(card: Card, targetIdx: number): boolean {
    return (card.danlaoAskedTargets ?? []).includes(targetIdx)
}

export function danlaoInvalid(card: Card, targetIdx: number): boolean {
    return (card.danlaoInvalidTargets ?? []).includes(targetIdx)
}

function markDanlaoAsked(card: Card, targetIdx: number): void {
    if (!danlaoAsked(card, targetIdx)) card.danlaoAskedTargets = [...(card.danlaoAskedTargets ?? []), targetIdx]
}

/** 成为【杀】或普通锦囊的目标后：发起【啖酪】确认（Slash 在 handleSlashUse 里自行入队） */
export function enqueueDanlaoSlashPrompt(
    state: GameState,
    card: Card,
    target: GeneralInstance,
    attackerIdx: number,
    requiredDodges: number,
    unavoidable: boolean,
    isMultipleTargets: boolean,
): boolean {
    if (!isMultipleTargets || !isSlashLikeCard(card) || !hasSkill(target, YANGXIU_DANLAO)) return false
    const targetIdx = indexOfGeneral(state, target)
    if (danlaoAsked(card, targetIdx)) return false
    markDanlaoAsked(card, targetIdx)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: YANGXIU_DANLAO,
            skillName: '啖酪',
            description: '摸一张牌，令此【杀】对你无效',
            yangxiu_danlao_kind: 'slash',
            attackerIndex: attackerIdx,
            attackCard: card,
            requiredDodges,
            yangxiu_danlao_unavoidable: unavoidable,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【啖酪】`)
    return true
}

/** 延迟锦囊（含铁索 / 调虎 / 以逸待劳 / 瞒天等多目标）在 executeDeferredTrickEffect 开头逐目标询问 */
export function maybeDanlaoDeferredTrick(
    state: GameState,
    effect: {
        type: string
        userIndex: number
        targetIndex: number
        extra?: {
            targetIndices?: number[]
            mantianRest?: number[]
            duelCardId?: string
            fireAttackCardId?: string
        }
    },
    card: Card | undefined,
): boolean {
    if (!card || !isOrdinaryTrick(card)) return false
    const candidateIndices = effect.extra?.targetIndices
        ?? (effect.type === 'mantian'
            ? [effect.targetIndex, ...(effect.extra?.mantianRest ?? [])]
            : [effect.targetIndex])
    for (const idx of candidateIndices) {
        if (idx === undefined || idx < 0) continue
        const target = state.generals[idx]
        if (!target?.alive || !hasSkill(target, YANGXIU_DANLAO)) continue
        const targetCount = card.resolvedTargetIndices?.length
            ?? (candidateIndices.length > 1 ? candidateIndices.length : 1)
        if (targetCount <= 1) continue
        if (danlaoAsked(card, idx)) continue
        markDanlaoAsked(card, idx)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                skillId: YANGXIU_DANLAO,
                skillName: '啖酪',
                description: `摸一张牌，令${cardFullName(card)}对你无效`,
                yangxiu_danlao_kind: 'trick',
                yangxiu_danlao_effect: effect,
                yangxiu_danlao_cardId: card.id,
                yangxiu_danlao_cardObj: card,
            },
        })
        addLog(state, `【${getGeneralName(target)}】可发动【啖酪】`)
        return true
    }
    return false
}

export interface DanlaoAoePayload {
    responseType: ResponseType
    sourceIndex: number
    cardId: string
    cardName: string
    /** 该目标原本应有的待响应上下文；因目标已被防具等判为无效而不入队时为空 */
    pendingContext?: Record<string, unknown>
}

/** 多目标普通锦囊（南蛮 / 万箭 / 桃园 / 五谷）：在各自入队循环里替换掉杨修的目标待响应 */
export function enqueueDanlaoAoePrompt(
    state: GameState,
    card: Card,
    target: GeneralInstance,
    payload: DanlaoAoePayload,
): boolean {
    if (!hasSkill(target, YANGXIU_DANLAO)) return false
    const targetIdx = indexOfGeneral(state, target)
    if (danlaoAsked(card, targetIdx)) return false
    const targetCount = card.resolvedTargetIndices?.length ?? 0
    if (targetCount <= 1) return false
    markDanlaoAsked(card, targetIdx)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: YANGXIU_DANLAO,
            skillName: '啖酪',
            description: `摸一张牌，令【${payload.cardName}】对你无效`,
            yangxiu_danlao_kind: 'aoe',
            yangxiu_danlao_cardId: card.id,
            yangxiu_danlao_cardObj: card,
            yangxiu_danlao_aoe: payload,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【啖酪】`)
    return true
}

/** 五谷丰登：啖酪取消后，若已无待选牌目标，把剩余牌置入弃牌堆 */
export function cleanupDanlaoHarvestPool(state: GameState): void {
    if (state.harvestPool === undefined) return
    const stillPending = state.pendingResponseQueue.some(p =>
        p.type === ResponseType.HARVEST_PICK
        || (pendingCtx(p).skillId === YANGXIU_DANLAO
            && (pendingCtx(p).yangxiu_danlao_aoe as DanlaoAoePayload | undefined)?.responseType === ResponseType.HARVEST_PICK))
    if (stillPending) return
    const pool = state.harvestPool
    state.harvestPool = undefined
    if (pool.length > 0) {
        enterDiscardPile(state, ...pool)
        addLog(state, `五谷丰登剩余 ${pool.length} 张牌进入弃牌堆`)
    }
}

/** 响应【啖酪】：确认或放弃 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANGXIU_DANLAO, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    const targetIdx = indexOfGeneral(state, general)
    const kind = String(ctx.yangxiu_danlao_kind ?? '')
    if (action === 'decline' || action === 'cancel') {
        if (kind === 'slash') {
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: targetIdx,
                context: {
                    attackerGeneralIndex: ctx.attackerIndex,
                    requiredDodges: ctx.requiredDodges ?? 1,
                    dodgesReceived: 0,
                    attackCard: ctx.attackCard,
                    unavoidable: ctx.yangxiu_danlao_unavoidable === true || undefined,
                },
            })
            return
        }
        if (kind === 'trick') {
            const effect = ctx.yangxiu_danlao_effect as DeferredTrickEffect | undefined
            if (effect) executeDeferredTrickEffect(state, effect)
            return
        }
        if (kind === 'aoe') {
            const aoe = ctx.yangxiu_danlao_aoe as DanlaoAoePayload | undefined
            if (aoe?.pendingContext) {
                state.pendingResponseQueue.unshift({
                    type: aoe.responseType,
                    targetGeneralIndex: targetIdx,
                    context: aoe.pendingContext as never,
                })
            }
        }
        return
    }
    // 确认发动
    const card = (ctx.yangxiu_danlao_cardObj as Card | undefined)
        ?? state.discard.find(c => c.id === ctx.yangxiu_danlao_cardId)
        ?? state.generals.flatMap(g => g.hand).find(c => c.id === ctx.yangxiu_danlao_cardId)
    if (kind === 'slash') {
        const attackCard = ctx.attackCard as Card | undefined
        if (attackCard) {
            attackCard.danlaoInvalidTargets = [...(attackCard.danlaoInvalidTargets ?? []), targetIdx]
        }
        drawDanlaoCard(state, general)
        addLog(state, `【${getGeneralName(general)}】发动【啖酪】，摸一张牌，令${attackCard ? cardFullName(attackCard) : '此【杀】'}对其无效`)
        return
    }
    if (kind === 'trick') {
        const targetCard = card
        if (targetCard) {
            targetCard.danlaoInvalidTargets = [...(targetCard.danlaoInvalidTargets ?? []), targetIdx]
        }
        drawDanlaoCard(state, general)
        addLog(state, `【${getGeneralName(general)}】发动【啖酪】，摸一张牌，令${targetCard ? cardFullName(targetCard) : '此锦囊'}对其无效`)
        const effect = ctx.yangxiu_danlao_effect as DeferredTrickEffect | undefined
        if (effect) executeDeferredTrickEffect(state, effect)
        return
    }
    if (kind === 'aoe') {
        const aoe = ctx.yangxiu_danlao_aoe as DanlaoAoePayload | undefined
        const targetCard = card
        if (targetCard) {
            targetCard.danlaoInvalidTargets = [...(targetCard.danlaoInvalidTargets ?? []), targetIdx]
        }
        drawDanlaoCard(state, general)
        addLog(state, `【${getGeneralName(general)}】发动【啖酪】，摸一张牌，令【${aoe?.cardName ?? '锦囊'}】对其无效`)
        if (aoe?.responseType === ResponseType.HARVEST_PICK) cleanupDanlaoHarvestPool(state)
    }
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 杨修·鸡肋
// ─────────────────────────────────────────────────────────────

const JILEI_OPTIONS = [
    { action: 'basic', label: '基本牌' },
    { action: 'trick', label: '锦囊牌' },
    { action: 'equipment', label: '装备牌' },
]

function jileiCategoryOfAction(action: string): CardCategory | undefined {
    if (action === 'basic') return CardCategory.BASIC
    if (action === 'trick') return CardCategory.TRICK
    if (action === 'equipment') return CardCategory.EQUIPMENT
    return undefined
}

function jileiLabel(category: CardCategory | undefined): string {
    if (category === CardCategory.BASIC) return '基本牌'
    if (category === CardCategory.TRICK) return '锦囊牌'
    if (category === CardCategory.EQUIPMENT) return '装备牌'
    return '牌'
}

registerDamageAftershock('afterDamageAliveAsk', 60, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !target?.alive || !hasSkill(target, YANGXIU_JILEI)) return
    if (!attacker?.alive || attacker === target) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: YANGXIU_JILEI,
            skillName: '鸡肋',
            description: `声明一种牌的类别，令【${getGeneralName(attacker)}】直到其下个回合开始不能使用、打出或弃置此类手牌`,
            options: JILEI_OPTIONS,
            attackerGeneralIndex: indexOfGeneral(state, attacker),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【鸡肋】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANGXIU_JILEI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'decline' || action === 'cancel') {
        addLog(state, `【${getGeneralName(general)}】【鸡肋】放弃发动`)
        return
    }
    const category = jileiCategoryOfAction(action)
    const source = state.generals[(ctx.attackerGeneralIndex as number | undefined) ?? -1]
    if (!category || !source) return { error: '请选择一种牌的类别' }
    source.jileiCategory = category
    addLog(state, `【${getGeneralName(general)}】【鸡肋】声明${jileiLabel(category)}，【${getGeneralName(source)}】直到其下个回合开始不能使用、打出或弃置此类手牌`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 严白虎·雉盗
// ─────────────────────────────────────────────────────────────

type ZhidaoArea = 'hand' | 'equip' | 'judge'

const ZHIDAO_AREAS: ZhidaoArea[] = ['hand', 'equip', 'judge']

const areaLabel = (area: ZhidaoArea): string =>
    area === 'hand' ? '手牌区' : area === 'equip' ? '装备区' : '判定区'

function equipCardsOf(owner: GeneralInstance): Card[] {
    return Object.values(EquipSlot)
        .map(slot => owner.equip[slot])
        .filter((c): c is Card => !!c)
}

function cardsOfArea(owner: GeneralInstance, area: ZhidaoArea): Card[] {
    if (area === 'hand') return owner.hand
    if (area === 'equip') return equipCardsOf(owner)
    return owner.judgeZone
}

function takeYanbaihuAreaCard(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const inHand = owner.hand.findIndex(c => c.id === cardId)
    if (inHand >= 0) return owner.hand.splice(inHand, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        if (owner.equip[slot]?.id === cardId) return takeCardFromArea(state, owner, cardId, false)
    }
    const inJudge = owner.judgeZone.findIndex(c => c.id === cardId)
    if (inJudge >= 0) return owner.judgeZone.splice(inJudge, 1)[0]
    return undefined
}

function takeZhidaoCard(state: GameState, owner: GeneralInstance, target: GeneralInstance, card: Card): void {
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(owner)}】【雉盗】获得【${getGeneralName(target)}】的${cardFullName(card)}`)
}

/** 继续处理尚未拿取的区域；需要选择时压入 SKILL_AREA_PICK 并返回 */
function yanbaihuZhidaoStep(
    state: GameState,
    owner: GeneralInstance,
    targetIndex: number,
    remaining: ZhidaoArea[],
): void {
    const target = state.generals[targetIndex]
    if (!owner.alive || !target?.alive) return
    const queue = [...remaining]
    while (queue.length > 0) {
        const area = queue.shift()!
        const cards = cardsOfArea(target, area)
        if (cards.length === 0) continue
        // 手牌：敌方暗置，直接随机拿一张；己方明置且多张时交给玩家选
        if (area === 'hand') {
            if (cards.length === 1 || target.faction !== owner.faction) {
                const picked = cards[randomInt(cards.length)]
                const idx = target.hand.findIndex(c => c.id === picked.id)
                if (idx >= 0) takeZhidaoCard(state, owner, target, target.hand.splice(idx, 1)[0])
                continue
            }
        } else if (cards.length === 1) {
            const taken = takeYanbaihuAreaCard(state, target, cards[0].id)
            if (taken) takeZhidaoCard(state, owner, target, taken)
            continue
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_AREA_PICK,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: YANBAIHU_ZHIDAO,
                skillName: '雉盗',
                description: `获得【${getGeneralName(target)}】${areaLabel(area)}的一张牌`,
                dongzhuo_hengzheng_targetIndex: targetIndex,
                yanbaihu_zhidao_targetIndex: targetIndex,
                yanbaihu_zhidao_area: area,
                yanbaihu_zhidao_remaining: queue,
                yanbaihu_zhidao_candidateIds: cards.map(c => c.id),
            },
        })
        return
    }
}

registerSkillResponse(ResponseType.SKILL_AREA_PICK, YANBAIHU_ZHIDAO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YANBAIHU_ZHIDAO)
    const targetIndex = (ctx.yanbaihu_zhidao_targetIndex as number | undefined) ?? -1
    const remaining = [...((ctx.yanbaihu_zhidao_remaining as ZhidaoArea[] | undefined) ?? [])]
    const area = ctx.yanbaihu_zhidao_area as ZhidaoArea | undefined
    const candidates = (ctx.yanbaihu_zhidao_candidateIds as string[] | undefined) ?? []
    state.pendingResponseQueue.shift()
    const target = state.generals[targetIndex]
    if (!target?.alive) return
    let rawId = String(data.cardId ?? (data.cardIds ?? [])[0] ?? '')
    if (rawId === '__random_hand__' && area === 'hand' && target.hand.length > 0) {
        rawId = target.hand[randomInt(target.hand.length)].id
    }
    if (!rawId || (candidates.length > 0 && !candidates.includes(rawId))) {
        // 无效选择时从该区域候选里兜底取一张，避免询问卡死
        rawId = candidates[0] ?? cardsOfArea(target, area ?? 'hand')[0]?.id ?? ''
    }
    const taken = rawId ? takeYanbaihuAreaCard(state, target, rawId) : undefined
    if (taken) takeZhidaoCard(state, general, target, taken)
    yanbaihuZhidaoStep(state, general, targetIndex, remaining)
}) as ResponseHandler)

registerDamageAftershock('afterDamageAlive', 970, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !attacker?.alive || !target?.alive || attacker === target) return
    if (!hasSkill(attacker, YANBAIHU_ZHIDAO)) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, attacker)) return
    const phaseKey = currentPhaseKey(state)
    if (attacker.yanbaihuZhidaoPhase === phaseKey) return
    attacker.yanbaihuZhidaoPhase = phaseKey
    addLog(state, `【${getGeneralName(attacker)}】发动【雉盗】`)
    yanbaihuZhidaoStep(state, attacker, indexOfGeneral(state, target), [...ZHIDAO_AREAS])
})

// ─────────────────────────────────────────────────────────────
// 严白虎·寄篱
// ─────────────────────────────────────────────────────────────

/** 该牌是否为【寄篱】关注的牌：红色基本牌或红色普通锦囊牌 */
export function jiliAppliesToCard(card: Card): boolean {
    if (!isRedSuit(card.suit)) return false
    if (card.category === CardCategory.BASIC) return true
    return isOrdinaryTrick(card)
}

/** 找到可为这张牌的目标触发的【寄篱】严白虎（不在当前目标内、与某目标距离 1） */
export function findJiliYanbaihu(
    state: GameState,
    card: Card,
    targets: readonly GeneralInstance[],
): GeneralInstance | undefined {
    if (!jiliAppliesToCard(card) || targets.length === 0) return undefined
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, YANBAIHU_JILI)) continue
        if (targets.includes(g)) continue
        if (g.wenjiShadow || g.diaohuShadow) continue
        if (targets.some(t => t !== g && getAttackRange(g, t, state.generals).distance === 1)) {
            return g
        }
    }
    return undefined
}

/** 【杀】目标确定后追加【寄篱】严白虎；返回是否追加 */
export function maybeYanbaihuJiliSlash(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): boolean {
    if (!isSlashLikeCard(card)) return false
    const yanbaihu = findJiliYanbaihu(state, card, targets)
    if (!yanbaihu) return false
    targets.push(yanbaihu)
    if (card.resolvedTargetIndices) {
        card.resolvedTargetIndices = targets.map(t => indexOfGeneral(state, t))
    }
    addLog(state, `【${getGeneralName(yanbaihu)}】发动【寄篱】，成为${cardFullName(card)}的目标`)
    void user
    return true
}

/** 普通锦囊目标确定后：单目标锦囊走额外目标通道，多目标锦囊直接追加目标 */
export function maybeYanbaihuJiliTrick(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    options?: { singleTargetChannel?: boolean },
): boolean {
    if (!isOrdinaryTrick(card)) return false
    const yanbaihu = findJiliYanbaihu(state, card, targets)
    if (!yanbaihu) return false
    const yanIdx = indexOfGeneral(state, yanbaihu)
    targets.push(yanbaihu)
    card.resolvedTargetIndices = targets.map(t => indexOfGeneral(state, t))
    card.yanbaihuJiliTargets = [...(card.yanbaihuJiliTargets ?? []), yanIdx]
    if (options?.singleTargetChannel) card.forcedExtraTargetIndex = yanIdx
    addLog(state, `【${getGeneralName(yanbaihu)}】发动【寄篱】，成为${cardFullName(card)}的目标`)
    void user
    return true
}

/** 手牌上限 / 弃牌辅助：判断一张手牌是否被鸡肋封锁（供 legal-gates 导出前使用） */
export function generalJileiLabel(general: GeneralInstance): string {
    return jileiLabel(general.jileiCategory)
}
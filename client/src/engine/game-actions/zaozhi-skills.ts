/**
 * 乱斗池：枣祗 / 徐夫人 / 马钧 / 霍弋 / 霍峻。
 *
 * 口径摘要（均以用户给出的技能文本为准；无法逐项询问/缺少官方裁定的细项按下列近似落地）：
 * - 积粟（枣祗）：锁定技。使用手牌时模拟「置于武将牌上并摸至 X 张」后的 X；若 X 相比使用前未增加，
 *   则改为把该牌置于武将牌上，并以同名牌的虚拟牌继续结算，同时按置牌后的 X 摸牌（摸牌在牌生效前）。
 * - 至柔（徐夫人）：主动技。将一张【闪】当任意基本牌/普通锦囊牌使用；结算后令一个己方技能失效，
 *   直到再使用 X 张牌之后（X=此牌目标数；选择技能可用 extra.xufurenDisableSkill 指定，默认【动刚】）。
 * - 动刚（徐夫人）：锁定技。你的回合内，手牌视为弃牌堆顶的基本牌/普通锦囊牌（保留目标数；结算失败回退原牌）。
 * - 巧思（马钧）：左右两组牌名可互相转化（每组 3 个，共 18 种转化）；转化后源牌名与目标牌名移到目标侧。
 *   任一侧仅剩唯一牌名时，该牌名视为【无中生有】（动态光环）。
 * - 继锋（霍弋）：锁定技（用户未给技能名，暂名）。记录最近两次使用的基本牌/普通锦囊牌名；当前仅有其中一张
 *   「需要使用时」，可将【杀】当之，或将之当【无中生有】使用。
 * - 竭御（霍峻）：锁定技。每轮限 0.5 次（基础值，可被伺攻翻倍），将目标为你的手牌当【无中生有】、
 *   目标含其他角色的手牌当【杀】使用（目标含双方时用 extra.huojunJieyuAs 选择，默认【杀】）。
 * - 伺攻（霍峻）：锁定技。使用牌后攻击范围/出牌阶段【杀】次数/技能限制次数 +0.1（基础值，可被翻倍）；
 *   造成伤害后可选择翻倍【竭御】或【伺攻】的描述数值（不是累计后的数值）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName, cardNameOf } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { clearCentralMark, currentRound, getCentralCards, getDiscardPileCards, hasSkill, indexOfGeneral, markCentralCard, slashQuota, virtualCardRegistry, wineUsableThisTurn } from './base'
import { drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { pendingCtx } from '../pending-context'

export interface ZaozhiSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
}

let deps: ZaozhiSkillDeps

export function initZaozhiSkills(d: ZaozhiSkillDeps): void {
    deps = d
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000
const isResume = (extra?: Record<string, unknown>): boolean =>
    Object.keys(extra ?? {}).some(k => /^__[A-Za-z0-9_]+Resume$/.test(k))

const BASIC_NAME_SET = new Set<string>(Object.values(BasicCardName))
const DELAYED_TRICKS = new Set<string>([
    TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE, TrickCardName.LIGHTNING,
])
const ALL_TRICK_NAMES = Object.values(TrickCardName) as string[]
const ORDINARY_TRICK_SET = new Set<string>(ALL_TRICK_NAMES.filter(n => !DELAYED_TRICKS.has(n)))
/** 至柔/动刚/巧思等可转化的普通锦囊（主动使用时排除不能直接使用的无懈可击） */
export const INSTANT_TRICK_NAMES: string[] = ORDINARY_TRICK_SET_ORDERED()
function ORDINARY_TRICK_SET_ORDERED(): string[] {
    return [
        TrickCardName.DRAW_TWO, TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
        TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
        TrickCardName.NEGATE, TrickCardName.BORROW_SWORD, TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN,
        TrickCardName.CANDLE, TrickCardName.NEAR_FAR, TrickCardName.BINGLIN,
    ].filter(n => ORDINARY_TRICK_SET.has(n))
}

/** 任意基本牌 / 普通锦囊牌：至柔的合法目标牌名 */
export const XUFUREN_ZHIRU_NAMES: string[] = [
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE,
    BasicCardName.DODGE, BasicCardName.PEACH, BasicCardName.WINE,
    ...INSTANT_TRICK_NAMES.filter(n => n !== TrickCardName.NEGATE),
]

function metaOfName(name: string): { category: CardCategory; trickType?: TrickType } | undefined {
    if (BASIC_NAME_SET.has(name)) return { category: CardCategory.BASIC }
    if (ORDINARY_TRICK_SET.has(name)) return { category: CardCategory.TRICK, trickType: TrickType.INSTANT }
    return undefined
}

function isOrdinaryTrickCard(card: Card): boolean {
    return card.category === CardCategory.TRICK
        && (card.trickType === TrickType.INSTANT || card.trickType === undefined)
        && ORDINARY_TRICK_SET.has(String(card.name))
}

function normalizeName(v: unknown): string | undefined {
    return typeof v === 'string' && (BASIC_NAME_SET.has(v) || ORDINARY_TRICK_SET.has(v)) ? v : undefined
}

function makeVirtualCard(state: GameState, general: GeneralInstance, base: Card, name: string, tag: string): Card | undefined {
    const meta = metaOfName(name)
    if (!meta) return undefined
    const idx = indexOfGeneral(state, general)
    const vc: Card = {
        id: `batch37_${tag}_${name}_${state.turnSerial ?? 0}_${state.log.length}_${idx}_${base.id}`,
        suit: base.suit === CardSuit.NONE ? CardSuit.NONE : base.suit,
        value: base.value,
        category: meta.category,
        name: name as Card['name'],
        virtual: true,
        ...(meta.category === CardCategory.TRICK ? { trickType: TrickType.INSTANT } : {}),
        ...(meta.category === CardCategory.BASIC ? { nature: 'normal' as const } : {}),
    }
    virtualCardRegistry.set(vc.id, vc)
    return vc
}

function aliveOthers(state: GameState, general: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== general)
}

function firstEnemy(state: GameState, general: GeneralInstance): GeneralInstance | undefined {
    const others = aliveOthers(state, general)
    return others.find(g => g.faction !== general.faction) ?? others[0]
}

/** 根据牌名给出一组默认合法目标（无 data.targetIndices 时使用） */
export function defaultTargetsForName(state: GameState, general: GeneralInstance, name: string): GeneralInstance[] {
    const others = aliveOthers(state, general)
    if (name === BasicCardName.PEACH || name === BasicCardName.WINE || name === TrickCardName.DRAW_TWO) {
        return [general]
    }
    if (name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS) return others
    if (name === TrickCardName.PEACH_GARDEN || name === TrickCardName.HARVEST) {
        return state.generals.filter(g => g.alive)
    }
    if (name === TrickCardName.NEGATE || name === BasicCardName.DODGE) return []
    if (BASIC_NAME_SET.has(name) && name !== BasicCardName.DODGE) {
        const t = firstEnemy(state, general)
        return t ? [t] : []
    }
    const t = firstEnemy(state, general)
    return t ? [t] : []
}

function targetsForName(
    state: GameState,
    general: GeneralInstance,
    name: string,
    preferred: GeneralInstance[] | undefined,
    keepPreferred: boolean,
): GeneralInstance[] {
    if (name === TrickCardName.DRAW_TWO || name === BasicCardName.PEACH || name === BasicCardName.WINE) {
        return [general]
    }
    const pref = (preferred ?? []).filter(t => t?.alive)
    if (keepPreferred && pref.length > 0) return pref
    if (name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS
        || name === TrickCardName.PEACH_GARDEN || name === TrickCardName.HARVEST) {
        return defaultTargetsForName(state, general, name)
    }
    if (isSlashLikeName(name)) {
        const t = pref.find(x => x !== general) ?? firstEnemy(state, general)
        return t ? [t] : []
    }
    if (pref.length > 0) {
        const other = pref.find(x => x !== general)
        return other ? [other] : pref
    }
    return defaultTargetsForName(state, general, name)
}

function isSlashLikeName(name: string): boolean {
    return name === BasicCardName.ATTACK || name === BasicCardName.FIRE_SLASH
        || name === BasicCardName.THUNDER_SLASH || name === BasicCardName.ICE_SLASH
        || name === BasicCardName.ASSASSINATE
}

function takeHandCard(state: GameState, general: GeneralInstance, cardId: string): Card | undefined {
    const card = general.hand.find(c => c.id === cardId)
    if (!card) return undefined
    const removed = removeCardFromHandOrEquip(state, general, cardId)
    if ('error' in removed) return undefined
    return removed
}

function restoreCardToHand(state: GameState, general: GeneralInstance, card: Card, index?: number): void {
    const at = state.discard.findIndex(c => c.id === card.id)
    if (at >= 0) state.discard.splice(at, 1)
    clearCentralMark(card)
    if (index !== undefined && index >= 0 && index <= general.hand.length) general.hand.splice(index, 0, card)
    else general.hand.push(card)
}

/**
 * 尝试以「虚拟牌」替代原牌结算：成功返回 ok；失败回滚并继续按原牌结算，返回 fallback。
 * 用于拦截钩子；调用方在返回 ok 后负责技能自身记账。
 */
function tryTransformUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    toName: string,
    tag: string,
    extra: Record<string, unknown> | undefined,
    keepTargets: boolean,
): 'ok' | 'fallback' | 'skip' {
    const vc = makeVirtualCard(state, general, card, toName, tag)
    if (!vc) return 'skip'
    const originalIdx = general.hand.findIndex(c => c.id === card.id)
    if (originalIdx < 0) return 'skip'
    general.hand.splice(originalIdx, 1)
    state.discard.push(card)
    markCentralCard(state, card)
    const effTargets = targetsForName(state, general, toName, targets, keepTargets)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, effTargets, { __batch37Resume: true })
    if (outcome && 'error' in outcome) {
        // 虚拟牌结算失败：退回原牌并按原牌正常结算（带续跑标记避免再次拦截）
        restoreCardToHand(state, general, card, originalIdx)
        deps.dispatchCardUse(state, general, card, originalIdx, targets, { ...(extra ?? {}), __batch37FallbackResume: true })
        return 'fallback'
    }
    return 'ok'
}

// ═════════════════════════════════════════════════════════════
// 枣祗 · 积粟
// ═════════════════════════════════════════════════════════════

export const ZAANGZHI_JISU = 'zaozhi_jisu'

/** 积粟的 X：武将牌上点数大于当前手牌数的牌数 */
export function zaozhiX(general: GeneralInstance): number {
    const n = general.hand.length
    return (general.generalPile ?? []).filter(c => c.value > n).length
}

export interface ZaozhiPreview {
    xBefore: number
    xAfterPlace: number
    drawCount: number
    xAfterDraw: number
    allowed: boolean
}

/** 模拟「将 usedCard 置于武将牌上并摸至 X 张」后的 X 变化（纯函数，供检查） */
export function zaozhiPreview(general: GeneralInstance, usedCard: Card): ZaozhiPreview {
    const xBefore = zaozhiX(general)
    const handAfter = Math.max(0, general.hand.length - 1)
    const pile = [...(general.generalPile ?? []), usedCard]
    const xAfterPlace = pile.filter(c => c.value > handAfter).length
    const drawCount = Math.max(0, xAfterPlace - handAfter)
    const handAfterDraw = Math.max(handAfter, xAfterPlace)
    const xAfterDraw = pile.filter(c => c.value > handAfterDraw).length
    return {
        xBefore, xAfterPlace, drawCount, xAfterDraw,
        allowed: xAfterDraw <= xBefore,
    }
}

registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (isResume(extra)) return false
    if (!general.alive || !hasSkill(general, ZAANGZHI_JISU)) return false
    if (card.virtual || cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    const pv = zaozhiPreview(general, card)
    if (!pv.allowed) return false
    const originalIdx = general.hand.findIndex(c => c.id === card.id)
    if (originalIdx < 0) return false
    general.hand.splice(originalIdx, 1)
    general.generalPile = [...(general.generalPile ?? []), card]
    const drawn: Card[] = []
    if (pv.drawCount > 0) {
        const got = drawForGeneral(state, general, pv.drawCount)
        drawn.push(...got)
        general.hand.push(...got)
    }
    const vc = makeVirtualCard(state, general, card, String(card.name), 'jisu')
    if (!vc) {
        // 理论上不会发生；回滚并放行原牌
        general.generalPile = general.generalPile.filter(c => c !== card)
        return false
    }
    addLog(state, `【${getGeneralName(general)}】【积粟】将${cardFullName(card)}置于武将牌上并摸${drawn.length}张牌（X=${pv.xAfterDraw}）`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, targets, { __batch37Resume: true })
    if (outcome && 'error' in outcome) {
        // 回滚置牌、摸牌与虚拟牌结算
        general.generalPile = (general.generalPile ?? []).filter(c => c !== card)
        if (drawn.length > 0) {
            const ids = new Set(drawn.map(c => c.id))
            general.hand = general.hand.filter(c => !ids.has(c.id))
            state.deck.unshift(...drawn)
        }
        general.hand.splice(originalIdx, 0, card)
        deps.dispatchCardUse(state, general, card, originalIdx, targets, { ...(extra ?? {}), __batch37FallbackResume: true })
        return true
    }
    return true
})

// ═════════════════════════════════════════════════════════════
// 徐夫人 · 至柔 / 动刚
// ═════════════════════════════════════════════════════════════

export const XUFUREN_ZHIRU = 'xufuren_zhiro'
export const XUFUREN_DONGGANG = 'xufuren_donggang'

export function xufurenSkillUsable(general: GeneralInstance, skillId: string): boolean {
    return !(general.xufurenDisableSkill === skillId && (general.xufurenDisableRemaining ?? 0) > 0)
}

/** 至柔主动技的结算（导出便于检查直接调用） */
export function resolveXufurenZhirou(
    state: GameState,
    general: GeneralInstance,
    dodgeId: string,
    asName: string,
    targetIndices: number[] | undefined,
    disableSkill: string,
): { error: string } | void {
    if (!hasSkill(general, XUFUREN_ZHIRU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【至柔】只能在你的出牌阶段发动' }
    }
    if (!xufurenSkillUsable(general, XUFUREN_ZHIRU)) return { error: '【至柔】已被封禁' }
    const name = XUFUREN_ZHIRU_NAMES.includes(asName) ? asName : BasicCardName.ATTACK
    const paid = general.hand.find(c => c.id === dodgeId && c.name === BasicCardName.DODGE)
    if (!paid) return { error: '【至柔】：请选择一张【闪】' }
    const vc = makeVirtualCard(state, general, paid, name, 'zhiro')
    if (!vc) return { error: '【至柔】：此牌不能转化' }
    const chosenTargets = (targetIndices ?? [])
        .map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    const effTargets = targetsForName(state, general, name, chosenTargets, false)
    const removed = takeHandCard(state, general, dodgeId)
    if (!removed) return { error: '【至柔】：找不到所选的【闪】' }
    addLog(state, `【${getGeneralName(general)}】【至柔】将${cardFullName(paid)}当【${cardFullName(vc)}】使用`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, effTargets, { __batch37Resume: true })
    if (outcome && 'error' in outcome) {
        restoreCardToHand(state, general, removed)
        return outcome as { error: string }
    }
    const X = effTargets.length
    if (X > 0) {
        const disabledId = disableSkill === XUFUREN_ZHIRU ? XUFUREN_ZHIRU : XUFUREN_DONGGANG
        general.xufurenDisableSkill = disabledId
        general.xufurenDisableRemaining = X
        addLog(state, `【${getGeneralName(general)}】【至柔】令【${disabledId === XUFUREN_ZHIRU ? '至柔' : '动刚'}】于再使用${X}张牌后失效`)
    }
}

const runZhirou: SkillHandler = (state, general, data) => {
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => typeof id === 'string'))]
    if (ids.length !== 1) return { error: '【至柔】：请选择一张【闪】' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const asName = normalizeName(extra.xufurenAs) ?? BasicCardName.ATTACK
    const disableSkill = extra.xufurenDisableSkill === XUFUREN_ZHIRU
        ? XUFUREN_ZHIRU
        : XUFUREN_DONGGANG
    return resolveXufurenZhirou(state, general, ids[0], asName, data.targetIndices, disableSkill)
}
registerSkillHandler(XUFUREN_ZHIRU, runZhirou)

// 动刚：你的回合内，手牌（除目标信息外）视为弃牌堆顶的基本牌/普通锦囊牌
registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (isResume(extra)) return false
    if (!general.alive || !hasSkill(general, XUFUREN_DONGGANG)) return false
    if (!xufurenSkillUsable(general, XUFUREN_DONGGANG)) return false
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (card.virtual || cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    const central = getCentralCards(state)
    const pile = getDiscardPileCards(state)
    const top = central.length > 0 ? central[central.length - 1] : pile[pile.length - 1]
    if (!top) return false
    const topName = String(top.name)
    if (!metaOfName(topName)) return false
    if (topName === String(card.name) && top.category === card.category) return false
    const r = tryTransformUse(state, general, card, cardIdx, targets, topName, 'donggang', extra, true)
    if (r === 'ok') {
        addLog(state, `【${getGeneralName(general)}】【动刚】手牌视为弃牌堆顶的${cardFullName(top)}`)
    }
    return r !== 'skip'
})

// ═════════════════════════════════════════════════════════════
// 马钧 · 巧思
// ═════════════════════════════════════════════════════════════

export const MAJUN_QIAOSI = 'majun_qiaosi'

export const QIAOSI_LEFT_DEFAULT: string[] = [BasicCardName.ATTACK, BasicCardName.WINE, TrickCardName.IRON_CHAIN]
export const QIAOSI_RIGHT_DEFAULT: string[] = [BasicCardName.DODGE, BasicCardName.PEACH, TrickCardName.DISMANTLE]

export interface QiaosiSides { left: string[]; right: string[] }

export function qiaosiSides(general: GeneralInstance): QiaosiSides {
    return {
        left: general.qiaosiLeft ? [...general.qiaosiLeft] : [...QIAOSI_LEFT_DEFAULT],
        right: general.qiaosiRight ? [...general.qiaosiRight] : [...QIAOSI_RIGHT_DEFAULT],
    }
}

export function qiaosiSideOf(sides: QiaosiSides, name: string): 'left' | 'right' | undefined {
    if (sides.left.includes(name)) return 'left'
    if (sides.right.includes(name)) return 'right'
    return undefined
}

/** 任一侧仅剩唯一牌名时返回该牌名（动态光环：视为无中生有） */
export function qiaosiSoloName(general: GeneralInstance): string | undefined {
    const s = qiaosiSides(general)
    if (s.left.length === 1) return s.left[0]
    if (s.right.length === 1) return s.right[0]
    return undefined
}

/** 巧思转化成功后：将源牌名与目标牌名移到目标牌所在的一侧 */
export function applyQiaosiConversion(general: GeneralInstance, fromName: string, toName: string): boolean {
    const s = qiaosiSides(general)
    const fromSide = qiaosiSideOf(s, fromName)
    const toSide = qiaosiSideOf(s, toName)
    if (!fromSide || !toSide || fromSide === toSide) return false
    const next: QiaosiSides = { left: [...s.left], right: [...s.right] }
    next[fromSide] = next[fromSide].filter(n => n !== fromName)
    if (!next[toSide].includes(fromName)) next[toSide].push(fromName)
    general.qiaosiLeft = next.left
    general.qiaosiRight = next.right
    return true
}

// 巧思光环：任一侧唯一牌名视为无中生有
registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (isResume(extra)) return false
    if (!general.alive || !hasSkill(general, MAJUN_QIAOSI)) return false
    if (card.virtual || cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    const solo = qiaosiSoloName(general)
    if (!solo || solo === TrickCardName.DRAW_TWO || String(card.name) !== solo) return false
    const r = tryTransformUse(state, general, card, cardIdx, targets, TrickCardName.DRAW_TWO, 'qiaosi_solo', extra, false)
    if (r === 'ok') {
        addLog(state, `【${getGeneralName(general)}】【巧思】唯一牌名【${solo}】视为【无中生有】`)
    }
    return r !== 'skip'
})

export function resolveMajunQiaosi(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    toName: string,
    targetIndices?: number[],
): { error: string } | void {
    if (!hasSkill(general, MAJUN_QIAOSI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【巧思】只能在你的出牌阶段发动' }
    }
    const paid = general.hand.find(c => c.id === cardId)
    if (!paid) return { error: '【巧思】：找不到所选的牌' }
    const sides = qiaosiSides(general)
    const fromName = String(paid.name)
    const fromSide = qiaosiSideOf(sides, fromName)
    if (!fromSide) return { error: '【巧思】：此牌的牌名不在两侧牌名中' }
    const toSide = qiaosiSideOf(sides, toName)
    if (!toSide || toSide === fromSide) return { error: '【巧思】：只能当作另一侧的牌使用' }
    if (!metaOfName(toName)) return { error: '【巧思】：目标牌名无效' }
    const vc = makeVirtualCard(state, general, paid, toName, 'qiaosi')
    if (!vc) return { error: '【巧思】：此牌不能转化' }
    const chosen = (targetIndices ?? []).map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    const effTargets = targetsForName(state, general, toName, chosen, false)
    const removed = takeHandCard(state, general, cardId)
    if (!removed) return { error: '【巧思】：找不到所选的牌' }
    addLog(state, `【${getGeneralName(general)}】【巧思】将${cardFullName(paid)}当【${cardFullName(vc)}】使用`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, effTargets, { __batch37Resume: true })
    if (outcome && 'error' in outcome) {
        restoreCardToHand(state, general, removed)
        return outcome as { error: string }
    }
    applyQiaosiConversion(general, fromName, toName)
    addLog(state, `【${getGeneralName(general)}】【巧思】将【${fromName}】与【${toName}】移至同侧`)
}

const runQiaosi: SkillHandler = (state, general, data) => {
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => typeof id === 'string'))]
    if (ids.length !== 1) return { error: '【巧思】：请选择一张牌' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const sides = qiaosiSides(general)
    const paid = general.hand.find(c => c.id === ids[0])
    if (!paid) return { error: '【巧思】：找不到所选的牌' }
    const fromName = String(paid.name)
    const fromSide = qiaosiSideOf(sides, fromName)
    if (!fromSide) return { error: '【巧思】：此牌的牌名不在两侧牌名中' }
    const otherSide = fromSide === 'left' ? 'right' : 'left'
    const explicit = normalizeName(extra.majunTo ?? extra.qiaosiTo)
    const toName = explicit ?? sides[otherSide][0]
    return resolveMajunQiaosi(state, general, ids[0], toName, data.targetIndices)
}
registerSkillHandler(MAJUN_QIAOSI, runQiaosi)

// ═════════════════════════════════════════════════════════════
// 霍弋 · 继锋（用户未给技能名，暂名）
// ═════════════════════════════════════════════════════════════

export const HUOYI_JIFENG = 'huoyi_jifeng'

export function huoyiLastNames(general: GeneralInstance): string[] {
    return [...(general.huoyiLastNames ?? [])].filter(n => n !== TrickCardName.NEGATE).slice(-2)
}

/** 当前时刻某牌名是否属于「需要使用的牌」（简化：按当前 pending / 出牌阶段判断） */
export function huoyiNameNeededNow(state: GameState, general: GeneralInstance, name: string): boolean {
    const selfIdx = indexOfGeneral(state, general)
    const pending = state.pendingResponseQueue[0]
    if (pending && pending.targetGeneralIndex === selfIdx) {
        switch (pending.type) {
            case ResponseType.DODGE:
            case ResponseType.AOE_DODGE:
                return name === BasicCardName.DODGE
            case ResponseType.ATTACK_DUEL:
            case ResponseType.AOE_ATTACK:
            case ResponseType.BARBARIANS_RESPONSE:
            case ResponseType.ARROWS_RESPONSE:
                return isSlashLikeName(name)
            case ResponseType.PEACH_SAVE:
            case ResponseType.PEACH_SAVE_ASK:
                return name === BasicCardName.PEACH || name === BasicCardName.WINE
            case ResponseType.NEGATE:
            case ResponseType.NEGATE_CHANCE:
                return name === TrickCardName.NEGATE
            default:
                return false
        }
    }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== selfIdx) return false
    if (name === BasicCardName.DODGE || name === TrickCardName.NEGATE) return false
    if (name === BasicCardName.PEACH) return general.hp < general.maxHp
    if (name === BasicCardName.WINE) return wineUsableThisTurn(state, general)
    if (isSlashLikeName(name)) {
        return slashQuota(state, general) > (state.attackUsedThisTurn ?? 0)
    }
    return true
}

/** 最近两次基本牌/普通锦囊牌中「唯一需要使用的牌名」 */
export function huoyiUniqueNeeded(state: GameState, general: GeneralInstance): string | undefined {
    const last = huoyiLastNames(general)
    const names = [...new Set(last)]
    if (names.length < 2) {
        // 两次同名：不是「唯一一张」；只有一张记录时也尚未形成两张
        return undefined
    }
    const needed = names.filter(n => huoyiNameNeededNow(state, general, n))
    return needed.length === 1 ? needed[0] : undefined
}

/**
 * 继锋主动按钮入口：把选中的牌按同一套拦截规则转化后使用。
 * 与锁定拦截钩子共用 huoyiUniqueNeeded / targetsForName，保证「点按钮」与「直接出牌」结果一致。
 */
export function resolveHuoyiJifeng(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    targetIndices?: number[],
): { error: string } | void {
    if (!hasSkill(general, HUOYI_JIFENG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【继锋】只能在你的出牌阶段发动' }
    }
    const unique = huoyiUniqueNeeded(state, general)
    if (!unique) return { error: '【继锋】：当前没有唯一需要使用的牌名' }
    const paid = general.hand.find(c => c.id === cardId)
    if (!paid) return { error: '【继锋】：找不到所选的牌' }
    const cardName = String(paid.name)
    let toName: string | undefined
    if (cardName === unique && unique !== TrickCardName.DRAW_TWO) {
        // 唯一需要使用的牌 → 当【无中生有】使用
        toName = TrickCardName.DRAW_TWO
    } else if (isSlashLikeCard(paid) && unique !== BasicCardName.DODGE) {
        // 【杀】→ 当唯一需要使用的牌使用
        toName = unique
    }
    if (!toName) return { error: `【继锋】：请选择【杀】或【${cardNameOf(unique)}】` }
    const vc = makeVirtualCard(state, general, paid, toName, toName === TrickCardName.DRAW_TWO ? 'huoyi_wuzhong' : 'huoyi_as')
    if (!vc) return { error: '【继锋】：此牌不能转化' }
    const chosen = (targetIndices ?? [])
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    const effTargets = targetsForName(state, general, toName, chosen, false)
    const removed = takeHandCard(state, general, cardId)
    if (!removed) return { error: '【继锋】：找不到所选的牌' }
    addLog(state, `【${getGeneralName(general)}】【继锋】将${cardFullName(paid)}当【${cardNameOf(toName)}】使用`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, effTargets, { __batch37Resume: true })
    if (outcome && 'error' in outcome) {
        restoreCardToHand(state, general, removed)
        return outcome as { error: string }
    }
}

const runHuoyiJifeng: SkillHandler = (state, general, data) => {
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => typeof id === 'string'))]
    if (ids.length !== 1) return { error: '【继锋】：请选择一张手牌' }
    return resolveHuoyiJifeng(state, general, ids[0], data.targetIndices)
}
registerSkillHandler(HUOYI_JIFENG, runHuoyiJifeng)

registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (isResume(extra)) return false
    if (!general.alive || !hasSkill(general, HUOYI_JIFENG)) return false
    if (card.virtual || cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    const unique = huoyiUniqueNeeded(state, general)
    if (!unique) return false
    const cardName = String(card.name)
    // 之当【无中生有】
    if (cardName === unique && unique !== TrickCardName.DRAW_TWO) {
        const r = tryTransformUse(state, general, card, cardIdx, targets, TrickCardName.DRAW_TWO, 'huoyi_wuzhong', extra, false)
        if (r === 'ok') addLog(state, `【${getGeneralName(general)}】【继锋】将${cardFullName(card)}当【无中生有】使用`)
        return r !== 'skip'
    }
    // 【杀】当之
    if (isSlashLikeCard(card) && unique !== BasicCardName.DODGE) {
        const r = tryTransformUse(state, general, card, cardIdx, targets, unique, 'huoyi_as', extra, false)
        if (r === 'ok') addLog(state, `【${getGeneralName(general)}】【继锋】将${cardFullName(card)}当【${cardNameOf(unique)}】使用`)
        return r !== 'skip'
    }
    return false
})

// ═════════════════════════════════════════════════════════════
// 霍峻 · 竭御 / 伺攻
// ═════════════════════════════════════════════════════════════

export const HUOJUN_JIEYU = 'huojun_jieyu'
export const HUOJUN_SIGONG = 'huojun_sigong'
const ASK_HUOJUN_DOUBLE = 'huojun_sigong_double'

export function huojunSkillBudget(state: GameState, general: GeneralInstance): number {
    const round = currentRound(state)
    const used = general.huojunRoundKey === round ? (general.huojunUsedThisRound ?? 0) : 0
    return round3((general.huojunJieyuValue ?? 0.5) + (general.huojunBonus ?? 0) - used)
}

function spendHuojunSkillUse(state: GameState, general: GeneralInstance): void {
    const round = currentRound(state)
    if (general.huojunRoundKey !== round) {
        general.huojunRoundKey = round
        general.huojunUsedThisRound = 0
    }
    general.huojunUsedThisRound = round3((general.huojunUsedThisRound ?? 0) + 1)
}

export function doubleHuojunSkill(general: GeneralInstance, which: 'jieyu' | 'sigong'): void {
    if (which === 'jieyu') {
        general.huojunJieyuValue = round3((general.huojunJieyuValue ?? 0.5) * 2)
    } else {
        general.huojunSigongValue = round3((general.huojunSigongValue ?? 0.1) * 2)
    }
}

// 竭御主动按钮入口：与锁定拦截钩子共用同一套预算与转化规则。
// 选中其他角色作为目标时当【杀】；只选自己或不选目标时当【无中生有】。
export function resolveHuojunJieyu(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    targetIndices?: number[],
): { error: string } | void {
    if (!hasSkill(general, HUOJUN_JIEYU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【竭御】只能在你的出牌阶段发动' }
    }
    if (huojunSkillBudget(state, general) + 1e-9 < 1) {
        return { error: '本轮【竭御】次数已用完' }
    }
    const paid = general.hand.find(c => c.id === cardId)
    if (!paid) return { error: '【竭御】：找不到所选的牌' }
    const chosen = (targetIndices ?? [])
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    const others = chosen.filter(g => g !== general)
    const toName = others.length > 0 ? BasicCardName.ATTACK : TrickCardName.DRAW_TWO
    const preferred = others.length > 0 ? others : [general]
    const effTargets = targetsForName(state, general, toName, preferred, false)
    const vc = makeVirtualCard(state, general, paid, toName, 'huojun_jieyu')
    if (!vc) return { error: '【竭御】：此牌不能转化' }
    const removed = takeHandCard(state, general, cardId)
    if (!removed) return { error: '【竭御】：找不到所选的牌' }
    addLog(state, `【${getGeneralName(general)}】【竭御】将${cardFullName(paid)}当【${cardNameOf(toName)}】使用`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, effTargets, { __batch37Resume: true })
    if (outcome && 'error' in outcome) {
        restoreCardToHand(state, general, removed)
        return outcome as { error: string }
    }
    spendHuojunSkillUse(state, general)
    addLog(state, `【${getGeneralName(general)}】【竭御】本轮剩余次数 ${huojunSkillBudget(state, general)}`)
}

const runHuojunJieyu: SkillHandler = (state, general, data) => {
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => typeof id === 'string'))]
    if (ids.length !== 1) return { error: '【竭御】：请选择一张手牌' }
    return resolveHuojunJieyu(state, general, ids[0], data.targetIndices)
}
registerSkillHandler(HUOJUN_JIEYU, runHuojunJieyu)

// 竭御：锁定技，每轮限 0.5 次（基础值），将手牌当无中生有/杀使用
registerCardUseInterceptHook((state, general, card, cardIdx, targets, extra) => {
    if (isResume(extra)) return false
    if (!general.alive || !hasSkill(general, HUOJUN_JIEYU)) return false
    if (card.virtual || cardIdx < 0 || general.hand[cardIdx]?.id !== card.id) return false
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (huojunSkillBudget(state, general) + 1e-9 < 1) return false
    const others = targets.filter(t => t?.alive && t !== general)
    const includesSelf = targets.some(t => t === general)
    let asName: string
    if (includesSelf && others.length > 0) {
        asName = extra?.huojunJieyuAs === TrickCardName.DRAW_TWO ? TrickCardName.DRAW_TWO : BasicCardName.ATTACK
    } else if (others.length > 0) {
        asName = BasicCardName.ATTACK
    } else {
        asName = TrickCardName.DRAW_TWO
    }
    const meta = metaOfName(asName)
    if (meta && String(card.name) === asName && card.category === meta.category) return false
    const preferred = asName === TrickCardName.DRAW_TWO ? [general] : (others.length > 0 ? others : targets)
    const r = tryTransformUse(state, general, card, cardIdx, preferred, asName, 'huojun_jieyu', extra, false)
    if (r === 'ok') {
        spendHuojunSkillUse(state, general)
        addLog(state, `【${getGeneralName(general)}】【竭御】将${cardFullName(card)}当【${asName === TrickCardName.DRAW_TWO ? '无中生有' : '杀'}】使用（本轮剩余次数 ${huojunSkillBudget(state, general)}）`)
    }
    return r !== 'skip'
})

// 伺攻：使用牌后数值 +0.1；造成伤害后可翻倍一个技能的描述数值
registerCardUsedHook((state, user, _card) => {
    if (!user.alive) return
    if (hasSkill(user, HUOJUN_SIGONG)) {
        user.huojunBonus = round3((user.huojunBonus ?? 0) + (user.huojunSigongValue ?? 0.1))
    }
    // 至柔：再使用牌后递减封禁计数
    if (user.xufurenDisableRemaining && user.xufurenDisableRemaining > 0) {
        user.xufurenDisableRemaining -= 1
        if (user.xufurenDisableRemaining <= 0) {
            user.xufurenDisableRemaining = undefined
            user.xufurenDisableSkill = undefined
        }
    }
    // 霍弋：记录最近两次使用的基本牌/普通锦囊牌名
    if (hasSkill(user, HUOYI_JIFENG)
        && (hasSkill(user, HUOYI_JIFENG) && (String(_card.name) === TrickCardName.NEGATE
            || _card.category === CardCategory.BASIC || isOrdinaryTrickCard(_card)))) {
        const next = [...(user.huoyiLastNames ?? []), String(_card.name)].slice(-2)
        user.huoyiLastNames = next
    }
})

registerDamageAftershock('afterDamageSettled', 880, ({ state, attacker, amount }) => {
    if (!attacker?.alive || amount <= 0) return
    if (!hasSkill(attacker, HUOJUN_SIGONG)) return
    if (state.pendingResponseQueue.some(p => p.context?.skillId === ASK_HUOJUN_DOUBLE)) return
    // 造成伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: ASK_HUOJUN_DOUBLE,
            skillName: '伺攻',
            description: '你造成伤害后，可翻倍你一个技能的描述数值（竭御 0.5→1.0 或 伺攻 0.1→0.2）',
            options: [
                { action: 'jieyu', label: '翻倍【竭御】数值' },
                { action: 'sigong', label: '翻倍【伺攻】数值' },
                { action: 'decline', label: '不翻倍' },
            ],
            huojun_sigong_double_ownerIndex: indexOfGeneral(state, attacker),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】【伺攻】可翻倍一个技能的数值`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HUOJUN_DOUBLE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const ownerIdx = typeof ctx.huojun_sigong_double_ownerIndex === 'number' ? ctx.huojun_sigong_double_ownerIndex : indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const action = String(data.action ?? 'decline')
    if (action === 'jieyu') {
        doubleHuojunSkill(owner, 'jieyu')
        addLog(state, `【${getGeneralName(owner)}】【伺攻】翻倍【竭御】数值为${owner.huojunJieyuValue}`)
    } else if (action === 'sigong') {
        doubleHuojunSkill(owner, 'sigong')
        addLog(state, `【${getGeneralName(owner)}】【伺攻】翻倍【伺攻】数值为${owner.huojunSigongValue}`)
    }
}) as ResponseHandler)
/**
 * 乱斗池新将批次（三十五）：族王明山 / 族王昶 / 族杨赐 / 族杨彪。
 *
 * 族王明山（3 体力 · 魏 · 男）
 *   弹雀：①当你使用一张牌后，记录其点数；②每回合限一次，当你使用一张牌后，
 *         若一名角色的手牌数或体力值恰好等于该牌点数与已记录点数的差值，你可以对其造成1点伤害。
 *   剩墨：每轮限一次，出牌阶段空闲时点可以获得本回合弃牌堆中一张牌（不能是此前以此法选过的点数）。
 *         若此牌点数在弃牌堆中所有牌里不为最大或最小，视为使用一张未以此法使用过的基本牌。
 *   中流：锁定技（后缀 `_zhongliu` 通用实现）。
 * 族王昶（4 体力 · 魏 · 男）
 *   开济：出牌阶段限一次，选择一名角色（每名角色每轮限一次），令其弃置你的一张手牌；
 *         若此牌可以使用，你可以使用之，然后摸一张牌。
 *   中流：锁定技。
 * 族杨赐（3 体力 · 魏 · 男）
 *   切议：出牌阶段开始时，观看牌堆顶两张牌；本回合第一次使用一种花色的牌结算结束后展示牌堆顶一张牌：
 *         若观看的两张牌颜色或类别相同，获得展示的牌；否则将其留在牌堆顶。
 *   谏直：锁定技，结束阶段，进行至多 X 次判定（X 为本回合切议触发次数），
 *         判定牌中本回合使用过的花色的牌分配给你自己，未使用过的花色则你受到1点无来源雷电伤害。
 *   去惑：宗族技（后缀 `_quhuo` 通用实现）。
 * 族杨彪（3 体力 · 魏 · 男）
 *   间难：出牌阶段开始时，可以摸两张牌（记为“间难”牌）。若如此做，此阶段一名角色失去所有间难牌
 *         或最后的手牌后，令一名角色执行一项（每回合每项限一次）：1 弃两张牌；2 摸两张牌；
 *         3 重铸所有装备牌；4 将一张锦囊牌置于牌堆顶或失去1点体力。
 *   义叱：结束阶段，可以迸点（此处口径：所有存活角色各亮牌堆顶一张牌比点数，点数唯一最大者赢）：
 *         若你赢，没赢的角色依次执行「间难」前 X 个选项（X 为本回合发动间难的次数）。
 *   去惑：宗族技（后缀 `_quhuo` 通用实现）。
 *
 * 口径说明（用户未逐条确认处，按字面取最直接解释并在 CHANGELOG 记录）：
 * - 弹雀②的「已记录点数」取本次使用之前已记录的点数，差值取绝对值；多个已记录点数任一满足即可。
 * - 剩墨的「本回合弃牌堆」按弃牌堆中 `discardTurn === turnSerial` 的牌计；仅实现了出牌阶段主动发动
 *   （“需要使用基本牌时”这一应答时点未做额外入口）。
 * - 开济的「令其弃置你的一张手牌」：弃哪张由你选（简化，不询问目标代选）。
 * - 切议观看的牌按牌堆实际顺序记录颜色/类别（不下移、不公开）；「将一张牌置于牌堆顶」按展示的牌留在牌堆顶。
 * - 谏直的判定逐张直接执行（不走鬼才/缓释介入）；「分配」按分给你自己结算。
 * - 间难的「失去所有间难牌或最后手牌」简化为：该阶段的间难进入待触发态后，
 *   首次出现任意角色手牌为空或间难牌全部离开杨彪手牌时触发一次。
 * - 义叱采用引擎真实拼点流程（pindianStart，skillId=yangbiao_zu_yichi），拼点赢在 pindian 结算分支回调。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, cardNameOf } from '../card-utils'
import { getGeneralName } from '../generals'
import { quoteVirtualUse } from '../legal-actions'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerAutoExecute } from './auto-execute'
import { registerCardUsedHook } from './card-used-hooks'
import { askPickCard } from './skill-primitives'
import { currentPhaseKey, currentRound, discardCardsOf, equipCardsOf, hasSkill, indexOfGeneral, virtualCardRegistry } from './base'
import { dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { pindianStart } from './pindian'
import { registerGeneralTriggerHook } from './general-trigger-hooks'

export interface WangYangZuSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
}

let deps: WangYangZuSkillDeps

export function initWangYangZuSkills(d: WangYangZuSkillDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 通用小工具
// ─────────────────────────────────────────────────────────────

const BASIC_NAMES = [BasicCardName.ATTACK, BasicCardName.PEACH, BasicCardName.WINE] as const

const ctxOf = (pending: unknown): Record<string, unknown> =>
    ((pending as { context?: unknown }).context ?? {}) as Record<string, unknown>

function makeVirtualBasic(state: GameState, owner: GeneralInstance, skillId: string, name: string): Card {
    const idx = indexOfGeneral(state, owner)
    const id = `${skillId}_${state.turnSerial ?? 0}_${state.log?.length ?? 0}_${idx}_${name}`
    const vc: Card = {
        id, suit: CardSuit.NONE, value: 1, category: CardCategory.BASIC,
        name: name as BasicCardName, nature: name === BasicCardName.ATTACK ? 'fire' : 'normal', virtual: true,
    } as Card
    if (name === BasicCardName.ATTACK) {
        // 普通【杀】（虚牌无花色）
        ;(vc as unknown as { nature: string }).nature = 'normal'
    }
    virtualCardRegistry.set(id, vc)
    return vc
}

// ─────────────────────────────────────────────────────────────
// 族王明山 · 弹雀
// ─────────────────────────────────────────────────────────────

const DIANQUE = 'wangmingshan_zu_dianque'
const ASK_DIANQUE_TARGET = 'wangmingshan_zu_dianque_target'

function dianqueEligible(state: GameState, owner: GeneralInstance, value: number): number[] {
    const prev = owner.dianquePoints ?? []
    if (prev.length === 0) return []
    const diffs = [...new Set(prev.map(p => Math.abs(value - p)).filter(d => d > 0))]
    if (diffs.length === 0) return []
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== owner && diffs.some(d => g.hand.length === d || g.hp === d))
        .map(({ i }) => i)
}

registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, DIANQUE)) return
    if (typeof card.value !== 'number' || card.value < 1) return
    const prev = user.dianquePoints ?? []
    if (user.dianqueTurn !== state.turnSerial) {
        const cands = dianqueEligible(state, user, card.value)
        if (cands.length > 0) {
            user.dianqueTurn = state.turnSerial
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, user),
                context: {
                    skillId: ASK_DIANQUE_TARGET, skillName: '弹雀',
                    description: `【弹雀】：可对一名手牌数或体力值等于差值的角色造成1点伤害`,
                    candidateIndices: cands,
                },
            })
            addLog(state, `【${getGeneralName(user)}】可发动【弹雀】`)
        }
    }
    if (!prev.includes(card.value)) user.dianquePoints = [...prev, card.value]
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_DIANQUE_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return
    addLog(state, `【${getGeneralName(general)}】【弹雀】对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, general, target, 1)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 族王明山 · 剩墨
// ─────────────────────────────────────────────────────────────

const SHENGMO = 'wangmingshan_zu_shengmo'
const ASK_SHENGMO_PICK = 'wangmingshan_zu_shengmo_pick'
const ASK_SHENGMO_USE = 'wangmingshan_zu_shengmo_use'
const ASK_SHENGMO_TARGET = 'wangmingshan_zu_shengmo_target'

const runShengmo: SkillHandler = (state, general) => {
    if (!hasSkill(general, SHENGMO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【剩墨】只能在你的出牌阶段发动' }
    }
    const round = currentRound(state)
    if (general.shengmoRound === round) return { error: '本轮已发动过【剩墨】' }
    const used = general.shengmoUsedPoints ?? []
    const pool = state.discard.filter(c => c.discardTurn === state.turnSerial && !used.includes(c.value))
    if (pool.length === 0) return { error: '【剩墨】：本回合弃牌堆中没有可选择的牌' }
    general.shengmoRound = round
    askPickCard(state, general, ASK_SHENGMO_PICK, '剩墨',
        '【剩墨】：获得本回合弃牌堆中的一张牌（不能是此前以此法选过的点数）',
        { count: 1, mode: 'shengmo', candidateCardIds: pool.map(c => c.id) })
    addLog(state, `【${getGeneralName(general)}】发动【剩墨】`)
    return undefined
}
registerSkillHandler(SHENGMO, runShengmo)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_SHENGMO_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds ?? []).filter((x): x is string => typeof x === 'string')
    const cid = ids[0]
    const di = state.discard.findIndex(c => c.id === cid)
    if (di < 0) return
    const card = state.discard[di]
    // 比较点数时把本回合弃牌堆里的牌（含本牌）一起算
    const turnValues = state.discard.filter(c => c.discardTurn === state.turnSerial).map(c => c.value)
    const maxV = Math.max(...turnValues)
    const minV = Math.min(...turnValues)
    state.discard.splice(di, 1)
    general.hand.push(card)
    general.shengmoUsedPoints = [...(general.shengmoUsedPoints ?? []), card.value]
    addLog(state, `【${getGeneralName(general)}】【剩墨】获得${cardFullName(card)}`)
    if (card.value === maxV || card.value === minV) return
    const usedNames = general.shengmoUsedBasics ?? []
    const options: { action: string; label: string }[] = []
    for (const nm of BASIC_NAMES) {
        if (usedNames.includes(nm)) continue
        const vc = makeVirtualBasic(state, general, 'wangmingshan_zu_shengmo_v', nm)
        const info = quoteVirtualUse(state, general, vc)
        virtualCardRegistry.delete(vc.id)
        if (!info.usable) continue
        options.push({ action: `use:${nm}`, label: `视为使用【${cardNameOf(nm)}】` })
    }
    if (options.length === 0) return
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_SHENGMO_USE, skillName: '剩墨',
            description: '此牌点数在弃牌堆中不为最大或最小，可视为使用一张以此法未使用过的基本牌',
            options,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHENGMO_USE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) return
    const name = action.slice(4)
    const vc = makeVirtualBasic(state, general, 'wangmingshan_zu_shengmo_v', name)
    const info = quoteVirtualUse(state, general, vc)
    if (!info.usable) {
        virtualCardRegistry.delete(vc.id)
        return
    }
    if (name === BasicCardName.ATTACK) {
        const cands = info.targets.length > 0
            ? info.targets
            : state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive && g !== general).map(({ i }) => i)
        if (cands.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: ASK_SHENGMO_TARGET, skillName: '剩墨',
                    description: '为视为使用的【杀】选择目标',
                    candidateIndices: cands,
                    shengmoCardId: vc.id,
                },
            })
            return
        }
    }
    general.shengmoUsedBasics = [...(general.shengmoUsedBasics ?? []), name]
    addLog(state, `【${getGeneralName(general)}】【剩墨】视为使用【${cardNameOf(name)}】`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, [])
    if (outcome && 'error' in outcome) logShengmoFail(state, general, name, outcome.error)
}) as ResponseHandler)

function logShengmoFail(state: GameState, general: GeneralInstance, name: string, err: string): void {
    addLog(state, `【${getGeneralName(general)}】【剩墨】不能视为使用【${cardNameOf(name)}】：${err}`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_SHENGMO_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const vc = virtualCardRegistry.get(String(ctx.shengmoCardId ?? ''))
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!vc || !target?.alive) return
    general.shengmoUsedBasics = [...(general.shengmoUsedBasics ?? []), BasicCardName.ATTACK]
    addLog(state, `【${getGeneralName(general)}】【剩墨】视为对【${getGeneralName(target)}】使用【杀】`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, [target])
    if (outcome && 'error' in outcome) logShengmoFail(state, general, BasicCardName.ATTACK, outcome.error)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 族王昶 · 开济
// ─────────────────────────────────────────────────────────────

const KAIJI = 'wangchang_zu_kaiji'
const ASK_KAIJI_TARGET = 'wangchang_zu_kaiji_target'
const ASK_KAIJI_PICK = 'wangchang_zu_kaiji_pick'
const ASK_KAIJI_USE = 'wangchang_zu_kaiji_use'
const ASK_KAIJI_TARGET2 = 'wangchang_zu_kaiji_target2'

const runKaiji: SkillHandler = (state, general) => {
    if (!hasSkill(general, KAIJI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【开济】只能在你的出牌阶段发动' }
    }
    if (general.skillsUsedThisTurn.includes(KAIJI)) return { error: '本回合已发动过【开济】' }
    if (general.hand.length === 0) return { error: '【开济】：你没有手牌' }
    const round = currentRound(state)
    const usedMap = general.kaijiTargetsRound ?? {}
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && usedMap[String(i)] !== round)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '【开济】：本轮每名角色都已被选择过' }
    general.skillsUsedThisTurn.push(KAIJI)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_KAIJI_TARGET, skillName: '开济',
            description: '选择一名角色，令其弃置你的一张手牌；若此牌可以使用，你可以使用之并摸一张牌',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【开济】`)
    return undefined
}
registerSkillHandler(KAIJI, runKaiji)

function kaijiCardUsable(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return BASIC_NAMES.includes(card.name as typeof BASIC_NAMES[number])
    if (card.category === CardCategory.TRICK) return card.trickType === TrickType.INSTANT && card.name !== 'negate'
    return false
}

function kaijiNeedsTarget(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return card.name === BasicCardName.ATTACK
    if (card.category === CardCategory.TRICK) {
        return !['draw_two', 'barbarians', 'arrows', 'peach_garden', 'harvest', 'iron_chain'].includes(String(card.name))
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_KAIJI_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || general.hand.length === 0) return
    const round = currentRound(state)
    general.kaijiTargetsRound = { ...(general.kaijiTargetsRound ?? {}), [String(tIdx)]: round }
    general.kaijiTargetIndex = tIdx
    askPickCard(state, general, ASK_KAIJI_PICK, '开济',
        `【开济】：弃置你的一张手牌（目标：【${getGeneralName(target)}】）`,
        { count: 1, mode: 'kaiji', candidateCardIds: general.hand.map(c => c.id), immediate: true })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_KAIJI_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds ?? []).filter((x): x is string => typeof x === 'string')
    const cid = ids[0]
    const removed = cid ? removeCardFromHandOrEquip(state, general, cid) : undefined
    if (!removed || 'error' in removed) return
    const card = removed as Card
    addLog(state, `【${getGeneralName(general)}】【开济】弃置${cardFullName(card)}`)
    if (!kaijiCardUsable(card)) return
    general.kaijiPendingCardId = card.id
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_KAIJI_USE, skillName: '开济',
            description: `此牌${cardFullName(card)}可以使用，是否使用之并摸一张牌？`,
            options: [
                { action: 'use', label: '使用之并摸一张牌' },
                { action: 'decline', label: '不使用' },
            ],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_KAIJI_USE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const cid = general.kaijiPendingCardId
    general.kaijiPendingCardId = undefined
    if (action !== 'use' || !cid) return
    const card = state.discard.find(c => c.id === cid) ?? [...general.hand, ...equipCardsOf(general)].find(c => c.id === cid)
    if (!card) return
    if (card.category === CardCategory.BASIC && card.name === BasicCardName.PEACH) {
        if (general.hp >= general.maxHp) return
        addLog(state, `【${getGeneralName(general)}】【开济】使用${cardFullName(card)}`)
        deps.dispatchCardUse(state, general, card, -1, [general])
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        return
    }
    if (card.category === CardCategory.BASIC && card.name === BasicCardName.WINE) {
        addLog(state, `【${getGeneralName(general)}】【开济】使用${cardFullName(card)}`)
        deps.dispatchCardUse(state, general, card, -1, [])
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        return
    }
    if (kaijiNeedsTarget(card)) {
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && (card.category !== CardCategory.BASIC || g !== general))
            .map(({ i }) => i)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_KAIJI_TARGET2, skillName: '开济',
                description: `为${cardFullName(card)}选择目标`,
                candidateIndices: cands,
                kaijiCardId: card.id,
            },
        })
        return
    }
    const targets = card.name === BasicCardName.ATTACK ? [] : state.generals.filter(g => g.alive && g !== general)
    addLog(state, `【${getGeneralName(general)}】【开济】使用${cardFullName(card)}`)
    deps.dispatchCardUse(state, general, card, -1, targets)
    const drawn2 = drawForGeneral(state, general, 1)
    general.hand.push(...drawn2)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_KAIJI_TARGET2, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const card = state.discard.find(c => c.id === String(ctx.kaijiCardId ?? ''))
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!card || !target?.alive) return
    addLog(state, `【${getGeneralName(general)}】【开济】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
    deps.dispatchCardUse(state, general, card, -1, [target])
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 族杨赐 · 切议 / 谏直
// ─────────────────────────────────────────────────────────────

const QIEYI = 'yangci_zu_qieyi'
const JIANDZHI = 'yangci_zu_jiandzhi'

const cardColor = (c: Card): string =>
    (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) ? 'red' : 'black'

/** 出牌阶段开始时：观看牌堆顶两张牌并初始化本回合记录 */
export function maybeYangciQieyiStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, QIEYI)) return
    general.qieyiTurn = state.turnSerial
    general.qieyiSuitsTurn = []
    general.qieyiTriggersTurn = 0
    general.qieyiViewed = state.deck.slice(0, 2).map(c => `${cardColor(c)}|${c.category}`)
    if (general.qieyiViewed.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【切议】观看牌堆顶${general.qieyiViewed.length}张牌`)
    }
}

registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, QIEYI)) return
    if (user.qieyiTurn !== state.turnSerial) return
    if (card.suit === CardSuit.NONE) return
    const suits = user.qieyiSuitsTurn ?? []
    if (suits.includes(card.suit)) return
    user.qieyiSuitsTurn = [...suits, card.suit]
    const viewed = user.qieyiViewed ?? []
    if (viewed.length === 0) return
    const top = state.deck[0]
    if (!top) return
    const same = viewed.some(v => v === `${cardColor(top)}|${top.category}`)
    user.qieyiTriggersTurn = (user.qieyiTriggersTurn ?? 0) + 1
    if (same) {
        state.deck.shift()
        user.hand.push(top)
        addLog(state, `【${getGeneralName(user)}】【切议】观看的两张牌颜色或类别相同，获得展示的${cardFullName(top)}`)
    } else {
        addLog(state, `【${getGeneralName(user)}】【切议】展示牌堆顶的${cardFullName(top)}并留在牌堆顶`)
    }
})

/** 结束阶段：谏直 */
export function maybeYangciJiandzhiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, JIANDZHI)) return
    const x = general.qieyiTriggersTurn ?? 0
    const usedSuits = general.qieyiSuitsTurn ?? []
    general.qieyiTurn = undefined
    general.qieyiTriggersTurn = 0
    general.qieyiViewed = []
    if (x <= 0) return
    for (let i = 0; i < x; i += 1) {
        if (state.deck.length === 0) break
        const jc = state.deck.shift()!
        state.discard.push(jc)
        addLog(state, `【${getGeneralName(general)}】【谏直】判定：${cardFullName(jc)}`)
        if (usedSuits.includes(jc.suit)) {
            general.hand.push(jc)
            state.discard.pop()
            addLog(state, `【${getGeneralName(general)}】【谏直】将${cardFullName(jc)}分配给自己`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【谏直】判定牌为未使用过的花色，受到1点无来源雷电伤害`)
            dealDamage(state, null, general, 1, undefined, { nature: 'thunder' })
            if (!general.alive) break
        }
    }
}

// ─────────────────────────────────────────────────────────────
// 族杨彪 · 间难 / 义叱
// ─────────────────────────────────────────────────────────────

const JIANNAN = 'yangbiao_zu_jiannan'
const YICHI = 'yangbiao_zu_yichi'
const ASK_JIANNAN_START = 'yangbiao_zu_jiannan_start'
const ASK_JIANNAN_TRIGGER = 'yangbiao_zu_jiannan_trigger'

/** 出牌阶段开始时：间难询问 */
export function maybeYangbiaoJiannanStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, JIANNAN)) return
    if (general.jiannanTurn === state.turnSerial) return
    general.jiannanTurn = state.turnSerial
    general.jiannanOptionsTurn = []
    general.jiannanCountTurn = 0
    general.jiannanCardIds = []
    general.jiannanActivePhaseKey = undefined
    if (state.deck.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_JIANNAN_START, skillName: '间难',
            description: '可以摸两张牌。若如此做，此阶段一名角色失去所有“间难”牌或最后的手牌后，令一名角色执行一项间难选项',
            options: [
                { action: 'confirm', label: '摸两张牌（间难）' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【间难】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JIANNAN_START, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    general.jiannanCardIds = drawn.map(c => c.id)
    general.jiannanCountTurn = (general.jiannanCountTurn ?? 0) + 1
    general.jiannanActivePhaseKey = currentPhaseKey(state)
    addLog(state, `【${getGeneralName(general)}】【间难】摸${drawn.length}张牌（记为“间难”牌）`)
}) as ResponseHandler)

/** 间难选项对某角色执行（1 弃两张牌；2 摸两张牌；3 重铸所有装备牌；4 锦囊置顶或失去1点体力） */
function applyJiannanOption(state: GameState, target: GeneralInstance, option: number): void {
    if (!target.alive) return
    const tName = getGeneralName(target)
    if (option === 1) {
        const drop = [...target.hand].sort((a, b) => a.value - b.value).slice(0, Math.min(2, target.hand.length))
        for (const c of drop) {
            const idx = target.hand.findIndex(h => h.id === c.id)
            if (idx >= 0) target.hand.splice(idx, 1)
        }
        discardCardsOf(state, target, drop)
        addLog(state, `【间难】令【${tName}】弃置${drop.length}张牌`)
    } else if (option === 2) {
        const drawn = drawForGeneral(state, target, 2)
        target.hand.push(...drawn)
        addLog(state, `【间难】令【${tName}】摸${drawn.length}张牌`)
    } else if (option === 3) {
        const equips = equipCardsOf(target)
        for (const eq of equips) {
            const slot = Object.entries(target.equip).find(([, v]) => v?.id === eq.id)?.[0] as keyof typeof target.equip | undefined
            if (!slot) continue
            target.equip[slot] = undefined
        }
        if (equips.length > 0) discardCardsOf(state, target, equips)
        for (let i = 0; i < equips.length; i += 1) {
            const drawn = drawForGeneral(state, target, 1)
            target.hand.push(...drawn)
        }
        addLog(state, `【间难】令【${tName}】重铸${equips.length}张装备牌`)
    } else if (option === 4) {
        const trick = target.hand.find(c => c.category === CardCategory.TRICK)
        if (trick) {
            target.hand.splice(target.hand.indexOf(trick), 1)
            state.deck.unshift(trick)
            addLog(state, `【间难】令【${tName}】将${cardFullName(trick)}置于牌堆顶`)
        } else {
            addLog(state, `【间难】令【${tName}】失去1点体力`)
            loseHp(state, target, 1)
        }
    }
}

/**
 * 间难②：阶段内「一名角色失去所有间难牌或最后的手牌后」触发一次（接入 skill-core 的通用同步点）。
 */
export function maybeYangbiaoJiannanCheck(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, JIANNAN)) continue
        const key = owner.jiannanActivePhaseKey
        if (!key || key.endsWith('|done')) continue
        if (key !== currentPhaseKey(state)) continue
        const emptyHand = state.generals.some(g => g.alive && g.hand.length === 0)
        const jnIds = owner.jiannanCardIds ?? []
        const lostAll = jnIds.length > 0 && jnIds.every(id => !owner.hand.some(c => c.id === id))
        if (!emptyHand && !lostAll) continue
        if (state.generals.some(g => g.alive && g.hp <= 0)) continue
        owner.jiannanActivePhaseKey = `${key}|done`
        const remain = [1, 2, 3, 4].filter(o => !(owner.jiannanOptionsTurn ?? []).includes(o))
        if (remain.length === 0) continue
        const options = remain.map(o => ({
            action: `jn${o}`,
            label: o === 1 ? '令一名角色弃置两张牌'
                : o === 2 ? '令一名角色摸两张牌'
                : o === 3 ? '令一名角色重铸所有装备牌'
                : '令一名角色将一张锦囊牌置于牌堆顶或失去1点体力',
        }))
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_JIANNAN_TRIGGER, skillName: '间难',
                description: '一名角色失去所有“间难”牌或最后的手牌：令一名角色执行一项（每回合每项限一次）',
                options,
            },
        })
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JIANNAN_TRIGGER, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const m = action.match(/^jn(\d)$/)
    if (!m) return
    const opt = Number(m[1])
    if ((general.jiannanOptionsTurn ?? []).includes(opt)) return
    general.jiannanOptionsTurn = [...(general.jiannanOptionsTurn ?? []), opt]
    // 目标默认取当前回合角色（如已阵亡则取自己）
    const current = state.generals[state.activeGeneralIndex] ?? general
    const target = current.alive ? current : general
    applyJiannanOption(state, target, opt)
}) as ResponseHandler)

/** 结束阶段：义叱（拼点，若你赢，没赢的角色依次执行「间难」前 X 个选项） */
export function maybeYangbiaoYichiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, YICHI)) return
    const x = general.jiannanCountTurn ?? 0
    general.jiannanCountTurn = 0
    general.jiannanActivePhaseKey = undefined
    general.jiannanCardIds = []
    if (x <= 0) return
    if (general.hand.length === 0) return
    const foe = state.generals.find(g => g.alive && g !== general && g.hand.length > 0)
    if (!foe) return
    if (!pindianStart(state, general, foe, YICHI, '义叱', { yangbiaoYichiX: Math.min(x, 4) })) return
    addLog(state, `【${getGeneralName(general)}】【义叱】与【${getGeneralName(foe)}】拼点`)
}

/** 拼点结算后：义叱赢 → 没赢的角色依次执行「间难」前 X 个选项 */
export function applyYangbiaoYichiWin(state: GameState, winner: GeneralInstance, loser: GeneralInstance, x: number): void {
    if (!winner.alive || !loser.alive || x <= 0) return
    const firstOpts = [1, 2, 3, 4].slice(0, Math.min(x, 4))
    addLog(state, `【${getGeneralName(winner)}】【义叱】拼点赢，【${getGeneralName(loser)}】依次执行前${firstOpts.length}个间难选项`)
    for (const opt of firstOpts) {
        if (!loser.alive) break
        applyJiannanOption(state, loser, opt)
    }
}

// 占位：auto-execute 注册留白（本文件无延迟续跑）
void registerAutoExecute
void TurnPhase
registerGeneralTriggerHook(maybeYangbiaoJiannanCheck)

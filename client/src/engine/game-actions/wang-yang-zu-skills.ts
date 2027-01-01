import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池：族王明山 / 族王昶 / 族杨赐 / 族杨彪。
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
 * - 剩墨的「本回合弃牌堆」按弃牌堆中 `discardTurn === turnSerial` 的牌计；主动空闲时点与
 *   响应【闪】【杀】【桃】共用 `shengmo-utils.ts`，作者确认支持响应时从弃牌堆取牌印基本牌。
 * - 开济的「令其弃置你的一张手牌」：由被选角色走弃牌区域协议选一张手牌（手牌背面随机、不展示牌面）。
 * - 切议观看的牌按牌堆实际顺序记录颜色/类别（不下移、不公开）；「将一张牌置于牌堆顶」按展示的牌留在牌堆顶。
 * - 谏直的判定逐张直接执行（不走鬼才/缓释介入）；「分配」按分给你自己结算。
 * - 间难的「失去所有间难牌或最后手牌」：记录杨彪摸牌后仍非空的角色集合，之后任一角色从非空变为空手
 *   （阶段开始就空手的不算）或全部间难牌离开杨彪手牌时触发一次。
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
import { addLog, getAttackRange } from '../game-state'
import { cardFullName, cardNameOf, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { quoteVirtualUse } from '../legal-actions'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerAutoExecute } from './auto-execute'
import { registerCardUsedHook, registerSlashSettledHook } from './card-used-hooks'
import { registerResponseCardUseHook } from './response-card-use-hooks'
import { askPickCard } from './skill-primitives'
import { clearCentralMark, currentPhaseKey, currentRound, discardCardsOf, equipCardsOf, getCentralCards, hasSkill, indexOfGeneral, markCentralCard, virtualCardRegistry, wineUsableThisTurn } from './base'
import { dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { pindianStart } from './pindian'
import { performSkillJudge } from './judge'
import { registerGeneralTriggerHook } from './general-trigger-hooks'
import { makeShengmoVirtualBasic, shengmoCandidateCards } from './shengmo-utils'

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

const BASIC_NAMES = [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH, BasicCardName.WINE] as const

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
        .filter(({ g }) => g.alive && diffs.some(d => g.hand.length === d || g.hp === d))
        .map(({ i }) => i)
}

/** 弹雀：使用牌结算结束后记录点数并判定是否可造成伤害；剩墨印出的无点数虚拟牌会掐断已记录点数 */
function processDianqueCardUse(state: GameState, user: GeneralInstance, card: Card): void {
    if (!user.alive || !hasSkill(user, DIANQUE)) return
    // 剩墨/其他视为使用的虚拟牌：没有实体点数，不能参与弹雀差值，且掐断此前的点数记录
    if (card.suit === CardSuit.NONE || typeof card.value !== 'number' || card.value < 1) {
        if ((user.dianquePoints ?? []).length > 0) user.dianquePoints = []
        return
    }
    const prev = user.dianquePoints ?? []
    if (user.dianqueTurn !== state.turnSerial) {
        const alreadyAsked = state.pendingResponseQueue.some(p =>
            p.type === ResponseType.SKILL_CHOOSE_TARGET
            && pendingCtx(p).skillId === ASK_DIANQUE_TARGET
            && p.targetGeneralIndex === indexOfGeneral(state, user))
        const cands = dianqueEligible(state, user, card.value)
        if (!alreadyAsked && cands.length > 0) {
            // 不在这里提前消耗每回合一次的额度：玩家/AI 取消选目标时不白耗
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
}

/** 延迟到【杀】全部结算完毕后再记录/弹雀 */
const pendingDianqueSlashes = new Map<string, number>()

registerCardUsedHook((state, user, card) => {
    if (card.category === CardCategory.BASIC && isSlashCard(card)) {
        pendingDianqueSlashes.set(card.id, indexOfGeneral(state, user))
        return
    }
    processDianqueCardUse(state, user, card)
})

registerSlashSettledHook((state, card) => {
    const userIdx = pendingDianqueSlashes.get(card.id)
    if (userIdx === undefined) return
    pendingDianqueSlashes.delete(card.id)
    const user = state.generals[userIdx]
    if (user?.alive) processDianqueCardUse(state, user, card)
})

// 回合外响应使用的【闪】/【桃】/【无懈可击】也算「使用一张牌」；响应打出的【杀】不算使用
registerResponseCardUseHook((state, user, card) => {
    if (card.category === CardCategory.BASIC && isSlashCard(card)) return
    processDianqueCardUse(state, user, card)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_DIANQUE_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    const allowed = pendingCtx(pending).candidateIndices ?? []
    if (!target?.alive || !allowed.includes(tIdx!)) return
    // 选定目标才记为已发动本回合的弹雀
    general.dianqueTurn = state.turnSerial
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
    if (state.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(p).skillId === ASK_SHENGMO_PICK)) return { error: '正在选择【剩墨】的牌' }
    const pool = shengmoCandidateCards(state, general)
    if (pool.length === 0) return { error: '【剩墨】：本回合弃牌堆中没有可选择的牌' }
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
    const turnValues = getCentralCards(state).map(c => c.value)
    const maxV = Math.max(...turnValues)
    const minV = Math.min(...turnValues)
    general.shengmoRound = currentRound(state)
    state.discard.splice(di, 1)
    clearCentralMark(card)
    general.hand.push(card)
    general.shengmoUsedPoints = [...(general.shengmoUsedPoints ?? []), card.value]
    addLog(state, `【${getGeneralName(general)}】【剩墨】获得${cardFullName(card)}`)
    if (card.value === maxV || card.value === minV) return
    const usedNames = general.shengmoUsedBasics ?? []
    const options: { action: string; label: string }[] = []
    for (const nm of BASIC_NAMES) {
        if (usedNames.includes(nm)) continue
        const vc = makeShengmoVirtualBasic(state, general, nm)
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
    const vc = makeShengmoVirtualBasic(state, general, name)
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
                    wangmingshan_zu_shengmo_cardId: vc.id,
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
    const ctx = pendingCtx(pending)
    const vc = virtualCardRegistry.get(String(ctx.wangmingshan_zu_shengmo_cardId ?? ''))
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
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_KAIJI_TARGET, skillName: '开济',
            description: '选择一名角色，令其弃置你的一张手牌；若此牌可以使用，你可以使用之并摸一张牌',
            candidateIndices: cands,
        },
    })
    return undefined
}
registerSkillHandler(KAIJI, runKaiji)

function kaijiCardUsable(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return isSlashCard(card) || card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE
    if (card.category === CardCategory.TRICK) return card.trickType === TrickType.INSTANT && card.name !== 'negate'
    // 开济弃出的是手牌，装备牌也是手牌，弃出后可以正常使用（并因牌已离开手牌区而触发中流）
    if (card.category === CardCategory.EQUIPMENT) return true
    return false
}

function kaijiNeedsTarget(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return isSlashCard(card)
    if (card.category === CardCategory.TRICK) {
        return !['draw_two', 'barbarians', 'arrows', 'peach_garden', 'harvest', 'iron_chain'].includes(String(card.name))
    }
    return false
}

/** 当前局面下这张牌是否真的用得出（用于开济询问与 AI 选项） */
export function kaijiCardUsableNow(state: GameState, owner: GeneralInstance, card: Card): boolean {
    if (!kaijiCardUsable(card)) return false
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.PEACH) return owner.hp < owner.maxHp
        if (card.name === BasicCardName.WINE) return wineUsableThisTurn(state, owner, card)
        if (isSlashCard(card)) {
            return state.generals.some(g => g.alive && g !== owner
                && getAttackRange(owner, g, state.generals).inRange)
        }
    }
    if (kaijiNeedsTarget(card)) {
        return state.generals.some(g => g.alive && (card.category !== CardCategory.BASIC || g !== owner))
    }
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_KAIJI_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || general.hand.length === 0) return
    // 选定目标后才记账：取消选择/非法目标不白耗本回合的开济次数
    if (!general.skillsUsedThisTurn.includes(KAIJI)) general.skillsUsedThisTurn.push(KAIJI)
    const round = currentRound(state)
    general.kaijiTargetsRound = { ...(general.kaijiTargetsRound ?? {}), [String(tIdx)]: round }
    general.kaijiTargetIndex = tIdx
    addLog(state, `【${getGeneralName(general)}】发动【开济】`)
    // 由被选角色弃置王昶的一张手牌：手牌不公开，走「拆」协议随机抽一张
    state.pendingResponseQueue.unshift({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: tIdx!,
        context: {
            skillId: KAIJI,
            skillName: '开济',
            trickType: 'dismantle',
            onlyHand: true,
            label: '开济',
            targetIndex: indexOfGeneral(state, general),
            description: `选择弃置【${getGeneralName(general)}】的一张手牌`,
        },
    })
}) as ResponseHandler)

/** 开济：被选角色弃置手牌后，询问王昶是否使用之并摸一张牌（由 respondTrickTargetCardPick 调用） */
export function continueKaijiAfterDiscard(state: GameState, owner: GeneralInstance, card: Card): void {
    if (!owner.alive) return
    if (!kaijiCardUsableNow(state, owner, card)) return
    owner.kaijiPendingCardId = card.id
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_KAIJI_USE, skillName: '开济',
            description: `此牌${cardFullName(card)}可以使用，是否使用之并摸一张牌？`,
            options: [
                { action: 'use', label: '使用之并摸一张牌' },
                { action: 'decline', label: '不使用' },
            ],
        },
    })
}

/** 开济：用弃牌堆里的那张牌（不再重复推进弃牌堆）；使用成功后延迟结算摸牌 */
const pendingKaijiSlashDraws = new Map<string, number>()
registerSlashSettledHook((state, card) => {
    const ownerIdx = pendingKaijiSlashDraws.get(card.id)
    if (ownerIdx === undefined) return
    pendingKaijiSlashDraws.delete(card.id)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const drawn = drawForGeneral(state, owner, 1)
    owner.hand.push(...drawn)
})

function finishKaijiDraw(state: GameState, owner: GeneralInstance, card: Card): void {
    if (card.category === CardCategory.BASIC && isSlashCard(card)) {
        // 开济的摸牌要在所用的牌（以及被弃牌触发的反制技能）结算完之后再摸
        pendingKaijiSlashDraws.set(card.id, indexOfGeneral(state, owner))
        return
    }
    const drawn = drawForGeneral(state, owner, 1)
    owner.hand.push(...drawn)
}

function dispatchKaijiCard(
    state: GameState,
    owner: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): { error: string } | void {
    // 该牌此刻在弃牌堆里：先从弃牌堆取出再派发，否则使用结束时又会把同一张牌 push 一次造成重复
    const di = state.discard.findIndex(c => c.id === card.id)
    if (di >= 0) state.discard.splice(di, 1)
    const outcome = deps.dispatchCardUse(state, owner, card, -1, targets, { __usedFromNonHand: true })
    if (outcome && 'error' in outcome) {
        if (!state.discard.includes(card)) enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(owner)}】【开济】使用${cardFullName(card)}未成立：${outcome.error}`)
        return outcome
    }
    addLog(state, `【${getGeneralName(owner)}】【开济】使用${cardFullName(card)}`)
    finishKaijiDraw(state, owner, card)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_KAIJI_USE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const cid = general.kaijiPendingCardId
    general.kaijiPendingCardId = undefined
    if (action !== 'use' || !cid) return
    const card = state.discard.find(c => c.id === cid) ?? [...general.hand, ...equipCardsOf(general)].find(c => c.id === cid)
    if (!card) return
    if (!kaijiCardUsableNow(state, general, card)) return
    if (card.category === CardCategory.BASIC && card.name === BasicCardName.PEACH) {
        dispatchKaijiCard(state, general, card, [general])
        return
    }
    if (card.category === CardCategory.BASIC && card.name === BasicCardName.WINE) {
        dispatchKaijiCard(state, general, card, [])
        return
    }
    if (card.category === CardCategory.EQUIPMENT) {
        dispatchKaijiCard(state, general, card, [])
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
                wangchang_zu_kaiji_cardId: card.id,
            },
        })
        return
    }
    const targets = state.generals.filter(g => g.alive && g !== general)
    dispatchKaijiCard(state, general, card, targets)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_KAIJI_TARGET2, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const card = state.discard.find(c => c.id === String(ctx.wangchang_zu_kaiji_cardId ?? ''))
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!card || !target?.alive) return
    addLog(state, `【${getGeneralName(general)}】【开济】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
    dispatchKaijiCard(state, general, card, [target])
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 族杨赐 · 切议 / 谏直
// ─────────────────────────────────────────────────────────────

const QIEYI = 'yangci_zu_qieyi'
const JIANDZHI = 'yangci_zu_jiandzhi'
const QIEYI_TOP = 'yangci_zu_qieyi_top'
const JIANDZHI_GIVE = 'yangci_zu_jiandzhi_give'

const cardColor = (c: Card): string =>
    (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) ? 'red' : 'black'

/** 出牌阶段开始时：观看牌堆顶两张牌并初始化本回合记录 */
export function maybeYangciQieyiStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, QIEYI)) return
    general.qieyiTurn = state.turnSerial
    general.qieyiSuitsTurn = []
    general.qieyiViewed = state.deck.slice(0, 2).map(c => `${cardColor(c)}|${c.category}`)
    // 切议「观看两张」本身计一次发动：谏直最多判定 X 次 = 观看 1 次 + 本回合首次使用的花色数
    general.qieyiTriggersTurn = general.qieyiViewed.length > 0 ? 1 : 0
    if (general.qieyiViewed.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【切议】观看牌堆顶${general.qieyiViewed.length}张牌`)
    }
}

/** 切议：亮出牌堆顶一张牌，与使用的牌颜色或类别相同则获得，否则由自己选一张手牌/装备牌置顶 */
registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, QIEYI)) return
    if (user.qieyiTurn !== state.turnSerial) return
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, user)) return
    if (card.suit === CardSuit.NONE) return
    const suits = user.qieyiSuitsTurn ?? []
    if (suits.includes(card.suit)) return
    user.qieyiSuitsTurn = [...suits, card.suit]
    user.qieyiTriggersTurn = (user.qieyiTriggersTurn ?? 0) + 1
    const top = state.deck[0]
    if (!top) return
    const same = cardColor(top) === cardColor(card) || top.category === card.category
    if (same) {
        state.deck.shift()
        user.hand.push(top)
        addLog(state, `【${getGeneralName(user)}】【切议】亮出${cardFullName(top)}，与所用牌颜色或类别相同，获得之`)
        return
    }
    const own = [...user.hand, ...equipCardsOf(user)].filter(c => c.id !== top.id)
    addLog(state, `【${getGeneralName(user)}】【切议】亮出${cardFullName(top)}，与所用牌颜色或类别不同，需将一张牌置于牌堆顶`)
    if (own.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: QIEYI_TOP, skillName: '切议',
            description: '将你的一张手牌或装备区的牌置于牌堆顶',
            count: 1, minCount: 1, maxCount: 1,
            candidateCardIds: own.map(c => c.id),
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QIEYI_TOP, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const cid = (data.cardIds ?? [])[0]
    if (!cid) return
    let moved: Card | undefined
    const hi = general.hand.findIndex(c => c.id === cid)
    if (hi >= 0) moved = general.hand.splice(hi, 1)[0]
    if (!moved) {
        const slot = Object.entries(general.equip).find(([, v]) => v?.id === cid)?.[0] as keyof typeof general.equip | undefined
        if (slot) {
            moved = general.equip[slot]
            general.equip[slot] = undefined
        }
    }
    if (!moved) return
    state.deck.unshift(moved)
    addLog(state, `【${getGeneralName(general)}】【切议】将${cardFullName(moved)}置于牌堆顶`)
}) as ResponseHandler)

/** 谏直逐次判定：走通用判定流程（可被鬼道/缓释/鬼才/神品等改判），结算见 judge.ts */
function continueJiandzhi(state: GameState, general: GeneralInstance, remaining: number, usedSuits: string[]): void {
    if (!general.alive || remaining <= 0) return
    if (state.deck.length === 0) return
    performSkillJudge(state, general, 'yangci_jiandzhi', '谏直', {
        yangci_zu_jiandzhi_remaining: remaining,
        yangci_zu_jiandzhi_usedSuits: usedSuits,
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, JIANDZHI_GIVE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    const cid = String(ctx.yangci_zu_jiandzhi_cardId ?? '')
    const ci = state.discard.findIndex(c => c.id === cid)
    if (!target?.alive || ci < 0) return
    const card = state.discard[ci]
    state.discard.splice(ci, 1)
    clearCentralMark(card)
    target.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【谏直】将${cardFullName(card)}分配给【${getGeneralName(target)}】`)
    continueJiandzhi(state, general,
        Number(ctx.yangci_zu_jiandzhi_remaining ?? 0),
        (ctx.yangci_zu_jiandzhi_usedSuits as string[] | undefined) ?? [])
}) as ResponseHandler)

/** 结束阶段：谏直 */
export function maybeYangciJiandzhiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, JIANDZHI)) return
    const x = Math.min(5, Math.max(0, general.qieyiTriggersTurn ?? 0))
    const usedSuits = [...(general.qieyiSuitsTurn ?? [])]
    general.qieyiTurn = undefined
    general.qieyiTriggersTurn = 0
    general.qieyiViewed = []
    if (x <= 0) return
    continueJiandzhi(state, general, x, usedSuits)
}

// ─────────────────────────────────────────────────────────────
// 族杨彪 · 间难 / 义叱
// ─────────────────────────────────────────────────────────────

const JIANNAN = 'yangbiao_zu_jiannan'
const YICHI = 'yangbiao_zu_yichi'
const ASK_YICHI_TARGET = 'yangbiao_zu_yichi_target'
const ASK_JIANNAN_START = 'yangbiao_zu_jiannan_start'
const ASK_JIANNAN_TRIGGER = 'yangbiao_zu_jiannan_trigger'
const ASK_JIANNAN_TARGET = 'yangbiao_zu_jiannan_target'
const ASK_JIANNAN_OPT4 = 'yangbiao_zu_jiannan_opt4'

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
    general.jiannanNonEmptyIndices = state.generals
        .map((g, i) => (g.alive && g.hand.length > 0 ? i : -1)).filter(i => i >= 0)
    addLog(state, `【${getGeneralName(general)}】【间难】摸${drawn.length}张牌（记为“间难”牌）`)
}) as ResponseHandler)

/** 间难选项对某角色执行（1 弃两张牌；2 摸两张牌；3 重铸所有装备牌；4 锦囊置顶或失去1点体力） */
function applyJiannanOption(state: GameState, target: GeneralInstance, option: number, sync = false): void {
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
        // 重铸所有装备牌：装备区与手牌中的装备牌都算
        const equips = [
            ...target.hand.filter(c => c.category === CardCategory.EQUIPMENT),
            ...equipCardsOf(target),
        ]
        for (const eq of equips) {
            const hi = target.hand.findIndex(c => c.id === eq.id)
            if (hi >= 0) target.hand.splice(hi, 1)
        }
        for (const eq of equips) {
            const slot = Object.entries(target.equip).find(([, v]) => v?.id === eq.id)?.[0] as keyof typeof target.equip | undefined
            if (slot) target.equip[slot] = undefined
        }
        if (equips.length > 0) discardCardsOf(state, target, equips)
        for (let i = 0; i < equips.length; i += 1) {
            const drawn = drawForGeneral(state, target, 1)
            target.hand.push(...drawn)
        }
        addLog(state, `【间难】令【${tName}】重铸${equips.length}张装备牌`)
    } else if (option === 4) {
        const trick = target.hand.find(c => c.category === CardCategory.TRICK)
        if (trick && !sync) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, target),
                context: {
                    skillId: ASK_JIANNAN_OPT4, skillName: '间难',
                    description: '将一张锦囊牌置于牌堆顶，或失去1点体力',
                    yangbiao_zu_jiannan_opt4_trickId: trick.id,
                    options: [
                        { action: 'trick_top', label: `将${cardFullName(trick)}置于牌堆顶` },
                        { action: 'lose_hp', label: '失去1点体力' },
                    ],
                },
            })
            return
        }
        if (trick) {
            const targetIdx = indexOfGeneral(state, target)
            const nowTrick = target.hand.find(c => c.id === trick.id)
            if (nowTrick) {
                target.hand.splice(target.hand.indexOf(nowTrick), 1)
                state.deck.unshift(nowTrick)
                addLog(state, `【间难】令【${tName}】将${cardFullName(nowTrick)}置于牌堆顶`)
                void targetIdx
                return
            }
        }
        addLog(state, `【间难】令【${tName}】失去1点体力`)
        loseHp(state, target, 1)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JIANNAN_OPT4, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    if (String(data.action ?? '') === 'trick_top') {
        const cid = String(ctx.yangbiao_zu_jiannan_opt4_trickId ?? '')
        const trick = general.hand.find(c => c.id === cid && c.category === CardCategory.TRICK)
        if (trick) {
            general.hand.splice(general.hand.indexOf(trick), 1)
            state.deck.unshift(trick)
            addLog(state, `【间难】令【${getGeneralName(general)}】将${cardFullName(trick)}置于牌堆顶`)
            return
        }
    }
    addLog(state, `【间难】令【${getGeneralName(general)}】失去1点体力`)
    loseHp(state, general, 1)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_JIANNAN_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const opt = Number(ctx.yangbiao_zu_jiannan_option ?? 0)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || opt < 1 || opt > 4) return
    addLog(state, `【${getGeneralName(general)}】【间难】选择令【${getGeneralName(target)}】执行选项${opt}`)
    applyJiannanOption(state, target, opt)
}) as ResponseHandler)

/**
 * 间难②：阶段内「一名角色失去所有间难牌或最后的手牌后」触发一次（接入 skill-core 的通用同步点）。
 */
export function maybeYangbiaoJiannanCheck(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, JIANNAN)) continue
        const key = owner.jiannanActivePhaseKey
        if (!key || key.endsWith('|done')) continue
        if (key !== currentPhaseKey(state)) continue
        // 「失去最后的手牌」必须是本阶段从有手牌变成空手牌：只认之前非空、现在为空的角色，
        // 阶段开始就空手的角色不算；若角色后来从空手摸到牌，则把他重新纳入观察。
        const prevNonEmpty = owner.jiannanNonEmptyIndices ?? []
        const emptyHand = prevNonEmpty.some(i => {
            const g = state.generals[i]
            return !!g?.alive && g.hand.length === 0
        })
        owner.jiannanNonEmptyIndices = state.generals
            .map((g, i) => (g.alive && g.hand.length > 0 ? i : -1)).filter(i => i >= 0)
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
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_JIANNAN_TARGET, skillName: '间难',
            description: '选择执行此项间难选项的角色（可以是自己）',
            candidateIndices: cands,
            yangbiao_zu_jiannan_option: opt,
        },
    })
}) as ResponseHandler)

/** 结束阶段：义叱（拼点，若你赢，没赢的角色依次执行「间难」前 X 个选项） */
export function maybeYangbiaoYichiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, YICHI)) return
    const x = general.jiannanCountTurn ?? 0
    general.jiannanCountTurn = 0
    general.jiannanActivePhaseKey = undefined
    general.jiannanCardIds = []
    if (general.hand.length === 0) return
    const cands = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (cands.length === 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === ASK_YICHI_TARGET
        && p.targetGeneralIndex === indexOfGeneral(state, general))) return
    // 可以拼点 = 先确认是否发动并选择拼点对象；取消不扣手牌、不发起拼点
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_YICHI_TARGET,
            skillName: '义叱',
            description: '结束阶段：可与一名有手牌的其他角色拼点，赢则令其执行间难前 X 个选项',
            candidateIndices: cands,
            yangbiao_zu_yichi_x: Math.min(x, 4),
        },
    })
    addLog(state, `【${getGeneralName(general)}】结束阶段可发动【义叱】`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YICHI_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (tIdx === undefined) {
        addLog(state, `【${getGeneralName(general)}】【义叱】放弃发动`)
        return
    }
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!cands.includes(tIdx)) return
    const foe = state.generals[tIdx]
    if (!foe?.alive || general.hand.length === 0 || foe.hand.length === 0) return
    const x = Number(ctx.yangbiao_zu_yichi_x ?? 0)
    if (!pindianStart(state, general, foe, YICHI, '义叱', { yangbiaoYichiX: x })) return
    addLog(state, `【${getGeneralName(general)}】【义叱】与【${getGeneralName(foe)}】拼点`)
}) as ResponseHandler)

/** 拼点结算后：义叱赢 → 没赢的角色依次执行「间难」前 X 个选项 */
export function applyYangbiaoYichiWin(state: GameState, winner: GeneralInstance, loser: GeneralInstance, x: number): void {
    if (!winner.alive || !loser.alive || x <= 0) return
    const firstOpts = [1, 2, 3, 4].slice(0, Math.min(x, 4))
    addLog(state, `【${getGeneralName(winner)}】【义叱】拼点赢，【${getGeneralName(loser)}】依次执行前${firstOpts.length}个间难选项`)
    for (const opt of firstOpts) {
        if (!loser.alive) break
        applyJiannanOption(state, loser, opt, true)
    }
}

// 占位：auto-execute 注册留白（本文件无延迟续跑）
void registerAutoExecute
void TurnPhase
registerGeneralTriggerHook(maybeYangbiaoJiannanCheck)

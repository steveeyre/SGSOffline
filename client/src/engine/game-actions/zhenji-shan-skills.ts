import { enterDiscardPile } from './card-loss-hooks'
/**
 * 闪甄姬：济乡 / 称贤。
 *
 * 称贤——出牌阶段限两次：将一张手牌当一张本回合未以此法使用过的普通锦囊使用，
 *   目标由你选择、数量最多为原卡牌的合法目标数。
 *   落地复用奇策（xunyou_qice）那一套：虚拟锦囊名池 = VIRTUAL_TRICK_NAMES + 【无中生有】，
 *   单目标锦囊问一次目标，AOE / 【无中生有】直接结算。
 *
 * 济乡——回合内每种牌名限一次：其他角色需要使用或打出一张基本牌时，你可以弃置一张牌
 *   令其视为使用或打出之，然后你摸一张牌并令“称贤”于此阶段可发动次数+1。
 *   实现在 respond 的「放弃响应」分支里插入询问（见 respond-tail 的 maybeJixiangHelp）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance, PendingResponse,
    ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardDisplayName, cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    AOE_VIRTUAL_TRICKS, VIRTUAL_TRICK_NAMES, clearEquipSlot, currentPhaseKey, hasSkill, indexOfGeneral,
    virtualCardRegistry,
} from './base'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { handleRespondImpl } from './respond'
import { executeVirtualTrick } from './respond-tail'
import { borrowHolderCandidates, virtualTrickTargetCandidates } from './skill-candidates'

export const JIXIANG = 'zhenji_shan_jixiang'
export const CHENGXIAN = 'zhenji_shan_chengxian'

const TRICK_POOL: TrickCardName[] = [...VIRTUAL_TRICK_NAMES, TrickCardName.DRAW_TWO]

/** 本阶段可发动次数：基础 2 + 济乡累计的加值 */
export function chengxianLimit(general: GeneralInstance): number {
    return 2 + (general.chengxianBonus ?? 0)
}

/** 这张虚拟锦囊现在有没有可用目标 */
function trickTargets(state: GameState, general: GeneralInstance, name: TrickCardName): number[] {
    if (name === TrickCardName.BORROW_SWORD) return borrowHolderCandidates(state, general, false)
    return virtualTrickTargetCandidates(state, general, name, false)
}

function hasAnyTarget(state: GameState, general: GeneralInstance, name: TrickCardName): boolean {
    if (name === TrickCardName.DRAW_TWO) return true
    return trickTargets(state, general, name).length > 0
}

/** 特效：济乡让称贤本阶段次数 +1 */
export function boostChengxian(general: GeneralInstance): void {
    general.chengxianBonus = (general.chengxianBonus ?? 0) + 1
}

registerSkillHandler(CHENGXIAN, ((state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, CHENGXIAN)) return { error: '你没有【称贤】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动【称贤】' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在你的回合发动【称贤】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    const phaseKey = currentPhaseKey(state)
    if (general.chengxianPhaseKey !== phaseKey) {
        general.chengxianPhaseKey = phaseKey
        general.chengxianCount = 0
        general.chengxianBonus = 0
    }
    if ((general.chengxianCount ?? 0) >= chengxianLimit(general)) return { error: '本阶段【称贤】的发动次数已用完' }
    if (general.hand.length === 0) return { error: '你没有手牌可作为称贤的牌' }
    const names = TRICK_POOL
        .filter((n) => !(general.chengxianUsedNames ?? []).includes(n))
        .filter((n) => hasAnyTarget(state, general, n))
    if (names.length === 0) return { error: '本回合没有可用且未用过的普通锦囊' }
    askPickCard(state, general, `${CHENGXIAN}_card`, '称贤', '选择一张手牌，当作普通锦囊使用', {
        count: 1,
        mode: 'show',
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${CHENGXIAN}_card`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    const names = TRICK_POOL
        .filter((n) => !(general.chengxianUsedNames ?? []).includes(n))
        .filter((n) => hasAnyTarget(state, general, n))
    if (names.length === 0) return { error: '本回合没有可用且未用过的普通锦囊' }
    askSkill(state, general, `${CHENGXIAN}_name`, '称贤',
        `将${cardDisplayName(card)}当作哪张普通锦囊使用（本回合未以此法使用过）`,
        {
            options: names.map((n) => ({ action: `cx:${n}`, label: `【${cardDisplayName({ name: n })}】` })),
            zhenji_shan_chengxian_cardId: card.id,
        }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${CHENGXIAN}_name`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGXIAN)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('cx:')) return { error: '请选择要使用的锦囊' }
    const name = action.slice(3) as TrickCardName
    if (!TRICK_POOL.includes(name)) return { error: '这个牌名不能作为称贤的锦囊' }
    if ((general.chengxianUsedNames ?? []).includes(name)) return { error: '本回合已用称贤使用过此牌名' }
    const cardId = ctx.zhenji_shan_chengxian_cardId ?? ''
    const card = general.hand.find((c) => c.id === cardId)
    if (!card) return { error: '那张手牌已不在手里' }
    // 成本：这张手牌置入弃牌堆
    general.hand = general.hand.filter((c) => c.id !== cardId)
    enterDiscardPile(state, card)
    general.chengxianCount = (general.chengxianCount ?? 0) + 1
    general.chengxianUsedNames = [...(general.chengxianUsedNames ?? []), name]
    const label = cardDisplayName({ name })
    addLog(state, `【${getGeneralName(general)}】【称贤】将${cardDisplayName(card)}当${label}使用（本阶段第${general.chengxianCount}/${chengxianLimit(general)}次）`)
    if (name === TrickCardName.DRAW_TWO || AOE_VIRTUAL_TRICKS.includes(name)) {
        executeVirtualTrick(state, general, name, card.suit, card.value, [], false)
        return
    }
    const cands = trickTargets(state, general, name)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【称贤】${label}没有合法目标，未结算`)
        return
    }
    askChooseTarget(state, general, `${CHENGXIAN}_target`, '称贤', `选择${label}的目标`, cands, {
        zhenji_shan_chengxian_name: name,
        zhenji_shan_chengxian_suit: card.suit,
        zhenji_shan_chengxian_value: card.value,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${CHENGXIAN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGXIAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一个合法的目标' }
    state.pendingResponseQueue.shift()
    const name = ctx.zhenji_shan_chengxian_name
    if (!name || !TRICK_POOL.includes(name)) return
    executeVirtualTrick(state, general, name,
        ctx.zhenji_shan_chengxian_suit ?? CardSuit.SPADE,
        ctx.zhenji_shan_chengxian_value ?? 1, [idx], false)
}) as ResponseHandler)

// ── 济乡：他人代打基本牌 ──────────────────────────────────────
//
// 文本：「回合内每种牌名限一次，当一名其他角色需要使用或打出一张基本牌时，你可以弃置一张牌
//   令其视为使用或打出之，然后你摸一张牌并令“称贤”于此阶段可发动次数+1。」
//
// 落地方式：不新增「代打」协议，而是在 respond 的「放弃响应」入口拦截一次。
//   被询问者选择放弃时，先把它的意图存进 pending context，改为询问有【济乡】的甄姬；
//   甄姬答应后弃一张牌，然后由引擎构造一张虚拟基本牌临时放进目标手牌，
//   再用目标自己的 playerId 调 handleRespondImpl，让「使用/打出」走完整的原有结算。
//   这样不必在 dodge / duel / aoe / 桃 四处各写一遍「视为」分支。

/** 虚拟牌的自增序号（只用于 id 唯一） */
let jixiangSeq = 0

/** 这次响应需要的是哪张基本牌 */
function jixiangNeededBasic(pending: PendingResponse): BasicCardName | undefined {
    switch (pending.type) {
        case ResponseType.DODGE:
        case ResponseType.AOE_DODGE:
            return BasicCardName.DODGE
        case ResponseType.ATTACK_DUEL:
        case ResponseType.AOE_ATTACK:
            return BasicCardName.ATTACK
        case ResponseType.PEACH_SAVE_ASK:
            return BasicCardName.PEACH
        default:
            return undefined
    }
}

/** 本回合这个牌名还没被济乡用过 */
function jixiangNameFree(state: GameState, general: GeneralInstance, name: BasicCardName): boolean {
    if (general.jixiangTurn !== state.turnSerial) return true
    return !(general.jixiangNames ?? []).includes(name)
}

/** 付得起「弃置一张牌」：手牌或装备区有牌 */
function jixiangHasCost(general: GeneralInstance): boolean {
    return general.hand.length > 0 || Object.values(general.equip).some((c) => !!c)
}

/**
 * 「放弃响应」拦截：返回 true 表示已经把这次放弃改成询问【济乡】，原意图已挂起。
 * 由 respond-tail.handleRespond 在真正的响应处理之前调用。
 */
export function maybeJixiangHelp(
    state: GameState,
    playerId: string,
    data: { cardId?: string; cardIds?: string[]; action?: string; targetIndex?: number },
): boolean {
    const givingUp = !data.cardId && !data.action && (data.cardIds ?? []).length === 0
        && data.targetIndex === undefined
    if (!givingUp) return false
    const head = state.pendingResponseQueue[0]
    if (!head || head.type === ResponseType.SKILL_ACTIVATE_CONFIRM || head.type === ResponseType.SKILL_PICK_CARD) return false
    const needed = jixiangNeededBasic(head)
    if (!needed) return false
    const target = state.generals[head.targetGeneralIndex]
    if (!target || !target.alive || target.playerId !== playerId) return false
    const helper = state.generals.find((g) => g.alive && g !== target && hasSkill(g, JIXIANG)
        && jixiangNameFree(state, g, needed) && jixiangHasCost(g))
    if (!helper) return false
    const label = cardDisplayName({ name: needed })
    addLog(state, `【${getGeneralName(helper)}】【济乡】可以替【${getGeneralName(target)}】视为${label}`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, helper),
        context: {
            skillId: `${JIXIANG}_ask`,
            skillName: '济乡',
            description: `【${getGeneralName(target)}】需要${label}：可弃置一张牌令其视为${label}`,
            options: [
                { action: 'accept', label: '发动（弃一张牌）' },
                { action: 'decline', label: '不发动' },
            ],
            zhenji_shan_jixiang_needed: needed,
            zhenji_shan_jixiang_target: head.targetGeneralIndex,
            zhenji_shan_jixiang_pass: { ...data },
            zhenji_shan_jixiang_pass_playerId: playerId,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${JIXIANG}_ask`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIXIANG)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.zhenji_shan_jixiang_target ?? -1
    const needed = String(ctx.zhenji_shan_jixiang_needed ?? '') as BasicCardName
    // 不发动：把被帮助角色原本的放弃意图原样重放（此时队首已恢复为那条响应询问）
    if (String(data.action ?? '') !== 'accept') {
        const passPlayerId = ctx.zhenji_shan_jixiang_pass_playerId ?? ''
        const pass = ctx.zhenji_shan_jixiang_pass ?? {}
        if (passPlayerId) handleRespondImpl(state, passPlayerId, pass as any)
        return
    }
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const handIds = general.hand.map((c) => c.id)
    const equipIds = Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id)
    if (handIds.length + equipIds.length === 0) return
    // 选牌询问必须排在原响应询问之前，否则原响应会先被结算掉
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${JIXIANG}_discard`,
            skillName: '济乡',
            description: `弃置一张牌，令【${getGeneralName(target)}】视为${cardDisplayName({ name: needed })}`,
            count: 1,
            mode: 'discard',
            candidateCardIds: [...handIds, ...equipIds],
            zhenji_shan_jixiang_needed: needed,
            zhenji_shan_jixiang_target: targetIdx,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JIXIANG}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIXIANG)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请弃置一张牌' }
    const targetIdx = ctx.zhenji_shan_jixiang_target ?? -1
    const needed = String(ctx.zhenji_shan_jixiang_needed ?? '') as BasicCardName
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '需要响应的角色已不在场' }
    // 成本：从手牌或装备区弃置
    const handIdx = general.hand.findIndex((c) => c.id === ids[0])
    let paid: Card | undefined
    if (handIdx >= 0) {
        paid = general.hand.splice(handIdx, 1)[0]
        enterDiscardPile(state, paid)
    } else {
        for (const slot of Object.values(EquipSlot)) {
            if (general.equip[slot]?.id !== ids[0]) continue
            paid = general.equip[slot]!
            clearEquipSlot(state, general, slot)
            enterDiscardPile(state, paid)
            break
        }
    }
    if (!paid) return { error: '没有这张牌' }
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【济乡】弃置${cardFullName(paid)}，令【${getGeneralName(target)}】视为${cardDisplayName({ name: needed })}`)
    // 虚拟基本牌临时进手牌，走目标自己的响应结算（凭空视为使用 ⇒ 无色）
    const virtualId = `jixiang_${++jixiangSeq}_${needed}`
    const virtual = {
        id: virtualId, name: needed, suit: CardSuit.NONE, value: 1, category: CardCategory.BASIC,
    } as Card
    virtualCardRegistry.set(virtualId, virtual)
    target.hand.push(virtual)
    const outcome = handleRespondImpl(state, target.playerId, { cardId: virtualId } as any)
    // 虚拟牌不留在牌局里：手里没打出去就收回，进了弃牌堆也清掉
    const leftover = target.hand.findIndex((c) => c.id === virtualId)
    if (leftover >= 0) target.hand.splice(leftover, 1)
    const inDiscard = state.discard.findIndex((c) => c.id === virtualId)
    if (inDiscard >= 0) state.discard.splice(inDiscard, 1)
    virtualCardRegistry.delete(virtualId)
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(general)}】【济乡】${cardDisplayName({ name: needed })}未能成立：${outcome.error}`)
        return
    }
    general.jixiangTurn = state.turnSerial
    general.jixiangNames = [...(general.jixiangNames ?? []), needed]
    general.hand.push(...drawForGeneral(state, general, 1))
    boostChengxian(general)
    addLog(state, `【${getGeneralName(general)}】【济乡】摸一张牌，本阶段【称贤】可发动次数 +1`)
}) as ResponseHandler)

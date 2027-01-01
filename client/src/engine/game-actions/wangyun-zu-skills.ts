import { enterDiscardPile } from './card-loss-hooks'
/**
 * 主动技与「使用牌后」触发。
 *
 * 依赖方向：本文件不 import index.ts；用牌结算入口由 index.ts 通过
 * initWangyunZuSkills 注入，保持 index → 本文件单向。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, getHandLimit, isSlashLikeCard } from '../game-state'
import { cardDisplayName, cardFullName, cardNameOf, isBlackCard } from '../card-utils'
import { kongchengBlocksTarget } from '../target-predicates'
import { cardNameLength } from '../card-name-length'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import {
    clearCentralMark, currentPhaseKey, currentRound, detachCardFromHandOrEquip, equipCardsOf, generalAttackRange, getCentralCards, hasCardInArea,
    hasSkill, hasWeimu, indexOfGeneral, isLimitedSkillSpent, markCentralCard, sameClan,
} from './base'
import { askSkill, dealDamage, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { POKER_CATEGORY_NAMES, pokerCategory, pokerCategoryName } from './calc-puzzle'

export interface WangyunZuDeps {
    handleBasicCard: (...args: any[]) => any
    handleTrickCard: (...args: any[]) => any
    dispatchCardUse: (...args: any[]) => any
    useVirtualSlash: (...args: any[]) => any
    putDelayedTrickAs: (...args: any[]) => any
    askPickCard: (...args: any[]) => any
}

let deps: WangyunZuDeps

/** index.ts 在模块末尾注入依赖；技能只在运行期触发，晚于注入 */
export function initWangyunZuSkills(d: WangyunZuDeps): void {
    deps = d
}

const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
const isBlack = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB

/** 本回合弃牌堆中【杀】的数量（至少 1） */
export function slashInDiscardThisTurn(state: GameState): number {
    const n = getCentralCards(state).filter(c => isSlashLikeCard(c)).length
    return Math.max(1, n)
}

// ─────────────────────────────────────────────────────────────
// 族王允
// ─────────────────────────────────────────────────────────────

/** 解悬（族王允）：转换技 + 限定技，红牌当【顺手牵羊】/黑牌当【过河拆桥】；可用手牌或装备区牌发动 */
function runWangyunZuJiexuan(
    state: GameState,
    general: GeneralInstance,
    data: { cardIds?: string[]; targetIndices?: number[] },
): { error: string } | void {
    if (!hasSkill(general, 'wangyun_zu_jiexuan')) return { error: '你没有此技能' }
    if (isLimitedSkillSpent(general, 'wangyun_zu_jiexuan')) return { error: '此限定技已使用' }
    const yang = general.jiexuanYang !== false
    const cardId = (data.cardIds ?? [])[0]
    const handCard = general.hand.find(c => c.id === cardId)
    const equipEntry = handCard ? undefined
        : Object.entries(general.equip).find(([, c]) => c?.id === cardId) as [string, Card] | undefined
    const card = handCard ?? equipEntry?.[1]
    if (!card) return { error: '请选择一张手牌或装备区的牌' }
    if (yang && !isRed(card)) return { error: '【解悬】阳：需要一张红色牌' }
    if (!yang && !isBlack(card)) return { error: '【解悬】阴：需要一张黑色牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    // 顺手牵羊：距离 1 以内；黑色锦囊被帷幕挡；过河拆桥需要目标区域有牌；顺手需要目标有牌
    if (yang && getAttackRange(general, target, state.generals).distance > 1) {
        return { error: '【解悬】的【顺手牵羊】只能对距离1以内的角色使用' }
    }
    if (!yang && hasWeimu(target)) {
        return { error: `【解悬】的黑色【过河拆桥】对【${getGeneralName(target)}】的【帷幕】无效` }
    }
    if (!hasCardInArea(target)) {
        return { error: `【${getGeneralName(target)}】没有可处理的牌` }
    }
    const converted: Card = {
        ...card,
        name: yang ? TrickCardName.STEAL : TrickCardName.DISMANTLE,
        category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
    }
    let source: { kind: 'hand'; idx: number } | { kind: 'equip'; slot: string } | undefined
    if (handCard) {
        source = { kind: 'hand', idx: general.hand.indexOf(handCard) }
    } else if (equipEntry) {
        const removed = detachCardFromHandOrEquip(state, general, card.id)
        if ('error' in removed) return removed
        source = { kind: 'equip', slot: equipEntry[0] }
    }
    if (!source) return { error: '找不到要使用的牌' }
    addLog(state, `【${getGeneralName(general)}】【解悬】将${cardFullName(card)}当【${yang ? '顺手牵羊' : '过河拆桥'}】使用`)
    const outcome = deps.dispatchCardUse(state, general, converted, source.kind === 'hand' ? source.idx : -1, [target], {
        __usedFromNonHand: source.kind === 'equip',
    })
    if (outcome && 'error' in outcome) {
        // 失败回滚离区与装备位，避免白耗限定技/转换态
        if (source.kind === 'equip') {
            const slot = source.slot as keyof GeneralInstance['equip']
            if (!general.equip[slot]) general.equip[slot] = card
            const di = state.discard.findIndex(c => c.id === converted.id)
            if (di >= 0) state.discard.splice(di, 1)
        } else {
            if (!general.hand.some(c => c.id === card.id)) general.hand.splice(Math.min(source.idx, general.hand.length), 0, card)
            const di = state.discard.findIndex(c => c.id === converted.id)
            if (di >= 0) state.discard.splice(di, 1)
        }
        return outcome
    }
    general.usedLimitedSkills.push('wangyun_zu_jiexuan')
    general.jiexuanYang = !yang
    return undefined
}
registerSkillHandler('wangyun_zu_jiexuan', runWangyunZuJiexuan)

/** 铭戒（族王允）：限定技，选择一名角色后二选一 */
function runWangyunZuMingjie(
    state: GameState,
    general: GeneralInstance,
    data: { targetIndices?: number[] },
): { error: string } | void {
    if (!hasSkill(general, 'wangyun_zu_mingjie')) return { error: '你没有此技能' }
    if (isLimitedSkillSpent(general, 'wangyun_zu_mingjie')) return { error: '此限定技已使用' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    general.usedLimitedSkills.push('wangyun_zu_mingjie')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'wangyun_zu_mingjie_choice',
            skillName: '铭戒',
            description: `对【${getGeneralName(target)}】选择一项`,
            options: [
                { action: 'extra', label: '你使用牌可以额外选择其为目标直到其下个回合结束' },
                { action: 'reuse', label: '其下个回合结束时，你可以使用弃牌堆中本回合使用过的牌和被抵消的牌' },
            ],
            wangyun_zu_mingjie_targetIndex: targetIdx,
        },
    })
}
registerSkillHandler('wangyun_zu_mingjie', runWangyunZuMingjie)

const confirmWangyunZuMingjie: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    const targetIdx = ctx.wangyun_zu_mingjie_targetIndex
    if (targetIdx === undefined) return
    if (action === 'extra') general.mingjieExtraIndex = targetIdx
    else if (action === 'reuse') general.mingjieTargetIndex = targetIdx
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangyun_zu_mingjie_choice', confirmWangyunZuMingjie)

function mingjieExtraTargetAllowed(state: GameState, user: GeneralInstance, extra: GeneralInstance, card?: Card): boolean {
    if (extra === user) return false
    if (!card) return true
    if (card.category === CardCategory.BASIC && isSlashLikeCard(card)) {
        if (kongchengBlocksTarget(extra)) return false
        return getAttackRange(user, extra, state.generals).inRange
    }
    if (card.category === CardCategory.TRICK) {
        // 黑色锦囊受帷幕限制
        if (isBlackCard(card) && hasWeimu(extra)) return false
        const name = String(card.name)
        if (name === TrickCardName.STEAL) {
            return getAttackRange(user, extra, state.generals).distance <= 1 && hasCardInArea(extra)
        }
        if (name === TrickCardName.DISMANTLE) return hasCardInArea(extra)
        if (name === TrickCardName.DUEL) return !kongchengBlocksTarget(extra)
        if (name === TrickCardName.FIRE_ATTACK) return extra.hand.length > 0
        if (name === TrickCardName.BORROW_SWORD) return !!extra.equip.weapon
        if (name === TrickCardName.SUPPLY_SHORTAGE) return getAttackRange(user, extra, state.generals).distance <= 1
    }
    return true
}

function mingjieReuseTargets(state: GameState, user: GeneralInstance, card: Card): number[] {
    const name = String(card.name)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, user)
            && mingjieExtraTargetAllowed(state, user, g, card))
        .filter(({ g }) => {
            if (isSlashLikeCard(card) || name === TrickCardName.DUEL) return !kongchengBlocksTarget(g)
            return true
        })
        .map(({ i }) => i)
}

/** 铭戒①：使用牌时额外选择被标记角色为目标（只对单目标牌生效，且仍受距离/帷幕/空城等限制） */
export function maybeMingjieExtraTarget(
    state: GameState,
    user: GeneralInstance,
    targets: GeneralInstance[],
    card?: Card,
): void {
    const idx = user.mingjieExtraIndex
    if (idx === undefined) return
    const extra = state.generals[idx]
    if (!extra?.alive) {
        user.mingjieExtraIndex = undefined
        return
    }
    if (extra === user || targets.includes(extra)) return
    if (targets.length !== 1) return
    if (!mingjieExtraTargetAllowed(state, user, extra, card)) return
    targets.push(extra)
    addLog(state, `【${getGeneralName(user)}】【铭戒】额外选择【${getGeneralName(extra)}】为目标`)
}

/** 铭戒②：被标记角色下个回合结束时，族王允可使用本回合进入弃牌堆的牌（可依次使用多张） */
function mingjieReuseUsable(c: Card): boolean {
    if (c.name === TrickCardName.NEGATE) return false
    if (c.name === TrickCardName.BORROW_SWORD) return false // 需要两个目标，避免选择后无法完成结算
    if (c.category === CardCategory.BASIC) {
        return isSlashLikeCard(c) || c.name === BasicCardName.PEACH || c.name === BasicCardName.WINE
    }
    if (c.category === CardCategory.TRICK) return c.trickType === TrickType.INSTANT || c.trickType === TrickType.DELAYED
    return c.category === CardCategory.EQUIPMENT
}

function askMingjieReuse(state: GameState, owner: GeneralInstance, usedIds: string[]): void {
    const cands = getCentralCards(state).filter(c => mingjieReuseUsable(c) && !usedIds.includes(c.id))
    if (cands.length === 0) return
    deps.askPickCard(state, owner, 'wangyun_zu_mingjie_reuse', '铭戒',
        '使用本回合使用过或被抵消的一张牌（可使用多张，结束请放弃）',
        {
            count: 1, mode: 'reuse', candidateCardIds: cands.map(c => c.id),
            extra: { allowEquip: true, wangyun_zu_mingjie_usedIds: usedIds },
        })
}

export function maybeMingjieEndUse(state: GameState, turnOwner: GeneralInstance): void {
    // 铭戒①：额外目标的时效是「其下个回合结束」，到点清掉，否则永久生效
    const turnIdx = state.generals.indexOf(turnOwner)
    for (const g of state.generals) {
        if (g.mingjieExtraIndex !== undefined && g.mingjieExtraIndex === turnIdx) g.mingjieExtraIndex = undefined
    }
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'wangyun_zu_mingjie')
        && g.mingjieTargetIndex === state.generals.indexOf(turnOwner))
    if (!owner) return
    owner.mingjieTargetIndex = undefined
    askMingjieReuse(state, owner, [])
}

const MINGJIE_NEED_TARGET = new Set<string>([
    TrickCardName.STEAL, TrickCardName.DISMANTLE, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK,
    TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE,
])

const MINGJIE_NO_TARGET = new Set<string>([
    TrickCardName.DRAW_TWO, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.IRON_CHAIN,
])

/** 使用弃牌堆里的实体牌：先从弃牌堆取出，避免使用结算再 push 一份造成同 id 重复 */
function dispatchMingjieCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): { error: string } | void {
    const di = state.discard.findIndex(c => c.id === card.id)
    if (di >= 0) state.discard.splice(di, 1)
    clearCentralMark(card)
    const outcome = deps.dispatchCardUse(state, general, card, -1, targets, { __usedFromNonHand: true })
    if (outcome && 'error' in outcome) {
        if (!state.discard.includes(card)) {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
        }
        addLog(state, `【铭戒】使用${cardFullName(card)}未成立：${outcome.error}`)
        return outcome
    }
    return undefined
}

const pickWangyunZuMingjie: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const usedIds = ctx.wangyun_zu_mingjie_usedIds ?? []
    const action = data.action as string | undefined
    if (action === 'decline') return
    const id = (data.cardIds?.[0] ?? data.cardId) as string | undefined
    const card = id ? getCentralCards(state).find(c => c.id === id) : undefined
    if (!card) return
    const nextUsed = [...usedIds, card.id]
    const name = String(card.name)
    if (isSlashLikeCard(card) || MINGJIE_NEED_TARGET.has(name)) {
        const cands = mingjieReuseTargets(state, general, card)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【铭戒】没有可用目标，${cardFullName(card)}留在弃牌堆`)
            askMingjieReuse(state, general, nextUsed)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'wangyun_zu_mingjie_reuse_target',
                skillName: '铭戒',
                description: `为${cardFullName(card)}选择目标`,
                candidateIndices: cands,
                wangyun_zu_mingjie_cardId: card.id,
                wangyun_zu_mingjie_usedIds: usedIds,
            },
        })
        return
    }
    if (card.category === CardCategory.EQUIPMENT || card.category === CardCategory.BASIC
        || MINGJIE_NO_TARGET.has(name)) {
        addLog(state, `【${getGeneralName(general)}】【铭戒】使用弃牌堆中的${cardFullName(card)}`)
        const targets = card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE
            ? [general] : []
        const outcome = dispatchMingjieCard(state, general, card, targets)
        if (!outcome) askMingjieReuse(state, general, nextUsed)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【铭戒】无法使用${cardFullName(card)}，放弃`)
    askMingjieReuse(state, general, nextUsed)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'wangyun_zu_mingjie_reuse', pickWangyunZuMingjie)

const pickWangyunZuMingjieTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const cardId = ctx.wangyun_zu_mingjie_cardId
    const usedIds = ctx.wangyun_zu_mingjie_usedIds ?? []
    const card = cardId ? getCentralCards(state).find(c => c.id === cardId) : undefined
    if (!card) return
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) return
    addLog(state, `【${getGeneralName(general)}】【铭戒】使用弃牌堆中的${cardFullName(card)}（目标【${getGeneralName(target)}】）`)
    const outcome = dispatchMingjieCard(state, general, card, [target])
    if (!outcome) askMingjieReuse(state, general, [...usedIds, card.id])
    return outcome
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangyun_zu_mingjie_reuse_target', pickWangyunZuMingjieTarget)

// ─────────────────────────────────────────────────────────────
// 闪孙坚
// ─────────────────────────────────────────────────────────────

/** 平讨（闪孙坚）：令一名其他角色二选一 */
function runSunjianShanPingtao(
    state: GameState,
    general: GeneralInstance,
    data: { targetIndices?: number[] },
): { error: string } | void {
    if (!hasSkill(general, 'sunjian_shan_pingtao')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('sunjian_shan_pingtao')) return { error: '本回合已发动过【平讨】' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    general.skillsUsedThisTurn.push('sunjian_shan_pingtao')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'sunjian_shan_pingtao_choice',
            skillName: '平讨',
            description: '选择一项',
            options: [
                { action: 'give', label: '交给其一张牌，然后其本回合下一张【杀】可以多指定一个目标' },
                { action: 'slash', label: '令其视为对你使用一张【杀】' },
            ],
            sunjian_shan_pingtao_ownerIndex: state.generals.indexOf(general),
        },
    })
}
registerSkillHandler('sunjian_shan_pingtao', runSunjianShanPingtao)

const respondSunjianShanPingtao: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunjian_shan_pingtao_ownerIndex
    const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
    if (!owner?.alive) return
    const action = data.action as string | undefined
    if (action === 'slash') {
        // 原文「你视为对其使用一张【杀】」：无距离限制，但按普通【杀】受本回合使用次数限制。
        const slash = deps.useVirtualSlash(state, owner, state.generals.indexOf(general), {
            noRange: true, label: '【平讨】',
        })
        if (slash && 'error' in slash) addLog(state, `【平讨】${slash.error}`)
        return
    }
    if (action !== 'give') return
    const poolIds = [...general.hand, ...equipCardsOf(general)].map(c => c.id)
    if (poolIds.length === 0) {
        owner.pingtaoExtraTargets = (owner.pingtaoExtraTargets ?? 0) + 1
        owner.pingtaoTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】没有牌可交给【${getGeneralName(owner)}】`)
        return
    }
    // 交哪一张由目标自己选，不再由引擎代选点数最小的牌。
    deps.askPickCard(state, general, 'sunjian_shan_pingtao_give', '平讨',
        `交给【${getGeneralName(owner)}】一张牌，然后其本回合下一张【杀】可多指定一个目标`, {
            count: 1,
            mode: 'give',
            candidateCardIds: poolIds,
            extra: {
                allowEquip: true,
                exactCount: true,
                mandatory: true,
                sunjian_shan_pingtao_ownerIndex: ownerIdx,
            },
        })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunjian_shan_pingtao_choice', respondSunjianShanPingtao)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunjian_shan_pingtao_give', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunjian_shan_pingtao_ownerIndex
    const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
    if (!owner?.alive) return
    const cardId = (data.cardId as string | undefined)
        ?? (data.cardIds as string[] | undefined)?.[0]
    if (!cardId) return { error: '请选择一张牌交给【平讨】发动者' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return detached
    owner.hand.push(detached)
    owner.pingtaoExtraTargets = (owner.pingtaoExtraTargets ?? 0) + 1
    owner.pingtaoTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】交给【${getGeneralName(owner)}】${cardFullName(detached)}，其本回合下一张【杀】可多指定一个目标`)
})

/**
 * 绝烈（闪孙坚）：当你使用【杀】指定目标后，你可以弃置至多五张牌，令目标角色弃置等量的牌，
 * 比较两组牌的牌型：同花顺＞四条＞葫芦＞同花＞顺子＞三条＞两对＞一对＞高牌。
 * 若你的牌型较大，此【杀】伤害 +1；相同，你摸一张牌。
 * 若你因此【杀】杀死一名角色，你将手牌摸至体力上限（kill 钩子在 sunjian-shan-skills.ts）。
 */
const JUELIE_PICK = 'sunjian_shan_juelie_pick'
const JUELIE_TARGET_PICK = 'sunjian_shan_juelie_target_pick'
const JUELIE_MAX = 5

export function maybeSunjianShanJuelie(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'sunjian_shan_juelie') || !isSlashLikeCard(card)) return
    const alive = targets.filter(t => t.alive && t !== general)
    if (alive.length === 0) return
    const pool = [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
    if (pool.length === 0) return
    askSkill(state, general, 'sunjian_shan_juelie', '绝烈',
        `弃置至多${JUELIE_MAX}张牌，令目标角色弃置等量的牌并比较牌型：你较大则此【杀】伤害+1，相同则你摸一张牌`,
        {
            sunjian_shan_juelie_cardId: card.id,
            sunjian_shan_juelie_max: JUELIE_MAX,
            sunjian_shan_juelie_targetIndices: alive.map(t => state.generals.indexOf(t)),
        })
}

const confirmSunjianShanJuelie: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data?.action === 'decline') return
    const max = Math.min(JUELIE_MAX, ctx.sunjian_shan_juelie_max ?? JUELIE_MAX)
    const ids = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (max <= 0 || ids.length === 0) return
    // 「是否发动」上已经点好要弃的牌：直接结算，不再弹一次选牌
    const prePicked = [...new Set((data?.cardIds as string[] | undefined) ?? [])].filter(id => ids.includes(id))
    if (prePicked.length > 0) {
        startJuelie(state, general, String(ctx.sunjian_shan_juelie_cardId ?? ''),
            ctx.sunjian_shan_juelie_targetIndices ?? [],
            prePicked.slice(0, max))
        return
    }
    deps.askPickCard(state, general, JUELIE_PICK, '绝烈',
        `选择至多${max}张牌弃置（令目标角色弃置等量的牌并比较牌型）`, {
            count: max,
            mode: 'discard',
            candidateCardIds: ids,
            extra: {
                minCount: 1,
                maxCount: max,
                allowEquip: true,
                sunjian_shan_juelie_cardId: ctx.sunjian_shan_juelie_cardId,
                sunjian_shan_juelie_max: max,
                sunjian_shan_juelie_targetIndices: ctx.sunjian_shan_juelie_targetIndices,
            },
        })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunjian_shan_juelie', confirmSunjianShanJuelie)

/** 绝烈：弃掉自己的牌后，逐个目标令其弃等量牌并比较牌型 */
function startJuelie(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    targetIndices: number[],
    ids: string[],
): void {
    const removed: Card[] = []
    for (const id of [...new Set(ids)].slice(0, JUELIE_MAX)) {
        const r = removeCardFromHandOrEquip(state, general, id)
        if (!('error' in r)) removed.push(r)
    }
    if (removed.length === 0) return
    const myCat = pokerCategory(removed)
    general.juelieUsedCardId = cardId || undefined
    general.juelieBonusCardId = undefined
    general.juelieBonusTargets = []
    addLog(state, `【${getGeneralName(general)}】【绝烈】弃置${removed.length}张牌（牌型：${pokerCategoryName(removed)}）`)
    const aliveIdx = targetIndices.filter(i => state.generals[i]?.alive && state.generals[i] !== general)
    proceedJuelie(state, general, cardId, myCat, removed.length, aliveIdx)
}

function proceedJuelie(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    myCat: number,
    count: number,
    targetIndices: number[],
): void {
    while (targetIndices.length > 0) {
        const idx = targetIndices[0]
        const rest = targetIndices.slice(1)
        const target = state.generals[idx]
        if (!target?.alive) { targetIndices = rest; continue }
        const pool = [...target.hand, ...Object.values(target.equip).filter((c): c is Card => !!c)]
        if (pool.length === 0) {
            // 没有牌可弃：目标未弃置牌 → 无牌型，闪孙坚的牌型视为较大（此【杀】伤害+1）
            resolveJuelieCompare(state, general, myCat, idx, null, rest, count)
            return
        }
        const pickCount = Math.min(count, pool.length)
        // 由目标角色的玩家选择要弃置的牌
        deps.askPickCard(state, target, JUELIE_TARGET_PICK, '绝烈',
            `【${getGeneralName(general)}】发动【绝烈】：弃置${pickCount}张牌`, {
                count: pickCount,
                mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    exactCount: pickCount,
                    minCount: pickCount,
                    maxCount: pickCount,
                    allowEquip: true,
                    sunjian_shan_juelie_owner: indexOfGeneral(state, general),
                    sunjian_shan_juelie_cardId: cardId,
                    sunjian_shan_juelie_myCategory: myCat,
                    sunjian_shan_juelie_count: count,
                    sunjian_shan_juelie_targetIdx: idx,
                    sunjian_shan_juelie_remaining: rest,
                },
            })
        return
    }
    // 全部目标比完：清掉挂起
    addLog(state, `【${getGeneralName(general)}】【绝烈】结算完毕`)
}

function resolveJuelieCompare(
    state: GameState,
    general: GeneralInstance,
    myCat: number,
    targetIdx: number,
    /** null = 目标没有弃置任何牌（无牌型），不是 0 张的“高牌” */
    targetCards: Card[] | null,
    rest: number[],
    count: number,
): void {
    const target = state.generals[targetIdx]
    if (general.alive && target?.alive) {
        const noCards = targetCards === null
        const tCat = noCards ? -1 : pokerCategory(targetCards)
        if (noCards || myCat > tCat) {
            const bonus = general.juelieBonusTargets ?? []
            if (!bonus.includes(targetIdx)) general.juelieBonusTargets = [...bonus, targetIdx]
            addLog(state, noCards
                ? `【${getGeneralName(general)}】【绝烈】牌型${POKER_NAME(myCat)}＞【${getGeneralName(target)}】未弃置牌（无牌型），此【杀】对其伤害+1`
                : `【${getGeneralName(general)}】【绝烈】牌型${POKER_NAME(myCat)}＞【${getGeneralName(target)}】${POKER_NAME(tCat)}，此【杀】对其伤害+1`)
        } else if (myCat === tCat) {
            const drawn = drawForGeneral(state, general, 1)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【绝烈】与【${getGeneralName(target)}】牌型相同（${POKER_NAME(myCat)}），摸${drawn.length}张牌`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【绝烈】牌型${POKER_NAME(myCat)}＜【${getGeneralName(target)}】${POKER_NAME(tCat)}，未生效`)
        }
    }
    if (general.alive) proceedJuelie(state, general, general.juelieUsedCardId ?? '', myCat, count, rest)
}

const POKER_NAME = (cat: number): string => POKER_CATEGORY_NAMES[cat] ?? '高牌'

const pickSunjianShanJuelie: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[indexOfGeneral(state, general)]
    const ids = [...new Set((data.cardIds ?? []) as string[])]
    const pool = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    const valid = ids.filter(id => pool.includes(id))
    if (valid.length < 1) return { error: '至少弃置一张牌' }
    if (valid.length > JUELIE_MAX) return { error: `至多弃置${JUELIE_MAX}张牌` }
    if (valid.length !== ids.length) return { error: '该牌不可选' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    startJuelie(state, owner, String(ctx.sunjian_shan_juelie_cardId ?? ''),
        (ctx.sunjian_shan_juelie_targetIndices as number[] | undefined) ?? [],
        valid)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, JUELIE_PICK, pickSunjianShanJuelie)

const pickJuelieTargetCards: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = ctx.sunjian_shan_juelie_owner
    const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
    const targetIdx = ctx.sunjian_shan_juelie_targetIdx
    const myCat = ctx.sunjian_shan_juelie_myCategory ?? 0
    const count = ctx.sunjian_shan_juelie_count ?? 0
    const rest = ctx.sunjian_shan_juelie_remaining ?? []
    const cardId = String(ctx.sunjian_shan_juelie_cardId ?? '')
    const pool = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    const pickCount = Math.min(count, pool.length)
    const ids = [...new Set((data.cardIds ?? []) as string[])]
    if (ids.length !== pickCount) return { error: `须弃置${pickCount}张牌` }
    if (!ids.every(id => pool.includes(id))) return { error: '该牌不可选' }
    state.pendingResponseQueue.shift()
    const removed: Card[] = []
    for (const id of ids) {
        const r = removeCardFromHandOrEquip(state, general, id)
        if (!('error' in r)) removed.push(r)
    }
    addLog(state, `【${getGeneralName(general)}】【绝烈】弃置${removed.length}张牌（牌型：${pokerCategoryName(removed)}）`)
    if (!owner?.alive) return
    if (targetIdx === undefined) return
    resolveJuelieCompare(state, owner, myCat, targetIdx, removed, rest, count)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, JUELIE_TARGET_PICK, pickJuelieTargetCards)

// ─────────────────────────────────────────────────────────────
// 闪朱儁
// ─────────────────────────────────────────────────────────────

/** 分敌（闪朱儁）：使用【杀】指定唯一目标后，展示其至多X张手牌（展示哪几张由你选） */
export function maybeZhujunShanFendi(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'zhujun_shan_fendi') || !isSlashLikeCard(card)) return
    const alive = targets.filter(t => t.alive && t !== general)
    if (alive.length !== 1) return
    const target = alive[0]
    if (target.hand.length === 0) return
    const max = general.maxHp
    if (max <= 0) return
    general.fendiSlashId = card.id
    general.zhujun_shan_fendi_targetIndex = state.generals.indexOf(target)
    general.fendiCardIds = []
    askSkill(state, general, 'zhujun_shan_fendi', '分敌',
        `展示【${getGeneralName(target)}】至多${max}张手牌（展示期间其只能使用或打出这些牌）`,
        {
            zhujun_shan_fendi_targetIndex: state.generals.indexOf(target),
            zhujun_shan_fendi_max: max,
        })
}

const confirmZhujunShanFendi: ResponseHandler = (state, general, pending) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.zhujun_shan_fendi_targetIndex
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target.hand.length === 0) return
    const max = ctx.zhujun_shan_fendi_max ?? 1
    // 展示必须在目标的【闪】询问之前完成（其只能用展示过的牌响应），因此插到队首
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhujun_shan_fendi_pick',
            skillName: '分敌',
            description: `展示【${getGeneralName(target)}】至多${max}张手牌`,
            count: Math.min(max, target.hand.length),
            mode: 'show',
            candidateCardIds: target.hand.map(c => c.id),
            zhujun_shan_fendi_targetIndex: targetIdx,
            zhujun_shan_fendi_max: max,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhujun_shan_fendi', confirmZhujunShanFendi)

const pickZhujunShanFendi: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.zhujun_shan_fendi_targetIndex
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target) return
    // 上限拦截：至多展示 maxHp 张手牌
    const max = ctx.zhujun_shan_fendi_max ?? general.maxHp
    const ids = ((data.cardIds ?? []) as string[])
        .filter(id => target.hand.some(c => c.id === id))
        .slice(0, Math.max(0, max))
    general.fendiCardIds = ids
    if (ids.length === 0) {
        general.fendiSlashId = undefined
        general.zhujun_shan_fendi_targetIndex = undefined
        return
    }
    addLog(state, `【${getGeneralName(general)}】【分敌】展示【${getGeneralName(target)}】的${ids.length}张手牌`)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhujun_shan_fendi_pick', pickZhujunShanFendi)

/** 拒降（闪朱儁）：摸牌阶段外获得牌后，可弃置之令当前回合角色本回合【杀】次数+1（由玩家决定是否发动） */
export function maybeZhujunShanJujiang(
    state: GameState,
    general: GeneralInstance,
    gained: Card[],
): void {
    if (!hasSkill(general, 'zhujun_shan_jujiang')) return
    if (general.jujiangTurn === state.turnSerial) return
    if (gained.length === 0) return
    if (state.turnPhase === TurnPhase.DRAW) return
    const ids = gained
        .filter(c => general.hand.some(h => h.id === c.id))
        .map(c => c.id)
    if (ids.length === 0) return
    askSkill(state, general, 'zhujun_shan_jujiang', '拒降',
        `弃置本次获得的${ids.length}张牌，令当前回合角色本回合使用【杀】次数+${ids.length}？`,
        { zhujun_shan_jujiang_cardIds: ids })
}

const confirmZhujunShanJujiang: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ids = ctx.zhujun_shan_jujiang_cardIds ?? []
    // 文本是「你可以弃置之」：拒绝就什么都不做，既不弃牌也不占掉本回合那一次。
    // 原来这里不看 action，点"不发动"反而会照弃牌、并把 jujiangTurn 记上，
    // 等于选一次不发动就废掉整回合的拒降（checks/engine/_checks-skills-25.ts 抓到的）。
    if (data.action !== 'confirm') return
    general.jujiangTurn = state.turnSerial
    let count = 0
    for (const id of ids) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx < 0) continue
        const [card] = general.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        markCentralCard(state, card)
        count += 1
    }
    const current = state.generals[state.activeGeneralIndex]
    if (count > 0 && current?.alive) {
        current.extraSlashCount = (current.extraSlashCount ?? 0) + count
        addLog(state, `【${getGeneralName(general)}】【拒降】弃置${count}张牌，【${getGeneralName(current)}】本回合使用【杀】次数+${count}`)
    }
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhujun_shan_jujiang', confirmZhujunShanJujiang)

// ─────────────────────────────────────────────────────────────
// 朱儁
// ─────────────────────────────────────────────────────────────

/** 摧破（朱儁）：本回合第 X 张牌（X 为牌名字数） */
export function maybeZhujunCuipo(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'zhujun_cuipo')) return
    const count = (general.cardsUsedThisTurn ?? 0) + 1
    const x = cardNameLength(card)
    if (x <= 0 || count !== x) return
    const damageCard = isSlashLikeCard(card)
        || card.name === TrickCardName.DUEL || card.name === TrickCardName.ARROWS
        || card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.FIRE_ATTACK
    if (damageCard) {
        general.cuipoBonus = { cardId: card.id, amount: x }
        addLog(state, `【${getGeneralName(general)}】【摧破】本回合第${count}张牌，此牌造成的伤害+${x}`)
        return
    }
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【摧破】本回合第${count}张牌，摸${drawn.length}张牌`)
}

// ─────────────────────────────────────────────────────────────
// 谋祝融
// ─────────────────────────────────────────────────────────────

/** 刃掣（谋祝融）：出牌阶段限 X 次，弃 X 张牌令至多 X 名其他角色各弃一张 */
function runZhurongMouRenche(
    state: GameState,
    general: GeneralInstance,
    data: { cardIds?: string[]; targetIndices?: number[] },
): { error: string } | void {
    if (!hasSkill(general, 'zhurong_mou_renche')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const x = slashInDiscardThisTurn(state)
    const phaseKey = currentPhaseKey(state)
    if (general.renchePhaseKey !== phaseKey) {
        general.renchePhaseKey = phaseKey
        general.renchePhaseUses = 0
    }
    if ((general.renchePhaseUses ?? 0) >= x) return { error: `本阶段【刃掣】已发动${general.renchePhaseUses}次` }
    const all = [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
    const picked: Card[] = []
    for (const id of data.cardIds ?? []) {
        const c = all.find(y => y.id === id)
        if (c && !picked.includes(c)) picked.push(c)
    }
    if (picked.length !== x) return { error: `请选择 ${x} 张牌弃置` }
    let discardedOwn = 0
    for (const c of picked) {
        const removed = removeCardFromHandOrEquip(state, general, c.id)
        if (!('error' in removed)) discardedOwn++
    }
    general.renchePhaseUses = (general.renchePhaseUses ?? 0) + 1
    // 候选：手牌或装备区有牌的其他存活角色（判定区的牌不能被弃置，不算「有牌」）
    const foes = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
    const targets = (data.targetIndices ?? [])
        .map(i => foes.find(f => f.i === i))
        .filter((f): f is { g: GeneralInstance; i: number } => !!f)
        .slice(0, x)
    let drewFirst = 0
    for (const { g } of targets) {
        const pick = [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
            .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
        if (!pick) continue
        const removed = removeCardFromHandOrEquip(state, g, pick.id)
        if ('error' in removed) continue
        if (!isSlashLikeCard(pick)) drewFirst++
    }
    if (drewFirst > 0) {
        const drawn = drawForGeneral(state, general, drewFirst)
        general.hand.push(...drawn)
    }
    addLog(state, `【${getGeneralName(general)}】【刃掣】弃置${discardedOwn}张牌，令${targets.length}名角色各弃一张，摸${drewFirst}张牌`)
}
registerSkillHandler('zhurong_mou_renche', runZhurongMouRenche)

export const ZHURONG_MOU_YALIAN = 'zhurong_mou_yalian'
export const ZHURONG_MOU_YALIAN_TARGET = 'zhurong_mou_yalian_target'

/** 牙镰（谋祝融）：阶段结束时，若此阶段失去过【杀】（不因使用），可视为对任意名手牌数≤X的角色使用火【杀】 */
export function maybeZhurongMouYalian(
    state: GameState,
    general: GeneralInstance,
    endedPhase: string,
): void {
    if (!hasSkill(general, ZHURONG_MOU_YALIAN) || !general.alive) return
    const key = `${state.turnSerial ?? 0}:${endedPhase}`
    if (general.yalianPhaseKey === key) return
    const lostSlash = getCentralCards(state).some(c => isSlashLikeCard(c)
        && c.usedTurnSerial !== state.turnSerial)
    if (!lostSlash) return
    general.yalianPhaseKey = key
    const x = slashInDiscardThisTurn(state)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general)
            && g.hand.length <= x)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHURONG_MOU_YALIAN,
            skillName: '牙镰',
            description: `此阶段失去过【杀】，视为对任意名手牌数≤${x}的角色使用火【杀】？`,
            candidateIndices: candidates,
            zhurong_mou_yalian_x: x,
            options: [
                { action: 'confirm', label: '发动：选择目标使用火【杀】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【牙镰】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHURONG_MOU_YALIAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const x = Number(ctx.zhurong_mou_yalian_x ?? 1)
    const candidates = ((ctx.candidateIndices as number[] | undefined) ?? [])
        .filter(i => state.generals[i]?.alive)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHURONG_MOU_YALIAN_TARGET,
            skillName: '牙镰',
            description: `选择任意名手牌数≤${x}的角色：视为对其使用火【杀】`,
            candidateIndices: candidates,
            multi: true,
            maxPicks: candidates.length,
            mandatory: true,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHURONG_MOU_YALIAN_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idxs = ((data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])).map(Number)
    const candidates = ((ctx.candidateIndices as number[] | undefined) ?? [])
    if (idxs.length === 0) return { error: '请至少选择一名目标' }
    if (new Set(idxs).size !== idxs.length) return { error: '目标不能重复' }
    if (idxs.some(i => !candidates.includes(i) || !state.generals[i]?.alive)) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【牙镰】视为对${idxs.map(i => `【${getGeneralName(state.generals[i])}】`).join('、')}使用火【杀】`)
    for (const i of idxs) {
        deps.useVirtualSlash(state, general, i, { label: '【牙镰】', nature: 'fire', noRange: true, noLimit: true })
    }
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 王瓘
// ─────────────────────────────────────────────────────────────

/** 谬焰（王瓘）：黑色牌当【火攻】 */
function runWangguanMiaoyan(
    state: GameState,
    general: GeneralInstance,
    data: { cardIds?: string[]; targetIndices?: number[] },
): { error: string } | void {
    if (!hasSkill(general, 'wangguan_miaoyan')) return { error: '你没有此技能' }
    if (general.miaoyanDisabledRound === currentRound(state)) return { error: '本轮【谬焰】已失效' }
    const card = general.hand.find(c => c.id === (data.cardIds ?? [])[0])
        ?? lowBlackHand(general)
    if (!card || !isBlack(card)) return { error: '需要一张黑色手牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general || target.hand.length === 0) {
        return { error: '请选择一名有手牌的其他角色' }
    }
    const idx = general.hand.indexOf(card)
    const converted: Card = {
        ...card, name: TrickCardName.FIRE_ATTACK, category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
    }
    const hpBefore = target.hp
    general.miaoyanPendingIndex = targetIdx
    general.miaoyanHpBefore = hpBefore
    // 本张火攻的结算账：等它真的造成/没造成伤害时再判阳阴（见 resolveMiaoyanDamaged / NoDamage）
    general.miaoyanAwaitCardId = card.id
    general.miaoyanShownIds = []
    addLog(state, `【${getGeneralName(general)}】【谬焰】将${cardFullName(card)}当【火攻】使用`)
    return deps.handleTrickCard(state, general, converted, idx, [target], undefined)
}
registerSkillHandler('wangguan_miaoyan', runWangguanMiaoyan)

function lowBlackHand(general: GeneralInstance): Card | undefined {
    return [...general.hand].filter(isBlack).sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
}

/**
 * 谬焰（王瓘）：这张【火攻】造成了伤害 → 阳项「获得本阶段展示过的所有手牌」，然后转为阴。
 *
 * 时机必须是伤害真的落地之后：原来的写法挂在「用牌收尾」上，那时火攻还没展示、没扣血，
 * 于是阳项永远拿不到牌，而阴态每次使用都会被判成「没造成伤害」→ 一用就本轮失效。
 */
export function resolveMiaoyanDamaged(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'wangguan_miaoyan')) return
    if (general.miaoyanAwaitCardId === undefined) return
    const yang = general.miaoyanYang !== false
    general.miaoyanAwaitCardId = undefined
    general.miaoyanPendingIndex = undefined
    general.miaoyanHpBefore = undefined
    if (yang) {
        let gained = 0
        for (const id of general.miaoyanShownIds ?? []) {
            const holder = state.generals.find(g => g.hand.some(c => c.id === id))
            if (holder) {
                const ci = holder.hand.findIndex(c => c.id === id)
                if (ci >= 0) {
                    const [c] = holder.hand.splice(ci, 1)
                    general.hand.push(c)
                    gained++
                }
                continue
            }
            const di = state.discard.findIndex(c => c.id === id)
            if (di >= 0) {
                const [c] = state.discard.splice(di, 1)
                clearCentralMark(c)
                general.hand.push(c)
                gained++
            }
        }
        if (gained > 0) {
            addLog(state, `【${getGeneralName(general)}】【谬焰】造成伤害，获得本阶段展示过的${gained}张手牌`)
        }
    }
    general.miaoyanYang = !yang
    general.miaoyanShownIds = []
    addLog(state, `【${getGeneralName(general)}】【谬焰】转为${general.miaoyanYang ? '阳' : '阴'}`)
}

/** 谬焰（王瓘）：这张【火攻】没有造成伤害 → 阴态则本轮失效，然后转为阳 */
export function resolveMiaoyanNoDamage(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'wangguan_miaoyan')) return
    if (general.miaoyanAwaitCardId === undefined) return
    const yang = general.miaoyanYang !== false
    general.miaoyanAwaitCardId = undefined
    general.miaoyanPendingIndex = undefined
    general.miaoyanHpBefore = undefined
    if (!yang) {
        general.miaoyanDisabledRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【谬焰】没有造成伤害，本轮此技能失效`)
    }
    general.miaoyanYang = !yang
    general.miaoyanShownIds = []
    if (yang) addLog(state, `【${getGeneralName(general)}】【谬焰】没有造成伤害，转为阴`)
}

/** 谬焰：火攻展示手牌时记账（由火攻的展示响应调用） */
export function noteMiaoyanShown(general: GeneralInstance, cardId: string): void {
    if (!hasSkill(general, 'wangguan_miaoyan')) return
    if (general.miaoyanAwaitCardId === undefined) return
    general.miaoyanShownIds = [...new Set([...(general.miaoyanShownIds ?? []), cardId])]
}

/** 谬焰：这张火攻造成了伤害（伤害后效里按牌 id 对上） */
registerDamageAftershock('afterDamageAny', 65, ({ state, attacker, amount, damageCardId }) => {
    if (!attacker?.alive || amount <= 0 || !damageCardId) return
    if (!hasSkill(attacker, 'wangguan_miaoyan')) return
    if (attacker.miaoyanAwaitCardId !== damageCardId) return
    resolveMiaoyanDamaged(state, attacker)
})

/** 勤励（王皑）：受到1点伤害后摸一张牌并标记为“勤励”牌（每次伤害最多 3 张） */
registerDamageAftershock('afterDamageAliveEarly', 30, ({ state, target, amount }) => {
    if (!target.alive || !hasSkill(target, 'wangai_qinli')) return
    const times = Math.min(Math.max(1, amount), 3)
    for (let i = 0; i < times; i++) {
        if (state.deck.length === 0) return
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        target.qinliCardIds = [...(target.qinliCardIds ?? []), ...drawn.map(c => c.id)]
    }
    addLog(state, `【${getGeneralName(target)}】【勤励】受到伤害后摸${times}张牌`)
})

/** 勤励（王皑）：回合结束时，由王皑选择是否弃置全部“勤励”牌并对当前回合角色造成伤害。
 * 每回合结束时每名存活王皑各询问一次（包括自己回合，自己回合可选择不发动避免砸自己）。 */
export function maybeWangaiQinliEnd(state: GameState, _active?: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'wangai_qinli')) continue
        const ids = owner.qinliCardIds ?? []
        if (ids.length === 0) continue
        if (!owner.hand.some(c => ids.includes(c.id))) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const current = state.generals[state.activeGeneralIndex]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: 'wangai_qinli_end',
                skillName: '勤励',
                description: `弃置所有“勤励”牌，对当前回合角色${current?.alive ? `【${getGeneralName(current)}】` : ''}造成伤害？`,
                options: [
                    { action: 'confirm', label: '弃置“勤励”牌并造成伤害' },
                    { action: 'decline', label: '不发动' },
                ],
                wangai_qinli_end_owner: ownerIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【勤励】`)
    }
}

function resolveWangaiQinliEnd(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, 'wangai_qinli')) return
    const ids = owner.qinliCardIds ?? []
    if (ids.length === 0) return
    let count = 0
    for (const id of ids) {
        const idx = owner.hand.findIndex(c => c.id === id)
        if (idx < 0) continue
        const [card] = owner.hand.splice(idx, 1)
        if (card) enterDiscardPile(state, card)
        count++
    }
    owner.qinliCardIds = []
    if (count === 0) return
    const victim = state.generals[state.activeGeneralIndex]
    if (!victim?.alive) return
    const amount = owner.hand.length === 0 ? count : 1
    addLog(state, `【${getGeneralName(owner)}】【勤励】弃置${count}张“勤励”牌，对【${getGeneralName(victim)}】造成${amount}点伤害`)
    dealDamage(state, owner, victim, amount)
}

const confirmWangaiQinliEnd: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.wangai_qinli_end_owner as number | undefined) ?? indexOfGeneral(state, general)] ?? general
    if (String(data.action ?? 'decline') !== 'confirm') return
    resolveWangaiQinliEnd(state, owner)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangai_qinli_end', confirmWangaiQinliEnd)

// ─────────────────────────────────────────────────────────────
// 曹爽
// ─────────────────────────────────────────────────────────────

/** 擅专②（曹爽）：结束阶段，若本回合未造成过伤害，可摸一张（先询问是否发动） */
export function maybeCaoshuangShanzhuanEnd(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'caoshuang_shanzhuan')) return
    if ((general.damageDealtThisTurn ?? 0) > 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'caoshuang_shanzhuan_end',
            skillName: '擅专',
            description: '本回合未造成过伤害：摸一张牌',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【擅专】`)
}

const confirmCaoshuangShanzhuanEnd: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【擅专】本回合未造成过伤害，摸${drawn.length}张牌`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoshuang_shanzhuan_end', confirmCaoshuangShanzhuanEnd)

// ─────────────────────────────────────────────────────────────
// SP秦朗
// ─────────────────────────────────────────────────────────────

/** 昊宠（SP秦朗）：使用一张牌后，摸至/弃至手牌上限并调整手牌上限 */
export function maybeQinlangSpHaochong(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'qinlang_sp_haochong')) return
    const limit = getHandLimit(general, state.generals)
    // 两项都列出来：摸不到上限 / 没有手牌可弃时置灰并写明原因
    const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = []
    if (general.hand.length < limit && state.deck.length > 0) {
        options.push({ action: 'draw', label: `摸至手牌上限（摸${Math.min(5, limit - general.hand.length)}张），手牌上限-1` })
    } else {
        options.push({
            action: 'draw',
            label: '摸至手牌上限（摸0张），手牌上限-1',
            disabled: true,
            disabledReason: state.deck.length === 0
                ? '牌堆已空，摸不到牌'
                : `你的手牌（${general.hand.length}张）已不少于手牌上限（${limit}张）`,
        })
    }
    if (general.hand.length > 0) {
        options.push({ action: 'discard', label: '弃置至手牌上限，手牌上限+1' })
    } else {
        options.push({
            action: 'discard',
            label: '弃置至手牌上限，手牌上限+1',
            disabled: true,
            disabledReason: '你没有手牌可弃',
        })
    }
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, 'qinlang_sp_haochong', '昊宠', '将手牌摸至/弃置至手牌上限，并调整手牌上限', { options })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_sp_haochong', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    // 选项里给了「不发动」，原来这个回调没接 data，点不发动也会照样摸牌/弃牌并改手牌上限
    // （_decline-probe 抓到 handLimitDelta: (无) → -1）。
    // 选项本身是 draw / discard：「点「摸至上限」时 action 是 draw，不是 confirm，
    // 原来只认 confirm，导致选了摸牌反而什么都不发生。这里按 action 分派，confirm 保留旧行为。
    const action = String(data.action ?? '')
    if (action !== 'draw' && action !== 'discard' && action !== 'confirm') return
    const limit = getHandLimit(general, state.generals)
    const wantDiscard = action === 'discard'
        || (action === 'confirm' && general.hand.length >= limit)
    if (!wantDiscard) {
        if (general.hand.length >= limit) return
        const drawn = drawForGeneral(state, general, Math.min(5, limit - general.hand.length))
        general.hand.push(...drawn)
        general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
        addLog(state, `【${getGeneralName(general)}】【昊宠】摸${drawn.length}张牌，手牌上限-1`)
        return
    }
    if (general.hand.length > limit) {
        const dump = general.hand.length - limit
        const picked = [...general.hand].sort((a, b) => (a.value ?? 0) - (b.value ?? 0)).slice(0, dump)
        for (const c of picked) {
            const idx = general.hand.findIndex(x => x.id === c.id)
            if (idx >= 0) general.hand.splice(idx, 1)
            enterDiscardPile(state, c)
        }
        general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【昊宠】弃置${picked.length}张牌，手牌上限+1`)
    }
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 界卧龙诸葛 · 藏拙
// ─────────────────────────────────────────────────────────────

const CANGZHUO_NAMES = [
    // 攻略优先级：杀、桃、无懈可击、顺手牵羊等场上常见牌；冷门牌不记
    BasicCardName.ATTACK, BasicCardName.PEACH, TrickCardName.NEGATE, TrickCardName.STEAL,
    TrickCardName.DISMANTLE, BasicCardName.DODGE, TrickCardName.DRAW_TWO,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
]

/** 藏拙（界卧龙诸葛）：游戏开始时记录至多 X 个牌名（X 为己方阵营人数） */
export function initCangzhuoRecordsState(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'wolong_jie_cangzhuo')) continue
        if ((general.cangzhuoNames ?? []).length > 0) continue
        const queued = state.pendingResponseQueue.some(p =>
            (p as { context?: { skillId?: string } }).context?.skillId === 'wolong_jie_cangzhuo'
            && p.targetGeneralIndex === i)
        if (queued) continue
        const x = Math.max(1, state.generals.filter(g => g.faction === general.faction).length)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'wolong_jie_cangzhuo',
                skillName: '藏拙',
                description: `选择并记录至多${x}个牌名（可以同时记录多个同一种牌名）`,
                options: [
                    ...CANGZHUO_NAMES.map(name => ({ action: String(name), label: `记录【${cardNameOf(name)}】` })),
                    { action: 'done', label: '结束记录' },
                    { action: 'decline', label: '不发动' },
                ],
                wolong_jie_cangzhuo_max: x,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【藏拙】可记录至多${x}个牌名`)
    }
}

/** 藏拙（界卧龙诸葛）：敌方使用记录牌名时先询问是否发动，而不是自动无效 */
export function maybeAskCangzhuoNullify(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    const name = String(card.name)
    const ownerIdx = state.generals.findIndex(owner =>
        owner.alive && owner !== user && hasSkill(owner, 'wolong_jie_cangzhuo')
        && owner.faction !== user.faction
        && (owner.cangzhuoNames ?? []).includes(name))
    if (ownerIdx < 0) return false
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'wolong_jie_cangzhuo_ask')) return true
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'wolong_jie_cangzhuo_ask',
            skillName: '藏拙',
            description: `【${getGeneralName(user)}】使用了你记录的【${cardDisplayName({ name } as Card)}】，是否发动【藏拙】令此牌无效并摸一张牌？`,
            options: [
                { action: 'confirm', label: '发动：令此牌无效并摸一张牌' },
                { action: 'decline', label: '不发动' },
            ],
            wolong_jie_cangzhuo_casterIndex: indexOfGeneral(state, user),
            wolong_jie_cangzhuo_cardId: card.id,
            wolong_jie_cangzhuo_cardName: name,
            wolong_jie_cangzhuo_targetIndices: targets.map(t => indexOfGeneral(state, t)),
            wolong_jie_cangzhuo_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(state.generals[ownerIdx])}】可发动【藏拙】`)
    return true
}

/** 藏拙：其他角色使用记录的牌名时，移去记录、摸一张并令此牌无效 */
export function maybeCangzhuoNullify(state: GameState, user: GeneralInstance, card: Card): boolean {
    const name = String(card.name)
    for (const owner of state.generals) {
        if (!owner.alive || owner === user) continue
        if (!hasSkill(owner, 'wolong_jie_cangzhuo')) continue
        // 藏拙是“可以选择令此牌无效”：同阵营角色出的牌（包括队友的杀/桃/锦囊）不自动反制
        if (owner.faction === user.faction) continue
        const names = owner.cangzhuoNames ?? []
        const i = names.indexOf(name)
        if (i < 0) continue
        owner.cangzhuoNames = names.filter((_, idx) => idx !== i)
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        const idx = user.hand.findIndex(c => c.id === card.id)
        if (idx >= 0) {
            user.hand.splice(idx, 1)
            enterDiscardPile(state, card)
        }
        addLog(state, `【${getGeneralName(owner)}】【藏拙】移去“${name}”的记录，${cardFullName(card)}无效，摸${drawn.length}张牌`)
        return true
    }
    return false
}

/** 藏拙（界卧龙诸葛）：记录一个牌名；未满 X 个时继续询问 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wolong_jie_cangzhuo', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const max = ctx.wolong_jie_cangzhuo_max ?? 1
    // action 是"这次记录的牌名"，`done` 表示到此为止，`decline` 表示不发动。
    // 原来只排除了 done，于是点"不发动"会把字符串 decline 当牌名记进 cangzhuoNames，
    // 还写一条「记录【decline】」的日志，并继续追问（checks/engine/_decline-probe.ts 抓到）。
    const action = data.action as string | undefined
    const name = action && action !== 'done' && action !== 'decline' ? action : undefined
    const names = [...(general.cangzhuoNames ?? [])]
    if (name) {
        if (names.length >= max) return
        names.push(name)
        general.cangzhuoNames = names
        general.cangzhuoRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【藏拙】记录【${cardDisplayName({ name } as Card)}】`)
    }
    if (name && names.length < max) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: { ...ctx, wolong_jie_cangzhuo_max: max },
        })
    }
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 界孙登 · 匡弼
// ─────────────────────────────────────────────────────────────

/** 匡弼（界孙登）：出牌阶段开始时，令一名其他角色将至多三张牌置于你武将牌上直到本阶段结束 */
export function maybeKuangbiStart(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'sundeng_jie_kuangbi')) return
    if (general.kuangbiJieTurn !== undefined && general.kuangbiJieTurn === state.turnSerial) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
    if (cands.length === 0) return
    general.kuangbiJieTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'sundeng_jie_kuangbi',
            skillName: '匡弼',
            description: '令一名其他角色将至多三张牌置于你的武将牌上直到本阶段结束',
            options: [
                { action: 'use', label: '发动【匡弼】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sundeng_jie_kuangbi', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'use') return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'sundeng_jie_kuangbi_target',
            skillName: '匡弼',
            description: '选择一名其他角色',
            candidateIndices: cands,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sundeng_jie_kuangbi_target', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target.hand.length === 0) return
    general.kuangbiJieTargetIndex = targetIdx
    deps.askPickCard(state, target, 'sundeng_jie_kuangbi_pick', '匡弼',
        `将至多${Math.min(3, target.hand.length)}张牌置于【${getGeneralName(general)}】的武将牌上`,
        { count: Math.min(3, target.hand.length), mode: 'give', candidateCardIds: target.hand.map(c => c.id) })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sundeng_jie_kuangbi_pick', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const owner = state.generals.find(g => g.alive && g.kuangbiJieTargetIndex === state.generals.indexOf(general))
    if (!owner) return
    const ids = ((data.cardIds ?? []) as string[]).slice(0, 3)
    const moved: Card[] = []
    for (const id of ids) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx < 0) continue
        moved.push(...general.hand.splice(idx, 1))
    }
    if (moved.length === 0) {
        owner.kuangbiJieTargetIndex = undefined
        return
    }
    owner.generalPile = [...(owner.generalPile ?? []), ...moved]
    owner.kuangbiJieCardIds = moved.map(c => c.id)
    addLog(state, `【${getGeneralName(owner)}】【匡弼】将【${getGeneralName(general)}】的${moved.length}张牌置于武将牌上直到本阶段结束`)
}) as ResponseHandler)

/** 匡弼（界孙登）：出牌阶段结束时，把剩余“匡弼”牌归还原角色 */
export function maybeKuangbiEnd(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'sundeng_jie_kuangbi')) return
    const ids = general.kuangbiJieCardIds ?? []
    if (ids.length === 0) {
        general.kuangbiJieTargetIndex = undefined
        return
    }
    const targetIdx = general.kuangbiJieTargetIndex
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    const pile = general.generalPile ?? []
    const back: Card[] = []
    for (const id of ids) {
        const idx = pile.findIndex(c => c.id === id)
        if (idx >= 0) back.push(...pile.splice(idx, 1))
    }
    general.kuangbiJieCardIds = []
    general.kuangbiJieTargetIndex = undefined
    if (back.length === 0) return
    if (target?.alive) target.hand.push(...back)
    else enterDiscardPile(state, ...back)
    addLog(state, `【${getGeneralName(general)}】【匡弼】本阶段结束，${back.length}张“匡弼”牌归还【${target ? getGeneralName(target) : '弃牌堆'}】`)
}

export function maybeKuangbiUse(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'sundeng_jie_kuangbi')) return
    const ids = general.kuangbiJieCardIds ?? []
    if (ids.length === 0) return
    const pile = general.generalPile ?? []
    const same = pile.find(c => ids.includes(c.id) && c.suit === card.suit)
    const removed = same ?? pile.find(c => ids.includes(c.id))
    if (!removed) return
    const pileIdx = pile.findIndex(c => c.id === removed.id)
    if (pileIdx >= 0) pile.splice(pileIdx, 1)
    enterDiscardPile(state, removed)
    general.kuangbiJieCardIds = ids.filter(id => id !== removed.id)
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    if (same) {
        const targetIdx = general.kuangbiJieTargetIndex
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        const tDrawn = target?.alive ? drawForGeneral(state, target, 1) : []
        if (target?.alive && tDrawn.length > 0) target.hand.push(...tDrawn)
        addLog(state, `【${getGeneralName(general)}】【匡弼】移去同花色的${cardFullName(removed)}，与【${target ? getGeneralName(target) : '—'}】各摸一张牌`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【匡弼】随机移去${cardFullName(removed)}，摸一张牌`)
}

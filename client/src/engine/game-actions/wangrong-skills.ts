/**
 * 王荣（3 体力 / 群 / 女）：吉占 + 丰姿 + 赋颂。
 *
 * 吉占：摸牌阶段，你可以改为展示牌堆顶的一张牌，若点数和不大于 21，你可以重复此流程。
 *       你获得你以此法展示的所有牌。摸牌阶段结束时，若此阶段你获得的牌的点数和：
 *       等于 21，你可以对一名其他角色造成 1 点伤害；大于 21，你失去 1 点体力。
 * 丰姿：出牌阶段限一次，当你使用基本牌或普通锦囊牌时，你可弃置一张同类型的手牌，
 *       令此牌额外结算一次。（用牌入口挂起 → 确认并弃同类型手牌 → 恢复用牌并带
 *       `__fengziExtra` 标记，card-play 在其正常结算后补一次结算）
 * 赋颂：当你死亡时，你可以令一名体力上限大于你的角色选择一项：1.获得技能“丰姿”；
 *       2.获得技能“吉占”。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardDisplayName } from '../card-utils'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { dealDamage, loseHp, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { handleUseCardImpl } from './card-use'
import { registerDeathSelfAskHook } from './dying-hooks'
import { finishDrawPhaseTail, runDrawPhaseEndSkills } from '../turn-phase-flow'

export const WANGRONG_JIZHAN = 'wangrong_jizhan'
export const WANGRONG_FENGZI = 'wangrong_fengzi'

const DRAW_CONFIRM = 'wangrong_jizhan_draw'
const JIZHAN_CHOICE = 'wangrong_jizhan_choice'
const JIZHAN_DAMAGE = 'wangrong_jizhan_damage'
const JIZHAN_TARGET = 'wangrong_jizhan_target'
const FENGZI_PICK = 'wangrong_fengzi_pick'
const FUSONG = 'wangrong_fusong'
const FUSONG_TARGET = 'wangrong_fusong_target'
const FUSONG_CHOICE = 'wangrong_fusong_choice'

// ─────────────────────────────────────────────────────────────
// 摸牌阶段：吉占
// ─────────────────────────────────────────────────────────────

/** 摸牌阶段入口：有吉占时先问是否改为发动吉占 */
export function maybeWangrongDrawPhase(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): boolean {
    if (!general?.alive) return false
    if (!hasSkill(general, WANGRONG_JIZHAN)) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: DRAW_CONFIRM,
            skillName: '吉占',
            description: '摸牌阶段：可改为发动【吉占】（翻牌累加点数，不超过 21 可继续）',
            options: [
                { action: 'confirm', label: '发动【吉占】' },
                { action: 'decline', label: '不发动，正常摸牌' },
            ],
            wangrong_jizhan_owner: indexOfGeneral(state, general),
            wangrong_jizhan_skipAction: skipAction,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【吉占】替代摸牌`)
    return true
}

function continueDrawTail(state: GameState, general: GeneralInstance, skipAction: boolean): void {
    if (!general?.alive) return
    if (runDrawPhaseEndSkills(state, general, skipAction)) return
    finishDrawPhaseTail(state, general, skipAction)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DRAW_CONFIRM, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'wangrong_jizhan')
    const owner = state.generals[ctx.wangrong_jizhan_owner ?? indexOfGeneral(state, general)]
    const skipAction = Boolean(ctx.wangrong_jizhan_skipAction)
    const action = String((data as { action?: string }).action ?? 'decline')
    if (!owner?.alive) return
    if (action === 'confirm') {
        owner.wangrongJizhanCards = []
        owner.wangrongJizhanSum = 0
        revealJizhanCard(state, owner, skipAction)
        return
    }
    const drawn = drawCards(state, 2)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】摸${drawn.length}张牌`)
    continueDrawTail(state, owner, skipAction)
}) as ResponseHandler)

function revealJizhanCard(state: GameState, owner: GeneralInstance, skipAction: boolean): void {
    if (!owner.alive) return
    const cards = owner.wangrongJizhanCards ?? []
    if (state.deck.length === 0) {
        finishJizhan(state, owner, skipAction)
        return
    }
    const card = state.deck.shift()!
    cards.push(card)
    owner.wangrongJizhanCards = cards
    const sum = (owner.wangrongJizhanSum ?? 0) + card.value
    owner.wangrongJizhanSum = sum
    addLog(state, `【${getGeneralName(owner)}】【吉占】展示牌堆顶${cardDisplayName(card)}（点数${card.value}），当前点数和 ${sum}`)
    if (sum > 21) {
        finishJizhan(state, owner, skipAction)
        return
    }
    // 点数和不大于 21：可重复此流程
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: JIZHAN_CHOICE,
            skillName: '吉占',
            description: `当前点数和 ${sum}：是否继续展示下一张牌？（超过 21 会失去 1 点体力）`,
            options: [
                { action: 'continue', label: '继续展示' },
                { action: 'stop', label: '停止，获得已展示的牌' },
            ],
            wangrong_jizhan_owner: indexOfGeneral(state, owner),
            wangrong_jizhan_skipAction: skipAction,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIZHAN_CHOICE, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'wangrong_jizhan')
    const owner = state.generals[ctx.wangrong_jizhan_owner ?? indexOfGeneral(state, general)]
    const skipAction = Boolean(ctx.wangrong_jizhan_skipAction)
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'stop')
    if (action === 'continue') revealJizhanCard(state, owner, skipAction)
    else finishJizhan(state, owner, skipAction)
}) as ResponseHandler)

function finishJizhan(state: GameState, owner: GeneralInstance, skipAction: boolean): void {
    if (!owner.alive) return
    const cards = owner.wangrongJizhanCards ?? []
    const sum = owner.wangrongJizhanSum ?? 0
    owner.wangrongJizhanCards = undefined
    owner.wangrongJizhanSum = undefined
    if (cards.length > 0) {
        owner.hand.push(...cards)
        addLog(state, `【${getGeneralName(owner)}】【吉占】获得展示的${cards.length}张牌（点数和 ${sum}）`)
    }
    if (sum === 21) {
        const others = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== owner)
        if (others.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, owner),
                context: {
                    skillId: JIZHAN_DAMAGE,
                    skillName: '吉占',
                    description: '点数和正好为 21：可以对一名其他角色造成 1 点伤害',
                    options: [
                        { action: 'confirm', label: '选择一名其他角色造成 1 点伤害' },
                        { action: 'decline', label: '不造成伤害' },
                    ],
                    wangrong_jizhan_owner: indexOfGeneral(state, owner),
                    wangrong_jizhan_skipAction: skipAction,
                },
            })
            return
        }
    }
    if (sum > 21) {
        addLog(state, `【${getGeneralName(owner)}】【吉占】点数和 ${sum} 大于 21，失去 1 点体力`)
        loseHp(state, owner, 1)
        if (!owner.alive) return
    }
    continueDrawTail(state, owner, skipAction)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIZHAN_DAMAGE, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'wangrong_jizhan')
    const owner = state.generals[ctx.wangrong_jizhan_owner ?? indexOfGeneral(state, general)]
    const skipAction = Boolean(ctx.wangrong_jizhan_skipAction)
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== owner)
        .map(({ i }) => i)
    if (action !== 'confirm' || candidates.length === 0) {
        continueDrawTail(state, owner, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: JIZHAN_TARGET,
            skillName: '吉占',
            description: '点数和为 21：选择一名其他角色，对其造成 1 点伤害',
            candidateIndices: candidates,
            wangrong_jizhan_owner: indexOfGeneral(state, owner),
            wangrong_jizhan_skipAction: skipAction,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, JIZHAN_TARGET, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'wangrong_jizhan')
    const owner = state.generals[ctx.wangrong_jizhan_owner ?? indexOfGeneral(state, general)]
    const skipAction = Boolean(ctx.wangrong_jizhan_skipAction)
    if (!owner?.alive) return
    const target = data.targetIndex === undefined ? undefined : state.generals[data.targetIndex]
    if (target?.alive && target !== owner) {
        addLog(state, `【${getGeneralName(owner)}】【吉占】对【${getGeneralName(target)}】造成 1 点伤害`)
        dealDamage(state, owner, target, 1)
    }
    if (owner.alive) continueDrawTail(state, owner, skipAction)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 丰姿：用牌前挂起 → 弃同类型手牌 → 恢复用牌并额外结算一次
// ─────────────────────────────────────────────────────────────

function sameFengziByCat(card: Card, cat: CardCategory): boolean {
    if (card.category !== cat) return false
    if (cat === CardCategory.TRICK) return card.trickType === TrickType.INSTANT
    return cat === CardCategory.BASIC
}

export function maybeWangrongFengziDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
): boolean {
    if (extra?.__fengziResume) return false
    if (extra?.recast) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    if (!user?.alive || !hasSkill(user, WANGRONG_FENGZI)) return false
    const isBasic = card.category === CardCategory.BASIC
    const isInstantTrick = card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
    if (!isBasic && !isInstantTrick) return false
    const phaseKey = currentPhaseKey(state)
    if (user.wangrongFengziPhaseKey === phaseKey) return false
    if (targets.length === 0) return false
    const candidates = user.hand.filter(c => c.id !== card.id && sameFengziByCat(c, card.category))
    if (candidates.length === 0) return false
    state.pendingWangrongFengziUse = {
        playerId: user.playerId,
        userIndex: indexOfGeneral(state, user),
        cardId: card.id,
        baseTargets: targets.map(t => indexOfGeneral(state, t)),
        extra: { ...(extra ?? {}) },
        ownerIndex: indexOfGeneral(state, user),
        category: card.category,
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: WANGRONG_FENGZI,
            skillName: '丰姿',
            description: `弃置一张同类型手牌，令${cardDisplayName(card)}额外结算一次？`,
            options: [
                { action: 'confirm', label: '发动【丰姿】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【丰姿】`)
    return true
}

function resumeFengzi(state: GameState, flags: Record<string, unknown>): void {
    const use = state.pendingWangrongFengziUse
    if (!use) return
    state.pendingWangrongFengziUse = undefined
    const user = state.generals[use.userIndex ?? -1]
    if (!user?.alive || user.playerId !== use.playerId) return
    const res = handleUseCardImpl(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: [...use.baseTargets],
        extra: { ...(use.extra ?? {}), __fengziResume: true, ...flags },
    } as any)
    if (res && 'error' in res) addLog(state, `【丰姿】恢复用牌被拒（${res.error}）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WANGRONG_FENGZI, ((
    state: GameState,
    general: GeneralInstance,
    _pending,
    data,
) => {
    const use = state.pendingWangrongFengziUse
    if (!use) { state.pendingResponseQueue.shift(); return }
    const action = String((data as { action?: string }).action ?? 'decline')
    const owner = state.generals[use.ownerIndex]
    if (action !== 'confirm' || !owner?.alive) {
        state.pendingResponseQueue.shift()
        resumeFengzi(state, {})
        return
    }
    const cands = owner.hand
        .filter(c => c.id !== use.cardId && sameFengziByCat(c, use.category))
        .map(c => c.id)
    if (cands.length === 0) {
        state.pendingResponseQueue.shift()
        resumeFengzi(state, {})
        return
    }
    state.pendingResponseQueue.shift()
    askPickCard(state, owner, FENGZI_PICK, '丰姿', '弃置一张同类型的手牌，令此牌额外结算一次', {
        count: 1,
        mode: 'discard',
        candidateCardIds: cands,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, FENGZI_PICK, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    const use = state.pendingWangrongFengziUse
    if (!use) { state.pendingResponseQueue.shift(); return }
    const owner = state.generals[use.ownerIndex] ?? general
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    const card = id ? owner?.hand.find(c => c.id === id && c.id !== use.cardId && sameFengziByCat(c, use.category)) : undefined
    if (!owner?.alive || !card) return { error: '请选择一张同类型的手牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, owner, card.id)
    if ('error' in removed) {
        resumeFengzi(state, {})
        return
    }
    owner.wangrongFengziPhaseKey = currentPhaseKey(state)
    owner.fengziExtraCardId = use.cardId
    addLog(state, `【${getGeneralName(owner)}】【丰姿】弃置${cardDisplayName(card)}，令此牌额外结算一次`)
    resumeFengzi(state, { __fengziExtra: true })
    void pending
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 赋颂
// ─────────────────────────────────────────────────────────────

registerDeathSelfAskHook(40, ({ state, dead, askSkill }) => {
    if (!hasSkill(dead, 'wangrong_fusong')) return
    const hasCand = state.generals.some(g => g.alive && g !== dead && g.maxHp > dead.maxHp)
    if (!hasCand) return
    askSkill(state, dead, FUSONG, '赋颂',
        '你可以令一名体力上限大于你的角色选择获得【丰姿】或【吉占】')
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FUSONG, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const action = String((data as { action?: string }).action ?? 'confirm')
    if (action === 'decline' || action === 'cancel') return
    const dead = state.generals.find(g => !g.alive && hasSkill(g, 'wangrong_fusong'))
        ?? general
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== dead && g.maxHp > dead.maxHp)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, dead),
        context: {
            skillId: FUSONG_TARGET,
            skillName: '赋颂',
            description: '选择一名体力上限大于你的角色，令其选择获得【丰姿】或【吉占】',
            candidateIndices: candidates,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, FUSONG_TARGET, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'wangrong_fusong')
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    const allowed = ctx.candidateIndices ?? []
    if (!target?.alive || targetIdx === undefined || !allowed.includes(targetIdx)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: FUSONG_CHOICE,
            skillName: '赋颂',
            description: '选择一项：1.获得技能【丰姿】；2.获得技能【吉占】',
            options: [
                { action: 'fengzi', label: '获得技能【丰姿】' },
                { action: 'jizhan', label: '获得技能【吉占】' },
            ],
            wangrong_fusong_target: targetIdx,
        },
    })
    addLog(state, `【赋颂】令【${getGeneralName(target)}】选择获得【丰姿】或【吉占】`)
    void target
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FUSONG_CHOICE, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'wangrong_fusong')
    const target = state.generals[ctx.wangrong_fusong_target ?? indexOfGeneral(state, general)]
    if (!target) return
    const action = String((data as { action?: string }).action ?? 'fengzi')
    const gain = action === 'jizhan' ? WANGRONG_JIZHAN : WANGRONG_FENGZI
    const name = action === 'jizhan' ? '吉占' : '丰姿'
    if (!target.acquiredSkills.includes(gain)) target.acquiredSkills.push(gain)
    addLog(state, `【${getGeneralName(target)}】因【赋颂】获得技能【${name}】`)
}) as ResponseHandler)
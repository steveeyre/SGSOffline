/**
 * 技能实现：谋杨奉（逐波 / 挟势 / 歧抉）。
 *
 * 逐波：「一名角色于其出牌阶段外造成伤害时」＝伤害结算前的拦截点（同积善 / 相濡）。
 *   本回合限一次、失去 1 点体力，二选一：双方各摸两张（随后伤害照常结算）或此伤害 +1。
 *   歧抉之后「造成」改写为「受到」；若歧抉救的是自己，触发条件改为「你于回合外造成或受到伤害」，
 *   且不再失去体力（`zhuoboFree`）。
 * 挟势：「其他角色的结束阶段」随 runEndPhaseSkills 结算，可用牌取自
 *   `cardsDiscardedThisTurn`（本回合进入弃牌堆）里的基本牌 / 普通锦囊，选中后按牌面走
 *   handleBasicCard / handleTrickCard；需要目标的牌再问一次目标。
 * 歧抉：限定技，`dyingQueue` 询问（排在求桃之前），回复 2 点并摸两张后改写逐波；
 *   若回复后仍 ≤ 0 点，交回濒死流程重新结算。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName,
    TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, hasSkill, indexOfGeneral, recoverHp } from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, loseHp } from './damage';
import { registerDamageInterceptHook } from './damage-hook-registry';
import { cardsDiscardedThisTurn } from './generals-shared'
import { registerDyingQueueHook } from './dying-hooks'
import { clearDyingRescuePrompts, enterDyingState } from './dying'
import { triggerDamagePassiveSkills } from './damage-triggers'
import { askPickCard } from './skill-primitives'
import { cardLegalTargets } from '../legal-actions'
import { enterDiscardPile } from './card-loss-hooks'

/** 引擎回调注入：挟势「视为使用」一张弃牌堆里的牌（避免本包 → index 的环） */
export interface YangfengMouSkillDeps {
    handleBasicCard: (...args: any[]) => any
    handleTrickCard: (...args: any[]) => any
}

let deps: YangfengMouSkillDeps
export function initYangfengMouSkills(d: YangfengMouSkillDeps): void {
    deps = d
}

const ZHOBO = 'yangfeng_mou_zhuobo'
const XIESHI = 'yangfeng_mou_xieshi'
const XIESHI_TARGET = 'yangfeng_mou_xieshi_target'
const QIJUE = 'yangfeng_mou_qijue'

type DamageOptsLike = Record<string, unknown>

/** 该角色此刻是否在自己的出牌阶段内 */
function inOwnActionPhase(state: GameState, g: GeneralInstance | null): boolean {
    if (!g) return false
    return state.turnPhase === TurnPhase.ACTION
        && state.generals[state.activeGeneralIndex] === g
}

/** 逐波的两个选项文案（歧抉后「造成 / 受到」的措辞跟着变） */
function zhuoboOptions(owner: GeneralInstance): Array<{ action: string; label: string }> {
    const cost = owner.zhuoboFree ? '（不再失去体力）' : '，失去1点体力'
    return [
        { action: 'zhuobo_draw', label: `发动：你与其各摸两张牌${cost}` },
        { action: 'zhuobo_boost', label: `发动：此伤害+1${cost}` },
        { action: 'decline', label: '不发动' },
    ]
}

// ── 逐波：回合外造成 / 受到伤害时的拦截询问 ──
registerDamageInterceptHook(({ state, attacker, target, amount, damageCardId, resumeOpts }) => {
    if (amount <= 0) return false
    if ((resumeOpts as DamageOptsLike | undefined)?.skipZhuobo) return false
    const owner = state.generals.find((g) => g.alive && hasSkill(g, ZHOBO))
    if (!owner) return false
    if (owner.zhuoboTurn === state.turnSerial) return false
    const phaseOwner = owner.zhuoboFree ? owner : null
    let subject: GeneralInstance | null = null
    if (phaseOwner) {
        // 歧抉救的是杨奉自己：只看「你于回合外造成或受到伤害」
        if (attacker !== owner && target !== owner) return false
        if (inOwnActionPhase(state, owner)) return false
        subject = owner
    } else if ((owner.zhuoboMode ?? 'dealt') === 'taken') {
        if (inOwnActionPhase(state, target)) return false
        subject = target
    } else {
        if (!attacker || inOwnActionPhase(state, attacker)) return false
        subject = attacker
    }
    owner.zhuoboTurn = state.turnSerial
    // 「其」＝伤害的另一方：杨奉造成伤害时是目标，杨奉受到伤害时是来源
    const other = subject === owner
        ? (attacker === owner ? target : (attacker ?? target))
        : subject
    const otherIdx = other ? indexOfGeneral(state, other) : -1
    askSkill(state, owner, ZHOBO, '逐波',
        `【${getGeneralName(subject)}】于出牌阶段外${subject === target ? '受到' : '造成'} ${amount} 点伤害：`
        + (owner.zhuoboFree ? '发动逐波？' : '失去1点体力并选择一项？'), {
            options: zhuoboOptions(owner),
            yangfeng_mou_zhuobo_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
            yangfeng_mou_zhuobo_targetIndex: indexOfGeneral(state, target),
            yangfeng_mou_zhuobo_otherIndex: otherIdx,
            yangfeng_mou_zhuobo_amount: amount,
            yangfeng_mou_zhuobo_cardId: damageCardId,
            yangfeng_mou_zhuobo_opts: resumeOpts,
        })
    addLog(state, `【${getGeneralName(owner)}】可发动【逐波】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHOBO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHOBO)
    state.pendingResponseQueue.shift()
    const attacker = state.generals[ctx.yangfeng_mou_zhuobo_attackerIndex ?? -1] ?? null
    const target = state.generals[ctx.yangfeng_mou_zhuobo_targetIndex ?? -1]
    const other = state.generals[ctx.yangfeng_mou_zhuobo_otherIndex ?? -1] ?? null
    const amount = ctx.yangfeng_mou_zhuobo_amount ?? 1
    const cardId = ctx.yangfeng_mou_zhuobo_cardId
    const resumeOpts = ctx.yangfeng_mou_zhuobo_opts ?? {}
    const resume = (boost: boolean) => {
        if (!target?.alive) return
        dealDamage(state, attacker, target, amount + (boost ? 1 : 0), cardId,
            { ...resumeOpts, skipZhuobo: true } as any)
    }
    const action = String(data.action ?? '')
    if (action !== 'zhuobo_draw' && action !== 'zhuobo_boost') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【逐波】`)
        resume(false)
        return
    }
    if (!general.zhuoboFree) loseHp(state, general, 1)
    if (action === 'zhuobo_boost') {
        addLog(state, `【${getGeneralName(general)}】【逐波】此伤害+1`)
        resume(true)
        return
    }
    const pairs = new Set<GeneralInstance>([general])
    if (other?.alive) pairs.add(other)
    for (const g of pairs) {
        if (!g.alive) continue
        const drawn = drawForGeneral(state, g, 2)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【逐波】摸${drawn.length}张牌`)
    }
    resume(false)
}) as ResponseHandler)

// ── 挟势：其他角色的结束阶段，将一张牌当做本回合进入弃牌堆的基本牌 / 单目标普通锦囊使用 ──
const XIESHI_COST = 'yangfeng_mou_xieshi_cost'
const XIESHI_EXCLUDED = new Set<string>([
    String(BasicCardName.DODGE), String(TrickCardName.NEGATE),
])

const XIESHI_TARGET_TRICKS = new Set<string>([
    String(TrickCardName.DISMANTLE), String(TrickCardName.STEAL), String(TrickCardName.DUEL),
    String(TrickCardName.FIRE_ATTACK), String(TrickCardName.IRON_CHAIN), String(TrickCardName.BORROW_SWORD),
])

/** 单目标普通锦囊：排除延时锦囊、无懈与多目标锦囊 */
const XIESHI_SINGLE_TARGET_TRICKS = new Set<string>([
    ...XIESHI_TARGET_TRICKS,
    String(TrickCardName.DRAW_TWO),
])

function isSingleTargetNormalTrick(c: Card): boolean {
    if (c.category !== CardCategory.TRICK) return false
    if (c.trickType === TrickType.DELAYED) return false
    return XIESHI_SINGLE_TARGET_TRICKS.has(String(c.name))
}

/** 可作为「挟势」转化对象的本回合进入弃牌堆的牌 */
function xieshiCandidates(state: GameState): Card[] {
    return cardsDiscardedThisTurn(state).filter((c) => {
        if (XIESHI_EXCLUDED.has(String(c.name))) return false
        if (c.category === CardCategory.BASIC) return true
        return isSingleTargetNormalTrick(c)
    })
}

/** 某张牌是否还需要选目标 */
function needsTarget(card: Card): boolean {
    if (isSlashLikeCard(card)) return true
    return XIESHI_TARGET_TRICKS.has(String(card.name))
}

function xieshiOwnCards(general: GeneralInstance): Card[] {
    return [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
}

export function maybeYangfengMouXieshi(state: GameState, endedGeneral: GeneralInstance): void {
    for (const g of state.generals) {
        if (!g.alive || g === endedGeneral) continue
        if (!hasSkill(g, XIESHI)) continue
        if (g.xieshiAskedTurn === state.turnSerial) continue
        const start = g.xieshiHandStart
        if (start === undefined || g.hand.length === start) continue
        const cards = xieshiCandidates(state)
        if (cards.length === 0) continue
        if (xieshiOwnCards(g).length === 0) continue
        // 同名牌只列一次，按牌面取一张代表
        const seen = new Set<string>()
        const uniq: Card[] = []
        for (const c of cards) {
            const key = String(c.name)
            if (seen.has(key)) continue
            seen.add(key)
            uniq.push(c)
        }
        g.xieshiAskedTurn = state.turnSerial
        askSkill(state, g, XIESHI, '挟势',
            `你本回合手牌数由 ${start} 变为 ${g.hand.length}：将一张牌当做本回合进入弃牌堆的牌使用？`, {
                options: [
                    ...uniq.map((c) => ({ action: `use:${c.id}`, label: `当做${cardFullName(c)}使用` })),
                    { action: 'decline', label: '不发动' },
                ],
            })
        addLog(state, `【${getGeneralName(g)}】可发动【挟势】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIESHI, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) return
    const cardId = action.slice(4)
    const card = xieshiCandidates(state).find((c) => c.id === cardId)
    if (!card) return { error: '这张牌已不在本回合的弃牌堆里' }
    const own = xieshiOwnCards(general)
    if (own.length === 0) return { error: '你没有可以当做此牌使用的牌' }
    const selfIdx = indexOfGeneral(state, general)
    askPickCard(state, general, XIESHI_COST, '挟势',
        `选择一张牌当做${cardFullName(card)}使用`, {
            count: 1, minCount: 1, mode: 'pick',
            candidateCardIds: own.map(c => c.id),
            extra: { yangfeng_mou_xieshi_card_id: card.id },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIESHI_COST, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = Array.isArray(data.cardIds) ? (data.cardIds as string[]) : (typeof data.cardId === 'string' ? [data.cardId] : [])
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const effectId = String(ctx.yangfeng_mou_xieshi_card_id ?? '')
    const effectCard = xieshiCandidates(state).find(c => c.id === effectId)
    if (!effectCard) { state.pendingResponseQueue.shift(); return { error: '这张牌已不在本回合的弃牌堆里' } }
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, ids[0])
    if ('error' in detached) return { error: detached.error }
    const costCard = detached
    if (!needsTarget(effectCard)) {
        useXieshiCard(state, general, effectCard, [], costCard)
        return
    }
    const fake: Card = {
        ...effectCard,
        id: `xieshi_fake_${effectCard.id}_${state.log.length}`,
        virtual: true,
    }
    const legal = cardLegalTargets(state, general, fake).filter(i => {
        const t = state.generals[i]
        return !!t?.alive && t !== general
    })
    if (legal.length === 0) {
        general.hand.push(costCard)
        addLog(state, `【${getGeneralName(general)}】【挟势】没有合法目标，取消发动`)
        return
    }
    askChooseTarget(state, general, XIESHI_TARGET, '挟势',
        `【挟势】将${cardFullName(costCard)}当做${cardFullName(effectCard)}使用：选择目标`, legal, {
            yangfeng_mou_xieshi_card_id: effectCard.id,
            yangfeng_mou_xieshi_cost_card: costCard,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIESHI_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法目标' }
    const cardId = String(ctx.yangfeng_mou_xieshi_card_id ?? general.xieshiCardId ?? '')
    const card = xieshiCandidates(state).find((c) => c.id === cardId)
    const costCard = ctx.yangfeng_mou_xieshi_cost_card as Card | undefined
    state.pendingResponseQueue.shift()
    general.xieshiCardId = undefined
    if (!card || !costCard) return
    const target = state.generals[idx]
    if (!target?.alive) return
    useXieshiCard(state, general, card, [target], costCard)
}) as ResponseHandler)

function useXieshiCard(
    state: GameState,
    general: GeneralInstance,
    effectCard: Card,
    targets: GeneralInstance[],
    costCard: Card,
): void {
    addLog(state, `【${getGeneralName(general)}】【挟势】将${cardFullName(costCard)}当做${cardFullName(effectCard)}使用`
        + (targets.length > 0 ? `（目标【${targets.map(getGeneralName).join('】【')}】）` : ''))
    const virtual: Card = {
        ...costCard,
        name: effectCard.name,
        category: effectCard.category,
        trickType: effectCard.category === CardCategory.TRICK ? TrickType.INSTANT : undefined,
        virtual: true,
    }
    if (targets.length > 0) {
        const myChange = Math.abs(general.hand.length - (general.xieshiHandStart ?? general.hand.length))
        const targetChange = Math.max(...targets.map(t => Math.abs(t.hand.length - (t.xieshiHandStart ?? t.hand.length))))
        if (myChange >= targetChange) {
            virtual.unavoidable = true
            addLog(state, `【${getGeneralName(general)}】【挟势】本回合手牌变化数不小于目标，此牌不可被响应`)
        }
    }
    const res = effectCard.category === CardCategory.BASIC
        ? deps.handleBasicCard(state, general, virtual, -1, targets.length > 0 ? targets : [general])
        : deps.handleTrickCard(state, general, virtual, -1, targets, { __fromDiscard: true })
    if (res && 'error' in res) {
        addLog(state, `【挟势】${res.error}`)
        enterDiscardPile(state, virtual)
    }
}

// ── 歧抉：限定技，一名角色进入濒死时回复两点并改写逐波 ──
registerDyingQueueHook(30, (state, target) => {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, QIJUE)) continue
        if ((owner.usedLimitedSkills ?? []).includes(QIJUE)) continue
        if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === QIJUE)) continue
        askSkill(state, owner, QIJUE, '歧抉',
            `【${getGeneralName(target)}】进入濒死状态：令其回复两点体力并摸两张牌，然后改写【逐波】？`, {
                options: [
                    { action: 'confirm', label: '发动【歧抉】' },
                    { action: 'decline', label: '不发动' },
                ],
                yangfeng_mou_qijue_dyingIndex: indexOfGeneral(state, target),
            })
        addLog(state, `【${getGeneralName(owner)}】可发动【歧抉】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, QIJUE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, QIJUE)
    state.pendingResponseQueue.shift()
    const dyingIdx = ctx.yangfeng_mou_qijue_dyingIndex ?? -1
    const dying = state.generals[dyingIdx]
    if (String(data.action ?? '') !== 'confirm' || !dying) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【歧抉】`)
        return
    }
    if ((general.usedLimitedSkills ?? []).includes(QIJUE)) return
    general.usedLimitedSkills = [...(general.usedLimitedSkills ?? []), QIJUE]
    // 先取出求桃询问里的伤害来源信息，再作废其余救援询问
    const dyingAsk = state.pendingResponseQueue.find((p) => p.type === ResponseType.PEACH_SAVE_ASK
        && pendingCtx(p).dyingGeneralIndex === dyingIdx)
    const dctx = dyingAsk ? pendingCtx(dyingAsk) : undefined
    const attackerIdx = dctx?.attackerGeneralIndex ?? -1
    const attacker = attackerIdx >= 0 ? state.generals[attackerIdx] : null
    const healed = recoverHp(state, dying, 2)
    const drawn = drawForGeneral(state, dying, 2)
    dying.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【歧抉】令【${getGeneralName(dying)}】回复${healed}点体力、摸${drawn.length}张牌`)
    general.zhuoboMode = 'taken'
    addLog(state, `【${getGeneralName(general)}】【歧抉】“逐波”改为：一名角色于其出牌阶段外受到伤害时`)
    if (dying === general) {
        general.zhuoboFree = true
        addLog(state, `【${getGeneralName(general)}】【歧抉】“逐波”改为：你于回合外造成或受到伤害时，且不再失去体力`)
    }
    clearDyingRescuePrompts(state, dyingIdx)
    if (dying.hp > 0) {
        if (dctx && dctx.dyingFromDamage !== false) {
            triggerDamagePassiveSkills(state, attacker, dying,
                dctx.damageCardId, dctx.damageAmount ?? 1, !!dctx.damageFlippedAt)
        }
        return
    }
    // 回复两点仍不满血线：交回濒死流程（歧抉已记入限定技，不会再问）
    addLog(state, `【${getGeneralName(dying)}】仍处于濒死状态`)
    enterDyingState(state, attacker, dying, dctx?.damageCardId,
        dctx?.damageAmount ?? 1, dctx?.dyingFromDamage !== false, !!dctx?.damageFlippedAt)
}) as ResponseHandler)

/**
 * 界孙亮：溃诛 / 掣政（乱斗池）。
 *
 * 溃诛（每阶段结束时）：若你本阶段有牌不因使用进入弃牌堆，你可以令一名角色摸等量张牌，
 * 或对至多等量名角色各造成 1 点伤害。
 * 口径：只在自己的回合里按六个阶段检查点对账（`kuizhuLostCount` 累计、`kuizhuCheckedCount`
 * 记录已对账值），阶段外的失去牌会在下一个检查点一并计入；「等量」取本阶段净增数。
 *
 * 掣政（锁定技）：
 * ①你对攻击范围内不包含你的角色使用牌时弃置一张牌 —— 落点是所有「使用牌」的统一出口
 *   `dispatchCardUse`，按牌对象去重（会盟/集智这类重入不会扣两次）。
 * ②一名角色受到非实体牌造成的伤害后，你弃置其一张牌 —— 非实体牌指没有来源牌，或来源牌是
 *   虚拟牌（`card.virtual`）；由结算后的 `afterDamageAliveTail` 锚点接手。
 */
import {
    Card, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    clearEquipSlot, discardCardsOf, findCardAnywhere, hasSkill,
} from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { registerCardLostHook } from './card-loss-hooks'
import { registerDamageAftershock } from './damage-aftershock'

export const KUIZHU = 'sunliang_jie_kuizhu'
export const CHEZHENG = 'sunliang_jie_chezheng'

/** 自己区域里的牌 id（手牌 + 装备区） */
function ownCardIds(g: GeneralInstance): string[] {
    return [...g.hand.map((c) => c.id), ...Object.values(g.equip).filter((c): c is Card => !!c).map((c) => c.id)]
}

/** 弃置自己区域的某张牌（手牌 / 装备区） */
function discardOwnCard(state: GameState, owner: GeneralInstance, cardId: string): void {
    const hi = owner.hand.findIndex((c) => c.id === cardId)
    if (hi >= 0) {
        const [card] = owner.hand.splice(hi, 1)
        discardCardsOf(state, owner, [card])
        return
    }
    for (const slot of Object.keys(owner.equip) as Array<keyof GeneralInstance['equip']>) {
        if (owner.equip[slot]?.id !== cardId) continue
        const card = clearEquipSlot(state, owner, slot)
        if (card) discardCardsOf(state, owner, [card])
        return
    }
}

// ── 溃诛 ────────────────────────────────────────────────────

registerCardLostHook((state, owner, cards) => {
    if (!owner.alive || !hasSkill(owner, KUIZHU)) return
    // 只统计「你的回合」里你自己的牌：别人的回合里失去的牌不算本阶段
    const active = getActiveGeneral(state)
    if (active !== owner) return
    owner.kuizhuLostCount = (owner.kuizhuLostCount ?? 0) + cards.length
})

/** 阶段结束检查点：有本阶段未对账的失去牌就问一次（返回 true 表示已入队询问） */
export function maybeKuizhuPhaseEnd(state: GameState, general: GeneralInstance | undefined): boolean {
    if (!general?.alive || !hasSkill(general, KUIZHU)) return false
    const lost = general.kuizhuLostCount ?? 0
    const checked = general.kuizhuCheckedCount ?? 0
    const count = lost - checked
    if (count <= 0) return false
    general.kuizhuCheckedCount = lost
    general.kuizhuHitIndices = []
    // 每阶段都可能触发（一回合最多六次），不走「同回合同技能五次」的额度
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: `${KUIZHU}_ask`,
            skillName: '溃诛',
            description: `本阶段有 ${count} 张牌不因使用进入弃牌堆：可令一名角色摸${count}张牌，或对至多${count}名角色各造成1点伤害`,
            options: [
                { action: 'accept', label: '发动溃诛' },
                { action: 'decline', label: '放弃' },
            ],
            sunliang_jie_kuizhu_count: count,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【溃诛】（本阶段 ${count} 张）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${KUIZHU}_ask`, ((state, general, pending, data) => {
    const count = Number(skillPendingCtx(pending, KUIZHU).sunliang_jie_kuizhu_count ?? 0)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'accept') return
    if (!general.alive || count <= 0) return
    askSkill(state, general, `${KUIZHU}_mode`, '溃诛',
        `选择一项：令一名角色摸${count}张牌，或对至多${count}名角色各造成1点伤害`, {
            options: [
                { action: 'draw', label: `令一名角色摸${count}张牌` },
                { action: 'damage', label: `对至多${count}名角色各造成1点伤害` },
            ],
            sunliang_jie_kuizhu_count: count,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${KUIZHU}_mode`, ((state, general, pending, data) => {
    const count = Number(skillPendingCtx(pending, KUIZHU).sunliang_jie_kuizhu_count ?? 0)
    state.pendingResponseQueue.shift()
    if (!general.alive || count <= 0) return
    const action = String(data.action ?? '')
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    if (action === 'draw') {
        askChooseTarget(state, general, `${KUIZHU}_draw`, '溃诛',
            `令一名角色摸${count}张牌`, cands, { sunliang_jie_kuizhu_count: count })
        return
    }
    if (action !== 'damage') return
    general.kuizhuRemaining = Math.min(count, cands.length)
    general.kuizhuHitIndices = []
    if ((general.kuizhuRemaining ?? 0) <= 0) return
    askChooseTarget(state, general, `${KUIZHU}_damage`, '溃诛',
        `对一名角色造成1点伤害（还可以选择 ${general.kuizhuRemaining} 名）`, cands,
        { sunliang_jie_kuizhu_count: count })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${KUIZHU}_draw`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, KUIZHU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    const count = Number(ctx.sunliang_jie_kuizhu_count ?? 0)
    const drawn = drawForGeneral(state, target, count)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【溃诛】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${KUIZHU}_damage`, ((state, general, pending, data) => {
    // 文本是「至多等量名角色」：选够前允许放弃剩余次数（AI 不愿波及队友时也走这里）
    if ((data as { action?: string }).action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const ctx = skillPendingCtx(pending, KUIZHU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    general.kuizhuRemaining = Math.max(0, (general.kuizhuRemaining ?? 0) - 1)
    general.kuizhuHitIndices = [...(general.kuizhuHitIndices ?? []), idx]
    addLog(state, `【${getGeneralName(general)}】【溃诛】对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, general, target, 1)
    if (!general.alive || (general.kuizhuRemaining ?? 0) <= 0) return
    // 「至多等量名角色各造成 1 点」：已经点过的角色不再进候选，避免同一人被连点
    const hit = general.kuizhuHitIndices ?? []
    const rest = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && !hit.includes(i)).map(({ i }) => i)
    if (rest.length === 0) return
    askChooseTarget(state, general, `${KUIZHU}_damage`, '溃诛',
        `对一名角色造成1点伤害（还可以选择 ${general.kuizhuRemaining} 名）`, rest,
        { sunliang_jie_kuizhu_count: general.kuizhuRemaining })
}) as ResponseHandler)

// ── 掣政 ────────────────────────────────────────────────────

/** 已为哪张牌付过①的代价（会盟 / 集智等重入不重复扣） */
const cezhengCharged = new WeakSet<Card>()

/**
 * ①使用牌时：只要有目标按其攻击范围够不到你，就弃置一张牌。
 * 由 `card-play.ts` 的 `dispatchCardUse` 调用。
 */
export function maybeCezhengUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general.alive || !hasSkill(general, CHEZHENG)) return
    if (targets.length === 0 || cezhengCharged.has(card)) return
    const hit = targets.some((t) => t.alive && t !== general
        && !getAttackRange(t, general, state.generals).inRange)
    if (!hit) return
    cezhengCharged.add(card)
    const ids = ownCardIds(general)
    if (ids.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【掣政】没有牌可弃置`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【掣政】对攻击范围内不含自己的角色使用${cardFullName(card)}，须弃置一张牌`)
    askPickCard(state, general, `${CHEZHENG}_discard`, '掣政',
        '锁定技：对攻击范围内不包含你的角色使用牌，弃置一张牌', {
            count: 1,
            mode: 'discard',
            candidateCardIds: ids,
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${CHEZHENG}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHEZHENG)
    const cands = ctx.candidateCardIds ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    state.pendingResponseQueue.shift()
    const id = picked[0]
    if (!id) return
    const card = ownCardIds(general).includes(id) ? id : undefined
    if (!card) return
    discardOwnCard(state, general, id)
    addLog(state, `【${getGeneralName(general)}】【掣政】弃置一张牌`)
}) as ResponseHandler)

/** ②非实体牌造成伤害后：弃置受伤角色一张牌 */
registerDamageAftershock('afterDamageAliveTail', 15, (ctx) => {
    const { state, target, damageCardId, amount } = ctx
    if (!target.alive || amount <= 0) return
    const isPhysical = (() => {
        if (!damageCardId) return false
        const card = findCardAnywhere(state, damageCardId)
        return !!card && !card.virtual
    })()
    if (isPhysical) return
    const owners = state.generals.filter((g) => g.alive && hasSkill(g, CHEZHENG))
    if (owners.length === 0) return
    const victimCards = ownCardIds(target)
    if (victimCards.length === 0) return
    const victimIdx = state.generals.indexOf(target)
    for (const owner of owners) {
        addLog(state, `【${getGeneralName(owner)}】【掣政】非实体牌伤害，弃置【${getGeneralName(target)}】一张牌`)
        askPickCard(state, owner, `${CHEZHENG}_victim`, '掣政',
            `弃置【${getGeneralName(target)}】的一张牌`, {
                count: 1,
                mode: 'discard',
                immediate: true,
                candidateCardIds: victimCards,
                extra: { sunliang_jie_chezheng_target: victimIdx },
            })
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${CHEZHENG}_victim`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHEZHENG)
    const idx = Number(ctx.sunliang_jie_chezheng_target ?? -1)
    const victim = state.generals[idx]
    const cands = ctx.candidateCardIds ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    state.pendingResponseQueue.shift()
    const id = picked[0]
    if (!victim?.alive || !id) return
    discardOwnCard(state, victim, id)
    addLog(state, `【${getGeneralName(general)}】【掣政】弃置【${getGeneralName(victim)}】一张牌`)
}) as ResponseHandler)

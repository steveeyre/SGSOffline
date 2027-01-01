import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：势魏延。4 体力 · 蜀。
 *
 * 壮誓：出牌阶段开始时，可执行任意项——
 *   ①弃任意张手牌 → 本阶段使用的前等量张牌无距离限制且不可被响应；
 *   ②失去任意点体力 → 本阶段使用的前等量张牌不计入次数。
 *   两个额度分别记在 `zhuangshiNoRange` / `zhuangshiNoLimit`，每用一张牌各扣 1（`consumeZhuangshiForCard`）。
 *   ①的牌数用 `SKILL_PICK_CARD` 的 `minCount..count` 区间接（UI 已支持非 exactCount 的多选）。
 *
 * 饮战：锁定技。用【杀】造成伤害时：
 *   自己体力 ≤ 目标 → 伤害 +1（`yinzhanDamageBonus`，在 `damage.ts` 的加伤段调用）；
 *   自己牌数 ≤ 目标 → 此【杀】结算结束后弃置其一张牌，然后「乘势」：回复 1 点体力并获得该牌。
 *   「结算结束后」用一条挂在队列上的 `SKILL_PICK_CARD` 表示——牌堆/手牌不再变动，只差一次选牌，
 *   队列语义本身就是「当前结算之后再处理」。
 *
 * 孤厉：锁定技。杀死一名角色 → 获得「狂骨」；进入濒死状态 → 获得「困奋」；
 *   前者失去「孤厉」，后者失去「孤厉」与「壮誓」。
 */
import {
    Card,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { getGeneralName } from '../generals'
import { addLog } from '../game-state'
import { indexOfGeneral } from './base'
import { loseHp } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { registerDeathKillerRewardHook, registerDyingStartHook } from './dying-hooks'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'

export const ZHUANGSHI = 'weiyan_shi_zhuangshi'
export const YINZHAN = 'weiyan_shi_yinzhan'
export const GULI = 'weiyan_shi_guli'

const ASK_DISCARD = 'weiyan_shi_zhuangshi_discard'
const ASK_CARDS = 'weiyan_shi_zhuangshi_cards'
const ASK_HP = 'weiyan_shi_zhuangshi_hp'
const ASK_YINZHAN_DISCARD = 'weiyan_shi_yinzhan_discard'

/** 牌数（手牌 + 装备） */
function cardCount(g: GeneralInstance): number {
    return g.hand.length + Object.values(g.equip ?? {}).filter(c => !!c).length
}

/** ①的额度是否还有（无距离限制 / 不可被响应） */
export function zhuangshiNoRangeActive(g: GeneralInstance): boolean {
    return (g.zhuangshiNoRange ?? 0) > 0
}

/** ②的额度是否还有（不计入次数） */
export function zhuangshiNoLimitActive(g: GeneralInstance): boolean {
    return (g.zhuangshiNoLimit ?? 0) > 0
}

/**
 * 用掉一份「壮誓」额度：按①的余额决定这张牌能否被响应，两个额度各扣 1。
 * 由 `card-play.ts` 在牌真正成交（脱离手牌）时调用。
 */
export function consumeZhuangshiForCard(state: GameState, general: GeneralInstance, card: Card): void {
    if (!general.zhuangshiNoRange && !general.zhuangshiNoLimit) return
    if (zhuangshiNoRangeActive(general)) {
        general.zhuangshiNoRange = (general.zhuangshiNoRange ?? 0) - 1
        card.unavoidable = true
        addLog(state, `【${getGeneralName(general)}】【壮誓】此牌无距离限制且不可被响应（剩余${general.zhuangshiNoRange}张）`)
    }
    if (zhuangshiNoLimitActive(general)) {
        general.zhuangshiNoLimit = (general.zhuangshiNoLimit ?? 0) - 1
        addLog(state, `【${getGeneralName(general)}】【壮誓】此牌不计入次数（剩余${general.zhuangshiNoLimit}张）`)
    }
}

/** 庄誓①的询问（出牌阶段开始时由 `beginActionPhase` 调用） */
export function maybeWeiyanZhuangshi(state: GameState, general: GeneralInstance): void {
    const has = (general.acquiredSkills ?? []).includes(ZHUANGSHI)
        || general.generalId === 'weiyan_shi'
    if (!has) return
    if ((general.lostSkills ?? []).includes(ZHUANGSHI)) return
    const def = general.generalId === 'weiyan_shi'
    if (!def) return
    // 每阶段只问一次：同一阶段重复调用直接跳过
    if (general.zhuangshiPhaseKey === state.turnSerial) return
    general.zhuangshiPhaseKey = state.turnSerial
    if (general.hand.length === 0 && general.hp <= 1) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_DISCARD, skillName: '壮誓',
            description: '弃任意张手牌，本阶段使用的前等量张牌无距离限制且不可被响应',
            options: [
                { action: 'execute', label: '弃牌（无距离且不可响应）' },
                { action: 'decline', label: '放弃' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【壮誓】`)
}

export function handleZhuangshiAsk(
    state: GameState,
    general: GeneralInstance,
    pending: { context?: Record<string, unknown> },
    data: { action?: string },
): { error: string } | void {
    const ctx = skillPendingCtx(pending, ZHUANGSHI)
    const action = String(data.action ?? '')
    const step = String(ctx.skillId ?? '')
    if (step === ASK_DISCARD) {
        state.pendingResponseQueue.shift()
        if (action !== 'execute') {
            // 放弃①直接进②
            return askZhuangshiHp(state, general)
        }
        if (general.hand.length === 0) return askZhuangshiHp(state, general)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_CARDS, skillName: '壮誓',
                description: '弃置任意张手牌（本阶段前等量张牌无距离限制且不可被响应）',
                count: general.hand.length,
                // 描述是「弃置任意张手牌」：任意张 = 至少 0 张，可以一张都不弃
                minCount: 0,
                exactCount: false,
                allowEquip: false,
                mandatory: false,
                candidateCardIds: general.hand.map(c => c.id),
            },
        })
        return
    }
    if (step === ASK_CARDS) {
        const rawIds: string[] = [...new Set<string>(
            ((data as any).cardIds as string[] | undefined) ?? ((data as any).cardId ? [(data as any).cardId as string] : []),
        )]
        if (rawIds.some((id: string) => !general.hand.some(c => c.id === id))) {
            return { error: '手牌中没有指定的牌' }
        }
        const ids = action === 'decline' ? [] : rawIds
        state.pendingResponseQueue.shift()
        const discarded: Card[] = []
        for (const id of ids) {
            const i = general.hand.findIndex(c => c.id === id)
            if (i >= 0) discarded.push(...general.hand.splice(i, 1))
        }
        enterDiscardPile(state, ...discarded)
        general.zhuangshiNoRange = discarded.length
        addLog(state, `【${getGeneralName(general)}】【壮誓】弃置${discarded.length}张手牌，本阶段前${discarded.length}张牌无距离限制且不可被响应`)
        return askZhuangshiHp(state, general)
    }
    if (step === ASK_HP) {
        const n = Math.max(0, Number(String(action).replace(/^lose/, '')) || 0)
        if (n > general.hp) return { error: '失去的体力不能超过当前体力值' }
        state.pendingResponseQueue.shift()
        if (n <= 0) {
            addLog(state, `【${getGeneralName(general)}】【壮誓】不失去体力`)
            return
        }
        general.zhuangshiNoLimit = n
        addLog(state, `【${getGeneralName(general)}】【壮誓】失去${n}点体力，本阶段前${n}张牌不计入次数`)
        loseHp(state, general, n)
        return
    }
    state.pendingResponseQueue.shift()
}

function askZhuangshiHp(state: GameState, general: GeneralInstance): void {
    if (general.hp <= 0) return
    const options = [] as Array<{ action: string; label: string; amount?: number }>
    for (let n = 1; n <= general.hp; n++) options.push({ action: `lose${n}`, amount: n, label: `失去${n}点体力` })
    options.push({ action: 'lose0', amount: 0, label: '放弃' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_HP, skillName: '壮誓',
            description: '失去任意点体力，本阶段使用的前等量张牌不计入次数',
            options,
        },
    })
}

/** 饮战：这张【杀】的加伤与后续弃牌判定 */
export function yinzhanDamageBonus(
    attacker: GeneralInstance | null | undefined,
    target: GeneralInstance,
    damageCardId: string | undefined,
): { bonus: number; triggerDiscard: boolean; chenshi: boolean } {
    if (!attacker || !damageCardId) return { bonus: 0, triggerDiscard: false, chenshi: false }
    if (attacker.yinzhanCardId !== damageCardId) return { bonus: 0, triggerDiscard: false, chenshi: false }
    const hpLte = attacker.hp <= target.hp
    const cardsLte = cardCount(attacker) <= cardCount(target)
    // 「乘势」要求两个条件同时成立：体力不大于其 且 牌数不大于其。只有牌数成立时，
    // 弃牌照做（弃了就只是弃），不再回复体力、也不获得那张牌。
    return { bonus: hpLte ? 1 : 0, triggerDiscard: cardsLte, chenshi: hpLte && cardsLte }
}

/** 饮战的弃牌询问：由势魏延从目标区域内挑一张 */
export function pushYinzhanDiscard(
    state: GameState,
    attacker: GeneralInstance,
    target: GeneralInstance,
    chenshi = false,
): void {
    const ids = [
        ...target.hand.map(c => c.id),
        ...Object.values(target.equip ?? {}).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (ids.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: ASK_YINZHAN_DISCARD, skillName: '饮战',
            description: `弃置【${getGeneralName(target)}】的一张牌`,
            count: 1,
            exactCount: true,
            allowEquip: true,
            mandatory: true,
            candidateCardIds: ids,
            weiyan_shi_yinzhan_targetIndex: indexOfGeneral(state, target),
            weiyan_shi_yinzhan_chenshi: chenshi,
        },
    })
}

export function handleYinzhanDiscard(
    state: GameState,
    general: GeneralInstance,
    pending: { context?: Record<string, unknown> },
    data: { cardIds?: string[]; cardId?: string },
): { error: string } | void {
    const ctx = skillPendingCtx(pending, YINZHAN)
    const target = state.generals[ctx.weiyan_shi_yinzhan_targetIndex ?? -1]
    const availableCards = target
        ? target.hand.length + Object.values(target.equip ?? {}).filter((c) => !!c).length
        : 0
    // 目标在「结算结束后」之前已阵亡（或区域被清空）：没有牌可弃，安静跳过询问。
    // 生成询问时目标还有牌，但伤害结算后可能阵亡/被移走，不能把 stale 询问当成需要选牌。
    if (!target || availableCards === 0) {
        state.pendingResponseQueue.shift()
        return
    }
    const id = (data.cardIds ?? (data.cardId ? [data.cardId] : []))[0]
    if (!id) return { error: '需要选择一张牌' }
    state.pendingResponseQueue.shift()
    let card: Card | undefined
    const hi = target.hand.findIndex(c => c.id === id)
    if (hi >= 0) card = target.hand.splice(hi, 1)[0]
    if (!card) {
        for (const slot of Object.keys(target.equip ?? {}) as (keyof typeof target.equip)[]) {
            if (target.equip[slot]?.id === id) {
                card = target.equip[slot] as Card
                target.equip[slot] = undefined as any
            }
        }
    }
    if (!card) return { error: '找不到该牌' }
    addLog(state, `【${getGeneralName(general)}】【饮战】弃置【${getGeneralName(target)}】的一张牌`)
    // 「乘势」：只有「体力不大于其」与「牌数不大于其」两条同时成立才触发，回复 1 点体力并获得此牌
    if (!ctx.weiyan_shi_yinzhan_chenshi) return
    if (general.hp < general.maxHp) {
        general.hp += 1
        addLog(state, `【${getGeneralName(general)}】【乘势】回复1点体力`)
    }
    const gained: Card = { ...card }
    general.hand.push(gained)
    addLog(state, `【${getGeneralName(general)}】【乘势】获得【${getGeneralName(target)}】被弃置的牌`)
}

/** 孤厉：杀死角色 / 进入濒死 */
export function maybeWeiyanGuli(state: GameState, general: GeneralInstance | null | undefined, from: 'kill' | 'dying'): void {
    if (!general || !general.alive) return
    const has = general.generalId === 'weiyan_shi'
        || (general.acquiredSkills ?? []).includes(GULI)
    if (!has) return
    if ((general.lostSkills ?? []).includes(GULI)) return
    const gain = from === 'kill' ? 'kuanggu' : 'kunfen'
    if (!(general.acquiredSkills ?? []).includes(gain)) {
        general.acquiredSkills = [...(general.acquiredSkills ?? []), gain]
    }
    general.lostSkills = [...(general.lostSkills ?? []), GULI]
    if (from === 'dying') {
        if (!(general.lostSkills ?? []).includes(ZHUANGSHI)) {
            general.lostSkills = [...(general.lostSkills ?? []), ZHUANGSHI]
        }
    }
    addLog(state, `【${getGeneralName(general)}】【孤厉】获得【${from === 'kill' ? '狂骨' : '困奋'}】`
        + `，失去【孤厉】${from === 'dying' ? '与【壮誓】' : ''}`)
}
// ── 响应注册 ────────────────────────────────────────────────
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_DISCARD, ((state, general, pending, data) => {
    return handleZhuangshiAsk(state, general, pending as any, { action: data.action as string | undefined })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HP, ((state, general, pending, data) => {
    return handleZhuangshiAsk(state, general, pending as any, { action: data.action as string | undefined })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_CARDS, ((state, general, pending, data) => {
    return handleZhuangshiAsk(state, general, pending as any, data as any)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YINZHAN_DISCARD, ((state, general, pending, data) => {
    return handleYinzhanDiscard(state, general, pending as any, data as any)
}) as ResponseHandler)

// ── 引擎挂载点（本包自登记，核心结算不再直连本文件的函数）──────────
// 饮战：加伤在伤害钩子里做，弃牌询问也在这里入队（与原先内联位置等价：加伤段末尾）
registerDamageHook((state, attacker, target, amount, info) => {
    if (amount <= 0 || !attacker || !info?.cardId) return amount
    const yz = yinzhanDamageBonus(attacker, target, info.cardId)
    if (yz.bonus > 0) {
        amount += yz.bonus
        addLog(state, `【${getGeneralName(attacker)}】【饮战】此伤害+${yz.bonus}`)
    }
    if (yz.triggerDiscard) {
        attacker.yinzhanCardId = undefined
        pushYinzhanDiscard(state, attacker, target, yz.chenshi)
    }
    return amount
})

// 孤厉①：进入濒死状态 → 获得【困奋】，失去【孤厉】与【壮誓】（位置：龙烬之后、陈情之前）
registerDyingStartHook(500, (state, target) => {
    maybeWeiyanGuli(state, target, 'dying')
    return false
})

// 孤厉②：杀死一名角色 → 获得【狂骨】，失去【孤厉】（位置：仇决之后、行殇之前）
registerDeathKillerRewardHook(900, (state, _dead, killer) => {
    maybeWeiyanGuli(state, killer, 'kill')
})
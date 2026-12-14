/**
 * 技能实现：糜芳 · 火厄 / 贪惰（乱斗池新增）。
 *
 * 火厄：结束阶段，视为对至多四名其他角色使用一张【火攻】。
 *   逐个目标走一遍【火攻】的「展示一张手牌」；糜芳手里有同花色的牌就必须弃一张造成 1 点火焰伤害，
 *   并取消剩余目标；没有同花色牌则当前目标观看糜芳的手牌，继续下一个目标。
 *   被展示的牌离开原主人手牌进入「展示区」，最后由糜芳逐张分配；这些牌点数之和小于 13 时糜芳失去 1 点体力。
 *
 * 贪惰：锁定技，需要弃牌的弃牌阶段改为摸牌阶段（摸牌阶段的基础张数 2）。
 *   挂点在 turn-discard-phase 的 enterDiscardPhase，不通过询问。
 *
 * 依赖方向：只用状态位与询问，不 import index.ts（伤害 / 续接 / 失去体力由 index.ts 注入）。
 */
import { Card, GameState, GeneralInstance, ResponseType, type IntentRespond, type PendingResponse } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral, lowValueCard } from './base'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'

export interface MifangDeps {
    /** 火焰伤害（走完整伤害结算：铁索 / 藤甲 / 防具） */
    dealDamage: (state: GameState, attacker: GeneralInstance | null, target: GeneralInstance, amount: number,
        cardId?: string, opts?: Record<string, unknown>) => void
    /** 失去体力（火厄的结算代价） */
    loseHp: (state: GameState, general: GeneralInstance, amount: number) => void
    /** 结束阶段续接：走完询问链后推进回合 */
    advanceTurnGuarded: (state: GameState) => void
}

let deps: MifangDeps

export function initMifangSkills(d: MifangDeps): void {
    deps = d
}

/** 火厄里展示区的牌点数之和小于这个数，糜芳失去 1 点体力 */
const HUOE_PIP_THRESHOLD = 13

// ═════════════════════════════════════════════════════════════
// 火厄
// ═════════════════════════════════════════════════════════════

/** 结束阶段：询问是否发动火厄（有至少一名有手牌的其他角色时） */
export function maybeMifangHuoeEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'mifang_huoe')) return false
    if (general.huoeTurn === state.turnSerial) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    general.huoeTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'mifang_huoe', skillName: '火厄',
            description: '选择至多四名有手牌的其他角色，依次视为对其使用【火攻】',
            candidateIndices: candidates, multi: true, maxPicks: 4, endPhaseSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【火厄】`)
    return true
}

/** 询问链走完后接回结束阶段 */
function resumeEndPhase(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    deps.advanceTurnGuarded(state)
}

/** 选完目标：开始逐个结算展示 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'mifang_huoe', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】放弃发动【火厄】`)
        resumeEndPhase(state)
        return
    }
    const picked = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k && candidates.includes(i))
    if (picked.length === 0) return { error: '请选择至少一名有手牌的其他角色' }
    state.pendingResponseQueue.shift()
    huoeShowStep(state, general, picked, 0, [])
})

/**
 * 逐个目标展示一张手牌。展示后的牌离开原主人手牌放进展示区（由糜芳最后分配）。
 * 糜芳有同花色手牌就必须弃一张造成伤害并取消剩余目标——「须造成伤害」所以不问是否发动。
 */
function huoeShowStep(
    state: GameState,
    owner: GeneralInstance,
    targets: number[],
    cursor: number,
    pool: Card[],
): void {
    if (!owner.alive || cursor >= targets.length) {
        huoeDistribute(state, owner, pool, pool.reduce((n, c) => n + (c.value ?? 0), 0))
        return
    }
    const target = state.generals[targets[cursor]]
    if (!target?.alive || target.hand.length === 0) {
        huoeShowStep(state, owner, targets, cursor + 1, pool)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: targets[cursor],
        context: {
            skillId: 'mifang_huoe_show', skillName: '火厄',
            description: '展示一张手牌（【火厄】视为对其使用【火攻】）',
            count: 1, mode: 'discard',
            candidateCardIds: target.hand.map(c => c.id),
            mifang_huoe_ownerIndex: indexOfGeneral(state, owner),
            mifang_huoe_targets: targets, mifang_huoe_cursor: cursor, mifang_huoe_pool: pool,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'mifang_huoe_show', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = (ctx.mifang_huoe_ownerIndex as number) ?? -1
    const owner = state.generals[ownerIdx]
    const targets = (ctx.mifang_huoe_targets as number[] | undefined) ?? []
    const cursor = (ctx.mifang_huoe_cursor as number) ?? 0
    const pool = ((ctx.mifang_huoe_pool as Card[] | undefined) ?? []).slice()
    state.pendingResponseQueue.shift()
    if (!owner?.alive) {
        // 糜芳已阵亡：展示区直接进弃牌堆
        if (pool.length > 0) state.discard.push(...pool)
        resumeEndPhase(state)
        return
    }
    const id = (data.cardIds ?? [])[0]
    const card = (id ? general.hand.find(c => c.id === id) : undefined) ?? general.hand[0]
    if (card) {
        general.hand.splice(general.hand.indexOf(card), 1)
        general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), card.id])]
        pool.push(card)
        addLog(state, `【${getGeneralName(general)}】展示了${cardFullName(card)}（【火厄】）`)
    }
    // 糜芳手里有同花色的牌 → 必须弃一张，造成 1 点火焰伤害并取消剩余目标
    if (card) {
        // 弃哪张同花色的牌由糜芳自己挑
        const pushed = pushPickOwnCardAsk(state, owner, {
            skillId: 'mifang_huoe_discard',
            skillName: '火厄',
            description: `【火厄】：选择一张与${cardFullName(card)}同花色的手牌弃置`,
            allowEquip: false,
            filter: (c) => c.suit === card.suit,
            extraContext: {
                mifang_huoe_pool: pool,
                mifang_huoe_targetIndex: indexOfGeneral(state, general),
            },
        })
        if (pushed) {
            addLog(state, `【${getGeneralName(owner)}】【火厄】选择一张同花色手牌弃置`)
            return
        }
    }
    const sameSuit = card
        ? lowValueCard(owner, (c) => c.suit === card.suit)
        : undefined
    if (card && sameSuit) {
        const idx = owner.hand.indexOf(sameSuit)
        owner.hand.splice(idx, 1)
        state.discard.push(sameSuit)
        addLog(state, `【${getGeneralName(owner)}】【火厄】弃置${cardFullName(sameSuit)}，取消剩余目标`)
        deps.dealDamage(state, owner, general, 1, undefined, { nature: 'fire' })
        huoeDistribute(state, owner, pool, pool.reduce((n, c) => n + (c.value ?? 0), 0))
        return
    }
    // 没有同花色牌：当前目标观看糜芳的手牌，继续下一个目标
    addLog(state, `【${getGeneralName(owner)}】没有${card ? `与${cardFullName(card)}同花色` : '同花色'}的手牌，`
        + `【${getGeneralName(general)}】观看其手牌`)
    huoeShowStep(state, owner, targets, cursor + 1, pool)
})

/** 分配展示区的牌：逐张选一名角色收下；全部分完后按点数之和结算体力 */
function huoeDistribute(state: GameState, owner: GeneralInstance, pool: Card[], pips: number): void {
    if (pool.length === 0) {
        if (pips > 0 && pips < HUOE_PIP_THRESHOLD && owner.alive) {
            addLog(state, `【${getGeneralName(owner)}】【火厄】展示牌点数之和为${pips}（小于${HUOE_PIP_THRESHOLD}），失去1点体力`)
            deps.loseHp(state, owner, 1)
        }
        resumeEndPhase(state)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'mifang_huoe_give', skillName: '火厄',
            description: `分配展示的${cardFullName(pool[0])}：选择一名角色收下`,
            candidateIndices: state.generals.map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive).map(({ idx }) => idx),
            mifang_huoe_ownerIndex: indexOfGeneral(state, owner),
            mifang_huoe_pool: pool, mifang_huoe_pips: pips,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'mifang_huoe_give', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const pool = ((ctx.mifang_huoe_pool as Card[] | undefined) ?? []).slice()
    const pips = (ctx.mifang_huoe_pips as number) ?? 0
    state.pendingResponseQueue.shift()
    if (pool.length === 0) {
        resumeEndPhase(state)
        return
    }
    const pickIdx = data.targetIndex as number | undefined
    // 放弃或目标非法时：这张牌留在糜芳手里（等同分配给自己）
    const recipient = (pickIdx !== undefined && state.generals[pickIdx]?.alive)
        ? state.generals[pickIdx]
        : (general.alive ? general : undefined)
    const card = pool.shift()!
    if (recipient) {
        recipient.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【火厄】将${cardFullName(card)}交给【${getGeneralName(recipient)}】`)
    } else {
        state.discard.push(card)
    }
    huoeDistribute(state, general, pool, pips)
})

// ═════════════════════════════════════════════════════════════
// 贪惰
// ═════════════════════════════════════════════════════════════

/**
 * 贪惰：需要弃牌的弃牌阶段改为摸牌阶段。
 * 由 turn-discard-phase 的 enterDiscardPhase 调用；返回 true 表示已接手（弃牌阶段不再进行）。
 */
export function tryMifangTanduo(state: GameState, general: GeneralInstance,
    handLimit: number, drawTwo: () => Card[]): boolean {
    if (!general.alive || !hasSkill(general, 'mifang_tanduo')) return false
    if (general.hand.length <= handLimit) return false
    const drawn = drawTwo()
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【贪惰】需要弃牌的弃牌阶段改为摸牌阶段，摸${drawn.length}张牌`)
    return true
}

// 火厄的「弃一张同花色的手牌」落地：牌由糜芳自己点，随后照原流程结算伤害与分配
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'mifang_huoe_discard', ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    const ctx = (pending.context ?? {}) as Record<string, any>
    state.pendingResponseQueue.shift()
    const at = general.hand.findIndex((c) => c.id === picked.ids[0])
    if (at < 0) return { error: '手牌中没有此牌' }
    const [cost] = general.hand.splice(at, 1)
    state.discard.push(cost)
    addLog(state, `【${getGeneralName(general)}】【火厄】弃置${cardFullName(cost)}，取消剩余目标`)
    const victim = state.generals[(ctx.mifang_huoe_targetIndex as number) ?? -1]
    const pool = ((ctx.mifang_huoe_pool as Card[] | undefined) ?? [])
    if (victim?.alive) deps.dealDamage(state, general, victim, 1, undefined, { nature: 'fire' })
    huoeDistribute(state, general, pool, pool.reduce((n, c) => n + (c.value ?? 0), 0))
}) as ResponseHandler)

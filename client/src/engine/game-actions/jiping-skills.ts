/**
 * 吉平（3 体力 / 群）：酖毒 + 指誓。
 *
 * 酖毒（锁定技）：其他角色的出牌阶段，其使用锦囊牌结算结束后，其于摸牌阶段外获得的锦囊牌
 * 均视为【毒】直至进入弃牌堆。
 *   - 「摸牌阶段外获得」：获得牌钩子（respond-batch 的手牌增量基线）里给锦囊牌打
 *     `jipingGainedOutsideDraw`；摸牌阶段内获得的不打标。
 *   - 「使用锦囊牌结算结束后」：card-used-hooks 的用牌结束通知里，若场上有其他存活的
 *     吉平，且当前正处在使用者的出牌阶段，就把其带标锦囊牌改写为【毒】（记下原牌名），
 *     进入弃牌堆时由牌区同步钩子恢复原牌名。
 * 指誓：回合结束时，若本回合剩余可使用【杀】次数为 0，可摸牌至手牌上限并获得一个“指”
 * （出牌阶段使用【杀】次数上限 +X，X 为“指”数）；若不为 0，摸剩余次数张牌。
 *   - 杀次数上限的 +X 写在 base.ts 的 slashQuotaThisTurn 里（读 zhishiMarks）。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { hasSkill, indexOfGeneral, slashQuota } from './base'
import { askSkill } from './damage'
import { registerCardUsedHook } from './card-used-hooks'
import { registerCardGainHook } from './card-gain-hooks'
import { registerCardStateSyncHook } from './card-state-sync-hooks'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'

export const JIBEN_DANDU = 'jiping_dandu'
export const JIBEN_ZHISHI = 'jiping_zhishi'

// ─────────────────────────────────────────────────────────────
// 酖毒：摸牌阶段外获得的锦囊牌打标；用锦囊结算结束后视为【毒】；进弃牌堆恢复
// ─────────────────────────────────────────────────────────────

registerCardGainHook((state: GameState, receiver: GeneralInstance, addedCardIds: string[]) => {
    if (addedCardIds.length === 0) return
    if (state.turnPhase === TurnPhase.DRAW) return
    for (const id of addedCardIds) {
        const card = receiver.hand.find(c => c.id === id)
        if (!card) continue
        if (card.category !== CardCategory.TRICK) continue
        if (card.name === BasicCardName.POISON) continue
        card.jipingGainedOutsideDraw = true
    }
})

registerCardUsedHook((state: GameState, user: GeneralInstance, card: Card) => {
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (card.category !== CardCategory.TRICK) return
    if (state.generals[state.activeGeneralIndex] !== user) return
    if (!user.alive) return
    const jiping = state.generals.find(g => g.alive && g !== user && hasSkill(g, JIBEN_DANDU))
    if (!jiping) return
    const converted: Card[] = []
    const allCards: Card[] = [
        ...user.hand,
        ...Object.values(user.equip).filter((c): c is Card => !!c),
    ]
    for (const c of allCards) {
        if (c.category !== CardCategory.TRICK) continue
        if (!c.jipingGainedOutsideDraw) continue
        if (c.jipingDanduOriginalName) continue
        if (c.name === BasicCardName.POISON) continue
        converted.push(c)
    }
    if (converted.length === 0) return
    for (const c of converted) {
        c.jipingDanduOriginalName = c.name as Card['name']
        c.name = BasicCardName.POISON
        c.category = CardCategory.BASIC
        c.trickType = undefined
    }
    addLog(state, `【${getGeneralName(jiping)}】【酖毒】${getGeneralName(user)}于摸牌阶段外获得的${converted.length}张锦囊牌视为【毒】直至进入弃牌堆`)
})

registerCardStateSyncHook((state: GameState) => {
    // 进入弃牌堆即恢复原牌名（“直至进入弃牌堆”）
    for (const card of state.discard) {
        if (!card.jipingDanduOriginalName) continue
        card.name = card.jipingDanduOriginalName
        card.category = CardCategory.TRICK
        card.jipingDanduOriginalName = undefined
        card.jipingGainedOutsideDraw = undefined
    }
    // 牌堆里不存在带标牌；若被放回牌堆（如置于牌堆顶）也清掉标记，避免离开弃牌堆后仍是【毒】
    for (const card of state.deck) {
        if (card.jipingDanduOriginalName) {
            card.name = card.jipingDanduOriginalName
            card.category = CardCategory.TRICK
            card.jipingDanduOriginalName = undefined
        }
    }
})

// ─────────────────────────────────────────────────────────────
// 指誓
// ─────────────────────────────────────────────────────────────

/** 回合结束时调用：结算指誓。只会在需要询问时入队一次 */
export function maybeJibenZhishiEnd(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, JIBEN_ZHISHI)) return
    // 开局技能规则：同一技能每回合至多发动五次；这里每人每回合只会结束一次，用回合序号防重
    if (state.pendingResponseQueue.some(p => {
        const ctx = (p.context ?? {}) as Record<string, unknown>
        return ctx.skillId === JIBEN_ZHISHI && ctx.jiping_zhishi_owner === indexOfGeneral(state, general)
    })) return
    askSkill(
        state,
        general,
        JIBEN_ZHISHI,
        '指誓',
        '回合结束时：剩余可使用【杀】次数为0则摸至手牌上限并获得一个“指”；否则摸剩余次数张牌',
        { jiping_zhishi_owner: indexOfGeneral(state, general) },
    )
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIBEN_ZHISHI, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const ownerIdx = Number(ctx.jiping_zhishi_owner ?? -1)
    const owner = state.generals[ownerIdx] ?? general
    if (!owner?.alive || !hasSkill(owner, JIBEN_ZHISHI)) return
    const action = String((data as { action?: string }).action ?? 'confirm')
    if (action === 'decline' || action === 'cancel') return
    const quota = slashQuota(state, owner)
    const used = state.attackUsedThisTurn ?? 0
    // 无次数限制（【诸葛连弩】/咆哮等，quota=999）时“剩余次数”无意义：按“不为 0”处理并封顶摸 5 张
    const remaining = quota >= 99 ? 5 : Math.max(0, quota - used)
    if (remaining === 0) {
        const limit = getHandLimit(owner, state.generals)
        const need = Math.max(0, limit - owner.hand.length)
        if (need > 0) {
            const drawn = drawCards(state, need)
            owner.hand.push(...drawn)
        }
        owner.zhishiMarks = (owner.zhishiMarks ?? 0) + 1
        addLog(state, `【${getGeneralName(owner)}】【指誓】本回合剩余可使用【杀】次数为0：摸牌至手牌上限（${owner.hand.length}张），获得一个“指”（共${owner.zhishiMarks}个）`)
    } else {
        const drawn = drawCards(state, remaining)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【指誓】本回合剩余可使用【杀】次数为${remaining}：摸${drawn.length}张牌`)
    }
}) as ResponseHandler)
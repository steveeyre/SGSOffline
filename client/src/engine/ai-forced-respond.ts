/**
 * 强制询问窗口的「合法强制应答」生成器（方案 A · AI 侧拒绝 decline）。
 *
 * 引擎在 `handleRespondImpl` 入口按 `ask-policy` 同一口径拒绝强制窗收到的 decline。
 * AI 侧对应两条防线：
 * 1. `aiRespond` 出口：算出的负载若是放弃且窗口强制 ⇒ 用本模块生成的合法强制应答替换；
 * 2. `finishRespond` 兜底：首个负载被拒时，强制窗不再改发 decline（会被再拒并触发强制跳过），
 *    而是改发这里的强制应答。
 *
 * 生成策略保持保守：只按引擎已经下发的上下文（`options` / `candidateCardIds` /
 * `candidateIndices` / `optionCardCounts` / `optionTargetCandidates`）选第一个合法项，
 * 不引入新的策略判断；判不出合法项时返回 null，由调用方走原来的兜底并留日志。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    GameState,
    PendingResponse,
    ResponseType,
} from 'sgsoffline-shared'
import { pendingCtx } from './pending-context'
import { isDeclineOption } from './ask-policy'

/** 交牌 / 被弃时的粗保留价值：数字越小越先交出。强制选牌只在「没有更好选择」时用 */
function cardKeepValue(card: Card): number {
    if (card.name === BasicCardName.PEACH) return 95
    if (card.name === BasicCardName.WINE) return 70
    if (card.name === BasicCardName.DODGE) return 60
    if (card.name === BasicCardName.ATTACK) return 45
    if (card.category === CardCategory.EQUIPMENT) return 50
    if (card.category === CardCategory.TRICK) return 40
    return 30
}

function ownCardPool(general: GameState['generals'][number] | undefined, allowEquip: boolean): Card[] {
    if (!general) return []
    const equips = allowEquip ? Object.values(general.equip ?? {}).filter((c): c is Card => !!c) : []
    return [...(general.hand ?? []), ...equips]
}

/** 从候选 id 与手牌/装备实体里挑出价值最低的 need 张（保持原对象顺序以便取回实体） */
function pickCheapest(ids: string[], pool: Card[], need: number): string[] {
    if (need <= 0) return []
    const byId = new Map(pool.map((c) => [c.id, c]))
    const ordered = ids
        .map((id, index) => ({ id, index, card: byId.get(id) }))
        .sort((a, b) => {
            const va = a.card ? cardKeepValue(a.card) : 35
            const vb = b.card ? cardKeepValue(b.card) : 35
            return va - vb || a.index - b.index
        })
    return ordered.slice(0, need).map((x) => x.id)
}

/** 给某个选项补齐它要求的牌 / 目标（`optionCardCounts` / `optionTargetCandidates`） */
function withOptionInputs(
    state: GameState,
    pending: PendingResponse,
    general: GameState['generals'][number] | undefined,
    action: string,
    payload: Record<string, unknown>,
): boolean {
    const ctx = pendingCtx(pending)
    const needCards = Number(ctx.optionCardCounts?.[action] ?? 0)
    if (needCards > 0) {
        const pool = ownCardPool(general, true)
        const ids = pickCheapest(pool.map((c) => c.id), pool, needCards)
        if (ids.length < needCards) return false
        payload.cardIds = ids
    }
    const targets = ctx.optionTargetCandidates?.[action]
    if (Array.isArray(targets) && targets.length > 0) {
        const alive = targets.filter((i) => !!state.generals[i]?.alive)
        const multi = !!ctx.optionTargetMulti?.[action]
        if (alive.length === 0) return false
        const minTargets = multi ? Math.max(1, Number(ctx.minTargets ?? 1)) : 1
        if (alive.length < minTargets) return false
        if (multi) payload.targetIndices = alive.slice(0, minTargets)
        else payload.targetIndex = alive[0]
    }
    return true
}

/**
 * 为强制窗生成一个引擎应当接受的应答负载；生成不了返回 null（调用方保留原兜底并留日志）。
 */
export function forcedRespondPayload(
    state: GameState,
    pending: PendingResponse,
): Record<string, unknown> | null {
    const ctx = pendingCtx(pending)
    const general = state.generals[pending.targetGeneralIndex]
    // ① 有选项表：取第一个未置灰、且不是放弃类的选项
    const options = Array.isArray(ctx.options) ? ctx.options : []
    if (options.length > 0) {
        const usable = options.find((o) => !o.disabled && !isDeclineOption(o))
            ?? options.find((o) => !o.disabled)
        if (!usable || isDeclineOption(usable)) return null
        const payload: Record<string, unknown> = { action: usable.action }
        if (!withOptionInputs(state, pending, general, usable.action, payload)) return null
        return payload
    }

    switch (pending.type) {
        case ResponseType.SKILL_PICK_CARD:
        case ResponseType.SKILL_GIVE_CARDS: {
            const allowEquip = ctx.allowEquip !== false
            const pool = ownCardPool(general, allowEquip)
            const stockCands = Array.isArray(ctx.candidateCardIds) ? ctx.candidateCardIds : []
            let ids = stockCands.length > 0 ? stockCands : pool.map((c) => c.id)
            if (pending.validCardIds?.length) {
                ids = ids.filter((id) => pending.validCardIds!.includes(id))
            }
            const need = Math.max(1, Number(ctx.minCount ?? ctx.count ?? 1))
            const picked = pickCheapest(ids, pool, need)
            return picked.length >= need ? { cardIds: picked } : null
        }
        case ResponseType.SKILL_CHOOSE_TARGET: {
            const cands = Array.isArray(ctx.candidateIndices) ? ctx.candidateIndices : []
            const alive = cands.filter((i) => !!state.generals[i]?.alive)
            if (alive.length === 0) return null
            if (ctx.multi) {
                const need = Math.max(1, Number(ctx.minTargets ?? 1))
                if (alive.length < need) return null
                return { targetIndices: alive.slice(0, need) }
            }
            return { targetIndex: alive[0] }
        }
        case ResponseType.JUDGE_INTERVENE: {
            // 缓释 pick 阶段（mandatory）：判定者从诸葛瑾的手牌 / 装备区里挑一张替换判定
            const ownerIdx = ctx.zhugejin_huanshi_ownerIndex
            const owner = typeof ownerIdx === 'number' ? state.generals[ownerIdx] : undefined
            const pool = ownCardPool(owner, true)
            if (pool.length === 0) return null
            const cheapest = pickCheapest(pool.map((c) => c.id), pool, 1)[0]
            return cheapest ? { cardId: cheapest } : null
        }
        case ResponseType.SKILL_ACTIVATE_CONFIRM:
            // 无选项表的确认窗（强制在场）：唯一合法动作就是确认发动
            return { action: 'confirm' }
        default:
            return null
    }
}

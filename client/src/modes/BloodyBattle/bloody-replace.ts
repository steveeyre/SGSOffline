import { enterDiscardPile } from '../../engine/game-actions/card-loss-hooks'
/**
 * 血战到底：阵亡替补的状态操作（不直接依赖濒死结算，避免循环引用）。
 * 规则口径：
 * - 阵亡无奖惩，冻结至多 5 张手牌，其余区域与标记全部弃置；
 * - 该方选手从备选池选 1 名新武将，手牌 >5 时再选保留的至多 5 张；
 * - 新武将不摸起始手牌，获得保留手牌，立即补跑「游戏开始时」技能；
 * - 「已行动」严格按座位记账：8 个座位各行动一次即为一轮；原座位本轮已行动过的话，
 *   替补上场的新武将本轮不能再行动（不为替补清除 actedSeats）。
 */
import {
    EquipSlot,
    Faction,
    GameMode,
    SeatRole,
    type GameState,
    type GeneralInstance,
} from 'sgsoffline-shared'
import { cardKeepValue, clearEquipSlot } from '../../engine/game-actions/base'
import { createGeneralInstance } from '../../engine/game-state'
import { applyLordSkillModeRule } from '../../engine/lord-skill-rules'
import { getGeneralById } from '../../engine/generals'

/** 旧武将身上随阵亡一并弃置的 Card[] 字段（手牌另行保留/弃置） */
const GENERAL_CARD_ARRAYS: readonly string[] = [
    'zhongyiCards', 'generalPile', 'jinjinCards', 'bifaCards', 'liangCards',
    'xianyingEndCards', 'erCards', 'tianqiCards', 'weisiExiled', 'zhangliangFang',
    'pojunCards', 'lingCards', 'xumouCards', 'mangCards', 'guanluJiyiCards',
    'wangrongJizhanCards', 'mashuMouChengceTop',
]

export function incrementBloodyDeath(state: GameState, side: Faction): number {
    const bb = state.bloodyBattle
    if (!bb) return 0
    bb.deaths[side] = (bb.deaths[side] ?? 0) + 1
    return bb.deaths[side]
}

/** 弃置阵亡者除手牌外的全部区域牌（手牌在替补留牌确认后统一弃置） */
export function clearBloodyNonHandCards(state: GameState, target: GeneralInstance): void {
    const discarded: typeof state.discard = []
    for (const slot of Object.values(EquipSlot)) {
        if (target.equip[slot]) {
            const lost = clearEquipSlot(state, target, slot)
            if (lost) discarded.push(lost)
        }
    }
    discarded.push(...target.judgeZone)
    target.judgeZone = []
    const loose = target as unknown as Record<string, unknown>
    for (const key of GENERAL_CARD_ARRAYS) {
        const val = loose[key]
        if (Array.isArray(val)) {
            for (const card of val) {
                if (card && typeof card === 'object' && 'id' in (card as object)) discarded.push(card as typeof state.discard[number])
            }
            loose[key] = []
        }
    }
    // 去重（同 id 的牌可能被多个视图字段同时引用）
    const seen = new Set<string>()
    for (const card of discarded) {
        if (!seen.has(card.id)) {
            seen.add(card.id)
            enterDiscardPile(state, card)
        }
    }
}

/** 清理按座位索引挂起、可能被新武将错误继承的运行时状态 */
function clearSeatRuntime(state: GameState, seat: number): void {
    if (state.pendingDamageTails?.length) {
        state.pendingDamageTails = state.pendingDamageTails.filter((t) => t.targetIndex !== seat)
    }
    if (state.fangquanFor === seat) state.fangquanFor = undefined
    if (state.tuiguExtraTurnIdx === seat) state.tuiguExtraTurnIdx = undefined
    if (state.kuangjianExtraTargetIdx === seat) state.kuangjianExtraTargetIdx = undefined
    // 已行动 / roundSeen 按座位而非武将实例记账：替补不清除，保证 8 个座位各行动一次才算一轮
}

/** 阵亡后（1–5 次）创建替补待选状态；返回是否成功（备选池为空返回 false） */
export function prepareBloodyReplacement(state: GameState, target: GeneralInstance): boolean {
    const bb = state.bloodyBattle
    if (!bb) return false
    const seat = state.generals.indexOf(target)
    if (seat < 0) return false
    const side = target.faction
    const candidates = [...(bb.reserves[side] ?? [])]
    if (candidates.length === 0) return false
    clearSeatRuntime(state, seat)
    bb.pendingReplace = {
        seatIndex: seat,
        side,
        candidates,
        handCardIds: target.hand.map((c) => c.id),
        stage: 'general',
    }
    return true
}

/** 手牌超过 5 张时，是否还需要进行「保留至多 5 张」选择 */
export function bloodyNeedsKeepChoice(state: GameState, handCount: number): boolean {
    return handCount > 5
}

/** 校验并提交保留手牌（从阵亡时冻结的至多 5 个 id 中选至多 5 张；允许全留/少留） */
export function validateBloodyKeepIds(state: GameState, cardIds: string[]): { error: string } | { keepIds: string[] } {
    const pending = state.bloodyBattle?.pendingReplace
    if (!pending || pending.stage !== 'hand') return { error: '当前不是保留手牌阶段' }
    if (pending.handCardIds.length <= 5) return { error: '手牌未超过 5 张，无需选择保留' }
    const ids = [...new Set(cardIds)]
    if (ids.length > 5) return { error: '至多保留 5 张手牌' }
    if (ids.some((id) => !pending.handCardIds.includes(id))) return { error: '只能保留阵亡时冻结的原有手牌' }
    return { keepIds: ids }
}

/**
 * 正式替换：创建全新武将实例、继承保留手牌、清空座位级运行时残留，
 * 补跑「游戏开始时」技能由调用方紧接调用 runBloodyStartOfGameSeat。
 */
export function finalizeBloodyReplacement(
    state: GameState,
    seat: number,
    generalId: string,
    keepIds: string[],
): { error: string } | { ok: true } {
    const bb = state.bloodyBattle
    const pending = bb?.pendingReplace
    const old = state.generals[seat]
    if (!bb || !pending || !old || pending.seatIndex !== seat) return { error: '没有待完成的替补' }
    if (!bb.reserves[pending.side].includes(generalId)) return { error: '选择的武将不在本方备选池中' }
    const def = getGeneralById(generalId)
    if (!def) return { error: '未找到武将定义' }
    const uniqueKeep = [...new Set(keepIds)]
    if (uniqueKeep.length > 5) return { error: '至多保留 5 张手牌' }
    if (uniqueKeep.some((id) => !pending.handCardIds.includes(id))) return { error: '只能保留阵亡时冻结的原有手牌' }

    const keepSet = new Set(uniqueKeep)
    const oldHand = [...old.hand]
    // 冻结的手牌按冻结顺序取；保留的牌直接从旧手牌移交给新武将
    const keepCards = pending.handCardIds
        .filter((id) => keepSet.has(id))
        .map((id) => oldHand.find((c) => c.id === id))
        .filter((c): c is (typeof oldHand)[number] => !!c)
    const discarded = oldHand.filter((c) => !keepSet.has(c.id))
    enterDiscardPile(state, ...discarded)

    const fresh = createGeneralInstance(def, old.playerId, old.faction, SeatRole.BLOODY_FIGHTER)
    applyLordSkillModeRule(fresh, GameMode.BLOODY_BATTLE)
    fresh.hand = keepCards
    state.generals[seat] = fresh

    bb.reserves[pending.side] = bb.reserves[pending.side].filter((id) => id !== generalId)
    bb.pendingReplace = undefined
    clearSeatRuntime(state, seat)
    return { ok: true }
}

/** 规则 AI 选择替补武将：存活期望与技能数优先，确定性排序 */
export function chooseBloodyAiReplacement(state: GameState, seat: number): string | undefined {
    const pending = state.bloodyBattle?.pendingReplace
    if (!pending || pending.seatIndex !== seat) return undefined
    const scored = pending.candidates
        .map((id) => getGeneralById(id))
        .filter((def): def is NonNullable<typeof def> => !!def)
        .map((def) => ({
            id: def.id,
            score: (def.startingHp ?? def.maxHp) * 10 + def.maxHp * 4 + def.skills.length * 3 + (def.startingArmor ?? 0) * 2,
        }))
        .sort((a, b) => b.score - a.score)
    return scored[0]?.id
}

/** 规则 AI 选择保留手牌：按 keepValue 从高到低保留至多 5 张 */
export function chooseBloodyAiKeepIds(state: GameState, seat: number): string[] {
    const pending = state.bloodyBattle?.pendingReplace
    const old = state.generals[seat]
    if (!pending || !old) return []
    const cards = pending.handCardIds
        .map((id) => old.hand.find((c) => c.id === id))
        .filter((c): c is (typeof old.hand)[number] => !!c)
        .sort((a, b) => cardKeepValue(b) - cardKeepValue(a))
    return cards.slice(0, Math.min(5, cards.length)).map((c) => c.id)
}
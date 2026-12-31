/** ai-respond 各块共用的两个本地判定（原 ai-respond-branches.ts 内联）。 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { keepValue } from '../ai-keep-context'
import { currentRound } from '../game-actions/base'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { isEnemy } from './deps'

/** 镇御（谋朱然）：本轮未用过同名牌，且场上还有未横置角色 */
export function zhenyuReady(state: GameState, g: GeneralInstance | undefined): boolean {
    if (!g?.alive || !knowsSkill(g, 'zhuran_mou_zhenyu')) return false
    if (g.zhenyuUsedName && g.zhenyuUsedRound === currentRound(state)) return false
    return state.generals.some(x => x.alive && !x.chained)
}

/**
 * 智盟（鲁肃-竞）：整手牌互换，目标手牌数不能超过自己+1。
 * 只和敌人换：对方的牌在我手上更值钱，我这一手交过去对他更不划算时，
 * 才既有换回好牌的收益，又能把废牌塞给敌人。
 */
export function zhimengTarget(
    state: GameState,
    playerId: string,
    selfIndex: number,
    candidates: number[],
): number | undefined {
    const self = state.generals[selfIndex]
    if (!self) return undefined
    const ownValue = self.hand.reduce((sum, c) => sum + keepValue(c, self), 0)
    let best: number | undefined
    let bestScore = 0
    for (const idx of candidates) {
        const g = state.generals[idx]
        if (!g?.alive || idx === selfIndex || !isEnemy(state, g, playerId)) continue
        const theirValueForMe = g.hand.reduce((sum, c) => sum + keepValue(c, self), 0)
        const theirOwnValue = g.hand.reduce((sum, c) => sum + keepValue(c, g), 0)
        const ourValueForThem = self.hand.reduce((sum, c) => sum + keepValue(c, g), 0)
        const score = (theirValueForMe - ownValue) + (theirOwnValue - ourValueForThem)
        if (score > bestScore) {
            bestScore = score
            best = idx
        }
    }
    return best
}

/**
 * 说盟拼点出牌评分（选牌层与确认层共用，口径必须一致）。
 *
 * 说盟赢 = 视为使用【无中生有】（净赚牌差）；没赢 = 被【过河拆桥】拆一张（亏牌差）。
 * 拼点牌不论输赢都先离开手牌，所以评分同时算「赢面」和「失牌成本」：
 * - 赢面项：点数越高越容易赢过对手手牌，沿用通用拼点口径 `点数 × 6`；
 * - 成本项：这张牌的保留价值（闪/桃/无懈/装备等）越高，亮出后输掉的代价越大，
 *   按 `keepValue × 0.8` 扣减。
 * 对手手牌未知时不做额外胜率估计（按牌堆平均点数处理）；已知明牌由确认层结合
 * knownHand 判断胜算，两边调用的是同一个评分函数。
 */
export function shuomengPindianScore(card: Card, self?: GeneralInstance): number {
    return card.value * 6 - keepValue(card, self) * 0.8
}

/** 从手牌里挑说盟拼点牌：评分最高；同分按点数、再按牌 id 兜底，结果确定。 */
export function pickShuomengPindianCard(
    hand: Card[],
    self?: GeneralInstance,
): Card | undefined {
    return [...hand].sort((a, b) =>
        shuomengPindianScore(b, self) - shuomengPindianScore(a, self)
        || b.value - a.value
        || a.id.localeCompare(b.id))[0]
}

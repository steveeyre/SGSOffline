/** ai-respond 各块共用的两个本地判定（原 ai-respond-branches.ts 内联）。 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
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

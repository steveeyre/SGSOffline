/**
 * 流转（刘巴）的判据（F-236 收敛）。
 *
 * 流转有三段，落点不同，但「谁是刘巴」「这张牌能不能对刘巴用」被三处重复：
 *  - 标记（`brawl16-skills.ts` 的 maybeLiubaLiuzhuanMark：摸牌阶段外获得牌时打 `liubaBlockTurn`）
 *  - 拦截（`card-use.ts` 使用结算时把刘巴从目标里剔除；`legal-actions` 候选层同步）
 *  - 回收（`brawl16-skills.ts` 的 maybeLiubaLiuzhuanCapture：这些牌进弃牌堆后刘巴获得）
 *
 * 收敛到一个谓词文件：只换调用，不改逻辑。与 `target-predicates.ts` 同理，放在 `engine/` 根
 * 而不是技能包里，因为 `card-use.ts`、`legal-actions.ts` 都要按值引用它。
 */
import type { Card, GameState } from 'sgsoffline-shared'
import { hasSkill } from './game-actions/base'

/** 场上存活且持有【流转】的角色下标；没有则 -1 */
export function liubaOwnerIndex(state: GameState): number {
    return state.generals.findIndex(g => g.alive && hasSkill(g, 'liuba_liuzhuan'))
}

/**
 * 这张牌本回合能否指定下标 `index` 的角色。
 * 判据与原 `liubaBlocks` 一致：牌带本回合的 `liubaBlockTurn` 标记，目标就是刘巴，且刘巴不是自己的目标。
 */
export function liuzhuanAllowsTarget(
    state: GameState,
    activeIndex: number,
    card: Card,
    index: number,
): boolean {
    if (card.liubaBlockTurn !== state.turnSerial) return true
    const owner = liubaOwnerIndex(state)
    if (owner < 0) return true
    return !(index === owner && index !== activeIndex)
}

/**
 * 闪马超：飏驹（追命在 card-play.ts / damage.ts 的既有实现里，改 id 后沿用）。
 *
 * 飏驹①——摸牌阶段多摸 X 张（X = 你与全场角色的最远距离）。
 * 飏驹②——本回合你每对其他角色使用一张牌，你计算与其他角色的距离 -1：计数记在
 *   `yangjuUsed`（`getAttackRange` 直接读），每回合开始归零。
 *
 * 口径核对：generals.ts 中「飏驹」权威文本仅到「本回合你每对其他角色使用一张牌，你计算与其他角色的距离-1」，
 *   并无旧注释所写「因此进入你攻击范围的角色可与你拼点」末句，故无需再接反向拼点。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { hasSkillOnGeneral, getSeatDistance } from '../game-state'

export const YANGJU = 'machao_shan_yangju'

/** 与全场角色的最远距离（X 的口径：只看座位距离，不算马匹 / 技能修正） */
export function yangjuMaxDistance(state: GameState, general: GeneralInstance): number {
    let max = 0
    for (const g of state.generals) {
        if (!g.alive || g === general) continue
        max = Math.max(max, getSeatDistance(general, g, state.generals))
    }
    return max
}

/** 摸牌阶段：多摸 X 张 */
export function yangjuDrawBonus(state: GameState, general: GeneralInstance): number {
    if (!hasSkillOnGeneral(general, YANGJU)) return 0
    return yangjuMaxDistance(state, general)
}

/**
 * 回合开始：本回合的距离递减计数归零（`turn-start-phase` 的回合初始化调用）。
 * 放在包里而不是在 turn-start-phase 里写 `if (hasSkillById(...)) g.yangjuUsed = 0`：
 * 引擎只该知道「这个包在回合开始有话要说」，判据属于技能自己。
 */
export function maybeYangjuTurnStart(general: GeneralInstance): void {
    if (!hasSkillOnGeneral(general, YANGJU)) return
    if (!general.yangjuUsed) return
    general.yangjuUsed = 0
}

/** 使用牌结算后记账：只要目标里有其他角色就 +1（同一张牌只记一次） */
export function noteYangjuCardUse(
    state: GameState,
    general: GeneralInstance,
    targets: GeneralInstance[],
): void {
    if (!hasSkillOnGeneral(general, YANGJU)) return
    if (general.yangjuTurn !== state.turnSerial) {
        general.yangjuTurn = state.turnSerial
        general.yangjuUsed = 0
    }
    if (!targets.some((t) => t && t !== general)) return
    general.yangjuUsed = (general.yangjuUsed ?? 0) + 1
}

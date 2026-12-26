/**
 * 血战到底：开局与单席替补的「游戏开始时」技能入口。
 *
 * 与其余竞技模式共用 game-start.ts 的同一份钩子清单；初始 8 席跑全场，
 * 阵亡替补只给新上场的座位补跑（全局询问靠各技能自己的幂等标记跳过既有角色）。
 */
import type { GameState } from 'sgsoffline-shared'
import { addLog } from '../../engine/game-state'
import { applyStartHandBonuses, applyStartMarks, runGlobalGameStartHooks } from '../../engine/game-actions/game-start'

/** 建局：初始 8 席的全部「游戏开始时」技能 */
export function runBloodyStartOfGame(state: GameState): void {
    applyStartMarks(state)
    applyStartHandBonuses(state)
    addLog(state, '═══ 血战到底开始 ═══ 冷色方先选择一名未行动角色行动')
    runGlobalGameStartHooks(state)
}

/** 阵亡替补：只给新上场的这一个座位补跑「游戏开始时」技能，可立刻进入待响应询问 */
export function runBloodyStartOfGameSeat(state: GameState, seat: number): void {
    applyStartMarks(state, seat)
    applyStartHandBonuses(state, seat)
    runGlobalGameStartHooks(state, seat)
}
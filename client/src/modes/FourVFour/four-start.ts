import type { GameState } from 'sgsoffline-shared'
import { addLog } from '../../engine/game-state'
import { applyStartHandBonuses, applyStartMarks, runGlobalGameStartHooks } from '../../engine/game-actions/game-start'
import { runTurnStart } from '../../engine/turn-start-phase'
import { triggerRoundStartHooks } from '../../engine/round-hooks'

/** 两次置换都完成后才会被调用（由 resumeStalledTurn 接管） */
export function runFourStartOfGame(state: GameState): void {
    // 置换结算后才是最终初始手牌：先补开局标记与手牌加成，再跑全局开局钩子
    applyStartMarks(state)
    applyStartHandBonuses(state)

    addLog(state, '═══ 第 1 大回合开始 ═══ 1 号位先手')
    runGlobalGameStartHooks(state)

    // 第 1 大回合的「每轮开始时」钩子（第 2 轮起由 bumpFourRound 触发）
    triggerRoundStartHooks(state)
    if (state.pendingResponseQueue.length === 0) runTurnStart(state)
    else state.turnStartResume = true
}
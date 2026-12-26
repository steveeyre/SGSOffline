import { Faction, GameState } from 'sgsoffline-shared'
import { addLog, resetActedFlags } from '../../engine/game-state'
import { triggerRoundEndHooks, triggerRoundStartHooks } from '../../engine/round-hooks'

/** 4v4：按存活座次（1→8 号位）找到下一个行动者；wrapped 表示一整轮结束 */
export function nextFourSeat(state: GameState): { index: number; wrapped: boolean } | null {
    const alive = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive)
    if (alive.length === 0) return null
    const cur = state.activeGeneralIndex
    const after = alive.find(({ index }) => index > cur)
    if (after) return { index: after.index, wrapped: false }
    return { index: alive[0].index, wrapped: true }
}

/** 4v4：八名角色各走完一个回合后进入新的大回合 */
export function bumpFourRound(state: GameState): void {
    const rs = state.roundState
    // 与统率三军 / 血战共用每轮结束 / 开始钩子，避免轮次技能在 4v4 静默失效
    triggerRoundEndHooks(state)
    rs.roundNumber++
    rs.currentActionStep = 0
    resetActedFlags(state, Faction.WARM)
    resetActedFlags(state, Faction.COOL)
    triggerRoundStartHooks(state)
    addLog(state, `═══ 第 ${rs.roundNumber} 大回合开始 ═══`)
}
import { Faction, GameState } from 'sgsoffline-shared'
import { addLog, resetActedFlags } from '../../engine/game-state'
import { triggerRoundEndHooks, triggerRoundStartHooks } from '../../engine/round-hooks'

/**
 * 爬塔：按座次逆时针行动。
 *
 * 座次表按逆时针排列（逆时针 = generals 下标递增），所以这里只按存活角色下标递增，
 * 不使用统率三军的主帅 / 边锋行动单元。`excluded` 是虎牢关吕布这类只插入行动、
 * 不参与常规座次的角色。
 */
export function nextRogueSeat(
    state: GameState,
    excluded: Set<number>
): { index: number; wrapped: boolean } | null {
    const alive = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && !excluded.has(index))
    if (alive.length === 0) return null

    const cur = state.activeGeneralIndex
    const after = alive.find(({ index }) => index > cur)
    if (after) return { index: after.index, wrapped: false }
    return { index: alive[0].index, wrapped: true }
}

/** 爬塔：所有存活角色各走完一个回合后进入下一轮 */
export function bumpRogueRound(state: GameState): void {
    const rs = state.roundState
    // 与统率三军 / 4v4 / 血战 / 欢乐成双 / 斗地主共用同一份轮末清单
    if ((rs.roundNumber ?? 0) > 0) triggerRoundEndHooks(state)
    rs.roundNumber++
    // 爬塔由这里统一推进 roundSerial，turn-start-phase 对本变体跳过按座位重复自增
    state.roundSerial = (state.roundSerial ?? 0) + 1
    // 只维护爬塔自己的轮次计数；不碰统率三军的行动单元 / 让先字段
    rs.turnsThisRound = 0
    resetActedFlags(state, Faction.WARM)
    resetActedFlags(state, Faction.COOL)
    triggerRoundStartHooks(state)
    addLog(state, `═══ 第 ${rs.roundNumber} 轮开始 ═══`)
}

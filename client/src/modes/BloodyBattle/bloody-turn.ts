/**
 * 血战到底：行动轮、选角与回合切换。
 *
 * 与统率三军不同：没有行动单元 / 大回合编号的顺序概念，而是双方交替从
 * 「本方未行动过的存活武将」中选一名行动；一方没有可选者时由另一方连续选；
 * 双方都没有可选者时开始新的行动轮（冷色先选），并在这里统一推进 roundSerial
 * 与每轮开始/结束钩子（turn-start-phase 对血战跳过按座位重复自增）。
 *
 * 已行动严格按座位记账：8 个座位各行动一次即为一轮；某座位阵亡后替补上场的
 * 新武将沿用该座位的已行动状态，原座位本轮已行动过则新武将本轮不能再行动。
 */
import {
    Faction,
    GameMode,
    GamePhase,
    TurnPhase,
    type GameState,
} from 'sgsoffline-shared'
import { addLog } from '../../engine/game-state'
import { flushCentralZone } from '../../engine/game-actions/base'
import { triggerRoundEndHooks, triggerRoundStartHooks } from '../../engine/round-hooks'
import { bloodyEligibleSeats, bloodySeatsOfSide } from './bloody-actor'

export { bloodyEligibleSeats, bloodySeatsOfSide, chooseBloodyActor } from './bloody-actor'

function otherSide(side: Faction): Faction {
    return side === Faction.WARM ? Faction.COOL : Faction.WARM
}

function startNewBloodyCycle(state: GameState): void {
    const bb = state.bloodyBattle
    if (!bb) return
    // 每轮结束钩子与统率三军 / 4v4 共用同一份清单（含闪赵云镇胆、族钟会迂志、胡烈传舆、谋马谡呈策等）
    triggerRoundEndHooks(state)

    state.roundSerial = (state.roundSerial ?? 0) + 1
    if (state.roundState) state.roundState.roundNumber = (state.roundState.roundNumber ?? 0) + 1
    bb.actedSeats = []
    bb.lastSelectedSide = undefined

    // 每轮开始钩子
    triggerRoundStartHooks(state)

    addLog(state, `═══ 血战到底 第 ${state.roundState?.roundNumber ?? 1} 行动轮开始 ═══ 冷色方先选`)
}

/**
 * 正常回合结束后推进血战选角：从刚行动方的对方开始找未行动者，
 * 一方无未行动者则另一方连续选，双方都无则开启新行动轮。
 */
export function advanceBloodyBattleTurn(state: GameState): boolean {
    if (state.mode !== GameMode.BLOODY_BATTLE) return false
    const bb = state.bloodyBattle
    if (!bb) return false
    const last = bb.lastSelectedSide ?? state.activePlayerFaction ?? Faction.COOL
    let preferred = otherSide(last)

    state.currentActionUnit = undefined
    state.activeGeneralIndex = -1
    state.turnPhase = TurnPhase.TURN_START

    if (bloodyEligibleSeats(state, Faction.COOL).length === 0
        && bloodyEligibleSeats(state, Faction.WARM).length === 0) {
        startNewBloodyCycle(state)
        preferred = Faction.COOL
    }

    let next = preferred
    if (bloodyEligibleSeats(state, next).length === 0) next = otherSide(next)
    bb.waitingActorSide = next
    state.activePlayerFaction = next
    addLog(state, `等待${next === Faction.WARM ? '暖色' : '冷色'}方选择未行动角色行动`)
    return true
}

/** 当前行动者在自己回合内阵亡且替补已完成：中止原回合，转下一次选角 */
export function finishBloodyAbortedTurn(state: GameState): boolean {
    const bb = state.bloodyBattle
    if (!bb) return false
    bb.turnAbortedByDeath = false
    flushCentralZone(state)
    addLog(state, '当前回合因行动角色阵亡而中止')
    return advanceBloodyBattleTurn(state)
}


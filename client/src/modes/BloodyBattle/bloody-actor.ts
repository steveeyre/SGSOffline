/**
 * 血战到底：行动轮选角的核心实现。
 *
 * 单独拆出不依赖 game-actions/* 的重模块，供 local-ai 安全引用，避免
 * local-ai ↔ 血战回合钩子 的循环依赖；bloody-turn 再导出这些函数。
 */
import {
    Faction,
    GameMode,
    GamePhase,
    type GameState,
} from 'sgsoffline-shared'
import { addLog } from '../../engine/game-state'
import { getGeneralName } from '../../engine/generals'
import { runTurnStart } from '../../engine/turn-start-phase'

export function bloodySeatsOfSide(side: Faction): number[] {
    return side === Faction.COOL ? [0, 1, 2, 3] : [4, 5, 6, 7]
}

/** 本方当前可选（存活且本行动轮未行动过）的座位下标 */
export function bloodyEligibleSeats(state: GameState, side: Faction): number[] {
    const acted = new Set(state.bloodyBattle?.actedSeats ?? [])
    return bloodySeatsOfSide(side).filter((seat) => {
        const g = state.generals[seat]
        return !!g && g.alive && g.faction === side && !acted.has(seat)
    })
}

/** 冷色 / 暖色选手选择一名未行动过的角色行动 */
export function chooseBloodyActor(state: GameState, side: Faction, seat: number): { error: string } | void {
    if (state.mode !== GameMode.BLOODY_BATTLE) return { error: '当前不是血战到底模式' }
    if (state.phase !== GamePhase.PLAYING) return { error: '对局尚未开始或已经结束' }
    if (state.pendingResponseQueue.length > 0 || state.negateWindow) return { error: '请先结算当前待响应事件' }
    const bb = state.bloodyBattle
    if (!bb) return { error: '缺少血战到底状态' }
    if (bb.pendingReplace) return { error: '请先完成阵亡替补' }
    if (bb.waitingActorSide !== side) return { error: `等待${bb.waitingActorSide === Faction.WARM ? '暖色' : '冷色'}方行动` }
    const general = state.generals[seat]
    if (!general || !general.alive || general.faction !== side) return { error: '只能选择本方存活角色' }
    if ((bb.actedSeats ?? []).includes(seat)) return { error: '该座位本行动轮已经行动过' }
    if (!bb.actedSeats) bb.actedSeats = []
    bb.actedSeats.push(seat)
    bb.waitingActorSide = undefined
    bb.lastSelectedSide = side
    state.activeGeneralIndex = seat
    state.activePlayerFaction = side
    state.currentActionUnit = undefined
    addLog(state, `【${side === Faction.WARM ? '暖色' : '冷色'}方】选择【${getGeneralName(general)}】行动（${seat + 1} 号位）`)
    runTurnStart(state)
}

function bloodyActorScore(state: GameState, seat: number): number {
    const g = state.generals[seat]
    const hand = g.hand.length
    const equip = Object.values(g.equip).filter(Boolean).length
    return hand * 6 + g.hp * 4 + g.maxHp * 2 + equip * 3 + (g.flipped ? -20 : 0)
}

/** 规则 AI 选择本方未行动角色（确定性：手牌/体力/装备优先） */
export function aiChooseBloodyActor(state: GameState, playerId: string): boolean {
    const bb = state.bloodyBattle
    if (!bb || !bb.waitingActorSide) return false
    const side = bb.waitingActorSide
    if (state.players[playerId]?.faction !== side) return false
    const eligible = bloodyEligibleSeats(state, side)
    if (eligible.length === 0) return false
    const seat = [...eligible].sort((a, b) => bloodyActorScore(state, b) - bloodyActorScore(state, a))[0]
    const res = chooseBloodyActor(state, side, seat)
    return !(res && 'error' in res)
}
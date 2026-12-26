/**
 * 塔防：座次推进。
 *
 * 行动顺序只由速度决定（设计稿 §3.3）：速度降序 → 星级降序 → 我方先 → 登场顺序。
 * 站位（上层 / 下层）不参与排序，`generals` 的数组下标也不参与排序——
 * 排序键全部来自本文件登记的 `TdSeatMeta`，数组只是承载实例的容器。
 */
import { Faction, GameState } from 'sgsoffline-shared'
import { addLog, resetActedFlags } from '../../engine/game-state'
import { triggerRoundEndHooks, triggerRoundStartHooks } from '../../engine/round-hooks'

export interface TdSeatMeta {
    star: number
    speed: number
}

const SEAT_META = new WeakMap<GameState, Map<number, TdSeatMeta>>()

/** 标记"这一局是塔防战斗"：直接写 state.variant，座次另外接管（不再另开 WeakSet 侧信道） */
export function markTdBattle(state: GameState): void {
    state.variant = 'tower_defense'
}

export function isTdBattle(state: GameState): boolean {
    return state.variant === 'tower_defense'
}

/** 建局后登记每个座次的速度与星级；不登记时速度按 0 处理 */
export function attachTdSeats(state: GameState, entries: ReadonlyArray<{ index: number; star: number; speed: number }>): void {
    const meta = new Map<number, TdSeatMeta>()
    for (const e of entries) meta.set(e.index, { star: e.star, speed: e.speed })
    SEAT_META.set(state, meta)
}

/** 按速度排出的存活座次（纯计算，不依赖数组下标顺序） */
export function tdSeatOrder(state: GameState, excluded: Set<number> = new Set()): number[] {
    const meta = SEAT_META.get(state)
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && !excluded.has(index))
        .sort((a, b) => {
            const speedDiff = (meta?.get(b.index)?.speed ?? 0) - (meta?.get(a.index)?.speed ?? 0)
            if (speedDiff !== 0) return speedDiff
            const starDiff = (meta?.get(b.index)?.star ?? 0) - (meta?.get(a.index)?.star ?? 0)
            if (starDiff !== 0) return starDiff
            const sideDiff = (a.g.faction === Faction.WARM ? 0 : 1) - (b.g.faction === Faction.WARM ? 0 : 1)
            if (sideDiff !== 0) return sideDiff
            return a.index - b.index
        })
        .map(x => x.index)
}

/** 下一个行动者；走到队尾回到队首时 wrapped = true */
export function nextTdSeat(
    state: GameState,
    excluded: Set<number> = new Set()
): { index: number; wrapped: boolean } | null {
    const order = tdSeatOrder(state, excluded)
    if (order.length === 0) return null
    const pos = order.indexOf(state.activeGeneralIndex)
    if (pos < 0) return { index: order[0], wrapped: false }
    if (pos + 1 < order.length) return { index: order[pos + 1], wrapped: false }
    return { index: order[0], wrapped: true }
}

/** 所有存活单位各行动过一次 = 一个新轮次 */
export function bumpTdRound(state: GameState): void {
    const rs = state.roundState
    // 与爬塔 / 统率三军 / 4v4 等共用同一份轮末清单
    if ((rs.roundNumber ?? 0) > 0) triggerRoundEndHooks(state)
    rs.roundNumber++
    // 塔防同样由这里推进 roundSerial，turn-start-phase 对本变体跳过按座位重复自增
    state.roundSerial = (state.roundSerial ?? 0) + 1
    rs.turnsThisRound = 0
    resetActedFlags(state, Faction.WARM)
    resetActedFlags(state, Faction.COOL)
    triggerRoundStartHooks(state)
    addLog(state, `═══ 第 ${rs.roundNumber} 轮开始 ═══`)
}

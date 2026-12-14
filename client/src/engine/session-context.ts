/**
 * 跨线程对局上下文：把「不在 `GameState` 里、却会影响 AI 决策」的模块级状态收成一个可序列化包。
 *
 * 为什么需要它：`GameState` 只装得下局面本身。AI 还依赖几份挂在模块上的东西——
 * 随机游标、公开明牌记忆、牌堆顶记忆、翦灭暂存色、对手出牌/弃牌事件、示教表。
 * 这些一旦在跨线程（或读档）时丢掉，AI 会「忘牌」，决策随之改变——棋力被悄悄削弱，
 * 而且看不出来。所以凡是要把局面搬到别处执行的地方，都必须带上这一包。
 *
 * 用法（顺序很重要）：
 * 1. 在原对象上 `exportSessionContext(state)`；
 * 2. `structuredClone(state)` 之后，对克隆体 `importSessionContext(clone, ctx)`；
 * 3. 推进完再从克隆体导出，回灌给原对象。
 *
 * 第 1 步必须在克隆**之前**：记忆是 WeakMap 挂在 state 对象上的，克隆不带它。
 */
import type { GameState } from 'sgsoffline-shared'
import { exportDeckTop, exportMemory, importDeckTop, importMemory, type MemoryEntry } from './ai-memory'
import { exportJianmieColors, importJianmieColors } from './game-actions/jianmie-colors'
import {
    exportDeclines, exportSurplus, importDeclines, importSurplus,
    type DeclineSnapshot, type SurplusSnapshot,
} from './public-events'
import { activeTeachTable, setActiveTeachTable, type TeachTable } from './ai-teach'
import { getRandomCursor, getRandomSeed, setRandomCursor, setRandomSeed } from './rng'

export interface SessionContext {
    seed: number
    cursor: number
    /** 公开明牌记忆 */
    memory: MemoryEntry[]
    /** AI 已知的牌堆顶顺序 */
    deckTop: string[]
    /** 翦灭先选方的暂存颜色 */
    jianmie: Array<[number, string]>
    /** 对手「没响应/没出」的公开事件 */
    declines: DeclineSnapshot[]
    /** 弃牌阶段弃掉关键牌的公开事件 */
    surplus: SurplusSnapshot[]
    /** 示教表（全局一份，跨局保留） */
    teach: TeachTable | null
}

export function exportSessionContext(state: GameState): SessionContext {
    return {
        seed: getRandomSeed(),
        cursor: getRandomCursor(),
        memory: exportMemory(state),
        deckTop: exportDeckTop(state),
        jianmie: exportJianmieColors(state),
        declines: exportDeclines(state),
        surplus: exportSurplus(state),
        teach: activeTeachTable(),
    }
}

export function importSessionContext(state: GameState, context: SessionContext | null | undefined): void {
    if (!context) return
    // 先设种子再设游标：setRandomSeed 会把游标重置到种子处
    setRandomSeed(context.seed)
    setRandomCursor(context.cursor)
    importMemory(state, context.memory)
    importDeckTop(state, context.deckTop)
    importJianmieColors(state, context.jianmie)
    importDeclines(state, context.declines)
    importSurplus(state, context.surplus)
    setActiveTeachTable(context.teach ?? null)
}

/** 检查用：两包上下文是否等价（示教表比引用，其余比内容） */
export function sameSessionContext(a: SessionContext, b: SessionContext): boolean {
    return a.seed === b.seed
        && a.cursor === b.cursor
        && a.teach === b.teach
        && JSON.stringify([a.memory, a.deckTop, a.jianmie, a.declines, a.surplus])
            === JSON.stringify([b.memory, b.deckTop, b.jianmie, b.declines, b.surplus])
}

/**
 * 跨线程对局上下文：把「不在 `GameState` 里、却会影响 AI 决策」的模块级状态收成一个可序列化包。
 *
 * 为什么需要它：`GameState` 只装得下局面本身。AI 还依赖几份挂在模块上的东西——
 * 随机游标、公开明牌记忆、牌堆顶记忆、翦灭暂存色、对手出牌/弃牌事件、手牌基线、
 * 摸牌归属记录、局面引用的虚拟牌对象、示教表。
 * 这些一旦在跨线程（或读档）时丢掉，AI 会「忘牌」或改变结算判定——棋力被悄悄削弱，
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
import { exportQianlongBaseline, importQianlongBaseline } from './game-actions/caomao-sp-skills'
import {
    exportDeclines, exportSurplus, importDeclines, importSurplus,
    type DeclineSnapshot, type SurplusSnapshot,
} from './public-events'
import { activeTeachTable, setActiveTeachTable, type TeachTable } from './ai-teach'
import { exportHandBaselines, importHandBaselines } from './game-actions/respond-helpers'
import { exportDeckDrawInfo, importDeckDrawInfo, type DeckDrawInfo } from './combat-stats'
import { exportVirtualCardsFor, importVirtualCardsFor } from './game-actions/base'
import { exportCardLossBaselines, importCardLossBaselines } from './game-actions/skill-core'
import type { Card } from 'sgsoffline-shared'
import { getRandomCursor, getRandomSeed, setRandomCursor, setRandomSeed } from './rng'
import {
    exportPangtongMouContext, importPangtongMouContext, type PangtongMouSnapshot,
} from './game-actions/pangtong-mou-skills'

export interface SessionContext {
    seed: number
    cursor: number
    /** 公开明牌记忆 */
    memory: MemoryEntry[]
    /** AI 已知的牌堆顶顺序 */
    deckTop: string[]
    /** 翦灭先选方的暂存颜色 */
    jianmie: Array<[number, string]>
    /** 潜龙（SP曹髦）“获得牌”基线（按座位记录区域牌 id） */
    qianlong: Array<[number, string[]]>
    /** 对手「没响应/没出」的公开事件 */
    declines: DeclineSnapshot[]
    /** 弃牌阶段弃掉关键牌的公开事件 */
    surplus: SurplusSnapshot[]
    /** 响应链手牌增量基线（获得牌 / 辅助摸牌判定） */
    handBaselines: {
        gained: Array<[number, string[]]>
        owned: Array<[number, string[]]>
    }
    /** 牌堆摸牌归属记录（摸牌阶段保底 / 牌本身效果 / 技能过牌） */
    deckDrawInfo: Array<[string, DeckDrawInfo]>
    /** 本回合失去牌差集基线（定品 / 共护 / 先谋） */
    cardLossBaselines?: {
        cardLoss: Array<[number, string[]]>
        basicLoss: Array<[number, string[]]>
    }
    /** 本局仍被局面引用的虚拟牌（跨线程克隆后保持同一对象语义） */
    virtualCards: Array<[string, Card]>
    /** 示教表（全局一份，跨局保留） */
    teach: TeachTable | null
    /** 谋庞统【寅谋】：本回合手牌失去计数基线 + 阳/阴标记牌持有基线 */
    pangtongMou: PangtongMouSnapshot
}

export function exportSessionContext(state: GameState): SessionContext {
    return {
        seed: getRandomSeed(),
        cursor: getRandomCursor(),
        memory: exportMemory(state),
        deckTop: exportDeckTop(state),
        jianmie: exportJianmieColors(state),
        qianlong: exportQianlongBaseline(state),
        declines: exportDeclines(state),
        surplus: exportSurplus(state),
        handBaselines: exportHandBaselines(state),
        cardLossBaselines: exportCardLossBaselines(state),
        deckDrawInfo: exportDeckDrawInfo(state),
        virtualCards: exportVirtualCardsFor(state),
        teach: activeTeachTable(),
        pangtongMou: exportPangtongMouContext(state),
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
    importQianlongBaseline(state, context.qianlong)
    importDeclines(state, context.declines)
    importSurplus(state, context.surplus)
    importHandBaselines(state, context.handBaselines)
    importCardLossBaselines(state, context.cardLossBaselines)
    importDeckDrawInfo(state, context.deckDrawInfo)
    importVirtualCardsFor(state, context.virtualCards)
    setActiveTeachTable(context.teach ?? null)
    importPangtongMouContext(state, context.pangtongMou)
}

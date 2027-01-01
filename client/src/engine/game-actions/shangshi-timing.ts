/**
 * 「先失去手牌 / 已损失体力变化，再摸牌」的通用时机拆分。
 *
 * 伤逝（界张春华）：当你的手牌数小于X时（X为你已损失的体力值），你可以将手牌摸至X张。
 * 这是一个「瞬间」时机：失去手牌、或已损失体力变化后，只要手牌数小于X，就应先结算伤逝，
 * 之后才轮到后续效果里的摸牌。
 *
 * 若某技能/牌效把「失去牌（或失去体力）」与「摸牌」写在同一段同步结算里，摸牌会把
 * 手牌数补回去，伤逝检测（以及任何依赖手牌数/体力值减少时点的触发）就再也问不到。
 * 约定：完成「失去」这一步后调用 `drawAfterLoss`——
 *   - 没有触发伤逝：返回 false，调用方照原逻辑同步摸牌；
 *   - 触发了伤逝：返回 true，摸牌以 autoExecute 自动步骤排在伤逝询问之后，调用方不要再摸。
 */
import { GameState, GeneralInstance, ResponseType, Card } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { noteDeckDraws } from '../combat-stats'
import { pendingCtx, type PendingContext } from '../pending-context'
import { indexOfGeneral } from './base'
import { drawForGeneral, maybeShangshi } from './damage'

const SHANGSHI_SKILL_ID = 'zhangchunhua_shangshi'
export const DEFERRED_DRAW_SKILL_ID = 'shangshi_deferred_draw'

/** 延后摸牌完成后要执行的收尾（记录摸到的牌 id、补日志等）；按序号存内存表，ctx 只带序号 */
const deferredAfter = new Map<number, (state: GameState, general: GeneralInstance, drawn: Card[]) => void>()
let deferredAfterSeq = 0

export interface DeferredDrawOptions {
    /** general：走 drawForGeneral（含摸牌事件钩子）；raw：走 drawCards（原样摸牌） */
    mode?: 'general' | 'raw'
    /** 摸牌后写入的日志，`{n}` 会替换为实际摸到的张数 */
    log?: string
    /** raw 模式下额外标记牌堆摸牌原因（铁索重铸传 'card'） */
    cause?: 'card'
    /** 摸牌完成后的收尾（同步路径与延后路径都会调用）：依赖摸到牌 id 或手牌数的后续逻辑放这里 */
    after?: (state: GameState, general: GeneralInstance, drawn: Card[]) => void
}

function findShangshiAskIndex(state: GameState, general: GeneralInstance): number {
    const idx = indexOfGeneral(state, general)
    if (idx < 0) return -1
    return state.pendingResponseQueue.findIndex((p) =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && p.targetGeneralIndex === idx
        && pendingCtx(p).skillId === SHANGSHI_SKILL_ID)
}

/** 当前是否已有该角色的伤逝询问在队列里（尚未结算） */
export function hasPendingShangshi(state: GameState, general: GeneralInstance): boolean {
    return findShangshiAskIndex(state, general) >= 0
}

/** 主动检查一次伤逝并把随后的摸牌排在伤逝之后（若触发）。返回 true = 已延后，调用方不要同步摸牌 */
export function drawAfterLoss(
    state: GameState,
    general: GeneralInstance,
    count: number,
    opts: DeferredDrawOptions = {},
): boolean {
    if (!general.alive || count <= 0) {
        if (opts.after) opts.after(state, general, [])
        return false
    }
    maybeShangshi(state, general)
    const askIdx = findShangshiAskIndex(state, general)
    if (askIdx < 0) return false
    const mode = opts.mode ?? 'general'
    let afterKey: number | undefined
    if (opts.after) {
        afterKey = ++deferredAfterSeq
        deferredAfter.set(afterKey, opts.after)
    }
    state.pendingResponseQueue.splice(askIdx + 1, 0, {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: DEFERRED_DRAW_SKILL_ID,
            skillName: '摸牌',
            autoExecute: true,
            zhangchunhua_shangshi_draw_count: count,
            zhangchunhua_shangshi_draw_mode: mode,
            zhangchunhua_shangshi_draw_log: opts.log,
            zhangchunhua_shangshi_draw_cause: opts.cause,
            zhangchunhua_shangshi_draw_after: afterKey,
        },
    })
    return true
}

/** autoExecute 处理体（由 auto-execute.ts 的 AUTO_EXECUTE_HANDLERS 注册；本文件不反向 import auto-execute，避免模块求值顺序把回合/阶段模块提前拉到 base 之前） */
export function handleShangshiDeferredDraw(
    state: GameState,
    general: GeneralInstance,
    ctx: PendingContext,
): void {
    const afterKey = typeof ctx.zhangchunhua_shangshi_draw_after === 'number'
        ? ctx.zhangchunhua_shangshi_draw_after : undefined
    const after = afterKey !== undefined ? deferredAfter.get(afterKey) : undefined
    if (afterKey !== undefined) deferredAfter.delete(afterKey)
    if (!general.alive) {
        after?.(state, general, [])
        return
    }
    const count = Number(ctx.zhangchunhua_shangshi_draw_count ?? 0)
    if (count <= 0) {
        after?.(state, general, [])
        return
    }
    const mode = ctx.zhangchunhua_shangshi_draw_mode === 'raw' ? 'raw' : 'general'
    const drawn = mode === 'raw' ? drawCards(state, count) : drawForGeneral(state, general, count)
    if (mode === 'raw' && ctx.zhangchunhua_shangshi_draw_cause === 'card') {
        noteDeckDraws(state, drawn, { cause: 'card' })
    }
    general.hand.push(...drawn)
    const log = typeof ctx.zhangchunhua_shangshi_draw_log === 'string' ? ctx.zhangchunhua_shangshi_draw_log : ''
    if (log) addLog(state, log.replace(/\{n\}/g, String(drawn.length)))
    after?.(state, general, drawn)
}

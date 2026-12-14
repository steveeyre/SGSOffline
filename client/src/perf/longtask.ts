/**
 * 浏览器侧流畅度观测：长任务、帧间隔、引擎同步占用。
 *
 * 只记账，不影响任何逻辑；`main.tsx` 启动时安装一次，对局结束时由 `local-dispatch`
 * 打一条汇总。`PerformanceObserver('longtask')` 在部分浏览器不支持，缺失时静默降级为
 * 「只测帧间隔 + 引擎耗时」，不影响页面。
 *
 * 口径：
 * - 长任务 = 主线程连续占用 >50ms 的任务，这是"卡住一下"的直接证据；
 * - 帧间隔 >50ms 记为掉帧（60Hz 下相当于丢了 3 帧以上）；
 * - 引擎耗时来自 `perf/engine-metrics`，与帧间隔分开看，才能区分"算得慢"和"画得慢"。
 */
import { engineMetrics, resetEngineMetrics, type EngineMetricsSnapshot } from './engine-metrics'

const FRAME_RING = 600
const WORST_KEEP = 32

export interface PerfSummary {
    /** 长任务次数（浏览器不支持该观测时为 0） */
    longTasks: number
    /** 长任务累计毫秒 */
    longTaskMs: number
    /** 最长一次长任务 */
    worstTaskMs: number
    /** 采样到的帧数 */
    frames: number
    /** 帧间隔中位数 / p95 */
    frameP50: number
    frameP95: number
    /** 帧间隔 >50ms 的帧数 */
    droppedFrames: number
    engine: EngineMetricsSnapshot
}

let running = false
let observer: PerformanceObserver | null = null
let longTasks = 0
let longTaskMs = 0
let worstTaskMs = 0
let worstTasks: number[] = []
let frames = 0
let droppedFrames = 0
let frameRing = new Float64Array(FRAME_RING)
let frameCursor = 0
let lastFrameAt = 0
let rafId = 0

function tick(now: number): void {
    if (!running) return
    if (lastFrameAt > 0) {
        const gap = now - lastFrameAt
        frames++
        if (gap > 50) droppedFrames++
        frameRing[frameCursor % FRAME_RING] = gap
        frameCursor++
    }
    lastFrameAt = now
    rafId = requestAnimationFrame(tick)
}

function percentile(values: number[], q: number): number {
    if (values.length === 0) return 0
    const sorted = [...values].sort((a, b) => a - b)
    const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
    return sorted[at]
}

function frameSamples(): number[] {
    const size = Math.min(frames, FRAME_RING)
    const out: number[] = []
    for (let i = 0; i < size; i++) out.push(frameRing[i])
    return out
}

/** 安装观测；重复调用无副作用 */
export function startPerfWatch(): void {
    if (running || typeof window === 'undefined' || typeof performance === 'undefined') return
    running = true
    try {
        const supported = typeof PerformanceObserver !== 'undefined'
            && (PerformanceObserver.supportedEntryTypes ?? []).includes('longtask')
        if (supported) {
            observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    longTasks++
                    longTaskMs += entry.duration
                    if (entry.duration > worstTaskMs) worstTaskMs = entry.duration
                    worstTasks.push(entry.duration)
                    if (worstTasks.length > WORST_KEEP) worstTasks.shift()
                }
            })
            observer.observe({ entryTypes: ['longtask'] })
        }
    } catch {
        observer = null
    }
    if (typeof requestAnimationFrame === 'function') {
        lastFrameAt = 0
        rafId = requestAnimationFrame(tick)
    }
    // 切到后台时 rAF 会停，回前台第一帧的间隔是「在后台待了多久」，不能算掉帧
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') lastFrameAt = 0
        })
    }
}

export function stopPerfWatch(): void {
    running = false
    observer?.disconnect()
    observer = null
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
    rafId = 0
}

/** 清空累计值（每局开始/结束各调一次），观测本身继续运行 */
export function resetPerfWatch(): void {
    longTasks = 0
    longTaskMs = 0
    worstTaskMs = 0
    worstTasks = []
    frames = 0
    droppedFrames = 0
    frameRing = new Float64Array(FRAME_RING)
    frameCursor = 0
    lastFrameAt = 0
    resetEngineMetrics()
}

export function perfSummary(): PerfSummary {
    const samples = frameSamples()
    return {
        longTasks,
        longTaskMs: Math.round(longTaskMs),
        worstTaskMs: Math.round(worstTaskMs),
        frames,
        frameP50: Math.round(percentile(samples, 0.5) * 10) / 10,
        frameP95: Math.round(percentile(samples, 0.95) * 10) / 10,
        droppedFrames,
        engine: engineMetrics(),
    }
}

/** 一条可读汇总；对局结束时打一次，HUD 与复盘都看它 */
export function logPerfSummary(label = 'match'): PerfSummary {
    const summary = perfSummary()
    const engine = summary.engine
    const gameSeconds = engine.engineMs > 0 ? (engine.engineMs / 1000).toFixed(1) : '0'
    console.info(
        `[perf:${label}] 长任务 ${summary.longTasks} 次/${(summary.longTaskMs / 1000).toFixed(1)}s`
        + `（最长 ${summary.worstTaskMs}ms）`
        + ` ｜ 帧 p50=${summary.frameP50}ms p95=${summary.frameP95}ms 掉帧=${summary.droppedFrames}/${summary.frames}`
        + ` ｜ 引擎 ${engine.steps} 步/${gameSeconds}s（单步最长 ${Math.round(engine.worstStepMs)}ms）`
        + ` ｜ 搜索 ${engine.searches} 次/${(engine.searchMs / 1000).toFixed(1)}s`,
    )
    ;(globalThis as { __sgsPerf?: PerfSummary }).__sgsPerf = summary
    return summary
}

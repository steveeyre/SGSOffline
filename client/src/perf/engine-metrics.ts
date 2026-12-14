/**
 * 引擎侧运行时计量：只累计观测值，不参与任何决策。
 *
 * 由 `local-dispatch` 在每次推进后调用；`perf/PerfHud` 与对局结束汇总都读这里。
 * 刻意不放进 `search-stats`：那份统计是自对弈的外部契约（字段名被批量脚本按名求和），
 * 这里只服务浏览器里的现场观测，两者口径不同，混在一起会互相拖累。
 */

export interface EngineMetricsSnapshot {
    /** 引擎推进步数 */
    steps: number
    /** 引擎同步占用主线程的累计毫秒 */
    engineMs: number
    /** 本局最长的一次推进 */
    worstStepMs: number
    /** 进入宏动作搜索的决策数 */
    searches: number
    /** 搜索累计毫秒 */
    searchMs: number
    /** 最近一次搜索耗时 */
    lastSearchMs: number
}

const state: EngineMetricsSnapshot = {
    steps: 0,
    engineMs: 0,
    worstStepMs: 0,
    searches: 0,
    searchMs: 0,
    lastSearchMs: 0,
}

/** 一次推进（含 AI 决策）的同步耗时 */
export function noteEngineStep(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return
    state.steps++
    state.engineMs += ms
    if (ms > state.worstStepMs) state.worstStepMs = ms
}

/** 一次宏动作搜索的耗时；未进入搜索的决策不调用 */
export function noteSearch(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return
    state.searches++
    state.searchMs += ms
    state.lastSearchMs = ms
}

export function engineMetrics(): Readonly<EngineMetricsSnapshot> {
    return { ...state }
}

export function resetEngineMetrics(): void {
    state.steps = 0
    state.engineMs = 0
    state.worstStepMs = 0
    state.searches = 0
    state.searchMs = 0
    state.lastSearchMs = 0
}

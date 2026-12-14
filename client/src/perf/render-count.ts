/**
 * 渲染计数：给「P4 渲染优化」一个能看见的数。
 *
 * 本文件不带任何渲染逻辑，只记次数，HUD（F3）里显示。
 * 为什么要它：GamePage 是 112KB 的单组件，每推进一"步"都会整页重渲一次，
 * 但"重渲一次到底多贵"在没有浏览器剖析器时只能靠间接指标——
 * 重渲次数 × 日志行数，就足以判断日志列表该不该做成增量渲染。
 */
let renders = 0
let lastRenderAt = 0
let maxIntervalMs = 0

export function noteRender(): void {
    const now = typeof performance === 'undefined' ? Date.now() : performance.now()
    if (lastRenderAt > 0) {
        const gap = now - lastRenderAt
        if (gap > maxIntervalMs) maxIntervalMs = gap
    }
    lastRenderAt = now
    renders++
}

export interface RenderStats {
    renders: number
    /** 两次重渲之间的最长间隔：用来判断"是不是每一步都在整页重渲" */
    maxIntervalMs: number
}

export function renderStats(): RenderStats {
    return { renders, maxIntervalMs: Math.round(maxIntervalMs) }
}

export function resetRenderStats(): void {
    renders = 0
    lastRenderAt = 0
    maxIntervalMs = 0
}

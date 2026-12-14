/**
 * 现场性能浮层：F3 开关，只在开发/排查时看。
 *
 * 独立挂在 `main.tsx`，不进 `GamePage`：主对局页已经是 112KB 的单组件，
 * 观测面板塞进去会把"观测"和"被测对象"绑在一起，谁都改不动。
 * 每 500ms 读一次 `perf/longtask` 的快照，其余时间不占主线程。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { perfSummary, resetPerfWatch, type PerfSummary } from './longtask'
import { renderStats, resetRenderStats } from './render-count'
import './perf-hud.css'

const REFRESH_MS = 500

export function PerfHud(): ReactElement | null {
    const [open, setOpen] = useState(false)
    const [summary, setSummary] = useState<PerfSummary | null>(null)

    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => {
            if (ev.key !== 'F3') return
            ev.preventDefault()
            setOpen((v) => !v)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    useEffect(() => {
        if (!open) return
        const timer = window.setInterval(() => setSummary(perfSummary()), REFRESH_MS)
        setSummary(perfSummary())
        return () => window.clearInterval(timer)
    }, [open])

    if (!open) return null
    const s = summary
    const engine = s?.engine

    return (
        <div className="perf-hud" role="status" aria-label="性能观测">
            <div className="perf-hud-row">
                <span>帧</span>
                <b>{s ? `${s.frameP50} / ${s.frameP95}ms` : '—'}</b>
                <span>掉帧</span>
                <b>{s ? `${s.droppedFrames}/${s.frames}` : '—'}</b>
            </div>
            <div className="perf-hud-row">
                <span>长任务</span>
                <b>{s ? `${s.longTasks} 次 / 最长 ${s.worstTaskMs}ms` : '—'}</b>
            </div>
            <div className="perf-hud-row">
                <span>引擎</span>
                <b>{engine ? `${engine.steps} 步 / ${(engine.engineMs / 1000).toFixed(1)}s` : '—'}</b>
            </div>
            <div className="perf-hud-row">
                <span>搜索</span>
                <b>{engine ? `${engine.searches} 次 / 最近 ${Math.round(engine.lastSearchMs)}ms` : '—'}</b>
            </div>
            <div className="perf-hud-row">
                <span>重渲</span>
                <b>{`对局页 ${renderStats().renders} 次 / 最长间隔 ${renderStats().maxIntervalMs}ms`}</b>
            </div>
            <button
                type="button"
                className="perf-hud-reset"
                onClick={() => { resetPerfWatch(); resetRenderStats(); setSummary(perfSummary()) }}
            >
                清零
            </button>
        </div>
    )
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import './HotseatSplit.css'

/** 分屏方向：窗口横向跨两块屏时左右分，竖向跨两块屏时上下分 */
type Axis = 'x' | 'y'

type ScreenLike = Screen & { availLeft?: number; availTop?: number }

/** 手动微调的偏移量（相对自动接缝，按分屏方向分别记） */
const GAP_KEY = 'sgsoffline.hotseatGap'

function currentAxis(): Axis {
    return window.matchMedia('(max-aspect-ratio: 1/1)').matches ? 'y' : 'x'
}

function readGaps(): Partial<Record<Axis, number>> {
    try {
        const raw = localStorage.getItem(GAP_KEY)
        if (!raw) return {}
        const parsed: unknown = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object') return {}
        const gaps: Partial<Record<Axis, number>> = {}
        for (const axis of ['x', 'y'] as Axis[]) {
            const value = (parsed as Record<string, unknown>)[axis]
            if (typeof value === 'number' && Number.isFinite(value)) gaps[axis] = value
        }
        return gaps
    } catch {
        return {}
    }
}

function writeGap(axis: Axis, value: number): void {
    try {
        const gaps = readGaps()
        if (Math.abs(value) < 0.5) delete gaps[axis]
        else gaps[axis] = Math.round(value)
        localStorage.setItem(GAP_KEY, JSON.stringify(gaps))
    } catch {
        /* ignore */
    }
}

/**
 * 窗口跨两块显示器时，按屏幕边缘推算物理接缝在窗口内的位置。
 * 单屏（接缝贴着窗口边缘）或推算不出时返回 null，交给等分。
 */
function autoSeam(axis: Axis): number | null {
    const column = axis === 'y'
    const size = column ? window.innerHeight : window.innerWidth
    if (size <= 0) return null
    const scr = window.screen as ScreenLike
    const screenSize = column ? scr.height : scr.width
    if (!screenSize) return null
    const availStart = (column ? scr.availTop : scr.availLeft) ?? 0
    const windowStart = column ? window.screenY : window.screenX
    const border = Math.max(0,
        column ? window.outerHeight - window.innerHeight : window.outerWidth - window.innerWidth)
    // 窗口内容区相对屏幕的起点：左右边框对称，上下分屏时浏览器工具栏只占上方
    const innerStart = windowStart + (column ? border : border / 2)
    // 任务栏压在这块屏底部时，最后一条可见行收在任务栏之上
    const taskbarAtBottom = availStart === 0 && scr.availHeight > 0 && scr.availHeight < scr.height
    const usableEnd = column
        ? availStart + (taskbarAtBottom ? scr.availHeight : scr.height)
        : availStart + screenSize
    // 当前屏的右/下边缘，以及当前屏的左/上边缘（窗口停在右侧或下方那块屏时）
    const edges = [usableEnd - innerStart, availStart - innerStart]
        .filter((seam) => seam > size * 0.15 && seam < size * 0.85)
    if (edges.length === 0) return null
    // 两条屏幕边缘都落在窗口内时，取最接近对半分的那条
    edges.sort((a, b) => Math.abs(a - size / 2) - Math.abs(b - size / 2))
    return Math.round(edges[0])
}

/** 影响接缝计算的窗口/屏幕属性；拖动窗口跨屏不会触发 resize，靠轮询这份指纹兜底 */
function measureSignature(): string {
    const scr = window.screen as ScreenLike
    return [
        window.screenX, window.screenY, window.outerWidth, window.outerHeight,
        window.innerWidth, window.innerHeight, window.devicePixelRatio,
        scr.width, scr.height, scr.availWidth, scr.availHeight,
        scr.availLeft ?? 0, scr.availTop ?? 0,
    ].join(',')
}

type Layout = { axis: Axis; size: number; seam: number }

function readLayout(): Layout {
    const axis = currentAxis()
    const size = axis === 'y' ? window.innerHeight : window.innerWidth
    return { axis, size, seam: autoSeam(axis) ?? Math.round(size / 2) }
}

const MIN_SHARE = 0.15
const MAX_SHARE = 0.85

function clampSeam(seam: number, size: number): number {
    return Math.min(Math.max(seam, size * MIN_SHARE), size * MAX_SHARE)
}

/**
 * 左右手对弈的双屏容器：暖方在上、冷方在下（或宽屏时左、右）。
 * 默认把分界线压在两块屏的物理接缝上；接缝算得不准时可拖动中间的手柄微调，双击恢复自动。
 */
export default function HotseatSplit({ warm, cool, warmLabel = '暖方', coolLabel = '冷方', warmActive, coolActive }: {
    warm: ReactNode
    cool: ReactNode
    warmLabel?: string
    coolLabel?: string
    /** 该侧正在行动：标签转为「行动中」并给分屏描边 */
    warmActive?: boolean
    coolActive?: boolean
}) {
    const [layout, setLayout] = useState<Layout>(readLayout)
    const [gaps, setGaps] = useState<Partial<Record<Axis, number>>>(readGaps)
    const [dragging, setDragging] = useState(false)
    const drag = useRef<{ startPos: number; startGap: number } | null>(null)

    useEffect(() => {
        let last = ''
        const sync = () => {
            const signature = measureSignature()
            if (signature === last) return
            last = signature
            setLayout(readLayout())
        }
        sync()
        // 跨屏拖动窗口不触发 resize，只能轮询窗口位置
        const timer = window.setInterval(sync, 500)
        window.addEventListener('resize', sync)
        return () => {
            window.clearInterval(timer)
            window.removeEventListener('resize', sync)
        }
    }, [])

    const gap = gaps[layout.axis] ?? 0
    const paneSize = clampSeam(layout.seam + gap, layout.size)

    function commitGap(next: number) {
        const clamped = clampSeam(layout.seam + next, layout.size) - layout.seam
        setGaps((prev) => ({ ...prev, [layout.axis]: clamped }))
        writeGap(layout.axis, clamped)
    }

    function onGripPointerDown(e: React.PointerEvent<HTMLDivElement>) {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { startPos: layout.axis === 'x' ? e.clientX : e.clientY, startGap: gap }
        setDragging(true)
    }

    function onGripPointerMove(e: React.PointerEvent<HTMLDivElement>) {
        if (!drag.current) return
        const pos = layout.axis === 'x' ? e.clientX : e.clientY
        commitGap(drag.current.startGap + pos - drag.current.startPos)
    }

    function onGripPointerUp(e: React.PointerEvent<HTMLDivElement>) {
        if (!drag.current) return
        e.currentTarget.releasePointerCapture(e.pointerId)
        drag.current = null
        setDragging(false)
    }

    function onGripKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
        const back = layout.axis === 'x' ? 'ArrowLeft' : 'ArrowUp'
        const fwd = layout.axis === 'x' ? 'ArrowRight' : 'ArrowDown'
        if (e.key !== back && e.key !== fwd) return
        e.preventDefault()
        const step = e.shiftKey ? 20 : 2
        commitGap(gap + (e.key === back ? -step : step))
    }

    function resetGap() {
        setGaps((prev) => ({ ...prev, [layout.axis]: 0 }))
        writeGap(layout.axis, 0)
    }

    const label = (text: string, side: 'warm' | 'cool', active: boolean | undefined) => (
        <div className={`hotseat-pane-label ${side}${active ? ' acting' : ''}`}>
            {text}
            <span className="hotseat-pane-side" />
            {active !== undefined && <span className="hotseat-pane-state">· {active ? '行动中' : '等待'}</span>}
        </div>
    )

    return (
        <div className="hotseat-split" data-axis={layout.axis}>
            <div className={`hotseat-pane warm${warmActive ? ' acting' : ''}`} style={{ flex: `0 0 ${paneSize}px` }}>
                {label(warmLabel, 'warm', warmActive)}
                {warm}
            </div>
            <div className={`hotseat-pane cool${coolActive ? ' acting' : ''}`}>
                {label(coolLabel, 'cool', coolActive)}
                {cool}
            </div>
            <div
                className={`hotseat-grip${dragging ? ' dragging' : ''}`}
                role="separator"
                tabIndex={0}
                aria-orientation={layout.axis === 'x' ? 'vertical' : 'horizontal'}
                aria-label="分屏位置：拖动或按方向键微调，双击恢复自动接缝"
                title="拖动调整分屏位置（双击恢复自动接缝）"
                style={layout.axis === 'x' ? { left: paneSize } : { top: paneSize }}
                onPointerDown={onGripPointerDown}
                onPointerMove={onGripPointerMove}
                onPointerUp={onGripPointerUp}
                onPointerCancel={onGripPointerUp}
                onDoubleClick={resetGap}
                onKeyDown={onGripKeyDown}
            />
        </div>
    )
}

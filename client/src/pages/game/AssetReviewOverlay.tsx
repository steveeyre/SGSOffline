import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './asset-review.css'
import {
    EMPTY_REVIEW,
    MOTION_ANCHOR_LABEL,
    REVIEW_STORAGE_KEY,
    UI_CANDIDATES,
    clipFrameCount,
    clipIsAtlas,
    reviewKey,
    type MotionAnchor,
    type MotionClip,
    type ReviewRecord,
    type ReviewVerdict,
    type UiCandidate,
} from './asset-review-data'

const SESSION_FLAG = 'sgs-asset-review'
const TAG_OPTIONS = ['风格合适', '太花', '太暗/太亮', '清晰度不够', '布局拥挤', '想采用', '可直接用']
const ANCHORS: MotionAnchor[] = ['center', 'general', 'target', 'skill', 'hand']

type RawManifest = { clips?: MotionClip[] }

type AtlasFrame = { x: number; y: number; w: number; h: number }
type AtlasJson = {
    frames?: Record<string, { frame?: AtlasFrame }>
    meta?: { inkfx?: { fps?: number; loop?: boolean } }
}
type LoadedClip =
    | { kind: 'frames'; images: HTMLImageElement[] }
    | { kind: 'atlas'; image: HTMLImageElement; frames: AtlasFrame[]; fps: number; loop: boolean }

function loadStoredRecords(): Record<string, ReviewRecord> {
    try {
        const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY)
        if (!raw) return {}
        const parsed = JSON.parse(raw) as Record<string, ReviewRecord>
        return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
        return {}
    }
}

function anchorPoint(anchor: MotionAnchor): { x: number; y: number } {
    const W = window.innerWidth
    const H = window.innerHeight
    const center = { x: W / 2, y: H / 2 }
    if (anchor === 'center') return center

    let selector = '.game-page .general-panel'
    if (anchor === 'general') selector = '.game-page .general-panel.viewing, .game-page .general-panel'
    else if (anchor === 'target') selector = '.game-page .general-panel.target, .game-page .general-panel'
    else if (anchor === 'skill') selector = '.game-page .btn-skill'
    else if (anchor === 'hand') selector = '.game-page .hand-area'

    const els = (Array.from(document.querySelectorAll(selector)) as HTMLElement[]).filter(el => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
    })
    const el = anchor === 'target' ? (els[1] ?? els[0]) : els[0]
    if (!el) return center
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`图片加载失败：${src}`))
        img.src = src
    })
}

function clampToViewport(v: number, min: number, max: number): number {
    return Math.min(Math.max(v, min), Math.max(min, max))
}

function ReviewBox({ record, extraTags, onChange }: {
    record: ReviewRecord
    extraTags: string[]
    onChange: (patch: Partial<ReviewRecord>) => void
}) {
    const allTags = Array.from(new Set([...record.tags, ...extraTags, ...TAG_OPTIONS]))
    const toggleTag = (tag: string) => {
        const has = record.tags.includes(tag)
        onChange({ tags: has ? record.tags.filter(t => t !== tag) : [...record.tags, tag] })
    }
    const verdicts: { id: ReviewVerdict; label: string }[] = [
        { id: 'keep', label: '保留' },
        { id: 'pending', label: '待定' },
        { id: 'reject', label: '弃用' },
    ]
    return (
        <div className="ar-card">
            <div className="ar-row" style={{ marginTop: 0 }}>
                <label>评分</label>
                <span className="ar-stars" role="group" aria-label="素材评分">
                    {[1, 2, 3, 4, 5].map(n => (
                        <button
                            key={n}
                            type="button"
                            className={`ar-star${record.rating >= n ? ' on' : ''}`}
                            title={`${n} 星`}
                            onClick={() => onChange({ rating: record.rating === n ? 0 : n })}
                        >
                            ★
                        </button>
                    ))}
                </span>
                <span style={{ marginLeft: 'auto', color: 'var(--gold-400)' }}>
                    {record.rating > 0 ? `${record.rating} / 5` : '未评分'}
                </span>
            </div>
            <div className="ar-verdicts">
                {verdicts.map(v => (
                    <button
                        key={v.id}
                        type="button"
                        className={`ar-verdict ${v.id}${record.verdict === v.id ? ' active' : ''}`}
                        onClick={() => onChange({ verdict: v.id })}
                    >
                        {v.label}
                    </button>
                ))}
            </div>
            <div className="ar-tag-row">
                {allTags.map(tag => (
                    <button
                        key={tag}
                        type="button"
                        className={`ar-tag${record.tags.includes(tag) ? ' on' : ''}`}
                        onClick={() => toggleTag(tag)}
                    >
                        {tag}
                    </button>
                ))}
            </div>
            <textarea
                className="ar-textarea"
                placeholder="修改建议 / 备注（例如：按钮高光太亮、牌背字太大、动效速度减半…）"
                value={record.note}
                onChange={e => onChange({ note: e.target.value })}
            />
        </div>
    )
}

function UiTab({
    selected,
    previewScale,
    onPreviewScale,
    skinOn,
    onSkinOn,
    overlayOn,
    onOverlayOn,
    overlayAnchor,
    onOverlayAnchor,
    overlayOpacity,
    onOverlayOpacity,
    compare,
    onCompare,
    children,
}: {
    selected: UiCandidate
    previewScale: number
    onPreviewScale: (v: number) => void
    skinOn: boolean
    onSkinOn: (v: boolean) => void
    overlayOn: boolean
    onOverlayOn: (v: boolean) => void
    overlayAnchor: MotionAnchor
    onOverlayAnchor: (v: MotionAnchor) => void
    overlayOpacity: number
    onOverlayOpacity: (v: number) => void
    compare: boolean
    onCompare: (v: boolean) => void
    children: ReactNode
}) {
    const isSkin = !!selected.skin
    return (
        <>
            <div className="ar-preview-stage">
                <img
                    src={selected.src}
                    alt={selected.name}
                    draggable={false}
                    style={{ width: Math.round(selected.w * previewScale), height: Math.round(selected.h * previewScale) }}
                />
            </div>
            <div className="ar-row">
                <label>{isSkin ? '放大检查' : '放大 / 叠加缩放'}</label>
                <input
                    className="ar-range"
                    type="range"
                    min="0.5"
                    max="2.5"
                    step="0.1"
                    value={previewScale}
                    onChange={e => onPreviewScale(Number(e.target.value))}
                />
                <span>{previewScale.toFixed(1)}× · {Math.round(selected.w * previewScale)}×{Math.round(selected.h * previewScale)}px</span>
            </div>
            <p className="ar-note">{selected.note}</p>
            <p className="ar-fit">PC 适配：{selected.fit}</p>
            {isSkin ? (
                <div className="ar-row">
                    <button
                        type="button"
                        className={`ar-btn${skinOn ? ' primary' : ''}`}
                        onClick={() => onSkinOn(!skinOn)}
                    >
                        {skinOn ? '已套用到真实界面' : '套用到真实界面'}
                    </button>
                    <button
                        type="button"
                        className="ar-btn"
                        disabled={!skinOn}
                        onPointerDown={() => onCompare(true)}
                        onPointerUp={() => onCompare(false)}
                        onPointerLeave={() => onCompare(false)}
                        onPointerCancel={() => onCompare(false)}
                    >
                        {compare ? '显示原版中…' : '按住对比原版'}
                    </button>
                </div>
            ) : (
                <>
                    <div className="ar-section-title">叠加落点（盖在真实对局界面上观察）</div>
                    <div className="ar-anchor-grid">
                        {ANCHORS.map(a => (
                            <button
                                key={a}
                                type="button"
                                className={`ar-btn${overlayAnchor === a ? ' primary' : ''}`}
                                onClick={() => onOverlayAnchor(a)}
                            >
                                {MOTION_ANCHOR_LABEL[a]}
                            </button>
                        ))}
                    </div>
                    <div className="ar-row">
                        <button
                            type="button"
                            className={`ar-btn${overlayOn ? ' primary' : ''}`}
                            onClick={() => onOverlayOn(!overlayOn)}
                        >
                            {overlayOn ? '已叠到真实界面' : '叠到真实界面'}
                        </button>
                        <button
                            type="button"
                            className="ar-btn"
                            disabled={!overlayOn}
                            onPointerDown={() => onCompare(true)}
                            onPointerUp={() => onCompare(false)}
                            onPointerLeave={() => onCompare(false)}
                            onPointerCancel={() => onCompare(false)}
                        >
                            {compare ? '已隐藏叠加' : '按住隐藏叠加'}
                        </button>
                    </div>
                    <div className="ar-row">
                        <label>不透明度</label>
                        <input
                            className="ar-range"
                            type="range"
                            min="0.35"
                            max="1"
                            step="0.05"
                            value={overlayOpacity}
                            onChange={e => onOverlayOpacity(Number(e.target.value))}
                        />
                        <span>{Math.round(overlayOpacity * 100)}%</span>
                    </div>
                </>
            )}
            {children}
        </>
    )
}

export function AssetReviewOverlay({ defaultOpen = false }: { defaultOpen?: boolean } = {}) {
    const initialOpen = useMemo(() => {
        if (defaultOpen) return true
        try {
            const q = new URLSearchParams(window.location.search)
            return q.get('review') === '1' || q.get('assetReview') === '1'
                || window.sessionStorage.getItem(SESSION_FLAG) === '1'
        } catch {
            return false
        }
    }, [defaultOpen])
    const [open, setOpen] = useState(initialOpen)
    const [everOpened, setEverOpened] = useState(initialOpen)
    const [tab, setTab] = useState<'ui' | 'motion' | 'records'>('ui')

    // ---- UI 试装 ----
    const [uiId, setUiId] = useState(UI_CANDIDATES[0].id)
    const [previewScale, setPreviewScale] = useState(1)
    const [skinOn, setSkinOn] = useState(false)
    const [overlayOn, setOverlayOn] = useState(false)
    const [overlayAnchor, setOverlayAnchor] = useState<MotionAnchor>('center')
    const [overlayOpacity, setOverlayOpacity] = useState(0.92)
    const [overlayPos, setOverlayPos] = useState({ x: 0, y: 0 })
    const [compare, setCompare] = useState(false)
    const [uiGroup, setUiGroup] = useState('all')
    const [uiQuery, setUiQuery] = useState('')
    const selectedUi = UI_CANDIDATES.find(c => c.id === uiId) ?? UI_CANDIDATES[0]

    // ---- 面板拖动 ----
    const panelRef = useRef<HTMLElement | null>(null)
    const dragRef = useRef<{ pointerId: number; dx: number; dy: number; w: number; h: number } | null>(null)
    const [panelPos, setPanelPos] = useState<{ x: number; y: number } | null>(null)
    const [dragging, setDragging] = useState(false)

    // ---- 动效试装 ----
    const [clips, setClips] = useState<MotionClip[]>([])
    const [manifestError, setManifestError] = useState('')
    const [motionId, setMotionId] = useState('')
    const [motionAnchor, setMotionAnchor] = useState<MotionAnchor>('center')
    const [motionSize, setMotionSize] = useState(1)
    const [motionSpeed, setMotionSpeed] = useState(1)
    const [motionBlend, setMotionBlend] = useState<NonNullable<MotionClip['blend']>>('source-over')
    const [motionLoop, setMotionLoop] = useState(true)
    const [playing, setPlaying] = useState(false)
    const [loadState, setLoadState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
    const [loadError, setLoadError] = useState('')
    const [motionGroup, setMotionGroup] = useState('all')
    const [motionQuery, setMotionQuery] = useState('')
    const [motionLimit, setMotionLimit] = useState(60)
    const selectedMotion = clips.find(c => c.id === motionId)

    // ---- 评审记录 ----
    const [records, setRecords] = useState<Record<string, ReviewRecord>>(loadStoredRecords)
    const [copied, setCopied] = useState(false)

    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const rafRef = useRef<number>(0)
    const loadedRef = useRef<LoadedClip | null>(null)
    const loadedForRef = useRef('')
    const playingRef = useRef(false)
    const pendingPlayMotionRef = useRef<string | null>(null)
    const optsRef = useRef({ anchor: motionAnchor, size: motionSize, speed: motionSpeed, blend: motionBlend, loop: motionLoop })
    optsRef.current = { anchor: motionAnchor, size: motionSize, speed: motionSpeed, blend: motionBlend, loop: motionLoop }

    const uiGroups = useMemo(() => Array.from(new Set(UI_CANDIDATES.map(c => c.group))), [])
    const filteredUi = useMemo(() => {
        const q = uiQuery.trim().toLowerCase()
        return UI_CANDIDATES.filter(c => {
            if (uiGroup !== 'all' && c.group !== uiGroup) return false
            if (!q) return true
            return `${c.name} ${c.group} ${c.tags.join(' ')} ${c.note}`.toLowerCase().includes(q)
        })
    }, [uiGroup, uiQuery])

    const motionGroups = useMemo(() => Array.from(new Set(clips.map(c => c.group))), [clips])
    const filteredMotion = useMemo(() => {
        const q = motionQuery.trim().toLowerCase()
        return clips.filter(c => {
            if (motionGroup !== 'all' && c.group !== motionGroup) return false
            if (!q) return true
            return `${c.name} ${c.group} ${c.id} ${c.source ?? ''}`.toLowerCase().includes(q)
        })
    }, [clips, motionGroup, motionQuery])

    useEffect(() => {
        setMotionLimit(60)
    }, [motionGroup, motionQuery, clips.length])

    useEffect(() => {
        try {
            if (open) window.sessionStorage.setItem(SESSION_FLAG, '1')
        } catch { /* ignore */ }
        if (open) setEverOpened(true)
    }, [open])

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'F9') {
                e.preventDefault()
                setOpen(v => !v)
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    useEffect(() => {
        let alive = true
        fetch('/fx-review/manifest.json', { cache: 'no-store' })
            .then(async r => {
                if (!r.ok) throw new Error(`HTTP ${r.status}`)
                const text = await r.text()
                if (text.trimStart().startsWith('<')) {
                    throw new Error('返回了 HTML 而不是 JSON：dev server 启动时缓存了 public 目录，请重启 npm run dev 后刷新')
                }
                return JSON.parse(text) as RawManifest
            })
            .then((data: RawManifest) => {
                if (!alive) return
                const list = Array.isArray(data?.clips)
                    ? data.clips.filter((c): c is MotionClip => !!c && typeof c.id === 'string'
                        && ((Array.isArray(c.frames) && c.frames.length > 0) || (typeof c.sheet === 'string' && typeof c.atlas === 'string')))
                    : []
                setManifestError(list.length === 0 ? 'manifest.json 里没有可用动效条目' : '')
                setClips(list)
                setMotionId(prev => (prev && list.some(c => c.id === prev) ? prev : list[0]?.id ?? ''))
            })
            .catch(err => {
                if (!alive) return
                setClips([])
                setManifestError(err instanceof Error ? err.message : String(err))
            })
        return () => { alive = false }
    }, [])

    // 原位叠加：随窗口尺寸变化重新定位
    useEffect(() => {
        if (!open || tab !== 'ui' || !overlayOn || compare || selectedUi.skin) return
        const update = () => setOverlayPos(anchorPoint(overlayAnchor))
        update()
        window.addEventListener('resize', update)
        return () => window.removeEventListener('resize', update)
    }, [open, tab, overlayOn, compare, selectedUi, overlayAnchor])

    // 拖动后的面板在窗口缩小时重新夹回可视区域
    useEffect(() => {
        if (!open || !panelPos) return
        const update = () => {
            const el = panelRef.current
            if (!el) return
            const rect = el.getBoundingClientRect()
            const nx = clampToViewport(panelPos.x, 8, window.innerWidth - rect.width - 8)
            const ny = clampToViewport(panelPos.y, 8, window.innerHeight - rect.height - 8)
            if (Math.abs(nx - panelPos.x) > 0.5 || Math.abs(ny - panelPos.y) > 0.5) {
                setPanelPos({ x: nx, y: ny })
            }
        }
        update()
        window.addEventListener('resize', update)
        return () => window.removeEventListener('resize', update)
    }, [open, panelPos])

    // 选中动效变化时：读取默认落点 / 混合模式 / 循环，清掉上一段播放。
    // 从列表直接点「套用」时会先置 pendingPlayMotionRef，避免这里把刚启动的播放取消掉。
    useEffect(() => {
        if (selectedMotion && pendingPlayMotionRef.current === selectedMotion.id) {
            pendingPlayMotionRef.current = null
            setMotionAnchor(selectedMotion.anchor ?? 'center')
            setMotionBlend(selectedMotion.blend ?? 'source-over')
            setMotionLoop(selectedMotion.loop ?? true)
            setMotionSize(1)
            setMotionSpeed(1)
            return
        }
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
        playingRef.current = false
        setPlaying(false)
        loadedRef.current = null
        loadedForRef.current = ''
        setLoadState('idle')
        setLoadError('')
        if (!selectedMotion) return
        setMotionAnchor(selectedMotion.anchor ?? 'center')
        setMotionBlend(selectedMotion.blend ?? 'source-over')
        setMotionLoop(selectedMotion.loop ?? true)
        setMotionSize(1)
        setMotionSpeed(1)
    }, [selectedMotion])

    // 套皮属性：只在评审面板打开且勾选「套用」且没按住对比原版时挂到真实对局根节点
    useEffect(() => {
        const pages = Array.from(document.querySelectorAll<HTMLElement>('.game-page'))
        if (open && tab === 'ui' && selectedUi.skin && skinOn && !compare) {
            pages.forEach(p => p.setAttribute('data-review-skin', selectedUi.skin!))
        }
        return () => {
            pages.forEach(p => p.removeAttribute('data-review-skin'))
        }
    }, [open, tab, skinOn, compare, selectedUi])

    // 面板关闭 / 卸载时清掉画布与循环
    useEffect(() => {
        if (open) return
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
        playingRef.current = false
        setPlaying(false)
        const canvas = canvasRef.current
        if (canvas) {
            const ctx = canvas.getContext('2d')
            ctx?.clearRect(0, 0, canvas.width, canvas.height)
        }
    }, [open])

    useEffect(() => () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }, [])

    // 记录自动落盘
    useEffect(() => {
        try {
            window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(records))
        } catch { /* ignore */ }
    }, [records])

    const patchRecord = useCallback((key: string, patch: Partial<ReviewRecord>) => {
        setRecords(prev => {
            const current = prev[key] ?? EMPTY_REVIEW
            return { ...prev, [key]: { ...current, ...patch } }
        })
    }, [])

    const toggleVerdict = useCallback((key: string, verdict: ReviewVerdict) => {
        setRecords(prev => {
            const current = prev[key] ?? EMPTY_REVIEW
            const next: ReviewVerdict = current.verdict === verdict ? 'pending' : verdict
            return { ...prev, [key]: { ...current, verdict: next } }
        })
    }, [])

    const selectUi = useCallback((id: string, apply = false) => {
        const c = UI_CANDIDATES.find(x => x.id === id) ?? UI_CANDIDATES[0]
        setUiId(c.id)
        setCompare(false)
        setOverlayAnchor(c.anchor ?? 'center')
        if (apply) {
            setSkinOn(!!c.skin)
            setOverlayOn(!c.skin)
        } else {
            setSkinOn(false)
            setOverlayOn(false)
        }
    }, [])

    const loadClipData = useCallback(async (clip: MotionClip): Promise<LoadedClip> => {
        if (loadedForRef.current === clip.id && loadedRef.current) return loadedRef.current
        let data: LoadedClip
        if (clipIsAtlas(clip) && clip.sheet && clip.atlas) {
            const [image, res] = await Promise.all([loadImage(clip.sheet), fetch(clip.atlas)])
            if (!res.ok) throw new Error(`图集读取失败：${clip.atlas}（${res.status}）`)
            const json = (await res.json()) as AtlasJson
            const raw = json.frames ?? {}
            const frames = Object.keys(raw)
                .sort()
                .map(k => raw[k]?.frame)
                .filter((f): f is AtlasFrame => !!f && f.w > 0 && f.h > 0)
            if (!frames.length) throw new Error('图集里没有可用帧')
            data = {
                kind: 'atlas',
                image,
                frames,
                fps: json.meta?.inkfx?.fps ?? clip.fps ?? 30,
                loop: json.meta?.inkfx?.loop ?? clip.loop ?? false,
            }
        } else {
            const images = await Promise.all((clip.frames ?? []).map(src => loadImage(src)))
            if (!images.length) throw new Error('逐帧序列为空')
            data = { kind: 'frames', images }
        }
        loadedForRef.current = clip.id
        loadedRef.current = data
        return data
    }, [])

    const drawFrame = useCallback((loaded: LoadedClip, index: number, clip: MotionClip) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const dpr = window.devicePixelRatio || 1
        const W = window.innerWidth
        const H = window.innerHeight
        const cw = Math.max(1, Math.round(W * dpr))
        const ch = Math.max(1, Math.round(H * dpr))
        if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw
            canvas.height = ch
        }
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, W, H)
        const opts = optsRef.current
        const firstW = loaded.kind === 'atlas' ? loaded.frames[0].w : loaded.images[0].naturalWidth
        const firstH = loaded.kind === 'atlas' ? loaded.frames[0].h : loaded.images[0].naturalHeight
        const baseW = clip.size ?? firstW
        const baseH = baseW * (firstH / Math.max(1, firstW))
        const w = baseW * opts.size
        const h = baseH * opts.size
        const p = anchorPoint(opts.anchor)
        const dx = p.x - w / 2
        const dy = p.y - h / 2
        ctx.globalCompositeOperation = opts.blend as GlobalCompositeOperation
        if (loaded.kind === 'atlas') {
            const frame = loaded.frames[Math.min(index, loaded.frames.length - 1)]
            ctx.drawImage(loaded.image, frame.x, frame.y, frame.w, frame.h, dx, dy, w, h)
        } else {
            const img = loaded.images[Math.min(index, loaded.images.length - 1)]
            ctx.drawImage(img, dx, dy, w, h)
        }
        ctx.globalCompositeOperation = 'source-over'
    }, [])

    const stopMotion = useCallback((clear = true) => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
        playingRef.current = false
        setPlaying(false)
        const canvas = canvasRef.current
        if (clear && canvas) {
            const ctx = canvas.getContext('2d')
            ctx?.clearRect(0, 0, canvas.width, canvas.height)
        }
    }, [])

    const playMotionClip = useCallback(async (clipArg?: MotionClip) => {
        const clip = clipArg ?? selectedMotion
        if (!clip) return
        if (clipArg) {
            pendingPlayMotionRef.current = clip.id
            setMotionId(clip.id)
            const anchor = clip.anchor ?? 'center'
            const blend = clip.blend ?? 'source-over'
            const loop = clip.loop ?? true
            optsRef.current = { anchor, size: 1, speed: 1, blend, loop }
            setMotionAnchor(anchor)
            setMotionSize(1)
            setMotionSpeed(1)
            setMotionBlend(blend)
            setMotionLoop(loop)
        }
        stopMotion(false)
        let loaded: LoadedClip
        try {
            setLoadState('loading')
            setLoadError('')
            loaded = await loadClipData(clip)
            setLoadState('ready')
        } catch (err) {
            setLoadState('error')
            setLoadError(err instanceof Error ? err.message : String(err))
            return
        }
        const total = loaded.kind === 'atlas' ? loaded.frames.length : loaded.images.length
        if (!total) return
        setOpen(true)
        setTab('motion')
        playingRef.current = true
        setPlaying(true)
        const fps = Math.max(1, loaded.kind === 'atlas' ? loaded.fps : (clip.fps ?? 24))
        const start = performance.now()
        const tick = (now: number) => {
            if (!playingRef.current) return
            const opts = optsRef.current
            const duration = 1000 / Math.max(0.1, fps * opts.speed)
            const raw = Math.floor((now - start) / duration)
            if (!opts.loop && raw >= total) {
                drawFrame(loaded, total - 1, clip)
                playingRef.current = false
                setPlaying(false)
                rafRef.current = 0
                return
            }
            const idx = raw % total
            drawFrame(loaded, idx, clip)
            rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
    }, [selectedMotion, loadClipData, drawFrame, stopMotion])

    const uiKey = reviewKey('ui', selectedUi.id)
    const motionKey = selectedMotion ? reviewKey('motion', selectedMotion.id) : ''

    const onHeadPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest('button')) return
        const el = panelRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        dragRef.current = {
            pointerId: e.pointerId,
            dx: e.clientX - rect.left,
            dy: e.clientY - rect.top,
            w: rect.width,
            h: rect.height,
        }
        setPanelPos({ x: rect.left, y: rect.top })
        setDragging(true)
        e.preventDefault()
        e.currentTarget.setPointerCapture?.(e.pointerId)
    }

    const onHeadPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== e.pointerId) return
        const x = clampToViewport(e.clientX - drag.dx, 8, window.innerWidth - drag.w - 8)
        const y = clampToViewport(e.clientY - drag.dy, 8, window.innerHeight - drag.h - 8)
        setPanelPos({ x, y })
    }

    const endHeadDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== e.pointerId) return
        dragRef.current = null
        setDragging(false)
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
        }
    }

    const nameOfKey = useCallback((key: string): string => {
        const [kind, id] = key.split(':')
        if (kind === 'ui') return UI_CANDIDATES.find(c => c.id === id)?.name ?? id
        if (kind === 'motion') return clips.find(c => c.id === id)?.name ?? id
        return id
    }, [clips])

    const reviewedEntries = useMemo(() => {
        return Object.entries(records).filter(([, r]) => r.rating > 0 || r.verdict !== 'pending' || r.tags.length > 0 || r.note.trim().length > 0)
    }, [records])

    const exportJson = () => {
        const payload = {
            exportedAt: new Date().toISOString(),
            records: reviewedEntries.map(([key, r]) => ({
                key,
                kind: key.split(':')[0],
                id: key.slice(key.indexOf(':') + 1),
                name: nameOfKey(key),
                ...r,
            })),
        }
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `asset-review-${new Date().toISOString().slice(0, 10)}.json`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
    }

    const copyMarkdown = async () => {
        const lines = [
            '| 类型 | 素材 | 评分 | 结论 | 标签 | 备注 |',
            '|---|---|---|---|---|---|',
            ...reviewedEntries.map(([key, r]) => {
                const verdict = r.verdict === 'keep' ? '保留' : r.verdict === 'reject' ? '弃用' : '待定'
                return `| ${key.startsWith('ui:') ? 'UI' : '动效'} | ${nameOfKey(key)} | ${r.rating || '—'} | ${verdict} | ${r.tags.join('、') || '—'} | ${r.note.replace(/\|/g, '\\|').replace(/\n/g, ' ') || '—'} |`
            }),
        ]
        try {
            await navigator.clipboard.writeText(lines.join('\n'))
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1800)
        } catch {
            setCopied(false)
        }
    }

    const clearRecords = () => {
        if (window.confirm('清空所有素材评审记录？此操作不可撤销。')) setRecords({})
    }

    if (!open) {
        return everOpened ? (
            <button type="button" className="ar-floating-tab" onClick={() => setOpen(true)} title="素材评审（F9）">
                素材评审
            </button>
        ) : null
    }

    const totalFrames = selectedMotion ? clipFrameCount(selectedMotion) : 0

    return createPortal(
        <>
            <canvas ref={canvasRef} className="ar-motion-canvas" aria-hidden="true" />
            {tab === 'ui' && !selectedUi.skin && overlayOn && !compare && (
                <img
                    className="ar-ui-ghost"
                    src={selectedUi.src}
                    alt=""
                    draggable={false}
                    style={{
                        left: overlayPos.x,
                        top: overlayPos.y,
                        width: Math.round(selectedUi.w * previewScale),
                        height: Math.round(selectedUi.h * previewScale),
                        opacity: overlayOpacity,
                    }}
                />
            )}
            <aside
                ref={panelRef}
                className={`ar-panel${dragging ? ' dragging' : ''}`}
                style={panelPos ? { left: panelPos.x, top: panelPos.y, transform: 'none' } : undefined}
                aria-label="素材评审"
            >
                <div
                    className="ar-head"
                    onPointerDown={onHeadPointerDown}
                    onPointerMove={onHeadPointerMove}
                    onPointerUp={endHeadDrag}
                    onPointerCancel={endHeadDrag}
                >
                    <span className="ar-title">素材评审</span>
                    <span className="ar-head-hint">按住拖动 · F9 收起</span>
                    <button type="button" className="ar-close" onClick={() => setOpen(false)}>收起</button>
                </div>
                <div className="ar-tabs">
                    <button type="button" className={`ar-tab${tab === 'ui' ? ' active' : ''}`} onClick={() => setTab('ui')}>
                        UI 试装（{UI_CANDIDATES.length}）
                    </button>
                    <button type="button" className={`ar-tab${tab === 'motion' ? ' active' : ''}`} onClick={() => setTab('motion')}>
                        动效试装（{clips.length}）
                    </button>
                    <button type="button" className={`ar-tab${tab === 'records' ? ' active' : ''}`} onClick={() => setTab('records')}>
                        评审记录（{reviewedEntries.length}）
                    </button>
                </div>
                <div className="ar-body">
                    {tab === 'ui' && (
                        <>
                            <div className="ar-section-title">
                                选择 UI 候选件（{filteredUi.length}/{UI_CANDIDATES.length}）
                            </div>
                            <div className="ar-filter-row">
                                <input
                                    className="ar-search"
                                    placeholder="搜索 UI：名称 / 标签 / 说明"
                                    value={uiQuery}
                                    onChange={e => setUiQuery(e.target.value)}
                                />
                                <select className="ar-select" value={uiGroup} onChange={e => setUiGroup(e.target.value)}>
                                    <option value="all">全部分组</option>
                                    {uiGroups.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            </div>
                            {filteredUi.length === 0 ? (
                                <div className="ar-empty">没有匹配的 UI 候选，换个关键词或切回「全部分组」。</div>
                            ) : (
                                <div className="ar-list">
                                    {filteredUi.map(c => {
                                        const key = reviewKey('ui', c.id)
                                        const verdict = records[key]?.verdict ?? 'pending'
                                        return (
                                            <div key={c.id} className={`ar-item${c.id === uiId ? ' active' : ''}`}>
                                                <button
                                                    type="button"
                                                    className="ar-item-pick"
                                                    onClick={() => selectUi(c.id)}
                                                    aria-label={`选择 ${c.name}`}
                                                >
                                                    <span className="ar-thumb"><img src={c.src} alt="" draggable={false} /></span>
                                                </button>
                                                <div className="ar-item-meta">
                                                    <div className="ar-item-name-row">
                                                        <button type="button" className="ar-item-name-btn" onClick={() => selectUi(c.id)} title={c.name}>
                                                            <span className="ar-item-name-text">{c.name}</span>
                                                            {!c.skin && <span className="ar-item-tag">原位叠加</span>}
                                                        </button>
                                                        <span className="ar-item-actions">
                                                            <button
                                                                type="button"
                                                                className="ar-mini apply"
                                                                onClick={() => selectUi(c.id, true)}
                                                                title={c.skin ? '套用到真实对局界面' : '叠到真实对局界面上预览'}
                                                            >
                                                                套用
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className={`ar-mini keep${verdict === 'keep' ? ' on' : ''}`}
                                                                onClick={() => toggleVerdict(key, 'keep')}
                                                            >
                                                                保留
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className={`ar-mini reject${verdict === 'reject' ? ' on' : ''}`}
                                                                onClick={() => toggleVerdict(key, 'reject')}
                                                            >
                                                                弃用
                                                            </button>
                                                        </span>
                                                    </div>
                                                    <button type="button" className="ar-item-sub-btn" onClick={() => selectUi(c.id)}>
                                                        {c.group} · {c.w}×{c.h}px
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                            <UiTab
                                selected={selectedUi}
                                previewScale={previewScale}
                                onPreviewScale={setPreviewScale}
                                skinOn={skinOn}
                                onSkinOn={(v) => { setSkinOn(v); if (v) setCompare(false) }}
                                overlayOn={overlayOn}
                                onOverlayOn={(v) => { setOverlayOn(v); if (v) setCompare(false) }}
                                overlayAnchor={overlayAnchor}
                                onOverlayAnchor={setOverlayAnchor}
                                overlayOpacity={overlayOpacity}
                                onOverlayOpacity={setOverlayOpacity}
                                compare={compare}
                                onCompare={setCompare}
                            >
                                <div className="ar-section-title">给这件素材打分</div>
                                <ReviewBox
                                    record={records[uiKey] ?? EMPTY_REVIEW}
                                    extraTags={selectedUi.tags}
                                    onChange={(patch) => patchRecord(uiKey, patch)}
                                />
                            </UiTab>
                        </>
                    )}

                    {tab === 'motion' && (
                        <>
                            <div className="ar-section-title">
                                动效清单（{filteredMotion.length}/{clips.length}）
                                {' '}
                                <span className="ar-inline-hint">含 InkFX 墨谱 132 式（Apache-2.0）</span>
                            </div>
                            {clips.length === 0 ? (
                                <div className="ar-empty">
                                    没读到 /fx-review/manifest.json。<br />
                                    {manifestError && <><span style={{ color: 'var(--vermilion-400)' }}>{manifestError}</span><br /></>}
                                    把候选动效按 README 放入 client/public/fx-review 并登记后刷新。
                                </div>
                            ) : (
                                <>
                                    <div className="ar-filter-row">
                                        <input
                                            className="ar-search"
                                            placeholder="搜索动效：招式名 / slug / 分类"
                                            value={motionQuery}
                                            onChange={e => setMotionQuery(e.target.value)}
                                        />
                                        <select className="ar-select" value={motionGroup} onChange={e => setMotionGroup(e.target.value)}>
                                            <option value="all">全部分类</option>
                                            {motionGroups.map(g => <option key={g} value={g}>{g}</option>)}
                                        </select>
                                    </div>
                                    {filteredMotion.length === 0 ? (
                                        <div className="ar-empty">没有匹配的动效，换个关键词或切回「全部分类」。</div>
                                    ) : (
                                        <div className="ar-list">
                                            {filteredMotion.slice(0, motionLimit).map(c => {
                                                const key = reviewKey('motion', c.id)
                                                const verdict = records[key]?.verdict ?? 'pending'
                                                return (
                                                    <div key={c.id} className={`ar-item${c.id === motionId ? ' active' : ''}`}>
                                                        <button
                                                            type="button"
                                                            className="ar-item-pick"
                                                            onClick={() => setMotionId(c.id)}
                                                            aria-label={`选择 ${c.name}`}
                                                        >
                                                            {clipIsAtlas(c) ? (
                                                                <span
                                                                    className="ar-thumb ar-atlas-thumb"
                                                                    style={{
                                                                        backgroundImage: `url(${c.sheet})`,
                                                                        backgroundSize: c.sheetW && c.size
                                                                            ? `${Math.round(c.sheetW * (46 / c.size))}px ${Math.round((c.sheetH ?? c.sheetW) * (46 / c.size))}px`
                                                                            : 'auto',
                                                                    }}
                                                                />
                                                            ) : (
                                                                <span className="ar-thumb"><img src={c.frames?.[0]} alt="" draggable={false} /></span>
                                                            )}
                                                        </button>
                                                        <div className="ar-item-meta">
                                                            <div className="ar-item-name-row">
                                                                <button
                                                                    type="button"
                                                                    className="ar-item-name-btn"
                                                                    onClick={() => setMotionId(c.id)}
                                                                    title={c.name}
                                                                >
                                                                    <span className="ar-item-name-text">{c.name}</span>
                                                                </button>
                                                                <span className="ar-item-actions">
                                                                    <button
                                                                        type="button"
                                                                        className="ar-mini apply"
                                                                        onClick={() => { void playMotionClip(c) }}
                                                                        title="在真实对局界面上播放"
                                                                    >
                                                                        套用
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className={`ar-mini keep${verdict === 'keep' ? ' on' : ''}`}
                                                                        onClick={() => toggleVerdict(key, 'keep')}
                                                                    >
                                                                        保留
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className={`ar-mini reject${verdict === 'reject' ? ' on' : ''}`}
                                                                        onClick={() => toggleVerdict(key, 'reject')}
                                                                    >
                                                                        弃用
                                                                    </button>
                                                                </span>
                                                            </div>
                                                            <button type="button" className="ar-item-sub-btn" onClick={() => setMotionId(c.id)}>
                                                                {c.group} · {clipFrameCount(c) || '?'} 帧 · {c.fps ?? 30}fps{c.loop ? ' · 循环' : ''}
                                                            </button>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            {filteredMotion.length > motionLimit && (
                                                <button type="button" className="ar-btn" onClick={() => setMotionLimit(n => n + 60)}>
                                                    显示更多（还有 {filteredMotion.length - motionLimit} 个）
                                                </button>
                                            )}
                                        </div>
                                    )}
                                    {selectedMotion && (
                                        <>
                                            <div className="ar-card">
                                                <div className="ar-row" style={{ marginTop: 0 }}>
                                                    <span style={{ color: 'var(--gold-200)', fontWeight: 600 }}>{selectedMotion.name}</span>
                                                    <span style={{ marginLeft: 'auto', color: 'var(--paper-400)', fontSize: 11 }}>
                                                        {selectedMotion.source ?? selectedMotion.group}
                                                    </span>
                                                </div>
                                                <div className="ar-section-title">落点（真实对局界面位置）</div>
                                                <div className="ar-anchor-grid">
                                                    {ANCHORS.map(a => (
                                                        <button
                                                            key={a}
                                                            type="button"
                                                            className={`ar-btn${motionAnchor === a ? ' primary' : ''}`}
                                                            onClick={() => setMotionAnchor(a)}
                                                        >
                                                            {MOTION_ANCHOR_LABEL[a]}
                                                        </button>
                                                    ))}
                                                </div>
                                                <div className="ar-row">
                                                    <label>大小</label>
                                                    <input
                                                        className="ar-range"
                                                        type="range"
                                                        min="0.3"
                                                        max="2.5"
                                                        step="0.05"
                                                        value={motionSize}
                                                        onChange={e => setMotionSize(Number(e.target.value))}
                                                    />
                                                    <span>{motionSize.toFixed(2)}×</span>
                                                </div>
                                                <div className="ar-row">
                                                    <label>速度</label>
                                                    <select
                                                        className="ar-select"
                                                        value={motionSpeed}
                                                        onChange={e => setMotionSpeed(Number(e.target.value))}
                                                    >
                                                        <option value={0.5}>0.5×</option>
                                                        <option value={1}>1×</option>
                                                        <option value={1.5}>1.5×</option>
                                                        <option value={2}>2×</option>
                                                    </select>
                                                    <label style={{ marginLeft: 8 }}>混合</label>
                                                    <select
                                                        className="ar-select"
                                                        value={motionBlend}
                                                        onChange={e => setMotionBlend(e.target.value as NonNullable<MotionClip['blend']>)}
                                                    >
                                                        <option value="source-over">正常</option>
                                                        <option value="lighter">叠加（亮）</option>
                                                        <option value="screen">滤色</option>
                                                    </select>
                                                </div>
                                                <div className="ar-row">
                                                    <label>
                                                        <input
                                                            type="checkbox"
                                                            checked={motionLoop}
                                                            onChange={e => setMotionLoop(e.target.checked)}
                                                        />{' '}
                                                        循环播放
                                                    </label>
                                                    <span style={{ marginLeft: 'auto', color: 'var(--paper-400)', fontSize: 11 }}>
                                                        {loadState === 'loading' && '加载图集中…'}
                                                        {loadState === 'ready' && `${totalFrames} 帧就绪`}
                                                        {loadState === 'error' && `加载失败：${loadError}`}
                                                    </span>
                                                </div>
                                                <div className="ar-row">
                                                    <button type="button" className="ar-btn primary" onClick={() => { void playMotionClip() }}>
                                                        {playing ? '重新播放' : '在真实界面上播放'}
                                                    </button>
                                                    <button type="button" className="ar-btn" onClick={() => stopMotion(true)}>
                                                        清除画面
                                                    </button>
                                                </div>
                                                {selectedMotion.note && <p className="ar-note">{selectedMotion.note}</p>}
                                                <p className="ar-note">
                                                    播放时画布盖在真实牌桌上、不拦截鼠标；可同时点击面板切换落点/大小，观察与界面元素的叠放关系。
                                                    {clipIsAtlas(selectedMotion) ? ' InkFX 图集按 sheet.json 的帧序与 fps 播放，默认不循环。' : ''}
                                                </p>
                                            </div>
                                            {motionKey && (
                                                <>
                                                    <div className="ar-section-title">给这段动效打分</div>
                                                    <ReviewBox
                                                        record={records[motionKey] ?? EMPTY_REVIEW}
                                                        extraTags={['动效', '节奏合适', '太慢/太快', '遮挡界面', '边缘发灰', 'InkFX']}
                                                        onChange={(patch) => patchRecord(motionKey, patch)}
                                                    />
                                                </>
                                            )}
                                        </>
                                    )}
                                </>
                            )}
                        </>
                    )}

                    {tab === 'records' && (
                        <>
                            {reviewedEntries.length === 0 ? (
                                <div className="ar-empty">还没有评审记录。在 UI / 动效页打分、点选结论或写备注后会出现在这里。</div>
                            ) : (
                                reviewedEntries.map(([key, r]) => (
                                    <div className="ar-record" key={key}>
                                        <div className="ar-record-top">
                                            <span className="ar-record-name">{nameOfKey(key)}</span>
                                            <span className="ar-badge pending">{r.rating > 0 ? `${r.rating}★` : '未评分'}</span>
                                            <span className={`ar-badge ${r.verdict}`}>
                                                {r.verdict === 'keep' ? '保留' : r.verdict === 'reject' ? '弃用' : '待定'}
                                            </span>
                                        </div>
                                        <div className="ar-item-sub" style={{ whiteSpace: 'normal', marginTop: 3 }}>
                                            {key.startsWith('ui:') ? 'UI' : '动效'} · {r.tags.join('、') || '无标签'}
                                        </div>
                                        {r.note.trim() && (
                                            <div className="ar-note" style={{ whiteSpace: 'pre-wrap' }}>{r.note}</div>
                                        )}
                                    </div>
                                ))
                            )}
                        </>
                    )}
                </div>
                <div className="ar-foot">
                    <button type="button" className="ar-btn primary" onClick={exportJson} disabled={reviewedEntries.length === 0}>
                        导出 JSON
                    </button>
                    <button type="button" className="ar-btn" onClick={() => { void copyMarkdown() }} disabled={reviewedEntries.length === 0}>
                        {copied ? '已复制 Markdown' : '复制 Markdown 表格'}
                    </button>
                    <button type="button" className="ar-btn" onClick={clearRecords} disabled={reviewedEntries.length === 0}>
                        清空
                    </button>
                    <span style={{ marginLeft: 'auto', color: 'var(--ink-300)', fontSize: 11 }}>自动保存到本机</span>
                </div>
            </aside>
        </>,
        document.body,
    )
}
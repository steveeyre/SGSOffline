import { useEffect, useMemo, useState } from 'react'
import { GeneralDefinition } from 'sgsoffline-shared'
import { GENERAL_IMAGE } from '../data/generalImages'
import { useTooltip, generalTooltipContent, TooltipBubble } from './Tooltip'
import { KingdomSeal } from './KingdomSeal'
import { GeneralPoolFilter, filterGeneralPool } from './GeneralPoolFilter'
import { readStorageItem, safeStorage, writeStorageItem } from '../engine/storage-keys'
import { announceOverlayOpen } from './overlay'
import { ARCHETYPE_CATEGORIES, archetypeOf, type ArchetypeCategory } from '../engine/general-archetypes'
import './GeneralPicker.css'

interface GeneralPickerProps {
    open: boolean
    title: string
    pool: GeneralDefinition[]
    /** 场上已被选走的武将，置灰不可点 */
    usedIds: readonly string[]
    onPick: (generalId: string) => void
    onClose: () => void
}

/** 主分类分栏：直接使用 generals-tags 的流派大类（顺序同 ARCHETYPE_CATEGORIES），默认只渲染一栏，避免点将弹窗一次铺满整个武将池 */
const CATEGORY_TABS: ReadonlyArray<{ id: ArchetypeCategory; label: string }> =
    ARCHETYPE_CATEGORIES.map((c) => ({ id: c.category, label: c.category }))
const PAGE_SIZE = 60

/** 武将的流派大类；未归类的武将并入「特殊」，保证不会因缺流派从分栏里消失 */
function categoryOf(generalId: string): ArchetypeCategory {
    return archetypeOf(generalId)?.category ?? '特殊'
}
/** 记忆点将输入框上次的关键字（跨弹窗开关 / 页面刷新） */
const PICKER_QUERY_KEY = 'sgsoffline.generalPicker.query'

function readPickerQuery(): string {
    const store = safeStorage()
    return store ? (readStorageItem(store, PICKER_QUERY_KEY) ?? '') : ''
}

/** 点将弹窗：按武将流派大类分栏，栏内按 generals.ts 定义顺序列出，支持姓名/技能检索 */
export function GeneralPicker({ open, title, pool, usedIds, onPick, onClose }: GeneralPickerProps) {
    const [query, setQuery] = useState(readPickerQuery)
    const [kingdom, setKingdom] = useState('all')
    const [category, setCategory] = useState<ArchetypeCategory>('特殊')
    const [limit, setLimit] = useState(PAGE_SIZE)
    const { tooltip, onEnter, onMove, onLeave } = useTooltip(400)
    const categoryCounts = useMemo(() => {
        const counts = new Map<ArchetypeCategory, number>()
        for (const g of pool) {
            const cat = categoryOf(g.id)
            counts.set(cat, (counts.get(cat) ?? 0) + 1)
        }
        return counts
    }, [pool])

    useEffect(() => {
        const store = safeStorage()
        if (store) writeStorageItem(store, PICKER_QUERY_KEY, query)
    }, [query])

    useEffect(() => {
        if (!open) {
            setKingdom('all')
            setCategory('特殊')
            setLimit(PAGE_SIZE)
            return
        }
        announceOverlayOpen()
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [open, onClose])

    useEffect(() => {
        setLimit(PAGE_SIZE)
    }, [category, query, kingdom])

    if (!open) return null

    const used = new Set(usedIds)
    const searching = query.trim().length > 0
    const availableCategories = CATEGORY_TABS.filter((c) => (categoryCounts.get(c.id) ?? 0) > 0)
    const activeCategory = (categoryCounts.get(category) ?? 0) > 0 ? category : (availableCategories[0]?.id ?? category)
    // 空搜索时只加载当前流派；输入关键词时跨全流派检索，避免“当前栏没有这个人”的误判
    const scopedPool = searching ? pool : pool.filter((g) => categoryOf(g.id) === activeCategory)
    const list = filterGeneralPool(scopedPool, query, kingdom)
    const shown = list.slice(0, limit)

    return (
        <div className="gp-mask" onClick={onClose}>
            <div className="gp-panel" onClick={(e) => e.stopPropagation()}>
                <div className="gp-head">
                    <div className="gp-title">{title}</div>
                    <GeneralPoolFilter
                        pool={searching ? pool : scopedPool}
                        query={query}
                        onQuery={setQuery}
                        kingdom={kingdom}
                        onKingdom={setKingdom}
                        compact
                    />
                    <button className="btn btn-secondary gp-close" onClick={onClose}>关闭</button>
                </div>
                <div className="gp-roles" role="tablist" aria-label="按武将流派大类筛选">
                    {availableCategories.map((c) => (
                        <button
                            key={c.id}
                            role="tab"
                            aria-selected={!searching && activeCategory === c.id}
                            className={`gp-role${!searching && activeCategory === c.id ? ' active' : ''}`}
                            onClick={() => {
                                if (searching) setQuery('')
                                setCategory(c.id)
                            }}
                        >
                            {c.label}
                            <span className="gp-role-count">{categoryCounts.get(c.id) ?? 0}</span>
                        </button>
                    ))}
                    {searching && <span className="gp-role-note">正在全部流派中搜索</span>}
                </div>
                <div className="gp-grid">
                    {shown.map((g) => {
                        const taken = used.has(g.id)
                        return (
                            <div
                                key={g.id}
                                className={`gp-card ${taken ? 'used' : 'selectable'}`}
                                onClick={() => {
                                    if (!taken) onPick(g.id)
                                }}
                                onMouseEnter={(e) => onEnter(e, generalTooltipContent(g))}
                                onMouseMove={onMove}
                                onMouseLeave={onLeave}
                            >
                                <KingdomSeal kingdom={g.kingdom} className="gp-kingdom" />
                                {GENERAL_IMAGE[g.id]
                                    ? <img
                                        src={GENERAL_IMAGE[g.id]}
                                        alt={g.name}
                                        className="gp-portrait" loading="lazy" decoding="async"
                                        onError={(e) => { e.currentTarget.style.display = 'none' }}
                                    />
                                    : <span className="gp-avatar">{g.name[0]}</span>}
                                <span className="gp-name">{g.name}</span>
                                <span className="gp-hp">{'♥'.repeat(Math.max(1, g.maxHp))}</span>
                                <span className="gp-skills">{g.skills.map((s) => s.name).join(' · ')}</span>
                                {taken && <span className="gp-taken">已被选</span>}
                            </div>
                        )
                    })}
                    {list.length === 0 && <div className="gp-empty">没有匹配的武将<br />清空搜索、切换势力或流派</div>}
                    {shown.length < list.length && (
                        <button
                            className="btn btn-secondary gp-more"
                            onClick={() => setLimit((n) => n + PAGE_SIZE)}
                        >
                            加载更多（剩余 {list.length - shown.length} 人）
                        </button>
                    )}
                </div>
                <TooltipBubble tooltip={tooltip} />
            </div>
        </div>
    )
}

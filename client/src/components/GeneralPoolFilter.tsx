/**
 * 选将池的公共筛选条：关键字（姓名 / 技能名 / id）+ 势力。
 * 统率选将、4v4 BP、斗地主/欢乐成双选将页与点将弹窗共用同一套过滤口径，
 * 避免各页各写一份、搜索结果不一致。
 */
import type { GeneralDefinition } from 'sgsoffline-shared'
import './GeneralPoolFilter.css'

const KINGDOM_ORDER = ['wei', 'shu', 'wu', 'qun', 'shen']
const KINGDOM_LABEL: Record<string, string> = {
    wei: '魏',
    shu: '蜀',
    wu: '吴',
    qun: '群',
    shen: '神',
}

export function filterGeneralPool(
    pool: readonly GeneralDefinition[],
    query: string,
    kingdom: string,
): GeneralDefinition[] {
    const keyword = query.trim().toLowerCase()
    return pool.filter((g) => {
        if (kingdom !== 'all' && g.kingdom !== kingdom) return false
        if (!keyword) return true
        if (g.name.toLowerCase().includes(keyword) || g.id.toLowerCase().includes(keyword)) return true
        return g.skills.some((s) => s.name.toLowerCase().includes(keyword))
    })
}

interface GeneralPoolFilterProps {
    pool: readonly GeneralDefinition[]
    query: string
    onQuery: (value: string) => void
    kingdom: string
    onKingdom: (value: string) => void
    compact?: boolean
}

export function GeneralPoolFilter(props: GeneralPoolFilterProps) {
    const { pool, query, onQuery, kingdom, onKingdom, compact } = props
    const present = new Map<string, number>()
    for (const g of pool) present.set(g.kingdom, (present.get(g.kingdom) ?? 0) + 1)
    const kingdoms = KINGDOM_ORDER.filter((k) => present.has(k))
    return (
        <div className={`gpf${compact ? ' gpf-compact' : ''}`}>
            <input
                className="gpf-input"
                value={query}
                placeholder="搜索武将 / 技能"
                aria-label="搜索武将或技能"
                onChange={(e) => onQuery(e.target.value)}
            />
            {kingdoms.length > 1 && (
                <div className="gpf-kings" role="group" aria-label="按势力筛选">
                    <button
                        className={`gpf-king${kingdom === 'all' ? ' active' : ''}`}
                        onClick={() => onKingdom('all')}
                    >
                        全部
                    </button>
                    {kingdoms.map((k) => (
                        <button
                            key={k}
                            className={`gpf-king gpf-king-${k}${kingdom === k ? ' active' : ''}`}
                            onClick={() => onKingdom(kingdom === k ? 'all' : k)}
                        >
                            {KINGDOM_LABEL[k] ?? k}
                            <span className="gpf-king-count">{present.get(k)}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
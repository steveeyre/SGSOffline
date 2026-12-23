/**
 * 斗地主 / 欢乐成双共用的选将页。
 *
 * 两个模式的选将流程完全一致（每席一池、奇技候选、点将弹窗、确认按钮），
 * 差异只有席位数量、席位标签/样式和派发函数，因此页面主体放在这里，
 * 各模式只留一层薄包装。
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GamePhase, GeneralDefinition, OddityOption } from 'sgsoffline-shared'
import { useGameStore } from '../store/gameStore'
import { GENERAL_IMAGE } from '../data/generalImages'
import { useTooltip, generalTooltipContent, TooltipBubble } from '../components/Tooltip'
import { GeneralPicker } from '../components/GeneralPicker'
import { KingdomSeal } from '../components/KingdomSeal'
import { filterGeneralPool } from '../components/GeneralPoolFilter'
import { OddityPicker } from '../components/OddityPicker'
import ExitHomeButton from '../components/ExitHomeButton'
import { oddityCatalog } from '../engine/oddity'

export interface PickDispatch {
    pick: (seat: number, generalId: string) => void
    confirm: (seat: number, generalId: string, oddityId: string) => void
    pointPick: (seat: number, generalId: string, oddityId?: string) => void
}

/** 斗地主与欢乐成双的选将态结构相同 */
export interface PickBoardView {
    pools: GeneralDefinition[][]
    picked: (string | null)[]
    oddities?: OddityOption[][]
    oddityPicked?: (string | null)[]
}

export interface ModePickPageProps {
    title: string
    emptyText: string
    seatLabels: string[]
    columnsExtraClassName?: string
    /** 席位专属样式（阵营 / 地主农民），mine / rival 由本组件追加 */
    columnClassName: (seat: number) => string
    seatOwner: (seat: number) => string
    /** 人类可操作的席位；左右手对弈时本组件会放开全部席位 */
    mySeats: number[]
    pick: PickBoardView | null
    oddityMode: boolean
    pointPool: GeneralDefinition[]
    dispatch: PickDispatch
}

function oddityTooltip(o: OddityOption) {
    return {
        title: `奇技 · ${o.skillName}`,
        items: [{ name: o.sourceGeneralName, desc: o.description }],
    }
}

export default function ModePickPage({
    title,
    emptyText,
    seatLabels,
    columnsExtraClassName,
    columnClassName,
    seatOwner,
    mySeats,
    pick,
    oddityMode,
    pointPool,
    dispatch,
}: ModePickPageProps) {
    const navigate = useNavigate()
    const hotseat = useGameStore((s) => s.hotseat)
    const phase = useGameStore((s) => s.gameState?.phase)
    // 标准模式：一次点击高亮，再点同一张提交；奇技模式：单击只高亮，由“确认”按钮提交
    const [pendingPick, setPendingPick] = useState<Record<number, string>>({})
    const [pendingOddity, setPendingOddity] = useState<Record<number, string>>({})
    // 每席独立的选将筛选（关键字 / 势力），只影响人类可操作席位的牌池
    const [filters, setFilters] = useState<Record<number, { q: string; k: string }>>({})
    // 点将弹窗当前服务哪个席位；pointSeats 记录该席位的武将来自点将（确认时走点将提交）
    const [pointSeat, setPointSeat] = useState<number | null>(null)
    const [pointSeats, setPointSeats] = useState<Record<number, boolean>>({})
    const oddityPool = useMemo(() => oddityCatalog(), [])
    // 奇技任选弹窗当前服务哪个席位
    const [oddityPickerSeat, setOddityPickerSeat] = useState<number | null>(null)
    const { tooltip, onEnter, onMove, onLeave } = useTooltip(400)

    useEffect(() => {
        if (phase === GamePhase.PLAYING) navigate('/game', { replace: true })
    }, [phase, navigate])

    if (!pick) {
        return (
            <div className="landlord-pick-page">
                <div className="landlord-pick-empty">
                    {emptyText}
                    <button className="btn btn-secondary" onClick={() => navigate('/')}>返回首页</button>
                </div>
            </div>
        )
    }

    const isHumanSeat = (seat: number) => hotseat || mySeats.includes(seat)
    const allPicked = pick.picked.every((id) => id !== null)
    const oddities = pick.oddities
    const oddityPicked = pick.oddityPicked
    const usedIds = pick.picked.filter((id): id is string => !!id)
    const nameById = new Map(pointPool.map((g) => [g.id, g.name]))
    const nameOf = (id: string) => nameById.get(id) ?? id
    const oddityNameOf = (skillId: string) =>
        oddityPool.find((o) => o.skillId === skillId)?.skillName ?? skillId

    /** 标准模式：一次点击高亮，二次点击确认；奇技模式：只高亮 */
    function pickCard(seat: number, generalId: string): void {
        if (oddityMode) {
            setPendingPick((prev) => ({ ...prev, [seat]: generalId }))
            return
        }
        if (pendingPick[seat] !== generalId) {
            setPendingPick((prev) => ({ ...prev, [seat]: generalId }))
            return
        }
        setPendingPick((prev) => {
            const next = { ...prev }
            delete next[seat]
            return next
        })
        dispatch.pick(seat, generalId)
    }

    function pickOddity(seat: number, skillId: string): void {
        setPendingOddity((prev) => ({ ...prev, [seat]: skillId }))
    }

    function confirmSeat(seat: number): void {
        const generalId = pendingPick[seat]
        const oddityId = pendingOddity[seat]
        if (!generalId || !oddityId) return
        setPendingPick((prev) => {
            const next = { ...prev }
            delete next[seat]
            return next
        })
        setPendingOddity((prev) => {
            const next = { ...prev }
            delete next[seat]
            return next
        })
        if (pointSeats[seat]) {
            dispatch.pointPick(seat, generalId, oddityId)
        } else {
            dispatch.confirm(seat, generalId, oddityId)
        }
        setPointSeats((prev) => {
            const next = { ...prev }
            delete next[seat]
            return next
        })
    }

    /** 点将选中：奇技模式只记录为待确认，标准模式直接提交 */
    function handlePointPick(seat: number, generalId: string): void {
        setPointSeat(null)
        if (oddityMode) {
            setPointSeats((prev) => ({ ...prev, [seat]: true }))
            setPendingPick((prev) => ({ ...prev, [seat]: generalId }))
            return
        }
        dispatch.pointPick(seat, generalId)
    }

    return (
        <div className={`landlord-pick-page ${oddityMode ? 'oddity-mode' : ''}`}>
            <div className="landlord-pick-title">
                {title}{oddityMode ? '（奇技模式）' : ''}
            </div>
            <ExitHomeButton className="landlord-pick-exit" />

            <div className={`landlord-pick-columns ${columnsExtraClassName ?? ''}`}>
                {pick.pools.map((pool, seat) => {
                    const mine = isHumanSeat(seat)
                    const pickedId = pick.picked[seat]
                    const pendingId = mine ? pendingPick[seat] : undefined
                    const pendingSkill = mine ? pendingOddity[seat] : undefined
                    const pickedSkill = oddityPicked?.[seat]
                    const options = oddities?.[seat] ?? []
                    const f = filters[seat] ?? { q: '', k: 'all' }
                    const visiblePool = mine ? filterGeneralPool(pool, f.q, f.k) : pool
                    const setFilter = (patch: Partial<{ q: string; k: string }>) => {
                        setFilters((prev) => ({ ...prev, [seat]: { ...(prev[seat] ?? { q: '', k: 'all' }), ...patch } }))
                    }
                    return (
                        <div
                            key={seat}
                            className={`landlord-pick-column ${columnClassName(seat)} ${mine ? 'mine' : 'rival'}`}
                        >
                            <div className="landlord-pick-seat">
                                <span>{seatLabels[seat]}</span>
                                <span className="landlord-pick-seat-right">
                                    {mine && !pickedId && !allPicked && (
                                        <button className="gp-open" onClick={() => setPointSeat(seat)}>点将</button>
                                    )}
                                    <span className="landlord-pick-owner">{seatOwner(seat)}</span>
                                </span>
                            </div>
                            {mine ? (
                                <>
                                    <div className="landlord-pick-filter">
                                        <input
                                            className="lpc-filter-input"
                                            value={f.q}
                                            placeholder="搜索武将 / 技能"
                                            aria-label="搜索武将或技能"
                                            onChange={(e) => setFilter({ q: e.target.value })}
                                        />
                                        <select
                                            className="lpc-filter-kingdom"
                                            value={f.k}
                                            aria-label="按势力筛选"
                                            onChange={(e) => setFilter({ k: e.target.value })}
                                        >
                                            <option value="all">全部</option>
                                            <option value="wei">魏</option>
                                            <option value="shu">蜀</option>
                                            <option value="wu">吴</option>
                                            <option value="qun">群</option>
                                            <option value="shen">神</option>
                                        </select>
                                        <span className="lpc-filter-count" title="显示 / 全部">
                                            {visiblePool.length}/{pool.length}
                                        </span>
                                    </div>
                                    <div className="landlord-pick-cards">
                                        {visiblePool.map((g, i) => {
                                            const isPicked = pickedId === g.id
                                            const isPending = !pickedId && pendingId === g.id
                                            const selectable = !pickedId && !allPicked
                                            return (
                                                <div
                                                    key={g.id}
                                                    className={`landlord-pick-card ${isPicked ? 'picked' : ''} ${isPending ? 'selected' : ''} ${selectable ? 'selectable' : ''}`}
                                                    style={isPending ? undefined : { animationDelay: `${Math.min(i, 8) * 0.03}s` }}
                                                    onClick={() => {
                                                        if (!selectable) return
                                                        pickCard(seat, g.id)
                                                    }}
                                                    onMouseEnter={(e) => onEnter(e, generalTooltipContent(g))}
                                                    onMouseMove={onMove}
                                                    onMouseLeave={onLeave}
                                                >
                                                    <div className="lpc-portrait">
                                                        <KingdomSeal kingdom={g.kingdom} className="lpc-kingdom" />
                                                        {GENERAL_IMAGE[g.id]
                                                            ? <img src={GENERAL_IMAGE[g.id]} alt={g.name} className="lpc-portrait-img" loading="lazy" decoding="async"
                                                                onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                                            : <span className="lpc-avatar">{g.name[0]}</span>}
                                                        <span className="lpc-name">{g.name}</span>
                                                        <span className="lpc-hp">{'♥'.repeat(Math.max(1, g.maxHp))}</span>
                                                        {isPicked && <div className="landlord-pick-badge">已选</div>}
                                                        {isPending && <div className="landlord-pick-badge pending">
                                                            {oddityMode ? '已选中' : '再点确定'}
                                                        </div>}
                                                    </div>
                                                </div>
                                            )
                                        })}
                                        {visiblePool.length === 0 && (
                                            <div className="lpc-filter-empty">没有匹配的武将<br />清空搜索或切回「全部」</div>
                                        )}
                                    </div>
                                    {oddityMode && (
                                        <div className="oddity-block">
                                            <div className="oddity-label">
                                                <span>奇技</span>
                                                {!pickedSkill && !allPicked && (
                                                    <button
                                                        className="gp-open"
                                                        onClick={() => setOddityPickerSeat(seat)}
                                                    >任选</button>
                                                )}
                                            </div>
                                            <div className="oddity-list">
                                                {options.map((o) => {
                                                    const isPending = !pickedSkill && pendingSkill === o.skillId
                                                    const isTaken = !!pickedSkill && pickedSkill === o.skillId
                                                    return (
                                                        <div
                                                            key={o.skillId}
                                                            className={`oddity-card ${isPending ? 'selected' : ''} ${isTaken ? 'taken' : ''} ${!pickedSkill && !allPicked ? 'selectable' : ''}`}
                                                            onClick={() => {
                                                                if (pickedSkill || allPicked) return
                                                                pickOddity(seat, o.skillId)
                                                            }}
                                                            onMouseEnter={(e) => onEnter(e, oddityTooltip(o))}
                                                            onMouseMove={onMove}
                                                            onMouseLeave={onLeave}
                                                        >
                                                            <div className="oddity-head">
                                                                <span className="oddity-name">{o.skillName}</span>
                                                                <span className="oddity-source">{o.sourceGeneralName}</span>
                                                            </div>
                                                            <div className="oddity-desc">{o.description}</div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                            {!pickedId && (
                                                <button
                                                    className="btn btn-primary oddity-confirm"
                                                    disabled={!pendingId || !pendingSkill}
                                                    onClick={() => confirmSeat(seat)}
                                                >确认</button>
                                            )}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="landlord-pick-hidden">
                                    <div className="landlord-pick-hidden-mark">？</div>
                                    <div className="landlord-pick-hidden-text">
                                        {pickedId ? '对手已选定武将' : '对手正在选将…'}
                                    </div>
                                </div>
                            )}
                            <div className="landlord-pick-status">
                                {mine
                                    ? pickedId
                                        ? `已选：${nameOf(pickedId)}`
                                            + (pickedSkill ? ` · 奇技 ${oddityNameOf(pickedSkill)}` : '')
                                        : oddityMode
                                            ? `${pendingId ? `武将 ${nameOf(pendingId)}` : '请选武将'}`
                                                + ` ／ ${pendingSkill ? `奇技 ${oddityNameOf(pendingSkill)}` : '请选奇技'}`
                                                + '，选好后点确认'
                                            : pendingId
                                                ? `待确认：${nameOf(pendingId)}（再点一次确定）`
                                                : '点一次高亮，再点一次确认'
                                    : pickedId ? '对手已锁定' : '等待对手选将…'}
                            </div>
                        </div>
                    )
                })}
            </div>

            <GeneralPicker
                open={pointSeat !== null}
                title={pointSeat === null ? '点将' : `点将 · ${seatLabels[pointSeat]}`}
                pool={pointPool}
                usedIds={usedIds}
                onPick={(id) => {
                    if (pointSeat !== null) handlePointPick(pointSeat, id)
                }}
                onClose={() => setPointSeat(null)}
            />

            <OddityPicker
                open={oddityPickerSeat !== null}
                title={oddityPickerSeat === null ? '奇技任选' : `奇技任选 · ${seatLabels[oddityPickerSeat]}`}
                pool={oddityPool}
                usedIds={oddityPicked ? oddityPicked.filter((id): id is string => !!id) : []}
                onPick={(skillId) => {
                    if (oddityPickerSeat === null) return
                    setPendingOddity((prev) => ({ ...prev, [oddityPickerSeat]: skillId }))
                    setOddityPickerSeat(null)
                }}
                onClose={() => setOddityPickerSeat(null)}
            />

            <TooltipBubble tooltip={tooltip} />
        </div>
    )
}

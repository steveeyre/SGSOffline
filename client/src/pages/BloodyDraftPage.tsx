import { useEffect, useMemo, useState } from 'react'
import { Faction, type GeneralDefinition } from 'sgsoffline-shared'
import { useGameStore } from '../store/gameStore'
import { emit } from '../actions'
import { getGeneralById } from '../engine/generals'
import { GENERAL_IMAGE } from '../data/generalImages'
import { useTooltip, generalTooltipContent, TooltipBubble } from '../components/Tooltip'
import { KingdomSeal } from '../components/KingdomSeal'
import { GeneralPoolFilter, filterGeneralPool } from '../components/GeneralPoolFilter'
import ExitHomeButton from '../components/ExitHomeButton'
import {
    BLOODY_BAN_SEQUENCE,
    BLOODY_PICK_SEQUENCE,
    bloodyDraftStage,
    bloodyTurnBlockRemaining,
    BLOODY_SEATS_PER_SIDE,
} from '../modes/BloodyBattle/bloody-draft'
import '../modes/FightTheLandlord/LandlordPickPage.css'
import './FourDraftPage.css'

function factionLabel(side: Faction): string {
    return side === Faction.WARM ? '暖色' : '冷色'
}

function generalOf(id: string | null | undefined): GeneralDefinition | undefined {
    return id ? getGeneralById(id) : undefined
}

export default function BloodyDraftPage() {
    const gameState = useGameStore((s) => s.gameState)
    const myFaction = useGameStore((s) => s.myFaction)
    const hotseat = useGameStore((s) => s.hotseat)
    const draft = gameState?.bloodyDraft
    const humanSide = gameState?.bloodyHumanSide ?? myFaction ?? Faction.WARM
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [kingdom, setKingdom] = useState('all')
    const [deploySide, setDeploySide] = useState<Faction>(() => (hotseat ? Faction.WARM : humanSide))
    const [lineups, setLineups] = useState<Record<Faction, string[]>>({
        [Faction.WARM]: [],
        [Faction.COOL]: [],
    })
    const { tooltip, onEnter, onMove, onLeave } = useTooltip(400)

    const stage = draft ? bloodyDraftStage(draft) : undefined
    const turnKey = draft
        ? `${stage}:${draft.banCursor}:${draft.pickCursor}:${draft.deployReady[Faction.WARM] ? 1 : 0}${draft.deployReady[Faction.COOL] ? 1 : 0}`
        : ''
    useEffect(() => { setSelectedId(null) }, [turnKey])
    // 热座布阵：一方提交后自动切到尚未提交的一方；单机始终是自己的阵营
    useEffect(() => {
        if (!draft) return
        if (stage !== 'deploy') {
            if (hotseat && draft.banCursor >= BLOODY_BAN_SEQUENCE.length && draft.pickCursor >= BLOODY_PICK_SEQUENCE.length) {
                setDeploySide(Faction.WARM)
            } else {
                setDeploySide(hotseat ? (myFaction ?? Faction.WARM) : humanSide)
            }
            return
        }
        if (hotseat) {
            if (draft.deployReady[Faction.WARM] && !draft.deployReady[Faction.COOL]) setDeploySide(Faction.COOL)
            else if (draft.deployReady[Faction.COOL] && !draft.deployReady[Faction.WARM]) setDeploySide(Faction.WARM)
        } else {
            setDeploySide(humanSide)
        }
    }, [stage, hotseat, hotseat ? myFaction : humanSide, draft?.deployReady[Faction.WARM], draft?.deployReady[Faction.COOL]])

    const turn = useMemo(() => {
        if (!draft || !stage) return null
        if (stage === 'ban') {
            return { side: BLOODY_BAN_SEQUENCE[draft.banCursor], index: draft.banCursor, total: BLOODY_BAN_SEQUENCE.length }
        }
        if (stage === 'pick') {
            return { side: BLOODY_PICK_SEQUENCE[draft.pickCursor], index: draft.pickCursor, total: BLOODY_PICK_SEQUENCE.length }
        }
        return null
    }, [draft, stage])

    if (!gameState || !draft || !stage) {
        return (
            <div className="landlord-pick-page four-draft-page">
                <div className="landlord-pick-empty">
                    没有进行中的血战到底禁选布阵
                    <ExitHomeButton />
                </div>
            </div>
        )
    }

    const displaySide = stage === 'deploy'
        ? (hotseat ? deploySide : humanSide)
        : (turn?.side ?? humanSide)
    const canAct = stage === 'ban' || stage === 'pick'
        ? (!!turn && (hotseat || turn.side === humanSide))
        : stage === 'deploy' && !draft.deployReady[displaySide]
    const bannedSet = new Set(draft.banned)
    const bothPicked = [...draft.picked[Faction.WARM], ...draft.picked[Faction.COOL]]
    const pickedSet = new Set(bothPicked)
    const candidates = draft.candidates
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)
    const pickCandidates = candidates.filter((g) => !bannedSet.has(g.id))
    const deployPool = draft.picked[displaySide]
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)
    const rawPool = stage === 'deploy' ? deployPool : stage === 'pick' ? pickCandidates : candidates
    const filteredPool = stage === 'deploy' ? rawPool : filterGeneralPool(rawPool, query, kingdom)
    const selectedGeneral = selectedId ? getGeneralById(selectedId) : undefined
    const remaining = bloodyTurnBlockRemaining(draft)

    const pickedNow = draft.picked
    function clickCard(id: string) {
        if (!canAct) return
        if (stage === 'deploy') {
            if (!pickedNow[displaySide].includes(id)) return
            setLineups((prev) => {
                const side = displaySide
                const cur = prev[side]
                if (cur.includes(id)) return { ...prev, [side]: cur.filter((x) => x !== id) }
                if (cur.length >= BLOODY_SEATS_PER_SIDE) return prev
                return { ...prev, [side]: [...cur, id] }
            })
            return
        }
        if (selectedId === id) {
            if (stage === 'ban') emit.bloodyBan(id)
            else emit.bloodyPick(id)
            setSelectedId(null)
            return
        }
        setSelectedId(id)
    }

    function confirm() {
        if (!canAct) return
        if (stage === 'deploy') {
            const submit = lineups[displaySide]
            if (submit.length !== BLOODY_SEATS_PER_SIDE) return
            emit.bloodyDeploy(displaySide, [...submit])
            setLineups((prev) => ({ ...prev, [displaySide]: [] }))
            setSelectedId(null)
            return
        }
        if (!selectedId) return
        if (stage === 'ban') emit.bloodyBan(selectedId)
        else emit.bloodyPick(selectedId)
        setSelectedId(null)
    }

    const canConfirm = stage === 'deploy'
        ? canAct && lineups[displaySide].length === BLOODY_SEATS_PER_SIDE
        : !!selectedId && canAct

    return (
        <div className="landlord-pick-page four-draft-page">
            <div className="four-draft-title">
                <span className="four-draft-title-main">血战到底 · 禁选与同时布阵{hotseat ? '（本地对战）' : ''}</span>
                <span className="four-draft-title-sub">
                    冷色 1–4 号位 · 暖色 5–8 号位 · 累计阵亡 6 名武将判负
                </span>
            </div>
            <ExitHomeButton className="landlord-pick-exit" />

            <div className="four-draft-status">
                <span className={`four-draft-side ${displaySide === Faction.WARM ? 'warm' : 'cool'}`}>
                    {factionLabel(displaySide)} · {stage === 'ban' ? '禁将' : stage === 'pick' ? '选将' : '布阵'}
                </span>
                {turn && (
                    <span className="four-draft-hint">
                        第 {turn.index + 1} / {turn.total} 步
                        {remaining > 1 ? ` · 本方连续 ${remaining} 步` : ''}
                        {stage === 'ban' ? ' · 选择一名武将禁用' : ' · 选择一名武将加入本方 9 人名单'}
                    </span>
                )}
                {stage === 'deploy' && (
                    <span className="four-draft-hint">
                        {draft.deployReady[displaySide]
                            ? '己方布阵已提交，等待对方提交后亮出'
                            : `点选本方已选武将组成 ${factionLabel(displaySide)} 的 4 席（按 1–4 席顺序），一次提交`}
                    </span>
                )}
                {hotseat && stage === 'deploy' && (
                    <span style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                            className="btn btn-secondary"
                            disabled={draft.deployReady[Faction.COOL] || deploySide === Faction.COOL}
                            onClick={() => setDeploySide(Faction.COOL)}
                        >切换冷色布阵</button>
                        <button
                            className="btn btn-secondary"
                            disabled={draft.deployReady[Faction.WARM] || deploySide === Faction.WARM}
                            onClick={() => setDeploySide(Faction.WARM)}
                        >切换暖色布阵</button>
                    </span>
                )}
                {!canAct && turn && (
                    <span className="four-draft-wait">等待{factionLabel(turn.side)}行动…</span>
                )}
                <span className="four-draft-counts">
                    已禁 {draft.banCursor} / {BLOODY_BAN_SEQUENCE.length}
                    {' · '}已选 暖 {draft.picked[Faction.WARM].length} / 冷 {draft.picked[Faction.COOL].length} / 9
                    {' · '}布阵 {draft.deployReady[Faction.WARM] ? '暖✓' : '暖…'} {draft.deployReady[Faction.COOL] ? '冷✓' : '冷…'}
                </span>
            </div>

            <div className="four-seat-strip">
                {Array.from({ length: 8 }, (_, seat) => {
                    const faction = seat < 4 ? Faction.COOL : Faction.WARM
                    const slot = seat % 4
                    const revealedId = draft.deploy[faction]?.[slot]
                    const localId = stage === 'deploy' && faction === displaySide ? lineups[faction]?.[slot] : undefined
                    const id = revealedId ?? localId
                    const def = generalOf(id)
                    const isLocal = !revealedId && !!localId
                    return (
                        <div key={seat} className={`four-seat ${faction === Faction.WARM ? 'warm' : 'cool'}`}>
                            <div className="four-seat-head">
                                <span className="four-seat-num">{seat + 1} 号位</span>
                                <span className="four-seat-faction">{faction === Faction.WARM ? '暖' : '冷'}</span>
                            </div>
                            <div
                                className={`four-seat-body${def ? '' : ' is-empty'}`}
                                title={isLocal ? '点击移出布阵' : undefined}
                                onClick={() => {
                                    if (isLocal && canAct) {
                                        setLineups((prev) => ({
                                            ...prev,
                                            [displaySide]: (prev[displaySide] ?? []).filter((x) => x !== id),
                                        }))
                                    }
                                }}
                                style={isLocal ? { cursor: 'pointer' } : undefined}
                            >
                                {def
                                    ? def.name
                                    : (
                                        <span className="four-seat-empty-text">
                                            {stage === 'deploy' ? (faction === displaySide ? '待填' : '未亮出') : '—'}
                                        </span>
                                    )}
                            </div>
                        </div>
                    )
                })}
            </div>

            <div className="four-draft-banned">
                <span className="four-draft-banned-label">禁用</span>
                {draft.banned.length === 0 && <span className="four-draft-banned-empty">尚无</span>}
                {draft.banned.map((id, i) => (
                    <span key={id} className={`four-banned-chip ${BLOODY_BAN_SEQUENCE[i] === Faction.WARM ? 'warm' : 'cool'}`}>
                        {generalOf(id)?.name ?? id}
                    </span>
                ))}
                <span className="four-draft-picked-summary">
                    暖色已选：{draft.picked[Faction.WARM].map((id) => generalOf(id)?.name ?? id).join('、') || '—'}
                </span>
                <span className="four-draft-picked-summary">
                    冷色已选：{draft.picked[Faction.COOL].map((id) => generalOf(id)?.name ?? id).join('、') || '—'}
                </span>
            </div>

            {stage !== 'deploy' && (
                <div className="four-draft-filter">
                    <GeneralPoolFilter
                        pool={candidates}
                        query={query}
                        onQuery={setQuery}
                        kingdom={kingdom}
                        onKingdom={setKingdom}
                    />
                    <span className="four-draft-filter-count">
                        可选 {pickCandidates.filter((g) => !pickedSet.has(g.id)).length} · 显示 {filteredPool.length}
                    </span>
                </div>
            )}

            <div className={`four-draft-pool four-draft-pool-${stage}`}>
                {filteredPool.map((g, i) => {
                    const isBanned = bannedSet.has(g.id)
                    const pickedByWarm = draft.picked[Faction.WARM].includes(g.id)
                    const pickedByCool = draft.picked[Faction.COOL].includes(g.id)
                    const pickedByOwn = displaySide === Faction.WARM ? pickedByWarm : pickedByCool
                    const pickedByOther = displaySide === Faction.WARM ? pickedByCool : pickedByWarm
                    const inLineup = stage === 'deploy' && (lineups[displaySide] ?? []).includes(g.id)
                    const selectable = canAct && (stage === 'deploy'
                        ? !inLineup && (lineups[displaySide]?.length ?? 0) < BLOODY_SEATS_PER_SIDE
                        : !isBanned && !pickedSet.has(g.id))
                    const selected = stage === 'deploy' ? inLineup : selectedId === g.id
                    return (
                        <div
                            key={g.id}
                            className={`landlord-pick-card four-draft-card ${isBanned ? 'picked banned' : ''} ${pickedByWarm || pickedByCool ? 'picked' : ''} ${pickedByOther && !pickedByOwn ? 'picked-other' : ''} ${selected ? 'pending' : ''} ${selectable ? 'selectable' : ''} ${!selectable && !isBanned && !(pickedByWarm || pickedByCool) ? 'disabled' : ''}`}
                            style={{ animationDelay: `${Math.min(i, 12) * 0.02}s` }}
                            onClick={() => { if (selectable || (stage === 'deploy' && inLineup && canAct)) clickCard(g.id) }}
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
                                {isBanned && <div className="four-draft-badge ban">已禁</div>}
                                {pickedByWarm && !pickedByCool && <div className="four-draft-badge warm">暖色已选</div>}
                                {pickedByCool && !pickedByWarm && <div className="four-draft-badge cool">冷色已选</div>}
                                {pickedByWarm && pickedByCool && <div className="four-draft-badge warm">已选</div>}
                                {stage === 'deploy' && inLineup && <div className="landlord-pick-badge pending">已布阵</div>}
                                {stage !== 'deploy' && selected && <div className="landlord-pick-badge pending">再点确定</div>}
                            </div>
                        </div>
                    )
                })}
                {filteredPool.length === 0 && (
                    <div className="four-draft-filter-empty">没有匹配的武将，换个关键字或势力试试</div>
                )}
            </div>

            <div className="four-draft-footer">
                <span className="four-draft-selection">
                    {stage === 'deploy'
                        ? (draft.deployReady[displaySide]
                            ? `${factionLabel(displaySide)}已提交布阵`
                            : `${factionLabel(displaySide)}已排 ${lineups[displaySide]?.length ?? 0} / ${BLOODY_SEATS_PER_SIDE} 席${selectedGeneral ? ` · 已选中 ${selectedGeneral.name}` : ''}`)
                        : (selectedGeneral ? `已选中：${selectedGeneral.name}` : '点选武将后确认')}
                </span>
                <button
                    className="btn btn-primary four-draft-confirm"
                    disabled={!canConfirm}
                    onClick={confirm}
                >
                    {stage === 'ban' ? '确认禁用' : stage === 'pick' ? '确认选择' : '确认提交布阵'}
                </button>
                {stage !== 'deploy' && selectedId && (
                    <button className="btn btn-secondary" onClick={() => setSelectedId(null)}>取消选择</button>
                )}
                {stage === 'deploy' && (lineups[displaySide]?.length ?? 0) > 0 && canAct && (
                    <button className="btn btn-secondary" onClick={() => setLineups((prev) => ({ ...prev, [displaySide]: [] }))}>清空布阵</button>
                )}
            </div>

            <TooltipBubble tooltip={tooltip} />
        </div>
    )
}
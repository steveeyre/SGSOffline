import { useEffect, useMemo, useState } from 'react'
import { Faction, type FourDraftState, type GeneralDefinition } from 'sgsoffline-shared'
import { useGameStore } from '../store/gameStore'
import { emit } from '../actions'
import { getGeneralById } from '../engine/generals'
import { generalHasLordSkill } from '../engine/lord-skill-rules'
import { GENERAL_IMAGE } from '../data/generalImages'
import { useTooltip, generalTooltipContent, TooltipBubble } from '../components/Tooltip'
import { KingdomSeal } from '../components/KingdomSeal'
import { GeneralPoolFilter, filterGeneralPool } from '../components/GeneralPoolFilter'
import ExitHomeButton from '../components/ExitHomeButton'
import { FOUR_PICK_SEQUENCE, FOUR_DEPLOY_SEQUENCE, FOUR_BAN_SEQUENCE, fourDraftTurn, fourPickedBy, fourTurnBlockRemaining, fourNextDeploySeat } from '../modes/FourVFour/four-draft'
import { getFourFormation } from '../modes/FourVFour/four-formations'
import '../modes/FightTheLandlord/LandlordPickPage.css'
import './FourDraftPage.css'

const PHASE_LABEL: Record<FourDraftState['phase'], string> = {
    ban: '禁将',
    pick: '选将',
    deploy: '布阵',
}

function factionLabel(side: Faction): string {
    return side === Faction.WARM ? '暖方' : '冷方'
}

function generalOf(id: string | null | undefined): GeneralDefinition | undefined {
    return id ? getGeneralById(id) : undefined
}

export default function FourDraftPage() {
    const gameState = useGameStore((s) => s.gameState)
    const myFaction = useGameStore((s) => s.myFaction)
    const hotseat = useGameStore((s) => s.hotseat)
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [kingdom, setKingdom] = useState('all')
    const { tooltip, onEnter, onMove, onLeave } = useTooltip(400)
    const draft = gameState?.fourDraft

    const turnKey = draft
        ? `${draft.phase}:${draft.banned.length}:${draft.picks.length}:${draft.deployLog.length}`
        : ''
    useEffect(() => { setSelectedId(null) }, [turnKey])

    const turn = useMemo(() => (draft ? fourDraftTurn(draft) : null), [draft])
    const humanSide = myFaction ?? gameState?.fourHumanSide ?? Faction.WARM

    if (!gameState || !draft) {
        return (
            <div className="landlord-pick-page four-draft-page">
                <div className="landlord-pick-empty">
                    没有进行中的 4v4 禁选布阵
                    <ExitHomeButton />
                </div>
            </div>
        )
    }

    const formation = getFourFormation(draft.formationId)
    const phase = draft.phase
    const canAct = !!turn && (hotseat || turn.side === humanSide)
    const currentSide = turn?.side ?? humanSide
    const bannedSet = new Set(draft.banned)
    const pickedRecords = draft.picks
    const pickedBySide = (side: Faction) => fourPickedBy(draft, side)
    const pickedSet = new Set(pickedRecords.map((p) => p.generalId))
    const deployedSet = new Set(draft.deploy.filter((id): id is string => !!id))
    const ownPicked = pickedBySide(humanSide)
    const otherSide = humanSide === Faction.WARM ? Faction.COOL : Faction.WARM
    const sequence = phase === 'ban' ? FOUR_BAN_SEQUENCE
        : phase === 'pick' ? FOUR_PICK_SEQUENCE : FOUR_DEPLOY_SEQUENCE
    const remaining = fourTurnBlockRemaining(draft)
    const nextDeploySeat = phase === 'deploy' && canAct ? fourNextDeploySeat(draft, humanSide) : undefined

    function submit(generalId: string) {
        if (!canAct) return
        if (phase === 'ban') emit.fourBan(generalId)
        else if (phase === 'pick') emit.fourPick(generalId)
        else emit.fourDeploy(generalId)
        setSelectedId(null)
    }

    function clickCard(id: string) {
        if (!canAct) return
        if (selectedId === id) {
            submit(id)
            return
        }
        setSelectedId(id)
    }

    const candidates = draft.candidates
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)

    const banCandidates = candidates
    const pickCandidates = candidates.filter((g) => !bannedSet.has(g.id))
    const deployPool = ownPicked
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)

    const displayPool = phase === 'deploy' ? deployPool : phase === 'pick' ? pickCandidates : banCandidates
    const filteredDisplayPool = phase === 'deploy'
        ? displayPool
        : filterGeneralPool(displayPool, query, kingdom)
    const selectedGeneral = selectedId ? getGeneralById(selectedId) : undefined
    const selectedSelectable = !!selectedId && canAct && (
        phase === 'ban'
            ? !bannedSet.has(selectedId) && !pickedSet.has(selectedId)
            : phase === 'pick'
                ? !bannedSet.has(selectedId) && !pickedSet.has(selectedId)
                : ownPicked.includes(selectedId) && !deployedSet.has(selectedId)
    )

    return (
        <div className="landlord-pick-page four-draft-page">
            <div className="four-draft-title">
                <span className="four-draft-title-main">4v4 · 禁选布阵{hotseat ? '（本地对战）' : ''}</span>
                <span className="four-draft-title-sub">
                    阵型【{formation.name}】 · 暖方主公 {(draft.lordSeats[0] ?? 0) + 1} 号位 / 冷方主公 {(draft.lordSeats[1] ?? 0) + 1} 号位
                </span>
            </div>
            <ExitHomeButton className="landlord-pick-exit" />

            <div className="four-draft-status">
                <span className={`four-draft-side ${currentSide === Faction.WARM ? 'warm' : 'cool'}`}>
                    {factionLabel(currentSide)} · {PHASE_LABEL[phase]}
                </span>
                {turn && (
                    <span className="four-draft-hint">
                        第 {turn.index + 1} / {sequence.length} 步
                        {remaining > 1 ? ` · 本方连续 ${remaining} 步` : ''}
                        {phase === 'ban'
                            ? ' · 选择一名武将禁用'
                            : phase === 'pick'
                                ? ' · 选择一名武将加入本方'
                                : nextDeploySeat === undefined
                                    ? ' · 等待布阵'
                                    : ` · 为 ${nextDeploySeat + 1} 号位布阵`}
                    </span>
                )}
                {!canAct && turn && (
                    <span className="four-draft-wait">等待{factionLabel(turn.side)}行动…</span>
                )}
                <span className="four-draft-counts">
                    已禁 {draft.banned.length} / {FOUR_BAN_SEQUENCE.length}
                    {' · '}已选 暖 {pickedBySide(Faction.WARM).length} / 冷 {pickedBySide(Faction.COOL).length}
                    {' · '}已布阵 {draft.deployLog.length} / {FOUR_DEPLOY_SEQUENCE.length}
                </span>
            </div>

            <div className="four-seat-strip">
                {draft.seatFactions.map((faction, seat) => {
                    const isLord = draft.lordSeats.includes(seat)
                    const deployedId = draft.deploy[seat]
                    const def = generalOf(deployedId)
                    const isTargetSeat = phase === 'deploy' && canAct && nextDeploySeat === seat
                    const lastDeploy = draft.deployLog[draft.deployLog.length - 1]?.seat === seat
                    return (
                        <div
                            key={seat}
                            className={`four-seat ${faction === Faction.WARM ? 'warm' : 'cool'} ${isLord ? 'lord' : ''} ${isTargetSeat ? 'target' : ''} ${lastDeploy ? 'just-deployed' : ''}`}
                        >
                            <div className="four-seat-head">
                                <span className="four-seat-num">{seat + 1} 号位</span>
                                <span className="four-seat-faction">{faction === Faction.WARM ? '暖' : '冷'}{isLord ? ' · 主' : ''}</span>
                            </div>
                            <div className={`four-seat-body${def ? '' : ' is-empty'}`}>
                                {def
                                    ? def.name
                                    : (
                                        <span className="four-seat-empty-text">
                                            {isTargetSeat ? '待布阵' : '—'}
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
                    <span key={id} className={`four-banned-chip ${FOUR_BAN_SEQUENCE[i] === Faction.WARM ? 'warm' : 'cool'}`}>
                        {generalOf(id)?.name ?? id}
                    </span>
                ))}
                <span className="four-draft-picked-summary">
                    暖方已选：{pickedBySide(Faction.WARM).map((id) => generalOf(id)?.name ?? id).join('、') || '—'}
                </span>
                <span className="four-draft-picked-summary">
                    冷方已选：{pickedBySide(Faction.COOL).map((id) => generalOf(id)?.name ?? id).join('、') || '—'}
                </span>
            </div>

            {phase !== 'deploy' && (
                <div className="four-draft-filter">
                    <GeneralPoolFilter
                        pool={candidates}
                        query={query}
                        onQuery={setQuery}
                        kingdom={kingdom}
                        onKingdom={setKingdom}
                    />
                    <span className="four-draft-filter-count">
                        可选 {displayPool.filter((g) => !bannedSet.has(g.id) && !pickedSet.has(g.id)).length} · 显示 {filteredDisplayPool.length}
                    </span>
                </div>
            )}

            <div className={`four-draft-pool four-draft-pool-${phase}`}>
                {filteredDisplayPool.map((g, i) => {
                    const isBanned = bannedSet.has(g.id)
                    const pickRecord = pickedRecords.find((p) => p.generalId === g.id)
                    const isPickedByOwn = phase === 'deploy' ? deployedSet.has(g.id) : pickRecord?.faction === humanSide
                    const isPickedByOther = pickRecord && pickRecord.faction !== humanSide
                    const isDeployed = deployedSet.has(g.id)
                    const selectable = canAct && (
                        phase === 'ban'
                            ? !isBanned && !pickRecord
                            : phase === 'pick'
                                ? !isBanned && !pickRecord
                                : !isDeployed
                    )
                    const selected = selectedId === g.id
                    const hasLordSkill = generalHasLordSkill(g)
                    return (
                        <div
                            key={g.id}
                            className={`landlord-pick-card four-draft-card ${hasLordSkill ? 'has-lord-skill' : ''} ${isBanned ? 'picked banned' : ''} ${isPickedByOwn ? 'picked' : ''} ${isPickedByOther ? 'picked-other' : ''} ${isDeployed ? 'picked' : ''} ${selected ? 'pending' : ''} ${selectable ? 'selectable' : ''} ${!selectable && !isBanned && !pickRecord ? 'disabled' : ''}`}
                            style={{ animationDelay: `${Math.min(i, 12) * 0.02}s` }}
                            onClick={() => { if (selectable) clickCard(g.id) }}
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
                                {hasLordSkill && <div className="four-draft-badge lord-skill" title="该武将带有主公技，仅主公位可发动">主公技</div>}
                                {isBanned && <div className="four-draft-badge ban">已禁</div>}
                                {pickRecord && !isBanned && (
                                    <div className={`four-draft-badge ${pickRecord.faction === Faction.WARM ? 'warm' : 'cool'}`}>
                                        {factionLabel(pickRecord.faction)}{isDeployed ? ' · 已上阵' : '已选'}
                                    </div>
                                )}
                                {selected && <div className="landlord-pick-badge pending">再点确定</div>}
                            </div>
                        </div>
                    )
                })}
                {filteredDisplayPool.length === 0 && (
                    <div className="four-draft-filter-empty">没有匹配的武将，换个关键字或势力试试</div>
                )}
            </div>

            <div className="four-draft-footer">
                <span className="four-draft-selection">
                    {selectedGeneral
                        ? `已选中：${selectedGeneral.name}`
                        : phase === 'deploy'
                            ? (canAct ? '点选本方已选武将，确认后布阵到最小空位' : '等待布阵')
                            : '点选武将后确认'}
                </span>
                <button
                    className="btn btn-primary four-draft-confirm"
                    disabled={!selectedSelectable}
                    onClick={() => { if (selectedId) submit(selectedId) }}
                >
                    {phase === 'ban' ? '确认禁用' : phase === 'pick' ? '确认选择' : `确认布阵${nextDeploySeat !== undefined ? `（${nextDeploySeat + 1} 号位）` : ''}`}
                </button>
                {selectedId && (
                    <button className="btn btn-secondary" onClick={() => setSelectedId(null)}>取消选择</button>
                )}
            </div>

            <TooltipBubble tooltip={tooltip} />
        </div>
    )
}

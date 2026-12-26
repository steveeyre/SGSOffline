import { useEffect, useMemo, useState } from 'react'
import { Faction, ResponseType, type GameStateClientView, type GeneralClientView } from 'sgsoffline-shared'
import { useGameStore } from '../../store/gameStore'
import { emit } from '../../actions'
import { getGeneralById } from '../../engine/generals'
import { cardFullName } from '../../engine/card-utils'
import { GENERAL_IMAGE } from '../../data/generalImages'

function factionLabel(side: Faction): string {
    return side === Faction.WARM ? '暖色' : '冷色'
}

/**
 * 血战到底对局内的专属界面：
 * 0）常驻 8 席状态条：当前行动轮、双方阵亡 x/6、备选数、8 席已行动标记、当前选角/替补方；
 * 1）行动轮选角：当前等待方点击本方未行动武将行动；
 * 2）阵亡替补：先选备选武将，手牌 >5 时再选至多 5 张保留。
 * 由 GamePage 与 HotseatGamePage 共用：热座两个分屏各自传入自己的 view，不能只读全局 store。
 */
export default function BloodyGamePanels({ faction, view }: { faction?: Faction; view?: GameStateClientView | null } = {}) {
    const storeGameState = useGameStore((s) => s.gameState)
    const storeFaction = useGameStore((s) => s.myFaction)
    const gameState = view ?? storeGameState
    const myFaction = faction ?? storeFaction
    const [handPick, setHandPick] = useState<string[]>([])
    const [pendingGeneral, setPendingGeneral] = useState<string | null>(null)

    const bb = gameState?.bloodyBattle
    const pending = gameState?.pendingResponse
    const replace = bb?.pendingReplace
    const keepKey = pending?.type === ResponseType.BLOODY_KEEP_HAND
        ? `${replace?.seatIndex}:${replace?.chosenGeneralId ?? ''}`
        : ''
    useEffect(() => {
        setHandPick([])
        setPendingGeneral(null)
    }, [keepKey, pending?.type === ResponseType.BLOODY_REPLACE_GENERAL ? replace?.seatIndex : null])

    const ownSeats = useMemo(() => {
        if (!gameState || !bb || !myFaction) return [] as { seat: number; g: GeneralClientView }[]
        return gameState.generals
            .map((g, seat) => ({ seat, g }))
            .filter(({ g }) => g.faction === myFaction && g.alive)
    }, [gameState, bb, myFaction])

    if (!gameState || !bb || !myFaction) return null

    const deaths = bb.deaths ?? ({ [Faction.WARM]: 0, [Faction.COOL]: 0 } as Record<Faction, number>)
    const actedSet = new Set(bb.actedSeats)
    const reservesOf = (side: Faction) => bb.reserves?.[side]?.length ?? 0
    const statusLine = replace
        ? (replace.side === myFaction
            ? `${factionLabel(myFaction)}方正在选择替补武将${replace.stage === 'hand' ? '并保留手牌' : ''}`
            : `等待${factionLabel(replace.side)}方选择替补武将`)
        : bb.waitingActorSide
            ? `等待${factionLabel(bb.waitingActorSide)}方选角`
            : gameState.phase === 'playing'
                ? '对局进行中'
                : ''
    const statusBar = (
        <div className="bloody-status-bar" aria-label="血战到底战况">
            <div className="bloody-status-round">
                第 {gameState.roundState?.roundNumber ?? 1} 行动轮
                {statusLine && <span className="bloody-status-wait">{statusLine}</span>}
            </div>
            {([Faction.COOL, Faction.WARM] as Faction[]).map((side) => (
                <div key={side} className={`bloody-status-side ${side === Faction.WARM ? 'warm' : 'cool'}`}>
                    <span className="bloody-status-side-name">{factionLabel(side)}</span>
                    <span>阵亡 {deaths[side] ?? 0}/6</span>
                    <span>备选 {reservesOf(side)}</span>
                    <span className="bloody-status-seats">
                        {gameState.generals.map((g, seat) => {
                            if (g.faction !== side) return null
                            const def = getGeneralById(g.generalId)
                            const acted = actedSet.has(seat)
                            return (
                                <span
                                    key={seat}
                                    className={`bloody-status-seat${acted ? ' acted' : ''}${g.alive ? '' : ' dead'}`}
                                    title={`${seat + 1} 号位 ${def?.name ?? g.generalId}${g.alive ? (acted ? '（本行动轮已行动）' : '（未行动）') : '（阵亡）'}`}
                                >
                                    {seat + 1}{g.alive ? (acted ? '✓' : '·') : '×'}
                                </span>
                            )
                        })}
                    </span>
                </div>
            ))}
        </div>
    )

    // ── 行动轮选角 ──
    const choosingActor = !!bb.waitingActorSide
        && bb.waitingActorSide === myFaction
        && !replace
        && !pending
        && gameState.phase === 'playing'
    if (choosingActor) {
        const acted = actedSet
        return (
            <>
            {statusBar}
            <div className="bloody-actor-overlay" role="dialog" aria-modal="true" aria-label="血战到底选角">
                <div className="bloody-actor-panel">
                    <div className="bloody-actor-title">
                        <b>{factionLabel(myFaction)}</b> 选择一名未行动过的武将行动
                    </div>
                    <div className="bloody-actor-deaths">
                        {factionLabel(Faction.WARM)} 阵亡 {deaths[Faction.WARM] ?? 0} / 6
                        {' · '}
                        {factionLabel(Faction.COOL)} 阵亡 {deaths[Faction.COOL] ?? 0} / 6
                        {' · '}
                        备选 {reservesOf(myFaction)}
                    </div>
                    <div className="bloody-actor-grid">
                        {ownSeats.map(({ seat, g }) => {
                            const def = getGeneralById(g.generalId)
                            const hasActed = acted.has(seat)
                            const img = GENERAL_IMAGE[g.generalId]
                            return (
                                <button
                                    key={seat}
                                    type="button"
                                    className={`bloody-actor-card${hasActed ? ' acted' : ''}`}
                                    disabled={hasActed}
                                    onClick={() => emit.bloodyChooseActor(seat)}
                                >
                                    <div className="bloody-actor-portrait">
                                        {img
                                            ? <img src={img} alt={def?.name ?? g.generalId} draggable={false} />
                                            : <span className="bloody-actor-avatar">{(def?.name ?? '?')[0]}</span>}
                                    </div>
                                    <div className="bloody-actor-name">{def?.name ?? g.generalId}</div>
                                    <div className="bloody-actor-meta">
                                        {seat + 1} 号位 · {g.hp}/{g.maxHp} 体力
                                    </div>
                                    {hasActed && <div className="bloody-actor-acted">本行动轮已行动</div>}
                                </button>
                            )
                        })}
                    </div>
                </div>
            </div>
            </>
        )
    }

    // ── 阵亡替补：选备选武将 ──
    if (pending?.type === ResponseType.BLOODY_REPLACE_GENERAL && replace && replace.side === myFaction) {
        const deadName = getGeneralById(gameState.generals[replace.seatIndex]?.generalId ?? '')?.name ?? `座位 ${replace.seatIndex + 1}`
        const candidates = replace.candidates
            .map((id) => getGeneralById(id))
            .filter((d): d is NonNullable<typeof d> => !!d)
        return (
            <>
            {statusBar}
            <div className="bloody-actor-overlay" role="dialog" aria-modal="true" aria-label="选择替补武将">
                <div className="bloody-actor-panel">
                    <div className="bloody-actor-title">
                        <b>{factionLabel(myFaction)}</b> · 【{deadName}】阵亡，从备选池选择一名新武将上场
                    </div>
                    <div className="bloody-actor-deaths">
                        离场无奖惩；保留至多 5 张手牌，不再获得起始手牌；选角上场后游戏开始阶段技能可立刻发动
                    </div>
                    <div className="bloody-actor-grid bloody-replace-grid">
                        {candidates.map((g) => {
                            const img = GENERAL_IMAGE[g.id]
                            const picked = pendingGeneral === g.id
                            return (
                                <button
                                    key={g.id}
                                    type="button"
                                    className={`bloody-actor-card${picked ? ' selected' : ''}`}
                                    onClick={() => setPendingGeneral(g.id)}
                                >
                                    <div className="bloody-actor-portrait">
                                        {img
                                            ? <img src={img} alt={g.name} draggable={false} />
                                            : <span className="bloody-actor-avatar">{g.name[0]}</span>}
                                    </div>
                                    <div className="bloody-actor-name">{g.name}</div>
                                    <div className="bloody-actor-meta">{g.maxHp} 体力上限</div>
                                </button>
                            )
                        })}
                    </div>
                    <div className="bloody-actor-actions">
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!pendingGeneral}
                            onClick={() => {
                                if (!pendingGeneral) return
                                emit.respond({ generalId: pendingGeneral })
                                setPendingGeneral(null)
                            }}
                        >确认上场{pendingGeneral ? `：${getGeneralById(pendingGeneral)?.name ?? ''}` : ''}</button>
                    </div>
                </div>
            </div>
            </>
        )
    }

    // ── 阵亡替补：选至多 5 张手牌保留 ──
    if (pending?.type === ResponseType.BLOODY_KEEP_HAND && replace && replace.side === myFaction) {
        const hand = gameState.generals[replace.seatIndex]?.hand ?? []
        const byId = new Map(hand.map((c) => [c.id, c]))
        const chosenName = getGeneralById(replace.chosenGeneralId ?? '')?.name ?? replace.chosenGeneralId ?? '替补武将'
        const ids = replace.handCardIds.length > 0 ? replace.handCardIds : hand.map((c) => c.id)
        const maxKeep = Math.min(5, ids.length)
        const toggle = (id: string) => {
            setHandPick((prev) => prev.includes(id)
                ? prev.filter((x) => x !== id)
                : (prev.length >= maxKeep ? prev : [...prev, id]))
        }
        return (
            <>
            {statusBar}
            <div className="bloody-actor-overlay" role="dialog" aria-modal="true" aria-label="选择保留手牌">
                <div className="bloody-actor-panel">
                    <div className="bloody-actor-title">
                        <b>{factionLabel(myFaction)}</b> · 为【{chosenName}】选择至多 {maxKeep} 张手牌保留
                    </div>
                    <div className="bloody-actor-deaths">
                        已选 {handPick.length} / {maxKeep}（原手牌 {ids.length} 张，其余弃置）
                    </div>
                    <div className="bloody-hand-grid">
                        {ids.map((id) => {
                            const card = byId.get(id)
                            const picked = handPick.includes(id)
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    className={`bloody-hand-card${picked ? ' selected' : ''}`}
                                    onClick={() => toggle(id)}
                                >
                                    {card ? <span>{cardFullName(card)}</span> : <span>手牌 {id}</span>}
                                </button>
                            )
                        })}
                    </div>
                    <div className="bloody-actor-actions">
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                                emit.respond({ cardIds: handPick })
                                setHandPick([])
                            }}
                        >确认保留（{handPick.length} 张）</button>
                    </div>
                </div>
            </div>
            </>
        )
    }

    return statusBar
}
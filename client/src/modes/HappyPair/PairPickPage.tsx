import { useMemo } from 'react'
import { Faction } from 'sgsoffline-shared'
import { useGameStore } from '../../store/gameStore'
import { emit } from '../../actions'
import { getPairPointPickPool, pairSeatsOf } from './pair-draft'
import ModePickPage from '../ModePickPage'
import '../FightTheLandlord/LandlordPickPage.css'
import './PairPickPage.css'

const SEAT_LABELS = ['1 号位', '2 号位', '3 号位', '4 号位']
const SEAT_FACTIONS = [Faction.COOL, Faction.WARM, Faction.WARM, Faction.COOL]

export default function PairPickPage() {
    const gameState = useGameStore((s) => s.gameState)
    // 点将池跟本局武将池走：大厅切池后，点将范围与发池保持一致
    const pointPool = useMemo(
        () => getPairPointPickPool(gameState?.poolVersion),
        [gameState?.poolVersion],
    )
    const humanSide = gameState?.pairHumanSide

    return (
        <ModePickPage
            title="欢乐成双 · 选将"
            emptyText="没有进行中的欢乐成双选将"
            seatLabels={SEAT_LABELS}
            columnsExtraClassName="pair-pick-columns"
            columnClassName={(seat) => `pair-pick-column ${SEAT_FACTIONS[seat] === Faction.WARM ? 'warm' : 'cool'}`}
            seatOwner={(seat) => SEAT_FACTIONS[seat] === Faction.WARM ? '暖色方' : '冷色方'}
            mySeats={humanSide ? pairSeatsOf(humanSide) : []}
            pick={humanSide ? gameState?.pairPick ?? null : null}
            oddityMode={!!gameState?.oddityMode}
            pointPool={pointPool}
            dispatch={{
                pick: (seat, generalId) => emit.pairPick({ seat, generalId }),
                confirm: (seat, generalId, oddityId) => emit.pairConfirmPick({ seat, generalId, oddityId }),
                pointPick: (seat, generalId, oddityId) => emit.pairPointPick({ seat, generalId, oddityId }),
            }}
        />
    )
}

import { useMemo } from 'react'
import { useGameStore } from '../../store/gameStore'
import { emit } from '../../actions'
import { getLandlordPointPickPool } from './landlord-draft'
import ModePickPage from '../ModePickPage'
import './LandlordPickPage.css'

const SEAT_LABELS = ['地主', '农民一', '农民二']

export default function LandlordPickPage() {
    const gameState = useGameStore((s) => s.gameState)
    // 点将池跟本局武将池走：大厅切池后，点将范围与发池保持一致
    const pointPool = useMemo(
        () => getLandlordPointPickPool(gameState?.poolVersion),
        [gameState?.poolVersion],
    )
    const humanSide = gameState?.landlordHumanSide ?? 'landlord'

    return (
        <ModePickPage
            title="斗地主 · 选将"
            emptyText="没有进行中的斗地主选将"
            seatLabels={SEAT_LABELS}
            columnClassName={(seat) => seat === 0 ? 'landlord' : 'farmer'}
            seatOwner={(seat) => seat === 0 ? '地主方' : '农民方'}
            mySeats={humanSide === 'landlord' ? [0] : [1, 2]}
            pick={gameState?.landlordPick ?? null}
            oddityMode={!!gameState?.oddityMode}
            pointPool={pointPool}
            dispatch={{
                pick: (seat, generalId) => emit.landlordPick({ poolIndex: seat, generalId }),
                confirm: (seat, generalId, oddityId) => emit.landlordConfirmPick({ poolIndex: seat, generalId, oddityId }),
                pointPick: (seat, generalId, oddityId) => emit.landlordPointPick({ poolIndex: seat, generalId, oddityId }),
            }}
        />
    )
}

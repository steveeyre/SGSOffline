import { Faction } from 'sgsoffline-shared'
import { useGameStore } from '../store/gameStore'
import GamePage from './GamePage'
import HotseatSplit from './HotseatSplit'

/** 左右手对弈：同一窗口分成两屏，各自由本地玩家操作一方 */
export default function HotseatGamePage() {
    const views = useGameStore((s) => s.hotseatViews)
    if (!views?.warm || !views?.cool) return null
    const ddz = views.warm.mode === 'doudizhu'
    // 两块分屏共用同一份对局状态；有优先响应者时（如置换手牌 / 血战选角与替补）按响应者阵营高亮
    const pendingIdx = views.warm.pendingResponse?.targetGeneralIndex ?? views.cool.pendingResponse?.targetGeneralIndex
    const pendingFaction = pendingIdx !== undefined ? views.warm.generals[pendingIdx]?.faction : undefined
    const active = pendingFaction ?? views.warm.activePlayerFaction
    return (
        <HotseatSplit
            warmLabel={ddz ? '地主' : '暖方'}
            coolLabel={ddz ? '农民' : '冷方'}
            warmActive={active === Faction.WARM}
            coolActive={active === Faction.COOL}
            warm={<GamePage view={views.warm} faction={Faction.WARM} />}
            cool={<GamePage view={views.cool} faction={Faction.COOL} />}
        />
    )
}

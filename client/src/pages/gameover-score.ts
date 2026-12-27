import type { BattleSeatStats, Faction } from 'sgsoffline-shared'

/**
 * 结算页「综合评分」：满分 100，按全场最高「贡献值」归一化。
 *
 * 先把各分项折成同一个贡献值口径，再用个人贡献值 / 全场最高贡献值 × 100：
 * 不要求每项都高——纯输出武将只要总贡献最高就能拿满分，回复、补牌等只是加分项；
 * 技能发动次数与胜负贡献无关，不参与评分。
 */
export const CONTRIBUTION_WEIGHTS = {
    damageToEnemy: 1,
    kills: 3,
    healing: 0.4,
    assists: 0.3,
    selfDraws: 0.2,
} as const

export type ComprehensiveScoreSeat = Pick<
    BattleSeatStats,
    'seat' | 'kills' | 'damageToEnemy' | 'healing' | 'assists' | 'selfDraws' | 'skillUses'
>

function contributionOf(seat: ComprehensiveScoreSeat): number {
    const value = seat.damageToEnemy * CONTRIBUTION_WEIGHTS.damageToEnemy
        + seat.kills * CONTRIBUTION_WEIGHTS.kills
        + seat.healing * CONTRIBUTION_WEIGHTS.healing
        + seat.assists * CONTRIBUTION_WEIGHTS.assists
        + seat.selfDraws * CONTRIBUTION_WEIGHTS.selfDraws
    return Number.isFinite(value) ? Math.max(0, value) : 0
}

/** 输入所有座位的数据，返回每个座位的 0–100 综合评分 */
export function comprehensiveScoresOf(seats: ComprehensiveScoreSeat[]): Record<number, number> {
    const entries = seats.map((seat) => ({ seat: seat.seat, contribution: contributionOf(seat) }))
    const max = entries.reduce((best, entry) => Math.max(best, entry.contribution), 0)
    const scores: Record<number, number> = {}
    for (const entry of entries) {
        const raw = max > 0 ? (entry.contribution / max) * 100 : 0
        scores[entry.seat] = Math.round(Math.max(0, Math.min(100, raw)) * 10) / 10
    }
    return scores
}

/** 结算页高光武将的候选阵营：玩家战败时看胜方，其余（获胜 / 平局无胜方）看玩家自己一方 */
export function highlightFactionOf(myFaction: Faction, winnerFaction: Faction | null | undefined): Faction {
    return winnerFaction != null && winnerFaction !== myFaction ? winnerFaction : myFaction
}

/** 高光武将关键表现所用的数据口径（阵营统计与座位统计的公共字段） */
export interface MvpHighlightStats {
    kills: number
    damageToEnemy: number
    assists: number
    selfDraws: number
}

/** 关键表现只展示有数值的亮点（0 次击杀/0 补牌等不占位） */
export function highlightChipsOf(stats: MvpHighlightStats): Array<{ label: string; value: number }> {
    const rows = [
        { label: '击杀', value: stats.kills },
        { label: '对敌伤害', value: stats.damageToEnemy },
        { label: '补牌', value: stats.assists },
        { label: '过牌', value: stats.selfDraws },
    ]
    return rows.filter((row) => Number.isFinite(row.value) && row.value > 0)
}
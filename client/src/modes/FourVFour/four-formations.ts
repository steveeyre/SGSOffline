import { Faction, type FourFormationId } from 'sgsoffline-shared'
import { randomInt } from '../../engine/rng'
import type { TagSlot } from '../../engine/tag-score'

export interface FourFormation {
    id: FourFormationId
    name: string
    /** 1–8 号位阵营，下标 0 = 1 号位 */
    seatFactions: Faction[]
}

const C = Faction.COOL
const W = Faction.WARM

/** 5 种 4v4 阵型：座位序号 1→8 */
export const FOUR_FORMATIONS: readonly FourFormation[] = [
    { id: 'warm23_cold45', name: '暖23冷45联动', seatFactions: [C, W, W, C, C, W, W, C] },
    { id: 'warm23_cold67', name: '暖23冷67联动', seatFactions: [C, W, W, C, W, C, C, W] },
    { id: 'warm23', name: '暖23联动', seatFactions: [C, W, W, C, W, C, W, C] },
    { id: 'warm45', name: '暖45联动', seatFactions: [C, W, C, W, W, C, W, C] },
    { id: 'none', name: '无联动', seatFactions: [C, W, C, W, C, W, C, W] },
]

export function getFourFormation(id: FourFormationId): FourFormation {
    return FOUR_FORMATIONS.find((f) => f.id === id) ?? FOUR_FORMATIONS[FOUR_FORMATIONS.length - 1]
}

export function randomFourFormation(): FourFormation {
    return FOUR_FORMATIONS[randomInt(FOUR_FORMATIONS.length)]
}

export function fourSeatsOf(seatFactions: readonly Faction[], faction: Faction): number[] {
    const seats: number[] = []
    for (let i = 0; i < seatFactions.length; i++) {
        if (seatFactions[i] === faction) seats.push(i)
    }
    return seats
}

/** 每方随机抽 1 个主公座位，返回 [暖方主公下标, 冷方主公下标] */
export function randomFourLordSeats(seatFactions: readonly Faction[]): number[] {
    const warmSeats = fourSeatsOf(seatFactions, Faction.WARM)
    const coolSeats = fourSeatsOf(seatFactions, Faction.COOL)
    return [
        warmSeats[randomInt(warmSeats.length)] ?? 0,
        coolSeats[randomInt(coolSeats.length)] ?? 0,
    ]
}

export function fourLordSeatOf(lordSeats: readonly number[], _seatFactions: readonly Faction[], faction: Faction): number | undefined {
    return lordSeats[faction === Faction.WARM ? 0 : 1]
}

/** AI 布阵/选将用的标签座位：主公按主帅权重，其余按前锋权重 */
export function fourSlotOfSeat(seatFactions: readonly Faction[], lordSeats: readonly number[], seat: number): TagSlot {
    const faction = seatFactions[seat] ?? Faction.WARM
    const isLord = lordSeats.includes(seat)
    if (faction === Faction.WARM) return isLord ? 'warmCommander' : 'warmFlankA'
    return isLord ? 'coldCommander' : 'coldFlankA'
}

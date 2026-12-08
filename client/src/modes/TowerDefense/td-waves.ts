/**
 * 塔防模式：10 环波次表（唯一数据出处）。
 *
 * 数值见 docs/design/mode-roguelike-tower-defense.md §2.3「波次表与时间压力」。
 * 约定：表中没写到的轮次即空轮（本轮无敌人到场）；轮次必须连续，不能跳号。
 * 总星级曲线 5 → 9 → 15 → 18 → 21 → 30 → 33 → 36 → 44 → 47，逐环严格递增。
 */
import { RING_BATTLES } from './td-tables'
import type { TdStar, TdWave, TdWaveEntry } from './td-types'

/** 紧凑写法：[星级, 数量] */
type Pack = readonly [TdStar, number]

interface RingWaveSeed {
    /** 该环的总轮数（含空轮） */
    rounds: number
    /** 轮到场的敌人；键是轮次（1 起） */
    arrivals: Readonly<Record<number, readonly Pack[]>>
}

const WAVE_SEEDS: readonly RingWaveSeed[] = [
    // 1 普通：5
    { rounds: 4, arrivals: { 1: [[1, 1]], 3: [[1, 2]], 4: [[1, 2]] } },
    // 2 普通：9
    { rounds: 4, arrivals: { 1: [[1, 2]], 3: [[1, 3]], 4: [[1, 2], [2, 1]] } },
    // 3 精英：15（比第 2 环高 6）
    { rounds: 5, arrivals: { 1: [[1, 1], [2, 1]], 3: [[1, 2], [2, 1]], 4: [[1, 2], [2, 1]], 5: [[1, 2], [2, 1]] } },
    // 4 普通：18
    { rounds: 5, arrivals: { 1: [[2, 2]], 2: [[1, 3]], 4: [[1, 1], [2, 2]], 5: [[1, 2], [2, 2]] } },
    // 5 普通：21
    { rounds: 5, arrivals: { 1: [[2, 2]], 3: [[1, 1], [2, 2]], 4: [[1, 1], [2, 2]], 5: [[1, 1], [2, 3]] } },
    // 6 精英：30（比第 5 环高 9）
    { rounds: 6, arrivals: { 1: [[2, 2]], 3: [[1, 1], [2, 2]], 4: [[2, 3]], 5: [[1, 1], [2, 3]], 6: [[2, 4]] } },
    // 7 普通：33
    { rounds: 6, arrivals: { 1: [[2, 2]], 2: [[1, 1], [2, 2]], 4: [[1, 1], [2, 3]], 5: [[2, 4]], 6: [[1, 1], [2, 4]] } },
    // 8 普通：36
    { rounds: 6, arrivals: { 1: [[1, 1], [2, 2]], 3: [[1, 1], [2, 3]], 4: [[1, 1], [2, 3]], 5: [[2, 4]], 6: [[1, 1], [2, 4]] } },
    // 9 精英：44（比第 8 环高 8）
    { rounds: 6, arrivals: { 1: [[2, 3]], 3: [[2, 4]], 4: [[1, 1], [2, 4]], 5: [[2, 5]], 6: [[1, 1], [2, 5]] } },
    // 10 首领：47，第 7 轮首领单独出场；3★ 只有这一个
    { rounds: 7, arrivals: { 1: [[1, 1], [2, 4]], 3: [[1, 1], [2, 5]], 4: [[2, 6]], 6: [[2, 6]], 7: [[3, 1]] } },
]

function expand(packs: readonly Pack[]): TdWaveEntry[] {
    const out: TdWaveEntry[] = []
    for (const [star, count] of packs) {
        for (let i = 0; i < count; i++) out.push({ star, count: 1 })
    }
    return out
}

/** 某一环的完整波次表：rounds 行，空轮也占一行（entries 为空数组） */
export function wavesOfRing(ring: number): TdWave[] {
    const seed = WAVE_SEEDS[ring - 1]
    if (!seed) return []
    return Array.from({ length: seed.rounds }, (_, i) => {
        const round = i + 1
        const packs = seed.arrivals[round] ?? []
        return { round, entries: expand(packs) }
    })
}

/** 全部 10 环 */
export const RING_WAVES: readonly { ring: number; kind: 'normal' | 'elite' | 'boss'; waves: TdWave[] }[] =
    WAVE_SEEDS.map((seed, i) => ({
        ring: i + 1,
        kind: RING_BATTLES[i],
        waves: wavesOfRing(i + 1),
    }))

/** 该环的总星级（所有到场敌人星级之和） */
export function totalStarsOfRing(ring: number): number {
    return wavesOfRing(ring).reduce(
        (sum, wave) => sum + wave.entries.reduce((s, e) => s + e.star * (e.count ?? 1), 0),
        0,
    )
}

/** 该环的轮数（含空轮） */
export function roundsOfRing(ring: number): number {
    return wavesOfRing(ring).length
}

/** 空轮：本轮没有敌人到场，但已驻留的敌人仍要打 */
export function isEmptyRound(wave: TdWave): boolean {
    return wave.entries.length === 0
}

/** 该环里所有 3★ 敌人所在的轮次（首领环只应出现在最后一轮） */
export function bossRoundsOfRing(ring: number): number[] {
    return wavesOfRing(ring)
        .filter(w => w.entries.some(e => e.star === 3))
        .map(w => w.round)
}

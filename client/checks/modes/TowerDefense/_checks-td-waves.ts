/**
 * 塔防波次表检查（P1a）。
 *
 * 锁住 10 环波次表的形状：总星级曲线、精英环与前一普通环的差值、空轮的位置与
 * 「空轮后不许变弱」、首领只出现在最后一轮、轮次连续。数值本身是设计稿 §2.3 的表。
 */
import { check, finishChecks } from '../../harness'
import {
    RING_WAVES,
    bossRoundsOfRing,
    isEmptyRound,
    roundsOfRing,
    totalStarsOfRing,
    wavesOfRing,
} from '../../../src/modes/TowerDefense/td-waves'
import { RING_BATTLES } from '../../../src/modes/TowerDefense/td-tables'

const EXPECTED_TOTALS = [5, 9, 15, 18, 21, 30, 33, 36, 44, 47]
const EXPECTED_ROUNDS = [4, 4, 5, 5, 5, 6, 6, 6, 6, 7]
const ELITE_RINGS = [3, 6, 9]

function starsOfWave(ring: number, round: number): number {
    const wave = wavesOfRing(ring).find(w => w.round === round)
    return wave ? wave.entries.reduce((s, e) => s + e.star * (e.count ?? 1), 0) : 0
}

function twoStarStars(ring: number): number {
    return wavesOfRing(ring).reduce(
        (s, w) => s + w.entries.filter(e => e.star === 2).reduce((x, e) => x + e.star * (e.count ?? 1), 0),
        0,
    )
}

console.log('[波次表形状]')
{
    check('一共 10 环', RING_WAVES.length === 10, String(RING_WAVES.length))
    check('每环的战斗类型与地图一致',
        RING_WAVES.every(r => r.kind === RING_BATTLES[r.ring - 1]))
    for (const r of RING_WAVES) {
        const waves = r.waves
        check(`第 ${r.ring} 环轮次从 1 连续到 ${waves.length}`,
            waves.every((w, i) => w.round === i + 1), waves.map(w => w.round).join(','))
    }
}

console.log('[总星级曲线]')
{
    for (const ring of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        check(`第 ${ring} 环总星级 = ${EXPECTED_TOTALS[ring - 1]}`,
            totalStarsOfRing(ring) === EXPECTED_TOTALS[ring - 1],
            String(totalStarsOfRing(ring)))
    }
    for (let i = 1; i < 10; i++) {
        check(`第 ${i} 环到第 ${i + 1} 环严格递增`,
            EXPECTED_TOTALS[i] > EXPECTED_TOTALS[i - 1],
            `${EXPECTED_TOTALS[i - 1]} → ${EXPECTED_TOTALS[i]}`)
    }
}

console.log('[精英环强度]')
{
    for (const ring of ELITE_RINGS) {
        const prev = EXPECTED_TOTALS[ring - 2]
        const cur = EXPECTED_TOTALS[ring - 1]
        check(`第 ${ring} 环比前一普通环至少高 20%`,
            cur >= prev * 1.2, `${prev} → ${cur}（${((cur / prev - 1) * 100).toFixed(0)}%）`)
        check(`第 ${ring} 环的 2★ 占比高于前一普通环`,
            twoStarStars(ring) / cur > twoStarStars(ring - 2) / prev,
            `${(twoStarStars(ring - 2) / prev * 100).toFixed(0)}% → ${(twoStarStars(ring) / cur * 100).toFixed(0)}%`)
        check(`第 ${ring} 环之后的下一个普通环只小幅抬升（精英环是局部峰值）`,
            EXPECTED_TOTALS[ring] < cur * 1.5, `${cur} → ${EXPECTED_TOTALS[ring]}`)
        check(`第 ${ring} 环的增量明显大于其后一个普通环的增量（精英环是跳档）`,
            (cur - prev) >= 2 * (EXPECTED_TOTALS[ring] - cur),
            `精英 +${cur - prev} vs 其后普通 +${EXPECTED_TOTALS[ring] - cur}`)
    }
}

console.log('[轮数与空轮]')
{
    for (const ring of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        check(`第 ${ring} 环 ${EXPECTED_ROUNDS[ring - 1]} 轮`,
            roundsOfRing(ring) === EXPECTED_ROUNDS[ring - 1], String(roundsOfRing(ring)))
    }
    for (const ring of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        const waves = wavesOfRing(ring)
        const empties = waves.filter(isEmptyRound).map(w => w.round)
        check(`第 ${ring} 环至少 1 个空轮`, empties.length >= 1, empties.join(','))
        check(`第 ${ring} 环的空轮不在最后一轮`, !empties.includes(waves.length), empties.join(','))
        for (const round of empties) {
            const before = Math.max(...waves.filter(w => w.round < round).map(w => starsOfWave(ring, w.round)), 0)
            const after = starsOfWave(ring, round + 1)
            check(`第 ${ring} 环空轮（轮 ${round}）之后不变弱`,
                after >= before, `前最高 ${before} → 后 ${after}`)
        }
    }
}

console.log('[首领]')
{
    check('3★ 只出现在第 10 环', [1, 2, 3, 4, 5, 6, 7, 8, 9].every(r => bossRoundsOfRing(r).length === 0))
    check('第 10 环的 3★ 在最后一轮', bossRoundsOfRing(10).join(',') === '7', bossRoundsOfRing(10).join(','))
    const last = wavesOfRing(10).at(-1)!
    check('首领单独出场，不与小怪同轮',
        last.entries.length === 1 && last.entries[0].star === 3,
        last.entries.map(e => `${e.star}★`).join('+'))
    check('第 10 环共 2 个空轮（轮 2 / 轮 5）',
        wavesOfRing(10).filter(isEmptyRound).map(w => w.round).join(',') === '2,5')
}

console.log('[单轮容量]')
{
    let maxEntries = 0
    for (const r of RING_WAVES) {
        for (const w of r.waves) maxEntries = Math.max(maxEntries, w.entries.length)
    }
    check('单轮到场敌人不超过 6 个（四层战场的可控上限）', maxEntries <= 6, String(maxEntries))
    check('展开后的每个 entry 只代表 1 个敌人',
        RING_WAVES.every(r => r.waves.every(w => w.entries.every(e => (e.count ?? 1) === 1))))
}

finishChecks('塔防波次表')

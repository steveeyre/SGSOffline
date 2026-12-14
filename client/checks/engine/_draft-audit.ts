/**
 * 抓将决策审计（只观测，不改决策）。
 *
 * 选将是痛点 2 里唯一还没有尺子的维度：`DraftTrace` 早就记了候选与选中，
 * 但只有总分，看不出「这个选择是被武将强度、位置价值、还是抢人步决定的」。
 * 没有拆解时，任何「电脑选将差」的说法都只能靠个例，改评分常数也只能靠感觉。
 *
 * 本工具不重放、不打完整局，只把抓将阶段跑完，然后回答三个问题：
 * - **区分度**：第一名与第二名的分差分布。分差普遍 <1 时，胜率 A/B 必然落在噪声里，
 *   先别做 A/B，先修评分。
 * - **主导项**：把某一项清零后重排，选择会不会变（翻转率）。
 *   翻转率高的项就是「真正在决定选谁」的项，改它才有意义。
 * - **抢人步的分量**：`rivalStep`（预测对手下一抓的差额）单独翻转的决策占比。
 *
 * 用法：
 *   npm run draft:audit -- --from=2000 --count=20
 *   npm run draft:audit -- --from=2000 --count=20 --json
 */
import { Faction, GamePhase } from 'sgsoffline-shared'
import type { GeneralDefinition } from 'sgsoffline-shared'
import '../../src/engine/local-ai'
import { aiAct, takeDraftTraces } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, createLocalMatch } from '../../src/engine/local-match'
import { pickValue, teamValue } from '../../src/engine/position-score'
import type { DraftTrace } from '../../src/engine/local-ai-play'
import type { GeneralPoolVersion } from '../../src/engine/generals'

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((arg) => arg.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0) {
        const next = argv[at + 1]
        if (next !== undefined && !next.startsWith('--')) return next
    }
    return undefined
}

function positiveInt(name: string, fallback: number): number {
    const raw = readArg(name)
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value <= 0) {
        console.error(`--${name} 需为正整数`)
        process.exit(2)
    }
    return value
}

const from = Number(readArg('from') ?? 2000)
const count = positiveInt('count', 20)
const pool = (readArg('pool') ?? 'brawl') as GeneralPoolVersion

/** 与 `ai-draft.ts` 的 total 一致：position 乘 0.5，其余直加 */
const TERMS = ['base', 'synergy', 'denial', 'composition', 'counter', 'position', 'rivalStep'] as const
type Term = typeof TERMS[number]
const totalOf = (parts: Record<string, number>, drop?: Term): number => {
    let sum = 0
    for (const term of TERMS) {
        if (term === drop) continue
        const value = parts[term] ?? 0
        sum += term === 'position' ? value * 0.5 : value
    }
    return sum
}

const median = (values: number[]): number => {
    if (values.length === 0) return 0
    const sorted = [...values].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

interface Tally {
    decisions: number
    chosenIsTop: number
    /** 被选中的那条不是「去掉 rivalStep 后」最高的：说明抢人步改写了选择 */
    flippedByRival: number
    gaps: number[]
}

const tally: Tally = { decisions: 0, chosenIsTop: 0, flippedByRival: 0, gaps: [] }
/** 每项被清零后「选择改变」的次数 */
const flips = new Map<Term, number>()
/** 每项的绝对值中位数，用来看量级是否匹配 */
const magnitudes = new Map<Term, number[]>()
/** 每项「非零」的候选数 / 候选总数：中位数为 0 时才知道是全部为 0 还是分布偏斜 */
const nonzero = new Map<Term, { hit: number; all: number }>()
const bump = (term: Term, value: number) => {
    const stat = nonzero.get(term) ?? { hit: 0, all: 0 }
    stat.all += 1
    if (value !== 0) stat.hit += 1
    nonzero.set(term, stat)
}
const flipSamples: string[] = []
const narrowSamples: string[] = []

/**
 * 标签口径的「后悔值」：AI 实际选出的三人阵容，比「每抓都按标签 deployGain 贪心」的阵容
 * 差多少分。标签是独立于 `SKILL_SCORE` 的另一套先验，所以这个差值能回答
 * 「选将到底差多少」——不需要打完整局。
 */
const regrets: Array<{ seed: number; faction: string; actual: number; greedy: number; gap: number; ids: string[] }> = []

function greedyTeam(pool: GeneralDefinition[], faction: Faction): GeneralDefinition[] {
    let team: GeneralDefinition[] = []
    const rest = [...pool]
    for (let step = 0; step < 3; step++) {
        let best: GeneralDefinition | undefined
        let bestGain = -Infinity
        for (const def of rest) {
            const gain = pickValue(def, { faction, pickStep: step, team, rival: [] }).deployGain
            if (gain > bestGain) {
                bestGain = gain
                best = def
            }
        }
        if (!best) break
        team = [...team, best]
        rest.splice(rest.indexOf(best), 1)
    }
    return team
}

for (let offset = 0; offset < count; offset++) {
    const seed = from + offset
    const state = createLocalMatch(Faction.WARM, seed, false, pool)
    const traces: DraftTrace[] = []
    // 只跑到选将 + 布阵结束：抓将决策在开局前就全部产生，不必打完一整局
    for (let guard = 0; guard < 200; guard++) {
        if (state.phase !== GamePhase.GENERAL_PICK && state.phase !== GamePhase.DEPLOY) break
        let acted = false
        for (const playerId of [HUMAN_PLAYER_ID, AI_PLAYER_ID]) {
            if (aiAct(state, playerId)) acted = true
            traces.push(...takeDraftTraces())
        }
        if (!acted) break
    }

    // 抓将结束：用标签口径给这一局算一次后悔值（双方各一条）
    const pick = state.pickState
    if (pick?.pool && pick.warmPicked?.length >= 3 && pick.coolPicked?.length >= 3) {
        for (const [faction, mine] of [
            [Faction.WARM, pick.warmPicked],
            [Faction.COOL, pick.coolPicked],
        ] as Array<[Faction, GeneralDefinition[]]>) {
            const actual = teamValue(mine, { faction, pickStep: 16, team: mine, rival: [] })
            const greedy = greedyTeam(pick.pool, faction)
            if (greedy.length < 3) continue
            const greedyScore = teamValue(greedy, { faction, pickStep: 16, team: greedy, rival: [] })
            regrets.push({
                seed,
                faction: faction === Faction.WARM ? 'warm' : 'cool',
                actual: Math.round(actual * 10) / 10,
                greedy: Math.round(greedyScore * 10) / 10,
                gap: Math.round((greedyScore - actual) * 10) / 10,
                ids: greedy.map((def) => def.id),
            })
        }
    }

    for (const trace of traces) {
        if (trace.phase !== 'pick' || !trace.pickParts || trace.pickParts.length < 2) continue
        const partsOf = new Map(trace.pickParts.map((entry) => [entry.id, entry.parts]))
        const ids = [...partsOf.keys()]
        const best = (drop?: Term): string => {
            let winner = ids[0]
            let bestScore = -Infinity
            for (const id of ids) {
                const score = totalOf(partsOf.get(id)!, drop)
                if (score > bestScore) {
                    bestScore = score
                    winner = id
                }
            }
            return winner
        }
        const chosen = trace.chosenId
        const ranked = [...ids].sort((a, b) => totalOf(partsOf.get(b)!) - totalOf(partsOf.get(a)!))
        tally.decisions += 1
        if (ranked[0] === chosen) tally.chosenIsTop += 1
        const gap = totalOf(partsOf.get(ranked[0])!) - totalOf(partsOf.get(ranked[1])!)
        tally.gaps.push(gap)
        if (gap < 1) narrowSamples.push(`${seed}@${trace.chosenId}:${ranked[0]}/${ranked[1]}(${gap.toFixed(1)})`)

        if (best('rivalStep') !== chosen) {
            tally.flippedByRival += 1
            flipSamples.push(`${seed}:${chosen} 被抢人步改写（次优 ${best('rivalStep')}）`)
        }
        for (const term of TERMS) {
            if (term === 'rivalStep') continue
            if (best(term) !== chosen) flips.set(term, (flips.get(term) ?? 0) + 1)
        }
        for (const id of ids) {
            const parts = partsOf.get(id)!
            for (const term of TERMS) {
                const value = parts[term] ?? 0
                const list = magnitudes.get(term) ?? []
                list.push(Math.abs(value))
                magnitudes.set(term, list)
                bump(term, value)
            }
        }
    }
}

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '-')
const buckets = [
    { label: '<1', test: (g: number) => g < 1 },
    { label: '1–5', test: (g: number) => g >= 1 && g < 5 },
    { label: '5–15', test: (g: number) => g >= 5 && g < 15 },
    { label: '≥15', test: (g: number) => g >= 15 },
]
const bucketRows = buckets.map((bucket) => ({
    label: bucket.label,
    n: tally.gaps.filter((gap) => bucket.test(gap)).length,
}))

const termRows = TERMS.map((term) => ({
    term,
    flipRate: tally.decisions > 0 ? (flips.get(term) ?? 0) / tally.decisions : null,
    flips: flips.get(term) ?? 0,
    nonzeroRate: nonzero.get(term)?.all ? (nonzero.get(term)!.hit / nonzero.get(term)!.all) : null,
    medianMagnitude: Math.round(median(magnitudes.get(term) ?? []) * 10) / 10,
})).sort((a, b) => (b.flipRate ?? 0) - (a.flipRate ?? 0))

if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify({
        schema: 1, mode: 'draft-audit', games: count, from, pool,
        decisions: tally.decisions,
        chosenIsTop: tally.chosenIsTop,
        flippedByRival: tally.flippedByRival,
        medianGap: Math.round(median(tally.gaps) * 10) / 10,
        buckets: bucketRows,
        terms: termRows,
        regret: {
            teams: regrets.length,
            medianGap: Math.round(median(regrets.map((row) => row.gap)) * 10) / 10,
            worse: regrets.filter((row) => row.gap > 1).length,
            worst: [...regrets].sort((a, b) => b.gap - a.gap).slice(0, 8),
        },
        flipSamples: flipSamples.slice(0, 12),
        narrowSamples: narrowSamples.slice(0, 12),
    })}\n`)
} else {
    console.log(`抓将决策审计 ${count} 局（${from} 起，池 ${pool}）：`)
    console.log(`  pick 决策 ${tally.decisions} 个；选中 = 总分最高 ${tally.chosenIsTop}`
        + `（${pct(tally.chosenIsTop, tally.decisions)}）`)
    console.log(`  第一/第二名分差中位数 ${median(tally.gaps).toFixed(1)}；分桶 `
        + bucketRows.map((row) => `${row.label}:${row.n}`).join(' / '))
    console.log('')
    console.log('  项            翻转率   翻转数   非零占比   量级(中位|值|)')
    for (const row of termRows) {
        console.log(`  ${row.term.padEnd(12)} ${pct(row.flips, tally.decisions).padStart(6)} `
            + `${String(row.flips).padStart(7)} ${pct(Math.round((row.nonzeroRate ?? 0) * 1e6), 1e6).padStart(9)} `
            + `${String(row.medianMagnitude).padStart(11)}`)
    }
    if (flipSamples.length > 0) {
        console.log('')
        console.log(`  抢人步改写了选择：${tally.flippedByRival} 个（${pct(tally.flippedByRival, tally.decisions)}）`)
        for (const sample of flipSamples.slice(0, 6)) console.log(`    ${sample}`)
    }
    if (narrowSamples.length > 0) {
        console.log('')
        console.log(`  分差 <1 的决策（A/B 测不出来的那一类）：${narrowSamples.length} 个，前 6 条：`)
        for (const sample of narrowSamples.slice(0, 6)) console.log(`    ${sample}`)
    }
    if (regrets.length > 0) {
        const worse = regrets.filter((row) => row.gap > 1)
        console.log('')
        console.log(`  标签口径后悔值（${regrets.length} 套阵容）：中位 ${median(regrets.map((row) => row.gap)).toFixed(1)} 分；`
            + `比贪心差 >1 分的 ${worse.length} 套（${pct(worse.length, regrets.length)}）`)
        const worst = [...regrets].sort((a, b) => b.gap - a.gap).slice(0, 5)
        for (const row of worst) {
            console.log(`    seed=${row.seed} ${row.faction} 实际 ${row.actual} / 贪心 ${row.greedy}`
                + `（差 ${row.gap}）贪心阵容 ${row.ids.join(',')}`)
        }
    }
    console.log('')
    console.log('口径：只观测，不改决策。翻转率 = 把该项清零后重排、选择会变的决策占比；')
    console.log('     翻转率高说明「选谁」就是被这一项决定的，改它的常数才有意义；')
    console.log('     分差 <1 的比例高说明评分在这些局面没有区分度，先别做整局 A/B。')
}

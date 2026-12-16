/**
 * P4a：信念后验的校准与来源拆解（只读离线，不改生产 AI）。
 *
 * 拆成三层比较同一个「猜牌」问题（敌方某类牌是否至少一张）：
 *   1. 均匀先验：只看剩余牌池密度；
 *   2. 倾向先验：均匀 + 武将留牌倾向（guessHand 的 odds，不含公开证据）；
 *   3. 后验：倾向 + 公开放弃/超量弃置证据（guessHand.atLeastOneKey，AI 决策实际读的数）。
 * 同时输出后验校准曲线（ECE、实际频率 vs 平均预测），并分早盘/中后盘看。
 * 门禁：只有后验在 Brier 上显著优于倾向先验，或校准/分阶段显示明确可修项，才谈改信念层。
 */
import { BasicCardName, Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { guessHand, poolView, weightedAtLeastOne } from '../../src/engine/ai-memory'
import { keyKindOf, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}
function parseSeeds(raw: string): number[] {
    return raw.split(',').flatMap((part) => {
        const [a, b] = part.split('-').map(Number)
        if (Number.isFinite(b)) return Array.from({ length: b - a + 1 }, (_, i) => a + i)
        return Number.isFinite(a) ? [a] : []
    })
}

const seeds = parseSeeds(arg('seeds', '1000-1039'))
const steps = arg('steps', '20,40,60,80,100,120,140,160,180,200,220').split(',').map(Number).filter((n) => n > 0)
const kindsArg = arg('kinds', 'dodge,peach,slash,negate')
const kinds = kindsArg.split(',').filter((k) => k in KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[]
const outPath = arg('out', '../docs/reports/tactical-p4a-belief-calibration.json')
const rawPath = arg('raw', '')
const lateStep = Number(arg('late-step', '140'))

loadPatchBank({
    warm: {
        id: 'p4a-belief', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p4a-belief', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

function kindOfCard(c: any): string {
    const kind = keyKindOf(c.name)
    if (kind) return kind
    return c.name === BasicCardName.DODGE ? 'dodge' : c.name === BasicCardName.PEACH ? 'peach' : 'other'
}
function uniformPrior(unseen: number, left: number, handSize: number): number {
    if (handSize <= 0 || left <= 0 || unseen <= 0) return 0
    const n = Math.min(handSize, unseen)
    let none = 1
    for (let i = 0; i < n; i++) {
        const remain = unseen - i
        none *= Math.max(0, remain - left) / Math.max(1, remain)
        if (none <= 0) return 1
    }
    return Math.min(1, 1 - none)
}

interface Observation {
    seed: number
    step: number
    index: number
    kind: string
    handSize: number
    uniform: number
    tendency: number
    posterior: number
    truth: number
}

const observations: Observation[] = []
for (const seed of seeds) {
    let n = 0
    runSelfPlayGame(seed, Faction.WARM, {
        onSnapshot: (s: GameState) => {
            n += 1
            if (!steps.includes(n)) return
            const owner = Object.entries(s.players as Record<string, { faction: Faction }>)
                .find(([, p]) => p.faction === Faction.COOL)?.[0]
            if (!owner) return
            const pool = poolView(s, owner)
            s.generals.forEach((g: any, index: number) => {
                if (!g.alive || g.faction === Faction.COOL) return
                const handSize = g.hand.length
                if (handSize <= 0) return
                const guess = guessHand(s, owner, index)
                for (const kind of kinds) {
                    const truth = g.hand.some((c: any) => kindOfCard(c) === kind) ? 1 : 0
                    const tendency = weightedAtLeastOne(
                        pool.unseen, pool.left(kind), guess.unknown, guess.odds(kind))
                    observations.push({
                        seed, step: n, index, kind, handSize,
                        uniform: uniformPrior(pool.unseen, pool.left(kind), handSize),
                        tendency, posterior: guess.atLeastOneKey(kind), truth,
                    })
                }
            })
        },
    })
}

const brier = (list: Observation[], pick: (o: Observation) => number): number =>
    list.length === 0 ? Number.NaN : list.reduce((sum, o) => sum + (pick(o) - o.truth) ** 2, 0) / list.length
const mean = (values: number[]): number => values.length ? values.reduce((a, b) => a + b, 0) / values.length : Number.NaN
const sd = (values: number[]): number => {
    if (values.length < 2) return 0
    const m = mean(values)
    return Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / (values.length - 1))
}
function pairedDiff(list: Observation[], a: (o: Observation) => number, b: (o: Observation) => number): {
    mean: number; ciLow: number; ciHigh: number; snapshots: number
} {
    const groups = new Map<string, Observation[]>()
    for (const o of list) {
        const key = `${o.seed}:${o.step}`
        const bucket = groups.get(key) ?? []
        bucket.push(o)
        groups.set(key, bucket)
    }
    const diffs: number[] = []
    for (const bucket of groups.values()) {
        const aa = bucket.reduce((sum, o) => sum + (a(o) - o.truth) ** 2, 0) / bucket.length
        const bb = bucket.reduce((sum, o) => sum + (b(o) - o.truth) ** 2, 0) / bucket.length
        diffs.push(aa - bb)
    }
    const m = mean(diffs)
    const se = sd(diffs) / Math.sqrt(Math.max(1, diffs.length))
    return { mean: m, ciLow: m - 1.96 * se, ciHigh: m + 1.96 * se, snapshots: diffs.length }
}
function calibration(list: Observation[]): {
    ece: number; overconfidence: number;
    bins: Array<{ lo: number; hi: number; n: number; predicted: number; actual: number }>
} {
    const binsDef = [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.00001]]
    const bins = binsDef.map(([lo, hi]) => {
        const bucket = list.filter((o) => o.posterior >= lo && o.posterior < hi)
        return {
            lo, hi: hi > 1 ? 1 : hi, n: bucket.length,
            predicted: mean(bucket.map((o) => o.posterior)),
            actual: mean(bucket.map((o) => o.truth)),
        }
    })
    const ece = list.length === 0 ? Number.NaN : bins.reduce((sum, b) => sum + (b.n / list.length) * Math.abs(b.predicted - b.actual), 0)
    return { ece, overconfidence: mean(list.map((o) => o.posterior - o.truth)), bins: bins.filter((b) => b.n > 0) }
}

function summarize(list: Observation[]): Record<string, unknown> {
    const cal = calibration(list)
    return {
        observations: list.length,
        snapshots: new Set(list.map((o) => `${o.seed}:${o.step}`)).size,
        brierUniform: brier(list, (o) => o.uniform),
        brierTendency: brier(list, (o) => o.tendency),
        brierPosterior: brier(list, (o) => o.posterior),
        posteriorVsUniform: pairedDiff(list, (o) => o.uniform, (o) => o.posterior),
        posteriorVsTendency: pairedDiff(list, (o) => o.tendency, (o) => o.posterior),
        accuracyAt05: list.length ? list.filter((o) => (o.posterior >= 0.5) === (o.truth === 1)).length / list.length : Number.NaN,
        calibration: cal,
    }
}

const overall = summarize(observations)
const early = summarize(observations.filter((o) => o.step < lateStep))
const late = summarize(observations.filter((o) => o.step >= lateStep))
const byKind: Record<string, ReturnType<typeof summarize>> = {}
for (const kind of kinds) byKind[kind] = summarize(observations.filter((o) => o.kind === kind))
const byStep: Array<{ step: number; observations: number; brierUniform: number; brierTendency: number; brierPosterior: number }> = []
for (const step of steps) {
    const list = observations.filter((o) => o.step === step)
    if (list.length === 0) continue
    byStep.push({
        step, observations: list.length,
        brierUniform: brier(list, (o) => o.uniform),
        brierTendency: brier(list, (o) => o.tendency),
        brierPosterior: brier(list, (o) => o.posterior),
    })
}

const pv = overall.posteriorVsUniform as { ciLow: number; mean: number }
const pt = overall.posteriorVsTendency as { ciLow: number; mean: number }
const latePt = late.posteriorVsTendency as { ciLow: number; mean: number }
const earlyPt = early.posteriorVsTendency as { ciLow: number; mean: number }
const evidenceImprovesOverall = pv.ciLow > 0
const evidenceBeyondTendency = pt.ciLow > 0
const verdict = !evidenceImprovesOverall
    ? 'POSTERIOR_NOT_SIGNIFICANTLY_BETTER_THAN_UNIFORM'
    : (!evidenceBeyondTendency ? 'TENDENCY_DOES_THE_WORK_EVIDENCE_NO_EXTRA' : 'EVIDENCE_ADDS_SIGNAL')

const summary = {
    schema: 'tactical-p4a-belief-calibration/v1',
    phase: 'P4a',
    description: '拆解均匀/倾向/后验三层 Brier 并做校准与分阶段检查；不改生产 AI',
    seeds: seeds.length,
    steps,
    lateStep,
    kinds,
    verdict,
    evidenceImprovesOverall,
    evidenceBeyondTendency,
    overall,
    early,
    late,
    byKind,
    byStep,
    elapsedSec: 0,
}
console.log(`样本=${observations.length} 快照=${new Set(observations.map((o) => `${o.seed}:${o.step}`)).size}`)
console.log(`Brier 均匀=${(overall.brierUniform as number).toFixed(4)} 倾向=${(overall.brierTendency as number).toFixed(4)} 后验=${(overall.brierPosterior as number).toFixed(4)}`)
console.log(`后验−均匀 均值=${pv.mean.toFixed(4)} CI=${pv.ciLow.toFixed(4)}..${(pv as any).ciHigh.toFixed(4)}`)
console.log(`后验−倾向 均值=${pt.mean.toFixed(4)} CI=${pt.ciLow.toFixed(4)}..${(pt as any).ciHigh.toFixed(4)}`)
console.log(`早盘 后验−倾向=${earlyPt.mean.toFixed(4)} (${earlyPt.ciLow.toFixed(4)}..${(earlyPt as any).ciHigh.toFixed(4)}) 中后盘=${latePt.mean.toFixed(4)} (${latePt.ciLow.toFixed(4)}..${(latePt as any).ciHigh.toFixed(4)})`)
console.log(`校准 ECE=${(overall.calibration as any).ece.toFixed(4)} 过自信=${(overall.calibration as any).overconfidence.toFixed(4)} 判定=${verdict}`)
if (rawPath) {
    mkdirSync(dirname(rawPath), { recursive: true })
    writeFileSync(rawPath, JSON.stringify({ schema: 'tactical-p4a-raw/v1', observations }))
    console.log(`原始观测写入 ${rawPath}`)
}
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(summary, null, 2))
    console.log(`写入 ${outPath}`)
}
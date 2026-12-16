/**
 * P1c：把 P1a/P1b 的深推教师标签落成动作级数据集（只读回放，不改任何生产策略）。
 *
 * 用法（在 client 目录）：
 *   npm run probe:tactical:p1c -- --out=../docs/reports/tactical-p1c-dataset.json
 *
 * 读入：.batch/p1-rank-classic-deep.json（P1a）与 .batch/p1b-*-deep.json（P1b）。
 * 对每个被审计的 (seed, step) 用与秩审计相同的规则档重放整局，在出牌决策处抓取完整
 * PlayTrace.candidates（含 score/gain/risk/strategic/final/plans）。标签口径：
 *   - verdict=misplay        → teacher 首选 best（规则实选不是它）
 *   - verdict=ok 且 best=chosen → 确认规则首选正确
 *   - verdict=ok 且 best≠chosen → 未达门槛，标 inconclusive，不参与训练
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { Faction } from 'sgsoffline-shared'
import '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import type { SelfPlayDecision } from '../../src/engine/selfplay-loop'
import { runPairSelfPlay } from '../../src/modes/HappyPair/selfplay-pair'
import { runDdzSelfPlay } from '../../src/modes/FightTheLandlord/selfplay-ddz'
import type { PlayTrace } from '../../src/engine/local-ai-play'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface DeepReport {
    seed: number
    step: number
    chosen: string
    best: string | null
    verdict: 'ok' | 'misplay'
    activeIndex: number
    activeFaction: string | null
    worlds: number
    plies: number
    candidates: Array<{ key: string; ruleScore: number; chosen: boolean; mean: number | null }>
}

interface RunSpec {
    run: string
    mode: 'classic' | 'pair' | 'ddz'
    side?: 'landlord' | 'farmers'
    seeds: number[]
    reportPath: string
}

const RUNS: RunSpec[] = [
    { run: 'p1a-classic', mode: 'classic', seeds: [9000], reportPath: '.batch/p1-rank-classic-deep.json' },
    { run: 'classic', mode: 'classic', seeds: [9300, 9301, 9302, 9303, 9304], reportPath: '.batch/p1b-classic-deep.json' },
    { run: 'pair', mode: 'pair', seeds: [9400, 9401, 9402, 9403, 9404], reportPath: '.batch/p1b-pair-deep.json' },
    { run: 'ddz-landlord', mode: 'ddz', side: 'landlord', seeds: [9500, 9501, 9502, 9503, 9504], reportPath: '.batch/p1b-ddz-landlord-deep.json' },
    { run: 'ddz-farmers', mode: 'ddz', side: 'farmers', seeds: [9500, 9501, 9502, 9503, 9504], reportPath: '.batch/p1b-ddz-farmers-deep.json' },
]

function readDeep(path: string): DeepReport[] {
    const raw = readFileSync(path, 'utf8')
    let text = raw
    try {
        JSON.parse(raw)
    } catch {
        // 早期报告经 shell 重定向写入，带 npm 横幅；从最后一行完整 JSON 起算。
        const lines = raw.split(/\r?\n/)
        const jsonLine = [...lines].reverse().find((line) => line.trimStart().startsWith('{"schema"'))
        if (!jsonLine) throw new Error(`无法从 ${path} 解析 JSON`)
        text = jsonLine
    }
    const payload = JSON.parse(text) as { reports: DeepReport[] }
    return payload.reports
}

export interface CandidateRow {
    key: string
    score: number
    gain: number | null
    risk: number | null
    strategic: number | null
    final: number | null
    plans: string[]
    chosen: boolean
    isTeacherBest: boolean
}

export interface DecisionRow {
    id: string
    run: string
    mode: string
    side: string | null
    seed: number
    step: number
    gameKey: string
    label: 'misplay' | 'agree' | 'inconclusive'
    chosen: string
    teacherBest: string | null
    activeIndex: number
    activeFaction: string | null
    candidates: CandidateRow[]
}

function captureRun(spec: RunSpec): { rows: DecisionRow[]; mismatches: string[]; missing: string[] } {
    const reports = readDeep(spec.reportPath)
    const bySeed = new Map<number, Map<number, DeepReport>>()
    for (const report of reports) {
        if (!bySeed.has(report.seed)) bySeed.set(report.seed, new Map())
        bySeed.get(report.seed)!.set(report.step, report)
    }
    const rows: DecisionRow[] = []
    const mismatches: string[] = []
    const missing: string[] = []
    const seen = new Set<string>()

    const faction = Faction.WARM
    for (const seed of spec.seeds) {
        const targets = bySeed.get(seed)
        if (!targets || targets.size === 0) continue
        const onDecision = (decision: SelfPlayDecision) => {
            const play = decision.play
            const report = targets.get(decision.step)
            if (!play || !report) return
            const seenKey = `${seed}:${decision.step}`
            if (seen.has(seenKey)) return
            // 与 ai-decision-probe.pickProbes 同口径：有 act、按 final??score 降序、取前 3，
            // 补实选与 PASS。保留原候选引用，才能拿到 gain/risk/strategic/plans。
            const ranked = play.candidates
                .map((candidate) => ({ candidate, ruleScore: candidate.final ?? candidate.score }))
                .filter((entry) => entry.candidate.act !== undefined)
                .sort((a, b) => b.ruleScore - a.ruleScore)
            const probes: Array<{ key: string; ruleScore: number; chosen: boolean; candidate?: PlayTrace['candidates'][number] }> =
                ranked.slice(0, 3).map((entry) => ({
                    key: entry.candidate.key, ruleScore: entry.ruleScore,
                    chosen: entry.candidate.chosen === true, candidate: entry.candidate,
                }))
            const rankedChosen = ranked.find((entry) => entry.candidate.chosen === true)
            if (rankedChosen && !probes.some((probe) => probe.candidate === rankedChosen.candidate)) {
                probes.push({
                    key: rankedChosen.candidate.key, ruleScore: rankedChosen.ruleScore,
                    chosen: true, candidate: rankedChosen.candidate,
                })
            }
            probes.push({ key: 'PASS', ruleScore: 0, chosen: false })
            // 探针必须与深推报告同序同分，否则说明回放档位与秩审计不一致。
            const sameShape = probes.length === report.candidates.length
                && probes.every((probe, index) =>
                    probe.key === report.candidates[index].key
                    && Math.round(probe.ruleScore) === report.candidates[index].ruleScore)
            if (!sameShape) {
                mismatches.push(`${seenKey} trace=${probes.map((p) => `${p.key}:${Math.round(p.ruleScore)}`).join(',')} report=${report.candidates.map((c) => `${c.key}:${c.ruleScore}`).join(',')}`)
                return
            }
            seen.add(seenKey)
            const label: DecisionRow['label'] = report.verdict === 'misplay'
                ? 'misplay'
                : (report.best === report.chosen ? 'agree' : 'inconclusive')
            const teacherBest = label === 'misplay' ? report.best : (label === 'agree' ? report.chosen : null)
            const teacherBestIndex = teacherBest === null ? -1 : report.candidates.findIndex((entry) => entry.key === teacherBest)
            const chosenIndex = report.candidates.findIndex((entry) => entry.chosen)
            rows.push({
                id: `${spec.run}:${seed}:${decision.step}`,
                run: spec.run,
                mode: spec.mode,
                side: spec.side ?? null,
                seed,
                step: decision.step,
                gameKey: `${spec.run}:${seed}`,
                label,
                chosen: report.chosen,
                teacherBest,
                activeIndex: report.activeIndex,
                activeFaction: report.activeFaction,
                candidates: probes.map((probe, index) => {
                    const candidate = probe.candidate
                    return {
                        key: probe.key,
                        score: candidate ? candidate.score : 0,
                        gain: candidate?.gain ?? null,
                        risk: candidate?.risk ?? null,
                        strategic: candidate?.strategic ?? null,
                        final: candidate?.final ?? null,
                        plans: candidate?.plans ?? [],
                        chosen: index === chosenIndex,
                        isTeacherBest: index === teacherBestIndex,
                    }
                }),
            })
        }
        if (spec.mode === 'classic') {
            runSelfPlayGame(seed, faction, { poolVersion: 'brawl', onDecision })
        } else if (spec.mode === 'pair') {
            runPairSelfPlay(seed, faction, { poolVersion: 'brawl', onDecision })
        } else {
            runDdzSelfPlay(spec.side ?? 'landlord', seed, { poolVersion: 'brawl', onDecision })
        }
        for (const step of targets.keys()) {
            if (!seen.has(`${seed}:${step}`)) missing.push(`${spec.run}:${seed}:${step}`)
        }
    }
    return { rows, mismatches, missing }
}

// 与秩审计同一规则档：关闭搜索类实验，重放才是确定性的规则层。
loadPatchBank({
    warm: {
        id: 'p1c-dataset', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'p1c-dataset', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

const allRows: DecisionRow[] = []
const allMismatches: string[] = []
const allMissing: string[] = []
const perRun: Array<{ run: string; captured: number; misplay: number; agree: number; inconclusive: number }> = []
for (const spec of RUNS) {
    const captured = captureRun(spec)
    allRows.push(...captured.rows)
    allMismatches.push(...captured.mismatches)
    allMissing.push(...captured.missing)
    perRun.push({
        run: spec.run,
        captured: captured.rows.length,
        misplay: captured.rows.filter((row) => row.label === 'misplay').length,
        agree: captured.rows.filter((row) => row.label === 'agree').length,
        inconclusive: captured.rows.filter((row) => row.label === 'inconclusive').length,
    })
}

const outPath = arg('out')
const payload = {
    schema: 1,
    phase: 'P1c',
    description: '真实自对局深推教师标签的动作级数据集（只读回放）',
    labels: {
        misplay: '教师首选 best 优于规则实选',
        agree: '深推首选与规则实选一致',
        inconclusive: '深推有更优候选但未达门槛，不参与训练',
    },
    counts: {
        decisions: allRows.length,
        misplay: allRows.filter((row) => row.label === 'misplay').length,
        agree: allRows.filter((row) => row.label === 'agree').length,
        inconclusive: allRows.filter((row) => row.label === 'inconclusive').length,
        games: new Set(allRows.map((row) => row.gameKey)).size,
        candidates: allRows.reduce((sum, row) => sum + row.candidates.length, 0),
    },
    perRun,
    mismatches: allMismatches,
    missing: allMissing,
    decisions: allRows,
}
if (outPath) writeFileSync(outPath, `${JSON.stringify(payload, null, 1)}\n`)
console.log(JSON.stringify({ counts: payload.counts, perRun, mismatches: allMismatches.slice(0, 5), missing: allMissing.slice(0, 20) }, null, 2))
/**
 * 竞技场记账行的唯一构造口径（纯函数，便于断言）。
 *
 * 记账行只写胜率是不够的：两次记录之间可能换过价值先验权重，
 * 那样「这次改动有用」和「尺子换了」就混在一起，历史行不再可比。
 * 所以每行必须带：
 *  - `weights`：12 维叶评估权重的指纹（同指纹的行才能横向比较）；
 *  - `decision`：这一行到底该不该留下这个补丁（keep / drop / inconclusive）。
 *
 * 结论方向只认显著性：p ≥ 0.05 一律 inconclusive，不看胜率高低——
 * 50.2% 这种数字在 ±7pp 分辨率下不构成任何证据。
 */
import { createHash } from 'node:crypto'
import { VALUE_WEIGHTS } from '../../src/engine/ai-value'
import type { PairedSegment, PairedSummary } from './arena-stats'
import type { ArenaVerdict } from './arena-verdict'

export type ArenaDecision = 'keep' | 'drop' | 'inconclusive' | 'calibrate' | 'no-hits'

/** 权重指纹：改一位小数就会换指纹，用来把历史行分组 */
export function weightsFingerprint(weights: readonly number[] = VALUE_WEIGHTS): string {
    const text = weights.map((value) => value.toFixed(4)).join(',')
    return createHash('sha1').update(text).digest('hex').slice(0, 8)
}

export function decideOf(verdict: ArenaVerdict, winRate: number, pValue: number): ArenaDecision {
    if (verdict.kind === 'baseline') return 'calibrate'
    if (verdict.kind === 'no-hits') return 'no-hits'
    if (verdict.kind === 'inconclusive') return 'inconclusive'
    if (!(pValue < 0.05)) return 'inconclusive'
    return winRate > 0.5 ? 'keep' : 'drop'
}

export interface ArenaRecordInput {
    at: string
    label: string
    patchId: string
    fast: boolean
    seeds: number[]
    games: number
    wins: number
    losses: number
    draws: number
    winRate: number
    ci: [number, number]
    elo: number
    pValue: number
    verdict: ArenaVerdict
    weights?: readonly number[]
    /** 种子级配对统计（pairedSummary）；旧调用方不传时只写旧字段 */
    paired?: PairedSummary
    /** 按种子连续切段的稳定性读数 */
    segments?: readonly PairedSegment[]
    /** 预注册假设，原样留痕 */
    hypothesis?: string
}

export function buildArenaRecord(input: ArenaRecordInput): Record<string, unknown> {
    const seedFrom = input.seeds[0] ?? null
    const seedTo = input.seeds[input.seeds.length - 1] ?? null
    const paired = input.paired
    return {
        at: input.at,
        kind: input.verdict.kind === 'baseline' ? 'calibrate'
            : input.verdict.kind === 'no-hits' ? 'no-hits' : 'candidate',
        label: input.label,
        patch: input.patchId,
        fast: input.fast,
        seeds: input.seeds,
        seedFrom,
        seedTo,
        games: input.games,
        wins: input.wins,
        losses: input.losses,
        draws: input.draws,
        winRate: input.winRate,
        ci: input.ci,
        ciMethod: paired ? 'paired-bootstrap' : 'wilson',
        elo: input.elo,
        p: input.pValue,
        verdict: input.verdict.text,
        verdictKind: input.verdict.kind,
        weights: weightsFingerprint(input.weights),
        decision: decideOf(input.verdict, input.winRate, input.pValue),
        hypothesis: input.hypothesis ?? null,
        ...(paired ? {
            pairSeeds: paired.seeds,
            pairSe: paired.se,
            pairP: paired.p,
            pairElo: paired.elo,
            pairEloCi: [paired.eloLow, paired.eloHigh],
            pairBreakdown: {
                sweptWin: paired.sweptWin, sweptLoss: paired.sweptLoss,
                split: paired.split, idle: paired.idle,
            },
        } : {}),
        ...(input.segments ? {
            segments: input.segments.map((seg) => ({
                from: seg.from, to: seg.to, seeds: seg.seeds,
                winRate: seg.rate, ci: [seg.low, seg.high],
            })),
        } : {}),
    }
}

/**
 * 自对弈搜索观测：把每步决策归入阶段与宏动作线，供 summary.txt / summary.json 汇总。
 *
 * 只做纯统计，不参与决策。字段名是外部契约：scripts/batch-selfplay.mjs 直接按同名
 * 字段求和，docs/design/test-selfplay.md 记录口径；改名或改形状要一起改。
 */

export type DecisionPhase = 'prepare' | 'judge' | 'draw' | 'play' | 'discard' | 'respond' | 'negate'

export const DECISION_PHASES: readonly DecisionPhase[] = [
    'prepare', 'judge', 'draw', 'play', 'discard', 'respond', 'negate',
]

export const PHASE_LABELS: Record<DecisionPhase, string> = {
    prepare: '准备',
    judge: '判定',
    draw: '摸牌',
    play: '出牌',
    discard: '弃牌',
    respond: '响应',
    negate: '无懈',
}

export type RespondWindow = 'respond' | 'negate'

export interface PhaseDecisionInput {
    /** 响应决策来自哪个窗口；出牌决策没有该字段 */
    window?: RespondWindow
    /** 弃牌阶段的决策快照；有该字段时优先按弃牌归桶 */
    discard?: unknown
    /** 引擎回合阶段原值（turnPhase），仅出牌决策有意义 */
    turnPhase?: string
}

/** 准备/判定/摸牌/出牌/弃牌按引擎回合阶段归桶，响应与无懈按窗口单独成桶 */
export function phaseOfDecision(input: PhaseDecisionInput): DecisionPhase {
    if (input.discard) return 'discard'
    if (input.window === 'negate') return 'negate'
    if (input.window === 'respond') return 'respond'
    switch (input.turnPhase) {
        case 'turn_start':
            return 'prepare'
        case 'judge':
            return 'judge'
        case 'draw':
            return 'draw'
        case 'discard':
            return 'discard'
        case 'action':
        default:
            return 'play'
    }
}

export interface SearchPhaseStat {
    /** 该阶段的决策数（含未进入搜索的决策） */
    decisions: number
    /** 实际进入宏动作搜索的决策数 */
    searches: number
    /** 搜索改写规则首选的次数 */
    swaps: number
    /** 参与搜索的宏代表数合计 */
    reps: number
    /** 首选与次选的分差合计；只有进入搜索的决策才累加 */
    marginSum: number
    evaluated: number
    elapsedMs: number
}

export type PhaseStats = Record<DecisionPhase, SearchPhaseStat>

export function emptyPhaseStats(): PhaseStats {
    const stats = {} as PhaseStats
    for (const phase of DECISION_PHASES) {
        stats[phase] = { decisions: 0, searches: 0, swaps: 0, reps: 0, marginSum: 0, evaluated: 0, elapsedMs: 0 }
    }
    return stats
}

export interface MacroLineStat {
    /** 该宏线被选为代表候选的次数 */
    reps: number
    /** 其中最终被执行的次数 */
    chosen: number
    /** 规则先验合计，用于和推演分对照 */
    priorSum: number
    /** 有推演中位数的次数（推演可能整线失败） */
    medianCount: number
    medianSum: number
}

export type MacroStats = Record<string, MacroLineStat>

/** 宏代表选择的漏斗计数；与 ai-pimc.MacroRepFunnel 同名同形 */
export interface MacroFunnelTelemetry {
    candidates: number
    buckets: number
    perMacroDropped: number
    spreadDropped: number
    limitDropped: number
    gapSum: number
    gapCount: number
}

/** 搜索遥测的结构子集：PlayTrace['search'] 与这里保持字段名一致 */
export interface SearchTelemetry {
    reps: number
    margin: number
    evaluated: number
    elapsedMs: number
    swapped: boolean
    details?: ReadonlyArray<{ macro: string; prior: number; median: number | null; chosen: boolean }>
    funnel?: MacroFunnelTelemetry
}

/** 记一次决策：决策数总是加一，没进搜索的只影响分母（改写率 = swaps / searches） */
export function noteDecision(
    stats: PhaseStats,
    phase: DecisionPhase,
    search?: SearchTelemetry | null,
): void {
    const bucket = stats[phase]
    bucket.decisions++
    if (!search) return
    bucket.searches++
    bucket.reps += search.reps
    bucket.marginSum += search.margin
    bucket.evaluated += search.evaluated
    bucket.elapsedMs += search.elapsedMs
    if (search.swapped) bucket.swaps++
}

/** 把搜索结果里的每条宏线并入宏线统计；同一决策内同名宏线只会有一次 */
export function noteMacros(stats: MacroStats, search?: SearchTelemetry | null): void {
    if (!search?.details) return
    for (const item of search.details) {
        const bucket = stats[item.macro] ?? { reps: 0, chosen: 0, priorSum: 0, medianCount: 0, medianSum: 0 }
        bucket.reps++
        bucket.priorSum += item.prior
        if (item.median !== null && Number.isFinite(item.median)) {
            bucket.medianCount++
            bucket.medianSum += item.median
        }
        if (item.chosen) bucket.chosen++
        stats[item.macro] = bucket
    }
}

export type FunnelStat = MacroFunnelTelemetry

export function emptyFunnelStat(): FunnelStat {
    return {
        candidates: 0, buckets: 0, perMacroDropped: 0,
        spreadDropped: 0, limitDropped: 0, gapSum: 0, gapCount: 0,
    }
}

// ─────────────────────────────────────────────────────────────
// 技能发动统计（准备/判定/摸牌这些"没有出牌决策"的阶段主要看技能）
// ─────────────────────────────────────────────────────────────

/** 按回合阶段 × 技能 id 统计发动次数；阶段口径与决策归桶一致 */
export type SkillPhaseStats = Record<DecisionPhase, Record<string, number>>

export function emptySkillStats(): SkillPhaseStats {
    const stats = {} as SkillPhaseStats
    for (const phase of DECISION_PHASES) stats[phase] = {}
    return stats
}

/** 记一次技能发动；pendingType 形式的技能（skill_xxx）也按同一个键计数 */
export function noteSkill(stats: SkillPhaseStats, phase: DecisionPhase, skillId: string): void {
    const bucket = stats[phase]
    bucket[skillId] = (bucket[skillId] ?? 0) + 1
}

/** 把一段技能计数并入总数；汇总脚本按阶段求和 */
export function mergeSkillStats(target: SkillPhaseStats, source?: Partial<Record<string, Record<string, number>>> | null): void {
    if (!source) return
    for (const phase of DECISION_PHASES) {
        const bucket = source[phase]
        if (!bucket) continue
        for (const [skillId, count] of Object.entries(bucket)) {
            if (typeof count !== 'number' || !Number.isFinite(count)) continue
            target[phase][skillId] = (target[phase][skillId] ?? 0) + count
        }
    }
}

/** 代表选择的漏斗累加：只有进了宏动作搜索的决策才有数据 */
export function noteFunnel(stat: FunnelStat, search?: SearchTelemetry | null): void {
    const funnel = search?.funnel
    if (!funnel) return
    stat.candidates += funnel.candidates
    stat.buckets += funnel.buckets
    stat.perMacroDropped += funnel.perMacroDropped
    stat.spreadDropped += funnel.spreadDropped
    stat.limitDropped += funnel.limitDropped
    stat.gapSum += funnel.gapSum
    stat.gapCount += funnel.gapCount
}

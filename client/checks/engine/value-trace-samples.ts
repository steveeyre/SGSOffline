/**
 * 从 selfplay:review 的逐动作轨迹（traces/seed-*.jsonl）里取价值网训练样本。
 *
 * 轨迹是「一行一条决策 + 文件末尾一行终局标签」：
 *   决策行带 `prior`（12 维公开局面特征，只有出牌决策才有）和 `faction`；
 *   result 行带 `winner`，就是这条决策的标签来源。
 *
 * 把这个解析单独放一份纯函数，是为了让闭环能进 check：
 * 训练脚本读错格式只会表现为「样本为 0 / 权重全零」，不会报错。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export type ValueSample = { x: number[]; y: number }

export interface TraceLine {
    kind?: string
    faction?: string
    prior?: number[]
    /** 这一步动作本身的 6 维特征；只有 `withPrior` 口径的对局才写 */
    actionPrior?: number[]
    winner?: string | null
    ok?: boolean
    play?: unknown
    discard?: unknown
}

/** 动作特征的维数；与 `ACTION_FEATURES.length` 一致，这里写死是为了让解析层零依赖 */
export const ACTION_DIM = 6

export interface TraceSampleResult {
    samples: ValueSample[]
    /** 同时有 prior 与 actionPrior 的行：18 维（12 局面 + 6 动作）样本 */
    actionSamples: ValueSample[]
    /** 出牌决策却没写 prior 的行数（真缺口） */
    withoutPrior: number
    /** 有 prior、没有 actionPrior 的出牌决策（旧轨迹，动作模型用不了） */
    withoutAction: number
    /** 响应/技能决策行数（本来就没有 prior，不是缺口） */
    nonPlay: number
    /** 没有 result 行、或该局没打完的文件 */
    withoutResult: number
}

/** 一条决策行的原始内容：稠密标签要按行序前视，所以除了样本还要保留顺序与行动方 */
export interface TraceRow {
    x: number[]
    action?: number[]
    faction?: string
}

export interface TraceParseResult {
    rows: TraceRow[]
    winner: string | null
    withoutPrior: number
    withoutAction: number
    nonPlay: number
    /** 没有 result 行、或该局没打完 */
    withoutResult: boolean
}

/** 唯一的轨迹解析入口：样本与稠密标签都从这里取，避免两份解析悄悄跑偏 */
export function parseTrace(text: string): TraceParseResult {
    const result: TraceParseResult = {
        rows: [], winner: null, withoutPrior: 0, withoutAction: 0, nonPlay: 0, withoutResult: false,
    }
    let winner: string | null | undefined
    for (const line of text.split('\n')) {
        if (!line.trim()) continue
        let parsed: TraceLine
        try {
            parsed = JSON.parse(line) as TraceLine
        } catch {
            continue
        }
        if (parsed.kind === 'result') {
            winner = parsed.ok === false ? null : (parsed.winner ?? null)
            continue
        }
        if (!parsed.prior) {
            if (parsed.play || parsed.discard) result.withoutPrior++
            else result.nonPlay++
            continue
        }
        const action = parsed.actionPrior
        const usable = action && action.length === ACTION_DIM && action.every((v) => Number.isFinite(v))
        if (!usable) result.withoutAction++
        result.rows.push({ x: parsed.prior, action: usable ? action : undefined, faction: parsed.faction })
    }
    if (!winner) {
        result.withoutResult = result.rows.length > 0
        return result
    }
    result.winner = winner
    return result
}

export function samplesFromTraceText(text: string): TraceSampleResult {
    const parsed = parseTrace(text)
    const result: TraceSampleResult = {
        samples: [], actionSamples: [],
        withoutPrior: parsed.withoutPrior,
        withoutAction: parsed.withoutAction,
        nonPlay: parsed.nonPlay,
        withoutResult: parsed.withoutResult ? 1 : 0,
    }
    if (!parsed.winner) return result
    for (const row of parsed.rows) {
        if (!row.faction) continue
        const y = row.faction === parsed.winner ? 1 : 0
        result.samples.push({ x: row.x, y })
        if (row.action) result.actionSamples.push({ x: [...row.x, ...row.action], y })
    }
    return result
}

/** 把 --traces 参数展开成 jsonl 文件列表：目录取全部 *.jsonl，文件原样返回 */
export function listTraceFiles(target: string): string[] {
    if (!statSync(target).isDirectory()) return [target]
    return readdirSync(target)
        .filter((name) => name.endsWith('.jsonl'))
        .sort()
        .map((name) => join(target, name))
}

export function collectTraceSamples(target: string): TraceSampleResult & { files: number } {
    const files = listTraceFiles(target)
    const total: TraceSampleResult & { files: number } = {
        samples: [], actionSamples: [], withoutPrior: 0, withoutAction: 0, nonPlay: 0, withoutResult: 0,
        files: files.length,
    }
    for (const file of files) {
        const part = samplesFromTraceText(readFileSync(file, 'utf8'))
        total.samples.push(...part.samples)
        total.actionSamples.push(...part.actionSamples)
        total.withoutPrior += part.withoutPrior
        total.withoutAction += part.withoutAction
        total.nonPlay += part.nonPlay
        total.withoutResult += part.withoutResult
    }
    return total
}

/**
 * 一局一份的解析结果（顺序保留）：稠密标签要在同一局内向前看，按文件切开是必要的；
 * 顺便让「按局切分 train / holdout」不用再靠行号猜。
 */
export function collectTraceGames(target: string): Array<{ file: string; parsed: TraceParseResult }> {
    return listTraceFiles(target).map((file) => ({
        file,
        parsed: parseTrace(readFileSync(file, 'utf8')),
    }))
}

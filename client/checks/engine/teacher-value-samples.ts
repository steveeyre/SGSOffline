/**
 * 教师轨迹（`_teacher-trace.ts` 落盘的 `TeacherDecision` 行）→ 价值训练样本。
 *
 * 一行决策带：
 *   - `prior`：行动方视角的公开局面特征（`valueFeatures`，与 VALUE_FEATURES 同序）；
 *   - `candidates[]`：老师搜索过的候选，`median` 是叶分单位的 Q；
 *   - 同文件末尾的 `result` 行：`winner`（该局胜方）。
 *
 * 这里抽两个量：
 *   - `qBest`：候选里有限 `median` 的最大值 —— 老师看到牌堆与暗牌后的局面估值（叶分）；
 *   - `qChosen`：老师最终执行候选的 `median` —— 实际动作的估值（诊断用）。
 *
 * 叶分与胜率的换算是 `ai-value.LEAF_SCALE`（400 叶分 = 1 logit），但绝对偏移没有校准过；
 * 所以拟合脚本先用训练局做 Platt 缩放 `sigmoid(a + b·qBest/LEAF_SCALE)` 再当软标签，
 * 不在本模块里悄悄假设它已校准。
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { FitSample } from './value-fit'

export interface TeacherTraceRow {
    seed: number
    x: number[]
    faction?: string
    /** 老师对局面的估值：候选有限 median 的最大值（叶分）；无有限推演时为 null */
    qBest: number | null
    /** 老师执行候选的 median（叶分） */
    qChosen: number | null
    /** 老师首选与次名的搜索分差 */
    margin: number | null
    step: number
    round: number
}

export interface TeacherTraceParse {
    rows: TeacherTraceRow[]
    winner: string | null
    /** 缺 prior 或缺有限 median 而丢弃的行数 */
    skipped: number
}

interface CandidateLike {
    median?: unknown
    chosen?: unknown
}

/** 解析一局教师轨迹文件（jsonl）；没有 result 行或 ok=false 时 winner 为 null */
export function parseTeacherTrace(text: string): TeacherTraceParse {
    const rows: TeacherTraceRow[] = []
    let winner: string | null = null
    let skipped = 0
    for (const line of text.split('\n')) {
        if (!line.trim()) continue
        let parsed: Record<string, unknown>
        try {
            parsed = JSON.parse(line) as Record<string, unknown>
        } catch {
            continue
        }
        if (parsed.kind === 'result') {
            winner = parsed.ok === false ? null : (typeof parsed.winner === 'string' ? parsed.winner : null)
            continue
        }
        const prior = parsed.prior
        const candidates = Array.isArray(parsed.candidates) ? (parsed.candidates as CandidateLike[]) : []
        if (!Array.isArray(prior) || prior.length === 0) {
            skipped++
            continue
        }
        const finite: number[] = []
        let qChosen: number | null = null
        for (const candidate of candidates) {
            const median = candidate.median
            if (typeof median === 'number' && Number.isFinite(median)) {
                finite.push(median)
                if (candidate.chosen === true) qChosen = median
            }
        }
        if (finite.length === 0) {
            skipped++
            continue
        }
        rows.push({
            seed: typeof parsed.seed === 'number' ? parsed.seed : -1,
            x: prior.map(Number),
            faction: typeof parsed.faction === 'string' ? parsed.faction : undefined,
            qBest: Math.max(...finite),
            qChosen,
            margin: typeof parsed.margin === 'number' && Number.isFinite(parsed.margin) ? parsed.margin : null,
            step: typeof parsed.step === 'number' ? parsed.step : -1,
            round: typeof parsed.round === 'number' ? parsed.round : -1,
        })
    }
    return { rows, winner, skipped }
}

export interface TeacherGame {
    seed: number
    rows: TeacherTraceRow[]
    winner: string | null
}

/** 把一局教师轨迹转成带整局胜负标签的样本（只有 faction 明确的行） */
export function outcomeSamplesOf(game: TeacherGame): Array<FitSample & { seed: number }> {
    if (!game.winner) return []
    return game.rows
        .filter((row) => row.faction)
        .map((row) => ({ seed: game.seed, x: row.x, y: row.faction === game.winner ? 1 : 0 }))
}

/**
 * 按局切分，按胜负分层、种子排序后交替分配（与 `value-fit.splitByGame` 同口径，
 * 只是这里的胜负在游戏级判断，不依赖行级标签）。
 */
export function splitTeacherGames(games: readonly TeacherGame[]): { train: TeacherGame[]; holdout: TeacherGame[] } {
    const train: TeacherGame[] = []
    const holdout: TeacherGame[] = []
    const buckets = [
        games.filter((g) => g.winner === 'warm'),
        games.filter((g) => g.winner === 'cool'),
        games.filter((g) => !g.winner),
    ]
    for (const bucket of buckets) {
        [...bucket].sort((a, b) => a.seed - b.seed).forEach((game, index) => {
            (index % 2 === 0 ? train : holdout).push(game)
        })
    }
    return { train, holdout }
}

/** 从教师轨迹目录里挑最近修改的一个（`.batch/teacher-*`）；找不到返回 null */
export function latestTeacherTraceDir(root: string = '.batch'): string | null {
    if (!existsSync(root)) return null
    const candidates = readdirSync(root)
        .filter((name) => name.startsWith('teacher-'))
        .map((name) => join(root, name, 'traces'))
        .filter((dir) => existsSync(dir))
        .map((dir) => ({ dir, mtime: statSync(dir).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime)
    return candidates[0]?.dir ?? null
}
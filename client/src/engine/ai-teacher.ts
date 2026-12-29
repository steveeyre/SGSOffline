/**
 * 教师视角（特权信息）决策样本：从一条出牌轨迹里抽出「老师对每个候选的 Q」。
 *
 * 背景：实验开关 `teacher_vision` 打开后，`ai-determinize.ts` 的确定化会直接返回，
 * 搜索世界就是真实世界（牌堆顺序与敌方暗牌可见）。于是 `PlayTrace.search.details`
 * 里的 `median` / `score` 就是「看得到牌堆与对方手牌的老师」给出的候选估值。
 *
 * 这里只做纯函数抽取，不读暗牌本身：
 *   - `prior` 是 `valueFeatures` 的公开局面特征（学生视角可观测），是学生侧唯一允许进模型的局面列；
 *   - `candidates` 是老师搜索过的候选及其 Q（`median`）与合成排序分（`score`）；
 *   - `teacherTarget` 只在老师首名与次名拉开 `TEACHER_MIN_MARGIN` 时给标签，平局丢弃。
 *
 * 注意：这是「真实隐藏状态下的老师 Q」。学生信息集下的蒸馏目标应是对同一公开局面的
 * 多个隐藏状态取平均（`checks/engine/_teacher-trace.ts` 只负责把每条决策的老师 Q
 * 原样抽出来落盘，不做平均）。
 */
import type { PlayTrace } from './ai-play-trace'

/** 老师首名与次名的搜索分差低于该值视为平局：不产蒸馏标签（默认 8，与宏线提前停止门槛同量级） */
export const TEACHER_MIN_MARGIN = 8

export interface TeacherCandidate {
    key: string
    macro: string
    /** 规则层先验分（学生也能算出来） */
    prior: number
    /** 老师搜索的推演中位数（Q）；该候选没进搜索/没有有效推演时为 null */
    median: number | null
    /** 老师搜索分（先验与推演的合成，排序依据） */
    score: number
    /** 进入搜索后的有效样本数 */
    samples: number
    chosen: boolean
}

export interface TeacherDecision {
    seed: number
    step: number
    round: number
    faction: string | null
    /** 学生视角可观测的公开局面特征（与 VALUE_FEATURES 同序） */
    prior: number[]
    candidates: TeacherCandidate[]
    /** 老师搜索分第一名 */
    teacherKey: string | null
    /** 老师首名与次名的搜索分差 */
    margin: number | null
    /** 该步实际执行的候选（搜索没改写时是规则首选） */
    chosenKey: string | null
}

/** 只依赖轨迹里的结构字段，检查里可用最小对象构造样本；`PlayTrace` 结构上可直接传入 */
export interface TeacherTraceLike {
    seed: number
    step: number
    round: number
    faction?: string
    prior?: number[]
    play?: {
        search?: {
            chosenKey?: string
            details: ReadonlyArray<{
                macro: string
                key: string
                prior: number
                median: number | null
                score: number
                samples: number
                chosen: boolean
            }>
        } | null
    } | null
}

/** 从一条带搜索遥测与公开特征的出牌轨迹抽一条老师决策；缺搜索/缺特征/不足两个候选时返回 null */
export function teacherDecisionOf(trace: TeacherTraceLike): TeacherDecision | null {
    const search = trace.play?.search
    if (!search || !Array.isArray(search.details) || search.details.length < 2) return null
    const prior = trace.prior
    if (!prior || prior.length === 0) return null
    const candidates: TeacherCandidate[] = search.details.map((detail) => ({
        key: detail.key,
        macro: detail.macro,
        prior: detail.prior,
        median: detail.median,
        score: detail.score,
        samples: detail.samples,
        chosen: detail.chosen,
    }))
    const ranked = [...candidates].sort((a, b) => b.score - a.score)
    const top = ranked[0]
    const second = ranked[1]
    return {
        seed: trace.seed,
        step: trace.step,
        round: trace.round,
        faction: trace.faction ?? null,
        prior: [...prior],
        candidates,
        teacherKey: top?.key ?? null,
        margin: top && second ? top.score - second.score : null,
        chosenKey: search.chosenKey ?? null,
    }
}

export interface TeacherLabel {
    key: string
    margin: number
}

/**
 * 老师标签：搜索分第一名，且与第二名的分差达到 `minMargin` 才返回。
 * 平局（分差不够）返回 null —— 这类样本对蒸馏只是噪声。
 */
export function teacherTarget(decision: TeacherDecision, minMargin = TEACHER_MIN_MARGIN): TeacherLabel | null {
    if (!decision.teacherKey || decision.margin === null) return null
    if (decision.margin < minMargin) return null
    return { key: decision.teacherKey, margin: decision.margin }
}

export interface TeacherSummary {
    decisions: number
    /** 有两个及以上候选、可比较 Q 的决策数 */
    comparable: number
    /** 分差达到门槛、能产出标签的决策数 */
    labeled: number
    /** 可比较决策的平均分差 */
    meanMargin: number
    /** 老师第一名与该步实际执行一致的决策数 */
    teacherIsChosen: number
}

export function summarizeTeacherDecisions(decisions: readonly TeacherDecision[], minMargin = TEACHER_MIN_MARGIN): TeacherSummary {
    let comparable = 0
    let labeled = 0
    let marginSum = 0
    let teacherIsChosen = 0
    for (const decision of decisions) {
        if (decision.margin === null) continue
        comparable++
        marginSum += decision.margin
        if (teacherTarget(decision, minMargin)) labeled++
        if (decision.teacherKey && decision.teacherKey === decision.chosenKey) teacherIsChosen++
    }
    return {
        decisions: decisions.length,
        comparable,
        labeled,
        meanMargin: comparable > 0 ? Math.round((marginSum / comparable) * 10) / 10 : 0,
        teacherIsChosen,
    }
}

/** `PlayTrace` 是否可以直接当 `TeacherTraceLike` 传入的编译期保险（仅类型，不运行） */
export type TeacherTraceCompatible = PlayTrace extends TeacherTraceLike ? true : never
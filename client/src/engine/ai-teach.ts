/**
 * 出牌示教层：把玩家亲手打出的出牌决策当作无失误范例，
 * 学出「这名武将在这种局面下，哪张牌的使用值该高/该低」。
 *
 * 量纲与 `BASE_SCORE` / `USE_VALUE` 一致：示教补分直接加在候选的预设分上，
 * 等价于把这张牌的使用值上调/下调同样的点数（4.1 与 4.4 是同一张表的两面）。
 * 它不参与引擎结算，也不改写 `USE_VALUE` 常量，只在「复杂局面」里给候选排序加一个有界偏置。
 *
 * 三道上限，避免几条随手打出的牌把 AI 带偏：
 * - 单个 (武将, 局面桶, 动作键) 的补分钳制在 ±TEACH_MAX_DELTA；
 * - 样本不足 `TEACH_MIN_SAMPLES` 的格不产出补分；
 * - 只有「过门槛候选 ≥ 3 且前二名分差 ≤ TEACH_COMPLEX_GAP」的复杂局面才应用；
 *   斩杀窗口由调用方直接跳过（那一刻只有一个正确解，不需要示教）。
 *
 * 数据来自 `teach-store.ts`：浏览器用本机对局日志拟合，命令行用导出的日志复算。
 * 本模块保持纯函数，便于检查与离线复现。
 */
import type { GameState } from 'sgsoffline-shared'

/** 单个格子的最大补分；超过它就不是「校正」而是「改写策略」了 */
export const TEACH_MAX_DELTA = 12
/** 一个格子至少要有多少样本才允许产出补分 */
export const TEACH_MIN_SAMPLES = 5
/** 贝叶斯收缩的伪计数：样本越少，补分越贴近 0 */
export const TEACH_PRIOR = 4
/** 把规则分折算成选择概率的温度：25 分约差一个数量级 */
export const TEACH_TEMPERATURE = 25
/** 选择率残差 → 规则分的放大系数；0.3 的残差在 5 个样本时约产出 10 分 */
export const TEACH_GAIN = 60
/** 复杂局面的门槛候选数（分数 ≥ PASS_SCORE 的候选） */
export const TEACH_COMPLEX_MIN_OPTIONS = 3
/** 复杂局面的前二名分差上限；差距更大时规则 AI 本来就不需要示教 */
export const TEACH_COMPLEX_GAP = 12
/** 全局表回退时的折扣：跨武将的先验只当作弱提示 */
export const TEACH_GLOBAL_WEIGHT = 0.5

/**
 * 局面桶：只按「体力」与「手牌密度」分四格。
 * 再细的分桶会让每格样本迅速掉到个位数，补分变成噪点。
 */
export type TeachBucket = 'hp-low|hand-tight' | 'hp-low|hand-open' | 'hp-ok|hand-tight' | 'hp-ok|hand-open'

export const TEACH_BUCKETS: TeachBucket[] = [
    'hp-low|hand-tight', 'hp-low|hand-open', 'hp-ok|hand-tight', 'hp-ok|hand-open',
]

/** 体力 ≤ 2 视为残血；手牌 ≤ 3 视为手紧 */
export function teachBucketOf(hp: number, handCount: number): TeachBucket {
    const low = hp <= 2
    const tight = handCount <= 3
    return `${low ? 'hp-low' : 'hp-ok'}|${tight ? 'hand-tight' : 'hand-open'}` as TeachBucket
}

/** 一条示教样本：某个武将在某个局面下，AI 报出了哪些动作、玩家选了哪一个 */
export interface TeachSample {
    generalId: string
    hp: number
    handCount: number
    /** 去重后的候选动作键（同一张牌多个目标只算一次） */
    keys: string[]
    /** 与 keys 对应的规则 AI 原始分（不含示教补分） */
    scores: number[]
    /** 玩家实际选择的动作键；不在候选里时为 null */
    chosen: string | null
}

export interface TeachCell {
    /** 样本数（该键被报出的次数） */
    n: number
    /** 经验选择率 = 被选中次数 / 报出次数 */
    rate: number
    /** 规则 AI 的选择率期望（softmax 平均） */
    expected: number
    /** 学到的补分，已钳制到 ±TEACH_MAX_DELTA */
    delta: number
}

export interface TeachTable {
    version: 1
    /** 参与拟合的决策样本数 */
    samples: number
    /** 武将 → 局面桶 → 动作键 */
    generals: Record<string, Record<string, Record<string, TeachCell>>>
    /** 跨武将的池化表：某名武将自己的样本不够时按 TEACH_GLOBAL_WEIGHT 回退 */
    global: Record<string, Record<string, TeachCell>>
}

export function emptyTeachTable(): TeachTable {
    return { version: 1, samples: 0, generals: {}, global: {} }
}

function clamp(value: number, min: number, max: number): number {
    return value < min ? min : value > max ? max : value
}

/** 规则分的 softmax 选择概率；温度固定，避免不同局面量纲漂移 */
function softmaxShare(scores: number[]): number[] {
    const max = Math.max(...scores)
    const weights = scores.map((score) => Math.exp((score - max) / TEACH_TEMPERATURE))
    const total = weights.reduce((sum, weight) => sum + weight, 0)
    return weights.map((weight) => weight / total)
}

interface Tally {
    n: number
    /** 被选中的次数 */
    wins: number
    /** 规则 AI 期望的选中次数 */
    expected: number
}

function bump(tally: Map<string, Tally>, key: string, expected: number, chosen: boolean): void {
    const cell = tally.get(key) ?? { n: 0, wins: 0, expected: 0 }
    cell.n += 1
    cell.expected += expected
    if (chosen) cell.wins += 1
    tally.set(key, cell)
}

function cellOf(tally: Tally): TeachCell {
    const rate = tally.n > 0 ? tally.wins / tally.n : 0
    const expected = tally.n > 0 ? tally.expected / tally.n : 0
    const shrink = tally.n / (tally.n + TEACH_PRIOR)
    const delta = Math.round(clamp(TEACH_GAIN * (rate - expected) * shrink, -TEACH_MAX_DELTA, TEACH_MAX_DELTA))
    return { n: tally.n, rate: Number(rate.toFixed(3)), expected: Number(expected.toFixed(3)), delta }
}

/** 同一张牌多个目标会重复报价：按动作键去重，取最高分 */
function dedupeCandidates(sample: TeachSample): { keys: string[]; scores: number[] } {
    const best = new Map<string, number>()
    sample.keys.forEach((key, index) => {
        const score = sample.scores[index] ?? 0
        const prev = best.get(key)
        if (prev === undefined || score > prev) best.set(key, score)
    })
    return { keys: [...best.keys()], scores: [...best.values()] }
}

/**
 * 示教样本 → 补分表。
 *
 * 期望来自规则 AI 的 softmax 选择率：某个键被报出 10 次、规则 AI 认为它该被选中 2 次，
 * 而玩家选了 6 次，残差 0.4 经收缩后折算成正补分——意思是「这张牌的使用值被规则表低估了」。
 */
export function fitTeachTable(samples: readonly TeachSample[]): TeachTable {
    const table = emptyTeachTable()
    const generalTally = new Map<string, Map<string, Map<string, Tally>>>()
    const globalTally = new Map<string, Map<string, Tally>>()
    const used = new Set<TeachSample>()

    for (const sample of samples) {
        if (!sample.generalId || !sample.chosen) continue
        const { keys, scores } = dedupeCandidates(sample)
        if (keys.length < 2 || !keys.includes(sample.chosen)) continue
        const bucket = teachBucketOf(sample.hp, sample.handCount)
        const share = softmaxShare(scores)
        used.add(sample)

        const perBucket = generalTally.get(sample.generalId) ?? new Map<string, Map<string, Tally>>()
        generalTally.set(sample.generalId, perBucket)
        const tally = perBucket.get(bucket) ?? new Map<string, Tally>()
        perBucket.set(bucket, tally)
        const globalBucket = globalTally.get(bucket) ?? new Map<string, Tally>()
        globalTally.set(bucket, globalBucket)
        keys.forEach((key, index) => {
            const chosen = key === sample.chosen
            bump(tally, key, share[index], chosen)
            bump(globalBucket, key, share[index], chosen)
        })
    }

    table.samples = used.size
    for (const [generalId, buckets] of generalTally) {
        const out: Record<string, Record<string, TeachCell>> = {}
        for (const [bucket, tally] of buckets) {
            const cells: Record<string, TeachCell> = {}
            for (const [key, cell] of tally) {
                if (cell.n < TEACH_MIN_SAMPLES) continue
                const built = cellOf(cell)
                if (built.delta !== 0) cells[key] = built
            }
            if (Object.keys(cells).length > 0) out[bucket] = cells
        }
        if (Object.keys(out).length > 0) table.generals[generalId] = out
    }
    for (const [bucket, tally] of globalTally) {
        const cells: Record<string, TeachCell> = {}
        for (const [key, cell] of tally) {
            // 全局表是兜底：样本要求翻倍，否则一名武将的癖好会被放大到全池
            if (cell.n < TEACH_MIN_SAMPLES * 2) continue
            const built = cellOf(cell)
            if (built.delta !== 0) cells[key] = built
        }
        if (Object.keys(cells).length > 0) table.global[bucket] = cells
    }
    return table
}

/**
 * 复杂局面判定：只看过了门槛的候选分。
 * 候选太少（没什么可权衡）或首选遥遥领先（规则 AI 已经确定）都不必示教。
 */
export function isTeachComplex(scores: readonly number[], passScore: number): boolean {
    const viable = scores.filter((score) => score >= passScore).sort((a, b) => b - a)
    if (viable.length < TEACH_COMPLEX_MIN_OPTIONS) return false
    return viable[0] - viable[1] <= TEACH_COMPLEX_GAP
}

/** 某名武将在此局面下的补分：先查本武将表，再按折扣回退到全局表 */
export function teachDeltaOf(
    table: TeachTable | null,
    generalId: string,
    bucket: string,
    key: string,
): number {
    if (!table) return 0
    const own = table.generals[generalId]?.[bucket]?.[key]
    if (own) return clamp(own.delta, -TEACH_MAX_DELTA, TEACH_MAX_DELTA)
    const shared = table.global[bucket]?.[key]
    if (!shared) return 0
    return Math.round(clamp(shared.delta * TEACH_GLOBAL_WEIGHT, -TEACH_MAX_DELTA, TEACH_MAX_DELTA))
}

/** 表里可用的格子总数（不含为零的空桶） */
export function teachCellCount(table: TeachTable | null): number {
    if (!table) return 0
    let count = 0
    for (const buckets of Object.values(table.generals)) {
        for (const cells of Object.values(buckets)) count += Object.keys(cells).length
    }
    for (const cells of Object.values(table.global)) count += Object.keys(cells).length
    return count
}

/** 当前生效的示教表；由 teach-store 在开局/结算时写入，引擎只读 */
let activeTable: TeachTable | null = null

export function setActiveTeachTable(table: TeachTable | null): void {
    activeTable = table
}

export function activeTeachTable(): TeachTable | null {
    return activeTable
}

/** 解析并校验持久化的表；损坏或不合法时返回 null，绝不让坏数据进入评分 */
export function parseTeachTable(raw: string | null): TeachTable | null {
    if (!raw) return null
    let parsed: unknown
    try {
        parsed = JSON.parse(raw)
    } catch {
        return null
    }
    return validateTeachTable(parsed)
}

function isCell(value: unknown): value is TeachCell {
    if (!value || typeof value !== 'object') return false
    const cell = value as TeachCell
    return Number.isFinite(cell.n) && cell.n >= 0
        && Number.isFinite(cell.rate) && cell.rate >= 0 && cell.rate <= 1
        && Number.isFinite(cell.expected) && cell.expected >= 0 && cell.expected <= 1
        && Number.isFinite(cell.delta) && Math.abs(cell.delta) <= TEACH_MAX_DELTA
}

export function validateTeachTable(value: unknown): TeachTable | null {
    if (!value || typeof value !== 'object') return null
    const table = value as TeachTable
    if (table.version !== 1 || !Number.isFinite(table.samples) || table.samples < 0) return null
    if (!table.generals || typeof table.generals !== 'object') return null
    if (!table.global || typeof table.global !== 'object') return null
    const out = emptyTeachTable()
    out.samples = table.samples
    for (const [generalId, buckets] of Object.entries(table.generals)) {
        if (!buckets || typeof buckets !== 'object') return null
        const bucketOut: Record<string, Record<string, TeachCell>> = {}
        for (const [bucket, cells] of Object.entries(buckets)) {
            if (!TEACH_BUCKETS.includes(bucket as TeachBucket)) continue
            const cellOut: Record<string, TeachCell> = {}
            for (const [key, cell] of Object.entries(cells ?? {})) {
                if (!isCell(cell)) return null
                cellOut[key] = { n: cell.n, rate: cell.rate, expected: cell.expected, delta: cell.delta }
            }
            if (Object.keys(cellOut).length > 0) bucketOut[bucket] = cellOut
        }
        if (Object.keys(bucketOut).length > 0) out.generals[generalId] = bucketOut
    }
    for (const [bucket, cells] of Object.entries(table.global)) {
        if (!TEACH_BUCKETS.includes(bucket as TeachBucket)) continue
        const cellOut: Record<string, TeachCell> = {}
        for (const [key, cell] of Object.entries(cells ?? {})) {
            if (!isCell(cell)) return null
            cellOut[key] = { n: cell.n, rate: cell.rate, expected: cell.expected, delta: cell.delta }
        }
        if (Object.keys(cellOut).length > 0) out.global[bucket] = cellOut
    }
    return out
}

/** 供 CLI 报表使用：把补分从大到小排成可打印的行 */
export function teachRows(table: TeachTable): Array<{
    generalId: string
    bucket: string
    key: string
    delta: number
    n: number
    rate: number
    expected: number
}> {
    const rows: Array<{ generalId: string; bucket: string; key: string; delta: number; n: number; rate: number; expected: number }> = []
    for (const [generalId, buckets] of Object.entries(table.generals)) {
        for (const [bucket, cells] of Object.entries(buckets)) {
            for (const [key, cell] of Object.entries(cells)) {
                rows.push({ generalId, bucket, key, delta: cell.delta, n: cell.n, rate: cell.rate, expected: cell.expected })
            }
        }
    }
    for (const [bucket, cells] of Object.entries(table.global)) {
        for (const [key, cell] of Object.entries(cells)) {
            rows.push({ generalId: '*', bucket, key, delta: cell.delta, n: cell.n, rate: cell.rate, expected: cell.expected })
        }
    }
    return rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.n - a.n)
}

/**
 * 从一条决策记录（对局日志的 `DecisionRecord` 形状）抽出示教样本。
 * 只认出牌阶段的玩家决策；响应、弃牌、AI 决策都没有「玩家的选择」这层标签。
 */
export interface TeachDecisionLike {
    kind: string
    source: string
    side: string
    seat: number
    chosen: { ruleId: string } | null
    candidates: Array<{ ruleId: string; score: number }>
    snapshot: {
        seats: Array<{ seat: number; id: string; hp: number; handCount: number }>
    }
}

export function teachSampleOfDecision(decision: TeachDecisionLike): TeachSample | null {
    if (!decision || decision.kind !== 'play' || decision.source !== 'human' || decision.side !== 'human') return null
    if (!decision.chosen || !decision.snapshot?.seats) return null
    const seat = decision.snapshot.seats.find((entry) => entry.seat === decision.seat)
    if (!seat || !seat.id) return null
    const candidates = decision.candidates ?? []
    if (candidates.length < 2) return null
    return {
        generalId: seat.id,
        hp: seat.hp,
        handCount: seat.handCount,
        keys: candidates.map((candidate) => candidate.ruleId),
        scores: candidates.map((candidate) => candidate.score),
        chosen: decision.chosen.ruleId,
    }
}

/** 供引擎调用的单一入口：表 + 武将 + 局面 + 键 → 补分 */
export function teachAdjustment(
    state: GameState,
    seat: number,
    key: string,
    complex: boolean,
    killWindow: boolean,
): number {
    if (!complex || killWindow) return 0
    const general = state.generals[seat]
    if (!general) return 0
    return teachDeltaOf(activeTable, general.generalId, teachBucketOf(general.hp, general.hand.length), key)
}

/**
 * 阶段 B：宏动作空间上的 PIMC。
 *
 * 不在“逐张牌 × 目标”的分支上搜索，而是先把规则层产出的候选归入
 * 集火/蓄爆/防守/控制/过牌几条主线，每条线只保留最优的具象动作，
 * 再对代表候选做少量、信念一致的采样推演。
 *
 * 本模块只放纯函数：分类、代表选择、确定性预算与分数合成，
 * 真正的推演仍由 local-ai 的采样世界执行。
 */

export type MacroKind = 'burst' | 'defense' | 'control' | 'value'

/** 宏动作排序：同一分数时优先输出更“主动”的线，保证结果稳定可复现 */
export const MACRO_KINDS: readonly MacroKind[] = ['burst', 'defense', 'control', 'value']

export interface MacroEntry<T> {
    item: T
    key: string
    /** 规则层的最终加权分（即搜索先验） */
    final: number
    plans: readonly string[]
}

export interface MacroRep<T> {
    macro: MacroKind
    entry: MacroEntry<T>
}

/** 候选属于哪条宏动作线：取规则层给出的第一条已登记计划 */
export function macroOf(plans: readonly string[]): MacroKind {
    for (const plan of plans) {
        if ((MACRO_KINDS as readonly string[]).includes(plan)) return plan as MacroKind
    }
    return 'value'
}

export interface MacroRepOptions {
    /** 每条宏动作线最多保留几个具象候选；默认 1，保持旧的“只比主线”行为 */
    perMacro?: number
    /** 同一条线内，落后本线最高分超过该值的候选不再保留；默认不限制 */
    spread?: number
}

/**
 * 代表选择的漏斗计数：回答“spread=12 到底筛掉了什么”。
 *
 * 只有被 spread 或配额丢掉的候选才计入对应字段；`gapSum/gapCount` 记录
 * 保留下来的第二条代表与本线首名的分差，用来判断门槛是否过宽或过窄。
 */
export interface MacroRepFunnel {
    /** 过门槛的候选数 */
    candidates: number
    /** 有候选的宏线数 */
    buckets: number
    /** 同线内因 perMacro 配额被丢的候选数 */
    perMacroDropped: number
    /** 因 spread 被丢的候选数 */
    spreadDropped: number
    /** 因总 limit 被丢的候选数 */
    limitDropped: number
    /** 保留的第二条代表与本线首名的分差合计 */
    gapSum: number
    gapCount: number
}

/**
 * 每条宏动作线保留分数最高的若干具象候选，再按先验取前 limit 条。
 * 分数低于门槛的候选不参与：规则层已经判断它不值得出，
 * 让搜索把“本来该过”的决策翻过来只会引入噪声。
 *
 * 传入 `funnel` 时同时写入代表选择的计数，供自对弈统计判断 spread 是否合适。
 */
export function pickMacroReps<T>(
    entries: readonly MacroEntry<T>[],
    passScore: number,
    limit: number,
    options: MacroRepOptions = {},
    funnel?: MacroRepFunnel,
): MacroRep<T>[] {
    const perMacro = Math.max(1, Math.floor(options.perMacro ?? 1))
    const spread = options.spread ?? Infinity
    const buckets = new Map<MacroKind, MacroEntry<T>[]>()
    for (const entry of entries) {
        if (!Number.isFinite(entry.final) || entry.final < passScore) continue
        if (funnel) funnel.candidates++
        const macro = macroOf(entry.plans)
        const bucket = buckets.get(macro) ?? []
        bucket.push(entry)
        bucket.sort((a, b) => b.final - a.final)
        if (bucket.length > perMacro) {
            bucket.length = perMacro
            if (funnel) funnel.perMacroDropped++
        }
        buckets.set(macro, bucket)
    }
    if (funnel) funnel.buckets = buckets.size
    const reps: MacroRep<T>[] = []
    const keptPerMacro = new Map<MacroKind, number>()
    for (const [macro, bucket] of buckets) {
        const top = bucket[0]?.final ?? -Infinity
        for (const entry of bucket) {
            if (top - entry.final > spread) {
                if (funnel) funnel.spreadDropped++
                continue
            }
            const seen = keptPerMacro.get(macro) ?? 0
            if (seen === 1 && funnel) {
                funnel.gapSum += top - entry.final
                funnel.gapCount++
            }
            keptPerMacro.set(macro, seen + 1)
            reps.push({ macro, entry })
        }
    }
    const ranked = reps.sort((a, b) =>
        b.entry.final - a.entry.final
        || MACRO_KINDS.indexOf(a.macro) - MACRO_KINDS.indexOf(b.macro))
    const max = Math.max(0, limit)
    if (funnel && ranked.length > max) funnel.limitDropped += ranked.length - max
    return ranked.slice(0, max)
}

export interface MacroBudget {
    /** 每个采样世界推进多少步“真实 AI”动作 */
    plies: number
    /** 每个宏代表候选采样多少个未知世界 */
    samples: number
}

/**
 * 预算档位：常规决策约 5 秒、关键决策约 10 秒（固定节点数，不用墙钟）。
 * 关键决策由调用方按斩杀线/主帅受威胁判断；deep 仅保留给停止规则实验。
 */
export type MacroBudgetTier = 'normal' | 'critical' | 'deep'

const MACRO_BUDGETS: Record<MacroBudgetTier, { small: MacroBudget; many: MacroBudget }> = {
    normal: {
        small: { plies: 20, samples: 12 },
        many: { plies: 14, samples: 10 },
    },
    critical: {
        // plies × samples 就是一次决策的推演步数：120×96 实测单步 28 秒，
        // 残局里关键决策连续触发会让整局看起来像卡死。压到 40 步后约 10 秒，
        // 与上面的预算说明一致；采样数不变，比较的稳定性不受影响。
        small: { plies: 40, samples: 96 },
        many: { plies: 28, samples: 64 },
    },
    deep: {
        small: { plies: 240, samples: 200 },
        many: { plies: 180, samples: 120 },
    },
}

/**
 * 确定性预算：不使用墙钟，保证同一状态 + 同一随机游标一定得到同一结论。
 * 候选线少时加深推演；候选线多时把同样的总预算摊薄，避免单步决策拖长。
 */
export function macroBudget(repCount: number, tier: MacroBudgetTier = 'normal'): MacroBudget {
    const budget = MACRO_BUDGETS[tier] ?? MACRO_BUDGETS.normal
    return repCount <= 2 ? budget.small : budget.many
}

/** 多条宏线时的两段式采样：先用少量世界粗筛，再把预算压到前两条线 */
export interface MacroSearchPlan {
    /** 粗筛阶段的采样数；等于 samples 时不做粗筛 */
    probeSamples: number
    /** 深筛保留的线数；0 表示全部进入深筛 */
    focus: number
    /** 深筛阶段每条线的总采样数（含粗筛） */
    samples: number
}

/**
 * 三条以上宏线且预算足够时，粗筛每条线只跑 16 个世界，选前两条跑满预算。
 * 省下的第三条线预算加回前两条（×1.25），提高真正参与裁决的线的采样数；
 * 所有数都是固定值，保证同一局面 + 同一随机游标得到同一结论。
 */
export function macroSearchPlan(
    repCount: number,
    tier: MacroBudgetTier = 'normal',
    focusEnabled = true,
): MacroSearchPlan {
    const budget = macroBudget(repCount, tier)
    if (!focusEnabled || repCount <= 2 || budget.samples < 24) {
        return { probeSamples: budget.samples, focus: 0, samples: budget.samples }
    }
    return {
        probeSamples: 16,
        focus: 2,
        samples: Math.min(200, Math.ceil(budget.samples * 1.25)),
    }
}

/**
 * 推演分差 → 规则分的折算。推演值用的是叶节点分（`leafScore`），
 * LEAF_SCALE 分对应 1 个 logit，MACRO_UNIT 取 10：[10 叶分 = 1 规则分]、
 * 与 `_checks-ai` 中「MACRO_CLAMP × MACRO_UNIT = LEAF_SCALE / 2」一致。
 */
export const MACRO_UNIT = 10

/** 单条线的推演最多抬/压先验多少规则分（半格：200 叶分） */
export const MACRO_CLAMP = 20

/** 推演值与规则先验合成；推演只做微调，不能整条推翻成熟策略 */
export function macroScore(prior: number, median: number | null): number {
    if (median === null || !Number.isFinite(median)) return prior
    return prior + Math.max(-MACRO_CLAMP, Math.min(MACRO_CLAMP, median / MACRO_UNIT))
}

/**
 * `macro_blend` 实验：把候选间的中位叶子分按行内跨度归一到 [0, 1]，再乘 `MACRO_BLEND_W` 叠到先验上。
 *
 * 为什么不是放宽 `MACRO_CLAMP`：实测候选 `median` 的首选-次选差中位数是 0（p90 只有 4.4 叶分 ≈ 0.44
 * 规则分），而先验首选-次选差中位数是 36 规则分——放宽夹紧到无限（`MACRO_CLAMP=200`）改写率也只有
 * 1.8%。必须先归一量纲，搜索的排序才有机会影响选择。候选叶分全相同（跨度 0）时搜索没有信号，退回先验。
 */
export const MACRO_BLEND_W = 60

export function macroBlendScores(priors: readonly number[], medians: readonly (number | null)[]): number[] {
    const finite = medians.filter((m): m is number => m !== null && Number.isFinite(m))
    const min = finite.length > 0 ? Math.min(...finite) : 0
    const max = finite.length > 0 ? Math.max(...finite) : 0
    return priors.map((prior, index) => {
        const median = medians[index]
        if (median === null || median === undefined || !Number.isFinite(median)) return prior
        if (!(max > min)) return prior
        return prior + MACRO_BLEND_W * ((median - min) / (max - min))
    })
}

/** 搜索证据门槛的置信倍数：单侧 95%（与 sequentialStop / respondSignificanceNeed 同口径） */
export const MACRO_SIG_Z = 1.645

/**
 * `macro_evidence`（默认）：按「证据强度」把搜索中位叶分折算到先验量纲，替代行内 min-max 归一。
 *
 * 旧 `macroBlendScores` 只看候选间的行内跨度：哪怕中位只差 0.3 叶分（采样噪声量级）也把
 * 最好的候选直接抬满 `MACRO_BLEND_W=60` 分，足以整条翻掉 44–50 分的规则先验差
 * （考题8 拆连弩被翻成杀、考题26 顺手牵羊被翻成无中生有、考题27 顺南蛮被翻成吃桃）。
 * 这里的两条约束：
 *  1. 先验量纲：叶分差按 `MACRO_UNIT` 折回规则分（10 叶分 = 1 规则分），不再行内归一放大；
 *  2. 统计显著：候选相对最差候选的中位优势必须超过 `MACRO_SIG_Z × hypot(se_i, se_min)`，
 *     否则视为采样噪声，一分不加（标准误缺失/样本不足时为 Infinity → 不加分）。
 * 满足两条才把可信的叶分优势（上限 `MACRO_BLEND_W`）叠到先验上；否则保持规则层排序。
 */
export function macroEvidenceScores(
    priors: readonly number[],
    medians: readonly (number | null)[],
    standardErrors: readonly (number | null)[],
): number[] {
    const finite: Array<{ index: number; median: number }> = []
    medians.forEach((median, index) => {
        if (median !== null && median !== undefined && Number.isFinite(median)) finite.push({ index, median })
    })
    if (finite.length < 2) return [...priors]
    let baseline = finite[0]
    for (const entry of finite) if (entry.median < baseline.median) baseline = entry
    const seOf = (index: number): number => {
        const se = standardErrors[index]
        return se === null || se === undefined || Number.isNaN(se) ? Infinity : Math.max(0, se)
    }
    const seBase = seOf(baseline.index)
    return priors.map((prior, index) => {
        const median = medians[index]
        if (median === null || median === undefined || !Number.isFinite(median)) return prior
        const delta = median - baseline.median
        if (!(delta > 0)) return prior
        const se = seOf(index)
        if (!Number.isFinite(se) || !Number.isFinite(seBase)) return prior
        if (delta <= MACRO_SIG_Z * Math.hypot(se, seBase)) return prior
        return prior + Math.min(MACRO_BLEND_W, delta / MACRO_UNIT)
    })
}

/** 宏线之间要拉开的分差：小于它以规则先验为准，避免有偏采样制造抖动 */
export const MACRO_MARGIN = 8

/** 配对证据最少需要的共同采样世界数：低于它不判 */
export const MACRO_PAIRED_MIN = 8

/**
 * `macro_paired`：用**同一采样世界的逐世界配对差**估计证据，替代两条线各自的中位数标准误。
 *
 * `macroEvidenceScores` 把候选 i 与基准当成两条独立样本，用 `hypot(se_i, se_base)` 算门槛；
 * 但宏动作 PIMC 在同一个世界种子里依次推演所有代表（common random numbers），两侧噪声高度正相关，
 * 独立假设把标准误算大，真实差异也被判成“不显著”（26 种子 A/B 中改写率仅 0.4%）。
 * 这里逐世界取 `d = 候选 − 先验首选`（先验首选为下标 0，`pickMacroReps` 已按先验降序返回），
 * 只保留两侧都有效的配对世界，用配对差的均值与样本标准误做单侧 `z=MACRO_SIG_Z` 检验：
 *   - 配对样本不足 `MACRO_PAIRED_MIN`、有变数的世界不足 2、或配对均值不为正 → 不加分；
 *   - 通过 `mean > z·sem` 才把配对均值按 `MACRO_UNIT` 折回规则分（封顶 `MACRO_BLEND_W`）。
 * 配对差不改变规则先验差，所以搜索仍只做微调；但它能在世界方差被抵消后识别出更小的真实优势。
 */
export function macroPairedScores(
    priors: readonly number[],
    samples: readonly (readonly (number | null | undefined)[])[],
    z = MACRO_SIG_Z,
): number[] {
    if (priors.length < 2 || samples.length !== priors.length) return [...priors]
    const reference = samples[0]
    if (!reference) return [...priors]
    return priors.map((prior, index) => {
        if (index === 0) return prior
        const alternative = samples[index]
        if (!alternative) return prior
        const n = Math.min(reference.length, alternative.length)
        let count = 0
        let sum = 0
        let square = 0
        let changes = 0
        for (let t = 0; t < n; t++) {
            const a = reference[t]
            const b = alternative[t]
            if (a === null || a === undefined || b === null || b === undefined) continue
            if (!Number.isFinite(a) || !Number.isFinite(b)) continue
            const diff = b - a
            count++
            sum += diff
            square += diff * diff
            if (diff !== 0) changes++
        }
        if (count < MACRO_PAIRED_MIN || changes < 2) return prior
        const mean = sum / count
        if (!(mean > 0)) return prior
        const variance = Math.max(0, (square - (sum * sum) / count) / (count - 1))
        const sem = Math.sqrt(variance / count)
        if (!(mean > z * sem)) return prior
        return prior + Math.min(MACRO_BLEND_W, mean / MACRO_UNIT)
    })
}

/** 同一条宏线内的第二个目标，先验最多落后本线首选多少分才值得一起搜索 */
export const MACRO_REP_SPREAD = 12

function medianOfValues(values: readonly number[]): number | null {
    if (values.length === 0) return null
    const sorted = [...values].sort((a, b) => a - b)
    const mid = sorted.length >> 1
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** 中位数标准误：用中位数绝对偏差估计，比均值的标准误抗离群值 */
export function medianStandardError(values: readonly number[]): number {
    if (values.length < 4) return Infinity
    const median = medianOfValues(values)!
    const deviations = values.map((value) => Math.abs(value - median)).sort((a, b) => a - b)
    const mad = medianOfValues(deviations)!
    return 1.253 * mad / Math.sqrt(values.length)
}

/** 序贯采样判定：候选已采到的推演值、先验与门槛 */
export interface SequentialCheck {
    /** 每个宏代表已累积的推演值；只读，不排序原数组 */
    samples: readonly (readonly number[])[]
    /** 本次参与裁决的代表下标（粗筛后通常只剩前两条线） */
    targets: readonly number[]
    /** 各代表的规则先验分，与 samples 同序 */
    priors: readonly number[]
    /** 每条线至少要采到这么多世界才允许提前停，防止刚开始就停 */
    floor: number
    /** 领先要超过的分数门槛，通常传 MACRO_MARGIN */
    margin: number
    /** 单侧置信倍数，默认 1.645（95% 单侧） */
    z?: number
}

export type SequentialVerdict = 'continue' | 'confident'

/**
 * 是否已经采够了：领先幅度按两侧中位数标准误打折后仍稳过门槛就停。
 *
 * 同一次采样的世界在多个代表之间是共用的，两侧噪声正相关，
 * 独立假设算出的合成标准误偏大——判定偏保守（该停时可能不停），
 * 不会因为低估方差而提前收手，方向是安全的。
 */
export function sequentialStop(check: SequentialCheck): SequentialVerdict {
    const z = check.z ?? 1.645
    if (check.targets.length < 2) return 'continue'
    const scored: Array<{ score: number; se: number }> = []
    for (const index of check.targets) {
        const values = check.samples[index] ?? []
        if (values.length < check.floor) return 'continue'
        const se = medianStandardError(values)
        if (!Number.isFinite(se)) return 'continue'
        const median = medianOfValues(values)!
        scored.push({
            score: macroScore(check.priors[index], median),
            se: se / MACRO_UNIT,
        })
    }
    scored.sort((a, b) => b.score - a.score)
    const gap = scored[0].score - scored[1].score
    const bound = gap - z * Math.hypot(scored[0].se, scored[1].se)
    return bound >= check.margin ? 'confident' : 'continue'
}

/**
 * 序贯采样允许提前停之前，每条线至少要采的世界数。
 * 中位数偏差估计在样本很少时方差极大，8 个世界以下一律照原预算跑完；
 * 常规档本身只采 12 个，能省的空间只在关键/深档。
 */
export const MACRO_SEQUENTIAL_FLOOR = 8

// ─────────────────────────────────────────────────────────────
// 决策分类与固定节点预算
// ─────────────────────────────────────────────────────────────

/**
 * 决策分类口径：简单决策单次 ≤5 秒、复杂决策 ≤20 秒。
 *
 * 预算一律按「固定推演步数」折算，不用墙钟裁剪——墙钟会让同一局面在同一
 * 随机游标下跑出不同结论，确定性回归和成对 A/B 都会失真。
 * 复杂档从 15 秒放宽到 20 秒：真实对局里关键档单次搜索实测到过 15.7 秒，
 * 15 秒口径会被突破；节点上限仍是硬约束，放宽后要按实测重新校对。
 */
export type DecisionClass = 'simple' | 'complex'

export const DECISION_CLASS_MS: Record<DecisionClass, number> = {
    simple: 5000,
    complex: 20000,
}

export const DECISION_CLASS_LABELS: Record<DecisionClass, string> = {
    simple: '简单决策',
    complex: '复杂决策',
}

/**
 * 单次决策的推演步数上限（一步 = 某个玩家做一个决策）。
 *
 * 实测关键档 40 plies × 96 samples ≈ 10 秒，即单步约 2.6 毫秒；5 秒 ≈ 1900 步、
 * 15 秒 ≈ 5700 步。复杂档放宽到 20 秒后取 7200 步（20 秒 ÷ 2.6 毫秒 ≈ 7700，
 * 留一成余量）；单步成本会随局面复杂度上涨，上限只保证同等局面下可复现。
 */
export const DECISION_NODE_CAP: Record<DecisionClass, number> = {
    simple: 1800,
    // 与旧的关键档总步数（40 plies × 96 samples）持平：20 秒口径是给"单步更贵"留的余量，
    // 不是把总步数放大。斩杀窗口会多准入 1–2 条支路，这里按总步数反推每支采样数。
    complex: 3840,
}

/** 档位 → 决策分类：只有斩杀线/主帅濒死这类关键档算复杂决策 */
export function decisionClassOf(tier: MacroBudgetTier): DecisionClass {
    return tier === 'critical' || tier === 'deep' ? 'complex' : 'simple'
}

export interface ExpectimaxBudget extends MacroBudget {
    /** 对手响应节点的分支数 */
    branches: number
    /** 一次决策的总推演步数 = plies × samples × branches */
    nodes: number
    /** 该预算所属的决策分类 */
    decisionClass: DecisionClass
}

/** 响应节点默认只展开「响应 / 放弃」两支 */
export const EXPECTIMAX_BRANCHES = 2

/**
 * 带对手响应节点的预算：分支会成倍放大推演步数，因此在同一节点上限内
 * 反推每个分支能采多少个世界，必要时下调采样而不是让单次决策超时。
 */
export function expectimaxBudget(
    repCount: number,
    tier: MacroBudgetTier = 'normal',
    branches = EXPECTIMAX_BRANCHES,
): ExpectimaxBudget {
    const base = macroBudget(repCount, tier)
    const decisionClass = decisionClassOf(tier)
    const plan = Math.max(1, Math.floor(branches))
    const room = Math.floor(DECISION_NODE_CAP[decisionClass] / Math.max(1, base.plies * plan))
    const samples = Math.max(4, Math.min(base.samples, room))
    return {
        plies: base.plies,
        samples,
        branches: plan,
        nodes: base.plies * samples * plan,
        decisionClass,
    }
}

// ─────────────────────────────────────────────────────────────
// 对手响应模型
// ─────────────────────────────────────────────────────────────

/**
 * 对手模型：响应节点上「打出响应牌」与「放弃」两支如何加权。
 *
 * average      —— 按公开信念估计的持牌概率（默认，最接近对手是规则 AI 的假设）
 * conservative —— 对手更愿意留牌，响应概率打六折
 * aggressive   —— 对手更愿意交牌，放弃概率减半
 * worst        —— 不按概率，直接取两支里对我方最不利的值（最坏情况响应）
 */
export type OpponentModel = 'average' | 'conservative' | 'aggressive' | 'worst'

/**
 * 两支的权重 [响应, 放弃]。
 *
 * hold 是「对手手里确实有这张响应牌」的信念概率；公开明牌会让它变成 1，
 * 对手刚拒绝过同类响应会把它压低（由调用方的信心模型给出）。
 */
export function opponentWeights(hold: number, model: OpponentModel = 'average'): [number, number] {
    const p = Number.isFinite(hold) ? Math.min(1, Math.max(0, hold)) : 0.5
    if (model === 'worst') return [1, 0]
    const act = model === 'conservative'
        ? p * 0.6
        : model === 'aggressive'
            ? p + (1 - p) * 0.5
            : p
    return [act, 1 - act]
}

/**
 * 分支值合并：默认按权重加权，worst 模型取最小值。
 * 全部分支都失败（NaN/Infinity）时返回 NaN，由调用方按“这条线没推演出来”处理。
 */
export function combineBranches(
    values: readonly number[],
    weights: readonly number[],
    model: OpponentModel = 'average',
): number {
    const usable: Array<{ value: number; weight: number }> = []
    values.forEach((value, index) => {
        if (Number.isFinite(value)) usable.push({ value, weight: Math.max(0, weights[index] ?? 0) })
    })
    if (usable.length === 0) return NaN
    if (model === 'worst') return usable.reduce((low, item) => Math.min(low, item.value), Infinity)
    const total = usable.reduce((sum, item) => sum + item.weight, 0)
    if (total <= 0) return usable.reduce((sum, item) => sum + item.value, 0) / usable.length
    return usable.reduce((sum, item) => sum + item.value * item.weight, 0) / total
}

// ─────────────────────────────────────────────────────────────
// ISMCTS 预算（与 PIMC 同一节点口径）
// ─────────────────────────────────────────────────────────────

/** 信息集树的固定预算：迭代数 × 我方决策深度，每层最多推进 advancePlies 步 */
export interface IsmctsPlan {
    iterations: number
    depth: number
    advancePlies: number
    explore: number
    /** 叶节点评分的量纲，与 ai-value.LEAF_SCALE 对齐，让 explore 与分值尺度无关 */
    valueScale: number
    decisionClass: DecisionClass
}

/**
 * ISMCTS 的固定预算。复杂决策（斩杀线 / 主帅濒死）加深到 3 层、加宽到 160 次迭代；
 * 简单决策只留 2 层、48 次。两者都按迭代数而非墙钟收口，同种子结论可复现。
 */
export function ismctsBudget(tier: MacroBudgetTier = 'normal'): IsmctsPlan {
    const decisionClass = decisionClassOf(tier)
    const complex = decisionClass === 'complex'
    return {
        iterations: complex ? 160 : 48,
        depth: complex ? 3 : 2,
        advancePlies: complex ? 24 : 12,
        explore: 0.35,
        valueScale: 400,
        decisionClass,
    }
}

/** 响应询问对应哪一类响应牌：没有对应类别的询问不展开分支 */
export function responseBeliefKind(pendingType: string): 'dodge' | 'slash' | 'peach' | null {
    switch (pendingType) {
        case 'dodge':
        case 'aoe_dodge':
            return 'dodge'
        case 'attack_duel':
        case 'aoe_attack':
        case 'barbarians_response':
        case 'arrows_response':
            return 'slash'
        case 'peach_save':
            return 'peach'
        default:
            return null
    }
}

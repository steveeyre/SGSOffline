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
 * 每条宏动作线保留分数最高的若干具象候选，再按先验取前 limit 条。
 * 分数低于门槛的候选不参与：规则层已经判断它不值得出，
 * 让搜索把“本来该过”的决策翻过来只会引入噪声。
 */
export function pickMacroReps<T>(
    entries: readonly MacroEntry<T>[],
    passScore: number,
    limit: number,
    options: MacroRepOptions = {},
): MacroRep<T>[] {
    const perMacro = Math.max(1, Math.floor(options.perMacro ?? 1))
    const spread = options.spread ?? Infinity
    const buckets = new Map<MacroKind, MacroEntry<T>[]>()
    for (const entry of entries) {
        if (!Number.isFinite(entry.final) || entry.final < passScore) continue
        const macro = macroOf(entry.plans)
        const bucket = buckets.get(macro) ?? []
        bucket.push(entry)
        bucket.sort((a, b) => b.final - a.final)
        if (bucket.length > perMacro) bucket.length = perMacro
        buckets.set(macro, bucket)
    }
    const reps: MacroRep<T>[] = []
    for (const [macro, bucket] of buckets) {
        const top = bucket[0]?.final ?? -Infinity
        for (const entry of bucket) {
            if (top - entry.final > spread) continue
            reps.push({ macro, entry })
        }
    }
    return reps
        .sort((a, b) =>
            b.entry.final - a.entry.final
            || MACRO_KINDS.indexOf(a.macro) - MACRO_KINDS.indexOf(b.macro))
        .slice(0, Math.max(0, limit))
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

/** 推演值与规则先验合成；推演只做微调，不能整条推翻成熟策略 */
export function macroScore(prior: number, median: number | null): number {
    if (median === null || !Number.isFinite(median)) return prior
    return prior + Math.max(-20, Math.min(20, median / 10))
}

/** 宏线之间要拉开的分差：小于它以规则先验为准，避免有偏采样制造抖动 */
export const MACRO_MARGIN = 8

/** 同一条宏线内的第二个目标，先验最多落后本线首选多少分才值得一起搜索 */
export const MACRO_REP_SPREAD = 12

/**
 * 规则补丁覆盖层。
 *
 * 补丁是数据而不是源码修改：A/B 验证期间只叠加这一层，
 * 回滚就是丢弃 patch 文件，不会污染 local-ai.ts。
 */
import { Faction } from 'sgsoffline-shared'
import { NEGATE_THRESHOLD, PASS_SCORE } from './ai-policy'
import {
    evalPredicate, forcedRule, validatePredicate,
    type DecisionContext, type Predicate,
} from './ai-audit'

export type ThresholdName = 'PASS_SCORE' | 'NEGATE_THRESHOLD' | 'VALUE_TIE_WINDOW' | 'VALUE_SWAP_MARGIN'

export const THRESHOLD_NAMES: ThresholdName[] = ['PASS_SCORE', 'NEGATE_THRESHOLD', 'VALUE_TIE_WINDOW', 'VALUE_SWAP_MARGIN']

/**
 * 具名阈值的当前默认值，供审计层向复盘模型说明「原值是多少」。
 *
 * `VALUE_TIE_WINDOW` / `VALUE_SWAP_MARGIN` 是价值先验（`value_prior`）的参与边界：
 * 只有「与首名分差在该窗口内」的候选才会被先验重排，胜率差达到边距才真的改写。
 * 默认值分别对应 `ai-sim.ts` 的 `VALUE_TIE_WINDOW` / `VALUE_SWAP_MARGIN`（那边与推演共用，
 * 这里只做 A/B 用的可调副本；两边必须一致，否则 A/B 测的不是默认口径）。
 */
export const THRESHOLD_DEFAULTS: Record<ThresholdName, number> = {
    PASS_SCORE,
    NEGATE_THRESHOLD,
    VALUE_TIE_WINDOW: 80,
    VALUE_SWAP_MARGIN: 0.002,
}

/**
 * 补丁作用的决策阶段。缺省 play，保持既有补丁文件不变。
 * respond / discard 走 applyChoicePatches：两者的候选不是「出牌选项」而是
 * 若干具名动作或具体一张牌，用同一套 veto/guard/priority/fallback 语义处理。
 */
export type PatchHook = 'play' | 'respond' | 'discard'

export const PATCH_HOOKS: PatchHook[] = ['play', 'respond', 'discard']

export type PatchRule =
    | { id: string; type: 'guard'; target: string; when: Predicate; hook?: PatchHook; note?: string }
    | { id: string; type: 'veto'; target: string; hook?: PatchHook; note?: string }
    | { id: string; type: 'priority'; target: string; delta: number; when?: Predicate; hook?: PatchHook; note?: string }
    | { id: string; type: 'fallback'; target: string; baseScore: number; when: Predicate; hook?: PatchHook; note?: string }
    | { id: string; type: 'threshold'; name: ThresholdName; value: number; hook?: PatchHook; note?: string }

/** 规则的生效阶段；threshold 只用于出牌阶段的门槛，归入 play */
export function patchHookOf(rule: PatchRule): PatchHook {
    return rule.hook ?? 'play'
}

/** 响应 / 弃牌阶段的候选：一个具名动作或一张具体的牌 */
export interface Choice {
    ruleId: string
    score: number
}

/**
 * 代码级改动的开关：补丁只能改分/否决候选，改不了「怎么选目标」这类分支，
 * 而 A/B 必须让同一处改进只作用在一方，否则成对比较永远是 0。
 * 未配置 = 使用调用方的 defaultOn（默认 false），保证不带开关时逐局行为可预期。
 */
export type ExperimentName = 'kill_search_admit' | 'play_rollout' | 'respond_rollout' | 'negate_rollout' | 'peach_rollout' | 'peach_keep_team' | 'decline_determinize' | 'macro_pimc' | 'macro_pimc_deep' | 'macro_focus' | 'macro_rep_topk' | 'macro_sequential' | 'kill_expectimax' | 'opponent_expectimax' | 'ismcts_root' | 'value_prior' | 'leaf_features' | 'ssx_jieyin' | 'ganning_qixi_targets' | 'keep_aggro' | 'pay_intent' | 'junk_line_70' | 'keep_ctx_play' | 'gift_need_model' | 'keep_skill_model' | 'keep_duplicate_decay' | 'teach_values' | 'dodge_hold_face' | 'evidence_decay' | 'value_guard' | 'shenxing_combo' | 'negate_posterior' | 'belief_calibrate' | 'belief_respond' | 'leaf_value_model' | 'play_rollout_deep' | 'focus_finish_first' | 'teacher_vision' | 'macro_blend' | 'macro_evidence' | 'macro_paired' | 'respond_blend' | 'belief_peach_guard' | 'belief_ml_calib' | 'suit_density_judge'

export interface PatchSet {
    id: string
    note?: string
    rules: PatchRule[]
    experiments?: Partial<Record<ExperimentName, boolean>>
}

/** 按阵营分别加载：成对 A/B 里同一补丁轮流套在暖方/冷方 */
export interface PatchBank {
    warm?: PatchSet | null
    cool?: PatchSet | null
}

export interface PlayOptionLike {
    key: string
    score: number
    plans: string[]
}

const MAX_REASONABLE_SCORE = 500
let bank: PatchBank | null = null
/** 假设推演期间静音：推演内部的命中不计入 A/B 统计 */
let muted = false
const counters: Record<string, number> = {}
const thresholdCounters: Record<string, number> = {}

/**
 * 补丁对候选的实际改写。
 *
 * 行为由「代码默认 + 补丁」两层决定，出问题时必须先分清是哪一层的责任：
 * counters 只回答「命中几次」，这里回答「把谁从多少改成多少」，
 * 复盘时据此能直接判断「这手是代码定的还是补丁改的」。
 */
export interface PatchChange {
    hook: PatchHook
    ruleId: string
    target: string
    kind: 'dropped' | 'priority' | 'fallback'
    before: number | null
    after: number | null
}

const changes: PatchChange[] = []

function recordChange(
    hook: PatchHook,
    ruleId: string,
    target: string,
    kind: PatchChange['kind'],
    before: number | null,
    after: number | null,
): void {
    // 推演期间的改写只是假设，不能混进对局记录
    if (muted) return
    changes.push({ hook, ruleId, target, kind, before, after })
}

/** 取走此前的补丁改写记录；调用方按需消费，避免长对局无限增长 */
export function takePatchChanges(): PatchChange[] {
    const out = [...changes]
    changes.length = 0
    return out
}

export function resetVariantStats(): void {
    for (const key of Object.keys(counters)) delete counters[key]
    for (const key of Object.keys(thresholdCounters)) delete thresholdCounters[key]
    changes.length = 0
}

export function variantStats(): { rules: Record<string, number>; thresholds: Record<string, number> } {
    return { rules: { ...counters }, thresholds: { ...thresholdCounters } }
}

/** 校验补丁集；返回错误列表，空数组表示可用 */
export function validatePatchSet(patch: PatchSet): string[] {
    const errors: string[] = []
    if (!patch || typeof patch !== 'object') return ['补丁集不是对象']
    if (!patch.id || typeof patch.id !== 'string') errors.push('补丁集缺少 id')
    if (!Array.isArray(patch.rules)) return [...errors, '补丁集缺少 rules 数组']
    patch.rules.forEach((rule, index) => {
        const at = `rules[${index}]`
        if (!rule || typeof rule !== 'object') return errors.push(`${at} 不是对象`)
        if (!rule.id) errors.push(`${at} 缺少 id`)
        switch (rule.type) {
            case 'guard':
                if (!rule.target) errors.push(`${at}.target 缺失`)
                errors.push(...validatePredicate(rule.when, `${at}.when`))
                break
            case 'veto':
                if (!rule.target) errors.push(`${at}.target 缺失`)
                break
            case 'priority':
                if (!rule.target) errors.push(`${at}.target 缺失`)
                if (typeof rule.delta !== 'number' || !Number.isFinite(rule.delta)) errors.push(`${at}.delta 必须是数字`)
                if (rule.when) errors.push(...validatePredicate(rule.when, `${at}.when`))
                break
            case 'fallback':
                if (!rule.target) errors.push(`${at}.target 缺失`)
                if (typeof rule.baseScore !== 'number') errors.push(`${at}.baseScore 必须是数字`)
                errors.push(...validatePredicate(rule.when, `${at}.when`))
                break
            case 'threshold':
                if (!THRESHOLD_NAMES.includes(rule.name)) errors.push(`${at}.name 必须是 ${THRESHOLD_NAMES.join(' / ')}`)
                if (typeof rule.value !== 'number' || !Number.isFinite(rule.value)) errors.push(`${at}.value 必须是数字`)
                break
            default:
                errors.push(`${at}.type 非法：${String((rule as { type?: unknown }).type)}`)
        }
        if (rule.hook !== undefined && !PATCH_HOOKS.includes(rule.hook)) {
            errors.push(`${at}.hook 必须是 ${PATCH_HOOKS.join(' / ')}`)
        }
    })
    for (const [name, on] of Object.entries(patch.experiments ?? {})) {
        if (typeof on !== 'boolean') errors.push(`experiments.${name} 必须是布尔值`)
    }
    return errors
}

/** 装载补丁；返回校验错误（非空时调用方应中止，不能带着坏补丁跑对局） */
export function loadPatchBank(next: PatchBank | null): string[] {
    bank = next
    resetVariantStats()
    const errors: string[] = []
    for (const side of ['warm', 'cool'] as const) {
        const patch = next?.[side]
        if (!patch) continue
        for (const error of validatePatchSet(patch)) errors.push(`${side}: ${error}`)
        for (const rule of patch.rules ?? []) {
            if (rule.type === 'priority' && Math.abs(rule.delta) > MAX_REASONABLE_SCORE) {
                errors.push(`${side}: ${rule.id} 的 delta ${rule.delta} 超出合理范围`)
            }
        }
    }
    return errors
}

function patchFor(faction: string): PatchSet | null {
    if (!bank) return null
    return faction === Faction.WARM ? bank.warm ?? null : bank.cool ?? null
}

/** 该阵营是否开启了某处代码级改动；无补丁时使用 defaultOn，未登记一律 false */
export function experimentOn(faction: string | undefined, name: ExperimentName, defaultOn = false): boolean {
    if (!faction) return defaultOn
    return patchFor(faction)?.experiments?.[name] ?? defaultOn
}

/**
 * 记录「这次实验真的改变了决策」。
 * A/B 报告用命中数判断补丁有没有生效；开关本身没有候选可命中，
 * 不登记就会出现「改动生效了却被判成 inconclusive」。
 */
export function noteExperiment(name: ExperimentName): void {
    if (muted) return
    const key = `exp:${name}`
    counters[key] = (counters[key] ?? 0) + 1
}

/** 推演期间关闭命中统计；开关本身仍读取补丁，保持推演内规则一致 */
export function setVariantMuted(next: boolean): void {
    muted = next
}

/**
 * 把补丁叠加到候选表上：veto/guard 淘汰，priority 改分，fallback 在全员低于门槛时兜底提分。
 * 未命中任何补丁时原样返回（同一个数组引用），避免无谓分配。
 */
export function applyPatchToOptions<T extends PlayOptionLike>(context: DecisionContext, options: T[]): T[] {
    const patch = patchFor(context.faction)
    if (!patch || options.length === 0) return options
    const dropped = new Map<string, string>()
    const deltas = new Map<string, { delta: number; ruleId: string }>()
    const fallbacks = new Map<string, { score: number; ruleId: string }>()
    for (const rule of patch.rules) {
        switch (rule.type) {
            case 'veto':
                dropped.set(rule.target, rule.id)
                counters[rule.id] = (counters[rule.id] ?? 0) + 1
                break
            case 'guard':
                if (evalPredicate(rule.when, context.feats)) {
                    dropped.set(rule.target, rule.id)
                    counters[rule.id] = (counters[rule.id] ?? 0) + 1
                }
                break
            case 'priority':
                if (!rule.when || evalPredicate(rule.when, context.feats)) {
                    const prev = deltas.get(rule.target)
                    deltas.set(rule.target, { delta: (prev?.delta ?? 0) + rule.delta, ruleId: rule.id })
                    counters[rule.id] = (counters[rule.id] ?? 0) + 1
                }
                break
            case 'fallback':
                if (evalPredicate(rule.when, context.feats)) {
                    fallbacks.set(rule.target, { score: rule.baseScore, ruleId: rule.id })
                    counters[rule.id] = (counters[rule.id] ?? 0) + 1
                }
                break
            default:
                break
        }
    }
    if (dropped.size === 0 && deltas.size === 0 && fallbacks.size === 0) return options
    const bestScore = Math.max(...options.map((option) => option.score))
    const lifted = bestScore < PASS_SCORE
    let changed = false
    const result: T[] = []
    for (const option of options) {
        const droppedBy = dropped.get(option.key)
        if (droppedBy !== undefined) {
            changed = true
            recordChange('play', droppedBy, option.key, 'dropped', option.score, null)
            continue
        }
        const delta = deltas.get(option.key)
        const fallback = fallbacks.get(option.key)
        let score = option.score + (delta?.delta ?? 0)
        if (lifted && fallback) score = Math.max(score, fallback.score)
        if (score !== option.score) {
            changed = true
            // 兜底提分优先归因给 fallback：它才是最终生效的那条规则
            const viaFallback = !!fallback && score === fallback.score
            recordChange('play',
                viaFallback ? fallback!.ruleId : (delta?.ruleId ?? ''),
                option.key,
                viaFallback ? 'fallback' : 'priority',
                option.score,
                score)
            result.push({ ...option, score })
        } else {
            result.push(option)
        }
    }
    return changed ? result : options
}

/** 干预命中时返回必须执行的规则 id（出牌阶段） */
export function forcedPlayRule(context: DecisionContext): string | null {
    return forcedRule(context, 'play')
}

/**
 * 该阶段的补丁是否可能生效（有对应 hook 的规则且本阵营已配补丁）。
 * 调用方在进入昂贵路径前用它做早退，保证「无补丁 = 零行为变化」。
 */
export function hasHookRules(context: DecisionContext, hook: Exclude<PatchHook, 'play'>): boolean {
    const patch = patchFor(context.faction)
    if (!patch) return false
    return patch.rules.some((rule) => patchHookOf(rule) === hook)
}

/**
 * 响应 / 弃牌阶段的补丁求值。
 *
 * 与出牌阶段的区别只在于候选形态：这里的候选是「具名动作」或「一张具体的牌」，
 * 没有计划加成，也不参与 PASS_SCORE 门槛，所以只做三种变换：
 *   veto    —— 无条件删掉该候选
 *   guard   —— 谓词命中时删掉该候选
 *   priority / fallback —— 调整候选分，最终由调用方取分数最高者
 *
 * candidates 允许为空（例如响应阶段还没决定要用哪张牌）；
 * 为空时 guard/veto 依然计数，便于判断补丁是否在该批次里命中过。
 */
export function applyChoicePatches(
    context: DecisionContext,
    hook: Exclude<PatchHook, 'play'>,
    candidates: Choice[],
): Choice[] {
    const patch = patchFor(context.faction)
    if (!patch) return candidates
    const dropped = new Map<string, string>()
    const deltas = new Map<string, { delta: number; ruleId: string }>()
    const fallbacks = new Map<string, { score: number; ruleId: string }>()
    for (const rule of patch.rules) {
        if (patchHookOf(rule) !== hook) continue
        switch (rule.type) {
            case 'veto':
                dropped.set(rule.target, rule.id)
                counters[rule.id] = (counters[rule.id] ?? 0) + 1
                break
            case 'guard':
                if (evalPredicate(rule.when, context.feats)) {
                    dropped.set(rule.target, rule.id)
                    counters[rule.id] = (counters[rule.id] ?? 0) + 1
                }
                break
            case 'priority':
                if (!rule.when || evalPredicate(rule.when, context.feats)) {
                    const prev = deltas.get(rule.target)
                    deltas.set(rule.target, { delta: (prev?.delta ?? 0) + rule.delta, ruleId: rule.id })
                    counters[rule.id] = (counters[rule.id] ?? 0) + 1
                }
                break
            case 'fallback':
                if (evalPredicate(rule.when, context.feats)) {
                    fallbacks.set(rule.target, { score: rule.baseScore, ruleId: rule.id })
                    counters[rule.id] = (counters[rule.id] ?? 0) + 1
                }
                break
            default:
                break
        }
    }
    if (candidates.length === 0) return candidates
    if (dropped.size === 0 && deltas.size === 0 && fallbacks.size === 0) return candidates
    const bestScore = Math.max(...candidates.map((c) => c.score))
    const lifted = fallbacks.size > 0 && bestScore <= 0
    const result: Choice[] = []
    for (const candidate of candidates) {
        const droppedBy = dropped.get(candidate.ruleId)
        if (droppedBy !== undefined) {
            recordChange(hook, droppedBy, candidate.ruleId, 'dropped', candidate.score, null)
            continue
        }
        const delta = deltas.get(candidate.ruleId)
        const fallback = fallbacks.get(candidate.ruleId)
        let score = candidate.score + (delta?.delta ?? 0)
        if (lifted && fallback) score = Math.max(score, fallback.score)
        if (score !== candidate.score) {
            const viaFallback = !!fallback && score === fallback.score
            recordChange(hook,
                viaFallback ? fallback!.ruleId : (delta?.ruleId ?? ''),
                candidate.ruleId,
                viaFallback ? 'fallback' : 'priority',
                candidate.score,
                score)
        }
        result.push(score === candidate.score ? candidate : { ...candidate, score })
    }
    return result
}

/**
 * 响应/弃牌阶段：在补丁之后挑出分数最高的候选。
 * 返回 null 表示没有可用候选（调用方应保留自己的默认动作）。
 */
export function pickBestChoice(candidates: Choice[]): Choice | null {
    if (candidates.length === 0) return null
    return candidates.reduce((best, c) => (c.score > best.score ? c : best))
}

/** 读取具名阈值（补丁可调），未配置时返回缺省值 */
export function thresholdFor(context: DecisionContext | null, name: ThresholdName, fallback: number): number {
    const patch = context ? patchFor(context.faction) : null
    if (!patch) return fallback
    let value = fallback
    for (const rule of patch.rules) {
        if (rule.type === 'threshold' && rule.name === name) value = rule.value
    }
    return value
}

/** 阈值改动是否真的改变了「出/过」结论：抬高与压低两个方向都要记账 */
export function thresholdVerdictChanged(base: number, patched: number, top: number): boolean {
    return (top >= base) !== (top >= patched)
}

/**
 * 记录「这次阈值改动真的改变了决策」。
 *
 * 不能在 thresholdFor 里按读取次数计数：门槛在每个决策点都会被读一次，
 * 绝大多数读取根本不影响结论。PASS_SCORE 20→16 的补丁曾因此报告 102958 次
 * 「生效」却零次翻转，A/B 把「一次都没改变决策」误报成「大量命中但无差异」。
 * 计数必须由调用方在结论确实被改动时显式登记。
 */
export function noteThresholdDecision(name: ThresholdName): void {
    if (muted) return
    thresholdCounters[name] = (thresholdCounters[name] ?? 0) + 1
}




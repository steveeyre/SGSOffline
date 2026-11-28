/**
 * 技能决策层：把技能的四维（是否发动 / 发动目标 / 发动时机 / 技能内选项）
 * 拆成可单独检查的接口。
 *
 * 目标排序复用 ai-policy.enemyRankScore，与出牌层的“打谁”同一口径；
 * 选项按语义表打分，未登记的技能也能给出“有正收益才发动”，而不是一律放弃。
 */
import type { GameState } from 'sgsoffline-shared'
import { enemyRankScore, reachableFocus, type GeneralView } from './ai-policy'

export type SkillTiming = 'now' | 'wait-lethal' | 'hold'

export interface SkillDecision {
    /** 是否发动 */
    fire: boolean
    /** 发动目标（座位号），空数组表示无目标技能 */
    targets: number[]
    /** 发动时机：立刻 / 等斩杀窗口 / 留到其他时机 */
    timing: SkillTiming
    /** 技能内选项的 action，未选择时为 decline */
    option: string
    /** 本次决策的收益分，≤0 时不发动 */
    score: number
    reason: string
}

export interface SkillOption {
    action: string
    label: string
}

export interface SkillTargets {
    /** 敌方座位，按价值降序 */
    enemies: number[]
    /** 攻击范围内的敌方座位，按价值降序 */
    inRange: number[]
    /** 己方其他座位，按缺口降序 */
    allies: number[]
}

const DECLINE_ACTIONS = new Set(['decline', 'cancel', 'skip'])

/**
 * 选项语义表。只把“确定有收益”的词记为正分：
 * 弃牌 / 置顶这类中性开销留 0，宁可不发动也不赌。
 */
const OPTION_HINTS: Array<{ test: RegExp; score: number; why: string }> = [
    { test: /(draw|摸牌|摸一张|摸两张|摸三张)/i, score: 8, why: '摸牌' },
    { test: /(heal|recover|回复)/i, score: 10, why: '回复' },
    { test: /(peach|tao|桃)/i, score: 12, why: '桃' },
    { test: /(damage|伤害)/i, score: 10, why: '伤害' },
    { test: /(slash|sha|杀)/i, score: 9, why: '杀' },
    { test: /(pierce|穿透|无视)/i, score: 7, why: '穿透' },
    { test: /(limit|上限)/i, score: 4, why: '加上限' },
    { test: /(bottom|沉底)/i, score: -2, why: '沉底' },
    { test: /(give|gift|交给)/i, score: -4, why: '交牌' },
    { test: /(losehp|lose_hp|失去体力)/i, score: -6, why: '失去体力' },
]

export interface OptionScoreContext {
    hp: number
    maxHp: number
}

/** 单项选项的收益分：命中多项时取绝对值最大的一项，避免长名字把分堆高 */
export function scoreSkillOption(option: SkillOption, ctx: OptionScoreContext): number {
    if (DECLINE_ACTIONS.has(option.action)) return 0
    const text = `${option.action} ${option.label}`
    let best = 0
    let bestAbs = -1
    for (const hint of OPTION_HINTS) {
        if (!hint.test.test(text)) continue
        let score = hint.score
        // 体力见底时“失去体力”换收益是拿命赌，直接压到不发动
        if (score < 0 && /losehp|lose_hp|失去体力/i.test(text) && ctx.hp <= 2) score -= 6
        if (Math.abs(score) > bestAbs) {
            best = score
            bestAbs = Math.abs(score)
        }
    }
    return best
}

/** 未登记技能的选项决策：有正收益才发动，否则放弃 */
export function decideUnregisteredSkill(
    options: SkillOption[],
    ctx: OptionScoreContext,
    timing: SkillTiming = 'now',
): SkillDecision {
    let best: { action: string; score: number; why: string } = { action: 'decline', score: 0, why: '无可判定收益' }
    for (const option of options) {
        if (DECLINE_ACTIONS.has(option.action)) continue
        const score = scoreSkillOption(option, ctx)
        if (score > best.score) {
            const text = `${option.action} ${option.label}`
            const why = OPTION_HINTS.find((hint) => hint.test.test(text) && hint.score === score)?.why ?? '语义命中'
            best = { action: option.action, score, why }
        }
    }
    const decline = options.find((option) => DECLINE_ACTIONS.has(option.action))?.action ?? 'decline'
    if (best.score <= 0) {
        return { fire: false, targets: [], timing, option: decline, score: best.score, reason: '没有可判定的正收益' }
    }
    return { fire: true, targets: [], timing, option: best.action, score: best.score, reason: best.why }
}

/**
 * 敌方/己方目标排序。威胁度只由调用方提供，避免 ai-skill 反向依赖 ai-taunt。
 */
export function rankSkillTargets(
    state: GameState,
    faction: string,
    opts: {
        inRange?: (index: number, g: GeneralView) => boolean
        threat?: (g: GeneralView) => number
    } = {},
): SkillTargets {
    const scored = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive)
        .map(({ g, index }) => ({ g, index, score: enemyRankScore(g, { threat: opts.threat?.(g) }) }))
    const enemies = scored
        .filter(({ g }) => g.faction !== faction)
        .sort((a, b) => b.score - a.score || a.index - b.index)
    return {
        enemies: enemies.map(({ index }) => index),
        inRange: enemies.filter(({ g, index }) => opts.inRange?.(index, g) ?? true).map(({ index }) => index),
        allies: scored
            .filter(({ g }) => g.faction === faction)
            .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp) || a.index - b.index)
            .map(({ index }) => index),
    }
}

/** 目标选择：首选可达就用首选，否则退到可达名单首位 */
export function skillTarget(
    preferred: number,
    targets: SkillTargets,
    scope: 'any' | 'in-range' = 'any',
): number {
    const pool = scope === 'in-range' ? targets.inRange : targets.enemies
    if (pool.length === 0) return -1
    if (preferred < 0) return pool[0]
    return reachableFocus(preferred, pool)
}

export interface SkillRuleContext extends OptionScoreContext {
    playerId: string
    handSize: number
    options: SkillOption[]
    targets: SkillTargets
    /** 本回合是否存在可斩杀的敌方目标 */
    killWindow: boolean
}

export interface SkillRule {
    skillId: string
    decide: (ctx: SkillRuleContext) => SkillDecision
}

/**
 * 已登记技能：只登记“时机/目标”确实与 if 链不同口径的技能。
 * 其余技能走 decideSkill 的默认分支（语义打分），仍可发动，不再一律放弃。
 */
export const SKILL_RULES: SkillRule[] = [
    {
        // 强袭：掉血换一刀只在斩杀窗口或体力充裕时做，武器优先
        skillId: 'dianwei_jie_qiangxi',
        decide: (ctx) => {
            const target = skillTarget(-1, ctx.targets)
            if (target < 0) return { fire: false, targets: [], timing: 'hold', option: 'decline', score: 0, reason: '没有可攻击的目标' }
            if (!ctx.killWindow && ctx.hp <= 2) {
                return { fire: false, targets: [], timing: 'wait-lethal', option: 'decline', score: 0, reason: '体力不够，等斩杀窗口' }
            }
            return { fire: true, targets: [target], timing: 'now', option: 'confirm', score: ctx.killWindow ? 58 : 42, reason: ctx.killWindow ? '斩杀窗口' : '体力充裕' }
        },
    },
    {
        // 势斩：让缺杀的敌人来决斗，体力见底时不赌
        skillId: 'huaxiong_shizhan',
        decide: (ctx) => {
            if (ctx.hp < 2) return { fire: false, targets: [], timing: 'hold', option: 'decline', score: 0, reason: '体力见底' }
            const target = skillTarget(-1, ctx.targets)
            if (target < 0) return { fire: false, targets: [], timing: 'hold', option: 'decline', score: 0, reason: '没有目标' }
            return { fire: true, targets: [target], timing: 'now', option: 'confirm', score: 44, reason: '敌手缺杀' }
        },
    },
]

export const SKILL_RULE_BY_ID = new Map(SKILL_RULES.map((rule) => [rule.skillId, rule]))

/** 技能决策入口：登记过的按规则，没登记的按选项语义 */
export function decideSkill(skillId: string, ctx: SkillRuleContext): SkillDecision {
    const rule = SKILL_RULE_BY_ID.get(skillId)
    if (rule) return rule.decide(ctx)
    return decideUnregisteredSkill(ctx.options, ctx)
}

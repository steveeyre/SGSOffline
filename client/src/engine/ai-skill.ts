/**
 * 未登记技能的选项决策：按语义表打分，有正收益才发动，而不是一律放弃。
 *
 * 目标与时机由各技能的报价分支（`ai-skill-option.ts` / `ai-respond-branches.ts`）自己决定，
 * 这里只回答「给定选项表该选哪一项」。
 */
export type SkillTiming = 'now' | 'wait-lethal' | 'hold'

export interface SkillDecision {
    /** 是否发动 */
    fire: boolean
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
        return { fire: false, timing, option: decline, score: best.score, reason: '没有可判定的正收益' }
    }
    return { fire: true, timing, option: best.action, score: best.score, reason: best.why }
}

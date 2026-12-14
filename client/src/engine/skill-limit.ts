import type { GameState, GeneralInstance } from 'sgsoffline-shared'

/** 同一武将技能 / 武器效果每回合的发动上限（开局“限五次”规则） */
export const SKILL_USE_LIMIT = 5

/** 规则未设置时按无限制处理：老存档与检查脚本不带该字段，行为与改动前一致 */
export function isSkillLimited(state: GameState): boolean {
    return state.skillLimitRule === 'limited'
}

/**
 * 自身文本的次数上限高于通用规则的技能：镇舷（志孙权）“出牌阶段限X次”，X 最大到 9，
 * 不能被「同一技能每回合至多五次」压到 5。
 */
const SKILL_USE_LIMIT_EXEMPT = new Set(['sunquan_zhi_zhenxian'])

export function skillUseBlocked(state: GameState, general: GeneralInstance, key: string): boolean {
    if (!isSkillLimited(state)) return false
    if (SKILL_USE_LIMIT_EXEMPT.has(key)) return false
    return (general.skillUseCountsThisTurn?.[key] ?? 0) >= SKILL_USE_LIMIT
}

/** 记一次发动；已达上限时返回 false 且不计数 */
export function consumeSkillUse(state: GameState, general: GeneralInstance, key: string): boolean {
    if (!isSkillLimited(state)) return true
    if (SKILL_USE_LIMIT_EXEMPT.has(key)) return true
    const counts = general.skillUseCountsThisTurn ?? (general.skillUseCountsThisTurn = {})
    const used = counts[key] ?? 0
    if (used >= SKILL_USE_LIMIT) return false
    counts[key] = used + 1
    return true
}

/** 回合开始时清空该角色的发动计数 */
export function resetSkillUses(general: GeneralInstance): void {
    general.skillUseCountsThisTurn = {}
    general.skillUsesByPhase = {}
}

/**
 * 文本档次数：按「阶段 key」分桶。
 * 文本写「出牌阶段限两次」指的是**每个出牌阶段**两次，而同一回合可能有第二个出牌阶段
 * （殿军 / 贵相 / 观微），用回合计数会把它误判成超额。`currentPhaseKey` 已经带
 * `actionPhaseSerial`，正好区分这两个出牌阶段。
 */
export function skillUsesInPhase(general: GeneralInstance, phaseKey: string, baseId: string): number {
    return general.skillUsesByPhase?.[`${phaseKey}|${baseId}`] ?? 0
}

/** 记一次当前阶段的发动 */
export function noteSkillUseInPhase(general: GeneralInstance, phaseKey: string, baseId: string): void {
    const map = general.skillUsesByPhase ?? (general.skillUsesByPhase = {})
    const key = `${phaseKey}|${baseId}`
    map[key] = (map[key] ?? 0) + 1
}

import { Faction, SkillType, type GeneralDefinition } from 'sgsoffline-shared'
import { GENERALS } from '../../src/engine/generals'
import { draftScore } from '../../src/engine/local-ai'
import { POSITION_ROLE_LABEL, hasPositionRoleSource, roleOfGeneral, type PositionRole } from '../../src/engine/position-roles'
import { traitsOf } from '../../src/engine/position-score'

/**
 * 武将强度排序的算法口径（替代人工 1-10 校准）：
 * - 能力向量取自 `traitsOf`（定位基础向量 + 体力/技能修正），不额外手写数值。
 * - 主动原始分 = 0.35 offense + 0.30 tempo + 0.15 control + 0.10 reach + 0.10 support
 *                + 主动/限定技加成（每个 +0.15 / +0.10，封顶 +0.45）。
 * - 被动原始分 = 0.35 survive + 0.25 anchor + 0.25 support + 0.10 control + 0.05 × (10 − fragile)
 *                + 锁定/觉醒技加成（每个 +0.15，封顶 +0.45）。
 * - 强度系数 K = 0.8 + 0.5 × clamp((Base − 30) / 90, 0, 1)，Base 取引擎抓将评分的 base
 *   （体力 ×10 + 技能权重与类型）；主动/被动分别乘 K 后截断到 0–10。
 * - 综合 = 类别权重加权（沿用原文档的七类权重）。
 * 同分按名称排序；名单取有定位来源的武将（`GENERAL_ROLES` 主定位或覆盖表显式条目），
 * 两者皆无时不列入——它们的定位只能落 `card` 兜底，评分不具可比性。
 */

const ROLE_ORDER: PositionRole[] = ['support', 'card', 'blade', 'burst', 'control', 'tank', 'heal']

const ROLE_WEIGHTS: Record<PositionRole, { active: number; passive: number }> = {
    support: { active: 0.35, passive: 0.65 },
    card: { active: 0.55, passive: 0.45 },
    blade: { active: 0.75, passive: 0.25 },
    burst: { active: 0.80, passive: 0.20 },
    control: { active: 0.50, passive: 0.50 },
    tank: { active: 0.25, passive: 0.75 },
    heal: { active: 0.30, passive: 0.70 },
}

const ACTIVE_SKILL_BONUS: Partial<Record<SkillType, number>> = {
    [SkillType.ACTIVE]: 0.15,
    [SkillType.LIMITED]: 0.10,
}

const PASSIVE_SKILL_BONUS: Partial<Record<SkillType, number>> = {
    [SkillType.LOCKED]: 0.15,
    [SkillType.AWAKENED]: 0.15,
}

const ACTIVE_BONUS_CAP = 0.45
const PASSIVE_BONUS_CAP = 0.45
const BASE_FLOOR = 30
const BASE_CEIL = 120
const STRENGTH_FLOOR = 0.8
const STRENGTH_SPAN = 0.5

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}

function scoresOf(def: GeneralDefinition): { active: number; passive: number } {
    const traits = traitsOf(def)
    let activeBonus = 0
    let passiveBonus = 0
    for (const skill of def.skills ?? []) {
        activeBonus += ACTIVE_SKILL_BONUS[skill.type] ?? 0
        passiveBonus += PASSIVE_SKILL_BONUS[skill.type] ?? 0
    }
    const base = draftScore(def, [], [], { faction: Faction.COOL, pickStep: 0 }).base
    const strength = STRENGTH_FLOOR + STRENGTH_SPAN * clamp((base - BASE_FLOOR) / (BASE_CEIL - BASE_FLOOR), 0, 1)
    const active = clamp(
        (0.35 * traits.offense +
            0.30 * traits.tempo +
            0.15 * traits.control +
            0.10 * traits.reach +
            0.10 * traits.support +
            Math.min(activeBonus, ACTIVE_BONUS_CAP)) * strength,
        0,
        10,
    )
    const passive = clamp(
        (0.35 * traits.survive +
            0.25 * traits.anchor +
            0.25 * traits.support +
            0.10 * traits.control +
            0.05 * (10 - traits.fragile) +
            Math.min(passiveBonus, PASSIVE_BONUS_CAP)) * strength,
        0,
        10,
    )
    return { active, passive }
}

function coreSkills(def: GeneralDefinition): string {
    const names = (def.skills ?? []).map((skill) => skill.name).slice(0, 3)
    return names.length > 0 ? names.join('、') : '—'
}

interface Row {
    id: string
    name: string
    role: PositionRole
    active: number
    passive: number
    total: number
    skills: string
}

const rows: Row[] = []
for (const def of GENERALS) {
    if (!hasPositionRoleSource(def.id)) continue
    const role = roleOfGeneral(def.id)
    const { active, passive } = scoresOf(def)
    const weights = ROLE_WEIGHTS[role]
    rows.push({
        id: def.id,
        name: def.name,
        role,
        active,
        passive,
        total: active * weights.active + passive * weights.passive,
        skills: coreSkills(def),
    })
}

console.log('# 统率三军 · 武将强度排序（算法版）')
console.log('')
console.log('> 生成命令：`npm run report:strength > ../docs/general-strength-ranking.md`')
console.log('> 口径：由 `traitsOf` 能力向量与技能类型直接推导，不再人工校准；分数 0–10，保留 1 位小数。')
console.log('> 主动 = (0.35×offense + 0.30×tempo + 0.15×control + 0.10×reach + 0.10×support + 主动/限定技加成) × K。')
console.log('> 被动 = (0.35×survive + 0.25×anchor + 0.25×support + 0.10×control + 0.05×(10 − fragile) + 锁定/觉醒技加成) × K。')
console.log('> K = 0.8 + 0.5 × clamp((Base − 30) / 90, 0, 1)，Base 为引擎抓将评分的 base（体力×10 + 技能权重与类型）。')
console.log('> 主动/限定技加成每个 +0.15 / +0.10（封顶 +0.45）；锁定/觉醒技每个 +0.15（封顶 +0.45）；分数截断到 0–10。')
console.log('> 综合 = 主动×类别主动权重 + 被动×类别被动权重；同分按武将名称排序。')
console.log(`> 名单取有定位来源（\`GENERAL_ROLES\` 主定位或覆盖表显式条目）的 ${rows.length} 名武将；两者皆无者不列入。`)
console.log('')

for (const role of ROLE_ORDER) {
    const list = rows
        .filter((row) => row.role === role)
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'zh'))
    const weights = ROLE_WEIGHTS[role]
    console.log(`## ${POSITION_ROLE_LABEL[role]}（${list.length}）· 主动 ${weights.active.toFixed(2)} / 被动 ${weights.passive.toFixed(2)}`)
    console.log('')
    console.log('| # | 武将 | 主动 | 被动 | 综合 | 核心技能 |')
    console.log('| ---: | --- | ---: | ---: | ---: | --- |')
    list.forEach((row, index) => {
        console.log(
            `| ${index + 1} | ${row.name} | ${row.active.toFixed(1)} | ${row.passive.toFixed(1)} | ${row.total.toFixed(1)} | ${row.skills} |`,
        )
    })
    console.log('')
}

console.log('## 使用建议')
console.log('')
console.log('- 抓将先看类别内的前 1/3，再看与已选武将的配合；末 1/3 只在针对位或补位时取。')
console.log('- 辅助、回复的被动权重高，优先放在暖主；控制、菜刀的主动权重高，优先放在冷主/暖 B。')
console.log('- 牌差类的分差最小，选将时更应看具体技能与队伍缺口的匹配，而不是只看排名。')

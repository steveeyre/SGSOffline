/**
 * 主公技规则：
 *  - 只有 4v4（王者之战）的暖/冷方主公位能使用主公技；
 *  - 斗地主、统率三军（3v3 经典）、欢乐成双、血战到底、肉鸽模式下，主公技一律不生效。
 *
 * 落地方式：模式建将时把主公技 id 写入 general.lostSkills，引擎与 UI 的通用技能查询会随之失效。
 */
import { GameMode, type GeneralDefinition, type GeneralInstance } from 'sgsoffline-shared'
import { getGeneralById } from './generals'
import { isLordRole } from './lord-role'

export function isLordSkillDef(skill: { description?: string; commanderOnly?: boolean }): boolean {
    return skill.commanderOnly === true || /主公技/.test(skill.description ?? '')
}

export function generalHasLordSkill(def: GeneralDefinition | undefined): boolean {
    if (!def) return false
    const skills = [...def.skills, ...(def.grantedSkills ?? [])]
    return skills.some(isLordSkillDef)
}

export function applyLordSkillModeRule(general: GeneralInstance, mode: GameMode | undefined): void {
    const def = getGeneralById(general.generalId)
    if (!def) return
    const canUse = mode === GameMode.FOUR_VS_FOUR && isLordRole(general.seatRole)
    if (canUse) return
    const lordIds = [
        ...def.skills.filter(isLordSkillDef).map(s => s.id),
        ...(def.grantedSkills ?? []).filter(isLordSkillDef).map(s => s.id),
    ]
    if (lordIds.length === 0) return
    general.lostSkills = Array.from(new Set([...(general.lostSkills ?? []), ...lordIds]))
}
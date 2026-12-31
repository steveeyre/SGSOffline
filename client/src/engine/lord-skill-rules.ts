/**
 * 主公技规则：
 *  - 只有 4v4（王者之战）的暖/冷方主公位能使用主公技；
 *  - 斗地主、统率三军（3v3 经典）、欢乐成双、血战到底、肉鸽模式下，主公技一律不生效。
 *
 * 落地方式：模式建将时把主公技 id 写入 general.lostSkills，引擎与 UI 的通用技能查询会随之失效。
 */
import { GameMode, type GameState, type GeneralDefinition, type GeneralInstance } from 'sgsoffline-shared'
import { getGeneralById } from './generals'
import { isLordRole } from './lord-role'
import { generalHasSkill } from './skill-state'
import { addLog } from './game-state'

export function isLordSkillDef(skill: { description?: string; commanderOnly?: boolean }): boolean {
    const desc = skill.description ?? ''
    // 【伪帝】是「视为拥有效果」的技能，本身不是主公技（否则会被 applyLordSkillModeRule 当成主公技禁掉）
    if (/视为拥有主公的主公技/.test(desc)) return false
    return skill.commanderOnly === true || /主公技/.test(desc)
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

/**
 * 【伪帝】（谋袁术）：你视为拥有主公的主公技。
 * 仅 4v4 有主公位与主公技：开局落座后，取其同阵营主公身上实际持有的主公技，写入 acquiredSkills。
 */
export function grantWeidiLordSkills(state: GameState): void {
    if (state.mode !== GameMode.FOUR_VS_FOUR) return
    for (const general of state.generals) {
        if (!general.alive || !generalHasSkill(general, 'yuanshu_mou_weidi')) continue
        const lord = state.generals.find((g: GeneralInstance) => g.alive && g !== general
            && isLordRole(g.seatRole) && g.faction === general.faction)
        if (!lord) continue
        const lordDef = getGeneralById(lord.generalId)
        if (!lordDef) continue
        const lost = new Set(lord.lostSkills ?? [])
        const ids = [...lordDef.skills, ...(lordDef.grantedSkills ?? [])
        ].filter(isLordSkillDef).map(s => s.id).filter(id => !lost.has(id))
        const fresh = ids.filter(id => !general.acquiredSkills?.includes(id))
        if (fresh.length === 0) continue
        general.acquiredSkills = [...(general.acquiredSkills ?? []), ...fresh]
        addLog(state, `【${getGeneralNameSafe(lord.generalId)}】作为主公，其主公技${fresh.map(id => `【${id}】`).join('')}被【${getGeneralNameSafe(general.generalId)}】的【伪帝】视为拥有`)
    }
}

function getGeneralNameSafe(id: string): string {
    return getGeneralById(id)?.name ?? id
}
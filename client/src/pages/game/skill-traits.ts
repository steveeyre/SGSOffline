import { SkillType, type GeneralClientView } from 'sgsoffline-shared'
import type { SkillDef } from './skill-buttons'

export type SkillTraitKind = 'awakened' | 'limited' | 'lord' | 'locked' | 'conversion' | 'mission'

export interface SkillTraits {
    /** 觉醒技：被动触发，发动后置灰 */
    awakened: boolean
    /** 限定技：主动发动，发动后置灰 */
    limited: boolean
    /** 主公技：名字前挂君主图标 */
    lord: boolean
    /** 锁定技：名字前挂锁形图标 */
    locked: boolean
    /** 转换技：名字前挂阴/阳图标 */
    conversion: boolean
    /** 使命技：名字前挂使命图标 */
    mission: boolean
    /** 势力技要求的势力（可能来自字段，也可能只写在描述前缀里） */
    kingdom?: string
    /** 当前势力不满足势力技要求：整条技能置灰、不可点 */
    kingdomMismatch: boolean
}

const TRAIT_WORD = /主公技|限定技|觉醒技|锁定技|使命技|转换技|被动技|主动技|(?:魏|蜀|吴|群)势力技/
const TRAIT_PREFIX = new RegExp(`^(?:${TRAIT_WORD.source}[，,、\\s]*)+`)

/** 只读描述最前面那串类型词，避免正文里顺带提到「限定技」时误判 */
export function skillTraitPrefix(desc: string): string {
    return desc.trimStart().match(TRAIT_PREFIX)?.[0] ?? ''
}

/** 从「魏势力技」这类前缀里取要求势力；没有势力技前缀时返回 undefined */
export function skillKingdomRequirement(desc: string): string | undefined {
    const m = skillTraitPrefix(desc).match(/(魏|蜀|吴|群)势力技/)
    if (!m) return undefined
    return m[1] === '魏' ? 'wei' : m[1] === '蜀' ? 'shu' : m[1] === '吴' ? 'wu' : 'qun'
}

export function skillTraitsOf(skill: SkillDef, general: GeneralClientView): SkillTraits {
    const desc = skill.desc ?? ''
    const prefix = skillTraitPrefix(desc)
    const kingdom = skill.kingdomOnly ?? skillKingdomRequirement(desc)
    const currentKingdom = general.kingdom ?? (general as { kingdom?: string }).kingdom
    return {
        awakened: skill.type === SkillType.AWAKENED || prefix.includes('觉醒技'),
        limited: skill.type === SkillType.LIMITED || prefix.includes('限定技'),
        lord: prefix.includes('主公技') || (skill as { commanderOnly?: boolean }).commanderOnly === true,
        locked: skill.type === SkillType.LOCKED || prefix.includes('锁定技'),
        conversion: prefix.includes('转换技'),
        mission: prefix.includes('使命技'),
        kingdom,
        kingdomMismatch: !!kingdom && !!currentKingdom && kingdom !== currentKingdom,
    }
}

export function traitKindsOf(traits: SkillTraits): SkillTraitKind[] {
    const out: SkillTraitKind[] = []
    if (traits.awakened) out.push('awakened')
    if (traits.limited) out.push('limited')
    if (traits.lord) out.push('lord')
    if (traits.locked) out.push('locked')
    if (traits.mission) out.push('mission')
    if (traits.conversion) out.push('conversion')
    return out
}
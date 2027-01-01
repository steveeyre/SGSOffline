/**
 * AI 预估侧的装备效果读取（同裳共享感知）。
 *
 * 结算层已经统一走 `game-actions/tongshang-core.ts`（F-1521），但 AI 预估
 * （斩杀线 / 命中率 / 威胁评估 / 响应取舍）此前仍直接读 `g.equip.*`：
 * 向宠与伙伴互相借用装备时，AI 会按各自的面板估算，低估或误判共享的
 * 武器特效、防具、坐骑与宝物效果。
 *
 * 口径与结算层完全一致：各槽位「自己的优先，没有才借伙伴的」。
 * 只用于「该效果是否对该角色生效」；涉及「弃置/拿走其装备区的牌」这类
 * 需要真实牌位置的判断（麒麟弓拆坐骑、顺手牵羊目标等）仍应读 `g.equip.*`。
 */
import { Card, EquipmentCardName, EquipSlot, GameState } from 'sgsoffline-shared'
import { generalHasSkill } from './skill-state'
import {
    effectiveArmorOf,
    effectiveEquipOf,
    effectiveTreasureOf,
    effectiveWeaponOf,
    tongshangPartnerOf,
} from './game-actions/tongshang-core'

export type AIGeneral = GameState['generals'][number]

/** 当前生效的防具牌（自己的或同裳伙伴的） */
export function aiArmorCard(state: GameState, g: AIGeneral | undefined): Card | undefined {
    return g?.alive ? effectiveArmorOf(state, g)?.card : undefined
}

/** 当前生效的武器牌（自己的或同裳伙伴的） */
export function aiWeaponCard(state: GameState, g: AIGeneral | undefined): Card | undefined {
    return g?.alive ? effectiveWeaponOf(state, g)?.card : undefined
}

/** 当前生效的宝物牌（自己的或同裳伙伴的） */
export function aiTreasureCard(state: GameState, g: AIGeneral | undefined): Card | undefined {
    return g?.alive ? effectiveTreasureOf(state, g)?.card : undefined
}

export function aiArmorName(state: GameState, g: AIGeneral | undefined): string | undefined {
    return aiArmorCard(state, g)?.name
}

export function aiWeaponName(state: GameState, g: AIGeneral | undefined): string | undefined {
    return aiWeaponCard(state, g)?.name
}

export function aiHasArmor(state: GameState, g: AIGeneral | undefined, name: EquipmentCardName): boolean {
    return aiArmorName(state, g) === name
}

export function aiHasWeapon(state: GameState, g: AIGeneral | undefined, name: EquipmentCardName): boolean {
    return aiWeaponName(state, g) === name
}

export function aiHasTreasure(state: GameState, g: AIGeneral | undefined, name: EquipmentCardName): boolean {
    return aiTreasureCard(state, g)?.name === name
}

/** 八卦阵（或卧龙八阵技能）：生效防具为八卦阵时算有 */
export function aiHasBaguaArmor(state: GameState, g: AIGeneral | undefined): boolean {
    if (!g?.alive) return false
    const armor = effectiveArmorOf(state, g)
    if (armor) return armor.card.name === EquipmentCardName.EIGHT_TRIGRAMS
    return generalHasSkill(g, 'wolong_bazhen')
}

/** 当前生效坐骑（+1 / -1）是否存在：自己的优先，没有才借同裳伙伴的 */
export function aiHasHorse(state: GameState, g: AIGeneral | undefined, slot: 'plus' | 'minus'): boolean {
    if (!g?.alive) return false
    const s = slot === 'plus' ? EquipSlot.PLUS_HORSE : EquipSlot.MINUS_HORSE
    return !!effectiveEquipOf(state, g, s)
}

/**
 * 当前生效武器的持有者：自己的武器返回自己；借伙伴的返回伙伴。
 * 用于 `weaponEquipTurn` 这类记在持有者身上的记账字段。
 */
export function aiWeaponHolder(state: GameState, g: AIGeneral | undefined): AIGeneral | undefined {
    if (!g?.alive) return undefined
    const eff = effectiveEquipOf(state, g, EquipSlot.WEAPON)
    if (!eff) return undefined
    if (!eff.shared) return g
    const partner = tongshangPartnerOf(state, g)
    return partner?.equip?.[EquipSlot.WEAPON]?.id === eff.card.id ? partner : undefined
}

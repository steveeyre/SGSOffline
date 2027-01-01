/**
 * 同裳（向宠）共享装备效果的底层判定（纯函数，不依赖任何结算模块）。
 *
 * 放在独立文件的原因：`base.ts`（杀次数上限要认诸葛连弩）与 `game-state.ts`
 * （攻击范围 / 坐骑 / 六龙骖驾）都要用这套判定，而 `tongshang-utils.ts` 依赖
 * `base.ts` 与 `damage.ts` 的摸牌函数，反向 import 会成环。
 *
 * 口径（与文本「本轮与其共享双方所有装备效果」对应）：
 * - 伙伴关系按 `roundSerial` 记账，双向生效：向宠借伙伴的装备，伙伴也借向宠的装备；
 * - 某个槽位「自己的装备优先，自己没有才借用伙伴的」（与防具的既有落地一致）；
 *   攻击范围取双方武器的较大者，坐骑修正取并集（见 game-state.getAttackRange）。
 */
import {
    Card,
    EquipSlot,
    EquipmentCardName,
    GameState,
    GeneralInstance,
} from 'sgsoffline-shared'
import { generalHasSkill } from '../skill-state'

export const TONGSHANG_SKILL = 'xiangchong_tongshang'

/** 本轮与 `general` 共享装备的伙伴（双向；不在同裳轮次 / 已阵亡时返回 undefined） */
export function tongshangPartnerOf(state: GameState, general: GeneralInstance): GeneralInstance | undefined {
    if (!general.alive) return undefined
    const round = state.roundSerial ?? 0
    // 向宠本人：读自己记下的伙伴
    if (generalHasSkill(general, TONGSHANG_SKILL)) {
        if (general.tongshangRound !== round) return undefined
        const pIdx = general.tongshangPartner
        const partner = pIdx !== undefined ? state.generals[pIdx] : undefined
        return partner && partner !== general && partner.alive ? partner : undefined
    }
    // 伙伴一侧：反查一名本轮把 `general` 指定为伙伴的向宠
    const idx = state.generals.indexOf(general)
    if (idx < 0) return undefined
    return state.generals.find((g) => g.alive && g !== general
        && generalHasSkill(g, TONGSHANG_SKILL)
        && g.tongshangRound === round && g.tongshangPartner === idx)
}

/** 某角色在某槽位当前生效的装备牌；`shared=true` 表示来自同裳伙伴 */
export interface EffectiveEquip {
    card: Card
    shared: boolean
}

/** 某角色在某槽位当前生效的装备：自己的优先，没有则借用同裳伙伴的 */
export function effectiveEquipOf(
    state: GameState,
    general: GeneralInstance,
    slot: EquipSlot,
): EffectiveEquip | undefined {
    const own = general.equip?.[slot]
    if (own) return { card: own, shared: false }
    const partner = tongshangPartnerOf(state, general)
    const theirs = partner?.equip?.[slot]
    if (theirs) return { card: theirs, shared: true }
    return undefined
}

/** 当前生效的防具（八卦阵 / 藤甲 / 仁王盾 / 白银狮子） */
export function effectiveArmorOf(state: GameState, general: GeneralInstance): EffectiveEquip | undefined {
    return effectiveEquipOf(state, general, EquipSlot.ARMOR)
}

/** 当前生效的武器（自己的或同裳伙伴的） */
export function effectiveWeaponOf(state: GameState, general: GeneralInstance): EffectiveEquip | undefined {
    return effectiveEquipOf(state, general, EquipSlot.WEAPON)
}

/** 当前生效的宝物（玉玺 / 定澜夜明珠 / 木牛流马 / 六龙骖驾 / 照骨镜） */
export function effectiveTreasureOf(state: GameState, general: GeneralInstance): EffectiveEquip | undefined {
    return effectiveEquipOf(state, general, EquipSlot.TREASURE)
}

/** 某武器效果当前是否对该角色生效（自己装备或同裳共享）；命中时返回来源信息 */
export function weaponEffectOf(
    state: GameState,
    general: GeneralInstance | null | undefined,
    name: EquipmentCardName,
): EffectiveEquip | undefined {
    if (!general?.alive) return undefined
    const eff = effectiveWeaponOf(state, general)
    return eff && eff.card.name === name ? eff : undefined
}

/** 某宝物效果当前是否对该角色生效（自己装备或同裳共享）；命中时返回来源信息 */
export function treasureEffectOf(
    state: GameState,
    general: GeneralInstance | null | undefined,
    name: EquipmentCardName,
): EffectiveEquip | undefined {
    if (!general?.alive) return undefined
    const eff = effectiveTreasureOf(state, general)
    return eff && eff.card.name === name ? eff : undefined
}

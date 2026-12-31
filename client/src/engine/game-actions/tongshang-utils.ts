/**
 * 同裳（向宠）共享装备效果：本轮被指定的双方互相视同装备了对方的装备。
 *
 * 当前落地的是**防具**（八卦阵 / 藤甲 / 仁王盾 / 白银狮子）：所有查防具的结算点都改走
 * `effectiveArmorOf(state, general)`，这样双方哪一边装着防具、另一边也享受其效果；
 * 用到的若是对伙伴的防具（`shared=true`），且使用者是【同裳】本人（向宠），
 * 由 `noteTongshangArmorEffect` 摸一张牌——对应文本「你发动对方装备的效果时可以摸一张牌」。
 * 武器攻击范围与坐骑距离修正的共享见 game-state.ts 的 `getAttackRange` / 距离计算补丁。
 */
import { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'
import { drawForGeneral } from './damage'

export const TONGSHANG_SKILL = 'xiangchong_tongshang'

/** 本轮与 `general` 共享装备的伙伴（双向：向宠指定的人 → 向宠；向宠 → 被指定的人） */
export function tongshangPartnerOf(state: GameState, general: GeneralInstance): GeneralInstance | undefined {
    if (!general.alive) return undefined
    const round = state.roundSerial ?? 0
    if (hasSkill(general, TONGSHANG_SKILL)) {
        if (general.tongshangRound !== round) return undefined
        const pIdx = general.tongshangPartner
        const partner = pIdx !== undefined ? state.generals[pIdx] : undefined
        return partner?.alive ? partner : undefined
    }
    const idx = indexOfGeneral(state, general)
    const owner = state.generals.find(g => g.alive && g !== general
        && hasSkill(g, TONGSHANG_SKILL) && g.tongshangRound === round && g.tongshangPartner === idx)
    return owner
}

/** 该角色当前生效的防具：自己的优先；没有则借用同裳伙伴的（shared=true） */
export function effectiveArmorOf(state: GameState, general: GeneralInstance): { card: Card; shared: boolean } | undefined {
    if (general.equip.armor) return { card: general.equip.armor, shared: false }
    const partner = tongshangPartnerOf(state, general)
    if (partner?.equip.armor) return { card: partner.equip.armor, shared: true }
    return undefined
}

/**
 * 防具效果由同裳伙伴提供（shared）且享受者是向宠本人时，摸一张牌。
 * 对应「你发动对方装备的效果时可以摸一张牌」。
 */
export function noteTongshangArmorEffect(state: GameState, general: GeneralInstance, shared: boolean): void {
    if (!shared) return
    if (!general.alive || !hasSkill(general, TONGSHANG_SKILL)) return
    const drawn = drawForGeneral(state, general, 1) as unknown as Card[]
    if (drawn.length === 0) return
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【同裳】发动了伙伴的装备效果，摸 1 张牌`)
}

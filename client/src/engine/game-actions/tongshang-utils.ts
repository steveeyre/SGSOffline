/**
 * 同裳（向宠）共享装备效果：本轮被指定的双方互相视同装备了对方的装备。
 *
 * 判定本身（双向伙伴、各槽位生效装备）在 `tongshang-core.ts`（不依赖结算模块，
 * 供 base.ts / game-state.ts 直接引用）；本文件负责「向宠发动对方装备效果时摸一张」
 * 这条带副作用的部分，并重导出判定给各结算点。
 *
 * 已接入共享的效果：
 * - 防具：八卦阵 / 藤甲 / 仁王盾 / 白银狮子 —— 所有查防具的结算点走 `effectiveArmorOf`；
 * - 武器：连弩 / 雌雄双股剑 / 朱雀羽扇 / 青釭剑 / 方天画戟 / 麒麟弓 / 寒冰剑 / 贯石斧 /
 *   青龙偃月刀 / 古锭刀 / 丈八蛇矛 —— 效果判定走 `effectiveWeaponOf` / `weaponEffectOf`；
 *   攻击范围取双方武器的较大者（game-state.getAttackRange）；
 * - 宝物：玉玺 / 定澜夜明珠 / 照骨镜 / 六龙骖驾 / 木牛流马 —— `effectiveTreasureOf` / `treasureEffectOf`；
 * - 坐骑：-1 马 / +1 马修正取并集，按双方各自视角生效。
 *
 * 摸牌口径：只有向宠本人（技能持有者）在「发动的是伙伴的装备效果」（`shared=true`）时摸一张；
 * 伙伴借向宠的装备不摸（方向单向，见文本「你发动对方装备的效果时可以摸一张牌」）。
 * 持续性 / 静态效果（连弩次数、青釭无视防具、攻击范围、坐骑、六龙骖驾、玉玺摸牌+1 的固定加值）
 * 没有独立的「发动」时点，不触发摸牌；带时点的触发效果（雌雄 / 朱雀 / 麒麟 / 寒冰 / 青龙 /
 * 贯石 / 古锭 / 定澜 / 照骨 / 玉玺知己知彼 / 木牛 / 防具各效果）在触发时摸。
 */
import { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { drawForGeneral } from './damage'
import {
    TONGSHANG_SKILL,
    effectiveArmorOf,
    effectiveEquipOf,
    effectiveTreasureOf,
    effectiveWeaponOf,
    tongshangPartnerOf,
    treasureEffectOf,
    weaponEffectOf,
    type EffectiveEquip,
} from './tongshang-core'

export {
    TONGSHANG_SKILL,
    effectiveArmorOf,
    effectiveEquipOf,
    effectiveTreasureOf,
    effectiveWeaponOf,
    tongshangPartnerOf,
    treasureEffectOf,
    weaponEffectOf,
}
export type { EffectiveEquip }

/**
 * 发动了同裳伙伴的装备效果（shared）且享受者是向宠本人时，摸一张牌。
 * 对应「你发动对方装备的效果时可以摸一张牌」。
 */
export function noteTongshangSharedEffect(state: GameState, general: GeneralInstance, shared: boolean): void {
    if (!shared) return
    if (!general.alive || !hasSkill(general, TONGSHANG_SKILL)) return
    const drawn = drawForGeneral(state, general, 1) as unknown as Card[]
    if (drawn.length === 0) return
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【同裳】发动了伙伴的装备效果，摸 1 张牌`)
}

/** 旧名（防具时期）：等价于 `noteTongshangSharedEffect`，保留给既有调用点 */
export function noteTongshangArmorEffect(state: GameState, general: GeneralInstance, shared: boolean): void {
    noteTongshangSharedEffect(state, general, shared)
}

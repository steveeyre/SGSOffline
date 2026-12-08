/**
 * 界黄月英 · 奇才②（装备区失牌侧）。
 *
 * 奇才②：其他角色弃置你装备区里的防具牌时，取消之。
 * 其余能力（奇才① 的转化与使用）仍散落在 `card-play-tricks.ts` / `skill-use.ts` 等处，
 * 本包目前只承担「装备区失牌否决」这一段——按 §6.29 的落点口径，先给这个武将开一个包，
 * 后续奇才① 归位时直接并进来。
 *
 * 原为 `damage.ts` 的 `removeCardFromHandOrEquip` 里一段内联：满足「防具 / 界黄月英 / 非自己回合」时
 * 记日志并返回 `{ error }` 取消。现在挂到 `equip-loss-hooks.ts` 的否决表（返回否决原因即取消）。
 */
import { EquipSlot, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerEquipLossVetoHook } from './equip-loss-hooks'
import { registerRangeFreeHook } from './legal-target-hooks'

registerEquipLossVetoHook((state: GameState, general: GeneralInstance, slot: EquipSlot) => {
    if (slot !== EquipSlot.ARMOR) return null
    if (!hasSkill(general, 'huangyueying_qicai')) return null
    if (general.generalId !== 'huangyueying_jie') return null
    if (state.generals[state.activeGeneralIndex] === general) return null
    addLog(state, `【${getGeneralName(general)}】【奇才】取消了防具的弃置`)
    return '【奇才】取消了防具的弃置'
})

// ────────────────────────────────────────────────────────────
// 奇才①（黄月英 / 界黄月英）：使用【顺手牵羊】【兵粮寸断】无距离限制
//   原为 `legal-actions.ts` `nearOnly` 里的 `hasSkill(active,'huangyueying_qicai')`。
//   现在挂 `legal-target-hooks` 的 `rangeFree` 表；判据不变（基 id 查询同时命中界版）。
// ────────────────────────────────────────────────────────────
registerRangeFreeHook((state: GameState, active: GeneralInstance) => hasSkill(active, 'huangyueying_qicai'))

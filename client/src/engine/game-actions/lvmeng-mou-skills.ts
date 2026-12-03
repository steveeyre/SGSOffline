/**
 * 谋吕蒙 · 渡江（觉醒技）。
 *
 * 单独成文件：准备阶段在 turn-start-phase 里调用，而那个模块不能 import
 * game-actions/index.ts（会成环）；克己 / 夺荆仍在 index.ts，本文件只放觉醒判定。
 *
 * 依赖方向：只 import addLog / getGeneralName / skill-state。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { generalHasSkill as hasSkill } from '../skill-state'

/**
 * 渡江：准备阶段，若“护甲”值不小于 3，觉醒并获得【夺荆】。
 * 觉醒是永久的，重复调用直接返回（awakened 标记）。
 */
export function maybeLvmengMouDujiang(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'lvmeng_mou_dujiang')) return
    if (general.awakened) return
    if ((general.armorPoints ?? 0) < 3) return
    general.awakened = true
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), 'lvmeng_mou_duojing'])]
    addLog(state, `【${getGeneralName(general)}】【渡江】觉醒，获得技能【夺荆】`)
}

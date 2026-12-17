/**
 * 纷势（族诸葛诞 / 族诸葛瞻 / 族诸葛果）：锦囊牌额外结算一次的判据。
 * 放在独立谓词文件，避免在 card-play 核心路径再写单点 hasSkill。
 */
import type { GeneralInstance, GameState } from 'sgsoffline-shared'
import { hasSkill, sameClan } from './base'

export function fenshiExtraAllowed(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, 'zhuge_zu_fenshi')) return false
    if (general.fenshiTurn === state.turnSerial) return false
    const kingdomCount = new Set(state.generals.filter(gg => gg.alive).map(gg => gg.faction)).size
    return state.generals.some(gg => gg.alive && sameClan(gg, general) && gg.hand.length === kingdomCount)
}

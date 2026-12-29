/**
 * 卸尾（管亥）的响应侧：把两张手牌置于武将牌上称为“饵”，视为使用一张【闪】。
 * 出牌阶段把两张牌当【杀】的主动路径在 guanhai-skills.ts；这里只负责防御响应，
 * 供【杀】的 DODGE 与【万箭齐发】的 AOE_DODGE 两处共用。
 */
import { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'

export function applyGuanhaiXiewanDodge(
    state: GameState,
    general: GeneralInstance,
    rawIds: string[] | undefined,
): { error: string } | void {
    if (!general.alive) return { error: '角色已阵亡' }
    const ids = [...new Set(rawIds ?? [])]
    if (ids.length !== 2) return { error: '【卸尾】：需要选择两张手牌' }
    for (const id of ids) {
        if (!general.hand.some(c => c.id === id)) return { error: '【卸尾】：牌不在手牌里' }
    }
    const moved = []
    for (const id of ids) {
        const at = general.hand.findIndex(c => c.id === id)
        moved.push(general.hand.splice(at, 1)[0])
    }
    general.erCards = [...(general.erCards ?? []), ...moved]
    addLog(state, `【${getGeneralName(general)}】【卸尾】把${moved.map(c => cardFullName(c)).join('、')}置于武将牌上称为“饵”，视为使用一张【闪】`)
}
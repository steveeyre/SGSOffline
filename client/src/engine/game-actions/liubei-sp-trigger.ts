/**
 * 乘变（SP刘备）的阶段触发：准备阶段 / 结束阶段询问是否发动。
 *
 * 单独成文件：turn-start-phase / turn-end-phase 是早期模块，只能引不依赖 pindian / responses 的代码；
 * 真正的拼点与决斗结算在 liubei-sp-skills.ts，由 index.ts 侧效应导入。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'

/** 乘变拼点的点数加成：当前游戏轮数，至多 4（轮 = roundSerial，第一轮尚未自增时算第 1 轮） */
export function liubei_sp_chengbian_bonus(state: GameState): number {
    return Math.min(4, Math.max(0, (state.roundSerial ?? 0) + 1))
}

/** 准备阶段 / 结束阶段：询问是否发动乘变 */
export function maybeChengbian(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'liubei_sp_chengbian')) return false
    if (general.hand.length === 0) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'liubei_sp_chengbian',
            skillName: '乘变',
            description: '摸一张牌并与一名角色延时拼点，然后视为对其使用一张【决斗】',
            options: [
                { action: 'confirm', label: '发动：摸一张牌，延时拼点并视为对其使用【决斗】' },
                { action: 'decline', label: '不发动' },
            ],
            liubei_sp_chengbian_bonus: liubei_sp_chengbian_bonus(state),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【乘变】`)
    return true
}

/**
 * 赵俨（SP）· 兵机（回合内的用牌序列与追加结算）。
 *
 * 原在 `index.ts` 与它的 `registerSkillHandler` 相邻。
 *
 * 归位方式见 docs/archive/log/2026-12-09-index-wiring.md §17。
 */
import { suitSymbol } from '../card-utils'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { SkillHandler, registerSkillHandler } from '../skill-registry'
import { currentPhaseKey, indexOfGeneral } from './base'
import { virtualSlashTargetIndices } from './card-play'
import { ResponseType, TurnPhase } from 'sgsoffline-shared'

/** 秉纪（赵俨-竞）：出牌阶段每种花色限一次，同花色手牌视为对一名其他角色使用【桃】或不计入次数限制的【杀】 */
export const bingjiHandler: SkillHandler = (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '出牌阶段才能发动【秉纪】' }
    }
    if (general.hand.length === 0) return { error: '没有手牌' }
    const suit = general.hand[0].suit
    if (general.hand.some(c => String(c.suit) !== String(suit))) return { error: '手牌花色不全相同' }
    const phaseKey = currentPhaseKey(state)
    if (general.bingjiPhaseKey !== phaseKey) {
        general.bingjiPhaseKey = phaseKey
        general.bingjiSuits = []
    }
    if ((general.bingjiSuits ?? []).some(s => String(s) === String(suit))) {
        return { error: `本阶段已发动过${suitSymbol(suit)}花色的【秉纪】` }
    }
    const selfIdx = indexOfGeneral(state, general)
    const peachTargets = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hp < g.maxHp)
        .map(({ i }) => i)
    const slashTargets = virtualSlashTargetIndices(state, general)
        .filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
    const options: { action: string; label: string }[] = []
    if (peachTargets.length > 0) options.push({ action: 'peach', label: '视为使用【桃】' })
    if (slashTargets.length > 0) options.push({ action: 'slash', label: '视为使用【杀】（不计入次数限制）' })
    if (options.length === 0) return { error: '没有可选择的目标' }
    general.bingjiSuits = [...(general.bingjiSuits ?? []), suit]
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), ...general.hand.map(c => c.id)])]
    addLog(state, `【${getGeneralName(general)}】发动【秉纪】，展示所有手牌（${suitSymbol(suit)}）`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'zhaoyan_sp_bingji_choose',
            skillName: '秉纪',
            description: `展示的手牌均为${suitSymbol(suit)}：视为使用【桃】或【杀】`,
            options,
            zhaoyan_sp_bingji_suit: suit,
            // 两项各自的目标清单：界面据此判断“已点选的目标”能点哪一项
            zhaoyan_sp_bingji_peachTargets: peachTargets,
            zhaoyan_sp_bingji_slashTargets: slashTargets,
        },
    })
}

registerSkillHandler('zhaoyan_sp_bingji', bingjiHandler)

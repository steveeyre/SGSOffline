/**
 * 蒋干 · 导书（把对方的牌送入弃牌堆并令其摸牌）。
 *
 * 原在 `index.ts` 与它的 `registerSkillHandler` 相邻。
 *
 * 归位方式见 docs/archive/log/2026-12-09-index-wiring.md §17。
 */
import { SkillHandler, registerSkillHandler } from '../skill-registry'
import { currentPhaseKey, indexOfGeneral } from './base'
import { CardSuit, ResponseType } from 'sgsoffline-shared'

/** 盗书（蒋干）：选择一种花色，获得其他角色的一张手牌 */
export const daoshuHandler: SkillHandler = (state, general, data) => {
    const phaseKey = currentPhaseKey(state)
    if (general.jianggan_daoshu_phaseKey === phaseKey) return { error: '本阶段已发动过【盗书】' }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有可获得手牌的其他角色' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'jianggan_daoshu_suit',
            skillName: '盗书',
            description: '选择一种花色，然后获得其他角色的一张手牌',
            options: [
                { action: String(CardSuit.SPADE), label: '♠ 黑桃' },
                { action: String(CardSuit.HEART), label: '♥ 红桃' },
                { action: String(CardSuit.CLUB), label: '♣ 梅花' },
                { action: String(CardSuit.DIAMOND), label: '♦ 方块' },
            ],
            jianggan_daoshu_candidates: candidates,
            jianggan_daoshu_phaseKey: phaseKey,
        },
    })
}

registerSkillHandler('jianggan_daoshu', daoshuHandler)

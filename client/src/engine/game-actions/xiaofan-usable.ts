/** 嚣翻：牌堆底的某张牌能否使用（可选项判定，与 legal-actions 同口径）。 */
import {
    BasicCardName,
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { isCardUsableAsAttack, slashTargetsInRange } from './card-play-tail'
import { slashIgnoresQuota, slashQuota, wineUsableThisTurn } from './base'
import { borrowHolderCandidates, virtualTrickTargetCandidates } from './skill-candidates'
import { AOE_VIRTUAL_TRICKS } from './respond-tail'

export function xiaofanCardUsable(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.ATTACK || isCardUsableAsAttack(general, card)) {
            const candidates = slashTargetsInRange(state, general)
            if (candidates.length === 0) return false
            // 次数额度：额度用完时这张【杀】用不出去，不能出现在可选项里——否则 AI 选了被拒、
            // 嚣翻重新发起、同一张牌无限重试（seed 2970 跑满 30s 超时）
            const targets = candidates.map(i => state.generals[i])
            return slashIgnoresQuota(state, general, card, targets)
                || state.attackUsedThisTurn < slashQuota(state, general)
        }
        if (card.name === BasicCardName.PEACH) {
            return general.hp < general.maxHp && !general.noRecoverUntilKill
        }
        if (card.name === BasicCardName.WINE) {
            return wineUsableThisTurn(state, general, card)
        }
        return false
    }
    if (card.category === CardCategory.EQUIPMENT) return !!card.equipSlot
    if (card.category !== CardCategory.TRICK) return false
    const name = card.name as TrickCardName
    if (name === TrickCardName.NEGATE) return false
    if (card.trickType === TrickType.DELAYED) {
        return state.generals.some(t => t.alive && t !== general && !t.abolishedJudgeZone
            && !t.judgeZone.some(c => c.name === card.name))
    }
    if (name === TrickCardName.DRAW_TWO) return true
    if (name === TrickCardName.BORROW_SWORD) return borrowHolderCandidates(state, general, false).length > 0
    if (AOE_VIRTUAL_TRICKS.includes(name)) return true
    return virtualTrickTargetCandidates(state, general, name, false).length > 0
}

/**
 * 趫猛（SP公孙瓒）：下一次使用牌须满足「剩余项」的合法性判据。
 *
 * 放在谓词文件里（只依赖 base / card-utils），避免 legal-actions 直接认识技能包。
 * 剩余项：basic（基本牌）/ black（黑色牌）/ damage（伤害牌）/ revealed（明置牌）。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { CardCategory } from 'sgsoffline-shared'
import { isBlackCard } from '../card-utils'
import { isSlashLikeCard } from '../game-state'
import { hasSkill } from './base'

const QIAOMENG = 'gongsunzan_sp_qiaomeng'
const DAMAGE_TRICK_NAMES = ['duel', 'barbarians', 'arrows', 'fire_attack']

function satisfies(state: GameState, general: GeneralInstance, item: string, card: Card): boolean {
    if (item === 'basic') return card.category === CardCategory.BASIC
    if (item === 'black') return isBlackCard(card)
    if (item === 'damage') {
        return isSlashLikeCard(card)
            || (card.category === CardCategory.TRICK && DAMAGE_TRICK_NAMES.includes(String(card.name)))
    }
    if (item === 'revealed') return (general.qiaomengRevealedIds ?? []).includes(card.id)
    void state
    return true
}

/** 返回封锁原因表示此刻不能用；返回 undefined 表示放行 */
export function qiaomengBlocksCard(state: GameState, general: GeneralInstance, card: Card): string | undefined {
    if (!hasSkill(general, QIAOMENG)) return undefined
    if (general.qiaomengTurn !== state.turnSerial) return undefined
    return qiaomengBlockReason(state, general, card)
}

/** 纯判定：按当前 qiaomengRemaining 校验这张牌是否满足所有剩余项 */
export function qiaomengBlockReason(state: GameState, general: GeneralInstance, card: Card): string | undefined {
    const remaining = general.qiaomengRemaining
    if (!remaining || remaining.length === 0) return undefined
    const failed = remaining.filter(item => !satisfies(state, general, item, card))
    if (failed.length === 0) return undefined
    const label = (item: string) => item === 'basic' ? '基本牌'
        : item === 'black' ? '黑色牌'
            : item === 'damage' ? '伤害牌' : '已明置的牌'
    return `【趫猛】：下次使用的牌须满足剩余项（${failed.map(label).join('、')}）`
}
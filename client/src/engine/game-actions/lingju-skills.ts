/**
 * 灵雎 · 竭缘（伤害侧实现）。
 *
 * 竭缘：当你造成或受到伤害时，你可以弃置一张黑色/红色牌令此伤害 +1/-1，或获得牌堆中的
 * 黑色/红色牌；背水后删除一个时机、数值翻倍。
 *
 * 原为 `damage.ts` 中段的内联块（`jieyuanOptions` / `isJieyuanCard` 两个 helper 也一并搬来），
 * 位置在「恪守之后、武烈之前」。造成侧先询问、受到侧后询问；任一方向发出询问即中断结算。
 */
import { CardSuit, ResponseType, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamagePreventHook } from './damage-prevent-hooks'

registerDamagePreventHook('jieyuan', 10, (ctx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (opts?.skipJieyuan) return false
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive) return false

    const owners: { owner: GeneralInstance; slot: 'atk' | 'def'; other: GeneralInstance }[] = []
    if (hasSkill(attacker, 'lingju_jieyuan')) owners.push({ owner: attacker, slot: 'atk', other: target })
    if (hasSkill(target, 'lingju_jieyuan')) owners.push({ owner: target, slot: 'def', other: attacker })
    for (const { owner, slot, other } of owners) {
        const options = jieyuanOptions(state, owner, slot)
        if (options.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: slot === 'atk' ? 'lingju_jieyuan_atk' : 'lingju_jieyuan_def',
                skillName: '竭缘',
                description: `对【${getGeneralName(other)}】的${amount}点伤害，选择一项`,
                options,
                lingju_jieyuan_attackerIndex: indexOfGeneral(state, attacker),
                lingju_jieyuan_targetIndex: indexOfGeneral(state, target),
                lingju_jieyuan_amount: amount, lingju_jieyuan_cardId: damageCardId,
                lingju_jieyuan_resumeOpts: resume() as Record<string, unknown>,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【竭缘】`)
        return true
    }
    return false
})

/** 竭缘可取（弃）的牌：造成伤害取黑色，受到伤害取红色 */
function isJieyuanCard(card: Card, slot: 'atk' | 'def'): boolean {
    return slot === 'atk'
        ? card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
        : card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/**
 * 竭缘选项：背水前造成 / 受到伤害都能选，背水后只留一个时机且数值翻倍（摸两张、伤害±2）。
 * 返回空数组表示该时机已因背水删除。
 */
function jieyuanOptions(
    state: GameState,
    general: GeneralInstance,
    slot: 'atk' | 'def',
): { action: string; label: string }[] {
    if (general.jieyuanMode && general.jieyuanMode !== slot) return []
    const doubled = !!general.jieyuanMode
    const color = slot === 'atk' ? '黑色' : '红色'
    const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = []
    // 付不出的项（牌堆没有对应颜色的牌 / 手里没有该颜色牌）仍列出来、只置灰
    if (state.deck.some(c => isJieyuanCard(c, slot))) {
        options.push({ action: 'gain', label: `获得牌堆中${doubled ? '两' : '一'}张${color}牌` })
    } else {
        options.push({
            action: 'gain',
            label: `获得牌堆中${doubled ? '两' : '一'}张${color}牌`,
            disabled: true,
            disabledReason: `牌堆里没有${color}牌`,
        })
    }
    if (general.hand.some(c => isJieyuanCard(c, slot))) {
        options.push({
            action: 'discard',
            label: `弃置一张${color}牌，令此伤害${slot === 'atk' ? '+' : '-'}${doubled ? 2 : 1}`,
        })
    } else {
        options.push({
            action: 'discard',
            label: `弃置一张${color}牌，令此伤害${slot === 'atk' ? '+' : '-'}${doubled ? 2 : 1}`,
            disabled: true,
            disabledReason: `你没有${color}牌，无法支付`,
        })
    }
    if (!general.jieyuanMode) {
        options.push({
            action: 'beishui',
            label: `背水：删除${slot === 'atk' ? '受到伤害' : '造成伤害'}时的效果，令竭缘改为数值翻倍`,
        })
    }
    // 一项都点得动时才发询问；全置灰等于只给「不发动」，不如不问
    if (!options.some(o => !o.disabled)) return []
    options.push({ action: 'decline', label: '不发动' })
    return options
}

/**
 * 屈晃 · 泥首（伤害与弃牌侧实现）。
 *
 * 泥首：当你装备区的牌进入弃牌堆后，你可以将此牌当【闪电】使用，或与手牌数最少的一名角色交换手牌。
 *
 * 原为 `damage.ts` 的整函数 `triggerNishou`：它自带技能判定与去重，被多处弃牌路径直接调用。
 * 现在核心只留同名出口，本文件在模块求值时用 `initNishouHook` 注册实现。
 * 同一回合内是否已交换过手牌，仍靠 `nishouSwapPhase`（回合阶段键）判定，语义不变。
 */
import { CardCategory, ResponseType, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { currentPhaseKey, hasSkill } from './base'
import { initNishouHook } from './damage'

initNishouHook((state: GameState, owner: GeneralInstance, card: Card) => {
    if (!owner.alive || !hasSkill(owner, 'quhuang_nishou')) return
    if (card.category !== CardCategory.EQUIPMENT) return
    if (!state.discard.includes(card)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'quhuang_nishou')) return
    const swapUsed = owner.nishouSwapPhase !== undefined && owner.nishouSwapPhase === currentPhaseKey(state)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'quhuang_nishou',
            skillName: '泥首',
            description: `【${cardFullName(card)}】进入弃牌堆，选择一项`,
            options: [
                { action: 'lightning', label: '将此牌当【闪电】使用' },
                ...(swapUsed ? [] : [{ action: 'swap', label: '与手牌数最少的角色交换手牌' }]),
            ],
            quhuang_nishou_cardId: card.id,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【泥首】处理${cardFullName(card)}`)
})

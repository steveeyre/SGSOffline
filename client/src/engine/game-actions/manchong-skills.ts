/**
 * 满宠 · 御策（受到伤害后展示一张手牌，令来源弃一张不同类别的牌，否则令其回复 1 点体力）。
 *
 * 原内联在 `damage.ts` 的 `afterDamageCard` 之后、抚蛮之后；两者共享 `afterDamageCardPost`
 * 锚点，order 10 / 20 复原原书写顺序。询问压到队首（`unshift`），与原实现一致。
 */
import { ResponseType } from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardCategoryLabel, cardKeepValue, hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageCardPost', 20, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !target.alive || !attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(target, 'manchong_yuce') || target.hand.length === 0) return
    const yuceShown = [...target.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
    const ownerIdx = state.generals.indexOf(target)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'manchong_yuce',
            skillName: '御策',
            description: `展示${cardFullName(yuceShown)}，令【${getGeneralName(attacker)}】弃置一张${cardCategoryLabel(yuceShown.category)}以外的牌，或令你回复1点体力`,
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            manchong_yuce_ownerIndex: ownerIdx,
            manchong_yuce_attackerIndex: state.generals.indexOf(attacker),
            manchong_yuce_category: yuceShown.category,
            manchong_yuce_stage: 'owner',
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【御策】`)
})

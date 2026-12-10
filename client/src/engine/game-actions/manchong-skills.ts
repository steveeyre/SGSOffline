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
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'manchong_yuce',
            skillName: '御策',
            description: `弃置一张${cardCategoryLabel(yuceShown.category)}以外的牌，或令【${getGeneralName(target)}】回复1点体力`,
            options: [
                { action: 'discard', label: '弃置一张不同类别的牌' },
                { action: 'heal', label: `令【${getGeneralName(target)}】回复1点体力` },
            ],
            manchong_yuce_ownerIndex: state.generals.indexOf(target),
            manchong_yuce_category: yuceShown.category,
        },
    })
    addLog(state, `【${getGeneralName(target)}】发动【御策】，展示${cardFullName(yuceShown)}`)
})

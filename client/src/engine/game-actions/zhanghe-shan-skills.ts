/**
 * 闪张郃 · 先著（此【杀】造成伤害后，可使用本次为此【杀】弃置的牌）。
 *
 * 原内联在 `damage.ts` 的「存活且未濒死」段里，紧接 分敌（闪朱儁）之后。
 * 这一块本身没有 `hasSkill` 判定：是否可发动由 `xianzhuSlashId` / `xianzhuDiscardCardId`
 * 两个标记决定（标记在牌的使用阶段写入），这里只按标记入队询问。
 * 它与 利驭、奸雄 共享锚点 `afterDamageAliveCard`，order 10 / 20 / 30 复原原书写顺序。
 */
import { ResponseType } from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveCard', 10, ({ state, attacker, target, damageCardId }) => {
    if (!attacker || !attacker.alive || !damageCardId) return
    if (attacker.xianzhuSlashId !== damageCardId) return
    if (!attacker.xianzhuDiscardCardId) return
    const xzCardId = attacker.xianzhuDiscardCardId
    attacker.xianzhuSlashId = undefined
    attacker.xianzhuDiscardCardId = undefined
    const xzCard = state.discard.find(c => c.id === xzCardId)
    if (!xzCard) return
    // 此【杀】造成伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'zhanghe_shan_xianzhu_use',
            skillName: '先著',
            description: `是否使用本次弃置的${cardFullName(xzCard)}（对${getGeneralName(target)}）`,
            zhanghe_shan_xianzhu_use_cardId: xzCard.id,
            targetIndex: state.generals.indexOf(target),
        },
    })
})

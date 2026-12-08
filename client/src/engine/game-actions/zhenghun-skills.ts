/**
 * 郑浑 · 辟田（受到伤害后手牌上限 +1，累计）。
 *
 * 原内联在 `damage.ts` 里，前面隔着 评荐（许劭）与 死志（SP貂蝉）两个仍在 damage 的
 * 模块级 helper、后面隔着 酒诗（界曹植），所以单独挂 `afterDamagePitian` 锚点，
 * 调用点仍在原位置，顺序不变。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamagePitian', 10, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive || !hasSkill(target, 'zhenghun_pitian')) return
    target.pitianBonus = (target.pitianBonus ?? 0) + 1
    addLog(state, `【${getGeneralName(target)}】【辟田】手牌上限+1（累计+${target.pitianBonus}）`)
})

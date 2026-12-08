/**
 * 陈宫 · 智迟（锁定技：回合外受到伤害后，本回合【杀】和普通锦囊牌对其无效）。
 *
 * 原在 `damage.ts` 的受伤后段落里内联。两个要点保持原样：
 *   - 濒死时仍应置位（结算顺序：伤害 → 濒死 → 智迟仍生效），所以只要求「存活」而不要求「体力 > 0」；
 *   - 只在「不是自己回合」时置位（`activeGeneralIndex` 既非自己、也不为 -1）。
 * 挂 `afterDamageSettled` order 70。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageSettled', 70, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive || state.activeGeneralIndex < 0) return
    if (!hasSkill(target, 'chengong_zhichi')) return
    if (state.activeGeneralIndex === state.generals.indexOf(target)) return
    target.zhichiImmuneTurn = state.activeGeneralIndex
    addLog(state, `【${getGeneralName(target)}】发动【智迟】，本回合【杀】和普通锦囊牌对其无效`)
})

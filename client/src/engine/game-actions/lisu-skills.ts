/**
 * 李肃 · 利熏①（锁定技：受到伤害时，防止此伤害并获得伤害值数个「珠」）。
 *
 * 原为 `damage.ts` `dealDamage` 里的内联块，位置在「阴锋」之后、「制蛮」之前。
 * 搬走后由 `damage-prevent-hooks.ts` 的 `lixun` stage 在原位置接回。
 * 利熏②（回合结束时按「珠」结算，见 `judge.ts` / `index.ts`）不在核心，未动。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'

registerDamagePreventHook('lixun', 10, (ctx: DamagePreventCtx) => {
    const { state, target, amount, staticDone } = ctx
    if (amount <= 0 || !hasSkill(target, 'lisu_lixun') || staticDone.has('lixun')) return false
    staticDone.add('lixun')
    target.pearlMarks = (target.pearlMarks ?? 0) + amount
    addLog(state, `【${getGeneralName(target)}】发动【利熏】，防止${amount}点伤害并获得${amount}个“珠”（共${target.pearlMarks}个）`)
    return true
})

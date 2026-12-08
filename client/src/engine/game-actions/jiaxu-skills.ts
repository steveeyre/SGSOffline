/**
 * 贾诩 · 完杀（锁定技，你的回合内，除你以外，不处于濒死状态的角色不能使用【桃】）。
 *
 * 原在 `dying.ts` enterDyingState 里内联：算出 `wanshaOwner` 供询问顺序过滤。
 * 现在改为 `dyingWansha` 解析器 order 10——命中即短路，拥有普通【完杀】时不消耗“忍”。
 *
 * 另含界贾诩 · 帷幕②（你的回合内受到伤害时，防止此伤害并摸伤害值两倍的牌），
 * 原本内联在 `damage.ts` 的「别君之后、护甲抵扣之前」，搬来后挂在 `weimu` stage。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { drawForGeneral } from './damage'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'
import { registerDyingWanshaResolver } from './dying-hooks'

registerDyingWanshaResolver(10, (_state, _dying, active) => {
    if (!active || !active.alive) return null
    if (!hasSkill(active, 'jiaxu_wansha')) return null
    return active
})

/**
 * 帷幕②（界贾诩）：只在自己的回合内生效。用界版技能 id 判定形态——
 * 奇技授予的【帷幕】同样生效，普通贾诩不会误触发。
 */
registerDamagePreventHook('weimu', 10, (ctx: DamagePreventCtx) => {
    const { state, target, amount, opts } = ctx
    if (amount <= 0 || opts?.skipWeimu) return false
    if (!hasSkill(target, 'jiaxu_jie_weimu')) return false
    if (state.activeGeneralIndex !== state.generals.indexOf(target)) return false
    const wmCards = drawForGeneral(state, target, amount * 2)
    target.hand.push(...wmCards)
    addLog(state, `【${getGeneralName(target)}】发动【帷幕】，防止此伤害并摸${wmCards.length}张牌`)
    return true
})


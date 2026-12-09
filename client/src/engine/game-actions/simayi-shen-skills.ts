/**
 * 神司马懿 · 忍戒（伤害侧实现）。
 *
 * 忍戒：锁定技，受到伤害后获得 X 枚“忍”（X 为伤害值）；弃牌阶段弃置手牌后另有一份触发，
 * 分别在 `damage.ts` 的 `afterDamage` 锚点与弃牌流程里。这里只接管伤害侧。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { hasSkill, indexOfGeneral, renjieMarksOf, spendRenjie } from './base'
import { askChooseTarget } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook, registerDyingWanshaResolver } from './dying-hooks'

registerDamageAftershock('afterDamage', 20, ({ state, target, amount }) => {
    if (amount <= 0 || !hasSkill(target, 'simayi_shen_renjie')) return
    target.renjieMarks = renjieMarksOf(target) + amount
    addLog(state, `【${getGeneralName(target)}】【忍戒】获得${amount}枚“忍”（共${target.renjieMarks}枚）`)
})

/** 连破：本回合杀死过角色，回合结束时获得额外回合。原在 `dying.ts` handleDeath 记账后内联。 */
registerDeathRecordedHook(10, (state, _dead, killer) => {
    if (!killer || !hasSkill(killer, 'simayi_shen_lianpo')) return
    killer.lianpoKillTurn = state.turnSerial
})

/**
 * 极略·放逐（神司马懿）：受到伤害后，可移去 1 枚“忍”，
 * 令一名其他角色摸 X 张牌（X 为你已损失的体力值）并翻面。
 *
 * 原为 `damage.ts` 的 `maybeJilueFangzhu`，位置在 `afterDamageAliveCard`（先著/利驭/奸雄/潜龙）
 * 之后、评鉴之前，故登记为同一锚点的 order 50。
 */
registerDamageAftershock('afterDamageAliveCard', 50, ({ state, target }) => {
    if (!hasSkill(target, 'simayi_shen_fangzhu')) return
    if (renjieMarksOf(target) <= 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'simayi_shen_fangzhu')) return

    const selfIdx = indexOfGeneral(state, target)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return

    // 放逐只在「受到伤害后」结算，此时已损失体力至少为 1；max(1) 明示本次结算不会摸 0 张
    const lost = Math.max(1, target.maxHp - target.hp)
    askChooseTarget(state, target, 'simayi_shen_fangzhu', '极略·放逐',
        `移去1枚“忍”，令一名其他角色摸${lost}张牌并翻面`, candidates, { simayi_shen_fangzhu_drawCount: lost })
})

/**
 * 极略·完杀：本回合封锁【桃】，发动一次移去 1 枚“忍”。
 * 原在 `dying.ts` enterDyingState 里与普通【完杀】共用一段 `||` 短路；这里 order 20 排在贾诩之后。
 */
registerDyingWanshaResolver(20, (state, _dying, active) => {
    if (!active || !active.alive) return null
    if (!hasSkill(active, 'simayi_shen_wansha')) return null
    if (renjieMarksOf(active) <= 0) return null
    spendRenjie(state, active)
    return active
})

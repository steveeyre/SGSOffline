/**
 * 神司马懿 · 忍戒（伤害侧实现）。
 *
 * 忍戒：锁定技，受到伤害后获得 X 枚“忍”（X 为伤害值）；弃牌阶段弃置手牌后另有一份触发，
 * 分别在 `damage.ts` 的 `afterDamage` 锚点与弃牌流程里。这里只接管伤害侧。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral, renjieMarksOf } from './base'
import { askChooseTarget } from './damage'
import {
    applyFangzhuDiscardIds, applyFangzhuDrawFlip, fangzhuDiscardPlayable,
    pushFangzhuDiscardPick, resolveFangzhuDiscardPick,
} from './fangzhu'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook } from './dying-hooks'
import { flipGeneral } from './respond-tail'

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
        `移去1枚“忍”，令一名其他角色摸${lost}张牌并翻面`, candidates, { simayi_shen_fangzhu_drawCount: lost }, true)
})

/**
 * 极略·完杀（神司马懿）：当一名未处于濒死状态的角色于你的回合内使用【桃】时，你可以取消之。
 *
 * 旧实现走 `registerDyingWanshaResolver`：进濒死就自动移去 1 枚“忍”并封锁【桃】，
 * 既没有让本人决定是否发动，也没有明确的发动时机。新版本改为在求桃询问里插入
 * 「是否取消这张【桃】」的确认（见 `respond-confirm.ts` 的 `maybeSimayiWanshaCancel`），
 * 不消耗“忍”，也不再生效「濒死期间非锁定技失效」。
 */

/**
 * 极略·放逐的第二段：被选中的角色自己二选一（与界曹丕【放逐】同一套结算）。
 *
 * 选项在入队时已按手牌数裁过（牌不够 X 不给「弃置」），这里只按 action 落地，
 * 并且对「已经不可执行」的 action 退回到摸牌——AI 或旧存档带着 discard 进来也不会空转。
 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'simayi_shen_fangzhu', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'simayi_shen_fangzhu')
    if (ctx.simayi_shen_fangzhu_stage !== 'choice') return
    state.pendingResponseQueue.shift()
    const lost = Math.max(0, ctx.simayi_shen_fangzhu_lost ?? 0)
    const ownerIdx = ctx.simayi_shen_fangzhu_ownerIndex ?? -1
    const owner = state.generals[ownerIdx]
    if (String(data.action) === 'discard' && fangzhuDiscardPlayable(general, lost)) {
        // 弃哪 X 张由被放逐者自己点（原先是引擎自动代选）
        if (lost > 0) {
            pushFangzhuDiscardPick(state, general, lost, 'simayi_shen_fangzhu', '极略·放逐')
            return
        }
        applyFangzhuDiscardIds(state, general, [])
        return
    }
    applyFangzhuDrawFlip(state, general, lost, flipGeneral,
        owner ? getGeneralName(owner) : undefined)
}) as ResponseHandler)

// 极略·放逐 选项②「弃X张牌」：同样交给被放逐者自选
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'simayi_shen_fangzhu_discard', ((
    state, general, pending, data,
) => resolveFangzhuDiscardPick(state, general, pending, data)) as ResponseHandler)

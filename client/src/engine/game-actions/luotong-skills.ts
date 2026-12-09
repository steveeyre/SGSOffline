/**
 * 骆统 · 进谏（造成伤害时 +1 / 受到伤害时 −1，然后本回合下一次反向修正）。
 *
 * 原为 `damage.ts` `dealDamage` 里紧跟 `resumeOpts` 的一段内联：两半都要「先询问、确认后才改伤害」，
 * 确认后还要从 `luotong_jinjian_opts` 恢复结算，所以它不是纯追加 / 纯防止，而是「可能中断、可能改值」的第三种形状。
 *
 * 搬来后挂在 `damage-pre-hooks.ts` 的 `jinjian` stage：
 * 返回 `true` = 已 push 询问，本次伤害中断（等价于原来的 `return`）；
 * 不中断时钩子直接改 `ctx.amount.value`（上次留下的反向修正在这里落地）。
 *
 * 响应处理（`luotong_jinjian_atk` / `luotong_jinjian_def` 的确认）本来就在 `index.ts`，未动。
 */
import { type GameState, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'
import { dealDamage, drawForGeneral, initRenzhengHook } from './damage'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerDamagePreHook, type DamagePreCtx } from './damage-pre-hooks'

registerDamagePreHook('jinjian', 10, (ctx: DamagePreCtx) => {
    const { state, attacker, target, amount, damageCardId, staticDone, resume } = ctx
    if (amount.value <= 0) return false
    const jinjianTurn = state.turnSerial ?? 0
    if (attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'luotong_jinjian') && !staticDone.has('jinjian_atk')) {
        if (attacker.jinjianPenalty === 'atk' && attacker.jinjianTurn === jinjianTurn) {
            attacker.jinjianPenalty = undefined
            amount.value = Math.max(1, amount.value - 1)
            staticDone.add('jinjian_atk')
            addLog(state, `【${getGeneralName(attacker)}】【进谏】上次已加伤，此次伤害-1`)
        } else {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, attacker),
                context: {
                    skillId: 'luotong_jinjian_atk', skillName: '进谏',
                    description: `令此伤害+1（本回合下次造成伤害时-1）`,
                    luotong_jinjian_attackerIndex: indexOfGeneral(state, attacker),
                    luotong_jinjian_targetIndex: indexOfGeneral(state, target),
                    luotong_jinjian_amount: amount.value,
                    luotong_jinjian_cardId: damageCardId,
                    luotong_jinjian_opts: resume(),
                },
            })
            return true
        }
    }
    if (target.alive && hasSkill(target, 'luotong_jinjian') && !staticDone.has('jinjian_def')) {
        if (target.jinjianPenalty === 'def' && target.jinjianTurn === jinjianTurn) {
            target.jinjianPenalty = undefined
            amount.value += 1
            staticDone.add('jinjian_def')
            addLog(state, `【${getGeneralName(target)}】【进谏】上次已减伤，此次伤害+1`)
        } else if (amount.value > 1) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, target),
                context: {
                    skillId: 'luotong_jinjian_def', skillName: '进谏',
                    description: `令此伤害-1（本回合下次受到伤害时+1）`,
                    luotong_jinjian_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
                    luotong_jinjian_targetIndex: indexOfGeneral(state, target),
                    luotong_jinjian_amount: amount.value,
                    luotong_jinjian_cardId: damageCardId,
                    luotong_jinjian_opts: resume(),
                },
            })
            return true
        }
    }
    return false
})

// ────────────────────────────────────────────────────────────
// 仁政（骆统）：一次伤害被减少或防止后摸两张牌
//   原为 `damage.ts` 的整函数 `notifyRenzhengOnce`，被扣血中段两处调（吸收/防止与减伤）。
//   核心现在只留同名出口，本包在模块求值时用 `initRenzhengHook` 注册实现。
// ────────────────────────────────────────────────────────────
initRenzhengHook((state: GameState, done: Set<string>) => {
    if (done.has('renzheng')) return
    done.add('renzheng')
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'luotong_renzheng'))
    if (!owner) return
    const drawn = drawForGeneral(state, owner, 2)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【仁政】此次伤害被减少或防止，摸${drawn.length}张牌`)
})

// ────────────────────────────────────────────────────────────
// 进谏的确认/放弃：带标记继续原伤害结算，避免静态修正重跑
//   原在 `index.ts` 与两条 `registerSkillResponse` 写在一起；搬来后注册随包走。
// ────────────────────────────────────────────────────────────
/** 进谏（骆统）：确认/放弃后带标记继续原伤害结算，避免静态修正重跑 */
function resumeLuotongJinjian(
    state: GameState,
    ctx: Record<string, unknown>,
    side: 'atk' | 'def',
    activate: boolean,
): void {
    const ljAttacker = state.generals[ctx.luotong_jinjian_attackerIndex as number ?? -1]
    const ljTarget = state.generals[(ctx.luotong_jinjian_targetIndex as number) ?? -1]
    if (!ljTarget?.alive) return
    const ljAmount = Math.max(1, Number(ctx.luotong_jinjian_amount ?? 1))
    const ljOpts = { ...((ctx.luotong_jinjian_opts as Record<string, unknown> | undefined) ?? {}) }
    const ljApplied = new Set((ljOpts.staticApplied as string[] | undefined) ?? [])
    ljApplied.add(side === 'atk' ? 'jinjian_atk' : 'jinjian_def')
    if (activate && side === 'atk' && ljAttacker?.alive) {
        ljAttacker.jinjianPenalty = 'atk'
        ljAttacker.jinjianTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(ljAttacker)}】【进谏】此伤害+1，本回合下次造成伤害时-1`)
        dealDamage(state, ljAttacker, ljTarget, ljAmount + 1, ctx.luotong_jinjian_cardId as string | undefined,
            { ...ljOpts, staticApplied: [...ljApplied] })
        return
    }
    if (activate && side === 'def') {
        ljTarget.jinjianPenalty = 'def'
        ljTarget.jinjianTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(ljTarget)}】【进谏】此伤害-1，本回合下次受到伤害时+1`)
        dealDamage(state, ljAttacker?.alive ? ljAttacker : null, ljTarget, Math.max(1, ljAmount - 1),
            ctx.luotong_jinjian_cardId as string | undefined, { ...ljOpts, staticApplied: [...ljApplied] })
        return
    }
    dealDamage(state, ljAttacker?.alive ? ljAttacker : null, ljTarget, ljAmount,
        ctx.luotong_jinjian_cardId as string | undefined, { ...ljOpts, staticApplied: [...ljApplied] })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luotong_jinjian_atk', ((state, _general, pending, data) => {
    const ljCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    resumeLuotongJinjian(state, ljCtx, 'atk', String(data.action ?? '') !== 'decline')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luotong_jinjian_def', ((state, _general, pending, data) => {
    const ljCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    resumeLuotongJinjian(state, ljCtx, 'def', String(data.action ?? '') !== 'decline')
}) as ResponseHandler)

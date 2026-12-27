/**
 * 闪刘备：积善 / 振鞘。
 *
 * 积善①——每名角色的回合限一次：其他角色受到伤害时，可以失去 1 点体力并防止此伤害，
 *   然后你与其各摸一张牌。走 `registerDamageInterceptHook`（返回 true 接管本次伤害），
 *   确认后由本文件把被接管的伤害作废（`dealDamage` 已被拦住，不需要再补结算），
 *   并把「因积善被救过的人」记进 `jishanSaved`（献馘式记账，供②使用）。
 * 积善②——每名角色的回合限一次：你造成伤害后，可在体力值最少的角色中选一名
 *   因积善被救过的人，令其回复 1 点体力。
 *
 * 振鞘①——攻击范围 +1：在 `getAttackRange` 里读 `liubei_shan_zhenqiao` 直接加 1。
 * 振鞘②——使用【杀】指定目标后，若武器栏中没有牌，此【杀】对同一目标的结算执行两次：
 *   指定目标时在牌上记 `zhenqiaoRepeat`，`noteSlashTargetResolved` 收尾时再用
 *   `useVirtualSlash(noRange,noLimit)` 打一刀（第二刀要再出【闪】）。
 */
import {
    BasicCardName, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { indexOfGeneral, hasSkill } from './base'
import { askChooseTarget, dealDamage, drawForGeneral, loseHp } from './damage';
import { registerDamageInterceptHook } from './damage-hook-registry';
import { registerDamageAftershock } from './damage-aftershock'
import { recoverHp } from './base'
import { engineDeps } from './generals-shared'

export const JISHAN = 'liubei_shan_jishan'
export const ZHENQIAO = 'liubei_shan_zhenqiao'

/** 积善①：每名角色的回合限一次，替别人挨这一下 */
export function maybeJishanIntercept(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId?: string,
    resumeOpts?: Record<string, unknown>,
): boolean {
    if (amount <= 0 || !target.alive) return false
    if (attacker === target) return false
    const savior = state.generals.find((g) =>
        g.alive && g !== target && hasSkill(g, JISHAN) && g.jishanTurn !== state.turnSerial
        && g.hp > 1)
    if (!savior) return false
    savior.jishanTurn = state.turnSerial
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, savior),
        context: {
            skillId: JISHAN,
            skillName: '积善',
            description: `失去 1 点体力防止【${getGeneralName(target)}】受到的 ${amount} 点伤害，然后你与其各摸一张牌`,
            options: [
                { action: 'confirm', label: '发动：失去 1 点体力，防止此伤害' },
                { action: 'decline', label: '不发动' },
            ],
            liubei_shan_jishan_targetIndex: indexOfGeneral(state, target),
            liubei_shan_jishan_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
            liubei_shan_jishan_amount: amount,
            liubei_shan_jishan_cardId: damageCardId,
            liubei_shan_jishan_opts: resumeOpts,
        },
    })
    addLog(state, `【${getGeneralName(savior)}】可发动【积善】替【${getGeneralName(target)}】挡下此伤害`)
    return true
}

registerDamageInterceptHook(({ state, attacker, target, amount, damageCardId, resumeOpts }) =>
    maybeJishanIntercept(state, attacker, target, amount, damageCardId, resumeOpts as Record<string, unknown>))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JISHAN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JISHAN)
    state.pendingResponseQueue.shift()
    const target = state.generals[ctx.liubei_shan_jishan_targetIndex ?? -1]
    const attacker = state.generals[ctx.liubei_shan_jishan_attackerIndex ?? -1] ?? null
    if (data.action !== 'confirm' || !target?.alive || !general.alive) {
        // 放弃：把这次伤害原样结算回去
        if (target?.alive && attacker) {
            dealDamage(state, attacker, target, ctx.liubei_shan_jishan_amount ?? 1,
                ctx.liubei_shan_jishan_cardId,
                { ...(ctx.liubei_shan_jishan_opts as Record<string, unknown> | undefined), skipJishan: true } as any)
        }
        return
    }
    loseHp(state, general, 1)
    const mine = drawForGeneral(state, general, 1)
    general.hand.push(...mine)
    const theirs = drawForGeneral(state, target, 1)
    target.hand.push(...theirs)
    general.jishanSaved = [...(general.jishanSaved ?? []), indexOfGeneral(state, target)]
    addLog(state, `【${getGeneralName(general)}】【积善】失去 1 点体力，防止了【${getGeneralName(target)}】受到的伤害，`
        + `双方各摸${mine.length + theirs.length > 0 ? '一张牌' : '牌（牌堆已空）'}`)
}) as ResponseHandler)

/** 积善②：造成伤害后，让体力最少的「被救过的人」回 1 点 */
export function maybeJishanHeal(state: GameState, source: GeneralInstance): void {
    if (!source.alive || !hasSkill(source, JISHAN)) return
    if (source.jishanHealTurn === state.turnSerial) return
    const saved = [...new Set(source.jishanSaved ?? [])]
        .map((i) => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive && g.hp < g.maxHp)
    if (saved.length === 0) return
    const low = Math.min(...saved.map((g) => g.hp))
    const cands = saved.filter((g) => g.hp === low).map((g) => indexOfGeneral(state, g))
    source.jishanHealTurn = state.turnSerial
    // 造成伤害后的询问要立即结算，不能排在群伤余下目标之后
    askChooseTarget(state, source, `${JISHAN}_heal`, '积善',
        '选择一名因【积善】防止过伤害的角色，令其回复 1 点体力', cands, {}, true)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JISHAN}_heal`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JISHAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    recoverHp(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【积善】令【${getGeneralName(target)}】回复 1 点体力`)
}) as ResponseHandler)

// ── 振鞘②：此【杀】结算两次 ─────────────────────────────────

/** 指定目标后记账：武器栏中没有牌时，这张【杀】要再结算一次 */
export function markZhenqiaoRepeat(state: GameState, card: any, general: GeneralInstance, targetIndex: number): void {
    if (!hasSkill(general, ZHENQIAO)) return
    // 视为使用的【杀】（虚拟牌）不再二次结算：否则振鞘的第二次结算会再触发振鞘，无限递归
    if (card.virtual === true) return
    if (general.equip?.weapon) return
    card.zhenqiaoTargetIndex = targetIndex
    card.zhenqiaoOwnerIndex = indexOfGeneral(state, general)
}

/** 收尾：把这张【杀】对同一目标再结算一次 */
export function maybeZhenqiaoRepeat(state: GameState, card: any): void {
    if (!card || card.zhenqiaoRepeatDone) return
    const owner = state.generals[card.zhenqiaoOwnerIndex as number]
    const idx = card.zhenqiaoTargetIndex as number | undefined
    card.zhenqiaoRepeatDone = true
    if (!owner?.alive || idx === undefined) return
    const target = state.generals[idx]
    if (!target?.alive) return
    const nature = card.name === BasicCardName.FIRE_SLASH ? 'fire'
        : card.name === BasicCardName.THUNDER_SLASH ? 'thunder' : 'normal'
    addLog(state, `【${getGeneralName(owner)}】【振鞘】武器栏中没有牌，此【杀】对【${getGeneralName(target)}】再结算一次`)
    const res = engineDeps().useVirtualSlash(state, owner, idx, {
        noRange: true, noLimit: true, label: '振鞘', nature,
    })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【振鞘】${res.error}`)
}

// 积善②挂在伤害后：造成伤害的人自己发（钩子的 target 是「被打的人」）
registerDamageAftershock('afterDamageAliveAsk', 47, ({ state, attacker }) => {
    if (attacker) maybeJishanHeal(state, attacker)
})

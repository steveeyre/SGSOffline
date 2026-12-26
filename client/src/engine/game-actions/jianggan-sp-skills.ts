/**
 * 技能实现：SP蒋干 · 对辩（延时拼点）。
 *
 * 对辩：每回合首次受到伤害时，可与来源延时拼点并防止此伤害；
 *   然后来源可以令你弃置其一张牌并公开结果——若来源赢，你失去1点体力。
 *   未公开的延时拼点在回合结束时作废（见 ./delayed-pindian 的 expireDelayedPindians）。
 *
 * 由 index.ts 侧效应导入：拦截钩子登记在 dealDamage 上，不能由准备阶段提前拉起。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { dealDamage, loseHp, removeCardFromHandOrEquip } from './damage';
import { registerDamageInterceptHook } from './damage-hook-registry';
import { askPickCard } from './skill-primitives'
import { registerDelayedPindian, revealDelayedPindian } from './delayed-pindian'
import { startDelayedPindian } from './delayed-pindian-start'
import { onDelayedPindianStashed } from './delayed-pindian-hooks'

// ═════════════════════════════════════════════════════════════
// 对辩
// ═════════════════════════════════════════════════════════════

/**
 * 对辩：每回合首次受到伤害时询问；确认则防止此伤害并进入延时拼点。
 * 由 dealDamage 在扣血前调用；返回 true 表示这次伤害已被询问接管。
 */
export function maybeJiangganSpDuibian(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId?: string,
    opts?: Record<string, unknown>,
): boolean {
    if (amount <= 0 || !attacker || attacker === target || !attacker.alive || !target.alive) return false
    if (!hasSkill(target, 'jianggan_sp_duibian')) return false
    if (target.duibianTurn === state.turnSerial) return false
    if (target.hand.length === 0 || attacker.hand.length === 0) return false
    target.duibianTurn = state.turnSerial
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'jianggan_sp_duibian',
            skillName: '对辩',
            description: `与【${getGeneralName(attacker)}】延时拼点并防止此伤害`,
            options: [
                { action: 'confirm', label: '发动：与伤害来源延时拼点，防止此伤害' },
                { action: 'decline', label: '不发动' },
            ],
            jianggan_sp_duibian_attackerIndex: indexOfGeneral(state, attacker),
            jianggan_sp_duibian_targetIndex: indexOfGeneral(state, target),
            jianggan_sp_duibian_amount: amount,
            jianggan_sp_duibian_cardId: damageCardId,
            jianggan_sp_duibian_opts: opts,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【对辩】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_sp_duibian', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_duibian')
    state.pendingResponseQueue.shift()
    const attacker = state.generals[ctx.jianggan_sp_duibian_attackerIndex ?? -1]
    if (data.action !== 'confirm') {
        // 放弃：把这次伤害原样结算回去
        if (attacker?.alive && general.alive) {
            dealDamage(state, attacker, general, ctx.jianggan_sp_duibian_amount ?? 1,
                ctx.jianggan_sp_duibian_cardId,
                { ...(ctx.jianggan_sp_duibian_opts as Record<string, unknown> | undefined), skipDuibian: true } as any)
        }
        return
    }
    if (!attacker?.alive || !general.alive) return
    if (!startDelayedPindian(state, general, attacker, 'jianggan_sp_duibian', '对辩')) return
    addLog(state, `【${getGeneralName(general)}】【对辩】防止了此伤害，与【${getGeneralName(attacker)}】延时拼点`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_sp_duibian_reveal', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_duibian')
    state.pendingResponseQueue.shift()
    const attacker = state.generals[ctx.jianggan_sp_duibian_attackerIndex ?? -1]
    const target = state.generals[ctx.jianggan_sp_duibian_targetIndex ?? -1]
    if (data.action !== 'confirm' || !attacker?.alive || !target?.alive) return
    const pool = [
        ...attacker.hand.map(c => c.id),
        ...Object.values(attacker.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
    ]
    if (pool.length === 0) {
        revealDelayedPindian(state, 'jianggan_sp_duibian', indexOfGeneral(state, attacker))
        return
    }
    // 弃置来源哪张牌由蒋干自己选，不再按价值代选
    askPickCard(state, target, 'jianggan_sp_duibian_pick', '对辩',
        `选择弃置【${getGeneralName(attacker)}】的一张牌并公开拼点结果`, {
            count: 1, mode: 'discard',
            candidateCardIds: pool,
            extra: {
                allowEquip: true, mandatory: true,
                jianggan_sp_duibian_attackerIndex: indexOfGeneral(state, attacker),
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_sp_duibian_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_duibian')
    const attacker = state.generals[ctx.jianggan_sp_duibian_attackerIndex ?? -1]
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张牌' }
    if (!attacker?.alive) { state.pendingResponseQueue.shift(); return }
    const pool = new Set([
        ...attacker.hand.map(c => c.id),
        ...Object.values(attacker.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
    ])
    if (!ids.every(id => pool.has(id))) return { error: '只能选择伤害来源区域里的牌' }
    state.pendingResponseQueue.shift()
    const picked = [...attacker.hand, ...Object.values(attacker.equip).filter((c): c is NonNullable<typeof c> => !!c)]
        .find(c => c.id === ids[0])
    const removed = removeCardFromHandOrEquip(state, attacker, ids[0])
    if (removed && typeof removed === 'object' && 'error' in removed) return
    addLog(state, `【${getGeneralName(general)}】【对辩】弃置【${getGeneralName(attacker)}】的${cardFullName(removed as any)}`)
    void picked
    revealDelayedPindian(state, 'jianggan_sp_duibian', indexOfGeneral(state, attacker))
}) as ResponseHandler)

// 对辩的拼点牌扣置完成后，再问来源是否弃牌并公开结果（必须等两张牌都选完，否则询问会插到选牌前面）
onDelayedPindianStashed((state, entry) => {
    if (entry.skillId !== 'jianggan_sp_duibian') return
    const attacker = state.generals[entry.opponentIndex]
    if (!attacker?.alive) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: entry.opponentIndex,
        context: {
            skillId: 'jianggan_sp_duibian_reveal',
            skillName: '对辩',
            description: '令其弃置你一张牌并公开拼点结果（若你赢，其失去1点体力）',
            options: [
                { action: 'confirm', label: '令其弃置你一张牌并公开结果' },
                { action: 'decline', label: '不公开' },
            ],
            jianggan_sp_duibian_attackerIndex: entry.opponentIndex,
            jianggan_sp_duibian_targetIndex: entry.initiatorIndex,
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可令其弃置一张牌并公开【对辩】的拼点结果`)
})

// 挂到 dealDamage 的拦截钩子上：每回合首次受伤时先问对辩，确认则整次伤害不再结算
registerDamageInterceptHook(({ state, attacker, target, amount, damageCardId, resumeOpts }) =>
    maybeJiangganSpDuibian(state, attacker, target, amount, damageCardId, resumeOpts as any))

registerDelayedPindian('jianggan_sp_duibian', (state, entry, initiatorWon) => {
    const initiator = state.generals[entry.initiatorIndex]
    if (!initiator?.alive) return
    if (!initiatorWon) {
        // 来源赢 → 蒋干失去1点体力
        loseHp(state, initiator, 1)
        addLog(state, `【${getGeneralName(initiator)}】【对辩】拼点没赢，失去1点体力`)
    } else {
        addLog(state, `【${getGeneralName(initiator)}】【对辩】拼点赢，没有代价`)
    }
})

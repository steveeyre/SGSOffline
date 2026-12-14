/**
 * 闪邓艾：辟奇 / 骤临。
 *
 * 辟奇——出牌阶段限两次：视为对一名其他角色使用【顺手牵羊】（两次目标不能为同一名）。
 *   此牌结算过程中，目标及其相邻角色可以把【闪】当【无懈可击】打出（授权到本回合结束）。
 *   此牌结算结束后，再视为对其及一名如此做的角色使用【杀】。
 *   落地：虚拟【顺手牵羊】走 executeVirtualTrick（含无懈窗口与选牌结算），
 *   开窗后把授权座位写到 NegateWindow.pibiSeats；「再使用【杀】」由
 *   executeDeferredTrickEffect 的 steal 分支排一条 autoExecute 询问，排在选牌之后执行。
 *
 * 骤临——锁定技：当你使用【杀】造成伤害时，若本回合开始时你不在受伤角色的攻击范围内，
 *   此伤害 +1。回合开始时为每名持有者记一份「邓艾在其攻击范围内」的座位快照。
 */
import {
    BasicCardName, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral, virtualCardRegistry } from './base'
import { askChooseTarget, drawForGeneral } from './damage'
import { engineDeps } from './generals-shared'
import { executeVirtualTrick } from './respond-tail'

export const PIQI = 'dengai_shan_piqi'
export const ZHOUSHUO = 'dengai_shan_zhoushuo'

/** 相邻的存活角色下标（环形座位，跳过已阵亡者；与 skill-hooks 的同名口径一致） */
function adjacentAliveIndices(state: GameState, idx: number): number[] {
    const n = state.generals.length
    const out: number[] = []
    for (const step of [-1, 1]) {
        for (let d = 1; d < n; d++) {
            const j = ((idx + step * d) % n + n) % n
            if (j === idx) break
            if (state.generals[j]?.alive) {
                out.push(j)
                break
            }
        }
    }
    return [...new Set(out)]
}

/** 目标是否有可被【顺手牵羊】拿走的牌 */
function hasOwnCard(general: GeneralInstance): boolean {
    return general.hand.length > 0 || Object.values(general.equip).some((c) => !!c)
}

// ── 辟奇 ────────────────────────────────────────────────────

registerSkillHandler(PIQI, ((state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, PIQI)) return { error: '你没有【辟奇】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动【辟奇】' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在你的回合发动【辟奇】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    const phaseKey = currentPhaseKey(state)
    if (general.piqiPhaseKey !== phaseKey) {
        general.piqiPhaseKey = phaseKey
        general.piqiTargets = []
        general.piqiCount = 0
    }
    if ((general.piqiCount ?? 0) >= 2) return { error: '本阶段【辟奇】已发动两次' }
    const used = general.piqiTargets ?? []
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && g !== general && !used.includes(i) && hasOwnCard(g))
        .filter(({ g }) => {
            // 顺手牵羊的合法目标：距离 1 以内（奇才等无视距离的技能由 handleTrickCard 另行判断）
            const info = getAttackRange(general, g, state.generals)
            return info.distance <= 1 || hasSkill(general, 'huangyueying_qicai')
        })
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有合法且本阶段未选过的目标' }
    askChooseTarget(state, general, `${PIQI}_target`, '辟奇',
        '视为对一名其他角色使用【顺手牵羊】（目标及相邻角色可用【闪】当【无懈可击】）', cands)
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${PIQI}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    general.piqiCount = (general.piqiCount ?? 0) + 1
    general.piqiTargets = [...(general.piqiTargets ?? []), idx]
    general.piqiPending = true
    general.piqiResponder = undefined
    // 授权座位：目标 + 其相邻存活角色
    const seats = [idx, ...adjacentAliveIndices(state, idx)]
    // 授权持续到本回合结束：同一回合内后续的辟奇不再重复记录
    general.piqiNegateTurn = state.turnSerial
    general.piqiNegateSeats = [...new Set([...(general.piqiNegateSeats ?? []), ...seats])]
    addLog(state, `【${getGeneralName(general)}】【辟奇】视为对【${getGeneralName(target)}】使用【顺手牵羊】（第${general.piqiCount}/2次）`)
    executeVirtualTrick(state, general, TrickCardName.STEAL, CardSuit.SPADE, 1, [idx], false)
    // 无懈窗口刚被打开：把授权座位挂到窗口上，供【闪】当【无懈可击】使用
    if (state.negateWindow) {
        state.negateWindow.pibiSeats = seats
    }
}) as ResponseHandler)

/** 辟奇后半段：此牌结算结束后，视为对原目标及一名如此做的角色使用【杀】 */
export function pushPiqiSlashAsk(state: GameState, user: GeneralInstance, targetIdx: number): void {
    if (!user.alive) return
    const responders = user.piqiResponder !== undefined && user.piqiResponder !== targetIdx
        ? [user.piqiResponder] : []
    user.piqiResponder = undefined
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: `${PIQI}_slash`,
            skillName: '辟奇',
            description: '视为对原目标及一名以此法打出【闪】的角色使用【杀】',
            autoExecute: true,
            dengai_shan_piqi_target: targetIdx,
            dengai_shan_piqi_extra: responders,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${PIQI}_slash`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const targets = [Number(ctx.dengai_shan_piqi_target ?? -1), ...((ctx.dengai_shan_piqi_extra as number[] | undefined) ?? [])]
        .filter((i) => i >= 0 && state.generals[i]?.alive)
    if (targets.length === 0) return
    for (const idx of [...new Set(targets)]) {
        const target = state.generals[idx]
        if (!target?.alive) continue
        addLog(state, `【${getGeneralName(general)}】【辟奇】视为对【${getGeneralName(target)}】使用【杀】`)
        // 原文「视为对其及一名如此做的角色使用【杀】」，点名目标 ⇒ 无距离、不计次数
        engineDeps().useVirtualSlash(state, general, idx, { label: '辟奇', noRange: true, noLimit: true })
    }
}) as ResponseHandler)

// ── 骤临 ────────────────────────────────────────────────────

/** 回合开始：为每名持有骤临的角色记录「邓艾在该角色攻击范围内」的座位快照 */
export function recordZhuolinTurnStart(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, ZHOUSHUO)) continue
        if (general.zhuolinTurn === state.turnSerial) continue
        general.zhuolinTurn = state.turnSerial
        general.zhuolinInRange = state.generals
            .map((other, i) => ({ other, i }))
            .filter(({ other, i }) => other.alive && i !== indexOfGeneral(state, general)
                && getAttackRange(other, general, state.generals).inRange)
            .map(({ i }) => i)
    }
}

/** 骤临：使用【杀】造成伤害时，若回合开始时你不在受伤角色的攻击范围内，伤害 +1 */
registerDamageModifyHook('amount', 56, (ctx) => {
    const attacker = ctx.attacker
    if (!attacker || !attacker.alive || !hasSkill(attacker, ZHOUSHUO)) return 0
    if (!ctx.damageCardId) return 0
    const card = virtualCardRegistry.get(ctx.damageCardId)
        ?? ctx.state.discard.find((c) => c.id === ctx.damageCardId)
    if (!card || !isSlashCard(card)) return 0
    if (attacker.zhuolinTurn !== ctx.state.turnSerial) return 0
    const targetIdx = ctx.state.generals.indexOf(ctx.target)
    const inRangeThen = (attacker.zhuolinInRange ?? []).includes(targetIdx)
    if (inRangeThen) return 0
    addLog(ctx.state, `【${getGeneralName(attacker)}】【骤临】本回合开始时不在【${getGeneralName(ctx.target)}】的攻击范围内，此伤害+1`)
    return 1
})

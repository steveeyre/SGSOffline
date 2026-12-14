/**
 * 刘辩：辖命 / 虚尊。
 *
 * 辖命——出牌阶段开始和结束时，你可以交给一名其他角色一张手牌。
 *   两个时机各问一次（按回合记，`xiamingStartTurn` / `xiamingEndTurn`）；
 *   「出牌阶段开始」的询问由 beginActionPhase 挂起，答完用 resumeActionPhase 续上；
 *   「出牌阶段结束」的询问由 enterDiscardPhaseOrSkip 挂起，答完再进弃牌阶段。
 *
 * 虚尊——锁定技，出牌阶段，当你使用一张牌后，你摸两张牌，然后若你的手牌多于体力上限的两倍，
 *   结束出牌阶段。
 *   挂在 card-used-hooks 上（使用牌结算结束后统一通知）；【杀】在
 *   dispatchCardUse 与 notifySlashSettled 各通知一次，用牌对象上的标记去重。
 *   「结束出牌阶段」走 deps.enterDiscardPhase（= enterDiscardPhaseOrSkip，
 *   它自己会挡掉还有未答询问的情况）。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardUsedHook } from './card-used-hooks'
import { askChooseTarget, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { hasSkill, indexOfGeneral } from './base'

export const XIAMING = 'liubian_xiaming'
export const XUZUN = 'liubian_xuzun'

export interface LiubianSkillDeps {
    /** 辖命（出牌阶段开始）：询问答完后把出牌阶段开始链续上 */
    resumeActionPhase: (state: GameState, general: GeneralInstance) => void
    /** 辖命（出牌阶段结束）/ 虚尊：结束出牌阶段，进入弃牌阶段 */
    enterDiscardPhase: (state: GameState, general: GeneralInstance) => void
}

let deps: LiubianSkillDeps
export function initLiubianSkills(d: LiubianSkillDeps): void {
    deps = d
}

// ── 辖命 ────────────────────────────────────────────────────

function otherAliveIndices(state: GameState, general: GeneralInstance): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
}

/**
 * 辖命：出牌阶段开始时。返回 true 表示已挂起询问（beginActionPhase 需要停下）。
 * 记「问过」的键只到回合级：beginActionPhase 每续接一次都会把 actionPhaseSerial +1。
 */
export function maybeXiamingStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, XIAMING)) return false
    if (general.hand.length === 0) return false
    if (otherAliveIndices(state, general).length === 0) return false
    const key = `${state.turnSerial ?? 0}:start`
    if (general.xiamingStartTurn === key) return false
    general.xiamingStartTurn = key
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XIAMING, skillName: '辖命',
            description: '出牌阶段开始时：交给一名其他角色一张手牌？',
            options: [
                { action: 'xiaming_yes', label: '发动：交给一张手牌' },
                { action: 'decline', label: '不发动' },
            ],
            liubian_xiaming_at: 'start',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【辖命】（出牌阶段开始时）`)
    return true
}

/** 辖命：出牌阶段结束时。返回 true 表示已挂起询问（enterDiscardPhaseOrSkip 需要停下） */
export function maybeXiamingEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, XIAMING)) return false
    if (general.hand.length === 0) return false
    if (otherAliveIndices(state, general).length === 0) return false
    const key = `${state.turnSerial ?? 0}:end`
    if (general.xiamingEndTurn === key) return false
    general.xiamingEndTurn = key
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XIAMING, skillName: '辖命',
            description: '出牌阶段结束时：交给一名其他角色一张手牌？',
            options: [
                { action: 'xiaming_yes', label: '发动：交给一张手牌' },
                { action: 'decline', label: '不发动' },
            ],
            liubian_xiaming_at: 'end',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【辖命】（出牌阶段结束时）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIAMING, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const at = String(ctx.liubian_xiaming_at ?? 'start') === 'end' ? 'end' : 'start'
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'xiaming_yes' || general.hand.length === 0) {
        resume(at)
        return
    }
    const cands = otherAliveIndices(state, general)
    if (cands.length === 0) {
        resume(at)
        return
    }
    askChooseTarget(state, general, `${XIAMING}_target`, '辖命',
        '选择一名其他角色，交给其一张手牌', cands, { liubian_xiaming_at: at })
    return

    function resume(kind: string): void {
        if (kind === 'end') deps.enterDiscardPhase(state, general)
        else deps.resumeActionPhase(state, general)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XIAMING}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const at = String(ctx.liubian_xiaming_at ?? 'start') === 'end' ? 'end' : 'start'
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive || general.hand.length === 0) {
        if (at === 'end') deps.enterDiscardPhase(state, general)
        else deps.resumeActionPhase(state, general)
        return
    }
    askPickCard(state, general, `${XIAMING}_card`, '辖命', '选择一张手牌交给该角色', {
        count: 1,
        mode: 'give',
        candidateCardIds: general.hand.map((c) => c.id),
        extra: { liubian_xiaming_at: at, liubian_xiaming_targetIndex: idx },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${XIAMING}_card`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const at = String(ctx.liubian_xiaming_at ?? 'start') === 'end' ? 'end' : 'start'
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '请选择一张手牌' }
    const target = state.generals[Number(ctx.liubian_xiaming_targetIndex ?? -1)]
    state.pendingResponseQueue.shift()
    if (!target?.alive) {
        if (at === 'end') deps.enterDiscardPhase(state, general)
        else deps.resumeActionPhase(state, general)
        return
    }
    const pos = general.hand.indexOf(card)
    general.hand.splice(pos, 1)
    target.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【辖命】将${cardFullName(card)}交给【${getGeneralName(target)}】`)
    if (at === 'end') deps.enterDiscardPhase(state, general)
    else deps.resumeActionPhase(state, general)
}) as ResponseHandler)

// ── 虚尊 ────────────────────────────────────────────────────

registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, XUZUN)) return
    if (!user.alive) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, user)) return
    // 【杀】在 dispatchCardUse 与 notifySlashSettled 各通知一次，同一张牌只算一次「使用」
    const marker = card as unknown as { __xuzunUsed?: boolean }
    if (marker.__xuzunUsed) return
    marker.__xuzunUsed = true
    const drawn = drawForGeneral(state, user, 2)
    user.hand.push(...drawn)
    addLog(state, `【${getGeneralName(user)}】【虚尊】使用${cardFullName(card)}后摸${drawn.length}张牌`)
    const limit = user.maxHp * 2
    if (user.hand.length <= limit) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    addLog(state, `【${getGeneralName(user)}】【虚尊】手牌${user.hand.length}张多于体力上限的两倍（${limit}），结束出牌阶段`)
    deps.enterDiscardPhase(state, user)
})

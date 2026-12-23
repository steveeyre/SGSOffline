/**
 * 技能实现：SP刘封 · 怀兵（乱斗池新增）。
 *
 * 怀兵：准备阶段，你可以获得两名其他角色各一张手牌，然后展示手牌，
 * 令其中体力值较少的角色其下个回合的摸牌数、【杀】的使用次数、弃牌阶段手牌上限
 * 改为这些手牌中红色牌的数量。
 *
 * 三个数值都是「改为」而不是加值，所以不走 drawPhaseBonus / extraSlashCount /
 * handLimitDelta 这些加值路径：直接由 drawForTurn、slashQuotaThisTurn、getHandLimit
 * 读 huaibingCount 覆盖，并在该角色回合结束时清除（clearHuaibing）。
 * 这样才符合「改为」——被改写的角色哪怕有雅俊、诸葛连弩，也按红色牌数量结算。
 *
 * 依赖方向：只用状态位与询问，不 import index.ts（准备阶段续接由 index.ts 注入）。
 */
import { CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'

/** 准备阶段续接（turn-manager 的 continueFromPrepPhase，由 index.ts 注入） */
let continuePrepImpl: (state: GameState) => void = () => {}

export function initLiufengSp(deps: {
    continueFromPrepPhase: (state: GameState) => void
}): void {
    continuePrepImpl = deps.continueFromPrepPhase
}

/** 展示手牌中红色牌的数量（怀兵改写的目标值） */
function redCount(general: GeneralInstance): number {
    return general.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
}

/** 询问链走完后接回准备阶段 */
function resumePrep(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    continuePrepImpl(state)
}

/** 把怀兵的三个数值「改为」N，挂到目标身上直到其回合结束 */
function applyHuaibing(state: GameState, general: GeneralInstance, targetIdx: number): void {
    const target = state.generals[targetIdx]
    if (!target) return
    const n = redCount(general)
    target.huaibingCount = n
    addLog(state, `【${getGeneralName(general)}】【怀兵】令【${getGeneralName(target)}】下个回合的`
        + `摸牌数、【杀】的使用次数与手牌上限改为${n}`)
}

/**
 * 怀兵：准备阶段。返回 true 表示已挂上询问，调用方需先返回等响应。
 */
export function maybeHuaibingPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'liufeng_sp_huaibing')) return false
    if (general.huaibingUsedTurn === state.turnSerial) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && g.hand.length > 0)
        .map(({ idx }) => idx)
    // 要「两名角色各一张手牌」，凑不齐两个人就没有可发动的对象
    if (candidates.length < 2) return false
    general.huaibingUsedTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'liufeng_sp_huaibing', skillName: '怀兵',
            description: '选择两名手牌不为空的其他角色，各获得其一张手牌，然后展示手牌',
            candidateIndices: candidates, multi: true, maxPicks: 2, prepSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【怀兵】`)
    return true
}

/** 怀兵：选定的两名角色里挑出体力值较少的那个；并列时由刘封再选一次 */
function applyToLowestHp(state: GameState, general: GeneralInstance, picked: number[]): void {
    const alive = picked.filter((i) => state.generals[i]?.alive)
    if (alive.length === 0) {
        resumePrep(state)
        return
    }
    const minHp = Math.min(...alive.map((i) => state.generals[i].hp))
    const lowest = alive.filter((i) => state.generals[i].hp === minHp)
    if (lowest.length === 1) {
        applyHuaibing(state, general, lowest[0])
        resumePrep(state)
        return
    }
    // 体力值并列最少：文本没有规定挑谁，交给刘封选
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'liufeng_sp_huaibing_choose', skillName: '怀兵',
            description: '这两名角色的体力值相同，选择其中一名令其下个回合受限',
            candidateIndices: lowest, prepSkill: true,
        },
    })
}

/** 怀兵：确认发动 → 选两名角色 → 各取一张手牌 → 展示手牌 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liufeng_sp_huaibing', (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'liufeng_sp_huaibing')
    const candidates = ctx.candidateIndices ?? []
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】放弃发动【怀兵】`)
        resumePrep(state)
        return
    }
    const picked = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k)
    if (picked.length !== 2 || !picked.every((i) => candidates.includes(i))) {
        return { error: '请选择两名手牌不为空的其他角色' }
    }
    state.pendingResponseQueue.shift()
    const gained: string[] = []
    for (const idx of picked) {
        const victim = state.generals[idx]
        if (!victim?.alive || victim.hand.length === 0) continue
        const card = victim.hand.splice(randomInt(victim.hand.length), 1)[0]
        general.hand.push(card)
        gained.push(`【${getGeneralName(victim)}】${cardFullName(card)}`)
    }
    addLog(state, `【${getGeneralName(general)}】【怀兵】获得${gained.join('、')}，展示手牌：`
        + `${general.hand.map(cardFullName).join('、') || '（无）'}`)
    applyToLowestHp(state, general, picked)
})

/** 怀兵：体力值并列时挑一个 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liufeng_sp_huaibing_choose', (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'liufeng_sp_huaibing')
    const candidates = ctx.candidateIndices ?? []
    const pick = data.targetIndex as number | undefined
    if (String(data.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        resumePrep(state)
        return
    }
    if (pick === undefined || !candidates.includes(pick)) {
        return { error: '请选择一名角色' }
    }
    state.pendingResponseQueue.shift()
    applyHuaibing(state, general, pick)
    resumePrep(state)
})

/**
 * 怀兵施加的限制在其回合结束时失效。
 * 由 turn-end-phase 的 runEndPhaseSkills 调用（弃牌阶段之后，顺序正好）。
 */
export function clearHuaibing(state: GameState, general: GeneralInstance): void {
    if (general.huaibingCount === undefined) return
    general.huaibingCount = undefined
    addLog(state, `【${getGeneralName(general)}】回合结束，【怀兵】的限制解除`)
}

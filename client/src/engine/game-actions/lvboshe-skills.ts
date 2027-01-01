import { enterDiscardPile } from './card-loss-hooks'
/**
 * 吕伯奢【请君】。
 *
 * 每轮结束时，你可以令一名其他角色执行一个额外回合：
 *   1. 额外回合开始前，你与攻击范围内包含其的角色各摸两张牌，并各发动一次“设伏”；
 *   2. 该额外回合结束时，移去全场所有“伏兵”，未于该回合受到伤害的“设伏”角色
 *      各视为对其使用一张【杀】。
 *
 * 牌面把“摸两张牌并发动设伏”写在“令其执行额外回合”之后、“此回合结束时”之前，
 * 唯一自洽的读法是：额外回合先排进队列，摸牌与设伏在它真正开跑之前结算。反过来
 * （回合跑完再放伏兵）会与“此回合结束时移去所有伏兵”撞车——伏兵刚放下就被移去。
 *
 * 依赖方向：本文件只依赖 base / shefu / deck 等具体模块，用牌与回合推进由 index.ts
 * 注入，避免 index ↔ 技能文件成环。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { registerSkillResponse } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askShefuPlace, shefuSkillIdOf } from './shefu'
import { registerDamageAftershock } from './damage-aftershock'

let useVirtualSlashImpl: (
    state: GameState,
    source: GeneralInstance,
    targetIndex: number,
    opts: { noRange?: boolean; noLimit?: boolean; label?: string },
) => { error: string } | void = () => {}
let advanceTurnImpl: (state: GameState) => void = () => {}

export function initLvboshe(deps: {
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts: { noRange?: boolean; noLimit?: boolean; label?: string },
    ) => { error: string } | void
    advanceTurnGuarded: (state: GameState) => void
}): void {
    useVirtualSlashImpl = deps.useVirtualSlash
    advanceTurnImpl = deps.advanceTurnGuarded
}

/** 参与者：吕伯奢本人 + 攻击范围内包含目标的其他人（目标自己不算） */
function qingjunParticipantsOf(state: GameState, owner: GeneralInstance, targetIdx: number): number[] {
    const selfIdx = indexOfGeneral(state, owner)
    const target = state.generals[targetIdx]
    if (!target) return [selfIdx]
    const list: number[] = []
    state.generals.forEach((g, idx) => {
        if (!g.alive || idx === targetIdx) return
        if (idx === selfIdx || getAttackRange(g, target, state.generals).inRange) list.push(idx)
    })
    return list
}

/**
 * 逐个询问参与者“发动设伏”。返回 true 表示已挂上询问、要等它结算完再往下走。
 * 链的续接点：shefu 的扣置结算完会调 advanceTurnGuarded，被 lvbosheQingjunAdvance 截住再进来。
 */
function runQingjunShefuChain(state: GameState): boolean {
    for (const owner of state.generals) {
        const queue = owner.qingjunShefuQueue
        if (!queue) continue
        while (queue.length > 0) {
            if (state.pendingResponseQueue.length > 0) return true
            const idx = queue.shift()!
            const participant = state.generals[idx]
            if (!participant?.alive || !shefuSkillIdOf(participant)) continue
            if (askShefuPlace(state, participant, { resume: 'end' })) return true
        }
        owner.qingjunShefuQueue = undefined
    }
    return false
}

/** advanceTurnGuarded 的拦截点：设伏询问链还没走完就不要推进回合 */
export function lvbosheQingjunAdvance(state: GameState): boolean {
    return runQingjunShefuChain(state)
}

/** 请君（吕伯奢）：每轮结束时询问是否令一名其他角色执行一个额外回合 */
export function maybeLvbosheQingjunEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'lvboshe_qingjun')) return false
    // 上一轮的请君还挂在额外回合里，不再重复询问
    if (general.qingjunTargetIdx !== undefined) return false
    const round = state.roundSerial ?? 0
    if (general.qingjunRound === round) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    general.qingjunRound = round
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'lvboshe_qingjun', skillName: '请君',
            description: '令一名其他角色执行一个额外回合：你与攻击范围内包含其的角色各摸两张牌并发动“设伏”，'
                + '该回合结束时移去所有“伏兵”，未于该回合受到伤害的“设伏”角色各视为对其使用一张【杀】',
            endPhaseSkill: true,
            targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【请君】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvboshe_qingjun', (state, general, pending, data) => {
    const rawIdx = typeof data.targetIndex === 'number'
        ? data.targetIndex
        : Array.isArray(data.targetIndices) ? data.targetIndices[0] : undefined
    const selfIdx = indexOfGeneral(state, general)
    if (rawIdx === undefined || rawIdx === selfIdx) return { error: '请选择一名其他角色' }
    const target = state.generals[rawIdx]
    if (!target?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    general.qingjunTargetIdx = rawIdx
    general.qingjunDamaged = []
    const participants = qingjunParticipantsOf(state, general, rawIdx)
    general.qingjunParticipants = participants
    for (const idx of participants) {
        const participant = state.generals[idx]
        const drawn = drawCards(state, 2)
        participant.hand.push(...drawn)
    }
    addLog(state, `【${getGeneralName(general)}】【请君】令【${getGeneralName(target)}】执行一个额外回合，`
        + `${participants.length}名角色各摸两张牌并发动“设伏”`)
    // 设伏询问排在额外回合之前；队列清空后回合推进自然会启动这个额外回合
    general.qingjunShefuQueue = [...participants]
    state.fangquanFor = rawIdx
    state.fangquanLabel = '请君'
    if (!runQingjunShefuChain(state)) advanceTurnImpl(state)
})

/** 请君：额外回合中参与者受到伤害 → 记下，回合结束时不再视为对其使用【杀】 */
export function noteLvbosheQingjunDamage(state: GameState, victim: GeneralInstance): void {
    const victimIdx = indexOfGeneral(state, victim)
    for (const owner of state.generals) {
        if (!owner.alive || owner.qingjunTargetIdx === undefined) continue
        // 只在请君的那个额外回合里记账
        if (state.activeGeneralIndex !== owner.qingjunTargetIdx) continue
        if (!(owner.qingjunParticipants ?? []).includes(victimIdx)) continue
        owner.qingjunDamaged = [...new Set([...(owner.qingjunDamaged ?? []), victimIdx])]
    }
}

/**
 * 请君：额外回合收尾。移去全场所有“伏兵”，未于该回合受到伤害的“设伏”角色各视为
 * 对额外回合角色使用一张【杀】。返回 true 表示已压入【杀】的结算，调用方不要立刻推进。
 */
export function maybeLvbosheQingjunTurnEnd(state: GameState): boolean {
    const endIdx = state.activeGeneralIndex
    const owner = state.generals.find((g) => g.qingjunTargetIdx === endIdx)
    if (!owner) return false
    const target = state.generals[endIdx]
    const participants = [...(owner.qingjunParticipants ?? [])]
    const damaged = new Set(owner.qingjunDamaged ?? [])
    owner.qingjunTargetIdx = undefined
    owner.qingjunParticipants = undefined
    owner.qingjunDamaged = undefined
    owner.qingjunShefuQueue = undefined
    // 移去所有“伏兵”（两版设伏都算）
    let removed = 0
    for (const g of state.generals) {
        for (const fubing of g.fubing ?? []) {
            if (!fubing.card.virtual) enterDiscardPile(state, fubing.card)
            removed += 1
        }
        if ((g.fubing?.length ?? 0) > 0) g.fubing = []
    }
    addLog(state, `【${getGeneralName(owner)}】【请君】的额外回合结束，移去${removed}张“伏兵”`)
    if (!target?.alive) return false
    let queued = false
    for (const idx of participants) {
        const participant = state.generals[idx]
        if (!participant?.alive || damaged.has(idx) || !shefuSkillIdOf(participant)) continue
        addLog(state, `【${getGeneralName(owner)}】【请君】${getGeneralName(participant)}未于此回合受到伤害`)
        useVirtualSlashImpl(state, participant, endIdx, { label: '（请君）', noRange: true, noLimit: true })
        queued = true
    }
    return queued
}

// 「扣血后」锚点 30：请君（无伤害值门槛，原实现无条件调用）
registerDamageAftershock('afterHp', 30, ({ state, target }) => {
    noteLvbosheQingjunDamage(state, target)
})
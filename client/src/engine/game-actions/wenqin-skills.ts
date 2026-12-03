/**
 * 技能实现：文钦 · 彗企 / 偕举。
 *
 * 彗企：觉醒技，一名角色的回合结束时，若本回合成为过牌的目标的角色数为 3 且其中一名是你，
 *   你获得【偕举】，然后执行一个额外的回合（借放权的额外回合机制）。
 *
 * 偕举：出牌阶段限一次，选择任意名本回合成为过牌的目标的角色，这些角色依次视为使用一张【杀】。
 *   视为使用【杀】需要目标，这里由引擎代选：各自攻击范围内体力最低的其他角色。
 *
 * 依赖方向：useVirtualSlash 由 index.ts 注入；本文件只 import base / game-state，不拉 pindian / responses。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { targetedThisTurn } from './target-registry'

export interface WenqinDeps {
    useVirtualSlash: (state: GameState, general: GeneralInstance, targetIndex: number,
        opts?: Record<string, unknown>) => unknown
}

let deps: WenqinDeps | undefined

export function initWenqinSkills(d: WenqinDeps): void {
    deps = d
}

/** 彗企：一名角色的回合结束时判定觉醒（由 turn-finish 在推进回合前调用） */
export function maybeWenqinHuiqi(state: GameState): boolean {
    const targeted = targetedThisTurn(state)
    if (targeted.length !== 3) return false
    for (const g of state.generals) {
        if (!g.alive || g.awakened || !hasSkill(g, 'wenqin_huiqi')) continue
        const idx = indexOfGeneral(state, g)
        if (!targeted.includes(idx)) continue
        g.awakened = true
        g.acquiredSkills = [...(g.acquiredSkills ?? []), 'wenqin_xieju']
        addLog(state, `【${getGeneralName(g)}】【彗企】本回合有 3 名角色成为过牌的目标且包含自己，觉醒获得【偕举】，并执行一个额外的回合`)
        state.fangquanFor = idx
        state.fangquanLabel = '彗企'
        return true
    }
    return false
}

/** 偕举：出牌阶段限一次，选择本回合成为过牌的目标的角色 */
const runXieju: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'wenqin_xieju')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('wenqin_xieju')) return { error: '本回合已使用过此技能' }
    const candidates = targetedThisTurn(state).filter(i => state.generals[i]?.alive)
    if (candidates.length === 0) return { error: '本回合没有成为过牌的目标的角色' }
    general.skillsUsedThisTurn.push('wenqin_xieju')
    addLog(state, `【${getGeneralName(general)}】发动【偕举】`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wenqin_xieju',
            skillName: '偕举',
            description: '选择任意名本回合成为过牌的目标的角色，这些角色依次视为使用一张【杀】',
            candidateIndices: candidates,
            multi: true,
            mandatory: true,
        },
    })
    return
}
registerSkillHandler('wenqin_xieju', runXieju)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wenqin_xieju', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const allowed = (ctx.candidateIndices as number[] | undefined) ?? []
    const picks = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k && allowed.includes(i))
    if (picks.length === 0 || !deps) return
    for (const idx of picks) {
        const user = state.generals[idx]
        if (!user?.alive) continue
        const foe = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== idx
                && getAttackRange(user, g, state.generals).inRange)
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (!foe) continue
        addLog(state, `【${getGeneralName(general)}】【偕举】令【${getGeneralName(user)}】视为对【${getGeneralName(foe.g)}】使用一张【杀】`)
        deps.useVirtualSlash(state, user, foe.i, { label: '【偕举】' })
    }
}) as ResponseHandler)

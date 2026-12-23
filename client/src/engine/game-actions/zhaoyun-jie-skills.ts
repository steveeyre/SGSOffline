/**
 * 技能实现：界赵云。
 *
 * 竭战：其他角色的出牌阶段开始时，若其在你攻击范围内，你可以摸一张牌，然后其视为
 * 对你使用一张无距离限制的普通【杀】（计入其本回合的【杀】次数）。
 * 这条询问会打断对方的「出牌阶段开始链」，所以响应结束后必须由 index.ts 注入的
 * resumeActionPhase 把 beginActionPhase 续上；同一回合只问一次（jiezhanTurn）。
 *
 * 龙烬：觉醒技，进入濒死时接管——体力回到 2 点，此后五个回合视为拥有【龙胆】【冲阵】
 * 且计算与其他角色的距离视为 1（距离在 game-state 的 getAttackRange 里按
 * longjinTurnsLeft 直接改成 1）。五个回合在每次回合开始时递减，归零则收回两个技能。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { drawForGeneral } from './damage'
import { hasSkill, indexOfGeneral } from './base'
import { registerDyingStartHook } from './dying-hooks'
import { skillPendingCtx } from '../pending-context'

export interface ZhaoyunJieSkillDeps {
    /** 竭战：对方的【杀】（由 index.ts 注入 useVirtualSlash） */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
    /** 竭战：询问结束后把对方的出牌阶段开始链续上 */
    resumeActionPhase: (state: GameState, general: GeneralInstance) => void
}

let deps: ZhaoyunJieSkillDeps
export function initZhaoyunJieSkills(d: ZhaoyunJieSkillDeps): void {
    deps = d
}

/** 龙烬：觉醒后视为拥有的技能与持续回合数 */
export const LONGJIN_SKILLS: ReadonlyArray<string> = ['zhaoyun_longdan', 'zhaoyun_sp_chongzhen']
export const LONGJIN_TURNS = 5

/** 竭战：其他角色的出牌阶段开始时（返回 true 表示已排询问、阶段开始链停下） */
export function maybeZhaoyunJieJiezhan(state: GameState, active: GeneralInstance): boolean {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'zhaoyun_jie_jiezhan'))
    if (!owner || owner === active || !active.alive) return false
    if (owner.jiezhanTurn === state.turnSerial) return false
    if (!getAttackRange(owner, active, state.generals).inRange) return false
    owner.jiezhanTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhaoyun_jie_jiezhan',
            skillName: '竭战',
            description: `【${getGeneralName(active)}】在你攻击范围内：摸一张牌，然后其视为对你使用一张无距离限制的【杀】？`,
            zhaoyun_jie_jiezhan_activeIndex: indexOfGeneral(state, active),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【竭战】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyun_jie_jiezhan', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhaoyun_jie_jiezhan')
    const active = state.generals[ctx.zhaoyun_jie_jiezhan_activeIndex ?? -1]
    state.pendingResponseQueue.shift()
    if (data.action !== 'decline' && active?.alive && general.alive) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【竭战】摸${drawn.length}张牌，令【${getGeneralName(active)}】视为对其使用一张【杀】`)
        const outcome = deps.useVirtualSlash(state, active, indexOfGeneral(state, general), { noRange: true })
        if (outcome && 'error' in outcome) {
            addLog(state, `【竭战】视为使用【杀】未成立：${outcome.error}`)
        }
        // 这张【杀】的次数由 useVirtualSlash 自己计入，这里不再重复加
    }
    if (active?.alive) deps.resumeActionPhase(state, active)
}) as ResponseHandler)

/** 龙烬：进入濒死时接管（由 damage.ts 的 enterDyingState 调用，返回 true 表示已接管） */
export function maybeZhaoyunJieLongjin(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || general.hp > 0) return false
    if (!hasSkill(general, 'zhaoyun_jie_longjin')) return false
    if (general.awakened) return false
    general.awakened = true
    general.hp = 2
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), ...LONGJIN_SKILLS])]
    general.longjinTurnsLeft = LONGJIN_TURNS
    addLog(state, `【${getGeneralName(general)}】【龙烬】觉醒：体力回复至2点，此后${LONGJIN_TURNS}个回合视为拥有【龙胆】【冲阵】且计算距离视为1`)
    return true
}

/** 龙烬：每次回合开始时递减剩余回合数，归零则收回技能 */
export function tickZhaoyunJieLongjin(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || general.longjinTurnsLeft === undefined) continue
        general.longjinTurnsLeft -= 1
        if (general.longjinTurnsLeft > 0) continue
        general.longjinTurnsLeft = 0
        general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => !LONGJIN_SKILLS.includes(id))
        addLog(state, `【${getGeneralName(general)}】【龙烬】${LONGJIN_TURNS}个回合结束，失去【龙胆】【冲阵】且距离恢复`)
    }
}

// 濒死流程最前：龙烬（界赵云）接管则直接结束本次濒死
registerDyingStartHook(10, (state, target) => maybeZhaoyunJieLongjin(state, target))
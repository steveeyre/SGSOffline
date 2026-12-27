/**
 * SP夏侯渊：神速（乱斗池）。
 *
 * 每轮开始时，你可以进行一个使用牌无距离限制的额外回合，在此回合结束时，
 * 你将武将牌翻面。
 *
 * 口径：
 *  - 「每轮开始时」挂在 `triggerRoundStartHooks`（统率 / 4v4 / 斗地主 / 欢乐成双 /
 *    血战 / 爬塔 / 塔防共用），按 `roundState.roundNumber` 记账防同轮重复询问；
 *  - 询问时只记下 `shensuPending`，待本轮首个正常回合结束时再切入额外回合，
 *    避免占满共享的 `fangquanFor` 被同一回合里的放权等额外回合覆盖；
 *  - 「使用牌无距离限制」用 `shensuNoRange` 落在 `getAttackRange` 上，覆盖整个额外回合；
 *  - 额外回合结束时翻面（走 `flipGeneral`，与酒诗/据守同一口径），并恢复原行动者，
 *    让座次/行动单元从原来被插入的位置继续。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askSkill } from './damage'

export const SHENSU = 'xiahouyuan_sp_shensu'

let flipImpl: (state: GameState, general: GeneralInstance, reason: string) => void = () => undefined
let continueFromPrepPhaseImpl: (state: GameState) => void = () => undefined

export function initXiahouyuanSpSkills(deps: {
    advanceTurnGuarded: (state: GameState) => void
    continueFromPrepPhase: (state: GameState) => void
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
}): void {
    flipImpl = deps.flipGeneral
    continueFromPrepPhaseImpl = deps.continueFromPrepPhase
}

/** 每轮开始时：询问是否进行一个使用牌无距离限制的额外回合 */
export function maybeShensuRoundStart(state: GameState): void {
    const round = state.roundState?.roundNumber ?? state.roundSerial ?? 0
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, SHENSU)) continue
        if (g.shensuUsedRound === round) continue
        g.shensuUsedRound = round
        askSkill(state, g, `${SHENSU}_ask`, '神速',
            '每轮开始时，你可进行一个使用牌无距离限制的额外回合，此回合结束时武将牌翻面', {
                options: [
                    { action: 'accept', label: '发动神速（额外回合）' },
                    { action: 'decline', label: '放弃' },
                ],
            }, false)
    }
}

/** 把已排队的神速额外回合切换到 SP夏侯渊，并记下原行动者供回合结束后续接 */
export function beginQueuedShensuExtraTurn(state: GameState): boolean {
    const idx = state.generals.findIndex(g => g.alive && g.shensuPending)
    if (idx < 0) return false
    const g = state.generals[idx]
    g.shensuPending = false
    state.shensuReturnIndex = state.activeGeneralIndex
    state.activeGeneralIndex = idx
    addLog(state, `【${getGeneralName(g)}】因【神速】执行一个额外回合`)
    return true
}

/** 神速询问响应后：把被询问挡住的回合开始流程接回（开局挂起的 turnStartResume 交给 resumeStalledTurn） */
function resumeTurnStartIfNeeded(state: GameState): void {
    if (state.turnStartResume) return
    if (state.turnPhase !== TurnPhase.TURN_START) return
    const active = state.generals[state.activeGeneralIndex]
    if (!active?.alive) return
    continueFromPrepPhaseImpl(state)
}

/** 回合结束时收尾神速额外回合：翻面、清标记并恢复原行动者 */
export function maybeShensuTurnEnd(state: GameState): boolean {
    const ending = state.generals[state.activeGeneralIndex]
    const endingTurn = ending?.shensuTurn !== undefined && ending.shensuTurn === state.turnSerial
    const extraActive = state.shensuReturnIndex !== undefined
    // 额外回合收尾：翻面
    if (endingTurn || extraActive) {
        if (ending) {
            ending.shensuPending = false
            if (endingTurn && ending.alive) {
                addLog(state, `【${getGeneralName(ending)}】【神速】额外回合结束，武将牌翻面`)
                flipImpl(state, ending, '神速')
            }
            ending.shensuTurn = undefined
            ending.shensuNoRange = undefined
        }
        const returnIdx = state.shensuReturnIndex
        state.shensuReturnIndex = undefined
        if (returnIdx !== undefined && state.generals[returnIdx]) {
            state.activeGeneralIndex = returnIdx
        }
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${SHENSU}_ask`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const accept = String(data.action ?? '') === 'accept'
    if (!accept) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【神速】`)
    } else if (general.alive) {
        general.shensuPending = true
        addLog(state, `【${getGeneralName(general)}】【神速】每轮开始时发动，将在回合结束后执行一个额外回合`)
    }
    resumeTurnStartIfNeeded(state)
}) as ResponseHandler)

/** 额外回合开始时：把「使用牌无距离限制」与回合标记挂上（在 turnSerial 自增之后调用） */
export function maybeShensuExtraTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || state.shensuReturnIndex === undefined) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, general) || !hasSkill(general, SHENSU)) return
    general.shensuPending = false
    general.shensuTurn = state.turnSerial
    general.shensuNoRange = true
    addLog(state, `【${getGeneralName(general)}】【神速】额外回合开始：本回合使用牌无距离限制`)
}
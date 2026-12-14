/**
 * SP夏侯渊：神速（乱斗池第二十一批）。
 *
 * 每轮限一次，一名角色的回合结束后，你可以进行一个使用牌无距离限制的额外回合，
 * 在此回合结束时，你将武将牌翻面。
 *
 * 口径：
 *  - 「每轮限一次」以 `state.roundSerial` 记账（`shensuUsedRound`）；
 *  - 额外回合复用引擎既有的额外回合通道（`fangquanFor` / `fangquanLabel='神速'`）；
 *  - 「使用牌无距离限制」用 `shensuNoRange` 落在 `getAttackRange` 上，覆盖整个额外回合；
 *  - 额外回合结束时翻面（走 `flipGeneral`，与酒诗/据守同一口径）。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askSkill } from './damage'

export const SHENSU = 'xiahouyuan_sp_shensu'

let advanceTurnImpl: (state: GameState) => void = () => undefined
let flipImpl: (state: GameState, general: GeneralInstance, reason: string) => void = () => undefined

export function initXiahouyuanSpSkills(deps: {
    advanceTurnGuarded: (state: GameState) => void
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
}): void {
    advanceTurnImpl = deps.advanceTurnGuarded
    flipImpl = deps.flipGeneral
}

/** 回合结束时：先收尾自己的额外回合，再询问其他（含自己以外的）神速持有者 */
export function maybeShensuTurnEnd(state: GameState): boolean {
    const ending = state.generals[state.activeGeneralIndex]
    // 额外回合收尾：翻面
    if (ending?.alive && ending.shensuTurn !== undefined && ending.shensuTurn === state.turnSerial) {
        ending.shensuTurn = undefined
        ending.shensuNoRange = undefined
        addLog(state, `【${getGeneralName(ending)}】【神速】额外回合结束，武将牌翻面`)
        flipImpl(state, ending, '神速')
    }
    const round = state.roundSerial ?? 0
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, SHENSU)) continue
        if (g.shensuUsedRound === round) continue
        if (g.shensuAskedTurn === state.turnSerial) continue
        g.shensuAskedTurn = state.turnSerial
        askSkill(state, g, `${SHENSU}_ask`, '神速',
            '一名角色的回合结束后，你可进行一个使用牌无距离限制的额外回合，此回合结束时武将牌翻面', {
                options: [
                    { action: 'accept', label: '发动神速（额外回合）' },
                    { action: 'decline', label: '放弃' },
                ],
            })
        return true
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${SHENSU}_ask`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'accept') {
        advanceTurnImpl(state)
        return
    }
    if (!general.alive) {
        advanceTurnImpl(state)
        return
    }
    general.shensuUsedRound = state.roundSerial ?? 0
    general.shensuPending = true
    state.fangquanFor = indexOfGeneral(state, general)
    state.fangquanLabel = '神速'
    addLog(state, `【${getGeneralName(general)}】【神速】本轮首次发动，将执行一个额外回合`)
    advanceTurnImpl(state)
}) as ResponseHandler)

/** 额外回合开始时：把「使用牌无距离限制」与回合标记挂上（需在 runTurnStart 的属性重置之后调用） */
export function maybeShensuExtraTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !general.shensuPending) return
    general.shensuPending = false
    general.shensuTurn = state.turnSerial
    general.shensuNoRange = true
    addLog(state, `【${getGeneralName(general)}】【神速】额外回合开始：本回合使用牌无距离限制`)
}

/** 候选层用：这名角色此刻是否处于神速的无限距离回合 */
export function shensuNoRangeNow(general: GeneralInstance): boolean {
    return !!general.shensuNoRange
}

/**
 * 判定扩展钩子（乱斗池）：族荀爽【耽道】/ 族荀粲【分钗】。
 * 独立于 judge.ts 之外，避免循环依赖；由 judge.ts / turn-judge-phase.ts 在判定结算时调用。
 */
import { Card, CardSuit, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { generalHasSkill as hasSkill } from '../skill-state'
import { currentPhaseKey } from './base'

/** 分钗（族荀粲）：你的判定牌视为 ♥（首次成为技能目标的异性角色存活）否则视为 ♠ */
export function extraJudgeSuit(state: GameState, judgingGeneral: GeneralInstance, card: Card): CardSuit | undefined {
    if (!hasSkill(judgingGeneral, 'xuncan_zu_fenchai')) return undefined
    const firstIdx = judgingGeneral.fenchaiFirst
    const first = firstIdx === undefined ? undefined : state.generals[firstIdx]
    const alive = judgingGeneral.fenchaiSeen === true && first?.alive === true
    return alive ? CardSuit.HEART : CardSuit.SPADE
}

/** 判定牌结算后的触发：耽道（每名角色首次判定后，你的体力上限 +1） */
export function noteJudgeFinishedHooks(state: GameState, judgingGeneral: GeneralInstance): void {
    const id = judgingGeneral.generalId
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, 'xunshuang_zu_dandao')) continue
        const seen = g.dandaoSeen ?? []
        if (seen.includes(id)) continue
        g.dandaoSeen = [...seen, id]
        g.maxHp += 1
        // 体力上限增加即已损体力值变化：若拥有【佯疾】，记录本阶段供阶段结束时发动
        if (hasSkill(g, 'xunshuang_zu_banji')) {
            g.banjiLossChangedPhase = currentPhaseKey(state)
        }
        addLog(state, `【${getGeneralName(g)}】【耽道】【${getGeneralName(judgingGeneral)}】首次判定，体力上限 +1`)
    }
}
/**
 * 界黄盖 · 诈降（锁定技：失去 1 点体力后摸三张牌；若在其出牌阶段，本阶段红色【杀】
 * 无距离限制、不能被【闪】响应，使用【杀】次数上限 +1）。
 *
 * 原为 `damage.ts` 的模块级 helper，被 `loseHp` 直接调用。`loseHp` 是核心原语，
 * 不能反向 import 技能包，所以本包挂到 `hp-lost-hooks.ts` 的「失去体力后」钩子表上。
 * 时序要点：钩子跑在体力已扣、日志已写之后、濒死判定之前；当 `hp <= 0` 时不能直接摸牌
 * （濒死优先），原来是 push 一条 `huanggai_zhaxiang_draw` 自动执行询问把摸牌排到濒死之后。
 */
import { ResponseType, TurnPhase } from 'sgsoffline-shared'
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { registerHpLostHook } from './hp-lost-hooks'
import { hasSkill } from './base'

function triggerZhaxiang(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'huanggai_zhaxiang')) return
    const idx = state.generals.indexOf(target)
    if (state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === idx) {
        target.extraSlashCount = (target.extraSlashCount ?? 0) + 1
        target.slashRedRangeTurn = true
        target.slashUnavoidableTurn = true
        addLog(state, `【${getGeneralName(target)}】【诈降】本阶段使用红色【杀】无距离限制且不能被【闪】响应，使用【杀】的次数上限+1`)
    }
    if (target.hp > 0) {
        const drawn = drawCards(state, 3)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】【诈降】摸了${drawn.length}张牌`)
        return
    }
    // 濒死优先结算，摸牌排在其后
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: 'huanggai_zhaxiang_draw',
            skillName: '诈降（摸牌）',
            description: '诈降结算：摸3张牌',
            autoExecute: true,
        },
    })
}

registerHpLostHook(10, ({ state, target }) => triggerZhaxiang(state, target))

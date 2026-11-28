import { GameState, TrickCardName } from 'sgsoffline-shared'
import { addLog, getAttackRange } from './game-state'
import { anyoneHasNegate, canRespondNegate, cardDisplayName } from './card-utils'
import { getGeneralName } from './generals'
import { generalHasSkill } from './skill-state'
import type { PendingContext } from './pending-context'

/** 延迟锦囊效果定义 */
export interface DeferredTrickEffect {
    type: string
    userIndex: number
    targetIndex: number
    triggerJizhi: boolean
    extra?: PendingContext
}

/**
 * 在锦囊效果前打开无懈可击窗口。
 * @returns true 表示已打开窗口（效果被延迟），false 表示直接跳过（不开窗口直接执行）
 */
export function pushNegateCheck(
    state: GameState,
    trickCardName: string,
    trickUserIndex: number,
    trickTargetIndex: number,
    trickTargetName: string,
    deferredEffect?: DeferredTrickEffect,
    hasFollowUpResponse?: boolean,
    trickCardId?: string,
): boolean {
    const hasNegate = anyoneHasNegate(state)

    // 伏骑（麹义）：与你距离为1的其他角色不能打出【无懈可击】响应此牌
    const fuqiBlocked = fuqiBlockedIndices(state, trickUserIndex)
    if (fuqiBlocked.length > 0) {
        // 若所有可响应的角色均被伏骑封锁，则无需开窗口
        const stillNegatable = state.generals.some(
            (g, idx) => !fuqiBlocked.includes(idx) && canRespondNegate(state, g),
        )
        if (!stillNegatable) {
            addLog(state, `【伏骑】：与【${getGeneralName(state.generals[trickUserIndex])}】距离为1的角色不能响应${cardDisplayName({ name: trickCardName })}`)
            return false
        }
    }

    // 无论有没有人有无懈都要开窗口（没人有时3秒后自动结算）
    state.negateWindow = {
        trickCardName,
        trickUserIndex,
        trickTargetIndex,
        trickTargetName,
        isCurrentlyNegated: false,
        deferredEffect,
        hasFollowUpResponse: hasFollowUpResponse ?? false,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: hasNegate,
        fuqiBlockedIndices: fuqiBlocked.length > 0 ? fuqiBlocked : undefined,
        trickCardId,
    }

    addLog(state, `询问无懈可击...（${cardDisplayName({ name: trickCardName })} → ${trickTargetName}）`)
    return true
}

/** 伏骑（麹义）：与使用者距离为1的其他角色下标 */
function fuqiBlockedIndices(state: GameState, userIndex: number): number[] {
    const user = state.generals[userIndex]
    if (!user?.alive || !generalHasSkill(user, 'quyi_fuqi')) return []
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== userIndex
            && getAttackRange(user, g, state.generals).distance === 1)
        .map(({ idx }) => idx)
}

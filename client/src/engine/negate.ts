import { CardSuit, GameState, TrickCardName, TrickType, type NegateWindow } from 'sgsoffline-shared'
import { addLog, getAttackRange } from './game-state'
import { anyoneHasNegate, canRespondNegate, cardDisplayName } from './card-utils'
import { getGeneralName } from './generals'
import { generalHasSkill } from './skill-state'
import { findCardAnywhere, virtualCardRegistry } from './game-actions/base'

/**
 * 延迟锦囊效果的自定义附加参数。
 *
 * 只放「跟着这一张锦囊走」的值。**技能私有状态不要挂这里**——那是 `pending.context` 的事；
 * 这个类型之所以独立存在，是因为 `DeferredTrickEffect.extra` 早先直接复用了整张 `PendingContext`，
 * 结果 `PendingContext` 成了万能袋子（`effectLabel` / `trickSuit` 这类压根不是上下文键）。
 */
export interface TrickEffectExtra {
    /** 以牌名代替技能名时的日志标签（逐近弃远借用拆/顺结算等） */
    effectLabel?: string
    /** 出其不意（爬塔模式）：作为判定依据的锦囊花色 */
    trickSuit?: string
    /** 瞒天过海（董昭）：第一个目标结算完后还要依次结算的目标下标 */
    mantianRest?: number[]
    /** 贞烈：这张锦囊对该角色无效 */
    zhenlieCancelled?: boolean
    /** 界贞烈：该角色已放弃发动 */
    wangyi_zhenlie_declined?: boolean
    sourceCardId?: string
    duelCardId?: string
    fireAttackCardId?: string
    /** 下面三个同时也是 `pending.context` 的键：锦囊效果只是把它们带一程 */
    zhanjueUserIndex?: number
    killTargetIndex?: number
    targetIndices?: number[]
    /** 此牌不能被响应（随延迟锦囊效果带到决斗等后续结算） */
    unavoidable?: boolean
}

/** 延迟锦囊效果定义 */
export interface DeferredTrickEffect {
    type: string
    userIndex: number
    targetIndex: number
    triggerJizhi: boolean
    extra?: TrickEffectExtra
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
    /** 此牌不能被响应（如【作威】）：无懈可击同样不能打出，直接不开窗口 */
    unavoidable?: boolean,
): boolean {
    if (deferredEffect && trickCardId && !deferredEffect.extra?.sourceCardId) {
        deferredEffect.extra = { ...(deferredEffect.extra ?? {}), sourceCardId: trickCardId }
    }
    if (unavoidable) {
        if (deferredEffect) deferredEffect.extra = { ...(deferredEffect.extra ?? {}), unavoidable: true }
        return false
    }
    // 坠庭（刘协）：记录被响应锦囊的颜色，供其他群势力角色用同色手牌当【无懈可击】
    // 颜色需要在 anyoneHasNegate 之前算好，否则坠庭的可用牌无法参与“是否有人能无懈”判定
    const trickCard = trickCardId
        ? (findCardAnywhere(state, trickCardId) ?? virtualCardRegistry.get(trickCardId))
        : undefined
    const trickCardColor = trickCard
        ? (trickCard.suit === CardSuit.HEART || trickCard.suit === CardSuit.DIAMOND
            ? 'red'
            : trickCard.suit === CardSuit.SPADE || trickCard.suit === CardSuit.CLUB ? 'black' : undefined)
        : undefined
    // 论世（SP郭嘉）：普通锦囊即将对除使用者以外的目标角色生效时，可用手牌当不可响应无懈
    // 延时锦囊不是普通锦囊；需要对「除使用者以外的目标」生效，自己对自己使用的单目标锦囊不触发
    const delayedTrick = trickCard
        ? trickCard.trickType === TrickType.DELAYED
        : (trickCardName === TrickCardName.OVERINDULGENCE
            || trickCardName === TrickCardName.SUPPLY_SHORTAGE
            || trickCardName === TrickCardName.LIGHTNING)
    const lunshiEligible = !delayedTrick && trickTargetIndex !== trickUserIndex
    const prevWindow = state.negateWindow
    state.negateWindow = {
        trickCardName, trickUserIndex, trickTargetIndex, trickTargetName, trickCardColor,
        lunshiEligible,
        isCurrentlyNegated: false, hasFollowUpResponse: hasFollowUpResponse ?? false,
        passedPlayerIds: [], startedAt: Date.now(), anyoneHasNegate: false,
    } as NegateWindow
    const hasNegate = anyoneHasNegate(state)
    state.negateWindow = prevWindow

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
    const nextWindow: NegateWindow = {
        trickCardName,
        trickUserIndex,
        trickTargetIndex,
        trickTargetName,
        trickCardColor,
        lunshiEligible,
        isCurrentlyNegated: false,
        deferredEffect,
        hasFollowUpResponse: hasFollowUpResponse ?? false,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: hasNegate,
        fuqiBlockedIndices: fuqiBlocked.length > 0 ? fuqiBlocked : undefined,
        trickCardId,
        negateCount: 0,
    }
    // 同一张牌的额外结算（和衷 / 纷势 / 丰姿 / 狭策）：主结算窗口还开着时不能再占 state.negateWindow，
    // 否则主牌 deferredEffect 会被覆盖而不结算。排进主窗口的后续链，主窗口结算完再激活。
    const active = state.negateWindow
    if (active && trickCardId !== undefined && active.trickCardId === trickCardId) {
        active.chainedWindows = [...(active.chainedWindows ?? []), nextWindow]
        return true
    }
    state.negateWindow = nextWindow

    addLog(state, `询问无懈可击...（${cardDisplayName({ name: trickCardName })} → ${trickTargetName}）`)
    return true
}

/**
 * 同一张牌的额外结算（和衷 / 纷势 / 丰姿 / 狭策 / 舍宴追加目标）：
 * 不再重复扣手牌、不进弃牌堆、不再触发集智等「使用时」效果。
 */
export function isExtraTrickResolution(extra?: Record<string, unknown>): boolean {
    return !!(extra && (extra.__sheyanSecond || extra.__hezhongSecond
        || extra.__fenshiSecond || extra.__fengziSecond || extra.__xiaceRepeat))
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

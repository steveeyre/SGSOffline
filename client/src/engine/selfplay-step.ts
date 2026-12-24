/**
 * 自对弈的单步推进，供统率三军 / 欢乐成双 / 斗地主三个入口共用。
 *
 * 一个“步”包含：自动结算、停滞回合续接、无懈窗口、待响应、AI 出牌。
 * 返回 continue 表示本步没有产生出牌决策（调用方不要取 `takePlayTrace`），
 * acted 表示正常推进，stuck 表示再也推不动（由调用方决定是否再兜底一次）。
 */
import { Faction, GamePhase, GameState } from 'sgsoffline-shared'
import { checkAndOpenNegateWindow, negateWindowTimeout, processAutoExecutePending } from './game-actions'
import { aiAct, aiOwnsPending, aiRespond, takeRespondTrace, type RespondTrace } from './local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from './local-match'
import { resumeStalledTurn } from './turn-manager'

// 自对弈入口不经过 createLocalMatch，这里补一次装配（幂等）
import { initGameActions } from './game-actions/lifecycle'
initGameActions()
import { valueFeatures } from './ai-value'

export type SelfPlayStepOutcome = 'continue' | 'acted' | 'stuck'

export interface SelfPlayStepResult {
    outcome: SelfPlayStepOutcome
    /** 本次出牌决策前的公开局面特征（只有开启 withPrior 时存在） */
    prior?: number[]
    /** 出牌动作执行前的回合阶段（turnPhase 原值），供分阶段统计归桶 */
    turnPhase?: string
}

export interface SelfPlayStepOptions {
    /** 出牌前做一次局面快照（价值蒸馏用） */
    onBeforeAct?: (state: GameState) => void
    /** 响应/无懈推演前做一次局面快照（离线决策审计用，不传时零开销） */
    onBeforeRespond?: (state: GameState) => void
    /** 记录局面价值特征；关闭时省去两次特征计算 */
    withPrior?: boolean
    /**
     * 记录本步动作的 6 维特征（价值蒸馏的动作条件口径）。
     * 单独开关而不跟着 `withPrior`：它要多拍两张「全体手牌 + 体力」快照，
     * 只给训练轨迹用，普通对局和竞技场不该付这份成本。
     */
    withActionPrior?: boolean
    /** 进入无懈窗口前先兜底续接停滞回合（欢乐成双 / 斗地主沿用的顺序） */
    resumeBeforeNegate?: boolean
    /** window 区分待响应与无懈窗口：两者同一份 RespondTrace，统计要分开；turnPhase 用于技能归桶 */
    onRespond?: (trace: RespondTrace, window: 'respond' | 'negate', turnPhase: string) => void
}

export function runSelfPlayStep(state: GameState, opts: SelfPlayStepOptions = {}): SelfPlayStepResult {
    // 步开始时先记下回合阶段：无懈/待响应/技能提示都按它归桶
    const turnPhase = state.turnPhase
    processAutoExecutePending(state)
    if (opts.resumeBeforeNegate && resumeStalledTurn(state)) return { outcome: 'continue' }
    checkAndOpenNegateWindow(state)
    if (state.negateWindow) {
        opts.onBeforeRespond?.(state)
        const a = aiAct(state, HUMAN_PLAYER_ID)
        const traceA = takeRespondTrace()
        const b = aiAct(state, AI_PLAYER_ID)
        const traceB = takeRespondTrace()
        const respond = traceA ?? traceB
        if (!a && !b) negateWindowTimeout(state)
        else if (respond) opts.onRespond?.(respond, 'negate', turnPhase)
        return { outcome: 'continue' }
    }

    let progressed = false
    let prior: number[] | undefined
    if (state.phase === GamePhase.PLAYING && state.pendingResponseQueue.length > 0) {
        opts.onBeforeRespond?.(state)
        if (aiOwnsPending(state, HUMAN_PLAYER_ID)) progressed = aiRespond(state, HUMAN_PLAYER_ID)
        else if (aiOwnsPending(state, AI_PLAYER_ID)) progressed = aiRespond(state, AI_PLAYER_ID)
        const respond = takeRespondTrace()
        if (respond) opts.onRespond?.(respond, 'respond', turnPhase)
    } else {
        opts.onBeforeAct?.(state)
        // 视角必须取「真正行动的那一方」：人类坐冷色时不能先按 WARM 拍一张再只在 AI 分支改拍 COOL，
        // 否则冷色每一步的 prior 都是暖色视角，轨迹训练会被系统性反向标签污染（_value-train 注释同源）。
        if (opts.withPrior) {
            const actorFaction = state.activePlayerFaction
                ?? state.generals[state.activeGeneralIndex]?.faction
                ?? Faction.WARM
            prior = valueFeatures(state, actorFaction)
        }
        if (aiAct(state, HUMAN_PLAYER_ID)) {
            progressed = true
        } else {
            if (aiAct(state, AI_PLAYER_ID)) progressed = true
        }
    }
    if (!progressed) {
        // 本步的自动结算可能已经触发主帅阵亡并切到 GAME_OVER；
        // 此时 aiAct 因 phase 不是 PLAYING 返回 false，不能把它误报成 stuck。
        if (state.phase === GamePhase.GAME_OVER) return { outcome: 'continue' }
        return { outcome: 'stuck' }
    }
    return { outcome: 'acted', turnPhase, ...(opts.withPrior ? { prior } : {}) }
}

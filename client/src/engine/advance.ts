/**
 * 单步推进：一次「自动结算 → 无懈窗口 → AI 出牌/响应」的完整尝试。
 *
 * 这一段原先埋在 `local-dispatch` 里，同时混着节奏、store 推送和对局日志；
 * 抽出来是为了让它可以被搬到 Worker 里跑（P1），而主线程只负责节奏与渲染。
 *
 * 约定：
 * - 本模块只碰 `GameState` 与引擎模块，**不 import store / localStorage / match-log**；
 * - 需要写对局日志时用 `beforeAiAct` / `afterAiAct` / `onAiAction` 回调，由调用方决定记不记；
 * - 返回值只回答「这一步有没有推进」，可见性判断（新日志、新特效）留给调用方。
 */
import { Faction, GameMode, GameState, ResponseType } from 'sgsoffline-shared'
import { addLog, checkGameOver } from './game-state'
// 从具体子模块导入，不走 game-actions 桶文件：Worker 里的单步推进不该把整个结算入口拖进来
import { checkAndOpenNegateWindow, processAutoExecutePending } from './game-actions/skill-core'
import { handleRespond, negateWindowTimeout } from './game-actions/respond-tail'
import { resumeStalledTurn } from './turn-manager'
import { aiAct, aiRespond } from './local-ai'
import { pendingCtx } from './pending-context'

export interface AdvanceContext {
    /** 本地玩家 id（人类座位）；`hotseat` 时不跑 AI */
    humanPlayerId: string
    /** AI 玩家 id */
    aiPlayerId: string
    /** 左右手对弈：两边都不跑 AI，只做自动结算 */
    hotseat: boolean
    /** AI 决策前取一份快照（返回给 afterAiAct，调用方用来写对局日志） */
    beforeAiAct?: (state: GameState) => unknown
    /** AI 决策后回调；`token` 是 beforeAiAct 的返回值 */
    afterAiAct?: (state: GameState, token: unknown, logFrom: number) => void
    /** 本步产生了新日志时回调（对局日志的 actions 记录） */
    onAiAction?: (state: GameState, logFrom: number) => void
    /** 异常回调；不传则只吞掉（与原先的 console.warn 等价） */
    onError?: (stage: string, error: unknown) => void
}

/** 局面签名：只比「推进与否」，不比细节，避免每步深比较整个 state（字段与原 `local-dispatch.snapshot` 一致） */
export function stateSignature(state: GameState): string {
    return [
        state.phase,
        state.turnPhase,
        state.activeGeneralIndex,
        state.roundState.roundNumber,
        state.roundState.currentActionStep,
        state.pickState?.pickStep ?? -1,
        state.pickState?.warmPicked.length ?? 0,
        state.pickState?.coolPicked.length ?? 0,
        state.deployState ? `${state.deployState.warmDeployed}/${state.deployState.coolDeployed}` : '-',
        state.pendingResponseQueue.length,
        // 队首换了响应者也算推进（濒死询问/判定介入会在同一位置轮转给下一个人）
        state.pendingResponseQueue[0]
            ? `${state.pendingResponseQueue[0].type}#${state.pendingResponseQueue[0].targetGeneralIndex}`
            : '-',
        state.negateWindow?.startedAt ?? 0,
        state.log.length,
        state.deck.length,
        state.discard.length,
        state.generals.map((g) => `${g.hp}/${g.hand.length}/${g.alive ? 1 : 0}`).join(','),
        state.mode === GameMode.BLOODY_BATTLE
            ? `${state.bloodyBattle?.waitingActorSide ?? '-'}/${state.bloodyBattle?.actedSeats.length ?? 0}/${state.bloodyBattle?.pendingReplace?.stage ?? '-'}/${state.bloodyBattle?.turnAbortedByDeath ? 1 : 0}`
            : '-',
    ].join('|')
}

/**
 * 兜底：某个待响应连续多步毫无进展（技能询问异常、响应目标已离场等）时丢弃该提示，
 * 避免界面只剩一句提示、双方都无法操作。轮到人类操作的提示不受影响。
 */
let stalledPending: { pending: GameState['pendingResponseQueue'][number]; steps: number } | null = null

/** 每局开始时清掉停滞计数（Worker 与主线程各自持有一份，切换驱动方时要清） */
export function resetAdvanceState(): void {
    stalledPending = null
}

/** 指定 AI 操作方（按同阵营判）是否控制该武将 */
function aiControlsGeneral(state: GameState, ctx: AdvanceContext, owner: { playerId: string; faction: Faction } | undefined): boolean {
    if (!owner) return false
    if (owner.playerId === ctx.aiPlayerId) return true
    const aiFaction = state.players[ctx.aiPlayerId]?.faction
    return !!aiFaction && owner.faction === aiFaction
}

/** 血战到底的替补/留牌待响应绝不能被“自动跳过”吞掉，否则座位会停在阵亡状态 */
function isBloodyProtectedPending(state: GameState, pending: GameState['pendingResponseQueue'][number]): boolean {
    return state.mode === GameMode.BLOODY_BATTLE
        && (pending.type === ResponseType.BLOODY_REPLACE_GENERAL || pending.type === ResponseType.BLOODY_KEEP_HAND)
}

function noteStalledPending(state: GameState, ctx: AdvanceContext): void {
    const front = state.pendingResponseQueue[0]
    if (!front) {
        stalledPending = null
        return
    }
    if (isBloodyProtectedPending(state, front)) return
    if (stalledPending?.pending !== front) {
        stalledPending = { pending: front, steps: 0 }
        return
    }
    stalledPending.steps++
    const owner = state.generals[front.targetGeneralIndex]
    const hopeless = !owner || !owner.alive
    if (!hopeless && !aiControlsGeneral(state, ctx, owner)) return
    if (stalledPending.steps < 3) return
    if (front.type === ResponseType.PEACH_SAVE_ASK && owner && owner.alive) {
        // 濒死询问不能被丢弃：按“无人救援”结算，否则该角色会以 0 体力继续行动
        stalledPending = null
        handleRespond(state, owner.playerId, { action: 'skip_all' })
        return
    }
    state.pendingResponseQueue.shift()
    stalledPending = null
    addLog(state, `【${pendingCtx(front).skillName ?? '待操作'}】无法完成，已自动跳过`)
}

/**
 * 推进一步；返回本步是否推进。
 *
 * 顺序与原 `local-dispatch.stepOnce` 完全一致：自动结算 → 停滞回合续接 → 无懈窗口
 * （AI 逐次表态到窗口结算）→ 常规 AI 出牌与响应 → 卡住的提示兜底。
 */
export function advanceOnce(state: GameState, ctx: AdvanceContext): boolean {
    const before = stateSignature(state)
    const fail = (stage: string, error: unknown): void => {
        if (ctx.onError) ctx.onError(stage, error)
        else console.warn(`[advance] ${stage}抛出异常，已跳过`, error)
    }

    processAutoExecutePending(state)
    if (resumeStalledTurn(state)) return stateSignature(state) !== before
    checkAndOpenNegateWindow(state)
    if (state.negateWindow) {
        // 无懈窗口打开时必须让 AI 表态：否则只要有人握着无懈，窗口就永远等不到“放弃”，
        // 人类那边又只有“等待对方决定”，整局就此停住。aiAct 内部只处理窗口本身，不会再动其它 pending。
        // 一次表态可能引出反无懈、再引出新的表态，因此循环到窗口结算或已无可表态者为止。
        if (!ctx.hotseat) {
            for (let guard = 0; guard < 6; guard++) {
                if (!state.negateWindow || !state.negateWindow.anyoneHasNegate) break
                const passedBefore: number = state.negateWindow.passedPlayerIds.length
                try {
                    if (!aiAct(state)) break
                } catch (err) {
                    fail('AI 无懈决策', err)
                    break
                }
                if (state.negateWindow?.passedPlayerIds.length === passedBefore
                    && state.negateWindow?.anyoneHasNegate) break
            }
        }
        // 双方都表态完（或已经没人握有无懈）后立即结算；联网端由 3 秒定时器兜底
        if (state.negateWindow && !state.negateWindow.anyoneHasNegate) {
            negateWindowTimeout(state)
        }
        return stateSignature(state) !== before
    }
    if (!ctx.hotseat) {
        const logFrom = state.log.length
        const frontBefore = state.pendingResponseQueue[0]
        const frontKeyBefore = frontBefore
            ? `${frontBefore.type}#${frontBefore.targetGeneralIndex}#${pendingCtx(frontBefore).dyingGeneralIndex ?? ''}`
            : ''
        const token = ctx.beforeAiAct?.(state)
        try {
            aiAct(state)
        } catch (err) {
            fail('AI 步骤', err)
        }
        ctx.afterAiAct?.(state, token, logFrom)
        if (state.log.length > logFrom) ctx.onAiAction?.(state, logFrom)
        // AI 卡在某个待响应上时，再由 AI 明确回一次；仍未推进则记入停滞计数
        if (frontBefore) {
            const head = state.pendingResponseQueue[0]
            const headKey = head
                ? `${head.type}#${head.targetGeneralIndex}#${pendingCtx(head).dyingGeneralIndex ?? ''}`
                : ''
            if (head && headKey === frontKeyBefore
                && aiControlsGeneral(state, ctx, state.generals[head.targetGeneralIndex])) {
                try {
                    aiRespond(state, ctx.aiPlayerId)
                } catch (err) {
                    fail('AI 响应', err)
                }
            }
        }
        // AI 明知轮到自己、却在这一步里完全无法推进这条询问：直接跳过并留痕，
        // 否则界面会永久停在同一条提示上（人类没有任何按钮可点）。
        if (frontBefore && frontKeyBefore === headKeyOf(state)) {
            const head = state.pendingResponseQueue[0]
            if (head) {
                const stuckOwner = state.generals[head.targetGeneralIndex]
                const ownerIsAi = !stuckOwner || !stuckOwner.alive
                    || aiControlsGeneral(state, ctx, stuckOwner)
                if (ownerIsAi && !isBloodyProtectedPending(state, head)) {
                    if (head.type === ResponseType.PEACH_SAVE_ASK) {
                        // 濒死询问绝不能被丢弃：按“无人救援”结算，否则该角色会以 0 体力继续行动
                        handleRespond(state, stuckOwner?.playerId ?? ctx.aiPlayerId, { action: 'skip_all' })
                    } else {
                        state.pendingResponseQueue.shift()
                        addLog(state, `【${pendingCtx(head).skillName ?? '待操作'}】无法完成，已自动跳过`)
                    }
                }
            }
        }
        noteStalledPending(state, ctx)
    }
    return stateSignature(state) !== before
}

function headKeyOf(state: GameState): string {
    const head = state.pendingResponseQueue[0]
    if (!head) return ''
    return `${head.type}#${head.targetGeneralIndex}#${pendingCtx(head).dyingGeneralIndex ?? ''}`
}

export interface AdvanceLoopOptions {
    /** 最多连续推进多少步（与原 runSteps 的 500 次上限一致） */
    maxSteps?: number
    /** 出牌/技能等可见事件的判定基准 */
    logFrom: number
    fxFrom: number
}

export interface AdvanceLoopResult {
    advanced: boolean
    /** 本段推进后是否出现了新日志（界面上要停一拍） */
    visible: boolean
    /** 本段推进后是否出现了新特效 */
    fx: boolean
    /** 是否已经分出胜负（调用方负责结算流程） */
    over: boolean
    steps: number
}

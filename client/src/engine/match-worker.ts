/**
 * 引擎步进 Worker：把「一步结算」放到别的线程跑，主线程只发局面、收结果。
 *
 * 只搬一步，不搬整个循环。原因：推进循环里夹着主线程专属的活儿——终局判定、
 * 爬塔的每步钩子、出牌停顿（`reveal` / `pace`）、断点续局存档。这些留在原地，
 * 循环里唯一会卡住几秒的调用（AI 搜索）挪出去就够了。
 *
 * 搬过去的代价只有一次结构化拷贝（局面约 53KB，实测 0.1~0.5ms），换来的是
 * 单次最长 8.3s 的主线程冻结变成 0。
 */
import { initGameActions } from './game-actions/lifecycle'
import { advanceOnce } from './advance'
import { exportSessionContext, importSessionContext, type SessionContext } from './session-context'
import { buildAiDecisionRecords } from './decision-records'
import { captureSnapshot, type DecisionInput, type DecisionSnapshot } from './match-log'
import type { GameState } from 'sgsoffline-shared'

export interface EngineStepRequest {
    /** 每次请求的唯一号，主线程靠它丢弃过期结果 */
    token: number
    state: GameState
    context: SessionContext
    humanPlayerId: string
    aiPlayerId: string
    hotseat: boolean
}

export interface EngineStepResponse {
    token: number
    ok: boolean
    advanced: boolean
    state: GameState | null
    context: SessionContext | null
    /** 本次决策产生的记录，主线程按原顺序落库 */
    decisions: DecisionInput[]
    /** 进入宏动作搜索的耗时（没进搜索是 0） */
    searchMs: number
    /** AI 动作对应的日志起点；`recordMatchAction` 用它保持日志时序 */
    matchLogFrom: number | null
    ms: number
    error?: string
}

interface WorkerScope {
    postMessage(message: unknown): void
    addEventListener(type: 'message', listener: (event: { data: EngineStepRequest }) => void): void
}

// Worker 里没有主线程的装配流程，模块求值时补一次（幂等）
initGameActions()

/**
 * 一步结算的纯入口：监听器与检查共用。
 * 抽出来是为了能在 Node 里直接比对"Worker 侧算的一步"与"主线程算的一步"。
 */
export function handleStepRequest(req: EngineStepRequest): EngineStepResponse {
    const startedAt = performance.now()
    const state = req.state
    let snapshot: DecisionSnapshot | null = null
    const decisions: DecisionInput[] = []
    let searchMs = 0
    let matchLogFrom: number | null = null
    try {
        // 明牌记忆、随机游标这些不在局面里，落线程时必须重新装回去
        importSessionContext(state, req.context)
        const advanced = advanceOnce(state, {
            humanPlayerId: req.humanPlayerId,
            aiPlayerId: req.aiPlayerId,
            hotseat: req.hotseat,
            // 必须把快照**返回**出去：advanceOnce 用它当 token 原样传回 afterAiAct，
            // 写成块语句的 `{ snapshot = ... }` 会让 token 变 undefined，决策记录全丢
            beforeAiAct: () => (snapshot = captureSnapshot(state)),
            afterAiAct: (next, token, logFrom) => {
                if (!token || !snapshot) return
                const batch = buildAiDecisionRecords(next, snapshot, logFrom)
                decisions.push(...batch.inputs)
                searchMs += batch.searchMs
            },
            onAiAction: (_next, logFrom) => { matchLogFrom = logFrom },
        })
        return {
            token: req.token,
            ok: true,
            advanced,
            state,
            context: exportSessionContext(state),
            decisions,
            searchMs,
            matchLogFrom,
            ms: performance.now() - startedAt,
        }
    } catch (err) {
        // 出错的这步由主线程本地重算：宁可慢一次，也不能让对局走到半截
        return {
            token: req.token,
            ok: false,
            advanced: false,
            state: null,
            context: null,
            decisions: [],
            searchMs: 0,
            matchLogFrom: null,
            ms: performance.now() - startedAt,
            error: err instanceof Error ? `${err.message}` : String(err),
        }
    }
}

// 检查里也 import 这个文件，Node 下没有 `self`，跳过监听即可
const scope = typeof self === 'undefined' ? null : (self as unknown as WorkerScope)
if (scope) {
    scope.addEventListener('message', (event) => {
        scope.postMessage(handleStepRequest(event.data))
    })
}

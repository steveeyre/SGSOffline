/**
 * 前瞻推演基座：采样世界、对手响应节点、rollout 与 expectimax，以及 ISMCTS 根搜索。
 *
 * 这里只做「假装打一步再算分」，不改变真实对局；推演期间对审计、补丁、
 * 随机游标、trace 的静音与恢复由调用方（local-ai）通过注入实现，这样本模块
 * 不反向依赖 local-ai 的模块级可变状态。
 *
 * 名字：内容不只是 MCTS（类型基座 + 注入 + 克隆 + 采样 + rollout +
 * expectimax 都在这里，真正的 ISMCTS 树在 `ai-ismcts.ts`）。
 */
import {
    ActionUnitType,
    EquipSlot,
    Faction,
    GamePhase,
    GameState,
    ResponseType,
    SeatRole,
    TurnPhase,
    isSpireVariant,
} from 'sgsoffline-shared'
import { checkGameOver, getActiveGeneral, getAttackRange } from './game-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { isDeclineResponseData, pendingIsMandatory } from './ask-policy'
import { forcedRespondPayload } from './ai-forced-respond'
import { chooseActionUnit } from './turn-manager'
import { cardUseInfo } from './legal-actions'
import { getRandomCursor, setRandomCursor } from './rng'
import { beginDecision, endDecision, setAuditMuted } from './ai-audit'
import {
    applyChoicePatches,
    experimentOn,
    hasHookRules,
    noteExperiment,
    pickBestChoice,
    setVariantMuted,
    type Choice,
} from './ai-variant'
import {
    combineBranches,
    ismctsBudget,
    macroOf,
    opponentWeights,
    responseBeliefKind,
    type OpponentModel,
} from './ai-pimc'
import { ismcts, type IsmctsResult } from './ai-ismcts'
import { leafScore, logistic, valueLogit, winProbToScore } from './ai-value'
import { exportDeckTop, exportMemory, guessHand, importDeckTop, importMemory } from './ai-memory'
import { exportDeclines, exportSurplus, importDeclines, importSurplus } from './public-events'
import { determinizeUnknown } from './ai-determinize'
import { stealableEquipSlots } from './general-playbook'
import type { ActionEstimate, PlanKind } from './ai-policy'

export type GeneralView = GameState['generals'][number]

export type PlayAction =
    | { kind: 'card'; cardId: string; targetIndices: number[]; extra?: Record<string, unknown> }
    | { kind: 'skill'; skillId: string; targetIndices?: number[]; cardIds?: string[]; extra?: Record<string, unknown> }

/** 搜索候选：一条可以直接执行并回放评分的出牌选项 */
export interface CollectedPlayOption {
    key: string
    score: number
    plans: PlanKind[]
    value: ActionEstimate
    run: () => unknown
}

/** 推演期间的 trace 快照：推演结束后原样还原，避免污染真实对局的复盘 */
export interface AiTraceSnapshot {
    play: unknown
    skill: unknown
    respond: unknown
    draft: unknown[]
    collected: unknown
}

type AnyFn = (...args: any[]) => any

export interface AiMctsDeps {
    isEnemy: AnyFn
    equippedCards: AnyFn
    equipCardValue: AnyFn
    keepValue: AnyFn
    pickDodge: AnyFn
    aiAct: AnyFn
    aiRespond: AnyFn
    aiPlayOne: AnyFn
    handleRespond: AnyFn
    handleNegateRespond: AnyFn
    handleUseCard: AnyFn
    handleUseSkill: AnyFn
    processAutoExecutePending: AnyFn
    checkAndOpenNegateWindow: AnyFn
    negateWindowTimeout: AnyFn
    setRejectedActionsMuted: AnyFn
    snapshotTraces: () => AiTraceSnapshot
    resetTraces: () => void
    restoreTraces: (snapshot: AiTraceSnapshot) => void
    resetCollected: () => void
    takeCollected: () => CollectedPlayOption[]
    bumpRolloutDepth: () => void
    dropRolloutDepth: () => void
    bumpRolloutSteps: () => void
    addCloneMs: (ms: number) => void
    bumpCloneCount: () => void
    bumpRespondBranch: () => void
}

let deps: AiMctsDeps

export function initAiMcts(d: AiMctsDeps): void {
    deps = d
}

/**
 * 应答负载出口（陪练桥用）。
 *
 * 装一个函数后，`finishRespond` 在把负载交给 `handleRespond` 之前会先问它：
 * 返回一个对象就替换掉原负载，返回 `undefined` 就照原样发。默认不装。
 *
 * 为什么放在这里：冻结旧版本当陪练需要让**一侧**的应答由另一个进程（旧代码）给出，
 * 而决策负载的构造散落在 `aiRespond` 的各个分支里，没有一个统一的出口。
 * `finishRespond` 是唯一必经之路，且对局外/推演内的调用都走它，改一处就够。
 */
export type RespondOverride = (
    state: GameState,
    playerId: string,
    payload: Record<string, unknown>,
) => Record<string, unknown> | undefined

let respondOverride: RespondOverride | null = null

export function respondKeyOf(pendingType: string, payload: Record<string, unknown>): string {
    if (typeof payload.cardId === 'string') return `${pendingType}:card`
    if (typeof payload.skillId === 'string') return `${pendingType}:skill:${payload.skillId}`
    if (typeof payload.action === 'string') return `${pendingType}:${payload.action}`
    const ranks = payload.topCardIds as unknown
    if (Array.isArray(ranks) && ranks.length > 0) return `${pendingType}:arrange`
    const multi = payload.targetIndices as unknown
    if (Array.isArray(multi) && multi.length > 0) return `${pendingType}:targets`
    if (payload.targetIndex !== undefined) return `${pendingType}:target`
    const picked = payload.cardIds as unknown
    if (Array.isArray(picked) && picked.length > 0) return `${pendingType}:card`
    return `${pendingType}:decline`
}

/**
 * 响应阶段的补丁接入点。
 *
 * 只有「规则 AI 已经选定一个动作，还允许改掉」的场景才暴露成候选：
 * 出闪 / 用杀响应 / 救人。每个场景给出当前选择与放弃两个候选，
 * 补丁可以否决或改分。
 *
 * 没有响应的补丁时原样返回，payload 一字不动 —— 这是等价性要求：
 * 不带补丁跑出来的对局必须与扩展前逐局一致。
 */
export function applyRespondPatches(
    dc: ReturnType<typeof beginDecision>,
    pendingType: string,
    payload: Record<string, unknown>,
    state: GameState,
    targetIndex: number,
): void {
    if (!dc) return
    if (!hasHookRules(dc, 'respond')) return
    const current = respondKeyOf(pendingType, payload)
    const declineKey = `${pendingType}:decline`
    const choices: Choice[] = [
        { ruleId: current, score: 60 },
        { ruleId: declineKey, score: 50 },
    ]
    const g = state.generals[targetIndex]
    const patched = applyChoicePatches(dc, 'respond', choices)
    const best = pickBestChoice(patched)
    if (!best || best.ruleId === current) return
    // 补丁把结论改成放弃：清掉当前动作
    if (best.ruleId === declineKey) {
        for (const key of ['cardId', 'skillId', 'action', 'topCardIds', 'targetIndices', 'targetIndex', 'cardIds']) {
            delete payload[key]
        }
        if (g && (pendingType === ResponseType.DODGE || pendingType === ResponseType.AOE_DODGE
            || pendingType === ResponseType.PEACH_SAVE_ASK)) {
            payload.action = 'decline'
        }
        return
    }
    // 补丁把结论改成另一个具名动作（例如放弃 → 出闪），只处理能直接映射到 cardId 的情形
    if (current.endsWith(':decline') && !best.ruleId.endsWith(':decline')) {
        // 闪响应没有合法闪可用时（完杀把红色基本牌收走、分敌只许展示过的牌）不能拿
        // hand[0] 顶替——那是随手一张无关牌，结算层会直接拒
        const isDodgePending = pendingType === ResponseType.DODGE || pendingType === ResponseType.AOE_DODGE
        const cardId = best.ruleId.endsWith(':card')
            ? (deps.pickDodge(state, targetIndex) ?? (isDodgePending ? undefined : g?.hand[0]?.id))
            : undefined
        if (cardId) {
            delete payload.action
            payload.cardId = cardId
        }
    }
}

/**
 * 拆/顺/寒冰剑该拿走哪个牌位。
 *
 * 旧行为固定取「武器→防具→坐骑」里第一个存在的牌位；开实验后改按保留价值挑最高的一张。
 * 两套实现都保持在这里，A/B 期间才能让同一个种子只在一方改变决策。
 */
export function stealSlotOf(
    state: GameState,
    playerId: string,
    victim: GeneralView,
): EquipSlot | undefined {
    // 取第一件可偷的装备（按装备位顺序）；按价值挑槽位的实验从没有 A/B 证据，已删除
    return stealableEquipSlots(victim)[0]
}

export function finishRespond(state: GameState, playerId: string, payload: Record<string, unknown>): boolean {
    const pending = state.pendingResponseQueue[0]
    const before = stateDigest(state)
    const swapped = respondOverride?.(state, playerId, payload)
    if (swapped) payload = swapped
    let result = deps.handleRespond(state, playerId, payload)
    if (result && 'error' in result) {
        const ctx = pending?.context
        const mandatory = !!pending && pendingIsMandatory(pendingCtx(pending))
        console.warn('[local-ai] 首个负载被拒绝，改发放弃', {
            type: pending?.type,
            skillId: ctx?.skillId,
            count: ctx?.count,
            error: result.error,
            payload,
            mandatory,
        })
        if (pending && mandatory) {
            // 方案 A：强制窗不接受放弃（引擎会再拒），改发一个合法强制应答
            const forced = forcedRespondPayload(state, pending)
            result = forced ? deps.handleRespond(state, playerId, forced) : result
            if (result && 'error' in result) {
                console.warn('[local-ai] 强制窗未找到合法应答，强制跳过以避免卡死', {
                    type: pending.type,
                    skillId: ctx?.skillId,
                    error: result.error,
                    forced,
                })
                if (state.pendingResponseQueue[0] === pending) state.pendingResponseQueue.shift()
                return true
            }
        } else {
            result = deps.handleRespond(state, playerId, { action: 'decline' })
            if (result && 'error' in result) {
                console.warn('[local-ai] 放弃也被拒绝，强制跳过以避免卡死', { type: pending?.type, error: result.error })
                if (state.pendingResponseQueue[0] === pending) state.pendingResponseQueue.shift()
                return true
            }
        }
    }
    // 兜底：响应未推进任何状态（引擎侧异常分支）时强制跳过该 pending，避免单机卡死
    if (pending && state.pendingResponseQueue[0] === pending && stateDigest(state) === before) {
        const ctx = pending.context as PendingContext | undefined
        // 带上 skillId 与阶段：只报 type 时「哪一技能、在哪个阶段卡住」无从定位，
        // 这条警告此前在 200 局竞技场里出现 24 次都没有线索。
        console.warn('[local-ai] 响应未推进状态，强制跳过以避免卡死', {
            type: pending.type,
            skillId: ctx?.skillId,
            phase: state.turnPhase,
            payload,
        })
        state.pendingResponseQueue.shift()
    }
    return true
}

/** 状态摘要：用于判断一次响应是否真的推进了对局（不参与决策，仅兜底） */
function stateDigest(state: GameState): string {
    const pending = state.pendingResponseQueue[0]
    return [
        state.turnPhase,
        state.activeGeneralIndex,
        state.pendingResponseQueue.length,
        pending ? `${pending.type}:${pending.targetGeneralIndex}` : '-',
        state.deck.length,
        state.discard.length,
        state.log.length,
        state.generals
            .map((g) => `${g.hp}/${g.hand.length}/${g.alive ? 1 : 0}/${deps.equippedCards(g).length}/${g.judgeZone.length}`)
            .join(','),
    ].join('|')
}

/** 行动单元选择 */
function aiChooseUnitRaw(state: GameState, playerId: string): boolean {
    const rs = state.roundState
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false
    const secondMover = rs.firstMover === Faction.WARM ? Faction.COOL : Faction.WARM

    const flanksAlive = state.generals.some(
        (g) => g.faction === aiFaction && g.seatRole !== SeatRole.COMMANDER && g.alive
    )
    // 自对弈统计：边锋先行动（第 1 大回合先手方只能选主帅）胜率高出约 8%
    if (rs.currentActionStep === 0 && aiFaction === rs.firstMover) {
        const unit = flanksAlive && rs.roundNumber > 1 ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
        return chooseActionUnit(state, playerId, unit, flankOrder(state, aiFaction)) === undefined
    }
    if (rs.currentActionStep === 2 && aiFaction === secondMover) {
        const unit = flanksAlive ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
        return chooseActionUnit(state, playerId, unit, flankOrder(state, aiFaction)) === undefined
    }
    if ((rs.currentActionStep === 4 || rs.currentActionStep === 5) && state.activeGeneralIndex < 0) {
        const expected = rs.currentActionStep === 4 ? rs.firstMover : secondMover
        if (aiFaction !== expected) return false
        // 第一个单元选过边锋后，剩下的是主帅
        const usedFlanks = rs.currentActionStep === 4 ? rs.firstMoverChoice : rs.secondMoverChoice
        const unit = usedFlanks === ActionUnitType.FLANKS ? ActionUnitType.COMMANDER : ActionUnitType.FLANKS
        return chooseActionUnit(state, playerId, unit, flankOrder(state, aiFaction)) === undefined
    }
    return false
}

export function aiChooseUnit(state: GameState, playerId: string): boolean {
    // 爬塔按存活座次逐个行动，没有统率三军的行动单元选择
    if (isSpireVariant(state.variant)) return false
    const dc = beginDecision(state, playerId, 'unit')
    const progressed = aiChooseUnitRaw(state, playerId)
    if (progressed) {
        endDecision(dc, 'unit', `unit:${state.currentActionUnit ?? 'unknown'}`, [], {
            round: state.roundState?.roundNumber ?? 0,
            actionStep: state.roundState?.currentActionStep ?? 0,
            firstMover: state.roundState?.firstMover ?? null,
        })
    }
    return progressed
}

function flankOrder(state: GameState, faction: Faction): number[] {
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.faction === faction && g.alive && g.seatRole !== SeatRole.COMMANDER)
        .map(({ index }) => index)
}

export function distanceTo(state: GameState, from: GeneralView, to: GeneralView): number {
    return getAttackRange(from, to, state.generals).distance
}

/** 结算方向：从施放者出发，让指定一方紧接其后先结算（逆时针 = 下标递增） */
export function pickDirection(state: GameState, casterIndex: number, allyFirst: boolean): 'clockwise' | 'counterclockwise' {
    const alive = state.generals.filter((g) => g.alive)
    const caster = state.generals[casterIndex]
    const i = alive.indexOf(caster)
    if (!caster || i < 0 || alive.length < 2) return 'counterclockwise'
    const nextIsAlly = alive[(i + 1) % alive.length].faction === caster.faction
    return nextIsAlly === allyFirst ? 'counterclockwise' : 'clockwise'
}


/**
 * 牌堆与弃牌堆里还剩多少张牌可摸。
 *
 * 摸牌类动作会先把自身放进弃牌堆再摸牌；两堆都空时 ensureDeck 会把它洗回牌堆
 * 并当场摸回手里 —— 净收益为 0，却仍按“摸到 N 张”估值，AI 于是在同一出牌阶段
 * 里无限重复（seed 3370 的【无中生有】循环了 2.8 万次，一局拖到 60000 步）。
 */
export function spareDraws(state: GameState): number {
    return state.deck.length + state.discard.length
}

// ─────────────────────────────────────────────────────────────
// 轻量前瞻：只给“规则分看不出高下”的高影响候选推演几步
// ─────────────────────────────────────────────────────────────

export const ROLLOUT_PLIES = 2
export const ROLLOUT_SAMPLES = 6
export const ROLLOUT_TIE_WINDOW = 6
export const ROLLOUT_MAX_CANDIDATES = 3
/** 价值先验只在规则分接近时改排序；胜率差达到阈值才换人 */
// 6 → 80（F-363 / F-364）：窗口 6 只覆盖约 0.3 个出牌决策/局，先验几乎没机会说话。
// 扫描口径：同一基线、每档 2400 局、候选只挂处理组。窗口 40 曾使 5595 局合并 51.73%（p≈0.010）；
// 再把 80 与 40 对打，两批 4796 局合并 **52.84%**（p≈8.6e-5，Elo +19.7）；20 与 160 都回到 50% 附近。
// 结论：80 是当前最优点，160 已经不涨（更多候选只带来更多噪声）。
export const VALUE_TIE_WINDOW = 80
export const VALUE_MAX_CANDIDATES = 3
export const VALUE_SWAP_MARGIN = 0.002
/**
 * 局面只由普通对象、数组与原始值组成，手写递归克隆比 structuredClone 快 2–5 倍。
 * 非普通对象（Date/Map 等）交给 structuredClone，保证与原先语义一致。
 */
function clonePlain<T>(value: T): T {
    if (value === null || typeof value !== 'object') return value
    if (Array.isArray(value)) {
        const out = new Array(value.length)
        for (let i = 0; i < value.length; i++) {
            if (i in value) out[i] = clonePlain(value[i])
        }
        return out as unknown as T
    }
    const proto = Object.getPrototypeOf(value)
    if (proto === Object.prototype || proto === null) {
        const out: Record<string, unknown> = {}
        const keys = Object.keys(value)
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i]
            out[key] = clonePlain((value as Record<string, unknown>)[key])
        }
        return out as T
    }
    const fallback = (globalThis as { structuredClone?: <U>(v: U) => U }).structuredClone
    if (!fallback) throw new Error('unsupported clone target')
    return fallback(value)
}

export function cloneGameState(state: GameState): GameState | null {
    try {
        return clonePlain(state)
    } catch {
        return null
    }
}



function evaluateRollout(state: GameState, faction: Faction): number {
    const over = checkGameOver(state)
    if (over.over) return over.winnerFaction === faction ? 10000 : -10000
    // 叶节点评估统一交给 ai-value.leafScore；新增特征默认关闭，
    // 打开后才是行为改动，用补丁 leaf_features 做成对 A/B。
    // 接学出来的胜率模型（原 value_net）从没有证据，已删除，叶分只走结构分。
    const features = experimentOn(faction, 'leaf_features')
    if (experimentOn(faction, 'leaf_value_model')) {
        // P5c 离线校准：valueLogit 在真实快照上的 Brier/log-loss/AUC 明显优于旧结构叶分；
        // 先用实验开关隔离，未过决策/对局验证前不改变默认路径。
        return winProbToScore(logistic(valueLogit(state, faction)))
    }
    return leafScore(state, faction, { keepValue: deps.keepValue, equipValue: deps.equipCardValue },
        { endgame: features, tempo: features })
}

/** 用真实 AI 在采样局面上推进若干步；与自对弈主循环保持同样的顺序 */
function advanceRollout(state: GameState, maxPlies: number): void {
    const players = [...new Set(state.generals.map((g) => g.playerId))]
    for (let ply = 0; ply < maxPlies; ply++) {
        if (state.phase === GamePhase.GAME_OVER || checkGameOver(state).over) return
        deps.bumpRolloutSteps()
        deps.processAutoExecutePending(state)
        deps.checkAndOpenNegateWindow(state)
        if (state.negateWindow) {
            let acted = false
            for (const id of players) {
                if (deps.aiAct(state, id)) {
                    acted = true
                    break
                }
            }
            if (!acted) deps.negateWindowTimeout(state)
            continue
        }
        const pending = state.pendingResponseQueue[0]
        if (pending) {
            const owner = state.generals[pending.targetGeneralIndex]?.playerId
            if (!owner) return
            deps.aiRespond(state, owner)
            continue
        }
        let progressed = false
        for (const id of players) {
            if (deps.aiAct(state, id)) {
                progressed = true
                break
            }
        }
        if (!progressed) return
    }
}

export function applyPlayAction(state: GameState, playerId: string, action: PlayAction): boolean {
    // 方向类锦囊（桃园 / 五谷）的结算方向依赖「执行时」的存活顺序。
    // 离线重放只能存静态动作，所以 extra.direction 允许写成 'auto'，
    // 在这里按当时的局面求值——与规则层 run 闭包里的 pickDirection 同一时点、同一口径。
    // 不带 'auto' 的动作行为不变。
    let extra = action.extra
    if (extra && extra.direction === 'auto') {
        // 用 activeGeneralIndex 而不是按 playerId 找：三军模式一个玩家控制三名武将，
        // findIndex 会拿到这一方的第一名，方向就从错的人算起。
        extra = { ...extra, direction: pickDirection(state, state.activeGeneralIndex, true) }
    }
    if (action.kind === 'card') {
        const info = cardUseInfo(state, playerId, action.cardId)
        const recastingAction = (extra as Record<string, unknown> | undefined)?.recast === true
        if (!info.usable && !info.responseOnly && !recastingAction) return false
        if (!recastingAction && info.targets.length > 0 && (action.targetIndices ?? []).length === 0) return false
    }
    const result = action.kind === 'card'
        ? deps.handleUseCard(state, playerId, {
            cardId: action.cardId,
            targetIndices: action.targetIndices,
            extra,
        })
        : deps.handleUseSkill(state, playerId, {
            skillId: action.skillId,
            targetIndices: action.targetIndices,
            cardIds: action.cardIds,
            extra,
        })
    return !(result && 'error' in result)
}

function timedClone(state: GameState): GameState | null {
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const clone = cloneGameState(state)
    deps.addCloneMs((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)
    deps.bumpCloneCount()
    return clone
}

/**
 * 采样一个未知世界：克隆局面并把敌方暗牌与牌堆重洗。
 * 同一采样下标只做一次，供多条宏线共用，避免每条线重复洗牌。
 */
export function sampleWorld(
    state: GameState,
    playerId: string,
    knownIds: Set<string>[],
    seed: number,
    belief: boolean,
): GameState | null {
    const world = timedClone(state)
    if (!world) return null
    importDeclines(world, exportDeclines(state))
    importSurplus(world, exportSurplus(state))
    importDeckTop(world, exportDeckTop(state))
    determinizeUnknown(world, playerId, knownIds, seed, belief)
    return world
}

/**
 * 在采样世界里执行一个候选动作，再推进若干步后打分。
 *
 * 推演期间必须隔离所有模块级副作用：审计录制、补丁命中、拒绝计数、决策快照、
 * 以及全局随机游标。否则一次“假装出牌”会污染真实对局的复盘与随机序列。
 *
 * 传入 `world` 时只克隆该采样世界、不再重新洗牌：多条宏线共享同一批世界，
 * 分数差异只来自动作本身。
 */
export function withSampledWorld(
    state: GameState,
    playerId: string,
    knownIds: Set<string>[],
    seed: number,
    act: (clone: GameState) => boolean,
    options: {
        plies?: number
        belief?: boolean
        /** 已洗好牌的共享采样世界 */
        world?: GameState
        /** 直接消耗 world（最后一条线用），省掉一次克隆 */
        consumeWorld?: boolean
        /** 覆盖默认的局面评分（价值先验用它读取公开特征概率） */
        evaluate?: (clone: GameState) => number
        /**
         * 根动作执行完、推进之前的分支点：返回非 null 时直接采用它的值，
         * 不再走无分支的推进。对手响应节点用它把「响应 / 放弃」显式展开。
         */
        probe?: (clone: GameState) => number | null
    } = {},
): number | null {
    const faction = state.players[playerId]?.faction
    if (!faction) return null
    const clone = options.world && options.consumeWorld ? options.world : timedClone(options.world ?? state)
    if (!clone) return null
    const savedTraces = deps.snapshotTraces()
    const savedCursor = getRandomCursor()
    deps.resetTraces()
    deps.bumpRolloutDepth()
    setAuditMuted(true)
    setVariantMuted(true)
    deps.setRejectedActionsMuted(true)
    try {
        importMemory(clone, exportMemory(state))
        importDeclines(clone, exportDeclines(state))
        importSurplus(clone, exportSurplus(state))
        importDeckTop(clone, exportDeckTop(state))
        if (!options.world) {
            determinizeUnknown(clone, playerId, knownIds, seed, options.belief === true)
        }
        setRandomCursor(seed)
        if (!act(clone)) return null
        if (options.probe) {
            const probed = options.probe(clone)
            if (probed !== null) return probed
        }
        advanceRollout(clone, options.plies ?? ROLLOUT_PLIES)
        return options.evaluate ? options.evaluate(clone) : evaluateRollout(clone, faction)
    } catch (err) {
        console.warn('[local-ai] 前瞻推演失败', err)
        return null
    } finally {
        deps.dropRolloutDepth()
        setRandomCursor(savedCursor)
        setAuditMuted(false)
        setVariantMuted(false)
        deps.setRejectedActionsMuted(false)
        deps.restoreTraces(savedTraces)
    }
}

export function rolloutAction(
    state: GameState,
    playerId: string,
    action: PlayAction,
    knownIds: Set<string>[],
    seed: number,
    options: { plies?: number; belief?: boolean; world?: GameState; consumeWorld?: boolean } = {},
): number | null {
    return withSampledWorld(state, playerId, knownIds, seed,
        (clone) => applyPlayAction(clone, playerId, action), options)
}

/** 响应/无懈候选在一个采样世界里的推演结果 */
export function rolloutRespond(
    state: GameState,
    playerId: string,
    payload: Record<string, unknown>,
    knownIds: Set<string>[],
    seed: number,
    options: { plies?: number; belief?: boolean } = {},
): number | null {
    return withSampledWorld(state, playerId, knownIds, seed, (clone) => {
        const result = deps.handleRespond(clone, playerId, payload)
        return !(result && 'error' in result)
    }, options)
}

export function rolloutNegate(
    state: GameState,
    playerId: string,
    payload: { cardId?: string; generalIndex: number },
    knownIds: Set<string>[],
    seed: number,
    options: { plies?: number; belief?: boolean } = {},
): number | null {
    return withSampledWorld(state, playerId, knownIds, seed, (clone) => {
        const result = deps.handleNegateRespond(clone, playerId, payload)
        return !(result && 'error' in result)
    }, options)
}

// ─────────────────────────────────────────────────────────────
// 对手响应节点：一层确定化 expectimax
// ─────────────────────────────────────────────────────────────

/**
 * 根动作之后紧邻的敌方响应窗口。
 *
 * 只认「闪 / 杀响应 / 桃救」这几类会直接决定这一击是否兑现的询问；
 * 技能选择、无懈链、牌堆顺序交给规则层与采样世界承担，不在这一层展开，
 * 否则分支数会随响应类型爆炸。
 */
function opponentResponseWindow(
    state: GameState,
    faction: Faction,
): { ownerId: string; targetIndex: number; kind: 'dodge' | 'slash' | 'peach' } | null {
    if (state.negateWindow) return null
    const pending = state.pendingResponseQueue[0]
    if (!pending) return null
    const kind = responseBeliefKind(pending.type)
    if (!kind) return null
    const g = state.generals[pending.targetGeneralIndex]
    if (!g?.alive || g.faction === faction || !g.playerId) return null
    return { ownerId: g.playerId, targetIndex: pending.targetGeneralIndex, kind }
}

/**
 * 在「根动作已执行」的采样局面上展开对手响应节点。
 *
 * 分支 A 让敌方按规则自行决定（有牌时通常出牌），分支 B 强制放弃；
 * 两支各自推进到叶节点，再按对手模型加权（average 用持牌信念，
 * worst 取两支里对我方最不利的那个）。
 *
 * 机会节点由采样世界承担：牌序与未知手牌在 sampleWorld 里已经定好，
 * 跨世界求期望就是 PIMC 对机会节点的标准处理，不必在树里再展开摸牌。
 */
function responseNodeValue(
    clone: GameState,
    playerId: string,
    faction: Faction,
    seed: number,
    plan: { plies: number; model: OpponentModel },
): number | null {
    const window = opponentResponseWindow(clone, faction)
    if (!window) return null
    const hold = guessHand(clone, playerId, window.targetIndex).atLeastOne(window.kind)
    const [actWeight, declineWeight] = opponentWeights(hold, plan.model)
    // 两支都没有权重说明这个询问根本不会有响应，直接返回 null 走无分支推演
    if (actWeight <= 0 && declineWeight <= 0) return null
    const declined = timedClone(clone)
    if (!declined) return null
    // 两支用不同的固定游标，保证同一种子下分支结果可复现
    setRandomCursor((seed ^ 0x5bf03635) >>> 0)
    deps.aiRespond(clone, window.ownerId)
    advanceRollout(clone, plan.plies)
    const actValue = evaluateRollout(clone, faction)
    setRandomCursor((seed ^ 0x27d4eb2f) >>> 0)
    deps.handleRespond(declined, window.ownerId, { action: 'decline' })
    advanceRollout(declined, plan.plies)
    const declineValue = evaluateRollout(declined, faction)
    deps.bumpRespondBranch()
    return combineBranches([actValue, declineValue], [actWeight, declineWeight], plan.model)
}

/** 带对手响应节点的推演：根动作 → 响应节点（两支）→ 叶节点 */
export function expectimaxRollout(
    state: GameState,
    playerId: string,
    action: PlayAction,
    knownIds: Set<string>[],
    seed: number,
    options: { plies: number; model: OpponentModel; world?: GameState; consumeWorld?: boolean },
): number | null {
    const faction = state.players[playerId]?.faction
    if (!faction) return null
    return withSampledWorld(state, playerId, knownIds, seed,
        (clone) => applyPlayAction(clone, playerId, action),
        {
            plies: options.plies,
            belief: true,
            world: options.world,
            consumeWorld: options.consumeWorld,
            probe: (clone) => responseNodeValue(clone, playerId, faction, seed, options),
        })
}

// ─────────────────────────────────────────────────────────────
// ISMCTS 原型：主回合出牌的信息集树
// ─────────────────────────────────────────────────────────────

/** 当前局面是否是我方的出牌决策点（没有待结算的响应与无懈窗口） */
function ownsTurnDecision(state: GameState, playerId: string): boolean {
    if (state.negateWindow || state.pendingResponseQueue.length > 0) return false
    const active = getActiveGeneral(state)
    return !!active && active.playerId === playerId && state.turnPhase === TurnPhase.ACTION
}

/**
 * 推进到我方本回合的下一个出牌决策点。
 *
 * 只在本回合内推进：行动权一旦交给对手就返回 false，这次模拟止于叶节点——
 * 对手回合的完整展开属于 PIMC 已有的采样推演，不在这棵树的深度里。
 */
function advanceToOwnDecision(state: GameState, playerId: string, maxPlies: number): boolean {
    const players = [...new Set(state.generals.map((g) => g.playerId))]
    for (let ply = 0; ply < maxPlies; ply++) {
        if (state.phase === GamePhase.GAME_OVER || checkGameOver(state).over) return false
        if (ownsTurnDecision(state, playerId)) return true
        deps.processAutoExecutePending(state)
        deps.checkAndOpenNegateWindow(state)
        if (state.negateWindow) {
            let acted = false
            for (const id of players) {
                if (deps.aiAct(state, id)) {
                    acted = true
                    break
                }
            }
            if (!acted) deps.negateWindowTimeout(state)
            continue
        }
        const pending = state.pendingResponseQueue[0]
        if (pending) {
            const owner = state.generals[pending.targetGeneralIndex]?.playerId
            if (!owner) return false
            deps.aiRespond(state, owner)
            continue
        }
        const active = getActiveGeneral(state)
        if (!active || active.playerId !== playerId) return false
        if (!deps.aiAct(state, playerId)) return false
    }
    return false
}

/**
 * 深层节点的候选：按宏线（集火 / 蓄防 / 控制 / 过牌）归并。
 *
 * 深层用宏线而不是具体牌作为动作抽象，是因为不同采样世界里的手牌不一样：
 * 具体牌换一个世界就不存在，会让树节点在不同世界里指向不同动作（非局部性）。
 * 宏线在任何世界里都能落到一个具象动作上。
 */
function deepMacroChoices(state: GameState, playerId: string): Array<CollectedPlayOption & { macro: string }> {
    deps.resetCollected()
    try {
        deps.aiPlayOne(state, playerId, true)
    } catch (err) {
        console.warn('[local-ai] 信息集树枚举候选失败', err)
    }
    const all = deps.takeCollected()
    const best = new Map<string, CollectedPlayOption>()
    for (const option of all) {
        if (!Number.isFinite(option.score)) continue
        const macro = macroOf(option.plans)
        const prev = best.get(macro)
        if (!prev || option.score > prev.score) best.set(macro, option)
    }
    return [...best.entries()].map(([macro, option]) => ({ ...option, macro }))
}

/**
 * ISMCTS 根搜索：只对主回合出牌做信息集树，根节点用宏动作 key。
 *
 * 每次迭代重新确定化一个世界，统计只在同一动作抽象上累积，因此不会把
 * 某个采样世界里的具体牌当成另一个世界里可用的动作，也不会让不同世界
 * 共用同一个候选策略（策略融合）。
 */
export function ismctsSearch(
    state: GameState,
    playerId: string,
    faction: Faction,
    reps: ReadonlyArray<{ key: string; act: PlayAction; final: number }>,
    knownIds: Set<string>[],
    seedBase: number,
    plan: ReturnType<typeof ismctsBudget>,
): IsmctsResult | null {
    const rootActions = new Map(reps.map((rep) => [rep.key, rep.act]))
    let sampleIndex = -1
    let applied = 0
    /**
     * 深层节点：`choices()` 刚枚举出的候选表，随后的 `apply()` 直接消费它。
     * 驱动每层先问 choices 再 apply，同一节点同一次下降里局面没有变化，
     * 复用枚举结果可以把深层候选枚举从每迭代两次降到一次。
     */
    let pendingChoices: Array<CollectedPlayOption & { macro: string }> | null = null
    const savedTraces = deps.snapshotTraces()
    const savedCursor = getRandomCursor()
    deps.bumpRolloutDepth()
    setAuditMuted(true)
    setVariantMuted(true)
    deps.setRejectedActionsMuted(true)
    try {
        return ismcts<GameState>({
            sample: () => {
                sampleIndex++
                const seed = (seedBase + sampleIndex * 0x85ebca6b) >>> 0
                const world = sampleWorld(state, playerId, knownIds, seed, true)
                if (!world) return null
                setRandomCursor(seed)
                applied = 0
                pendingChoices = null
                return world
            },
            choices: (current) => {
                if (applied === 0) {
                    pendingChoices = null
                    return reps.map((rep) => ({ key: rep.key, score: rep.final }))
                }
                pendingChoices = deepMacroChoices(current, playerId)
                return pendingChoices.map((choice) => ({
                    key: choice.macro,
                    score: choice.score,
                }))
            },
            apply: (current, key) => {
                if (applied === 0) {
                    const action = rootActions.get(key)
                    if (!action || !applyPlayAction(current, playerId, action)) return false
                } else {
                    const list = pendingChoices ?? deepMacroChoices(current, playerId)
                    pendingChoices = null
                    const option = list.find((choice) => choice.macro === key)
                    if (!option || !option.run()) return false
                }
                applied++
                return true
            },
            advance: (current) => advanceToOwnDecision(current, playerId, plan.advancePlies),
            evaluate: (current) => evaluateRollout(current, faction),
        }, {
            iterations: plan.iterations,
            depth: plan.depth,
            explore: plan.explore,
            valueScale: plan.valueScale,
        })
    } finally {
        deps.dropRolloutDepth()
        setRandomCursor(savedCursor)
        setAuditMuted(false)
        setVariantMuted(false)
        deps.setRejectedActionsMuted(false)
        deps.restoreTraces(savedTraces)
    }
}

/** 多世界采样取中位数；全部失败时返回 null */

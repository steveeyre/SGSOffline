/**
 * 技能结算注册表（主动技 + 技能响应）。
 *
 * game-actions.ts 过去是「多套入口 + 一个巨大的 switch」：新增武将只能往里加分支，
 * 同一套 id 判断还被复制了多份（分组的 id 集合、分派函数的 if 链、入口处的 if 链）。
 * 这里给出两个按 id 查表的入口：主动技按 skillId，响应按「响应类型 + skillId」。
 * 查得到的走注册表，查不到的才落到 game-actions 里剩余的分支。
 *
 * 迁移方式（每次只动一个技能）：
 *   1. 把 case 的实现体抽成一个具名函数，switch 的 case 改为调用它；
 *   2. 用同一个函数在底部 registerSkillHandler 注册；
 *   3. 两条路径共用一份实现，行为不可能漂移；
 *   4. 确认稳定后，再删掉 switch 里那行 case。
 *
 * 新技能可以直接只注册、不写 case —— 不必再让 game-actions.ts 变长。
 */
import type { IntentRespond, IntentUseSkill, GameState, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from './pending-context'

export type SkillGeneral = GameState['generals'][number]

/** 处理器接过这个 skillId 就必须负责到底：不再有「不归我管」的返回值 */
export type SkillHandlerResult = { error: string } | void

export type SkillHandler = (
    state: GameState,
    general: SkillGeneral,
    data: IntentUseSkill,
) => SkillHandlerResult

const handlers = new Map<string, SkillHandler>()

export function registerSkillHandler(skillId: string, handler: SkillHandler): void {
    handlers.set(skillId, handler)
}

export function getSkillHandler(skillId: string | undefined): SkillHandler | undefined {
    return skillId ? handlers.get(skillId) : undefined
}

/** 已迁移到注册表的技能 id（排查与测试用） */
export function registeredSkillIds(): string[] {
    return [...handlers.keys()]
}

/**
 * 把消息里的座位号还原成角色实例，并丢弃已阵亡的目标。
 * 引擎里所有「从目标下标取角色」的地方都应走这里：少了阵亡过滤，
 * 已阵亡角色会被当成目标继续结算（例如对其造成伤害、令其弃牌）。
 */
export function resolveTargets(
    state: GameState,
    data: { targetIndices?: number[] },
): SkillGeneral[] {
    return (data.targetIndices ?? []).map(i => state.generals[i]).filter(g => g?.alive)
}

// ─────────────────────────────────────────────────────────────
// 技能响应注册表
//
// 响应侧原来是 8 个分组函数依次调用，各自用 if 链比对 pending.context.skillId，
// 并且在「不归我管」时分别返回 null / BATCH_UNHANDLED / NEW_SKILL_UNHANDLED，
// 于是每加一个技能就要在分组链和 if 链两处改。这里改为按（响应类型 + skillId）
// 精确查表：类型不符或 id 未注册都不会命中，分组扫描与返回值差异一同消失。
// ─────────────────────────────────────────────────────────────

/** 同上：按「响应类型 + skillId」命中即归该处理器，不需要「不归我管」哨兵 */
export type ResponseHandlerResult = { error: string } | void

export type ResponseHandler = (
    state: GameState,
    general: SkillGeneral,
    pending: PendingResponse,
    data: IntentRespond,
) => ResponseHandlerResult

/** 阶段条件：同一个 skillId 在同一响应类型下可能有多段结算（例如笔伐的选人与选牌） */
export type ResponseMatch = (pending: PendingResponse) => boolean

interface ResponseEntry {
    match?: ResponseMatch
    handler: ResponseHandler
}

const responseHandlers = new Map<string, ResponseEntry[]>()

function responseKey(type: ResponseType, skillId: string): string {
    return `${type}|${skillId}`
}

export function registerSkillResponse(type: ResponseType, skillId: string, handler: ResponseHandler): void {
    const key = responseKey(type, skillId)
    const list = responseHandlers.get(key)
    if (list) list.push({ handler })
    else responseHandlers.set(key, [{ handler }])
}

/** 登记带阶段条件的处理器：只有 match(pending) 为真时才接手 */
export function registerSkillResponseMatched(
    type: ResponseType,
    skillId: string,
    match: ResponseMatch,
    handler: ResponseHandler,
): void {
    const key = responseKey(type, skillId)
    const list = responseHandlers.get(key)
    if (list) list.push({ match, handler })
    else responseHandlers.set(key, [{ match, handler }])
}

export function getSkillResponse(
    type: ResponseType,
    skillId: string | undefined,
): ResponseHandler | undefined {
    if (!skillId) return undefined
    const list = responseHandlers.get(responseKey(type, skillId))
    if (!list || list.length === 0) return undefined
    return (list.find(e => !e.match) ?? list[0]).handler
}

/**
 * 按 pending 本身查处理器：无条件条目优先，其次按登记顺序匹配阶段条件。
 * handleRespondImpl 用的就是这个入口。
 */
export function resolveSkillResponse(pending: PendingResponse): ResponseHandler | undefined {
    const skillId = pendingCtx(pending).skillId
    if (!skillId) return undefined
    const list = responseHandlers.get(responseKey(pending.type, skillId))
    if (!list || list.length === 0) return undefined
    const unconditional = list.find(e => !e.match)
    if (unconditional) return unconditional.handler
    for (const e of list) {
        if (e.match && e.match(pending)) return e.handler
    }
    return undefined
}

/** 已注册的响应处理器（排查与测试用）：`类型|skillId` */
export function registeredResponseKeys(): string[] {
    return [...responseHandlers.keys()]
}

// ─────────────────────────────────────────────────────────────
// 技能第二阶段（选项目 / 选牌后的结算）注册表
//
// resolveSkillOption 原来是一个 66 个 case 的 switch，键仍是 skillId。
// 与主动技同构，但入口不同（pending + 选中的 action），单独开一张表。
// ─────────────────────────────────────────────────────────────

export type SkillOptionHandler = (
    state: GameState,
    general: SkillGeneral,
    pending: PendingResponse,
    action: string,
    /** 点击选项时一并提交的意图（提前点好的目标/手牌就放在这里） */
    data?: IntentRespond,
) => { error: string } | void

const optionHandlers = new Map<string, SkillOptionHandler>()

export function registerSkillOption(skillId: string, handler: SkillOptionHandler): void {
    optionHandlers.set(skillId, handler)
}

export function getSkillOption(skillId: string | undefined): SkillOptionHandler | undefined {
    return skillId ? optionHandlers.get(skillId) : undefined
}

/** 已注册的第二阶段处理器（排查与测试用） */
export function registeredOptionSkillIds(): string[] {
    return [...optionHandlers.keys()]
}

/**
 * 濒死 / 阵亡流程的挂载点。
 *
 * `dying.ts` 原先直接 import 七个武将模块，调用点夹在濒死与阵亡流程的不同阶段：
 * 进濒死最前（龙烬，返回 true 直接接管）、求桃询问期间（奋剑）、濒死询问收尾（遗计）、
 * 阵亡弃牌前（行殇×2）、弃牌后（焚心），另有两处单点（命定是否接管、失去弘仪后的标记清理）。
 *
 * 这里按「阶段」拆成锚点，每个锚点在 dying.ts 的原调用行执行，因此与相邻内联块的先后不变：
 *   - `dyingStart`：进濒死最前，短路语义（任一钩子返回 true 即中止后续濒死流程）；
 *   - `dyingEntry`：写「进入濒死」日志、记 dyingTurnSerial 之后，短路语义（赍志回血成功即中止；还阴）；
 *   - `dyingSoloRescue` / `dyingWansha`：救援询问的两个判定（赍志只问本人；贾诩 / 神司马懿完杀）；
 *   - `dyingRescueAsk` / `dyingRescueAskTail`：其他角色的救援询问（仁心在保族前、补益在保族后）；
 *   - `quanfengLoss`：劝封①结算前失去自身技能（弘仪）；
 *   - `dyingAsk` / `dyingTail`：濒死询问段与收尾段，按 order 升序；
 *   - `deathBeforeDiscard` / `deathAfterDiscard`：阵亡弃牌前后，按 order 升序；
 *   - `deathAsk`：阵亡后「其他角色可发动」的 push 型询问（送丧 / 托孤 / 劝封①），按 order 升序；
 *   - `deathRecorded`：阵亡记账后、任何询问之前（连破）；
 *   - `deathSelfAsk`：阵亡者本人的结算（断肠 / 追忆），ctx 里带着 dying.ts 注入的 askChooseTarget / askSkill；
 *   - `deathKillerAfterAsk` / `deathKillerReward`：击杀者后效（绝烈 / 仇决），分两段是为了不跨过燃己与戚乱计数；
 *   - `lostSkillCleanup`：失去技能后的标记清理（弘仪）；
 *   - 命定解析：单例，返回是否接管。
 *
 * 本文件只依赖 `sgsoffline-shared` 类型，技能包 → 本文件是单向边。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

type DyingStartHook = (state: GameState, target: GeneralInstance) => boolean
const dyingStartHooks: Array<{ order: number; fn: DyingStartHook }> = []

export function registerDyingStartHook(order: number, fn: DyingStartHook): void {
    dyingStartHooks.push({ order, fn })
    dyingStartHooks.sort((a, b) => a.order - b.order)
}

/** 返回 true 表示本次濒死已被接管，调用方应立即中止后续流程 */
export function runDyingStartHooks(state: GameState, target: GeneralInstance): boolean {
    for (const { fn } of dyingStartHooks) {
        if (fn(state, target)) return true
    }
    return false
}

/**
 * 入濒死「已写日志、已记 dyingTurnSerial」之后的入口钩子。
 * 返回 true 表示本次濒死已被解除（赍志回血回到 0 以上），调用方应立即中止后续流程。
 * `drawForGeneral` 由 dying.ts 注入（它来自 damage.ts），技能包不要回读这两个文件。
 */
export interface DyingEntryCtx {
    state: GameState
    dying: GeneralInstance
    drawForGeneral: (state: GameState, general: GeneralInstance, count: number) => Card[]
    /** 触发本次濒死的伤害牌（失去体力入濒死时为 undefined） */
    damageCardId?: string
}

type DyingEntryHook = (ctx: DyingEntryCtx) => boolean
const dyingEntryHooks: Array<{ order: number; fn: DyingEntryHook }> = []

export function registerDyingEntryHook(order: number, fn: DyingEntryHook): void {
    dyingEntryHooks.push({ order, fn })
    dyingEntryHooks.sort((a, b) => a.order - b.order)
}

export function runDyingEntryHooks(ctx: DyingEntryCtx): boolean {
    for (const { fn } of dyingEntryHooks) {
        if (fn(ctx)) return true
    }
    return false
}

/**
 * 「濒死救援只能问本人」的判定（赍志：其他角色不能对其使用【桃】）。
 * 任一钩子返回 true 即视为成立。
 */
type DyingSoloRescueHook = (state: GameState, dying: GeneralInstance) => boolean
const dyingSoloRescueHooks: Array<{ order: number; fn: DyingSoloRescueHook }> = []

export function registerDyingSoloRescueHook(order: number, fn: DyingSoloRescueHook): void {
    dyingSoloRescueHooks.push({ order, fn })
    dyingSoloRescueHooks.sort((a, b) => a.order - b.order)
}

export function runDyingSoloRescueHooks(state: GameState, dying: GeneralInstance): boolean {
    for (const { fn } of dyingSoloRescueHooks) {
        if (fn(state, dying)) return true
    }
    return false
}

/**
 * 完杀解析：返回本回合封锁【桃】的角色（没有则 null）。
 * 贾诩 10 先判（拥有【完杀】时不再消耗“忍”），神司马懿 20 后判（消耗 1 枚“忍”）；
 * 命中第一个即停止，与原代码的 `||` 短路一致。
 */
type DyingWanshaResolver = (
    state: GameState, dying: GeneralInstance, active: GeneralInstance | null,
) => GeneralInstance | null
const dyingWanshaResolvers: Array<{ order: number; fn: DyingWanshaResolver }> = []

export function registerDyingWanshaResolver(order: number, fn: DyingWanshaResolver): void {
    dyingWanshaResolvers.push({ order, fn })
    dyingWanshaResolvers.sort((a, b) => a.order - b.order)
}

export function resolveDyingWansha(
    state: GameState, dying: GeneralInstance, active: GeneralInstance | null,
): GeneralInstance | null {
    for (const { fn } of dyingWanshaResolvers) {
        const owner = fn(state, dying, active)
        if (owner) return owner
    }
    return null
}

type DyingAskHook = (state: GameState, target: GeneralInstance, askOrder: number[]) => void
const dyingAskHooks: Array<{ order: number; fn: DyingAskHook }> = []

export function registerDyingAskHook(order: number, fn: DyingAskHook): void {
    dyingAskHooks.push({ order, fn })
    dyingAskHooks.sort((a, b) => a.order - b.order)
}

export function runDyingAskHooks(state: GameState, target: GeneralInstance, askOrder: number[]): void {
    for (const { fn } of dyingAskHooks) fn(state, target, askOrder)
}

type DyingTailHook = (state: GameState, target: GeneralInstance) => void
const dyingTailHooks: Array<{ order: number; fn: DyingTailHook }> = []

export function registerDyingTailHook(order: number, fn: DyingTailHook): void {
    dyingTailHooks.push({ order, fn })
    dyingTailHooks.sort((a, b) => a.order - b.order)
}

export function runDyingTailHooks(state: GameState, target: GeneralInstance): void {
    for (const { fn } of dyingTailHooks) fn(state, target)
}

/**
 * 濒死询问队列锚点：钩子自行向 `pendingResponseQueue` 里 `unshift` 询问。
 * 因为每个钩子都 unshift，order 越小越先入队、最终越靠后；这里 order 与原代码的书写顺序一致，
 * 便于对照（原代码同样是逐条 unshift）。
 */
type DyingQueueHook = (state: GameState, target: GeneralInstance) => void
const dyingQueueHooks: Array<{ order: number; fn: DyingQueueHook }> = []

export function registerDyingQueueHook(order: number, fn: DyingQueueHook): void {
    dyingQueueHooks.push({ order, fn })
    dyingQueueHooks.sort((a, b) => a.order - b.order)
}

export function runDyingQueueHooks(state: GameState, target: GeneralInstance): void {
    for (const { fn } of dyingQueueHooks) fn(state, target)
}

/**
 * 「其他角色的救援询问」两个锚点：仁心在 保族 之前、补益 在 保族 之后，
 * 保族（`maybeBaozu`）仍是 dying.ts 内联，所以分两段。
 * 钩子自行为每个符合条件的所有者 `unshift` 一条询问。
 */
type DyingRescueAskHook = (state: GameState, dying: GeneralInstance, fromDamage?: boolean) => void
const dyingRescueAskHooks: Array<{ order: number; fn: DyingRescueAskHook }> = []
const dyingRescueAskTailHooks: Array<{ order: number; fn: DyingRescueAskHook }> = []

export function registerDyingRescueAskHook(order: number, fn: DyingRescueAskHook): void {
    dyingRescueAskHooks.push({ order, fn })
    dyingRescueAskHooks.sort((a, b) => a.order - b.order)
}

export function registerDyingRescueAskTailHook(order: number, fn: DyingRescueAskHook): void {
    dyingRescueAskTailHooks.push({ order, fn })
    dyingRescueAskTailHooks.sort((a, b) => a.order - b.order)
}

export function runDyingRescueAskHooks(state: GameState, dying: GeneralInstance, fromDamage?: boolean): void {
    for (const { fn } of dyingRescueAskHooks) fn(state, dying, fromDamage)
}

export function runDyingRescueAskTailHooks(state: GameState, dying: GeneralInstance, fromDamage?: boolean): void {
    for (const { fn } of dyingRescueAskTailHooks) fn(state, dying, fromDamage)
}

/**
 * 劝封①结算前的「失去自身技能」钩子（弘仪）：在获得阵亡者技能之前先失去并清理标记。
 */
type QuanfengLossHook = (state: GameState, owner: GeneralInstance) => void
const quanfengLossHooks: Array<{ order: number; fn: QuanfengLossHook }> = []

export function registerQuanfengLossHook(order: number, fn: QuanfengLossHook): void {
    quanfengLossHooks.push({ order, fn })
    quanfengLossHooks.sort((a, b) => a.order - b.order)
}

export function runQuanfengLossHooks(state: GameState, owner: GeneralInstance): void {
    for (const { fn } of quanfengLossHooks) fn(state, owner)
}

/**
 * 阵亡询问锚点：钩子自行 `push` 询问（与死亡流程同口径，按顺序追加到队尾）。
 * 原代码就是三块连续的 `push`，order 与书写顺序一致。
 */
type DeathAskHook = (state: GameState, dead: GeneralInstance) => void
const deathAskHooks: Array<{ order: number; fn: DeathAskHook }> = []

export function registerDeathAskHook(order: number, fn: DeathAskHook): void {
    deathAskHooks.push({ order, fn })
    deathAskHooks.sort((a, b) => a.order - b.order)
}

export function runDeathAskHooks(state: GameState, dead: GeneralInstance): void {
    for (const { fn } of deathAskHooks) fn(state, dead)
}

/**
 * 阵亡记账锚点：`recordKill` 之后立刻跑（连破要在任何阵亡询问之前记下本回合击杀）。
 */
type DeathRecordedHook = (state: GameState, dead: GeneralInstance, killer: GeneralInstance | null) => void
const deathRecordedHooks: Array<{ order: number; fn: DeathRecordedHook }> = []

export function registerDeathRecordedHook(order: number, fn: DeathRecordedHook): void {
    deathRecordedHooks.push({ order, fn })
    deathRecordedHooks.sort((a, b) => a.order - b.order)
}

export function runDeathRecordedHooks(
    state: GameState, dead: GeneralInstance, killer: GeneralInstance | null,
): void {
    for (const { fn } of deathRecordedHooks) fn(state, dead, killer)
}

/**
 * 阵亡者本人的询问锚点：`askChooseTarget` / `askSkill` 由 `dying.ts` 注入，
 * 所以把这两个 helper 与断肠的技能候选函数一起放进 ctx（技能包不回读 dying.ts）。
 */
export interface DeathSelfAskCtx {
    state: GameState
    dead: GeneralInstance
    /** 杀死阵亡者的角色（阵亡者本人 / 无来源时为 null） */
    killer: GeneralInstance | null
    askChooseTarget: (state: GameState, owner: GeneralInstance, skillId: string, skillName: string,
        description: string, candidates: number[]) => void
    askSkill: (state: GameState, owner: GeneralInstance, skillId: string, skillName: string,
        description: string) => void
    duanchangSkillOptions: (victim: GeneralInstance) => Array<{ action: string; label: string }>
}

type DeathSelfAskHook = (ctx: DeathSelfAskCtx) => void
const deathSelfAskHooks: Array<{ order: number; fn: DeathSelfAskHook }> = []

export function registerDeathSelfAskHook(order: number, fn: DeathSelfAskHook): void {
    deathSelfAskHooks.push({ order, fn })
    deathSelfAskHooks.sort((a, b) => a.order - b.order)
}

export function runDeathSelfAskHooks(ctx: DeathSelfAskCtx): void {
    for (const { fn } of deathSelfAskHooks) fn(ctx)
}

/**
 * 击杀者后效锚点：`deathKillerAfterAsk` 在阵亡询问之后（绝烈），
 * `deathKillerReward` 在回合击杀/死亡计数之后（仇决）——两者与中间仍在 dying.ts 的
 * 燃己、戚乱计数保持原有的先后关系。
 */
type DeathKillerHook = (state: GameState, dead: GeneralInstance, killer: GeneralInstance | null) => void
const deathKillerAfterAskHooks: Array<{ order: number; fn: DeathKillerHook }> = []
const deathKillerRewardHooks: Array<{ order: number; fn: DeathKillerHook }> = []

export function registerDeathKillerAfterAskHook(order: number, fn: DeathKillerHook): void {
    deathKillerAfterAskHooks.push({ order, fn })
    deathKillerAfterAskHooks.sort((a, b) => a.order - b.order)
}

export function registerDeathKillerRewardHook(order: number, fn: DeathKillerHook): void {
    deathKillerRewardHooks.push({ order, fn })
    deathKillerRewardHooks.sort((a, b) => a.order - b.order)
}

export function runDeathKillerAfterAskHooks(
    state: GameState, dead: GeneralInstance, killer: GeneralInstance | null,
): void {
    for (const { fn } of deathKillerAfterAskHooks) fn(state, dead, killer)
}

export function runDeathKillerRewardHooks(
    state: GameState, dead: GeneralInstance, killer: GeneralInstance | null,
): void {
    for (const { fn } of deathKillerRewardHooks) fn(state, dead, killer)
}

type DeathHook = (state: GameState, dead: GeneralInstance) => void
const deathBeforeDiscardHooks: Array<{ order: number; fn: DeathHook }> = []
const deathAfterDiscardHooks: Array<{ order: number; fn: DeathHook }> = []

export function registerDeathBeforeDiscardHook(order: number, fn: DeathHook): void {
    deathBeforeDiscardHooks.push({ order, fn })
    deathBeforeDiscardHooks.sort((a, b) => a.order - b.order)
}

export function registerDeathAfterDiscardHook(order: number, fn: DeathHook): void {
    deathAfterDiscardHooks.push({ order, fn })
    deathAfterDiscardHooks.sort((a, b) => a.order - b.order)
}

export function runDeathBeforeDiscardHooks(state: GameState, dead: GeneralInstance): void {
    for (const { fn } of deathBeforeDiscardHooks) fn(state, dead)
}

export function runDeathAfterDiscardHooks(state: GameState, dead: GeneralInstance): void {
    for (const { fn } of deathAfterDiscardHooks) fn(state, dead)
}

type LostSkillCleanup = (state: GameState, owner: GeneralInstance) => void
const lostSkillCleanups: LostSkillCleanup[] = []

export function registerLostSkillCleanup(fn: LostSkillCleanup): void {
    lostSkillCleanups.push(fn)
}

export function runLostSkillCleanups(state: GameState, owner: GeneralInstance): void {
    for (const fn of lostSkillCleanups) fn(state, owner)
}

type MingdingResolver = (state: GameState, general: GeneralInstance) => boolean
let mingdingResolver: MingdingResolver | undefined

export function registerMingdingResolver(fn: MingdingResolver): void {
    if (mingdingResolver) throw new Error('命定接管判定已登记，不能重复登记')
    mingdingResolver = fn
}

/** 返回 false 表示命定未生效，调用方应中止其后续清理 */
export function resolveMingdingActivation(state: GameState, general: GeneralInstance): boolean {
    return mingdingResolver ? mingdingResolver(state, general) : false
}

/** 濒死求桃结束、即将执行阵亡前的拦截锚点：返回 true 表示已救回（跳过 handleDeath） */
type DyingDeathInterceptHook = (state: GameState, dying: GeneralInstance) => boolean
const dyingDeathInterceptHooks: Array<{ order: number; fn: DyingDeathInterceptHook }> = []

export function registerDyingDeathInterceptHook(order: number, fn: DyingDeathInterceptHook): void {
    dyingDeathInterceptHooks.push({ order, fn })
    dyingDeathInterceptHooks.sort((a, b) => a.order - b.order)
}

export function runDyingDeathInterceptHooks(state: GameState, dying: GeneralInstance): boolean {
    for (const { fn } of dyingDeathInterceptHooks) {
        if (fn(state, dying)) return true
    }
    return false
}

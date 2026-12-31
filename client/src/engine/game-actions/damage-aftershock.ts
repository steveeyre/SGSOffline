/**
 * 伤害后效注册表（「扣血后」锚点）。
 *
 * `damage.ts` 在扣血、记账、通知体力变化之后，会依次跑一串「造成/受到伤害后」的武将后效
 * （潜龙、放逐、请君、隐锋、还施……）。这些后效原先由 damage 直接 import 具体武将模块，
 * 结果是核心结算反向认识武将，并让 damage 与技能包互相成环。
 *
 * 这里把顺序拆成四个锚点、由 `order` 显式排序：
 *   - `beforeDamageTakenAccrual`：`damageTakenThisTurn` 累加之前、受伤后被动触发之前的锁定技（矢北）。
 *   - `afterHp`：扣血后立即跑（潜龙 → 放逐 → 请君 → 隐锋）；
 *   - `afterDamage`：`amount > 0` 的收尾段（还施）；
 *   - `afterDamageAny`：造成伤害后的无门槛段（阴锋，条件由技能自判）；
 *   - `afterDamageAlive`：目标存活且未濒死段（赏誉 / 才瑕）。
 *   - `afterDamageAliveEarly`：同一段的更早处、`afterDamageAliveJinjin` 之前（亢锐 10 / 失路 20 / 勤励 30）。
 *   - `afterDamageAliveAsk`：同一条件下的询问段——评鉴之后（反馈 / 遗计 / 流矢）。
 *   - `afterDamageAliveTail`：同一条件下的尾部——流矢、刚烈、解围之后（忘隙 / 点虎 / 智愚 / 推锋 / 引兵）。
 *   - `afterDamageSettled`：伤害已生效、日志已记之后的收尾段（狭援 / 悲歌 / 酒池 / 耀武）。
 *   - `afterDamageBoth`：「造成或受到伤害后」段，落在存活且未濒死段之外（恩怨 / 权计 / 称象 / 恢拓 / 明鉴·恢拓）。
 *   - `afterDamageBothTail`：同一段里被 伤逝 隔开的尾部（邀名）——伤逝仍是 damage 内的模块级 helper，
 *     所以这里分两次锚点调用而不是一个锚点，以免把邀名提到伤逝之前。
 *   - `afterDamageCardPost`：`afterDamageCard`（标记「此牌造成过伤害」）之后的段（抚蛮 / 御策）。
 *   - `afterDamagePitian`：同一区段里被 评荐 / 死志 隔开的一块（辟田）——两个 helper 仍在 damage 内，
 *     所以辟田单独成锚点，避免被提到 helper 之前。
 *   - `afterDamageChuanwu`：被 酒诗 隔开的尾块（穿屋）。
 *   - `afterDamageAliveCard`：存活且未濒死段里、紧接 分敌 之后的一块（先著 / 利驭 / 奸雄 / 潜龙）。
 *   - `afterDamageAliveJinjin`：存活段早段——勤励之后、赏誉 / 才瑕之前（矜谨·目标侧）。
 *   - `afterDamageAliveJinjinSource`：`afterDamageAlive`（赏誉 / 才瑕）之后、擅专 / 分敌之前（矜谨·来源侧）。
 *   - `afterDamageAliveShanzhuan`：矜谨·来源侧之后、`afterDamageAliveCard` 之前（擅专 10 / 分敌 20）。
 * `order` 取 10 的倍数，与原调用点的先后一一对应；新增后效请在该锚点末尾续一个更大的数，
 * 不要改既有值——顺序变化会直接改变结算结果。
 *
 * 与 damage.ts 的关系是单向的：本文件只依赖 shared 类型，技能包与本文件之间不成环。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

/** 后效可用的上下文（与扣血函数的局部变量一一对应） */
export interface DamageAftershockCtx {
    state: GameState
    attacker: GeneralInstance | null
    target: GeneralInstance
    /** 本次实际伤害值（可能为 0：被防具/技能完全挡下时仍会跑该锚点） */
    amount: number
    damageCardId?: string
    nature?: string
    /** 仅 `afterDamageCard` 锚点提供：造成本次伤害的实体牌（找不到虚拟牌时为 undefined） */
    card?: Card
    /** 伤害来源是否为【杀】 */
    fromSlash?: boolean
    /** 伤害是否来自【决斗】（势斩造的虚拟【决斗】没有实体卡 id） */
    fromDuel?: boolean
    /** 仅 `afterDamageBothTail` 锚点提供：本次伤害是否为铁索传导伤害 */
    chainTransmit?: boolean
    /** 仅 `afterDamageSettled` 锚点提供：本次伤害打空护甲时被抵消的点数 */
    armorBroken?: number
    /**
     * 出参（仅 `beforeDamageTakenAccrual` 使用）：钩子若已自行入队濒死询问（如矢北的「失去1点体力」
     * 把角色打进濒死，`loseHp` 内部已入队），置 true，`dealDamage` 末尾不再重复入队。
     */
    dyingQueued?: boolean
}

export type DamageAftershockStage =
    | 'beforeDamageTakenAccrual'
    | 'afterHp'
    | 'afterDamage'
    | 'afterDamageAny'
    | 'afterDamageAlive'
    | 'afterDamageAliveEarly'
    | 'afterDamageAliveJinjin'
    | 'afterDamageAliveJinjinSource'
    | 'afterDamageAliveShanzhuan'
    | 'afterDamageAliveCard'
    | 'afterDamageCard'
    | 'afterDamageCardPost'
    | 'afterDamagePitian'
    | 'afterDamageChuanwu'
    | 'afterDamageSettled'
    | 'afterDamageAliveTail'
    | 'afterDamageAliveAsk'
    | 'afterDamageBoth'
    | 'afterDamageBothTail'
    | 'ninge'
    | 'fudou'
export type DamageAftershock = (ctx: DamageAftershockCtx) => void

const aftershocks: Record<DamageAftershockStage, Array<{ order: number; fn: DamageAftershock }>> = {
    beforeDamageTakenAccrual: [],
    afterHp: [],
    afterDamage: [],
    afterDamageAny: [],
    afterDamageAlive: [],
    afterDamageAliveEarly: [],
    afterDamageAliveJinjin: [],
    afterDamageAliveJinjinSource: [],
    afterDamageAliveShanzhuan: [],
    afterDamageAliveCard: [],
    afterDamageCard: [],
    afterDamageCardPost: [],
    afterDamagePitian: [],
    afterDamageChuanwu: [],
    afterDamageSettled: [],
    afterDamageAliveTail: [],
    afterDamageAliveAsk: [],
    afterDamageBoth: [],
    afterDamageBothTail: [],
    ninge: [],
    fudou: [],
}

/** 登记一条伤害后效；同一锚点内按 order 升序执行 */
export function registerDamageAftershock(
    stage: DamageAftershockStage,
    order: number,
    fn: DamageAftershock,
): void {
    aftershocks[stage].push({ order, fn })
    aftershocks[stage].sort((a, b) => a.order - b.order)
}

/** 执行某个锚点上的全部后效 */
export function runDamageAftershocks(stage: DamageAftershockStage, ctx: DamageAftershockCtx): void {
    for (const { fn } of aftershocks[stage]) fn(ctx)
}




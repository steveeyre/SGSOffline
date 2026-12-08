/**
 * 伤害结算的前置查询注册表。
 *
 * `damage.ts` 在扣血之前要问三件「只有具体武将才知道」的事：
 *   1. 这次伤害是否应视为失去体力（阴锋）；
 *   2. 目标的防具是否失效（无前）；
 *   3. 弘仪标记的持有者是否仍在场且仍有该技能。
 * 原先这三个查询靠 import 具体技能包实现，核心结算因此反向认识武将。
 * 现在改为技能包在模块求值时登记，damage 只按统一签名问，不再认识任何人。
 *
 * 与 `damage-aftershock.ts` 的分工：本文件是「结算前/结算中的判定」，那边是「扣血之后的触发」。
 * 两者都只依赖 `sgsoffline-shared` 类型，因此技能包 → 本文件是单向边。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import type { DamageOpts } from '../damage-opts'

/**
 * 「造成伤害时改属性」的询问钩子（覆火）。
 * 返回 true 表示已经压入询问、本次 dealDamage 应立即返回；
 * 条件（是否火焰伤害 / 是否跳过 / 是否持技）全部由钩子自己判断。
 */
export interface DamageNatureAskCtx {
    state: GameState
    attacker: GeneralInstance | null
    target: GeneralInstance
    amount: number
    damageCardId?: string
    nature: string
    /** 当前结算的 opts 快照（只读，钩子可查看自己的 skip 标记） */
    opts: DamageOpts | undefined
    /** 生成「恢复本次伤害结算」的 opts，可附带自己的 skip 标记 */
    resume: (extra?: Partial<DamageOpts>) => DamageOpts
}
type DamageNatureAsk = (ctx: DamageNatureAskCtx) => boolean
const damageNatureAsks: DamageNatureAsk[] = []

export function registerDamageNatureAsk(fn: DamageNatureAsk): void {
    damageNatureAsks.push(fn)
}

export function runDamageNatureAsks(ctx: DamageNatureAskCtx): boolean {
    for (const fn of damageNatureAsks) {
        if (fn(ctx)) return true
    }
    return false
}

/** 这次对某角色的伤害是否视为失去体力（阴锋） */
type DamageAsHpLoss = (state: GameState, general: GeneralInstance | null | undefined) => boolean
const damageAsHpLossRules: DamageAsHpLoss[] = []

export function registerDamageAsHpLoss(fn: DamageAsHpLoss): void {
    damageAsHpLossRules.push(fn)
}

export function damageTreatedAsHpLoss(state: GameState, general: GeneralInstance | null | undefined): boolean {
    return damageAsHpLossRules.some((fn) => fn(state, general))
}

/** 目标防具是否被技能封禁（无前） */
type ArmorIgnore = (state: GameState, target: GeneralInstance | null | undefined) => boolean
const armorIgnoreRules: ArmorIgnore[] = []

export function registerArmorIgnore(fn: ArmorIgnore): void {
    armorIgnoreRules.push(fn)
}

export function armorIgnoredByHook(state: GameState, target: GeneralInstance | null | undefined): boolean {
    return armorIgnoreRules.some((fn) => fn(state, target))
}

/** 弘仪（羊徽瑜）标记的持有者解析：索引失效 / 已阵亡 / 已失去技能时返回 undefined */
type HongyiOwnerLookup = (state: GameState, ownerIdx: number | undefined) => GeneralInstance | undefined
let hongyiOwnerLookup: HongyiOwnerLookup | undefined

export function registerHongyiOwnerLookup(fn: HongyiOwnerLookup): void {
    if (hongyiOwnerLookup) throw new Error('弘仪标记持有者解析已登记，不能重复登记')
    hongyiOwnerLookup = fn
}

export function resolveHongyiOwner(state: GameState, ownerIdx: number | undefined): GeneralInstance | undefined {
    return hongyiOwnerLookup ? hongyiOwnerLookup(state, ownerIdx) : undefined
}

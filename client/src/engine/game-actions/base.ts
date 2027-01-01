/**
 * 公共结算底座：失去牌、失去装备、回复体力，以及挂在这些时机上的技能触发。
 *
 * 响应表（responses/*）与 index.ts 都依赖这一层，所以它必须只依赖引擎的
 * 其它模块，不能再反向引用 game-actions 内的任何文件。
 */
import {
    GameState,
    GeneralInstance,
    Card,
    ResponseType,
    EquipSlot,
    EquipmentCardName,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { addFx, addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { drawCards } from '../deck'
import { getGeneralById, getGeneralName } from '../generals'
import { recordHeal } from '../combat-stats'
import { generalHasSkill as hasSkill, isSkillSuppressedByWansha } from '../skill-state'
import { pendingCtx } from '../pending-context'
import { BasicCardName, CardCategory, CardSuit } from 'sgsoffline-shared'
import { runCardLostHooks, enterDiscardPile } from './card-loss-hooks'
import { effectiveWeaponOf } from './tongshang-core'
import { noteBeishiEquipLoss } from './simayi-shan-skills'

// ─────────────────────────────────────────────────────────────
// 枭姬（孙尚香）：失去装备区牌时摸2张；他人回合改为询问
// ─────────────────────────────────────────────────────────────
export function triggerXiaoji(state: GameState, general: GeneralInstance): void {
    const isJieXiaoji = hasSkill(general, 'sunshangxiang_jie_xiaoji')
    if (!hasSkill(general, 'sunshangxiang_xiaoji') && !isJieXiaoji) return
    if (!general.alive) return
    if (state.deck.length === 0) return
    const skillId = isJieXiaoji ? 'sunshangxiang_jie_xiaoji' : 'sunshangxiang_xiaoji'
    if (!isJieXiaoji && state.activeGeneralIndex === state.generals.indexOf(general)) {
        const bonus = drawCards(state, 2)
        general.hand.push(...bonus)
        addLog(state, `【${getGeneralName(general)}】发动【枭姬】摸 ${bonus.length} 张牌`)
        return
    }
    // 失去装备后的枭姬询问立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId,
            skillName: '枭姬',
            description: isJieXiaoji
                ? '你失去了装备区里的一张牌，是否摸两张牌？'
                : '失去装备区里的牌，摸两张牌',
        },
    })
}

/**
 * 屯田（界邓艾）：回合外失去牌后，或回合内弃置【杀】后判定，
 * 非♥则将判定牌置于武将牌上（“田”）
 * @param activeIdx 失去牌时的回合角色下标：动作跨越回合切换（弃牌阶段弃完直接进入下一回合）时，
 *                  必须用动作开始时的行动者判断“回合内/回合外”，不能用此刻的行动者
 */
export function checkTuntian(
    state: GameState,
    general: GeneralInstance,
    discardedCard?: Card,
    activeIdx: number = state.activeGeneralIndex,
): void {
    if (!general.alive || !hasSkill(general, 'dengai_tuntian')) return
    const guardIdx = state.generals.indexOf(general)
    // 回合内只有弃置【杀】才触发；回合外任意失去牌都触发
    if (activeIdx === guardIdx && !(discardedCard && isSlashLikeCard(discardedCard))) return
    if (state.deck.length === 0) return
    // 同一次失去牌可能同时被直接调用和差集检测命中，已在队列中就不再重复询问
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'dengai_tuntian'
        && p.targetGeneralIndex === guardIdx)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'dengai_tuntian',
            skillName: '屯田',
            description: '进行判定，若结果不为♥，将判定牌置于武将牌上（田）',
            ...(state.turnPhase === TurnPhase.DISCARD ? { dengai_tuntian_discardPhase: true } : {}),
        },
    })
}

/** 连营（界陆逊）：失去最后的手牌后，可令至多 X 名角色各摸一张牌（X 为此次失去的手牌数） */
export function triggerLianying(state: GameState, general: GeneralInstance, lostCount = 1): void {
    if (!general.alive || general.hand.length > 0) return
    // 死谏（势田丰）：失去最后一张手牌后
    maybeTianfengSijian(state, general)
    if (!hasSkill(general, 'luxun_jie_lianying')) return
    if (state.deck.length === 0) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    const maxTargets = Math.min(Math.max(1, lostCount), candidates.length)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'luxun_jie_lianying',
            skillName: '连营',
            description: `你失去了最后的手牌，可令至多${maxTargets}名角色各摸一张牌`,
            luxun_jie_lianying_max: maxTargets,
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets,
            targetCandidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【连营】`)
}

/** 失去装备区的牌：清空装备栏，并在【白银狮子】离场时回复1点体力 */
export function clearEquipSlot(
    state: GameState,
    owner: GeneralInstance,
    slotName: string,
    /** `byUse`：这次离场是「使用装备牌」把旧装备顶掉，缮甲一类计数要排除 */
    opts?: { byUse?: boolean },
): Card | undefined {
    const slot = slotName as keyof GeneralInstance['equip']
    const card = owner.equip[slot]
    if (!card) return undefined
    delete owner.equip[slot]
    // 缮甲（曹纯）：X = 3 - 失去过的装备牌数；文本明写「使用装备牌除外」，
    // 所以用新装备顶掉旧装备这一路不计（否则反复换装就能免费把 X 刷到 0）
    if (!opts?.byUse && hasSkill(owner, 'caochun_shanjia')) {
        owner.shanjiaLostEquip = (owner.shanjiaLostEquip ?? 0) + 1
        addLog(state, `【${getGeneralName(owner)}】失去装备区的${cardFullName(card)}，`
            + `【缮甲】累计失去 ${owner.shanjiaLostEquip} 张装备牌`)
    }
    if (card.name === EquipmentCardName.SILVER_LION && owner.alive && owner.hp < owner.maxHp) {
        recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】失去【白银狮子】，回复1点体力`)
    }
    // 翦羽（星丁奉）：其他角色于你的回合内失去装备区里的牌后，你摸一张牌
    const jianyuOwner = state.generals[state.activeGeneralIndex]
    if (jianyuOwner && jianyuOwner !== owner && jianyuOwner.alive && owner.alive
        && hasSkill(jianyuOwner, 'dingfeng_xing_jianyu')) {
        const drawn = drawCards(state, 1)
        jianyuOwner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(jianyuOwner)}】【翦羽】摸${drawn.length}张牌`)
    }
    // 背誓（闪司马懿）：于其回合内失去装备牌的角色，下次受到的伤害 +1
    noteBeishiEquipLoss(state, owner)
    // 蜕骨（闪司马懿）：失去装备区里的最后一张牌后，回复1点体力
    if (hasSkill(owner, 'simayi_shan_tuigu')
        && !(Object.values(owner.equip).some(Boolean)) && owner.alive && owner.hp < owner.maxHp) {
        recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【蜕骨】失去最后一张装备，回复1点体力`)
    }
    return card
}

/**
 * 从手牌或装备区移除一张牌但不放入弃牌堆（用于国色/断粮等放入判定区的场景）
 * 仍然触发枭姬
 */
export function detachCardFromHandOrEquip(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
): Card | { error: string } {
    general.lostCardTurn = state.turnSerial
    const handIdx = general.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) {
        const card = general.hand.splice(handIdx, 1)[0]
        checkTuntian(state, general, card)
        triggerLianying(state, general)
        return card
    }
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]?.id === cardId) {
            // 奇才②（界黄月英）：其他角色弃置你装备区里的防具牌时，取消之
            if (slot === EquipSlot.ARMOR && hasSkill(general, 'huangyueying_qicai')
                && general.generalId === 'huangyueying_jie'
                && state.generals[state.activeGeneralIndex] !== general) {
                addLog(state, `【${getGeneralName(general)}】【奇才】取消了防具的弃置`)
                return { error: '【奇才】取消了防具的弃置' }
            }
            const card = general.equip[slot]!
            clearEquipSlot(state, general, slot)
            triggerXiaoji(state, general)
            checkTuntian(state, general)
            return card
        }
    }
    return { error: '找不到该牌' }
}

/**
 * 回复体力：统一入口。燃己（谋姜维）在杀死角色前不能回复体力，
 * 桃园结义、青囊、濒死求桃、先辅等所有治疗都走这里。返回实际回复量。
 */
export function recoverHp(state: GameState, target: GeneralInstance | null | undefined, amount: number): number {
    if (!target || amount <= 0) return 0
    // 倾鼎等：回复前先让技能改写数值（0 表示这次回复被取消）
    amount = runHealPreHooks(state, target, amount)
    if (amount <= 0) return 0
    if (target.noRecoverUntilKill) {
        addLog(state, `【${getGeneralName(target)}】【燃己】杀死角色前不能回复体力，治疗无效`)
        return 0
    }
    if (target.noRecoverTurn !== undefined && target.noRecoverTurn === state.turnSerial) {
        addLog(state, `【${getGeneralName(target)}】【隐锋】本回合无法回复体力，治疗无效`)
        return 0
    }
    const before = target.hp
    target.hp = Math.min(target.maxHp, target.hp + amount)
    const healed = target.hp - before
    recordHeal(state, target, healed)
    if (healed !== 0) notifyHpChanged(state, target, before)
    if (healed > 0) {
        const seat = state.generals.indexOf(target)
        if (seat >= 0) addFx(state, { kind: 'heal', actor: seat, amount: healed })
        // 回复体力后的技能（先辅等）挂在钩子上，base 不反向 import 技能模块
        for (const hook of healHooks) hook(state, target, healed)
    }
    return healed
}

// ── 回复前钩子（倾鼎等「回复体力」被改写/取消的技能用）──
//
// 与 HealHook 的区别：这一个在真正加血之前跑，返回值即为实际回复量（0 = 取消）。

export type HealPreHook = (state: GameState, target: GeneralInstance, amount: number) => number

const healPreHooks: HealPreHook[] = []

/** 注册回复前钩子；不注册时引擎行为不变 */
export function registerHealPreHook(hook: HealPreHook): () => void {
    healPreHooks.push(hook)
    return () => {
        const i = healPreHooks.indexOf(hook)
        if (i >= 0) healPreHooks.splice(i, 1)
    }
}

/** 依次跑回复前钩子，返回实际回复量 */
export function runHealPreHooks(state: GameState, target: GeneralInstance, amount: number): number {
    let n = amount
    for (const hook of [...healPreHooks]) n = hook(state, target, n)
    return Math.max(0, n)
}

// ── 回复体力钩子（先辅等「某角色回复体力后」的技能用）──
export type HealHook = (state: GameState, target: GeneralInstance, healed: number) => void

const healHooks: HealHook[] = []

/** 注册回复体力钩子；不注册时引擎行为不变 */
export function registerHealHook(hook: HealHook): () => void {
    healHooks.push(hook)
    return () => {
        const i = healHooks.indexOf(hook)
        if (i >= 0) healHooks.splice(i, 1)
    }
}

// ── 体力值变化钩子（抚宁等「体力值首次变化后」的技能用）──
//
// 放在 base 而不是 damage：恢复走 recoverHp、失去体力走 loseHp、受伤走 dealDamage，
// 三处都要通知。钩子在 base 注册、由技能模块自己挂上，base 不反向 import 技能模块。

export type HpChangeHook = (
    state: GameState,
    general: GeneralInstance,
    before: number,
    after: number,
) => void

const hpChangeHooks: HpChangeHook[] = []

/** 注册体力值变化钩子；不注册时引擎行为不变 */
export function registerHpChangeHook(hook: HpChangeHook): () => void {
    hpChangeHooks.push(hook)
    return () => {
        const i = hpChangeHooks.indexOf(hook)
        if (i >= 0) hpChangeHooks.splice(i, 1)
    }
}

/** 体力值实际发生变化后调用（before !== after 才通知） */
export function notifyHpChanged(state: GameState, general: GeneralInstance, before: number): void {
    if (before === general.hp) return
    for (const hook of hpChangeHooks) hook(state, general, before, general.hp)
}

/**
 * 装备栏废除钩子：所有「废除装备栏」的调用点在写入 abolishedSlots 后调用
 * runAbolishSlotHooks，把废除事件交给技能包（图兴等）处理。
 * 放在 base 而不是直接让低层模块 import 技能包，避免 base → … → 技能包 → base 的初始化环。
 */
export type AbolishSlotHook = (state: GameState, owner: GeneralInstance, slots: EquipSlot[]) => void
const abolishSlotHooks: AbolishSlotHook[] = []

export function registerAbolishSlotHook(hook: AbolishSlotHook): void {
    abolishSlotHooks.push(hook)
}

export function runAbolishSlotHooks(state: GameState, owner: GeneralInstance, slots: EquipSlot[]): void {
    if (slots.length === 0) return
    for (const hook of abolishSlotHooks) hook(state, owner, slots)
}

/**
 * 「这名角色现在有没有这个技能」的唯一实现。（含失去技能与义绝失效）
 * 本文件内直接叫 hasSkill，对外保留同名导出；不要在这里再包一层转发函数。
 */
export { hasSkill }

/**
 * 帷幕①（贾诩 / 界贾诩 / SP贾诩）：不能成为黑色锦囊牌的目标。
 * 三个版本的①完全一致，界/SP 另有各自的②，因此①统一走这里判定。
 */
export function hasWeimu(general: GeneralInstance): boolean {
    return hasSkill(general, 'jiaxu_weimu')
        || hasSkill(general, 'jiaxu_jie_weimu')
        || hasSkill(general, 'jiaxu_sp_weimu')
}

/**
 * 红颜（小乔 / 界小乔）：锁定技，你的♠牌视为♥牌。
 *
 * 判定牌在判定过程中按判定者的牌处理，所以判定结果也要走这里转换：
 * ♠判定牌对红颜拥有者算♥（乐不思蜀解除、闪电不落雷、八卦阵判红、悲歌回血等）。
 * 这里只改“结果判读”，不改牌面本身——判定牌进弃牌堆 / 被天妒获得时仍是原花色。
 */
export function hongyanSuit(general: GeneralInstance | null | undefined, suit: CardSuit): CardSuit {
    if (!general || suit !== CardSuit.SPADE) return suit
    // skillMatches 会把 xiaoqiao_jie_hongyan 归一到 xiaoqiao_hongyan，界小乔同样命中
    return hasSkill(general, 'xiaoqiao_hongyan') ? CardSuit.HEART : suit
}

/** 红颜：这张牌对该角色是否算♥（〖天香〗〖流矢〗等“♥牌”判据用） */
export function isHongyanHeart(general: GeneralInstance | null | undefined, card: Card): boolean {
    return hongyanSuit(general, card.suit) === CardSuit.HEART
}

/**
 * 死谏（势田丰）：失去最后一张手牌后 / 进入濒死状态时，每回合限两次。
 * 选项 1 标记一名其他角色；选项 2 令当前回合角色摸两张牌；
 * 此时没有角色濒死则可以“背水”：同时选择所有选项，然后失去X点体力（X为已发动背水的次数+1）。
 */
export function maybeTianfengSijian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'tianfeng_shi_sijian')) return
    if (isSkillSuppressedByWansha(state, general)) return
    const turn = state.turnSerial ?? 0
    if (general.sijianTurn !== turn) {
        general.sijianTurn = turn
        general.sijianUsed = 0
    }
    if ((general.sijianUsed ?? 0) >= 2) return
    const selfIdx = state.generals.indexOf(general)
    if (state.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && p.targetGeneralIndex === selfIdx && pendingCtx(p).skillId === 'tianfeng_shi_sijian')) return
    const canBeishui = !state.generals.some(g => g.alive && g.hp <= 0)
    const options = [
        { action: 'opt1', label: '选择一名其他角色：其使用下一张牌后需弃置一张牌' },
        { action: 'opt2', label: '令当前回合角色摸两张牌' },
    ]
    if (canBeishui) {
        options.push({
            action: 'beishui',
            label: `背水：同时选择所有选项，然后失去${(general.sijianBeishuiCount ?? 0) + 1}点体力`,
        })
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'tianfeng_shi_sijian',
            skillName: '死谏',
            description: '选择一项',
            options,
            tianfeng_shi_sijian_canBeishui: canBeishui,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【死谏】`)
}

// ── 通用工具：牌查找、区域判定、势力/座次、牌的保留价值 ──

/** 限定技是否已经用掉：唯一的判据是 usedLimitedSkills（述志改成的限定技也记在这里） */
export function isLimitedSkillSpent(general: GeneralInstance, skillId: string): boolean {
    return general.usedLimitedSkills.includes(skillId)
}

/**
 * 体力上限变化：统一入口。
 *
 * 陇骁（星马岱）是「一名角色的体力上限变化时，你摸一张牌」的锁定技，
 * 所以改变体力上限的地方都应走这里，不要直接写 maxHp。
 */
// 注意：必须用 var 而不是 let。base → simayi-shan-skills → damage → base 存在循环依赖，
// damage.ts 在模块顶层调用 initMaxHpZeroHook 时 base.ts 尚未执行到本行，let 会触发 TDZ 报错导致整站白屏。
var maxHpZeroHook: ((state: GameState, general: GeneralInstance) => void) | undefined
/** 由 damage.ts 注入：体力上限降到 0 压得体力为 0 时进入濒死（避免 base ↔ dying 循环依赖） */
export function initMaxHpZeroHook(fn: (state: GameState, general: GeneralInstance) => void): void {
    maxHpZeroHook = fn
}

export function changeMaxHp(state: GameState, general: GeneralInstance, delta: number): void {
    if (!general || !delta) return
    // 鹍浴（神庞统）：体力上限始终为 1，任何增减都压回 1
    if (hasSkill(general, 'pangtong_shen_kunyu')) {
        general.maxHp = 1
        if (general.hp > 1) general.hp = 1
        return
    }
    const before = general.maxHp
    const hpBefore = general.hp
    // 体力上限可以降到 0（不是 1 封顶）
    general.maxHp = Math.max(0, general.maxHp + delta)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    if (general.hp !== hpBefore) notifyHpChanged(state, general, hpBefore)
    if (hpBefore > 0 && general.hp <= 0 && general.alive) maxHpZeroHook?.(state, general)
    if (general.maxHp === before) return
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, 'madai_xing_longxiao')) continue
        const drawn = drawCards(state, 1)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【陇骁】有角色的体力上限变化，摸${drawn.length}张牌`)
    }
    // 威重（诸葛诞觉醒后）：体力上限变化时摸两张牌
    if (hasSkill(general, 'zhugedan_weizhong')) {
        const drawn = drawCards(state, 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【威重】体力上限变化，摸${drawn.length}张牌`)
    }
}

/**
 * 陇骁（星马岱）：你对已损失体力值小于你的角色使用牌不计入次数限制。
 * 目标里只要有一名不满足就仍然受限。
 */
export function longxiaoNoLimit(
    state: GameState,
    general: GeneralInstance,
    targets: GeneralInstance[],
): boolean {
    if (!hasSkill(general, 'madai_xing_longxiao')) return false
    const lost = general.maxHp - general.hp
    if (lost <= 0) return false
    const others = (targets ?? []).filter(t => t && t.alive)
    return others.length > 0 && others.every(t => t !== general && (t.maxHp - t.hp) < lost)
}

// ─────────────────────────────────────────────────────────────
// 「不计入次数限制」的统一判据
//
// 官方规则已把「无次数限制」与「不计入次数限制」合并为后者：这类【杀】使用后
// 不占用本回合的出杀次数。引擎原先只把它当作「豁免上限」，结算时照样
// attackUsedThisTurn++，于是先出这种【杀】会吃掉常规的那一次。现在上限判断
// 与计数都走 slashIgnoresQuota，AI 报价与引擎结算共用同一份。
// ─────────────────────────────────────────────────────────────

/** “志”的上限（承帆：你至多拥有 8 个“志”） */
export const ZHI_CAP = 8

/** 承帆点数区间：6 至 5+X（X 为“志”的数量）；“志”为 0 时没有区间 */
export function chengfanRange(general: GeneralInstance): { min: number; max: number } | undefined {
    const x = general.zhiMarks ?? 0
    if (x <= 0) return undefined
    return { min: 6, max: 5 + x }
}

export function inChengfanRange(general: GeneralInstance, card: Card): boolean {
    const range = chengfanRange(general)
    return !!range && card.value >= range.min && card.value <= range.max
}

/** 镇舷（志孙权）已改版：不再有“点数不在承帆区间不计次数限制”的效果（保留导出给旧调用方） */
export function chengfanNoLimit(_general: GeneralInstance, _card: Card): boolean {
    return false
}

/** 枪舞（张星彩）：点数不小于弃置牌的【杀】不计入次数限制 */
export function qiangwuFreeOfLimit(general: GeneralInstance, card: Card): boolean {
    if (!hasSkill(general, 'zhangxingcai_qiangwu')) return false
    if (general.qiangwuValue === undefined) return false
    if (!isSlashCard(card)) return false
    return (card.value ?? 1) >= general.qiangwuValue
}

/**
 * 立牧②（刘焉）：判定区有牌时，对攻击范围内的其他角色用牌无距离和次数限制。
 * 只对“目标全部是自己以外且在攻击范围内”的牌生效。
 */
export function limuNoLimit(
    state: GameState,
    general: GeneralInstance,
    targets: GeneralInstance[],
): boolean {
    if (!hasSkill(general, 'liuyan_limu')) return false
    if (general.judgeZone.length === 0) return false
    const others = targets.filter(t => t !== general)
    if (others.length === 0 || others.length !== targets.length) return false
    return others.every(t => t.alive && getAttackRange(general, t, state.generals).inRange)
}

/** 文灿（郤正）：本回合对其用牌无距离与次数限制的角色 */
export function wenkanNoLimit(state: GameState, general: GeneralInstance, targets: GeneralInstance[]): boolean {
    if (!hasSkill(general, 'xizheng_wenkan')) return false
    if (general.wenkanTurn === undefined || general.wenkanTurn !== state.turnSerial) return false
    const list = general.wenkanTargets ?? []
    const others = targets.filter(t => t !== general)
    if (others.length === 0) return false
    return others.every(t => list.includes(state.generals.indexOf(t)))
}

/**
 * 陷阵（界高顺）：拼点赢后，本回合对该角色使用牌无距离与次数限制。
 * 三个标记在拼点结算里写入、回合开始时清空，这里再用 xianzhenTurn 卡住生效回合 ——
 * 否则标记会漏到其他角色的回合里（借刀杀人的响应等）继续生效。
 */
export function xianzhenNoLimit(
    state: GameState,
    general: GeneralInstance,
    targets: GeneralInstance[],
): boolean {
    if (!hasSkill(general, 'gaoshun_xianzhen')) return false
    if (general.xianzhenTurn === undefined || general.xianzhenTurn !== state.turnSerial) return false
    const idx = general.unlimitedTargetIndex
    if (idx === undefined) return false
    return targets.some(t => state.generals.indexOf(t) === idx)
}

/** 陷阵（界高顺）：拼点赢后，本回合对指定角色使用牌无视其防具 */
export function xianzhenIgnoresArmor(
    state: GameState,
    attacker: GeneralInstance | null | undefined,
    target: GeneralInstance | null | undefined,
): boolean {
    if (!attacker || !target || attacker === target) return false
    if (!hasSkill(attacker, 'gaoshun_xianzhen')) return false
    if (attacker.xianzhenTurn === undefined || attacker.xianzhenTurn !== state.turnSerial) return false
    if (attacker.ignoreArmorTargetIndex === undefined) return false
    return state.generals.indexOf(target) === attacker.ignoreArmorTargetIndex
}

/** 陷阵（界高顺）：本回合使用【杀】或普通锦囊牌可以额外指定的角色 */
export function xianzhenExtraTarget(state: GameState, general: GeneralInstance): GeneralInstance | undefined {
    if (!hasSkill(general, 'gaoshun_xianzhen')) return undefined
    if (general.xianzhenTurn === undefined || general.xianzhenTurn !== state.turnSerial) return undefined
    if (general.extraTargetIndex === undefined) return undefined
    const extra = state.generals[general.extraTargetIndex]
    return extra?.alive ? extra : undefined
}

/**
 * 清政（桓阶）：发动时 X 为 3，本回合「使用当前手牌」无次数限制。
 * 手牌里的【杀】不计入出杀次数，【酒】也不再受「每回合一次」的限制。
 */
export function qingzhengHandFreeThisTurn(state: GameState, general: GeneralInstance): boolean {
    return general.qingzhengFreeHandTurn !== undefined
        && general.qingzhengFreeHandTurn === state.turnSerial
}

/**
 * 诈降（界黄盖）②：本回合使用的前 X 张牌无距离与次数限制且不能被响应（X = 已损失体力值）。
 * 由 card-play 的用牌入账（noteHuanggaiZhaxiangCardUsed）维护本回合已用牌数。
 */
export function huanggaiZhaxiangFreeCard(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, 'huanggai_zhaxiang')) return false
    const x = Math.max(0, (general.maxHp ?? 0) - general.hp)
    if (x <= 0) return false
    const used = general.huanggaiZhaxiangTurn === state.turnSerial ? (general.huanggaiZhaxiangUsed ?? 0) : 0
    return used < x
}

/**
 * 【酒】次数的作用域键：每个阶段各一份额度——`turnSerial:turnPhase:actionPhaseSerial`。
 * 不只看出牌阶段：结束阶段（如 SP 蔡文姬【默识】在结束阶段使用【酒】）、同回合的额外出牌阶段
 * （殿军 / 贵相 / 观微，actionPhaseSerial 会 +1）都是新的作用域。
 */
function winePhaseKeyOf(state: GameState): string {
    return `${state.turnSerial ?? 0}:${state.turnPhase}:${state.actionPhaseSerial ?? 0}`
}

/**
 * 本阶段还能不能再使用一张【酒】（规则：**每阶段**限一次——同阶段用过即不能再喝；
 * 进入下一个阶段即重新给一次额度，与是否仍处于酒状态无关）。
 * 豁免：承帆（志孙权）点数在区间外、清政（桓阶）的手牌免限。
 * 酒色（界董卓）只提供转化来源，并没有「无次数限制」，所以不在此豁免。
 */
export function wineUsableThisTurn(state: GameState, general: GeneralInstance, card?: Card): boolean {
    if (card && chengfanNoLimit(general, card)) return true
    if (qingzhengHandFreeThisTurn(state, general)) return true
    if (huanggaiZhaxiangFreeCard(state, general)) return true
    // 突围（闪张辽）：下一张牌无次数限制，本阶段额度限制一并豁免
    if (hasSkill(general, 'zhangliao_shan_tuwei')
        && general.tuweiFreeNextCardTurn === state.turnSerial) return true
    return general.wineUsedPhaseKey !== winePhaseKeyOf(state)
}

/** 记一次「使用【酒】」（实体【酒】、视为使用【酒】共用）：进入酒状态 + 记本阶段额度 + 记基本牌使用 */
export function markWineUsed(state: GameState, general: GeneralInstance): void {
    general.wineDrunk = true
    general.wineUsedPhaseKey = winePhaseKeyOf(state)
    const used = general.basicUsedThisTurn ?? []
    if (!used.includes(BasicCardName.WINE)) general.basicUsedThisTurn = [...used, BasicCardName.WINE]
    const actual = general.basicUsedActualThisTurn ?? []
    if (!actual.includes(BasicCardName.WINE)) general.basicUsedActualThisTurn = [...actual, BasicCardName.WINE]
}

/**
 * 技能“视为使用【酒】”的统一落点：先过「每阶段一张」的额度，再记账。
 *
 * 口径：只有技能原文点名了这张牌的目标角色（或写明“无距离/不计次数”）才不吃次数，
 * 【酒】不指定目标，所以无论虚拟还是实体，都受每阶段一张的限制、并计入次数上限。
 * 返回 false 表示本阶段已经使用过【酒】、这次视为使用不成立。
 */
export function drinkVirtualWine(state: GameState, general: GeneralInstance): boolean {
    if (!wineUsableThisTurn(state, general)) return false
    markWineUsed(state, general)
    return true
}

/**
 * 联诛（吴匡）：本回合「最中间的牌」使用无距离与次数限制。
 * 统一放在这里，供 slashIgnoresQuota、距离校验、锦囊结算与 AI 候选共用。
 */
export function wukuangMiddleNoLimit(state: GameState, general: GeneralInstance, card: Card): boolean {
    return general.wukuangTurn !== undefined
        && general.wukuangTurn === (state.turnSerial ?? 0)
        && general.wukuangMiddleId === card.id
}

/**
 * 这张【杀】是否「不计入次数限制」：使用后不占用本回合的出杀次数。
 *
 * 成略 / 弓骑 / 行图 / 掠城 / 雄乱 / 立牧 / 文灿 / 陇骁 / 承帆 / 枪舞 / 清政，以及牌面
 * 自带 noAttackLimit 的虚拟【杀】（流矢、先著、雪恨…）都走这一个判据。
 * 注意「使用【杀】无次数限制」（咆哮 / 诸葛连弩）是提高次数上限，不走这里。
 */
export function slashIgnoresQuota(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): boolean {
    if (card.noAttackLimit === true) return true
    if (card.linglieFreeUse === true) return true
    // 谟猷（谋许攸）：下一张基本牌无次数限制
    if (hasSkill(general, 'xuyou_mou_mouyou') && card.category === CardCategory.BASIC
        && general.xuyouMouMouyouFreeBasicTurn !== undefined
        && general.xuyouMouMouyouFreeBasicTurn === state.turnSerial) return true
    // 突围（闪张辽）：下一张牌无次数限制
    if (hasSkill(general, 'zhangliao_shan_tuwei')
        && general.tuweiFreeNextCardTurn === state.turnSerial) return true
    // 诈降（界黄盖）：本回合使用的前 X 张牌无次数限制
    if (huanggaiZhaxiangFreeCard(state, general)) return true
    // 联诛（吴匡）：本回合最中间的牌使用无距离与次数限制
    if (wukuangMiddleNoLimit(state, general, card)) return true
    // 清政（桓阶）：X=3 的本回合使用手牌不限次数（手牌里的【杀】不占次数）
    if (!card.virtual && qingzhengHandFreeThisTurn(state, general)) return true
    // 承帆（志孙权）/ 镇舷：点数不在区间的牌
    if (chengfanNoLimit(general, card)) return true
    // 枪舞（张星彩）：点数不小于弃置牌的【杀】
    if (qiangwuFreeOfLimit(general, card)) return true
    // 成略（许攸）：与弃置牌同花色的牌
    if (hasSkill(general, 'xuyou_chenglue') && (general.chenglueSuits ?? []).includes(card.suit)) return true
    // 弓骑（界韩当）：与弃置牌同花色的【杀】
    if (general.gongqiSuit !== undefined && general.gongqiSuit === card.suit) return true
    // 行图（裴秀）：点数为上一张牌点数的倍数
    if (hasSkill(general, 'peixiu_xingtu') && general.xingtuFreeCardId === card.id) return true
    // 雄乱（张绣）：对本回合指定的角色
    if (general.xiongluanTurn !== undefined && general.xiongluanTurn === state.turnSerial
        && general.xiongluanTarget !== undefined
        && targets.some(t => state.generals.indexOf(t) === general.xiongluanTarget)) return true
    // 武圣②（SP关羽）：本阶段对指定目标的前 X 张【杀】不计次数
    if (hasSkill(general, 'guanyu_sp_wusheng')
        && general.guanyuSpTurn === state.turnSerial && (general.guanyuSpLeft ?? 0) > 0
        && targets.some(t => state.generals.indexOf(t) === general.guanyuSpTarget)) return true
    // 逐北（闪陆逊）：对本回合受到过伤害 / 失去过最后手牌的角色使用牌无次数限制
    if (hasSkill(general, 'luxun_shan_zhubei')
        && targets.some(t => (t.damageTakenThisTurn ?? 0) > 0 || t.handEmptiedTurn === state.turnSerial)) {
        return true
    }
    // 掠城（张曼成）：对本回合标记的目标使用被标记的【杀】
    if (general.luechengTurn !== undefined && general.luechengTurn === state.turnSerial
        && general.luechengTarget !== undefined
        && (general.luechengSlashIds ?? []).includes(card.id)
        && targets.some(t => state.generals.indexOf(t) === general.luechengTarget)) return true
    // 立牧（刘焉）/ 文灿（郤正）
    if (limuNoLimit(state, general, targets) || wenkanNoLimit(state, general, targets)) return true
    // 陷阵（界高顺）：拼点赢后对该角色使用牌无次数限制
    if (xianzhenNoLimit(state, general, targets)) return true
    // 陇骁（星马岱）
    return longxiaoNoLimit(state, general, targets)
}

/** 手牌数是否为全场唯一最多（骄恣） */
export function isUniqueHandMax(state: GameState, general: GeneralInstance): boolean {
    const mine = general.hand.length
    return state.generals.every((g) => !g.alive || g === general || g.hand.length < mine)
}

/**
 * 记录“本回合失去牌数”，供定品（势陈群）统计失去牌最多的角色。
 * 失去牌的入口很多（弃置、交给他人、被他人获得、使用），各处按需调用。
 */
/**
 * 「一次性弃置」钩子：一张 / 一批牌真正因弃置进入弃牌堆时触发。
 *
 * 技能模块在 init 时注册（避免 base 反向 import 技能模块造成循环依赖），
 * 弃牌原语 `discardCardsOf` 统一回调。兼虑（朱绩）就是挂在这里——
 * 以前只在弃牌阶段手写一次调用，技能里的弃置全都漏掉了。
 */
export type DiscardBatchHook = (state: GameState, general: GeneralInstance, count: number) => void

const discardBatchHooks: DiscardBatchHook[] = []

export function registerDiscardBatchHook(hook: DiscardBatchHook): void {
    if (!discardBatchHooks.includes(hook)) discardBatchHooks.push(hook)
}

/** 弃牌原语：把一批牌置入弃牌堆，并通知「一次性弃置」钩子 */
export function discardCardsOf(state: GameState, general: GeneralInstance | null, cards: Card[]): void {
    if (!cards.length) return
    // 鸾锁（神庞统）：本回合所有角色不能弃置手牌（仍留在手里的直接保留）
    if (general && luansuoActive(state)) {
        cards = cards.filter(c => !general.hand.some(h => h.id === c.id))
        if (!cards.length) return
    }
    for (const c of cards) markCentralCard(state, c)
    // 进入弃牌堆当刻通知（舰楼②即时询问等）
    enterDiscardPile(state, ...cards)
    if (!general) return
    // 罪论（诸葛瞻）的选项「本回合未弃置过牌」：只判弃置者本人，别人的牌被别人弃置不算
    general.discardedCardThisTurn = true
    for (const hook of discardBatchHooks) hook(state, general, cards.length)
    // 带牌面的「不因使用而失去」通知（萦香等）：钩子只在这里拿到具体牌
    runCardLostHooks(state, general, cards)
}

/** 鸾锁（神庞统）当前回合是否生效：找到本回合已发动鸾锁的拥有者 */
export function luansuoActiveOwner(state: GameState): GeneralInstance | undefined {
    return state.generals.find(g => hasSkill(g, 'pangtong_shen_luansuo')
        && g.luanSuoActiveTurn !== undefined && g.luanSuoActiveTurn === (state.turnSerial ?? 0))
}

export function luansuoActive(state: GameState): boolean {
    return !!luansuoActiveOwner(state)
}

/** 同步「花色相同的牌进入弃牌堆」：懒扫描弃牌堆相对回合开始基线的增量 */
export function syncLuansuoReleasedSuits(state: GameState): void {
    const owner = luansuoActiveOwner(state)
    if (!owner) return
    const seen = owner.luanSuoDiscardSeen ?? []
    const released = owner.luanSuoReleasedSuits ?? []
    let changed = false
    let releasedNow = false
    for (const c of state.discard) {
        if (seen.includes(c.id)) continue
        seen.push(c.id)
        changed = true
        if (c.suit !== CardSuit.NONE && !released.includes(c.suit)) {
            released.push(c.suit)
            releasedNow = true
        }
    }
    if (changed) {
        owner.luanSuoDiscardSeen = seen
        owner.luanSuoReleasedSuits = released
    }
    if (releasedNow) {
        addLog(state, `【鸾锁】${released.map(s => ({ spade: '♠', heart: '♥', club: '♣', diamond: '♦' } as Record<string, string>)[s] ?? s).join('、')}花色的手牌不再视为【铁索连环】`)
    }
}

/** 手牌（指定花色）此刻是否仍视为【铁索连环】 */
export function luansuoSuitActive(state: GameState, suit: CardSuit): boolean {
    if (suit === CardSuit.NONE) return false
    if (!luansuoActive(state)) return false
    syncLuansuoReleasedSuits(state)
    const owner = luansuoActiveOwner(state)
    return !(owner?.luanSuoReleasedSuits ?? []).includes(suit)
}

export function luansuoCardAsIronChain(state: GameState, card: Card): boolean {
    return luansuoSuitActive(state, card.suit)
}

export function luansuoBlocksHandDiscard(state: GameState): boolean {
    return luansuoActive(state)
}

export function noteCardLoss(state: GameState, general: GeneralInstance, count = 1): void {
    if (count <= 0 || !general) return
    const turn = state.turnSerial ?? 0
    if (general.cardLossTurn !== turn) {
        general.cardLossTurn = turn
        general.cardLossCount = 0
    }
    general.cardLossCount = (general.cardLossCount ?? 0) + count
}

/** 阶段键：回合序号 + 阶段（用于“每阶段限一次”） */
export function currentPhaseKey(state: GameState): string {
    // 出牌阶段要带上实例序号：殿军/贵相/观微会在同一回合再造一个出牌阶段，
    // 只按 turnSerial+turnPhase 取值会让「每阶段限一次」退化成「每回合限一次」。
    const base = `${state.turnSerial ?? 0}:${state.turnPhase}`
    return state.turnPhase === TurnPhase.ACTION ? `${base}:${state.actionPhaseSerial ?? 0}` : base
}

/** 轮次序号（每名存活角色各行动一次记为一轮） */
export function currentRound(state: GameState): number {
    return state.roundSerial ?? 0
}

/** 势力（魏/蜀/吴/群），可被“变更势力”改写 */
export function kingdomOf(general: GeneralInstance | undefined): string {
    if (!general) return 'qun'
    return general.kingdomOverride ?? getGeneralById(general.generalId)?.kingdom ?? 'qun'
}

/** 势力 id → 中文名。开局选势力、变更势力的提示文案共用这一份 */
export const KINGDOM_NAMES: Record<string, string> = { wei: '魏', shu: '蜀', wu: '吴', qun: '群' }

/** 场上势力数（存活角色，按 kingdomOf 口径），庸肆等技能用 */
export function kingdomCount(state: GameState): number {
    const kinds = new Set<string>()
    for (const g of state.generals) {
        if (g.alive) kinds.add(kingdomOf(g))
    }
    return kinds.size
}

// ── 苟得（孟达）──────────────────────────────────────────────
/** 苟得的四项：与执行的位掩码对应 */
export const GOUDE_DRAW = 1

export const GOUDE_DISCARD_HAND = 2

/** 记录“同势力角色本回合执行过某项”，供回合结束时的【苟得】选择 */
export function markGoude(state: GameState, actor: GeneralInstance | null, bit: number): void {
    if (!actor) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'mengda_goude')) continue
        if (kingdomOf(owner) !== kingdomOf(actor)) continue
        if (owner.goudeTurn !== state.turnSerial) {
            owner.goudeTurn = state.turnSerial
            owner.goudeMask = 0
        }
        owner.goudeMask = (owner.goudeMask ?? 0) | bit
    }
}

/**
 * 奋激的兜底检测：手牌减少的入口太多（顺牌、拆牌、技能弃置……），
 * 这里用动作前后的手牌差集补齐，只处理“非本人回合被他人弄丢手牌”的情况。
 */
export const fenjiActiveLoss = new WeakMap<GameState, Map<number, number>>()

/** 登记本人“主动使用/弃置”造成的手牌减少；奋激只把其余失去算作被动 */
export function noteFenjiActiveLoss(state: GameState, general: GeneralInstance, count = 1): void {
    const idx = state.generals.indexOf(general)
    if (idx < 0) return
    const map = fenjiActiveLoss.get(state) ?? new Map<number, number>()
    map.set(idx, (map.get(idx) ?? 0) + count)
    fenjiActiveLoss.set(state, map)
}

// 手牌/装备通用操作工具

/**
 * 从手牌或装备区查找一张牌（不移除）
 * @returns 找到的 Card，或 undefined
 */
export function findCardInHandOrEquip(general: GeneralInstance, cardId: string): Card | undefined {
    const hand = general.hand.find(c => c.id === cardId)
    if (hand) return hand
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]?.id === cardId) return general.equip[slot]!
    }
    return undefined
}

/** 在全场（弃牌堆/手牌/装备区）查找一张牌，用于回溯伤害来源的牌面花色 */
export function findCardAnywhere(state: GameState, cardId: string): Card | undefined {
    const inDiscard = state.discard.find(c => c.id === cardId)
    if (inDiscard) return inDiscard
    for (const general of state.generals) {
        const found = findCardInHandOrEquip(general, cardId)
        if (found) return found
    }
    return undefined
}

/** 目标区域（手牌 / 装备区 / 判定区）里是否有牌 */
export function hasCardInArea(general: GeneralInstance): boolean {
    return general.hand.length > 0
        || Object.values(general.equip).some(Boolean)
        || general.judgeZone.length > 0
}

/**
 * 角色自己的牌（手牌区 / 装备区）里是否有牌。
 * 判定区的牌不属于该角色，因此「弃置/获得其一张牌」这类写法不能把判定区算进去。
 */
export function hasCardInHandOrEquip(general: GeneralInstance): boolean {
    return general.hand.length > 0
        || Object.values(general.equip).some(Boolean)
}

/** 战神（吕布-竞）：是否已获得指定编号的效果 */
export function zhanshenEffect(general: GeneralInstance | null | undefined, effect: number): boolean {
    return !!general && hasSkill(general, 'lvbu_jing_zhanshen')
        && (general.zhanshenEffects ?? []).includes(effect)
}

/** 恪守（陆抗）：是否能凑出两张颜色相同的手牌 */
export function sameColorPairAvailable(general: GeneralInstance): boolean {
    const red = general.hand.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    return red >= 2 || general.hand.length - red >= 2
}

// ── 忍戒 / 拜印 / 连破 / 极略（神司马懿）────────────────────────

/** 忍戒（神司马懿）：当前“忍”标记数量 */
export function renjieMarksOf(general: GeneralInstance): number {
    return general.renjieMarks ?? 0
}

/** 极略：移去 1 枚“忍”作为发动代价；不足时返回 false（不发动） */
export function spendRenjie(state: GameState, general: GeneralInstance): boolean {
    const marks = renjieMarksOf(general)
    if (marks <= 0) return false
    general.renjieMarks = marks - 1
    addLog(state, `【${getGeneralName(general)}】【极略】移去1枚“忍”（剩余${general.renjieMarks}枚）`)
    return true
}

/** 记录本回合使用过的基本牌（活墨：本回合用过的基本牌不能再被转化） */
export function indexOfGeneral(state: GameState, general: GeneralInstance): number {
    return state.generals.indexOf(general)
}

/**
 * 技能文本里的「与你距离1以内的角色」是否包含对方。
 *
 * 三国杀的距离从 1 起算，所以「距离1以内」的集合里天然有自己的位置（距离 0）；
 * 不能直接拿 getAttackRange 的 distance 判 <=1 —— 骑马 / 马术 / 镇卫 这些修正会让
 * 自身距离算成 0 以外的值。先判同一角色，其余仍按有效距离（含修正）算。
 */
export function isWithinDistanceOne(
    state: GameState,
    owner: GeneralInstance | null | undefined,
    other: GeneralInstance | null | undefined,
): boolean {
    if (!owner || !other) return false
    if (owner === other) return true
    return getAttackRange(owner, other, state.generals).distance <= 1
}

/**
 * 本回合还能使用几张【杀】——引擎结算与 AI 报价共用的唯一口径。
 *
 * 两边各写一份的历史教训（seed 27032）：legal-actions 漏了怀兵 / 战神 / 缨，
 * 而怀兵又是「改为」整段覆盖，结果 AI 报价说有次数、引擎却说没有，连着被拒三次、
 * 出牌阶段整段空过。所以这里一份实现，index.ts 的 slashQuotaThisTurn 与
 * legal-actions 的 slashQuota 都只做转发。
 */
export function slashQuota(state: GameState, general: GeneralInstance): number {
    if (general.cannotSlashTurn) return 0
    // 武翊（势赵云）：基本牌牌名数达到 2 后使用基本牌无次数限制
    if (general.wuyiNoLimit) return state.skillLimitRule === 'limited' ? 5 : 999
    // 怀兵（SP刘封）：「改为」红色牌数量——诸葛连弩 / 咆哮 / 其它加成都在这之下
    if (general.huaibingCount !== undefined) return Math.max(0, general.huaibingCount)
    // 诸葛连弩 / 咆哮都是“不限次数”；开启“限五次”规则时统一按 5 张计
    const unlimitedCap = state.skillLimitRule === 'limited' ? 5 : 999
    // 同裳（向宠）：共享伙伴的武器效果（自己没有武器时借用伙伴的诸葛连弩）
    const hasCrossbow = effectiveWeaponOf(state, general)?.card.name === EquipmentCardName.CROSSBOW
    const enhancedCrossbow = state.weaponEnhance === true && hasCrossbow
    let quota = 1
    // 毅烈（陈武）：使用基本牌与摸两张牌的次数相同 ⇒ 使用【杀】无次数限制
    if (hasSkill(general, 'chenwu_yilie')
        && (general.xiongwangBasic ?? 0) === (general.xiongwangDrawTwo ?? 0)) quota = unlimitedCap
    else if (hasSkill(general, 'zhangfei_paoxiao') || hasSkill(general, 'zhangfei_mou_paoxiao')) quota = unlimitedCap
    else if (hasCrossbow) {
        // 加强版是锁定技：出牌阶段使用【杀】的上限改为**体力上限**（不是当前体力）。
        // 上面几条已经给出“无次数限制”的技能先行命中，诸葛连弩这条就不再生效。
        quota = enhancedCrossbow ? Math.max(0, general.maxHp) : unlimitedCap
    }
    return quota + (general.dufengBonus ?? 0) + (general.extraSlashCount ?? 0)
        + ((general.huojunSlashBonus ?? general.huojunBonus) ?? 0)
        + (general.qimouSlashBonus ?? 0)
        + (zhanshenEffect(general, 4) ? 1 : 0)
        + (general.slashLimitDelta ?? 0)
        + (general.mingjianBonus ? 1 : 0)
        + (hasSkill(general, 'doudizhu_bahu') ? 1 : 0)
        + (general.yingMark ? 1 : 0)
        // 无前②（神吕布）：使用【杀】的次数 +X，X 为当前拥有【无双】的角色数
        + (hasSkill(general, 'lvbu_shen_wuqian') ? wushuangHolderCount(state) : 0)
        // 指誓（吉平）：出牌阶段使用【杀】的次数上限 +X（X 为“指”的数量）
        + (hasSkill(general, 'jiping_zhishi') ? (general.zhishiMarks ?? 0) : 0)
        // 横野②（谋吕蒙）：出牌阶段使用【杀】次数 +X（本局累加，最多+3）
        + (hasSkill(general, 'lvmeng_mou_hengye') ? (general.lvmengMouHengyeSha ?? 0) : 0)
        // 积著（谋赵云）：出【杀】次数 +“积著”牌名数
        + (hasSkill(general, 'zhaoyun_mou_jizhu')
            ? new Set(((general as any).zhaoyunMouJizhuCards ?? []).map((c: Card) => String(c.name))).size
            : 0)
        // 积谷（祖逖）：之后每个出牌阶段的出杀次数累加
        + (hasSkill(general, 'zuti_jigu') ? (general.zutiJiguSlashBonus ?? 0) : 0)
}

/** 是否拥有任意形态的【无双】（吕布 / 谋吕布 / 吕玲绮） */
export function hasWushuangSkill(general: GeneralInstance): boolean {
    return hasSkill(general, 'lvbu_wushuang') || hasSkill(general, 'lvbu_mou_wushuang')
        || hasSkill(general, 'lvlingqi_wushuang')
}

/** 当前拥有【无双】的存活角色数（无前②的 X；神吕布自己有「☆无双」，通常为 1） */
export function wushuangHolderCount(state: GameState): number {
    return state.generals.filter(g => g.alive && hasWushuangSkill(g)).length
}

/**
 * 重置武将牌的统一入口。
 * 结营（神刘备）：拥有【结营】的角色即将重置时取消之，返回 false 表示重置被取消。
 */
export function tryResetChain(state: GameState, general: GeneralInstance, reason: string): boolean {
    if (!general.alive || !general.chained) return false
    if (hasSkill(general, 'liubei_shen_jieying')) {
        addLog(state, `【${getGeneralName(general)}】【结营】取消了武将牌的重置（${reason}）`)
        return false
    }
    general.chained = false
    general.jieyingBonus = false
    addLog(state, `【${getGeneralName(general)}】重置（${reason}）`)
    const seat = state.generals.indexOf(general)
    if (seat >= 0) addFx(state, { kind: 'status', actor: seat, statusChange: 'unchain' })
    return true
}

/**
 * 这个角色此刻能否被「重置武将牌」类效果选中（AI 报价与引擎结算共用）。
 * 结营（神刘备）是锁定技，会取消即将进行的重置——选了他等于白付代价。
 */
export function canResetChainTarget(general: GeneralInstance | null | undefined): boolean {
    return !!general?.alive && !!general.chained && !hasSkill(general, 'liubei_shen_jieying')
}

/**
 * 视为使用的虚拟牌登记表。虚拟牌不进入手牌/装备/弃牌堆，dealDamage 用
 * findCardAnywhere 找不到它，会漏掉 didDamage 标记（谋溃、侵凌按“是否造成过伤害”结算都依赖它）。
 */
export const virtualCardRegistry = new Map<string, Card>()

export function exportVirtualCardsFor(state: GameState): Array<[string, Card]> {
    const stateJson = JSON.stringify(state)
    return [...virtualCardRegistry]
        .filter(([id]) => stateJson.includes(id))
        .map(([id, card]) => [id, { ...card }])
}

export function importVirtualCardsFor(state: GameState, entries: Array<[string, Card]> | null | undefined): void {
    for (const [id, card] of entries ?? []) {
        const embedded = findEmbeddedCard(state, id)
        virtualCardRegistry.set(id, embedded ?? { ...card })
    }
}

function findEmbeddedCard(node: unknown, id: string, seen = new Set<object>()): Card | undefined {
    if (!node || typeof node !== 'object' || seen.has(node)) return undefined
    seen.add(node)
    const record = node as Record<string, unknown>
    if (record.id === id && typeof record.name === 'string' && typeof record.category === 'string') {
        return node as Card
    }
    for (const value of Array.isArray(node) ? node : Object.values(record)) {
        const found = findEmbeddedCard(value, id, seen)
        if (found) return found
    }
    return undefined
}

/** 镇御（谋朱然）：本轮已用过同名牌且还没用同名牌的手牌解除失效 */
export function zhenyuBlockedReason(state: GameState, general: GeneralInstance): string | undefined {
    if (!general.alive || !hasSkill(general, 'zhuran_mou_zhenyu')) return '你没有此技能'
    if (general.zhenyuUsedName && general.zhenyuUsedRound === currentRound(state)) return '本轮已发动过【镇御】'
    if (!state.generals.some(g => g.alive && !g.chained)) return '没有未横置的角色'
    return undefined
}

/** 横置目标：优先未横置的敌人，其次其他角色，最后自己 */
export function pickZhenyuChainTarget(state: GameState, owner: GeneralInstance): GeneralInstance | undefined {
    const pool = state.generals.filter(g => g.alive && !g.chained)
    return [...pool].sort((a, b) => {
        const aFoe = a.faction !== owner.faction ? 1 : 0
        const bFoe = b.faction !== owner.faction ? 1 : 0
        return bFoe - aFoe || b.hand.length - a.hand.length
    })[0]
}

/** 镇御：记录本轮以此法使用的基本牌牌名 */
export function markZhenyuUsed(state: GameState, general: GeneralInstance, name: string): void {
    general.zhenyuUsedName = name
    general.zhenyuUsedRound = currentRound(state)
}

/** 使用手牌中与镇御记录相同的基本牌后，技能立即恢复 */
export function clearZhenyuOnHandBasic(general: GeneralInstance, name: string): void {
    if (!general.zhenyuUsedName) return
    if (general.zhenyuUsedName === name) general.zhenyuUsedName = undefined
}

/** 牌的类别名称（强识等技能日志用） */
export function cardCategoryLabel(category: CardCategory): string {
    return category === CardCategory.BASIC ? '基本牌'
        : category === CardCategory.TRICK ? '锦囊牌'
            : category === CardCategory.EQUIPMENT ? '装备牌' : '牌'
}

/** 手牌保留价值：越高越不想弃掉（弃牌 / 离魂交还等自动选牌共用） */
export function cardKeepValue(c: Card): number {
    if (c.name === BasicCardName.PEACH) return 100
    if (c.name === BasicCardName.DODGE) return 80
    if (c.name === BasicCardName.ATTACK || c.name === BasicCardName.FIRE_SLASH
        || c.name === BasicCardName.THUNDER_SLASH) return 70
    if (c.name === BasicCardName.WINE) return 55
    // 毒（加强版牌堆）：留在手里不触发任何效果；失去（除自己使用外）会给 1 枚“毒”标记
    // → 比普通废牌（30）略高一点，AI 宁可先弃弃牌堆里的普通牌，也不轻易让它离手
    if (c.name === BasicCardName.POISON) return 45
    if (c.category === CardCategory.EQUIPMENT) return 50
    return 30
}

/** 自动挑选一张价值最低的手牌 */
export function lowValueCard(general: GeneralInstance, filter: (c: Card) => boolean = () => true): Card | undefined {
    return [...general.hand].filter(filter).sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
}

// ── 通用工具：牌查找、区域判定、势力/座次、牌的保留价值 ──

export function aliveGeneralIndices(state: GameState, filter?: (g: GeneralInstance) => boolean): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (!filter || filter(g)))
        .map(({ i }) => i)
}

export function generalAttackRange(state: GameState, general: GeneralInstance): number {
    const other = state.generals.find((g) => g !== general) ?? general
    return getAttackRange(general, other, state.generals).range
}

/** 从 from 开始按座次排列（善刀的五谷丰登选牌顺序） */
export function seatOrderFrom(state: GameState, from: GeneralInstance, list: GeneralInstance[]): GeneralInstance[] {
    const n = state.generals.length
    const start = indexOfGeneral(state, from)
    return [...list].sort((a, b) =>
        ((indexOfGeneral(state, a) - start + n) % n) - ((indexOfGeneral(state, b) - start + n) % n))
}

// 族陈群 / 族陈泰

/** 同族：按武将名的姓氏判断，「族/界/SP/谋/竞/转/神」等前缀不计 */
export const CLAN_PREFIXES = ['族', '界', 'SP', '谋', '竞', '转', '神', '星', 'OL']

export function clanOf(general: GeneralInstance): string {
    let name = getGeneralById(general.generalId)?.name ?? ''
    for (const prefix of CLAN_PREFIXES) {
        if (name.startsWith(prefix)) {
            name = name.slice(prefix.length)
            break
        }
    }
    return name.slice(0, 1)
}

export function sameClan(a: GeneralInstance, b: GeneralInstance): boolean {
    const clan = clanOf(a)
    return clan.length > 0 && clan === clanOf(b)
}

/** 按后缀找角色拥有的技能 id（宗族技在不同武将上共用同一后缀，如 _daojie/_quhuo/_zelie/_zhongliu） */
export function clanSkillIdOf(general: GeneralInstance, suffix: string): string | undefined {
    const def = getGeneralById(general.generalId)
    const ids = new Set<string>([
        ...(def?.skills.map(s => s.id) ?? []),
        ...((general.acquiredSkills ?? []) as string[]),
    ])
    for (const id of ids) {
        if (id.endsWith(suffix) && hasSkill(general, id)) return id
    }
    return undefined
}

// 族陆郁生 / 族陆景 / 族陆康

export function equipCardsOf(general: GeneralInstance): Card[] {
    return Object.values(general.equip).filter((c): c is Card => !!c)
}

// 族钟会 / 族钟毓 / 族钟繇

/** 三名族钟氏各自的【保族】技能 id */
export const BAOZU_SKILL_IDS = ['zhonghui_zu_baozu', 'zhongyu_zu_baozu', 'zhongyao_zu_baozu', 'zhongyan_zu_baozu']

/** 角色当前拥有的【保族】技能 id（没有则 undefined） */
export function baozuSkillOf(general: GeneralInstance): string | undefined {
    return BAOZU_SKILL_IDS.find(id => hasSkill(general, id))
}

/** 止息：判断此牌能否使用。出牌前查询（legal-actions）与实际结算共用这一份判据 */
export function expansionCardUseBlocked(general: GeneralInstance, _card?: Card): string | undefined {
    if (general.zhixiPhase || general.meibuZhixi) return '【止息】：本阶段不能再使用牌'
    if (_card && hasSkill(general, 'chenshi_qingbei') && general.chenshiQingbeiSuits?.includes(_card.suit)) {
        return '【擎北】：本轮不能使用此花色的牌'
    }
    return undefined
}

/** 因装备替换置入弃牌堆：俭衣只认“因弃置”置入的防具牌，替换不算 */
export function pushReplacedEquip(state: GameState, card: Card): void {
    card.replacedEquipTurn = state.turnSerial
    enterDiscardPile(state, card)
}

// ─────────────────────────────────────────────────────────────
// 中央区（规则集 3.0）：本回合因使用、打出、弃置、判定而离场的牌先进入中央区，
// 回合完全结束时统一归入弃牌堆。物理上仍存放在 state.discard，用 centralTurn 区分。
// ─────────────────────────────────────────────────────────────

/** 废除判定区的技能名（雄乱 / 烈誓），用于拒绝提示与界面说明 */
export function judgeZoneAbolishedSkillLabel(general: GeneralInstance): string {
    if (general.abolishedJudgeZoneSource) return general.abolishedJudgeZoneSource
    if (hasSkill(general, 'xuncai_zu_lieshi')) return '烈誓'
    return '雄乱'
}

export function markCentralCard(state: GameState, card: Card): void {
    if (card.virtual) return
    card.centralTurn = state.turnSerial ?? 0
}

/** 当前回合的中央区牌（不含已归入弃牌堆的往回合牌） */
/** 岸然牌：本回合使用的下一张牌不能为「岸然」牌（作者确认口径，覆盖使用与响应入口） */
export function anranCardBlocked(state: GameState, card: Card | undefined): boolean {
    return !!card && card.anranBlockTurn !== undefined && card.anranBlockTurn === state.turnSerial
}

/** 革制封牌：本回合只能使用指定类别的牌（同时覆盖自己与伤害来源，使用/打出/响应入口） */
export function gezhiBlocksCategory(state: GameState, general: GeneralInstance, category: CardCategory): boolean {
    if (general.gezhiLockTurn !== state.turnSerial) return false
    const categories = general.gezhiLockCategories
    if (!categories || categories.length === 0) return false
    return !categories.includes(category)
}

export function gezhiBlocksCard(state: GameState, general: GeneralInstance, card: Card | undefined): boolean {
    return !!card && gezhiBlocksCategory(state, general, card.category)
}

export function getCentralCards(state: GameState): Card[] {
    const turn = state.turnSerial ?? 0
    return state.discard.filter(c => c.centralTurn === turn)
}

/** 弃牌堆牌：排除仍在中央区的本回合牌 */
export function getDiscardPileCards(state: GameState): Card[] {
    const turn = state.turnSerial ?? 0
    return state.discard.filter(c => c.centralTurn !== turn)
}

/** 回合完全结束时调用：本回合中央区牌全部归入弃牌堆 */
export function flushCentralZone(state: GameState): void {
    const turn = state.turnSerial ?? 0
    for (const c of state.discard) {
        if (c.centralTurn === turn) delete c.centralTurn
    }
}

/** 从弃牌堆/中央区取走一张牌后清掉中央区标记，避免流转到别处后仍被当作中央区牌 */
export function clearCentralMark(card: Card): void {
    if (card.centralTurn !== undefined) delete card.centralTurn
}

// ─────────────────────────────────────────────────────────────
// 移牌（巧变 / 尊嫡 / 知略）：三个技能共用的候选、合法性与结算
// ─────────────────────────────────────────────────────────────

/**
 * 场上可被“移动”的牌：装备区（目标同槽位必须为空，不替换）与判定区
 * （目标判定区不能已有同名延时锦囊）。判定区的牌不属于角色，但对这类
 * “移动场上一张牌”的技能仍是合法牌。
 */
export function movableFieldCards(src: GeneralInstance, dest: GeneralInstance): Card[] {
    const cards: Card[] = []
    for (const slot of Object.values(EquipSlot)) {
        const eq = src.equip[slot]
        if (eq && !dest.equip[slot]) cards.push(eq)
    }
    for (const card of src.judgeZone) {
        if (!dest.judgeZone.some(c => c.name === card.name)) cards.push(card)
    }
    return cards
}

/** 某张牌能否从 src 移到 dest；候选列表与结算共用同一判据 */
export function fieldMoveLegal(src: GeneralInstance, dest: GeneralInstance, cardId: string): boolean {
    return movableFieldCards(src, dest).some(c => c.id === cardId)
}

/**
 * 执行移牌：装备不替换同槽已占用的目标，判定区不能有同名延时锦囊。
 * 牌真的离开原角色后才记 lostCardTurn，并触发枭姬 / 屯田。
 */
export function applyFieldMove(
    state: GameState,
    mover: GeneralInstance,
    srcIdx: number,
    destIdx: number,
    cardId: string,
    skillName: string,
): boolean {
    const src = state.generals[srcIdx]
    const dest = state.generals[destIdx]
    if (!src?.alive || !dest?.alive) return false
    if (!fieldMoveLegal(src, dest, cardId)) return false
    for (const slot of Object.values(EquipSlot)) {
        const card = src.equip[slot]
        if (!card || card.id !== cardId) continue
        src.lostCardTurn = state.turnSerial
        clearEquipSlot(state, src, slot)
        triggerXiaoji(state, src)
        checkTuntian(state, src)
        dest.equip[slot] = card
        addLog(state, `【${getGeneralName(mover)}】发动【${skillName}】，将【${getGeneralName(src)}】的${cardFullName(card)}移动到【${getGeneralName(dest)}】的装备区`)
        return true
    }
    const jIdx = src.judgeZone.findIndex(c => c.id === cardId)
    if (jIdx < 0) return false
    const card = src.judgeZone[jIdx]
    src.lostCardTurn = state.turnSerial
    src.judgeZone.splice(jIdx, 1)
    checkTuntian(state, src)
    dest.judgeZone.push(card)
    addLog(state, `【${getGeneralName(mover)}】发动【${skillName}】，将【${getGeneralName(src)}】判定区的${cardFullName(card)}移动到【${getGeneralName(dest)}】的判定区`)
    return true
}


/** 装备区牌数（不含判定区与手牌） */
export function equipCountOf(general: GeneralInstance): number {
    return Object.values(general.equip).filter((c) => !!c).length
}

/** 减 1 点体力上限（暴袭代价）；体力值随之压到上限 */
export function reduceMaxHp(state: GameState, general: GeneralInstance, reason: string): void {
    if (!general.alive) return
    const hpBefore = general.hp
    general.maxHp = Math.max(0, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    if (general.hp !== hpBefore) notifyHpChanged(state, general, hpBefore)
    if (hpBefore > 0 && general.hp <= 0 && general.alive) maxHpZeroHook?.(state, general)
    addLog(state, `【${getGeneralName(general)}】${reason}：减1点体力上限（${general.hp}/${general.maxHp}）`)
}

/** 加护甲点（护甲不是体力，单独记账；日志口径统一在这里） */
export function gainArmorPoints(state: GameState, general: GeneralInstance, amount: number, label: string): void {
    general.armorPoints = (general.armorPoints ?? 0) + amount
    addLog(state, `【${getGeneralName(general)}】【${label}】获得${amount}点护甲（当前${general.armorPoints}点）`)
}

/** 虚拟锦囊里不需要指定单目标的群伤牌（视为使用时直接结算） */
/** 可被金烬 / 十计声明的普通锦囊（不含无懈与延时锦囊） */
export const VIRTUAL_TRICK_NAMES: TrickCardName[] = [
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN,
    TrickCardName.HARVEST, TrickCardName.BORROW_SWORD, TrickCardName.FIRE_ATTACK,
    TrickCardName.IRON_CHAIN,
]

export const AOE_VIRTUAL_TRICKS: TrickCardName[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
]

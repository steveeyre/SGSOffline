/**
 * 技能实现：曹仁 · 佯北 / 阴锋（乱斗池新增）。
 *
 * 佯北：准备阶段与结束阶段可翻面摸三张；代价是对手能拆——曹仁使用【杀】或普通锦囊
 * 指定唯一目标后，该目标可弃光手牌令【佯北】本回合失效。
 * （翻面在三国杀里是「背面向上的角色跳过下回合」/「正面翻回则多打一回合」，故这条是用牌权换回合权。）
 *
 * 阴锋：每回合首次造成伤害后，把受伤角色的体力上限压到其当前体力，并给其挂上
 * 「造成/受到的伤害均视为失去体力」的标记，直到曹仁的下个回合开始。
 * 伤害转失去体力的判定挂在 damage.ts（dealDamage）里，本模块只提供判定函数，
 * 反向依赖由 index.ts 注入，避免 damage → caoren-skills → damage 的循环。
 */
import { Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { cardDisplayName, isSlashName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillOption, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { changeMaxHp, gainArmorPoints, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDamageAsHpLoss } from './damage-hooks'

export interface CaorenSkillDeps {
    /** 翻面（含法恩 / 酒诗等连带效果），由 index.ts 注入 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
    /** 从手牌或装备区移除一张牌（弃光手牌时复用统一入口），由 index.ts 注入 */
    removeCardFromHandOrEquip: (state: GameState, general: GeneralInstance, cardId: string) => Card | { error: string }
}

let deps: CaorenSkillDeps

export function initCaorenSkills(d: CaorenSkillDeps): void {
    deps = d
}

// ═════════════════════════════════════════════════════════════
// 佯北
// ═════════════════════════════════════════════════════════════

/** 准备阶段 / 结束阶段：翻面并摸三张牌（本回合被目标拆掉时不再询问） */
function askBangbei(state: GameState, general: GeneralInstance, phase: 'prep' | 'end'): void {
    if (!general.alive || !hasSkill(general, 'caoren_bangbei')) return
    if (general.bangbeiDisabledTurn === state.turnSerial) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caoren_bangbei',
            skillName: '佯北',
            description: '翻面并摸三张牌',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【佯北】翻面并摸三张牌`)
}

export function maybeCaorenBangbeiPrep(state: GameState, general: GeneralInstance): void {
    askBangbei(state, general, 'prep')
}

export function maybeCaorenBangbeiEnd(state: GameState, general: GeneralInstance): void {
    askBangbei(state, general, 'end')
}

/**
 * 佯北的拆解：曹仁使用【杀】或普通锦囊指定唯一目标后，该目标可弃置所有手牌令【佯北】本回合失效。
 * 插在 queueBase（这张牌自己的结算询问之前），与佐定同口径。
 */
export function maybeCaorenBangbeiTargetAsk(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    queueBase: number,
): void {
    if (!general.alive) return
    if (!hasSkill(general, 'caoren_bangbei')) return
    if (general.bangbeiDisabledTurn === state.turnSerial) return
    const isSlash = card.category === CardCategory.BASIC && isSlashName(card.name)
    const isNormalTrick = card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
    if (!isSlash && !isNormalTrick) return
    const alive = targets.filter(t => !!t?.alive)
    if (alive.length !== 1) return
    const target = alive[0]
    if (target === general || target.hand.length === 0) return
    state.pendingResponseQueue.splice(Math.min(queueBase, state.pendingResponseQueue.length), 0, {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'caoren_bangbei',
            skillName: '佯北',
            description: '弃置所有手牌，令【佯北】本回合失效',
            caoren_bangbei_declineOwner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】【佯北】：【${getGeneralName(target)}】可弃置所有手牌令其本回合失效（${cardDisplayName(card)}）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoren_bangbei', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'caoren_bangbei')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    // 目标拆解：弃光手牌，佯北本回合失效
    const ownerIdx = ctx.caoren_bangbei_declineOwner
    if (ownerIdx !== undefined) {
        const owner = state.generals[ownerIdx]
        if (!owner || general.hand.length === 0) return
        const ids = general.hand.map(c => c.id)
        let discarded = 0
        for (const id of ids) {
            const removed = deps.removeCardFromHandOrEquip(state, general, id)
            if (!('error' in removed)) discarded += 1
        }
        if (discarded === 0) return
        owner.bangbeiDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】弃置${discarded}张手牌，【${getGeneralName(owner)}】的【佯北】本回合失效`)
        return
    }
    // 曹仁自己：翻面并摸三张牌
    if (!hasSkill(general, 'caoren_bangbei')) return
    deps.flipGeneral(state, general, '佯北')
    const drawn = drawCards(state, 3)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【佯北】，摸${drawn.length}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 阴锋
// ═════════════════════════════════════════════════════════════

/**
 * 阴锋的标记是否生效：被挂上标记的角色，其造成与受到的伤害都改为失去体力。
 * 标记在下一次曹仁回合开始时清除；曹仁阵亡或失去技能时一并失效。
 */
export function yinfengDamageConverted(state: GameState, general: GeneralInstance | null | undefined): boolean {
    if (!general) return false
    const ownerIdx = general.yinfengOwnerIndex
    if (ownerIdx === undefined) return false
    const owner = state.generals[ownerIdx]
    return !!owner?.alive && hasSkill(owner, 'caoren_yinfeng')
}

/** 阴锋：每回合首次造成伤害后，压体力上限并挂标记 */
export function maybeCaorenYinfengAfterDamage(
    state: GameState,
    attacker: GeneralInstance | null | undefined,
    target: GeneralInstance | null | undefined,
    amount: number,
): void {
    if (amount <= 0 || !attacker || !target || attacker === target || !attacker.alive) return
    if (!hasSkill(attacker, 'caoren_yinfeng')) return
    if (attacker.yinfengDamageTurn === state.turnSerial) return
    attacker.yinfengDamageTurn = state.turnSerial
    if (!target.alive) return
    const before = target.maxHp
    if (target.hp > 0 && target.hp < target.maxHp) {
        changeMaxHp(state, target, target.hp - target.maxHp)
    }
    target.yinfengOwnerIndex = indexOfGeneral(state, attacker)
    addLog(state, `【${getGeneralName(attacker)}】【阴锋】：【${getGeneralName(target)}】的体力上限${before === target.maxHp ? '不变' : `减至${target.maxHp}`}，直到${getGeneralName(attacker)}的下个回合开始，其造成与受到的伤害均视为失去体力`)
}

/** 曹仁的下个回合开始：清除阴锋标记 */
export function clearCaorenYinfengMarks(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'caoren_yinfeng')) return
    const selfIdx = indexOfGeneral(state, general)
    let cleared = 0
    for (const g of state.generals) {
        if (g.yinfengOwnerIndex !== selfIdx) continue
        g.yinfengOwnerIndex = undefined
        cleared += 1
    }
    if (cleared > 0) {
        addLog(state, `【${getGeneralName(general)}】回合开始，【阴锋】的${cleared}名角色的伤害视为失去体力效果结束`)
    }
}

// 阴锋：伤害结算的「是否视为失去体力」判定与「造成伤害后」触发，均由 damage 侧按注册表询问
registerDamageAsHpLoss((state, general) => yinfengDamageConverted(state, general))
registerDamageAftershock('afterDamageAny', 10, ({ state, attacker, target, amount }) => {
    maybeCaorenYinfengAfterDamage(state, attacker, target, amount)
})

/**
 * 解围①（谋曹仁）：受到伤害后，若武将牌背面朝上，可选择翻面或获得 1 点护甲（每次伤害只问一次）。
 *
 * 原为 `damage.ts` 的模块级 helper，只在该文件的「存活且未濒死」段末尾被调用（刚烈之后、解围位）。
 * 现挂 `afterDamageAliveAsk` order 50：同一次锚点调用内排在刚烈 40 之后，与原来相邻顺序一致。
 */
registerDamageAftershock('afterDamageAliveAsk', 50, ({ state, target }) => {
    if (!target.alive || !hasSkill(target, 'caoren_mou_jiewei')) return
    if (!target.flipped) return
    const ownerIdx = state.generals.indexOf(target)
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'caoren_mou_jiewei'
        && p.targetGeneralIndex === ownerIdx)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'caoren_mou_jiewei',
            skillName: '解围',
            description: '选择一项：1.翻面；2.获得1点“护甲”',
            options: [
                { action: 'flip', label: '翻面' },
                { action: 'armor', label: '获得1点“护甲”' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【解围】`)
})

/** 解围②：选择翻面或获得护甲 */
registerSkillOption('caoren_mou_jiewei', (state, general, _pending, action) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, 'caoren_mou_jiewei')) return
    if (action === 'armor') {
        gainArmorPoints(state, general, 1, '解围')
        return
    }
    if (action === 'flip' && general.flipped) deps.flipGeneral(state, general, '解围')
})
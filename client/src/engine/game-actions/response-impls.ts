/**
 * 响应表要用、但实现上不属于「表」的结算小件：承启的牌名集合、击力/先主/闪道/军功/惠民/割治的判定与询问。
 *
 * 于是 responses 依赖 index、index 又依赖 responses 的表，求值顺序一旦变化就会读到半成品。
 * 现在两边都直接 import 本文件，index → responses 变成单向。
 * 见 docs/archive/log/2026-12-09-index-wiring.md §13。
 */
import { cardNameLength } from '../card-name-length'
import { cardFullName } from '../card-utils'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { enterDiscardPhaseOrSkip } from '../turn-manager'
import { cardKeepValue, checkTuntian, clearEquipSlot, indexOfGeneral, triggerLianying, triggerXiaoji } from './base'
import { virtualSlashTargetIndices } from './card-play'
import { removeCardFromHandOrEquip } from './damage'
import { handAndEquipOf } from './respond'
import { borrowHolderCandidates, finishGezhiDiscard } from './skill-asks'
import { isChengqiSlash } from './skill-resolve'
import { BasicCardName, Card, CardCategory, EquipSlot, GameState, GeneralInstance, ResponseType, TrickCardName } from 'sgsoffline-shared'

export const CHENGQI_SELF_NAMES: string[] = [BasicCardName.PEACH, BasicCardName.WINE, TrickCardName.DRAW_TWO]

/** 承启：单目标牌名的合法目标 */

export function continuePlayPhaseEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || state.pendingResponseQueue.length > 0) return
    enterDiscardPhaseOrSkip(state, general)
}

/** 移除某张【杀】对某目标的响应询问（用于“此杀无效”类效果） */

export function applyJieli(state: GameState, owner: GeneralInstance, targetIdx: number, y: number): boolean {
    const target = state.generals[targetIdx]
    if (!target?.alive || target.hand.length === 0) return false
    const maxLen = Math.max(...target.hand.map(c => cardNameLength(c)))
    if (maxLen <= 0) return false
    const viewed = target.hand.filter(c => cardNameLength(c) === maxLen)
    addLog(state, `【${getGeneralName(owner)}】【诫厉】观看【${getGeneralName(target)}】的${viewed.length}张牌名字数最大的手牌（${maxLen}字）`)
    const n = Math.min(viewed.length, Math.max(0, y), state.deck.length)
    if (n <= 0) {
        addLog(state, '【诫厉】没有可交换的牌')
        return false
    }
    // 交换哪几张由发动者从观看过的牌里自己选（可以放弃，不换）
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhongyao_zu_jieli_pick',
            skillName: '诫厉',
            description: `选择至多${n}张牌名字数最大的手牌，用其中任意张交换牌堆顶的等量牌`,
            count: n,
            minCount: 0,
            maxCount: n,
            mode: 'jieli',
            candidateCardIds: viewed.map(c => c.id),
            zhongyao_zu_jieli_targetIndex: targetIdx,
            zhongyao_zu_jieli_maxSwap: n,
        },
    })
    return true
}

/** 诫厉：按玩家选定的牌完成交换（选 0 张即放弃交换） */
export function applyJieliPick(
    state: GameState,
    owner: GeneralInstance,
    targetIdx: number,
    ids: string[],
    maxSwap: number,
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const maxLen = Math.max(0, ...target.hand.map(c => cardNameLength(c)))
    const picked: Card[] = []
    for (const id of ids) {
        if (picked.length >= maxSwap) break
        const card = target.hand.find(c => c.id === id && cardNameLength(c) === maxLen)
        if (card && !picked.includes(card)) picked.push(card)
    }
    const n = Math.min(picked.length, state.deck.length)
    if (n <= 0) {
        addLog(state, '【诫厉】放弃交换')
        return
    }
    const give = picked.slice(0, n)
    const taken = state.deck.splice(0, n)
    for (const card of give) {
        const idx = target.hand.indexOf(card)
        if (idx >= 0) target.hand.splice(idx, 1)
    }
    state.deck.unshift(...give)
    target.hand.push(...taken)
    addLog(state, `【${getGeneralName(owner)}】【诫厉】将${give.map(c => cardFullName(c)).join('、')}置于牌堆顶，交换来${taken.map(c => cardFullName(c)).join('、')}`)
}

/** 承启：只能对自己使用的牌名 */

export function chengqiTargetsOf(state: GameState, owner: GeneralInstance, name: string): number[] {
    // 铁索连环可以指定自己
    if (name === TrickCardName.IRON_CHAIN) {
        return state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive)
            .map(({ i }) => i)
    }
    // 借刀杀人：第一阶段选「持有武器的角色」，第二阶段再选被要求出杀的角色
    if (name === TrickCardName.BORROW_SWORD) return borrowHolderCandidates(state, owner, false)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => {
            if (!g.alive || i === indexOfGeneral(state, owner)) return false
            if (isChengqiSlash(name)) return getAttackRange(owner, g, state.generals).inRange
            if (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL) {
                return g.hand.length > 0 || Object.values(g.equip).some(Boolean)
                    || (name === TrickCardName.DISMANTLE && g.judgeZone.length > 0)
            }
            return true
        })
        .map(({ i }) => i)
}


// ── 族钟氏：待响应分派 ─────────────────────────────────────────
/** 族钟会 / 族钟毓 / 族钟繇技能响应：技能响应处理器，键为 `响应类型|skillId` */

// ═════════════════════════════════════════════════════════════
// 族王浑 / 族王沦 / 族王广
// ═════════════════════════════════════════════════════════════


/** 求心（族王沦）：令一名其他角色选择下一张牌的类型 */

export function xianzhuReuseTargets(card: Card, targetIdx: number | undefined): number[] | { error: string } {
    if (card.category === CardCategory.EQUIPMENT) return []
    if (card.name === BasicCardName.DODGE || card.name === TrickCardName.NEGATE) {
        return { error: '该牌不能主动使用' }
    }
    if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return []
    if (card.category !== CardCategory.TRICK) return []
    const staged = [
        TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST, TrickCardName.BARBARIANS,
        TrickCardName.ARROWS, TrickCardName.DRAW_TWO, TrickCardName.LIGHTNING,
    ]
    if (staged.includes(card.name as TrickCardName)) return []
    if (card.name === TrickCardName.BORROW_SWORD) return { error: '【借刀杀人】需要手动指定目标' }
    if (targetIdx === undefined) return { error: '没有可指定的目标' }
    return [targetIdx]
}

/** 本阶段结束：收回博览授予的技能 */

export function takeShandaoCard(state: GameState, owner: GeneralInstance, cardId?: string): Card | undefined {
    owner.lostCardTurn = state.turnSerial
    if (cardId) {
        for (const slot of Object.values(EquipSlot)) {
            if (owner.equip[slot]?.id !== cardId) continue
            const card = owner.equip[slot]!
            clearEquipSlot(state, owner, slot)
            triggerXiaoji(state, owner)
            checkTuntian(state, owner)
            return card
        }
    }
    if (owner.hand.length === 0) return undefined
    const idx = cardId ? owner.hand.findIndex(c => c.id === cardId) : randomInt(owner.hand.length)
    if (idx < 0) return undefined
    const [card] = owner.hand.splice(idx, 1)
    checkTuntian(state, owner)
    triggerLianying(state, owner)
    return card
}

/** 峻攻：支付代价后选择【杀】的目标（无距离/次数限制，仍受空城、智迟限制） */

export function pushJungongTarget(state: GameState, general: GeneralInstance): void {
    const selfIdx = indexOfGeneral(state, general)
    const candidates = virtualSlashTargetIndices(state, general)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【峻攻】没有可以指定为目标的角色`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'gaolan_jungong_target',
            skillName: '峻攻',
            description: '选择视为使用【杀】的目标（无距离与次数限制）',
            candidateIndices: candidates,
        },
    })
}

/** 先著造成伤害后可使用的弃置牌：能自动选目标的使用方式，其余返回原因 */

export function canHuiyunUse(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return card.name !== BasicCardName.DODGE
    if (card.category === CardCategory.TRICK) return card.name !== TrickCardName.NEGATE
    return card.category === CardCategory.EQUIPMENT
}

/**
 * 访客的强弱：分越低越强。“移去另一张访客”时留强的、去弱的，下回合才可能补到更好的武将。
 * 负面技能（止息/叛杀等）与大体力武将计为更“弱”（更应被移去）。
 */

export function startGezhi(state: GameState, owner: GeneralInstance, source: GeneralInstance): void {
    const ownCards = handAndEquipOf(owner)
    if (ownCards.length === 0 || handAndEquipOf(source).length === 0) return
    owner.gezhiTurn = state.turnSerial
    if (ownCards.length === 1) {
        const removed = removeCardFromHandOrEquip(state, owner, ownCards[0].id)
        if ('error' in removed) return
        finishGezhiDiscard(state, owner, source, removed)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'chenqun_zu_gezhi_self',
            skillName: '革制',
            description: '弃置你的一张牌（革制）',
            count: 1,
            mode: 'discard',
            candidateCardIds: ownCards.map(c => c.id),
            chenqun_zu_gezhi_sourceIndex: state.generals.indexOf(source),
        },
    })
}


// ── 动虚（族陈泰）──
// 改为响应时机触发，结算见文件末尾的 applyDongxuForm / applyDongxuDodge。
// ── 主动技与响应分派 ──
/** 族陈群 / 族陈泰技能响应：技能响应处理器，键为 `响应类型|skillId` */

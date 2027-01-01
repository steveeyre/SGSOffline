import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：刘宏（鬻爵 / 执笏 / 图兴）、张宝（授符 / 咒缚）、夏侯霸（毁驾 / 托心）。
 *
 * 刘宏：
 * - 鬻爵：主动技，出牌阶段限一次，废除一个装备栏并令一名有手牌的其他角色交给你一张手牌，
 *   然后其获得【执笏】直到你的下回合开始。
 * - 执笏：锁定技，当你对其他角色造成伤害后摸两张牌（每回合限两次）。
 * - 图兴：锁定技，每废除一个装备栏加 1 点体力上限并回复 1 点体力；所有装备栏均废除后
 *   减 4 点体力上限，本局游戏造成的伤害 +1。
 * 张宝：
 * - 授符：主动技，出牌阶段限一次，摸一张牌并将一张手牌明置于一名没有“箓”的其他角色的
 *   武将牌上；有“箓”的角色不能使用或打出与“箓”同类型的牌；受到伤害或于其弃牌阶段弃置
 *   至少两张与“箓”同类型的牌时，“箓”进入弃牌堆。
 * - 咒缚：受到 1 点伤害后，观看伤害来源的所有手牌并弃置其中一种花色的所有手牌。
 * 夏侯霸：
 * - 毁驾：主动技，出牌阶段限一次，弃置场上一张装备牌，视为使用一张无距离与次数限制的
 *   【杀】；结算后按弃置牌的归属与是否造成伤害执行弃两张手牌 / 摸两张牌。
 * - 托心：出牌阶段开始时，令一名其他角色交给你至少一张牌，直到回合结束你造成伤害时其摸一张。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import {
    askChooseTarget, askSkill, drawForGeneral, equipCardsOf, triggerNishou,
} from './damage'
import { askPickCard } from './skill-primitives'
import {
    changeMaxHp, clearEquipSlot, currentPhaseKey, detachCardFromHandOrEquip, discardCardsOf,
    hasSkill, indexOfGeneral, recoverHp, registerAbolishSlotHook, triggerXiaoji, virtualCardRegistry,
} from './base'
import { handleBasicCard, virtualSlashTargetIndices } from './card-play'
import { notifyLiuhongTuxingAbolish } from './liuhong-tuxing-notify'
import { registerSlashSettledHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDeathRecordedHook } from './dying-hooks'

export const LIUHONG_YUJUE = 'liuhong_yujue'
export const LIUHONG_ZHIHU = 'liuhong_zhihu'
export const LIUHONG_TUXING = 'liuhong_tuxing'
export const ZHANGBAO_SHOUFU = 'zhangbao_shoufu'
export const ZHANGBAO_ZHOUFU = 'zhangbao_zhoufu'
export const XIAHOUBA_HUIJIA = 'xiahouba_huijia'
export const XIAHOUBA_TUOXIN = 'xiahouba_tuoxin'
const XIAHOUBA_HUIJIA_DISCARD = 'xiahouba_huijia_discard'

const SLOT_ORDER = [
    EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE,
] as const

const SLOT_LABELS: Record<string, string> = {
    [EquipSlot.WEAPON]: '武器',
    [EquipSlot.ARMOR]: '防具',
    [EquipSlot.PLUS_HORSE]: '+1马',
    [EquipSlot.MINUS_HORSE]: '-1马',
    [EquipSlot.TREASURE]: '宝物',
}

const SUIT_LABELS: Record<string, string> = {
    [CardSuit.SPADE]: '黑桃',
    [CardSuit.HEART]: '红桃',
    [CardSuit.CLUB]: '梅花',
    [CardSuit.DIAMOND]: '方块',
}

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

// ─────────────────────────────────────────────────────────────
// 刘宏 · 图兴（供所有废除装备栏的调用点接入）
// ─────────────────────────────────────────────────────────────

export { notifyLiuhongTuxingAbolish } from './liuhong-tuxing-notify'

registerAbolishSlotHook((state, owner, slots) => {
    notifyLiuhongTuxingAbolish(state, owner, slots)
})

registerDamageModifyHook('amount', 180, ({ state, attacker }) => {
    if (!attacker || !attacker.liuhongTuxingAllDone || !hasSkill(attacker, LIUHONG_TUXING)) return 0
    addLog(state, `【${getGeneralName(attacker)}】【图兴】本局游戏造成的伤害+1`)
    return 1
})

// ─────────────────────────────────────────────────────────────
// 刘宏 · 鬻爵 / 执笏
// ─────────────────────────────────────────────────────────────

registerSkillHandler(LIUHONG_YUJUE, (state, general) => {
    if (!hasSkill(general, LIUHONG_YUJUE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.liuhongYujuePhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【鬻爵】' }
    const available = SLOT_ORDER.filter(s => !(general.abolishedSlots ?? []).includes(s))
    if (available.length === 0) return { error: '所有装备栏均已废除' }
    if (!state.generals.some(g => g.alive && g !== general && g.hand.length > 0)) {
        return { error: '没有有手牌的其他角色' }
    }
    askSkill(state, general, LIUHONG_YUJUE, '鬻爵', '选择一个装备栏废除', {
        options: [
            ...available.map(s => ({ action: s, label: `废除${SLOT_LABELS[s]}栏` })),
            { action: 'decline', label: '不发动' },
        ],
    }, false)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIUHONG_YUJUE, (state, general, _pending, data) => {
    const rawAction = String(data.action ?? '')
    if (!rawAction || rawAction === 'decline' || !SLOT_LABELS[rawAction]) {
        state.pendingResponseQueue.shift()
        return
    }
    const slot = rawAction as EquipSlot
    if (!hasSkill(general, LIUHONG_YUJUE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在自己的出牌阶段发动' }
    }
    if (general.liuhongYujuePhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【鬻爵】' }
    if ((general.abolishedSlots ?? []).includes(slot)) return { error: '该装备栏已被废除' }
    state.pendingResponseQueue.shift()
    general.liuhongYujuePhaseKey = currentPhaseKey(state)
    general.abolishedSlots = [...new Set([...(general.abolishedSlots ?? []), slot])]
    const removed = clearEquipSlot(state, general, slot)
    if (removed) {
        enterDiscardPile(state, removed)
        triggerXiaoji(state, general)
        triggerNishou(state, general, removed)
        addLog(state, `【${getGeneralName(general)}】【鬻爵】废除${SLOT_LABELS[slot]}栏，${cardFullName(removed)}进入弃牌堆`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【鬻爵】废除${SLOT_LABELS[slot]}栏`)
    }
    notifyLiuhongTuxingAbolish(state, general, [slot])
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, LIUHONG_YUJUE, '鬻爵',
        '选择一名有手牌的其他角色，令其交给你一张手牌', cands, { mandatory: true })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, LIUHONG_YUJUE, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    const targetIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(targetIdx) || !cands.includes(targetIdx)) return { error: '请选择一名有手牌的其他角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general || target.hand.length === 0) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    askPickCard(state, target, LIUHONG_YUJUE, '鬻爵',
        `交给【${getGeneralName(general)}】一张手牌`, {
            count: 1,
            mode: 'give',
            candidateCardIds: target.hand.map(c => c.id),
            extra: {
                mandatory: true,
                exactCount: true,
                liuhong_yujue_ownerIndex: indexOfGeneral(state, general),
            },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LIUHONG_YUJUE, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ownerIdx = Number(ctx.liuhong_yujue_ownerIndex ?? -1)
    const owner = state.generals[ownerIdx]
    const ids = readIds(data)
    const id = ids[0]
    if (!id) return { error: '请选择一张手牌' }
    const idx = general.hand.findIndex(c => c.id === id)
    if (idx < 0) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    const [card] = general.hand.splice(idx, 1)
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【鬻爵】将${cardFullName(card)}交给【${getGeneralName(owner)}】`)
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), LIUHONG_ZHIHU])]
    general.liuhongZhihuGrantedBy = ownerIdx
    addLog(state, `【${getGeneralName(general)}】获得【执笏】直到【${getGeneralName(owner)}】的下回合开始`)
})

/** 刘宏下回合开始时到期：移除其授予的【执笏】 */
export function expireLiuhongZhihuSkills(state: GameState, general: GeneralInstance): void {
    if (!general) return
    if (general.generalId !== 'liuhong' && !hasSkill(general, LIUHONG_YUJUE)) return
    const ownerIdx = indexOfGeneral(state, general)
    for (const g of state.generals) {
        if (g.liuhongZhihuGrantedBy !== ownerIdx) continue
        g.liuhongZhihuGrantedBy = undefined
        if (g.acquiredSkills?.includes(LIUHONG_ZHIHU)) {
            g.acquiredSkills = g.acquiredSkills.filter(s => s !== LIUHONG_ZHIHU)
            addLog(state, `【${getGeneralName(general)}】的【执笏】已到期，【${getGeneralName(g)}】失去【执笏】`)
        }
    }
}

registerDamageAftershock('afterDamage', 300, ({ state, attacker, target, amount }) => {
    if (!attacker || !target || amount <= 0 || attacker === target) return
    if (!attacker.alive || !hasSkill(attacker, LIUHONG_ZHIHU)) return
    const turn = state.turnSerial ?? 0
    const used = attacker.liuhongZhihuDrawTurn === turn ? (attacker.liuhongZhihuDrawCount ?? 0) : 0
    if (used >= 2) return
    attacker.liuhongZhihuDrawTurn = turn
    attacker.liuhongZhihuDrawCount = used + 1
    const drawn = drawForGeneral(state, attacker, 2)
    attacker.hand.push(...drawn)
    addLog(state, `【${getGeneralName(attacker)}】【执笏】对【${getGeneralName(target)}】造成伤害，摸${drawn.length}张牌`)
})

// ─────────────────────────────────────────────────────────────
// 张宝 · 授符 / 咒缚
// ─────────────────────────────────────────────────────────────

registerSkillHandler(ZHANGBAO_SHOUFU, (state, general) => {
    if (!hasSkill(general, ZHANGBAO_SHOUFU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.zhangbaoShoufuPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【授符】' }
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && !g.zhangbaoLuCard)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有可以放置“箓”的其他角色' }
    general.zhangbaoShoufuPhaseKey = currentPhaseKey(state)
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【授符】摸${drawn.length}张牌，选择一名其他角色放置“箓”`)
    askChooseTarget(state, general, ZHANGBAO_SHOUFU, '授符',
        '选择一名武将牌上没有“箓”的其他角色', cands, { mandatory: true })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHANGBAO_SHOUFU, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    const targetIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(targetIdx) || !cands.includes(targetIdx)) return { error: '请选择一名合规的目标' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general || target.zhangbaoLuCard) return { error: '目标无效' }
    if (general.hand.length === 0) return { error: '没有手牌可以放置' }
    state.pendingResponseQueue.shift()
    askPickCard(state, general, ZHANGBAO_SHOUFU, '授符',
        `选择一张手牌明置于【${getGeneralName(target)}】的武将牌上，称为“箓”`, {
            count: 1,
            mode: 'shoufu',
            candidateCardIds: general.hand.map(c => c.id),
            extra: {
                mandatory: true,
                zhangbao_shoufu_targetIndex: targetIdx,
            },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHANGBAO_SHOUFU, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.zhangbao_shoufu_targetIndex ?? -1)
    const target = state.generals[targetIdx]
    const id = readIds(data)[0]
    if (!id) return { error: '请选择一张手牌' }
    if (!target?.alive || target === general || target.zhangbaoLuCard) return { error: '目标无效' }
    const idx = general.hand.findIndex(c => c.id === id)
    if (idx < 0) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    const [card] = general.hand.splice(idx, 1)
    target.zhangbaoLuCard = card
    target.generalPile = [...(target.generalPile ?? []), card]
    addLog(state, `【${getGeneralName(general)}】【授符】将${cardFullName(card)}明置于【${getGeneralName(target)}】的武将牌上，称为“箓”`)
})

function clearZhangbaoLu(state: GameState, holder: GeneralInstance, reason: string): void {
    const lu = holder.zhangbaoLuCard
    if (!lu) return
    holder.zhangbaoLuCard = undefined
    if (holder.generalPile) {
        const idx = holder.generalPile.findIndex(c => c.id === lu.id)
        if (idx >= 0) holder.generalPile.splice(idx, 1)
    }
    enterDiscardPile(state, lu)
    addLog(state, `【${getGeneralName(holder)}】的“箓”${cardFullName(lu)}${reason}，进入弃牌堆`)
}

/** 张宝【授符】：弃牌阶段弃置至少两张与“箓”同类型的牌时移除“箓” */
export function checkZhangbaoLuDiscard(state: GameState, holder: GeneralInstance, discarded: Card[]): void {
    const lu = holder.zhangbaoLuCard
    if (!lu || discarded.length < 2) return
    const sameCount = discarded.filter(c => c.category === lu.category).length
    if (sameCount >= 2) clearZhangbaoLu(state, holder, '因弃牌阶段弃置至少两张同类型牌而解除')
}

registerDamageAftershock('afterDamage', 235, ({ state, target, amount }) => {
    if (!target || amount <= 0 || !target.zhangbaoLuCard) return
    clearZhangbaoLu(state, target, '因受到伤害而解除')
})

registerDeathRecordedHook(150, (state, dead) => {
    if (dead.zhangbaoLuCard) clearZhangbaoLu(state, dead, '因阵亡而解除')
})

registerDamageAftershock('afterDamageAliveAsk', 260, ({ state, attacker, target, amount }) => {
    if (!state || !target || !target.alive || !attacker || attacker === target || amount <= 0) return
    if (!hasSkill(target, ZHANGBAO_ZHOUFU)) return
    if (attacker.hand.length === 0) return
    const suits = [...new Set(attacker.hand.map(c => c.suit).filter(s => SUIT_LABELS[s]))]
    if (suits.length === 0) return
    askSkill(state, target, ZHANGBAO_ZHOUFU, '咒缚',
        `观看【${getGeneralName(attacker)}】的所有手牌，然后弃置其中一种花色的所有手牌`, {
            options: [
                { action: 'decline', label: '不发动' },
                ...suits.map(s => ({ action: s, label: `弃置所有${SUIT_LABELS[s]}手牌` })),
            ],
            watchHandCards: attacker.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: indexOfGeneral(state, attacker),
            zhangbao_zhoufu_attackerIndex: indexOfGeneral(state, attacker),
        }, true)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGBAO_ZHOUFU, (state, general, pending, data) => {
    const suit = String(data.action ?? '')
    if (!suit || suit === 'decline' || !SUIT_LABELS[suit]) {
        state.pendingResponseQueue.shift()
        return
    }
    const ctx = pendingCtx(pending)
    const source = state.generals[Number(ctx.zhangbao_zhoufu_attackerIndex ?? -1)]
    if (!source) return { error: '伤害来源无效' }
    if (!hasSkill(general, ZHANGBAO_ZHOUFU)) return { error: '你没有此技能' }
    const cards = source.hand.filter(c => c.suit === suit)
    if (cards.length === 0) return { error: '该角色没有这种花色的手牌' }
    state.pendingResponseQueue.shift()
    source.hand = source.hand.filter(c => c.suit !== suit)
    discardCardsOf(state, source, cards)
    addLog(state, `【${getGeneralName(general)}】【咒缚】弃置【${getGeneralName(source)}】的所有${SUIT_LABELS[suit]}手牌（${cards.length}张）`)
})

// ─────────────────────────────────────────────────────────────
// 夏侯霸 · 毁驾 / 托心
// ─────────────────────────────────────────────────────────────

registerSkillHandler(XIAHOUBA_HUIJIA, (state, general) => {
    if (!hasSkill(general, XIAHOUBA_HUIJIA)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.xiahoubaHuijiaPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【毁驾】' }
    const equipIds: string[] = []
    for (const g of state.generals) {
        if (!g.alive) continue
        for (const slot of SLOT_ORDER) {
            const c = g.equip[slot]
            if (c) equipIds.push(c.id)
        }
    }
    if (equipIds.length === 0) return { error: '场上没有装备牌' }
    if (virtualSlashTargetIndices(state, general).length === 0) return { error: '没有可指定的【杀】目标' }
    askPickCard(state, general, XIAHOUBA_HUIJIA, '毁驾', '弃置场上一张装备牌，视为使用一张无距离与次数限制的【杀】', {
        count: 1,
        mode: 'discardEquip',
        candidateCardIds: equipIds,
        extra: { allowEquip: true, mandatory: true },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIAHOUBA_HUIJIA, (state, general, _pending, data) => {
    const id = readIds(data)[0]
    if (!id) return { error: '请选择一张装备牌' }
    let owner: GeneralInstance | undefined
    let slot: EquipSlot | undefined
    for (const g of state.generals) {
        if (!g.alive) continue
        for (const s of SLOT_ORDER) {
            if (g.equip[s]?.id === id) {
                owner = g
                slot = s
                break
            }
        }
        if (owner) break
    }
    if (!owner || !slot) return { error: '场上没有这张装备牌' }
    if (!hasSkill(general, XIAHOUBA_HUIJIA)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在自己的出牌阶段发动' }
    }
    if (general.xiahoubaHuijiaPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【毁驾】' }
    state.pendingResponseQueue.shift()
    general.xiahoubaHuijiaPhaseKey = currentPhaseKey(state)
    general.xiahoubaHuijiaOwnEquip = owner === general
    const removed = clearEquipSlot(state, owner, slot)
    if (removed) {
        enterDiscardPile(state, removed)
        triggerXiaoji(state, owner)
        triggerNishou(state, owner, removed)
        addLog(state, `【${getGeneralName(general)}】【毁驾】弃置【${getGeneralName(owner)}】的${cardFullName(removed)}`)
    }
    const cands = virtualSlashTargetIndices(state, general)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【毁驾】没有可指定的【杀】目标`)
        return
    }
    askChooseTarget(state, general, XIAHOUBA_HUIJIA, '毁驾',
        '视为使用一张无距离与次数限制的【杀】，选择目标', cands, { mandatory: true })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIAHOUBA_HUIJIA, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    const tIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(tIdx) || !cands.includes(tIdx) || !state.generals[tIdx]?.alive) {
        return { error: '请选择一名合法的【杀】目标' }
    }
    state.pendingResponseQueue.shift()
    const vc: Card = {
        id: `virtual_huijia_slash_${state.log.length}_${indexOfGeneral(state, general)}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
        virtual: true,
        noRange: true,
        noAttackLimit: true,
    }
    virtualCardRegistry.set(vc.id, vc)
    general.xiahoubaHuijiaSlashId = vc.id
    addLog(state, `【${getGeneralName(general)}】【毁驾】视为对【${getGeneralName(state.generals[tIdx])}】使用一张无距离与次数限制的【杀】`)
    const res = handleBasicCard(state, general, vc, -1, [state.generals[tIdx]])
    if (res && 'error' in res) addLog(state, `【毁驾】${res.error}`)
})

registerSlashSettledHook((state, card) => {
    const owner = state.generals.find(g => g.xiahoubaHuijiaSlashId === card.id)
    if (!owner) return
    const ownEquip = owner.xiahoubaHuijiaOwnEquip === true
    owner.xiahoubaHuijiaSlashId = undefined
    owner.xiahoubaHuijiaOwnEquip = undefined
    if (!owner.alive) return
    const dealt = card.didDamage === true
    if (ownEquip && dealt) {
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【毁驾】弃置自己的装备牌且此【杀】造成伤害，摸${drawn.length}张牌`)
        return
    }
    if (!ownEquip && !dealt && owner.hand.length > 0) {
        const count = Math.min(2, owner.hand.length)
        askPickCard(state, owner, XIAHOUBA_HUIJIA_DISCARD, '毁驾',
            `此【杀】未造成伤害，弃置${count}张手牌`, {
                count,
                mode: 'discard',
                candidateCardIds: owner.hand.map(c => c.id),
                extra: { mandatory: true, exactCount: true },
            })
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIAHOUBA_HUIJIA_DISCARD, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const count = Number(ctx.count ?? 2)
    const ids = readIds(data)
    if (ids.length !== count) return { error: `请选择${count}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '选择的牌不在手牌中' }
    state.pendingResponseQueue.shift()
    const cards: Card[] = []
    for (const id of ids) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx >= 0) cards.push(general.hand.splice(idx, 1)[0])
    }
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【毁驾】弃置${cards.length}张手牌`)
})

export function maybeXiahoubaTuoxinStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, XIAHOUBA_TUOXIN)) return
    const selfIdx = indexOfGeneral(state, general)
    const hasCandidates = state.generals.some((g, i) => g.alive && i !== selfIdx
        && (g.hand.length > 0 || equipCardsOf(g).length > 0))
    if (!hasCandidates) return
    askSkill(state, general, XIAHOUBA_TUOXIN, '托心',
        '是否令一名其他角色交给你至少一张牌？本回合你对其造成伤害时，其摸一张牌', {
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
        }, false)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIAHOUBA_TUOXIN, (state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    if (!hasSkill(general, XIAHOUBA_TUOXIN)) return
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && (g.hand.length > 0 || equipCardsOf(g).length > 0))
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, XIAHOUBA_TUOXIN, '托心',
        '选择一名其他角色，令其交给你至少一张牌', cands, { mandatory: true })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIAHOUBA_TUOXIN, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    const targetIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(targetIdx) || !cands.includes(targetIdx)) return { error: '请选择一名合法的其他角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    const pool = [...target.hand.map(c => c.id), ...equipCardsOf(target).map(c => c.id)]
    if (pool.length === 0) return { error: '目标没有牌可以交出' }
    state.pendingResponseQueue.shift()
    general.xiahoubaTuoxinTurn = state.turnSerial
    general.xiahoubaTuoxinTargetIndex = targetIdx
    askPickCard(state, target, XIAHOUBA_TUOXIN, '托心',
        `交给【${getGeneralName(general)}】至少一张牌`, {
            count: pool.length,
            mode: 'give',
            candidateCardIds: pool,
            extra: {
                allowEquip: true,
                minCount: 1,
                mandatory: true,
                xiahouba_tuoxin_ownerIndex: indexOfGeneral(state, general),
            },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIAHOUBA_TUOXIN, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.xiahouba_tuoxin_ownerIndex ?? -1)]
    const ids = readIds(data)
    if (ids.length === 0) return { error: '请至少选择一张牌' }
    const available = new Set([...general.hand.map(c => c.id), ...equipCardsOf(general).map(c => c.id)])
    if (!ids.every(id => available.has(id))) return { error: '选择的牌不在目标区域内' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    let moved = 0
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if (detached && 'error' in detached) continue
        owner.hand.push(detached)
        moved += 1
    }
    if (moved === 0) return
    addLog(state, `【${getGeneralName(general)}】【托心】将${moved}张牌交给【${getGeneralName(owner)}】`)
})

registerDamageAftershock('afterDamage', 280, ({ state, attacker, target, amount }) => {
    if (!attacker || !target || amount <= 0) return
    if (!hasSkill(attacker, XIAHOUBA_TUOXIN)) return
    if (attacker.xiahoubaTuoxinTurn !== state.turnSerial) return
    const benef = state.generals[attacker.xiahoubaTuoxinTargetIndex ?? -1]
    if (!benef?.alive) return
    const drawn = drawForGeneral(state, benef, 1)
    benef.hand.push(...drawn)
    addLog(state, `【${getGeneralName(attacker)}】【托心】对【${getGeneralName(target)}】造成伤害，【${getGeneralName(benef)}】摸${drawn.length}张牌`)
})
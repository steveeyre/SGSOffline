import { enterDiscardPile } from './card-loss-hooks'
/**
 * 闪陆抗：筑围 / 匡谏。
 *
 * 筑围——出牌阶段限一次；或其他角色使用牌指定多个目标后：你可以移动场上一张装备牌，
 *   然后你可以令一名「攻击范围内的角色数为 0」的角色失去 2 点体力。
 *   移牌复用 `applyFieldMove`（与巧变 / 尊嫡同一套合法性与结算）。
 *
 * 匡谏——你可以将一张装备牌当任意基本牌使用（无次数限制）：结算后，
 *   若此牌的目标为其他角色，其使用弃牌堆中的此装备牌（本实现=直接装到其装备区）；
 *   若不为其他角色（自己吃桃 / 喝酒），当前回合角色使用的下一张牌可额外指定你为目标
 *   （本实现只登记 `state.kuangjianExtraTargetIdx`，额外目标的选取仍走 UI 的正常流程）。
 */
import {
    BasicCardName, Card, EquipmentCardName, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    applyFieldMove, cardKeepValue, clearCentralMark, currentPhaseKey, drinkVirtualWine, hasSkill, indexOfGeneral, markCentralCard, movableFieldCards,
    recoverHp,
} from './base'
import { askChooseTarget, loseHp } from './damage'
import { engineDeps, othersAlive } from './generals-shared'

export const ZHUWEI = 'lukang_shan_zhuwei'
export const KUANGJIAN = 'lukang_shan_kuangjian'

/** 攻击范围内的存活角色数 */
function attackRangeCount(state: GameState, general: GeneralInstance): number {
    let count = 0
    for (const other of state.generals) {
        if (!other.alive || other === general) continue
        const r = getAttackRange(general, other, state.generals)
        if (r.inRange) count += 1
    }
    return count
}

/** 「攻击范围内的角色数为 0」的候选 */
function zeroRangeCandidates(state: GameState): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && attackRangeCount(state, g) === 0)
        .map(({ i }) => i)
}

// ── 筑围 ────────────────────────────────────────────────────

/** 移牌后可选：令一名「攻击范围内角色数为 0」的角色失去 2 点体力 */
function askZhuweiHpLoss(state: GameState, general: GeneralInstance): void {
    const cands = zeroRangeCandidates(state)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${ZHUWEI}_ask`,
            skillName: '筑围',
            description: '令一名攻击范围内的角色数为 0 的角色失去 2 点体力',
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            lukang_shan_zhuwei_cands: cands,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHUWEI}_ask`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUWEI)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    const cands = (ctx.lukang_shan_zhuwei_cands ?? []).filter((i) => state.generals[i]?.alive)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${ZHUWEI}_who`, '筑围',
        '选择一名攻击范围内的角色数为 0 的角色，令其失去 2 点体力', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHUWEI}_who`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUWEI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    loseHp(state, target, 2)
    addLog(state, `【${getGeneralName(general)}】【筑围】令【${getGeneralName(target)}】失去2点体力`)
}) as ResponseHandler)

/**
 * 【筑围】现在能不能发动；能发返回 undefined。
 *
 * handler 与 AI 报价共用这一份判定：AI 原来只判「场上有装备」，不知道
 * 「本阶段已发动过」和「有未结算询问」，于是同一阶段里重复报价、被引擎拒（seed 2044 两连拒）。
 */
export function zhuweiBlockedReason(state: GameState, general: GeneralInstance): string | undefined {
    if (!general.alive || !hasSkill(general, ZHUWEI)) return '你没有【筑围】'
    if (state.turnPhase !== TurnPhase.ACTION) return '只能在出牌阶段发动【筑围】'
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return '只能在你的回合发动【筑围】'
    if (general.zhuweiPhaseKey === currentPhaseKey(state)) return '本阶段已发动过【筑围】'
    if (state.pendingResponseQueue.length > 0) return '当前有未结算的询问'
    if (!state.generals.some((g) => g.alive && Object.values(g.equip).some(Boolean))) return '场上没有可移动的装备牌'
    return undefined
}

registerSkillHandler(ZHUWEI, ((state: GameState, general: GeneralInstance) => {
    const blocked = zhuweiBlockedReason(state, general)
    if (blocked) return { error: blocked }
    const srcCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && Object.values(g.equip).some(Boolean))
        .map(({ i }) => i)
    general.zhuweiPhaseKey = currentPhaseKey(state)
    askChooseTarget(state, general, `${ZHUWEI}_src`, '筑围', '选择要移动谁的装备牌', srcCands)
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHUWEI}_src`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUWEI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const src = state.generals[idx]
    if (!src?.alive) return
    const destCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== idx && movableFieldCards(src, g).length > 0)
        .map(({ i }) => i)
    if (destCands.length === 0) return
    askChooseTarget(state, general, `${ZHUWEI}_dest`, '筑围', '选择装备牌移动到谁的装备区', destCands,
        {
            lukang_shan_zhuwei_src: idx,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHUWEI}_dest`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUWEI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const srcIdx = ctx.lukang_shan_zhuwei_src ?? -1
    const src = state.generals[srcIdx]
    const dest = state.generals[idx]
    if (!src?.alive || !dest?.alive) return
    const cards = movableFieldCards(src, dest).sort((a, b) => cardKeepValue(b) - cardKeepValue(a))
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${ZHUWEI}_card`,
            skillName: '筑围',
            description: `选择要移动到【${getGeneralName(dest)}】的一张装备牌`,
            count: 1,
            candidateCardIds: cards.map((c) => c.id),
            areaOwnerIndex: srcIdx,
            lukang_shan_zhuwei_src: srcIdx,
            lukang_shan_zhuwei_dest: idx,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHUWEI}_card`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUWEI)
    const cardIds = (data.cardIds ?? []) as string[]
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    state.pendingResponseQueue.shift()
    const ok = applyFieldMove(state, general, ctx.lukang_shan_zhuwei_src ?? -1,
        ctx.lukang_shan_zhuwei_dest ?? -1, cardIds[0], '筑围')
    if (!ok) return { error: '这张牌无法移动' }
    askZhuweiHpLoss(state, general)
}) as ResponseHandler)

/** 其他角色使用牌指定多个目标后 → 询问是否发动筑围 */
export function maybeZhuweiMultiTarget(state: GameState, user: GeneralInstance, targetCount: number): void {
    if (targetCount < 2) return
    const owner = state.generals.find((g) => g.alive && g !== user && hasSkill(g, ZHUWEI)
        && g.zhuweiMultiTurn !== state.turnSerial)
    if (!owner) return
    const srcCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && Object.values(g.equip).some(Boolean))
        .map(({ i }) => i)
    if (srcCands.length === 0) return
    owner.zhuweiMultiTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: `${ZHUWEI}_multi`,
            skillName: '筑围',
            description: `【${getGeneralName(user)}】使用牌指定了多个目标，你可以移动场上一张装备牌`,
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            lukang_shan_zhuwei_cands: srcCands,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【筑围】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHUWEI}_multi`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUWEI)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    const cands = (ctx.lukang_shan_zhuwei_cands ?? []).filter((i) => state.generals[i]?.alive)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${ZHUWEI}_src`, '筑围', '选择要移动谁的装备牌', cands)
}) as ResponseHandler)

// ── 匡谏 ────────────────────────────────────────────────────

/** 手牌里的装备牌（`equipSlot` 未必被夹具补齐，按牌名兜底判一下） */
function equipCardsInHand(general: GeneralInstance): Card[] {
    return general.hand.filter((c) => !!c.equipSlot || isEquipName(c.name))
}

/** 牌名是否属于装备牌 */
function isEquipName(name: string): boolean {
    return Object.values(EquipmentCardName).includes(name as EquipmentCardName)
}

/** 装备牌对应的槽位 */
function slotOfEquip(card: Card): 'weapon' | 'armor' | 'plus_horse' | 'minus_horse' | undefined {
    if (card.equipSlot) return card.equipSlot as 'weapon' | 'armor' | 'plus_horse' | 'minus_horse'
    const name = card.name as EquipmentCardName
    if ([EquipmentCardName.PLUS_HORSE].includes(name)) return 'plus_horse'
    if ([EquipmentCardName.MINUS_HORSE].includes(name)) return 'minus_horse'
    if ([EquipmentCardName.EIGHT_TRIGRAMS, EquipmentCardName.NIOH_SHIELD, EquipmentCardName.VINE,
        EquipmentCardName.SILVER_LION].includes(name)) return 'armor'
    if (isEquipName(String(name))) return 'weapon'
    return undefined
}

const KUANGJIAN_OPTIONS = [BasicCardName.ATTACK, BasicCardName.PEACH, BasicCardName.WINE]

registerSkillHandler(KUANGJIAN, ((state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, KUANGJIAN)) return { error: '你没有【匡谏】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动【匡谏】' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在你的回合发动【匡谏】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    const cards = equipCardsInHand(general)
    if (cards.length === 0) return { error: '手牌里没有装备牌' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${KUANGJIAN}_card`,
            skillName: '匡谏',
            description: '选择一张装备牌，当作基本牌使用',
            count: 1,
            candidateCardIds: cards.map((c) => c.id),
            areaOwnerIndex: indexOfGeneral(state, general),
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${KUANGJIAN}_card`, ((state, general, pending, data) => {
    const cardIds = (data.cardIds ?? []) as string[]
    if (cardIds.length !== 1) return { error: '请选择一张装备牌' }
    const card = general.hand.find((c) => c.id === cardIds[0])
    if (!card) return { error: '手牌里没有这张牌' }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${KUANGJIAN}_name`,
            skillName: '匡谏',
            description: `将${card.name}当作哪张基本牌使用`,
            options: KUANGJIAN_OPTIONS.map((n) => ({ action: `kj:${n}`, label: `当作【${n}】` })),
            lukang_shan_kuangjian_cardId: card.id,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${KUANGJIAN}_name`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, KUANGJIAN)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const action = String(data.action ?? '')
    if (!action.startsWith('kj:')) return
    const name = action.slice(3) as BasicCardName
    const card = general.hand.find((c) => c.id === ctx.lukang_shan_kuangjian_cardId)
    if (!card) return
    // 装备牌离开手牌进入弃牌堆（之后若目标为其他角色则由其使用这张牌）
    general.hand = general.hand.filter((c) => c.id !== card.id)
    enterDiscardPile(state, card)
    markCentralCard(state, card)

    if (name === BasicCardName.PEACH) {
        recoverHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【匡谏】将${card.name}当【桃】使用，回复1点体力`)
        state.kuangjianExtraTargetIdx = indexOfGeneral(state, general)
        return
    }
    if (name === BasicCardName.WINE) {
        if (!drinkVirtualWine(state, general)) {
            // 本回合已喝过酒：装备牌退回手牌，这次视为使用不成立
            const backIdx = state.discard.findIndex((c) => c.id === card.id)
            if (backIdx >= 0) {
                const back = state.discard.splice(backIdx, 1)[0]
                clearCentralMark(back)
                general.hand.push(back)
            }
            addLog(state, `【${getGeneralName(general)}】【匡谏】本回合已使用过【酒】，无法再当【酒】使用`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【匡谏】将${card.name}当【酒】使用`)
        state.kuangjianExtraTargetIdx = indexOfGeneral(state, general)
        return
    }
    // 当【杀】：无距离、无次数限制
    const cands = othersAlive(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${KUANGJIAN}_target`,
            skillName: '匡谏',
            description: '选择【杀】的目标',
            candidateIndices: cands,
            lukang_shan_kuangjian_cardId: card.id,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${KUANGJIAN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, KUANGJIAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    const card = state.discard.find((c) => c.id === ctx.lukang_shan_kuangjian_cardId)
    addLog(state, `【${getGeneralName(general)}】【匡谏】将装备牌当【杀】对【${getGeneralName(target)}】使用`)
    const res = engineDeps().useVirtualSlash(state, general, idx, {
        noRange: true, noLimit: true, label: '匡谏',
    })
    if (res && 'error' in res) return res
    // 结算后：目标使用弃牌堆中的这张装备牌（装到其装备区）
    if (card && target.alive) {
        state.discard = state.discard.filter((c) => c.id !== card.id)
        clearCentralMark(card)
        const slot = slotOfEquip(card)
        if (slot) {
            const old = target.equip[slot]
            if (old) {
                enterDiscardPile(state, old)
                markCentralCard(state, old)
            }
            target.equip[slot] = card
            addLog(state, `【${getGeneralName(target)}】【匡谏】使用了弃牌堆中的${card.name}`)
        } else {
            target.hand.push(card)
        }
    }
}) as ResponseHandler)

import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：吴匡 / 势诸葛亮 / 向宠。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 联诛（吴匡）：出牌阶段内 1 / 3 / 5 三个数值各限一次（按当前出牌阶段记账，
 *   换出牌阶段即可重新各用一次）。发动时先弹一个三选一的确认，选完之后把「手牌数
 *   调整至该值」（多则弃、少则摸），然后记下本回合的 `wukuangTurn`（供客户端在本回合
 *   禁用「整理手牌」）与「最中间的牌」id；同一档位本阶段再次选择会被拒，其它档位仍可继续。
 *   多出来的牌由 askPickCard 交给玩家挑，AI 走同一套询问。
 *   「最中间的牌」= 调整完手牌后第 ⌊(n-1)/2⌋ 张（1 张就是它本身）。
 *   本回合内这张牌使用时不占本回合【杀】次数，也不受距离与【杀】次数上限限制
 *   （统一由 base.ts 的 `wukuangMiddleNoLimit` 判定，结算 / 合法目标 / AI 候选 / 锦囊距离校验共用）。
 *
 * 空城（势诸葛亮）：用牌拦截钩子接管「伤害类牌指定他为目标」——先问势诸葛亮是否
 *   让伤害+1，答完再问使用者二选一：①此牌无效 ②不无效。选①把目标摘掉后重新
 *   进入 dispatchCardUse（只针对他还剩目标时；只剩他一个就整张作废、牌进弃牌堆）；
 *   续跑必须带 `__kongchengResume`（见 card-use-intercept 的续跑契约），否则
 *   `runCardUseInterceptHooks` 会把这次续跑当成全新用牌、清空「已问过哪些钩子」，
 *   空城与佐定就会互相把对方再问一次，步数无限（seed 2024）。
 *   【差异】文本里「若你未因此受到伤害，其失去一点体力」只在【杀】被【闪】抵消时
 *   结算（有现成的 slashDodged 钩子）；其它免伤（防具、技能改判）不追扣。
 *
 * 远虑（势诸葛亮）：回合结束时（turn-finish 调 maybeYuanlvTurnEnd），若本回合
 *   没受过伤害（damage 钩子记 `yuanlvDamagedTurn`），从「本回合新进弃牌堆的牌」里
 *   询问玩家选择一张获得（牌名本轮没拿过 `yuanlvNames`，每轮每种牌名限一次）。
 *
 * 维律（向宠）：出牌阶段主动技。先弹装备栏四选一（已废除的不再列出），再选一名
 *   其他角色；从牌堆里找第一张对应槽位的装备牌交给该角色，然后回复 1 点体力。
 *   牌堆里没有对应装备时只废除栏位、不获得牌（与文本「获得一张牌堆中…装备牌」的
 *   边界一致）。
 *
 * 同裳（向宠）：每轮开始时询问玩家指定一名其他角色，记 `tongshangPartner` /
 *   `tongshangRound`。共享的装备效果：
 *   - 武器攻击范围取大者、坐骑距离修正取并集（详见 game-state.ts 的补丁）；
 *   - 防具效果双向共享：所有查防具的结算点走 `tongshang-utils.ts` 的 `effectiveArmorOf`
 *     （八卦阵 / 藤甲 / 仁王盾 / 白银狮子），没有自己防具时借用伙伴的；
 *     向宠若借用了伙伴的防具效果，由 `noteTongshangArmorEffect` 摸一张牌
 *     （「你发动对方装备的效果时可以摸一张牌」）。
 */
import {
    Card,
    CardCategory,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { clearCentralMark, currentPhaseKey, getCentralCards, hasSkill, indexOfGeneral, recoverHp, runAbolishSlotHooks } from './base'
import { drawForGeneral, loseHp } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerCardResolvedHook } from './card-used-hooks'
import { registerSlashDodgedHook } from '../rule-hooks'

export const LIANZHU = 'wukuang_lianzhu'
export const KONGCHENG = 'zhugeliang_shi_kongcheng'
export const YUANLV = 'zhugeliang_shi_yuanlv'
export const WEILV = 'xiangchong_weilv'
export const TONGSHANG = 'xiangchong_tongshang'

interface WukuangDeps {
    /** 空城：把这张牌（可能去掉势诸葛亮这个目标）重新进入用牌流程 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    /** 维律：问「交给谁」 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 联诛：手牌超出时挑要弃的牌 */
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts?: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
}

let deps: WukuangDeps

export function initWukuangSkills(injected: WukuangDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 吴匡：联诛
// ═════════════════════════════════════

const LIANZHU_SIZES = [1, 3, 5] as const

function markMiddle(general: GeneralInstance): void {
    const mid = general.hand[Math.floor((general.hand.length - 1) / 2)]
    general.wukuangMiddleId = mid?.id
}


function drawToSize(state: GameState, general: GeneralInstance, size: number): void {
    const need = size - general.hand.length
    if (need <= 0) return
    const drawn = drawForGeneral(state, general, need)
    if (drawn.length > 0) general.hand.push(...drawn)
}

registerSkillHandler(LIANZHU, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    const used = general.wukuangUsedPhaseKey === phaseKey ? (general.wukuangUsed ?? []) : []
    const options = LIANZHU_SIZES.filter(n => !used.includes(n))
        .map(n => ({ action: String(n), amount: n, label: `调整至${n}张` }))
    if (options.length === 0) return { error: '三个数值本阶段都调整过了' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: LIANZHU, skillName: '联诛',
            description: '将手牌数调整至几？调整后本回合无法整理手牌',
            options,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【联诛】选择要调整到的张数`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIANZHU, ((state, general, pending, data) => {
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (!action || action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】【联诛】不发动`)
        return
    }
    const size = Number(action)
    if (!LIANZHU_SIZES.includes(size as 1 | 3 | 5)) return
    const phaseKey = currentPhaseKey(state)
    const used = general.wukuangUsedPhaseKey === phaseKey ? (general.wukuangUsed ?? []) : []
    if (used.includes(size)) return
    general.wukuangUsedPhaseKey = phaseKey
    general.wukuangUsed = [...used, size]
    general.wukuangTurn = state.turnSerial ?? 0
    const excess = general.hand.length - size
    if (excess > 0) {
        deps.askPickCard(state, general, `${LIANZHU}_discard`, '联诛',
            `手牌超出 ${size} 张，弃置 ${excess} 张`,
            { count: excess, mode: 'discard', extra: { wukuang_lianzhu_target: size } })
        return
    }
    drawToSize(state, general, size)
    markMiddle(general)
    addLog(state, `【${getGeneralName(general)}】【联诛】手牌调整为${size}张，最中间的牌为【${general.hand.find(c => c.id === general.wukuangMiddleId)?.name ?? '无'}】`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${LIANZHU}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LIANZHU)
    const size = ctx.wukuang_lianzhu_target ?? general.hand.length
    const ids = ((data.cardIds as string[] | undefined) ?? []).slice(0, Math.max(1, general.hand.length - size))
    state.pendingResponseQueue.shift()
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) enterDiscardPile(state, general.hand.splice(i, 1)[0])
    }
    drawToSize(state, general, size)
    markMiddle(general)
    addLog(state, `【${getGeneralName(general)}】【联诛】手牌调整为${size}张，最中间的牌为【${general.hand.find(c => c.id === general.wukuangMiddleId)?.name ?? '无'}】`)
}) as ResponseHandler)

// ═════════════════════════════════════
// 势诸葛亮：空城
// ═════════════════════════════════════

/** 伤害类牌：杀类基本牌 + 决斗 / 南蛮 / 万箭 / 火攻 */
function isDamageCard(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return isSlashLikeCard(card)
    if (card.category !== CardCategory.TRICK) return false
    return card.name === 'duel' || card.name === 'barbarians'
        || card.name === 'arrows' || card.name === 'fire_attack'
}

registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__kongchengResume || extra?.__kongchengPlus) return false
    if (!isDamageCard(card)) return false
    const zgl = targets.find(t => hasSkill(t, KONGCHENG) && t.alive)
    if (!zgl) return false
    const zglIdx = indexOfGeneral(state, zgl)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: zglIdx,
        context: {
            skillId: KONGCHENG, skillName: '空城',
            description: `【${getGeneralName(user)}】的${card.name}指定你为目标：令此牌伤害+1？`,
            options: [
                { action: 'activate', label: '伤害+1' },
                { action: 'decline', label: '不发动' },
            ],
            zhugeliang_shi_kongcheng_cardId: card.id,
            zhugeliang_shi_kongcheng_userIndex: indexOfGeneral(state, user),
            zhugeliang_shi_kongcheng_targetIndex: zglIdx,
        },
    })
    return true
})

type KongchengContext = {
    zhugeliang_shi_kongcheng_cardId?: string
    zhugeliang_shi_kongcheng_userIndex?: number
    zhugeliang_shi_kongcheng_targetIndex?: number
}

function clearKongcheng(g: GeneralInstance): void {
    g.kongchengCardId = undefined
    g.kongchengUserId = undefined
    g.kongchengHit = false
}

/** 重新走一遍这次用牌（可能去掉势诸葛亮） */
function resumeKongcheng(
    state: GameState,
    ctx: KongchengContext,
    removeTarget: boolean,
): void {
    const cardId = ctx.zhugeliang_shi_kongcheng_cardId
    const userIdx = ctx.zhugeliang_shi_kongcheng_userIndex
    const targetIdx = ctx.zhugeliang_shi_kongcheng_targetIndex
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    if (!cardId || !user || targetIdx === undefined) return
    const idx = user.hand.findIndex(c => c.id === cardId)
    if (idx < 0) {
        // 牌已不在手里（极端情况）：作废本次结算
        addLog(state, '【空城】要重新结算的牌已不在手牌里')
        return
    }
    const card = user.hand[idx]
    const targets = state.generals.filter((g, i) => i === targetIdx && g.alive)
    const remain = removeTarget ? [] : targets
    if (remain.length === 0) {
        // 只剩下他一个目标：整张作废，牌进弃牌堆
        const zgl = state.generals[targetIdx]
        if (zgl) clearKongcheng(zgl)
        user.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(user)}】的${card.name}被【空城】取消`)
        return
    }
    deps.dispatchCardUse(state, user, card, idx, remain, { __kongchengResume: true })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, KONGCHENG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, KONGCHENG)
    state.pendingResponseQueue.shift()
    if (data.action !== 'activate') {
        resumeKongcheng(state, ctx, false)
        return
    }
    general.kongchengCardId = ctx.zhugeliang_shi_kongcheng_cardId
    general.kongchengUserId = ctx.zhugeliang_shi_kongcheng_userIndex
    general.kongchengHit = false
    addLog(state, `【${getGeneralName(general)}】【空城】令此牌伤害+1，交由使用者选择`)
    const userIdx = ctx.zhugeliang_shi_kongcheng_userIndex as number
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: userIdx,
        context: {
            zhugeliang_shi_kongcheng_cardId: ctx.zhugeliang_shi_kongcheng_cardId,
            zhugeliang_shi_kongcheng_userIndex: userIdx,
            zhugeliang_shi_kongcheng_targetIndex: ctx.zhugeliang_shi_kongcheng_targetIndex,
            skillId: `${KONGCHENG}_choice`, skillName: '空城',
            description: '此牌伤害+1：1.此牌无效 2.不无效（若其未受伤则你失去1点体力）',
            options: [
                { action: 'negate', label: '此牌无效' },
                { action: 'accept', label: '不无效' },
            ],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${KONGCHENG}_choice`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, KONGCHENG)
    const targetIdx = ctx.zhugeliang_shi_kongcheng_targetIndex
    const zgl = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    state.pendingResponseQueue.shift()
    if (data.action === 'negate') {
        if (zgl) {
            addLog(state, `【${getGeneralName(general)}】选择令此牌对【${getGeneralName(zgl)}】无效`)
            clearKongcheng(zgl)
        }
        resumeKongcheng(state, ctx, true)
        return
    }
    resumeKongcheng(state, ctx, false)
}) as ResponseHandler)

/** 空城：伤害 +1 */
registerDamageHook((_state, _attacker, target, amount, info) => {
    if (!target.kongchengCardId) return amount
    if (!info?.cardId || info.cardId !== target.kongchengCardId) return amount
    target.kongchengHit = true
    return amount + 1
})

/** 空城②：这张【杀】被【闪】抵消 ⇒ 未受伤 ⇒ 使用者失去 1 点体力 */
registerSlashDodgedHook((state, _attacker, target, card) => {
    if (!target.kongchengCardId || !card) return
    if (card.id !== target.kongchengCardId) return
    const userIdx = target.kongchengUserId
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    clearKongcheng(target)
    if (!user?.alive) return
    addLog(state, `【${getGeneralName(target)}】【空城】此牌未造成伤害，【${getGeneralName(user)}】失去1点体力`)
    loseHp(state, user, 1)
})

/**
 * 空城②·通用结算后追扣：伤害类牌（决斗/南蛮/万箭/火攻等）结算结束时
 * 若势诸葛亮未因此受到伤害（被无懈、被取消、未结算到等），其使用者失去 1 点体力。
 * 有造成伤害时由上方伤害钩子置 kongchengHit = true，这里只清标记不追扣。
 */
export function maybeKongchengResolved(
    state: GameState,
    _general: GeneralInstance,
    card: Card,
    targetIndices: number[] = [],
): void {
    if (!card?.id) return
    const touched = new Set(targetIndices)
    for (const g of state.generals) {
        if (!g || g.kongchengCardId !== card.id) continue
        const user = g.kongchengUserId !== undefined ? state.generals[g.kongchengUserId] : undefined
        const hit = g.kongchengHit === true
        clearKongcheng(g)
        if (hit || !user?.alive) continue
        // AOE 等未显式传目标下标时，只要势诸葛亮曾是该牌目标就追扣；显式列出目标时仅在其内才扣
        if (targetIndices.length > 0 && !touched.has(indexOfGeneral(state, g))) continue
        addLog(state, `【${getGeneralName(g)}】【空城】此牌结算结束但未对其造成伤害，【${getGeneralName(user)}】失去1点体力`)
        loseHp(state, user, 1)
    }
}

registerCardResolvedHook((state, general, card, targetIndices) => {
    maybeKongchengResolved(state, general, card, targetIndices)
})

/** 势诸葛亮受伤记回合（远虑用） */
registerDamageHook((_state, _attacker, target, amount) => {
    if (amount <= 0) return amount
    if (hasSkill(target, YUANLV)) target.yuanlvDamagedTurn = _state.turnSerial ?? 0
    return amount
})

// ═════════════════════════════════════
// 势诸葛亮：远虑（由 turn-finish 调用）
// ═════════════════════════════════════

export function maybeYuanlvTurnEnd(state: GameState): void {
    // 「每轮」= roundSerial（远虑：每轮每种牌名限一次；同裳：每轮开始指定）
    const round = state.roundSerial ?? 0
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, YUANLV)) continue
        if (general.yuanlvDamagedTurn !== undefined
            && general.yuanlvDamagedTurn === (state.turnSerial ?? 0)) continue
        if (general.yuanlvRound !== round) {
            general.yuanlvRound = round
            general.yuanlvNames = []
        }
        const fresh = getCentralCards(state)
        const candidates = fresh.filter(c => !(general.yuanlvNames ?? []).includes(String(c.name)))
        if (candidates.length === 0) continue
        // 获得哪一张由势诸葛亮自己决定（可放弃），不再由引擎取第一张
        deps.askPickCard(state, general, `${YUANLV}_pick`, '远虑',
            '选择获得一张本回合进入弃牌堆的牌（可放弃）', {
                count: 1,
                mode: 'yuanlv',
                candidateCardIds: candidates.map(c => c.id),
            })
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${YUANLV}_pick`, ((state, general, pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (data.action === 'decline' || ids.length === 0) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【远虑】放弃获得牌`)
        return
    }
    state.pendingResponseQueue.shift()
    const id = ids[0]
    const idx = state.discard.findIndex(c => c.id === id)
    if (idx < 0) return
    const card = state.discard[idx]
    if ((general.yuanlvNames ?? []).includes(String(card.name))) return
    state.discard.splice(idx, 1)
    clearCentralMark(card)
    general.hand.push(card)
    general.yuanlvNames = [...(general.yuanlvNames ?? []), String(card.name)]
    addLog(state, `【${getGeneralName(general)}】【远虑】获得本回合进入弃牌堆的【${card.name}】`)
}) as ResponseHandler)

// ═════════════════════════════════════
// 向宠：维律
// ═════════════════════════════════════

const SLOT_LABELS: Record<string, string> = {
    weapon: '武器', armor: '防具', plus_horse: '+1马', minus_horse: '-1马',
}

function findDeckEquipOfSlot(state: GameState, slot: EquipSlot): Card | undefined {
    return state.deck.find(c => c.category === CardCategory.EQUIPMENT && c.equipSlot === slot)
    // 说明：找不到时不动牌堆，调用处只记日志
}

registerSkillHandler(WEILV, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const abolished = general.abolishedSlots ?? []
    const options = (Object.keys(SLOT_LABELS) as EquipSlot[])
        .filter(s => !abolished.includes(s))
        .map(s => ({ action: s, label: `废除${SLOT_LABELS[s]}` }))
    if (options.length === 0) return { error: '所有装备栏都已废除' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: WEILV, skillName: '维律',
            description: '废除一个装备栏，令一名其他角色获得对应类型的装备牌并回复1点体力',
            options,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WEILV, ((state, general, pending, data) => {
    const slot = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (!slot || slot === 'decline' || !SLOT_LABELS[slot]) return
    general.abolishedSlots = [...(general.abolishedSlots ?? []), slot as EquipSlot]
    runAbolishSlotHooks(state, general, [slot as EquipSlot])
    addLog(state, `【${getGeneralName(general)}】【维律】废除${SLOT_LABELS[slot]}栏`)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (cands.length === 0) return
    deps.askChooseTarget(state, general, `${WEILV}_target`, '维律',
        '选择获得装备牌并回复体力的角色', cands, { xiangchong_weilv_slot: slot })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${WEILV}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WEILV)
    const slot = ctx.xiangchong_weilv_slot
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? pendingCtx(pending).targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx as number] : undefined
    if (!slot || !target?.alive) return
    const card = findDeckEquipOfSlot(state, slot)
    if (!card) {
        addLog(state, `【${getGeneralName(general)}】【维律】牌堆里没有${SLOT_LABELS[slot]}装备`)
        return
    }
    state.deck = state.deck.filter(c => c.id !== card.id)
    target.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【维律】令【${getGeneralName(target)}】获得【${card.name}】`)
    recoverHp(state, target, 1)
}) as ResponseHandler)

// ═════════════════════════════════════
// 向宠：同裳（每轮开始由 turn-start 调用）
// ═════════════════════════════════════

export function maybeTongshangRoundStart(state: GameState): void {
    // 「每轮」= roundSerial（远虑：每轮每种牌名限一次；同裳：每轮开始指定）
    const round = state.roundSerial ?? 0
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, TONGSHANG)) continue
        if (general.tongshangRound === round) continue
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ i }) => i)
        general.tongshangRound = round
        general.tongshangPartner = undefined
        if (candidates.length === 0) continue
        // 指定谁共享装备由向宠自己选，不再由引擎取第一个其他角色
        deps.askChooseTarget(state, general, `${TONGSHANG}_target`, '同裳',
            '选择一名其他角色，本轮与你共享装备效果', candidates)
    }
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${TONGSHANG}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TONGSHANG)
    const candidates = ctx.candidateIndices ?? []
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (targetIdx === undefined || !candidates.includes(targetIdx)) return { error: '请选择一名其他角色' }
    const partner = state.generals[targetIdx]
    if (!partner?.alive || partner === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    general.tongshangPartner = targetIdx
    addLog(state, `【${getGeneralName(general)}】【同裳】本轮与【${getGeneralName(partner)}】共享装备效果`)
}) as ResponseHandler)




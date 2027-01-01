import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：夏侯徽（宜室 / 识度 / 追德）、SP郭淮（精策）、韩馥（节应 / 危迫）。
 *
 * 夏侯徽：
 * - 宜室：出牌阶段限一次，弃置自身若干张点数之和为 13 的牌，摸两倍数量的牌；
 *   以此法摸到的黑牌本回合无距离和次数限制，红牌本回合不计入手牌上限。
 * - 识度：受到伤害后，可进行判定，然后可弃置自身点数之和等于判定结果的牌并回复 1 点体力。
 * - 追德：死亡时，可令一名其他角色摸四张不同牌名的基本牌。
 * SP郭淮：
 * - 精策：结束阶段，若本回合使用过的牌数不小于体力值，可在此阶段结束后执行一个摸牌阶段或出牌阶段；
 *   若本回合使用过的牌的花色数也不小于体力值，则两个阶段均执行。
 * 韩馥：
 * - 节应：结束阶段，令一名其他角色的下回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标；
 *   当其造成伤害后，其无法再使用牌直到回合结束。
 * - 危迫：其他角色使用【杀】或普通锦囊牌指定你为目标后，将手牌摸至体力上限；
 *   若此牌结算完毕时手牌数减少，交给使用者一张手牌且此技能失效直到你的下回合开始。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { drawCards } from '../deck'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { askChooseTarget, askSkill, drawForGeneral, triggerNishou } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { performSkillJudge } from './judge'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral, recoverHp, triggerXiaoji,
} from './base'
import { registerCardDeclaredHook, registerCardTargetsExpandedHook, registerCardUsedHook, registerSlashSettledHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathSelfAskHook } from './dying-hooks'
import { finishTurnTail } from '../turn-finish'

export const XIAOHOUHUI_YISHI = 'xiahouhui_yishi'
export const XIAOHOUHUI_SHIDU = 'xiahouhui_shidu'
export const XIAOHOUHUI_ZHUDE = 'xiahouhui_zhuide'
export const GUOHUAI_SP_JINGCE = 'guohuai_sp_jingce'
export const HANFU_JIEYING = 'hanfu_jieying'
export const HANFU_WEIPO = 'hanfu_weipo'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

function ownAreaCards(general: GeneralInstance): Card[] {
    if (!general?.alive) return []
    return [
        ...general.hand,
        ...Object.values(general.equip ?? {}).filter((c): c is Card => !!c),
    ]
}

function takeOwnCard(state: GameState, general: GeneralInstance, id: string): Card | undefined {
    const hi = general.hand.findIndex(c => c.id === id)
    if (hi >= 0) return general.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const equip = general.equip[slot]
        if (equip?.id !== id) continue
        clearEquipSlot(state, general, slot)
        triggerXiaoji(state, general)
        triggerNishou(state, general, equip)
        return equip
    }
    return undefined
}

function canPickSum13(cards: Card[]): boolean {
    const dp = new Set<number>([0])
    for (const c of cards) {
        for (const s of [...dp]) dp.add(s + c.value)
    }
    return dp.has(13)
}

// ─────────────────────────────────────────────────────────────
// 夏侯徽 · 宜室
// ─────────────────────────────────────────────────────────────

registerSkillHandler(XIAOHOUHUI_YISHI, (state, general) => {
    if (!general?.alive || !hasSkill(general, XIAOHOUHUI_YISHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.xiahouhuiYishiPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【宜室】' }
    const pool = ownAreaCards(general)
    if (pool.length === 0) return { error: '没有可弃置的牌' }
    if (!canPickSum13(pool)) return { error: '没有点数之和为13的牌可弃置' }
    askPickCard(state, general, XIAOHOUHUI_YISHI, '宜室',
        '弃置若干张点数之和为13的牌，然后摸两倍数量的牌', {
            count: pool.length,
            minCount: 1,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, exactCount: false, mandatory: true },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIAOHOUHUI_YISHI, (state, general, pending, data) => {
    const ids = readIds(data)
    if (ids.length === 0) return { error: '请选择若干张点数之和为13的牌' }
    if (!general?.alive || !hasSkill(general, XIAOHOUHUI_YISHI)) return { error: '你没有此技能' }
    const pool = ownAreaCards(general)
    if (!ids.every(id => pool.some(c => c.id === id))) return { error: '只能弃置自己的牌' }
    const sum = ids.reduce((n, id) => n + (pool.find(c => c.id === id)?.value ?? 0), 0)
    if (sum !== 13) return { error: '所弃牌的点数之和必须为13' }
    state.pendingResponseQueue.shift()

    general.xiahouhuiYishiPhaseKey = currentPhaseKey(state)
    const picked = ids.map(id => takeOwnCard(state, general, id)).filter((c): c is Card => !!c)
    discardCardsOf(state, general, picked)
    addLog(state, `【${getGeneralName(general)}】【宜室】弃置${picked.map(cardFullName).join('、')}（点数之和为13）`)

    const yishiTail = (_s: GameState, _g: GeneralInstance, drawn: Card[]) => {
        for (const c of drawn) {
            if (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) {
                c.xiahouhuiYishiFreeTurn = state.turnSerial
            } else if (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) {
                const arr = general.xiahouhuiYishiNoHandLimitIds ?? []
                if (!arr.includes(c.id)) arr.push(c.id)
                general.xiahouhuiYishiNoHandLimitIds = arr
            }
        }
        addLog(state, drawn.length > 0
            ? `【${getGeneralName(general)}】【宜室】摸${drawn.length}张牌：${drawn.map(cardFullName).join('、')}`
            : `【${getGeneralName(general)}】【宜室】没有摸到牌`)
    }
    // 先弃牌再摸两倍：弃牌后先给伤逝等询问，摸牌排在后面
    if (drawAfterLoss(state, general, picked.length * 2, { mode: 'general', after: yishiTail })) return
    const drawn = drawForGeneral(state, general, picked.length * 2)
    general.hand.push(...drawn)
    yishiTail(state, general, drawn)
})

// ─────────────────────────────────────────────────────────────
// 夏侯徽 · 识度
// ─────────────────────────────────────────────────────────────

registerDamageAftershock('afterDamageAliveAsk', 270, ({ state, target, amount }) => {
    if (!state || !target?.alive || amount <= 0) return
    if (!hasSkill(target, XIAOHOUHUI_SHIDU)) return
    askSkill(state, target, XIAOHOUHUI_SHIDU, '识度',
        '受到伤害后，可进行一次判定；若你弃置点数之和等于判定结果的牌，回复1点体力', {
            options: [
                { action: 'confirm', label: '进行判定' },
                { action: 'decline', label: '不发动' },
            ],
        }, true)
    addLog(state, `【${getGeneralName(target)}】可发动【识度】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIAOHOUHUI_SHIDU, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    if (!general?.alive || !hasSkill(general, XIAOHOUHUI_SHIDU)) return
    performSkillJudge(state, general, 'xiahouhui_shidu', '识度', {})
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIAOHOUHUI_SHIDU, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const value = Number(ctx.xiahouhui_shidu_value ?? -1)
    const action = String((data as { action?: string }).action ?? '')
    if (action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const ids = readIds(data)
    if (ids.length === 0) {
        state.pendingResponseQueue.shift()
        return
    }
    if (!Number.isInteger(value) || value < 1) return { error: '判定结果无效' }
    if (!general?.alive || !hasSkill(general, XIAOHOUHUI_SHIDU)) return { error: '你没有此技能' }
    const pool = ownAreaCards(general)
    if (!ids.every(id => pool.some(c => c.id === id))) return { error: '只能弃置自己的牌' }
    const sum = ids.reduce((n, id) => n + (pool.find(c => c.id === id)?.value ?? 0), 0)
    if (sum !== value) return { error: `所弃牌的点数之和必须为${value}` }
    state.pendingResponseQueue.shift()
    const picked = ids.map(id => takeOwnCard(state, general, id)).filter((c): c is Card => !!c)
    discardCardsOf(state, general, picked)
    addLog(state, `【${getGeneralName(general)}】【识度】弃置${picked.map(cardFullName).join('、')}（点数之和为${value}）`)
    recoverHp(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【识度】回复1点体力`)
})

// ─────────────────────────────────────────────────────────────
// 夏侯徽 · 追德
// ─────────────────────────────────────────────────────────────

registerDeathSelfAskHook(35, ({ state, dead, askChooseTarget }) => {
    if (!hasSkill(dead, XIAOHOUHUI_ZHUDE)) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== dead)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, dead, XIAOHOUHUI_ZHUDE, '追德',
        '死亡时，可令一名其他角色摸四张不同牌名的基本牌', candidates)
    addLog(state, `【${getGeneralName(dead)}】可发动【追德】`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIAOHOUHUI_ZHUDE, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined) ?? (data.targetIndices as number[] | undefined)?.[0]
    const targetIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(targetIdx) || !cands.includes(targetIdx)) return { error: '请选择一名其他角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()

    const seen = new Set<string>()
    const picked: Card[] = []
    const rest: Card[] = []
    for (const c of state.deck) {
        if (picked.length < 4 && c.category === CardCategory.BASIC
            && !seen.has(String(c.name))) {
            seen.add(String(c.name))
            picked.push(c)
        } else {
            rest.push(c)
        }
    }
    if (picked.length > 0) {
        state.deck = rest
        target.hand.push(...picked)
    }
    addLog(state, picked.length > 0
        ? `【${getGeneralName(general)}】【追德】令【${getGeneralName(target)}】摸${picked.length}张不同牌名的基本牌：${picked.map(cardFullName).join('、')}`
        : `【${getGeneralName(general)}】【追德】牌堆中没有不同牌名的基本牌`)
})

// ─────────────────────────────────────────────────────────────
// SP郭淮 · 精策：本回合使用过的花色记录（其余在回合收尾里处理）
// ─────────────────────────────────────────────────────────────

registerCardDeclaredHook((state, user, card) => {
    if (!hasSkill(user, GUOHUAI_SP_JINGCE)) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, user)) return
    const arr = user.guohuaiSpUsedSuits ?? []
    const suit = String(card.suit)
    if (!arr.includes(suit)) {
        arr.push(suit)
        user.guohuaiSpUsedSuits = arr
    }
})

// ─────────────────────────────────────────────────────────────
// 韩馥 · 节应
// ─────────────────────────────────────────────────────────────

export function maybeHanfuJieyingEndPhase(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, HANFU_JIEYING)) return false
    if (general.hanfuJieyingEndPhaseKey === currentPhaseKey(state)) return false
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    general.hanfuJieyingEndPhaseKey = currentPhaseKey(state)
    askSkill(state, general, HANFU_JIEYING, '节应',
        '选择一名其他角色：其下回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标；当其造成伤害后，其无法再使用牌直到回合结束', {
            options: [
                { action: 'confirm', label: '发动【节应】' },
                { action: 'decline', label: '不发动' },
            ],
        }, true)
    addLog(state, `【${getGeneralName(general)}】可发动【节应】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HANFU_JIEYING, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, HANFU_JIEYING)) {
        finishTurnTail(state)
        return
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        finishTurnTail(state)
        return
    }
    askChooseTarget(state, general, HANFU_JIEYING, '节应',
        '选择一名其他角色，令其下回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标；当其造成伤害后，其无法再使用牌直到回合结束',
        candidates, {}, true)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, HANFU_JIEYING, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const raw = (data.targetIndex as number | undefined) ?? (data.targetIndices as number[] | undefined)?.[0]
    const targetIdx = Number(raw)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!Number.isInteger(targetIdx) || !cands.includes(targetIdx)) return { error: '请选择一名其他角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    target.hanfuJieyingPending = true
    addLog(state, `【${getGeneralName(general)}】【节应】令【${getGeneralName(target)}】下回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标，且其造成伤害后直到回合结束无法再使用牌`)
    if (state.pendingResponseQueue.length === 0) finishTurnTail(state)
})

/** 节应：目标在造成伤害后无法再使用牌直到回合结束 */
registerDamageAftershock('afterDamage', 255, ({ state, attacker, amount }) => {
    if (!state || !attacker?.alive || amount <= 0) return
    if (attacker.hanfuJieyingActiveTurn === undefined
        || attacker.hanfuJieyingActiveTurn !== state.turnSerial) return
    attacker.hanfuJieyingNoUseTurn = state.turnSerial
    addLog(state, `【${getGeneralName(attacker)}】因【节应】造成伤害，本回合无法再使用牌`)
})

// ─────────────────────────────────────────────────────────────
// 韩馥 · 危迫
// ─────────────────────────────────────────────────────────────

interface HanfuWeipoRecord {
    cardId: string
    userIndex: number
    handCount: number
}

export function maybeHanfuWeipoOnTargets(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!state || !user || !card || !targets?.length) return
    const isSlash = card.category === CardCategory.BASIC && isSlashLikeCard(card)
    const isNormalTrick = isSkillOrdinaryTrickCard(card)
    if (!isSlash && !isNormalTrick) return
    for (const target of targets) {
        if (!target || target === user || !target.alive) continue
        if (!hasSkill(target, HANFU_WEIPO)) continue
        if (target.hanfuWeipoDisabled) continue
        const records = target.hanfuWeipoRecords ?? []
        if (records.some(r => r.cardId === card.id)) continue
        const need = Math.max(0, target.maxHp - target.hand.length)
        let drawn: Card[] = []
        if (need > 0) {
            drawn = drawForGeneral(state, target, need)
            target.hand.push(...drawn)
        }
        records.push({
            cardId: card.id,
            userIndex: indexOfGeneral(state, user),
            handCount: target.hand.length,
        })
        target.hanfuWeipoRecords = records
        addLog(state, drawn.length > 0
            ? `【${getGeneralName(target)}】【危迫】：${cardFullName(card)}指定你为目标，将手牌摸至体力上限（摸${drawn.length}张，当前${target.hand.length}张）`
            : `【${getGeneralName(target)}】【危迫】：${cardFullName(card)}指定你为目标，手牌已等于体力上限（${target.hand.length}张）`)
    }
}

function resolveHanfuWeipoCard(state: GameState, card: Card): void {
    if (!state || !card) return
    for (const hf of state.generals) {
        if (!hasSkill(hf, HANFU_WEIPO)) continue
        const records = hf.hanfuWeipoRecords ?? []
        const idx = records.findIndex(r => r.cardId === card.id)
        if (idx < 0) continue
        const rec = records[idx]
        records.splice(idx, 1)
        hf.hanfuWeipoRecords = records
        if (!hf.alive) continue
        if (hf.hand.length >= rec.handCount) continue
        if (hf.hand.length === 0) {
            addLog(state, `【${getGeneralName(hf)}】【危迫】：${cardFullName(card)}结算后手牌减少，但没有手牌可交出`)
            continue
        }
        hf.hanfuWeipoDisabled = true
        addLog(state, `【${getGeneralName(hf)}】【危迫】：${cardFullName(card)}结算后手牌减少，交给使用者一张手牌，且【危迫】失效直到你的下回合开始`)
        askPickCard(state, hf, HANFU_WEIPO, '危迫',
            '交给使用者一张手牌', {
                count: 1,
                minCount: 1,
                mode: 'give',
                candidateCardIds: hf.hand.map(c => c.id),
                extra: { hanfu_weipo_userIndex: rec.userIndex, allowEquip: false },
                immediate: true,
            })
    }
}

registerCardUsedHook((state, _user, card) => {
    if (card.category === CardCategory.BASIC && isSlashLikeCard(card)) return
    resolveHanfuWeipoCard(state, card)
})
registerSlashSettledHook((state, card) => {
    resolveHanfuWeipoCard(state, card)
})
registerCardTargetsExpandedHook((state, user, card, targets) => {
    maybeHanfuWeipoOnTargets(state, user, card, targets)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, HANFU_WEIPO, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请交给使用者一张手牌' }
    const id = ids[0]
    const hi = general.hand.findIndex(c => c.id === id)
    if (hi < 0) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const [card] = general.hand.splice(hi, 1)
    const userIdx = Number(ctx.hanfu_weipo_userIndex ?? -1)
    const user = state.generals[userIdx]
    if (user?.alive) {
        user.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【危迫】交给【${getGeneralName(user)}】${cardFullName(card)}`)
    } else {
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(general)}】【危迫】使用者已阵亡，${cardFullName(card)}置入弃牌堆`)
    }
})

// ─────────────────────────────────────────────────────────────
// 回合开始时的状态清理/激活（由 turn-start-phase 调用）
// ─────────────────────────────────────────────────────────────

export function handleNewGeneralsTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general) return
    // 危迫：直到韩馥的下回合开始失效；到自己的回合开始恢复
    if (general.hanfuWeipoDisabled) {
        general.hanfuWeipoDisabled = false
        addLog(state, `【${getGeneralName(general)}】【危迫】失效结束`)
    }
    // 节应：目标的下回合开始，激活本回合的无距离/额外目标与造成伤害后禁牌
    if (general.hanfuJieyingPending) {
        general.hanfuJieyingPending = false
        general.hanfuJieyingActiveTurn = state.turnSerial
        general.hanfuJieyingNoUseTurn = undefined
        addLog(state, `【${getGeneralName(general)}】【节应】本回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标`)
    }
    // 精策：重置本回合已使用牌的花色集合
    if (hasSkill(general, GUOHUAI_SP_JINGCE)) general.guohuaiSpUsedSuits = []
    // 宜室：回合开始时兜底清理上一回合的红牌免上限记录（正常回合结束也会清）
    if (general.xiahouhuiYishiNoHandLimitIds?.length) general.xiahouhuiYishiNoHandLimitIds = undefined
}
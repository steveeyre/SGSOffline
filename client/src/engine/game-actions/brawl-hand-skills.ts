/**
 * 乱斗池技能实现 · 手牌摸弃交牌与手牌数变化。
 * 按技能机制归类；文本以 generals.ts 为准。
 */
import { BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralById, getGeneralName } from '../generals'
import { cardFullName, isSlashCard } from '../card-utils'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { shuffleInPlace } from '../rng'
import { askChooseTarget, askSkill, currentPhaseKey, dealDamage, drawForGeneral, findCardAnywhere, virtualCardRegistry } from './damage'
import { detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerCardDeclaredHook } from './card-used-hooks'
import { registerCardGainHook, registerHandIncreaseHook } from './card-gain-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerSkillUseCase } from './use-case-registry'
import { registerAutoExecute } from './auto-execute'
import { dispatchCardUse } from './card-play'

const XUSHI_WENGUA = 'xushi_wengua'

const XUSHI_WENGUA_GIVE = 'xushi_wengua_give'

const XUSHI_WENGUA_PLACE = 'xushi_wengua_place'

const XUSHI_FUZHU = 'xushi_fuzhu'

const XUSHI_FUZHU_NEXT = 'xushi_fuzhu_next'

const ZHANGBU_CHENGXIONG = 'zhangbu_chengxiong'

const ZHANGBU_CHENGXIONG_DISCARD = 'zhangbu_chengxiong_discard'

const ZHANGBU_WANGZHUAN = 'zhangbu_wangzhuan'

const ZHUZHI_SP_ANGUO = 'zhuzhi_sp_anguo'

const ZHUZHI_SP_FENGZHI = 'zhuzhi_sp_fengzhi'

const ZHUZHI_SP_FENGZHI_TAKE = 'zhuzhi_sp_fengzhi_take'

const ZHUZHI_SP_FENGZHI_DISCARD = 'zhuzhi_sp_fengzhi_discard'

function cardColor(card: Card | undefined): 'red' | 'black' | undefined {
    if (!card) return undefined
    if (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND) return 'red'
    if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) return 'black'
    return undefined
}

function areaCardCount(g: GeneralInstance): number {
    return g.hand.length + Object.values(g.equip).filter((c): c is Card => !!c).length
}

function drawOneFromDeckEnd(state: GameState, general: GeneralInstance, fromBottom: boolean): void {
    if (!general.alive) return
    if (fromBottom) {
        if (state.deck.length === 0) return
        const card = state.deck.pop()!
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】从牌堆底摸一张牌（${cardFullName(card)}）`)
    } else {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】从牌堆顶摸一张牌`)
    }
}

function fuzhuShuffleDeck(state: GameState, owner: GeneralInstance): void {
    shuffleInPlace(state.deck)
    addLog(state, `【${getGeneralName(owner)}】【伏诛】洗牌`)
}

function runFuzhuStep(
    state: GameState,
    owner: GeneralInstance,
    targetIdx: number,
    cards: Card[],
    from: number,
): void {
    const target = state.generals[targetIdx]
    let i = from
    while (i < cards.length) {
        const card = cards[i]
        if (!owner.alive || !target?.alive) break
        owner.hand.push(card)
        const handIdx = owner.hand.findIndex((c) => c.id === card.id)
        const slashUsedBefore = state.attackUsedThisTurn
        const slashLimitBefore = owner.slashLimitDelta ?? 0
        owner.slashLimitDelta = slashLimitBefore + 1
        card.noRange = true
        const outcome = dispatchCardUse(state, owner, card, handIdx, [target])
        delete card.noRange
        owner.slashLimitDelta = slashLimitBefore
        state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, slashUsedBefore)
        if (outcome && 'error' in outcome) {
            const backIdx = owner.hand.findIndex((c) => c.id === card.id)
            if (backIdx >= 0) owner.hand.splice(backIdx, 1)
            addLog(state, `【${getGeneralName(owner)}】【伏诛】的${cardFullName(card)}不能使用（${outcome.error}）`)
            state.deck.push(...cards.slice(i))
            fuzhuShuffleDeck(state, owner)
            return
        }
        addLog(state, `【${getGeneralName(owner)}】【伏诛】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, owner),
                context: {
                    autoExecute: true,
                    skillId: XUSHI_FUZHU_NEXT,
                    xushi_fuzhu_owner: indexOfGeneral(state, owner),
                    xushi_fuzhu_target: targetIdx,
                    xushi_fuzhu_cards: cards,
                    xushi_fuzhu_next: i + 1,
                },
            })
            return
        }
        i++
    }
    if (i < cards.length) {
        state.deck.push(...cards.slice(i))
    }
    fuzhuShuffleDeck(state, owner)
}

// ═════════════════════════════════════════════════════════════
// 张布 · 惩凶
// ═════════════════════════════════════════════════════════════

/** 使用锦囊牌仅指定其他角色为目标后：询问是否发动惩凶 */
function maybeZhangbuChengxiongDeclared(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general?.alive || !hasSkill(general, ZHANGBU_CHENGXIONG)) return
    if (card.category !== CardCategory.TRICK) return
    if (targets.length === 0) return
    if (!targets.every((t) => t && t !== general)) return
    const x = general.cardsUsedPhaseCount ?? 1
    const color = cardColor(card)
    askSkill(
        state,
        general,
        ZHANGBU_CHENGXIONG,
        '惩凶',
        `你可以选择一名牌数大于等于${x}的角色，然后弃置其一张牌；若此牌颜色与使用的锦囊牌颜色相同，你对其造成1点伤害`,
        { zhangbu_chengxiong_x: x, zhangbu_chengxiong_color: color ?? '' },
        true,
    )
}

// ═════════════════════════════════════════════════════════════
// SP朱治 · 安国
// ═════════════════════════════════════════════════════════════

function attackRangeCount(state: GameState, target: GeneralInstance): number {
    let count = 0
    for (const other of state.generals) {
        if (!other.alive || other === target) continue
        if (getAttackRange(target, other, state.generals).inRange) count++
    }
    return count
}

// ═════════════════════════════════════════════════════════════
// SP朱治 · 奉贽
// ═════════════════════════════════════════════════════════════

/** 一名其他角色手牌数增加时：SP朱治选择令其交一张牌或弃两张牌（每回合对每名角色限一次） */
function maybeZhuzhiSpFengzhiIncrease(state: GameState, receiver: GeneralInstance): void {
    if (!receiver?.alive) return
    const receiverIdx = indexOfGeneral(state, receiver)
    const holder = state.generals.find((g) => g.alive && g !== receiver && hasSkill(g, ZHUZHI_SP_FENGZHI))
    if (!holder) return
    const key = `${state.turnSerial ?? 0}:${receiverIdx}`
    if ((holder.zhuzhiSpFengzhiKeys ?? []).includes(key)) return
    if (state.pendingResponseQueue.some((p) => {
        const ctx = (p.context ?? {}) as Record<string, any>
        return (ctx.skillId === ZHUZHI_SP_FENGZHI || ctx.skillId === ZHUZHI_SP_FENGZHI_TAKE || ctx.skillId === ZHUZHI_SP_FENGZHI_DISCARD)
            && ctx.zhuzhi_sp_fengzhi_key === key
    })) return
    const own = ownPickableIds(receiver, true)
    const options: Array<{ action: string; label: string }> = []
    if (own.length >= 1) options.push({ action: 'take', label: '令其交给你一张牌' })
    if (own.length >= 2) options.push({ action: 'discard', label: '令其弃置两张牌' })
    if (options.length === 0) return
    holder.zhuzhiSpFengzhiKeys = [...(holder.zhuzhiSpFengzhiKeys ?? []), key]
    askSkill(
        state,
        holder,
        ZHUZHI_SP_FENGZHI,
        '奉贽',
        `【${getGeneralName(receiver)}】手牌数增加：选择一项`,
        {
            options,
            zhuzhi_sp_fengzhi_target: receiverIdx,
            zhuzhi_sp_fengzhi_owner: indexOfGeneral(state, holder),
            zhuzhi_sp_fengzhi_key: key,
        },
        true,
    )
}

// ═════════════════════════════════════════════════════════════
// 徐氏 · 问卦
// ═════════════════════════════════════════════════════════════

/** 出牌阶段开始时：当前角色交给徐氏一张牌（每名角色的出牌阶段限一次） */
export function maybeXushiWenguaGive(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const holder = state.generals.find((g) => g.alive && hasSkill(g, XUSHI_WENGUA))
    if (!holder) return
    if (ownPickableIds(active, true).length === 0) return
    const key = `${currentPhaseKey(state)}:${state.generals.indexOf(active)}`
    if ((holder.xushiWenguaPhaseKeys ?? []).includes(key)) return
    if (state.pendingResponseQueue.some((p) => {
        const ctx = (p.context ?? {}) as Record<string, any>
        return (ctx.skillId === XUSHI_WENGUA || ctx.skillId === XUSHI_WENGUA_GIVE || ctx.skillId === XUSHI_WENGUA_PLACE)
            && ctx.xushi_phase_key === key
    })) return
    askSkill(
        state,
        active,
        XUSHI_WENGUA,
        '问卦',
        `交给【${getGeneralName(holder)}】一张牌，然后其将此牌置于牌堆顶或牌堆底，从另一端摸一张牌`,
        { xushi_phase_key: key, xushi_holder_index: indexOfGeneral(state, holder), xushi_giver_index: indexOfGeneral(state, active) },
        false,
    )
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUSHI_WENGUA, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const holder = state.generals[(ctx.xushi_holder_index as number) ?? -1]
    if (!general?.alive || !holder?.alive) return
    if (!hasSkill(holder, XUSHI_WENGUA)) return
    const asked = pushPickOwnCardAsk(state, general, {
        skillId: XUSHI_WENGUA_GIVE,
        skillName: '问卦',
        description: `交给【${getGeneralName(holder)}】一张牌`,
        count: 1,
        allowEquip: true,
        extraContext: {
            xushi_phase_key: ctx.xushi_phase_key,
            xushi_holder_index: ctx.xushi_holder_index,
            xushi_giver_index: ctx.xushi_giver_index,
        },
    })
    if (!asked) addLog(state, `【${getGeneralName(general)}】没有牌可以交给【${getGeneralName(holder)}】`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XUSHI_WENGUA_GIVE, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const holder = state.generals[(ctx.xushi_holder_index as number) ?? -1]
    if (!holder?.alive || !hasSkill(holder, XUSHI_WENGUA)) return { error: '徐氏已死亡' }
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    const card = detached as Card
    state.pendingResponseQueue.shift()
    // 交出的牌先进入徐氏手中；若是徐氏自己则原本就在其手中
    holder.hand.push(card)
    const key = String(ctx.xushi_phase_key ?? '')
    if (key && !(holder.xushiWenguaPhaseKeys ?? []).includes(key)) {
        holder.xushiWenguaPhaseKeys = [...(holder.xushiWenguaPhaseKeys ?? []), key]
    }
    addLog(state, `【${getGeneralName(general)}】发动【问卦】，交给【${getGeneralName(holder)}】${cardFullName(card)}`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, holder),
        context: {
            skillId: XUSHI_WENGUA_PLACE,
            skillName: '问卦',
            description: `将${cardFullName(card)}置于牌堆顶或牌堆底`,
            options: [
                { action: 'top', label: '置于牌堆顶' },
                { action: 'bottom', label: '置于牌堆底' },
            ],
            xushi_phase_key: key,
            xushi_card_id: card.id,
            xushi_giver_index: ctx.xushi_giver_index,
            xushi_holder_index: ctx.xushi_holder_index,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUSHI_WENGUA_PLACE, ((state, general, pending, data) => {
    const action = String((data as any)?.action ?? '')
    if (action !== 'top' && action !== 'bottom') return { error: '请选择将牌置于牌堆顶或牌堆底' }
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const giver = state.generals[(ctx.xushi_giver_index as number) ?? -1]
    const cardId = String(ctx.xushi_card_id ?? '')
    const idx = general.hand.findIndex((c) => c.id === cardId)
    if (idx < 0) return { error: '手中找不到这张牌' }
    const [card] = general.hand.splice(idx, 1)
    state.pendingResponseQueue.shift()
    const toTop = action === 'top'
    if (toTop) state.deck.unshift(card)
    else state.deck.push(card)
    addLog(state, `【${getGeneralName(general)}】【问卦】将${cardFullName(card)}置于牌堆${toTop ? '顶' : '底'}`)
    // 从另一端摸一张：置顶则摸底，置底则摸顶；徐氏自己交牌时只摸一张
    const fromBottom = toTop
    drawOneFromDeckEnd(state, general, fromBottom)
    if (giver && giver !== general) drawOneFromDeckEnd(state, giver, fromBottom)
}) as ResponseHandler)

registerHandIncreaseHook((state, receiver) => {
    maybeZhuzhiSpFengzhiIncrease(state, receiver)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHUZHI_SP_FENGZHI, ((state, general, pending, data) => {
    const action = String((data as any)?.action ?? '')
    if (action !== 'take' && action !== 'discard') return { error: '请选择第一项或第二项' }
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const target = state.generals[(ctx.zhuzhi_sp_fengzhi_target as number) ?? -1]
    const owner = state.generals[(ctx.zhuzhi_sp_fengzhi_owner as number) ?? -1] ?? general
    if (!owner?.alive || !hasSkill(owner, ZHUZHI_SP_FENGZHI) || !target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (action === 'take') {
        if (ownPickableIds(target, true).length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(target)}】没有牌可以交给【${getGeneralName(owner)}】`)
            return
        }
        state.pendingResponseQueue.shift()
        pushPickOwnCardAsk(state, target, {
            skillId: ZHUZHI_SP_FENGZHI_TAKE,
            skillName: '奉贽',
            description: `交给【${getGeneralName(owner)}】一张牌`,
            count: 1,
            allowEquip: true,
            extraContext: {
                zhuzhi_sp_fengzhi_target: ctx.zhuzhi_sp_fengzhi_target,
                zhuzhi_sp_fengzhi_owner: ctx.zhuzhi_sp_fengzhi_owner,
                zhuzhi_sp_fengzhi_key: ctx.zhuzhi_sp_fengzhi_key,
            },
        })
        return
    }
    if (ownPickableIds(target, true).length < 2) return { error: '其牌不足两张' }
    state.pendingResponseQueue.shift()
    pushPickOwnCardAsk(state, target, {
        skillId: ZHUZHI_SP_FENGZHI_DISCARD,
        skillName: '奉贽',
        description: '弃置两张牌',
        count: 2,
        allowEquip: true,
        extraContext: {
            zhuzhi_sp_fengzhi_target: ctx.zhuzhi_sp_fengzhi_target,
            zhuzhi_sp_fengzhi_owner: ctx.zhuzhi_sp_fengzhi_owner,
            zhuzhi_sp_fengzhi_key: ctx.zhuzhi_sp_fengzhi_key,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHUZHI_SP_FENGZHI_TAKE, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const owner = state.generals[(ctx.zhuzhi_sp_fengzhi_owner as number) ?? -1]
    if (!owner?.alive) return { error: 'SP朱治已死亡' }
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    const card = detached as Card
    state.pendingResponseQueue.shift()
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】因【奉贽】将${cardFullName(card)}交给【${getGeneralName(owner)}】`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHUZHI_SP_FENGZHI_DISCARD, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const cards: Card[] = []
    for (const id of picked.ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) {
            for (const c of cards) general.hand.push(c)
            return { error: detached.error }
        }
        cards.push(detached as Card)
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】因【奉贽】弃置${cards.map((c) => cardFullName(c)).join('、')}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 仓慈（抑挫 / 清约）、董和（抑盈 / 抚恤）
// ═════════════════════════════════════════════════════════════

const CANGCI_YICUO = 'cangci_yicuo'

const CANGCI_YICUO_DISCARD = 'cangci_yicuo_discard'

const CANGCI_YICUO_VICTIM = 'cangci_yicuo_victim'

const CANGCI_YICUO_TAKE = 'cangci_yicuo_take'

const DONGHE_YIYING = 'donghe_yiying'

const DONGHE_YIYING_DISCARD = 'donghe_yiying_discard'

const DONGHE_YIYING_ADJUST = 'donghe_yiying_adjust'

const DONGHE_FUXU = 'donghe_fuxu'

const DONGHE_FUXU_GIVE = 'donghe_fuxu_give'

/** 由 skill-packages 注入：抑盈挂起用牌后恢复结算 */
let handSkillDeps: {
    resumeCardUse: (state: GameState, playerId: string, data: unknown) => unknown
} = {
    resumeCardUse: () => undefined,
}

export function initBrawlHandSkills(deps: {
    resumeCardUse: (state: GameState, playerId: string, data: unknown) => unknown
}): void {
    handSkillDeps = deps
}

/** 抑盈（董和）：记录本回合摸牌阶段外是否获得过牌，并派发抑挫 / 抑盈 */
registerCardGainHook((state, receiver, added, prevOwn) => {
    if (!receiver?.alive || added.length === 0) return
    const turn = state.turnSerial ?? 0
    const receiverIdx = indexOfGeneral(state, receiver)
    if (state.turnPhase !== TurnPhase.DRAW) receiver.gainedOutsideDrawTurn = turn
    if (state.turnPhase === TurnPhase.DRAW) return

    // 抑挫（仓慈）：其他角色于摸牌阶段外获得牌后，若其手牌数因此超过你
    const beforeCount = prevOwn?.get(receiverIdx)?.size ?? Math.max(0, receiver.hand.length - added.length)
    const afterCount = receiver.hand.length
    for (const holder of state.generals) {
        if (!holder.alive || holder === receiver || !hasSkill(holder, CANGCI_YICUO)) continue
        if (holder.cangciYicuoTurn === turn) continue
        if (!(beforeCount <= holder.hand.length && afterCount > holder.hand.length)) continue
        const holderIdx = indexOfGeneral(state, holder)
        if (state.pendingResponseQueue.some((p) => {
            const c = (p.context ?? {}) as Record<string, any>
            return c.skillId === CANGCI_YICUO && c.cangci_yicuo_target === receiverIdx
        })) continue
        const options: Array<{ action: string; label: string }> = []
        if (ownPickableIds(holder, true).length > 0 && ownPickableIds(receiver, true).length > 0) {
            options.push({ action: 'discard', label: '弃置一张牌，令其弃置两张牌' })
        }
        if (ownPickableIds(receiver, true).length > 0) {
            options.push({ action: 'take', label: '获得其一张牌' })
        }
        options.push({ action: 'decline', label: '不发动' })
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: holderIdx,
            context: {
                skillId: CANGCI_YICUO,
                skillName: '抑挫',
                description: `【${getGeneralName(receiver)}】于摸牌阶段外获得牌后手牌数超过你，选择一项`,
                options,
                cangci_yicuo_owner: holderIdx,
                cangci_yicuo_target: receiverIdx,
            },
        })
        addLog(state, `【${getGeneralName(holder)}】可发动【抑挫】`)
    }

    // 抑盈（董和）：锁定技，其他角色于摸牌阶段外获得不少于三张牌后，选择一项
    if (added.length < 3) return
    for (const owner of state.generals) {
        if (!owner.alive || owner === receiver || !hasSkill(owner, DONGHE_YIYING)) continue
        const ownerIdx = indexOfGeneral(state, owner)
        if (state.pendingResponseQueue.some((p) => {
            const c = (p.context ?? {}) as Record<string, any>
            return c.skillId === DONGHE_YIYING && c.donghe_yiying_owner === ownerIdx && c.donghe_yiying_target === receiverIdx
        })) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: DONGHE_YIYING,
                skillName: '抑盈',
                description: `【${getGeneralName(receiver)}】于摸牌阶段外获得${added.length}张牌，选择一项`,
                options: [
                    { action: 'tax', label: '令其本回合每使用一张牌后须弃置一张手牌，否则此牌无效' },
                    { action: 'adjust', label: '令其将手牌调整至体力上限' },
                ],
                donghe_yiying_owner: ownerIdx,
                donghe_yiying_target: receiverIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】的【${getGeneralName(receiver)}】【抑盈】触发`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CANGCI_YICUO, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const owner = state.generals[(ctx.cangci_yicuo_owner as number) ?? -1] ?? general
    const target = state.generals[(ctx.cangci_yicuo_target as number) ?? -1]
    const action = String((data as any)?.action ?? '')
    if (action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    if (!owner?.alive || !target?.alive || !hasSkill(owner, CANGCI_YICUO)) {
        state.pendingResponseQueue.shift()
        return
    }
    if (action === 'discard') {
        if (ownPickableIds(owner, true).length === 0 || ownPickableIds(target, true).length === 0) {
            state.pendingResponseQueue.shift()
            return
        }
        owner.cangciYicuoTurn = state.turnSerial ?? 0
        state.pendingResponseQueue.shift()
        pushPickOwnCardAsk(state, owner, {
            skillId: CANGCI_YICUO_DISCARD,
            skillName: '抑挫',
            description: '弃置一张牌，令其弃置两张牌',
            count: 1,
            allowEquip: true,
            extraContext: {
                cangci_yicuo_owner: indexOfGeneral(state, owner),
                cangci_yicuo_target: indexOfGeneral(state, target),
            },
        })
        return
    }
    if (action === 'take') {
        const cands = ownPickableIds(target, true)
        if (cands.length === 0) {
            state.pendingResponseQueue.shift()
            return
        }
        owner.cangciYicuoTurn = state.turnSerial ?? 0
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: CANGCI_YICUO_TAKE,
                skillName: '抑挫',
                description: `获得【${getGeneralName(target)}】的一张牌`,
                candidateCardIds: cands,
                count: 1,
                mode: 'gain',
                cangci_yicuo_owner: indexOfGeneral(state, owner),
                cangci_yicuo_target: indexOfGeneral(state, target),
            },
        })
        return
    }
    state.pendingResponseQueue.shift()
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CANGCI_YICUO_DISCARD, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const target = state.generals[(ctx.cangci_yicuo_target as number) ?? -1]
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, [detached as Card])
    addLog(state, `【${getGeneralName(general)}】【抑挫】弃置${cardFullName(detached as Card)}`)
    if (!target?.alive) return
    const n = Math.min(2, ownPickableIds(target, true).length)
    if (n <= 0) return
    pushPickOwnCardAsk(state, target, {
        skillId: CANGCI_YICUO_VICTIM,
        skillName: '抑挫',
        description: n === 2 ? '弃置两张牌' : '弃置一张牌',
        count: n,
        allowEquip: true,
        extraContext: {
            cangci_yicuo_owner: indexOfGeneral(state, general),
            cangci_yicuo_target: indexOfGeneral(state, target),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CANGCI_YICUO_VICTIM, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const cards: Card[] = []
    for (const id of picked.ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) {
            for (const c of cards) general.hand.push(c)
            return { error: detached.error }
        }
        cards.push(detached as Card)
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】因【抑挫】弃置${cards.map((c) => cardFullName(c)).join('、')}`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CANGCI_YICUO_TAKE, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const target = state.generals[(ctx.cangci_yicuo_target as number) ?? -1]
    const owner = state.generals[(ctx.cangci_yicuo_owner as number) ?? -1] ?? general
    if (!target?.alive || !owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const id = ((data as any)?.cardIds?.[0] ?? (data as any)?.cardId) as string | undefined
    const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
    if (!id || !cands.includes(id)) return { error: '请选择其一张牌' }
    const detached = detachCardFromHandOrEquip(state, target, id)
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    owner.hand.push(detached as Card)
    addLog(state, `【${getGeneralName(owner)}】【抑挫】获得【${getGeneralName(target)}】的${cardFullName(detached as Card)}`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DONGHE_YIYING, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const owner = state.generals[(ctx.donghe_yiying_owner as number) ?? -1] ?? general
    const target = state.generals[(ctx.donghe_yiying_target as number) ?? -1]
    state.pendingResponseQueue.shift()
    if (!owner?.alive || !target?.alive) return
    const action = String((data as any)?.action ?? '')
    if (action === 'tax') {
        target.dongheYiyingTaxTurn = state.turnSerial ?? 0
        target.dongheYiyingTaxOwner = indexOfGeneral(state, owner)
        addLog(state, `【${getGeneralName(owner)}】【抑盈】令【${getGeneralName(target)}】本回合每使用一张牌后须弃置一张手牌，否则此牌无效`)
        return
    }
    const maxHp = target.maxHp
    if (target.hand.length < maxHp) {
        const n = maxHp - target.hand.length
        const drawn = drawForGeneral(state, target, n)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【抑盈】令【${getGeneralName(target)}】将手牌调整至体力上限，摸${drawn.length}张牌`)
        return
    }
    if (target.hand.length > maxHp) {
        const n = target.hand.length - maxHp
        const ok = pushPickOwnCardAsk(state, target, {
            skillId: DONGHE_YIYING_ADJUST,
            skillName: '抑盈',
            description: `将手牌调整至体力上限，弃置${n}张手牌`,
            count: n,
            allowEquip: false,
            extraContext: {
                donghe_yiying_owner: indexOfGeneral(state, owner),
                donghe_yiying_target: indexOfGeneral(state, target),
            },
        })
        if (!ok) {
            const fallback = target.hand.splice(maxHp, n)
            discardCardsOf(state, target, fallback)
            addLog(state, `【${getGeneralName(owner)}】【抑盈】令【${getGeneralName(target)}】将手牌调整至体力上限`)
        }
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, DONGHE_YIYING_ADJUST, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return { error: picked.error }
    const cards: Card[] = []
    for (const id of picked.ids) {
        const idx = general.hand.findIndex((c) => c.id === id)
        if (idx >= 0) cards.push(general.hand.splice(idx, 1)[0])
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】因【抑盈】将手牌调整至体力上限，弃置${cards.map((c) => cardFullName(c)).join('、')}`)
}) as ResponseHandler)

/** 抑盈（董和）：本回合每使用一张牌后须弃置一张手牌，否则此牌无效 */
export function maybeYiyingTaxDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targetIndices: number[],
    extra?: Record<string, unknown>,
): boolean {
    if (extra?.__yiyingResume) return false
    const turn = state.turnSerial ?? 0
    if (user.dongheYiyingTaxTurn === undefined || user.dongheYiyingTaxTurn !== turn) return false
    const cands = user.hand.filter((c) => c.id !== card.id).map((c) => c.id)
    const taxOwner = state.generals[user.dongheYiyingTaxOwner ?? -1]
    const taxOwnerName = taxOwner ? getGeneralName(taxOwner) : '董和'
    if (cands.length === 0) {
        const idx = user.hand.findIndex((c) => c.id === card.id)
        if (idx >= 0) {
            user.hand.splice(idx, 1)
            if (!card.virtual) state.discard.push(card)
        }
        addLog(state, `【${taxOwnerName}】【抑盈】令【${getGeneralName(user)}】使用${cardFullName(card)}时须弃置一张手牌，其无手牌可弃，此牌无效`)
        return true
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: DONGHE_YIYING_DISCARD,
            skillName: '抑盈',
            description: `使用${cardFullName(card)}后须弃置一张手牌，否则此牌无效`,
            candidateCardIds: cands,
            count: 1,
            mode: 'discard',
            donghe_yiying_owner: indexOfGeneral(state, taxOwner ?? user),
            donghe_yiying_target: indexOfGeneral(state, user),
            donghe_yiying_use: {
                playerId: user.playerId,
                cardId: card.id,
                targetIndices: [...targetIndices],
                extra: { ...(extra ?? {}) },
            },
        },
    })
    addLog(state, `【${taxOwnerName}】【抑盈】令【${getGeneralName(user)}】使用${cardFullName(card)}后须弃置一张手牌，否则此牌无效`)
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, DONGHE_YIYING_DISCARD, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const use = ctx.donghe_yiying_use as {
        playerId: string
        cardId: string
        targetIndices: number[]
        extra?: Record<string, unknown>
    } | undefined
    if (!use) {
        state.pendingResponseQueue.shift()
        return
    }
    const id = ((data as any)?.cardIds?.[0] ?? (data as any)?.cardId) as string | undefined
    if (!id || id === use.cardId || !general.hand.some((c) => c.id === id)) {
        return { error: '请选择一张其他手牌弃置' }
    }
    const idx = general.hand.findIndex((c) => c.id === id)
    const [picked] = general.hand.splice(idx, 1)
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, [picked])
    addLog(state, `【${getGeneralName(general)}】【抑盈】弃置${cardFullName(picked)}，此牌继续结算`)
    handSkillDeps.resumeCardUse(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: use.targetIndices,
        extra: { ...(use.extra ?? {}), __yiyingResume: true },
    })
}) as ResponseHandler)

/** 抚恤（董和）：一名角色的回合结束时，若其未于摸牌阶段外获得牌，可以与其各摸两张牌；然后可以交给其一张牌 */
export function maybeDongheFuxuTurnEnd(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const turn = state.turnSerial ?? 0
    if (active.gainedOutsideDrawTurn === turn) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DONGHE_FUXU)) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const targetIdx = indexOfGeneral(state, active)
        if (state.pendingResponseQueue.some((p) => {
            const c = (p.context ?? {}) as Record<string, any>
            return c.skillId === DONGHE_FUXU && c.donghe_fuxu_owner === ownerIdx && c.donghe_fuxu_target === targetIdx
        })) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: DONGHE_FUXU,
                skillName: '抚恤',
                description: `【${getGeneralName(active)}】本回合未于摸牌阶段外获得牌，你可以与其各摸两张牌`
                    + (owner === active ? '' : '，然后可以交给其一张牌'),
                options: [
                    { action: 'confirm', label: '发动：与其各摸两张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                endPhaseSkill: true,
                donghe_fuxu_owner: ownerIdx,
                donghe_fuxu_target: targetIdx,
                donghe_fuxu_stage: 'ask',
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【抚恤】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DONGHE_FUXU, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const owner = state.generals[(ctx.donghe_fuxu_owner as number) ?? -1] ?? general
    const target = state.generals[(ctx.donghe_fuxu_target as number) ?? -1]
    const stage = String(ctx.donghe_fuxu_stage ?? 'ask')
    const action = String((data as any)?.action ?? '')
    if (stage === 'give') {
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        if (!owner?.alive || !target?.alive || owner === target) return
        if (ownPickableIds(owner, true).length === 0) return
        pushPickOwnCardAsk(state, owner, {
            skillId: DONGHE_FUXU_GIVE,
            skillName: '抚恤',
            description: `交给【${getGeneralName(target)}】一张牌`,
            count: 1,
            allowEquip: true,
            extraContext: {
                donghe_fuxu_owner: indexOfGeneral(state, owner),
                donghe_fuxu_target: indexOfGeneral(state, target),
            },
        })
        return
    }
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    if (!owner?.alive || !target?.alive) return
    const dTarget = drawForGeneral(state, target, 2)
    target.hand.push(...dTarget)
    const dOwner = drawForGeneral(state, owner, 2)
    owner.hand.push(...dOwner)
    addLog(state, `【${getGeneralName(owner)}】【抚恤】与【${getGeneralName(target)}】各摸两张牌`)
    if (owner === target) return
    if (ownPickableIds(owner, true).length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: DONGHE_FUXU,
            skillName: '抚恤',
            description: `可以交给【${getGeneralName(target)}】一张牌`,
            options: [
                { action: 'confirm', label: '交给其一张牌' },
                { action: 'decline', label: '不交给' },
            ],
            donghe_fuxu_owner: indexOfGeneral(state, owner),
            donghe_fuxu_target: indexOfGeneral(state, target),
            donghe_fuxu_stage: 'give',
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, DONGHE_FUXU_GIVE, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const target = state.generals[(ctx.donghe_fuxu_target as number) ?? -1]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const detached = detachCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    target.hand.push(detached as Card)
    addLog(state, `【${getGeneralName(general)}】【抚恤】交给【${getGeneralName(target)}】${cardFullName(detached as Card)}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 势程普 · 督佐
// ═════════════════════════════════════════════════════════════

const CHENGPU_DUZUO = 'chengpu_shi_duzuo'
const CHENGPU_DUZUO_TARGET = 'chengpu_shi_duzuo_target'

function isFireSlashCard(c: Card | undefined): boolean {
    return !!c && c.name === BasicCardName.FIRE_SLASH
}

function findFireSlashSource(state: GameState): { card: Card; from: 'deck' | 'discard' } | undefined {
    const deckIdx = state.deck.findIndex((c) => isFireSlashCard(c))
    if (deckIdx >= 0) return { card: state.deck.splice(deckIdx, 1)[0], from: 'deck' }
    const discardIdx = state.discard.findIndex((c) => isFireSlashCard(c))
    if (discardIdx >= 0) return { card: state.discard.splice(discardIdx, 1)[0], from: 'discard' }
    return undefined
}

/** 不因此技能获得牌后：询问督佐 */
function maybeChengpuShiDuzuoGain(state: GameState, receiver: GeneralInstance, addedCardIds: string[]): void {
    if (!receiver?.alive || !hasSkill(receiver, CHENGPU_DUZUO)) return
    const ignored = new Set(receiver.chengpuShiDuzuoIgnoreIds ?? [])
    const gained = addedCardIds.filter((id) => !ignored.has(id) && receiver.hand.some((c) => c.id === id))
    if (receiver.chengpuShiDuzuoIgnoreIds?.length) {
        receiver.chengpuShiDuzuoIgnoreIds = receiver.chengpuShiDuzuoIgnoreIds.filter((id) => !addedCardIds.includes(id))
    }
    if (gained.length === 0) return
    if (!state.deck.some(isFireSlashCard) && !state.discard.some(isFireSlashCard)) return
    askSkill(
        state, receiver, CHENGPU_DUZUO, '督佐',
        '你不因此技能获得牌后：可以令一名角色从牌堆或者弃牌堆中获得一张火【杀】',
        { chengpu_shi_duzuo_owner: indexOfGeneral(state, receiver) },
        true,
    )
}

registerCardGainHook((state, receiver, addedCardIds) => {
    maybeChengpuShiDuzuoGain(state, receiver, addedCardIds)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGPU_DUZUO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGPU_DUZUO)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const owner = state.generals[ctx.chengpu_shi_duzuo_owner ?? indexOfGeneral(state, general)]
    if (!owner?.alive || !hasSkill(owner, CHENGPU_DUZUO)) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(
        state, owner, CHENGPU_DUZUO_TARGET, '督佐',
        '令一名角色从牌堆或者弃牌堆中获得一张火【杀】',
        candidates,
        { chengpu_shi_duzuo_owner: indexOfGeneral(state, owner) },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHENGPU_DUZUO_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGPU_DUZUO)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.chengpu_shi_duzuo_owner ?? indexOfGeneral(state, general)]
    const idx = Number((data as Record<string, unknown>).targetIndex)
    const target = state.generals[idx]
    if (!owner?.alive || !target?.alive) return
    const found = findFireSlashSource(state)
    if (!found) {
        addLog(state, `【${getGeneralName(owner)}】【督佐】牌堆与弃牌堆中没有火【杀】`)
        return
    }
    target.hand.push(found.card)
    owner.chengpuShiDuzuoIgnoreIds = [...(owner.chengpuShiDuzuoIgnoreIds ?? []), found.card.id]
    addLog(state, `【${getGeneralName(owner)}】【督佐】令【${getGeneralName(target)}】从${found.from === 'deck' ? '牌堆' : '弃牌堆'}获得${cardFullName(found.card)}`)
}) as ResponseHandler)

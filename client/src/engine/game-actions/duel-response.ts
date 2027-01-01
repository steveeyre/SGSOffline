/**
 * 决斗响应（ATTACK_DUEL）：双方轮流出【杀】，放弃或出完即结算伤害与后续技能。
 *
 * 依赖方向：本文件不 import index；用到的 index 私有结算函数由 index.ts 在模块末尾
 * 通过 initDuelResponse 注入，保持 index → duel-response 单向（依赖方向守卫会检查）。
 */
import { BasicCardName, Card, CardSuit, IntentRespond, GameState, GeneralInstance, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx, type PendingContext } from '../pending-context'
import { anranCardBlocked, currentRound, gezhiBlocksCard, hasSkill, hasWushuangSkill, markZhenyuUsed, pickZhenyuChainTarget, tryResetChain, zhenyuBlockedReason } from './base'
import { wanshaSpAllowsSlash } from './jiaxu-sp-skills'
import { chainGeneral, checkMingzhe, dealDamage } from './damage'
import { noteExpansionCardUsed } from './expansion-cards'
import { maybeAskGuanpingSpLongyinOnPlay } from './guanping-sp-skills'
import { runCardLostHooks, enterDiscardPile } from './card-loss-hooks'
import { takeShengmoCardForResponse } from './shengmo-utils'
import { resolveLonghunPairCards } from './longhun-utils'

/** 决斗响应用到的 index.ts 私有函数 */
export interface DuelResponseDeps {
    applyZhendanRespond: (state: GameState, general: GeneralInstance, cardId: string | undefined, need: BasicCardName) => { error: string } | void
    applyLingshuResponse: (state: GameState, general: GeneralInstance, data: IntentRespond, need: BasicCardName) => { error: string } | void
    applyXuanzhuResponse: (state: GameState, general: GeneralInstance, cardId: string | undefined, label: string) => { error: string } | void
    startXiaofanResponse: (state: GameState, general: GeneralInstance, pending: PendingResponse, kind: 'dodge' | 'slash' | 'peach') => { error: string } | void
    triggerWujingDuelResolved: (state: GameState, userIdx: number, targetIdx: number) => void
    markPlayedBasic: (general: GeneralInstance, card: Card, conversionOutput?: string, state?: GameState) => void
    maybeShize: (state: GameState, user: GeneralInstance | null | undefined) => void
    triggerChongzhen: (state: GameState, owner: GeneralInstance, card: Card, opponentIndex: number) => void
    blockedByQianxi: (general: GeneralInstance, card: Card) => boolean
    isCardUsableAsAttack: (general: GeneralInstance, card: Card) => boolean
    /** 乘变（SP刘备）：决斗结算完毕后的收尾（公开延时拼点 + 赢家摸至体力上限） */
    triggerChengbianDuelResolved: (state: GameState, initiatorIndex: number, targetIndex: number) => void
}

let deps: DuelResponseDeps

/** index.ts 在模块末尾注入依赖；决斗响应只在运行期被调用，晚于注入 */
export function initDuelResponse(d: DuelResponseDeps): void {
    deps = d
}

import { startQinwangDuel } from './lord-more-skills'
export function handleDuelResponse(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond
): { error: string } | void {
    const ctx = pendingCtx<Required<Pick<PendingContext, 'attacksReceived' | 'initiatorGeneralIndex' | 'requiredAttacks'>>>(pending)
    const initiator = state.generals[ctx.initiatorGeneralIndex]
    const targetIdx = pending.targetGeneralIndex
    // 决斗双方：发起者 vs 目标。当前轮到谁出杀，对方就是另一个
    const duelTargetIdx = ctx.duelTargetIndex ?? targetIdx // 决斗被指定的那个人
    const opponentIdx = targetIdx === ctx.initiatorGeneralIndex
        ? duelTargetIdx
        : ctx.initiatorGeneralIndex

    let playedSlash: Card | undefined
    if (data.cardId) {
        const duelCard = targetGeneral.hand.find(c => c.id === data.cardId)
        if (duelCard && anranCardBlocked(state, duelCard)) return { error: '【岸然】：这张牌本回合不能使用' }
        if (duelCard && gezhiBlocksCard(state, targetGeneral, duelCard)) return { error: '【革制】：本回合只能使用指定类别的牌' }
    }
    // 士则（族陈群 / 族陈泰）：任何一方出【杀】响应决斗后都是“使用牌被响应”
    const noteDuelResponded = () => {
        if (initiator?.alive) deps.maybeShize(state, initiator)
    }
    // ── 勤王（界刘谌）：令其他蜀势力角色依次打出一张【杀】
    if (data.action === 'qinwang') {
        if (!hasSkill(targetGeneral, 'liuchen_qinwang')) return { error: '你没有【勤王】' }
        const started = startQinwangDuel(state, targetGeneral, ctx.requiredAttacks, {
            opponentIdx,
            initiatorGeneralIndex: ctx.initiatorGeneralIndex,
            duelTargetIdx,
            duelCardId: ctx.duelCardId,
        })
        if (!started) return { error: '没有能打出【杀】的其他蜀势力角色' }
        state.pendingResponseQueue.shift()
        return
    }    // ── 剩墨（族王明山）：需要使用基本牌时，从本回合弃牌堆取牌，视为使用【杀】
    if (data.action === 'shengmo') {
        const sm = takeShengmoCardForResponse(state, targetGeneral, data.cardId, BasicCardName.ATTACK)
        if ('error' in sm) return sm
        if (!sm.usable) return
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】视为使用【杀】（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        return
    }
    // ── 镇胆①（闪赵云）：非基本手牌当【杀】打出
    if (data.action === 'zhendan') {
        const zdCard = data.cardId ? targetGeneral.hand.find((c) => c.id === data.cardId) : undefined
        const outcome = deps.applyZhendanRespond(state, targetGeneral, data.cardId, BasicCardName.ATTACK)
        if (outcome) return outcome
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】【镇胆】将${zdCard ? cardFullName(zdCard) : '一张牌'}当【杀】打出（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        // 镇胆打出的实体牌也是“回合外打出红色牌”
        if (zdCard) checkMingzhe(state, targetGeneral, zdCard)
        return
    }
    // 玄注（陆凯·阳）：只能在“使用”基本牌时发动；决斗要求“打出”【杀】，不能发动玄注
    if (data.action === 'lukai_xuanzhu') {
        return { error: '【玄注】只能在“使用”基本牌时发动，不能用于打出【杀】' }
    }
    // ── 嚣翻（彭羕）：观看牌堆底，取一张【杀】响应
    if (data.action === 'xiaofan') return deps.startXiaofanResponse(state, targetGeneral, pending, 'slash')
    // ── 卫境（鲁芝）：每轮限一次，视为使用一张【杀】
    if (data.action === 'weijing_slash') {
        if (!hasSkill(targetGeneral, 'luzhi_weijing')) return { error: '你没有此技能' }
        const roundNo = currentRound(state)
        if (targetGeneral.weijingRound !== undefined && targetGeneral.weijingRound === roundNo) {
            return { error: '本轮已发动过【卫境】' }
        }
        targetGeneral.weijingRound = roundNo
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【卫境】，视为打出【杀】（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        return
    }
    // ── 镇御（谋朱然）：横置一名未横置的角色，视为使用一张【杀】
    if (data.action === 'zhenyu_slash') {
        const zyReason = zhenyuBlockedReason(state, targetGeneral)
        if (zyReason) return { error: zyReason }
        const zyChain = pickZhenyuChainTarget(state, targetGeneral)
        if (!zyChain) return { error: '没有未横置的角色' }
        chainGeneral(state, zyChain, '镇御')
        markZhenyuUsed(state, targetGeneral, BasicCardName.ATTACK)
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【镇御】，横置【${getGeneralName(zyChain)}】，视为打出【杀】（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        return
    }
    // ── 娴婉（杨艳）：横置时重置武将牌，视为使用一张【杀】
    if (data.action === 'xianwan_slash') {
        if (!hasSkill(targetGeneral, 'yangyan_xianwan')) return { error: '你没有此技能' }
        if (!targetGeneral.chained) return { error: '【娴婉】需横置时发动' }
        if (!tryResetChain(state, targetGeneral, '娴婉')) {
            return { error: '武将牌未能重置，无法发动【娴婉】' }
        }
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【娴婉】，重置武将牌，视为打出【杀】（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        return
    }
    // ── 领戍（谋淳于琼）：非基本手牌当【杀】打出
    if (data.action === 'lingshu_slash') {
        const lsCard = data.cardId ? targetGeneral.hand.find((c) => c.id === data.cardId) : undefined
        const outcome = deps.applyLingshuResponse(state, targetGeneral, data, BasicCardName.ATTACK)
        if (outcome) return outcome
        // 领戍已在 applyLingshuResponse 里把原牌弃置，下面不能再走「从手牌找 data.cardId」的分支
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】【领戍】将${lsCard ? cardFullName(lsCard) : '一张牌'}当【杀】打出（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        return
    }
    // ── 乘变（SP刘备）：把一张手牌当【杀】打出（双方各有次数上限）
    if (data.action === 'liubei_sp_chengbian_active') {
        if (!ctx.liubei_sp_chengbian_active) return { error: '当前不是【乘变】的决斗' }
        const side = targetIdx === ctx.initiatorGeneralIndex ? 0 : 1
        const caps = ctx.liubei_sp_chengbian_caps ?? [0, 0]
        const uses = ctx.liubei_sp_chengbian_uses ?? [0, 0]
        if ((uses[side] ?? 0) >= (caps[side] ?? 0)) return { error: '【乘变】本次决斗的手牌当【杀】次数已用完' }
        const card = data.cardId ? targetGeneral.hand.find((c) => c.id === data.cardId) : undefined
        if (!card) return { error: '请选择一张手牌当【杀】打出' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(card), 1)
        enterDiscardPile(state, card)
        const nextUses = [...uses]
        nextUses[side] = (nextUses[side] ?? 0) + 1
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】【乘变】将${cardFullName(card)}当【杀】打出（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: 1,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    liubei_sp_chengbian_active: true,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: nextUses,
                },
            })
        }
        // 乘变打出的实体手牌也是“回合外打出红色牌”
        checkMingzhe(state, targetGeneral, card)
        // 龙吟（SP关平）：决斗中打出【杀】也触发
        maybeAskGuanpingSpLongyinOnPlay(state, targetGeneral, card)
        // 断鞅（黄祖）：不因使用失去手牌（决斗中打出的【杀】）
        runCardLostHooks(state, targetGeneral, [card])
        return
    }
    // ── 龙魂（神赵云）：两张♦当火【杀】打出（打出不加伤害，也不触发双黑弃牌；双黑弃牌仅黑色牌） ──
    if (!data.action && !data.cardId && (data.cardIds ?? []).length === 2) {
        if (!hasSkill(targetGeneral, 'zhaoyun_shen_longhun')) return { error: '你没有此技能' }
        const pair = resolveLonghunPairCards(targetGeneral, data.cardIds, CardSuit.DIAMOND)
        if ('error' in pair) return pair
        for (const card of pair.cards) {
            if (!deps.isCardUsableAsAttack(targetGeneral, card) && !wanshaSpAllowsSlash(state, targetGeneral, card)) {
                return { error: '决斗中需要出【杀】' }
            }
            if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
            if (gezhiBlocksCard(state, targetGeneral, card)) return { error: '【革制】：本回合只能使用指定类别的牌' }
            if (deps.blockedByQianxi(targetGeneral, card)) return { error: targetGeneral.caozhenSpSidiBanColor ? '【司敌】：本阶段不能打出此颜色的牌' : '【潜袭】：不能打出该颜色的手牌' }
        }
        for (const card of pair.cards) {
            const idx = targetGeneral.hand.findIndex((c) => c.id === card.id)
            if (idx >= 0) targetGeneral.hand.splice(idx, 1)
            enterDiscardPile(state, card)
        }
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙魂】，将${cardFullName(pair.cards[0])}、${cardFullName(pair.cards[1])}当【杀】打出（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        maybeAskGuanpingSpLongyinOnPlay(state, targetGeneral, pair.cards[0])
        runCardLostHooks(state, targetGeneral, pair.cards)
        for (const card of pair.cards) {
            checkMingzhe(state, targetGeneral, card)
            noteExpansionCardUsed(state, targetGeneral, card, [], undefined, true)
            deps.markPlayedBasic(targetGeneral, card, BasicCardName.ATTACK, state)
        }
        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
        return
    }
    if (data.cardId) {
        const cardIdx = targetGeneral.hand.findIndex((c) => c.id === data.cardId)
        if (cardIdx === -1) return { error: '手牌中没有这张牌' }
        const card = targetGeneral.hand[cardIdx]
        // 完杀（SP贾诩）：红色基本牌均视为【杀】，可以拿来响应决斗
        if (!deps.isCardUsableAsAttack(targetGeneral, card) && !wanshaSpAllowsSlash(state, targetGeneral, card)) {
            return { error: '决斗中需要出【杀】' }
        }
        if (deps.blockedByQianxi(targetGeneral, card)) return { error: targetGeneral.caozhenSpSidiBanColor ? '【司敌】：本阶段不能打出此颜色的牌' : '【潜袭】：不能打出该颜色的手牌' }

        playedSlash = card
        targetGeneral.hand.splice(cardIdx, 1)
        enterDiscardPile(state, card)
        ctx.attacksReceived = (ctx.attacksReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.duelCardId ?? ''
        noteDuelResponded()
        if (card.name === BasicCardName.DODGE && hasSkill(targetGeneral, 'zhaoyun_longdan')) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙胆】，将${cardFullName(card)}当【杀】打出（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        } else {
            addLog(state, `【${getGeneralName(targetGeneral)}】在决斗中出了${cardFullName(card)}（${ctx.attacksReceived}/${ctx.requiredAttacks}）`)
        }
        // 龙吟（SP关平）：决斗中打出【杀】也触发
        maybeAskGuanpingSpLongyinOnPlay(state, targetGeneral, card)
        // 断鞅（黄祖）：不因使用失去手牌（决斗中打出的【杀】）
        runCardLostHooks(state, targetGeneral, [card])

        if (ctx.attacksReceived >= ctx.requiredAttacks) {
            // 完成本轮出杀，切换到对方
            // 计算对方需要出几张杀（吕布无双：若刚出完杀的人有无双，对方需出2杀）
            const opponent = state.generals[opponentIdx]
            const nextRequired = (hasWushuangSkill(targetGeneral)) ? 2 : 1

            // 先移除当前，再推入新的
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.ATTACK_DUEL,
                targetGeneralIndex: opponentIdx,
                context: {
                    initiatorGeneralIndex: ctx.initiatorGeneralIndex,
                    duelTargetIndex: duelTargetIdx,
                    requiredAttacks: nextRequired,
                    attacksReceived: 0,
                    duelCardId: ctx.duelCardId,
                    zhanjueUserIndex: ctx.zhanjueUserIndex,
                    liubei_sp_chengbian_active: ctx.liubei_sp_chengbian_active,
                    liubei_sp_chengbian_ownerIndex: ctx.liubei_sp_chengbian_ownerIndex,
                    liubei_sp_chengbian_caps: ctx.liubei_sp_chengbian_caps,
                    liubei_sp_chengbian_uses: ctx.liubei_sp_chengbian_uses,
                },
            })
        }
    } else {
        // 放弃出杀 → 受到伤害，来源是对方
        const opponent = state.generals[opponentIdx]
        addLog(state, `【${getGeneralName(targetGeneral)}】决斗中放弃，受到伤害`)
        state.pendingResponseQueue.shift()
        const duelDamage = opponent && opponent.luoyiActive ? 2 : 1
        dealDamage(state, opponent || null, targetGeneral, duelDamage, ctx.duelCardId, { fromDuel: true })
        // 椎锋：决斗结束时清理待.prevent 标记（未受伤时也要清）
        if (initiator && initiator.zhuifengDuelCardId === ctx.duelCardId) {
            initiator.zhuifengDuelCardId = undefined
        }
        deps.triggerWujingDuelResolved(state, ctx.initiatorGeneralIndex, duelTargetIdx)
        // 乘变（SP刘备）：决斗结束后公开延时拼点，赢家摸至体力上限
        if (ctx.liubei_sp_chengbian_active) deps.triggerChengbianDuelResolved(state, ctx.initiatorGeneralIndex, duelTargetIdx)

        // 战绝（刘谌）：决斗结算后，使用者与受伤角色各摸一张；
    // 若使用者自己就是受伤者，按“自己一张 + 受伤角色一张”摸两张，并据实计入本阶段摸牌数
        if (ctx.zhanjueUserIndex !== undefined) {
            const zjUser = state.generals[ctx.zhanjueUserIndex]
            if (zjUser) {
                const zjDrawers = [zjUser, targetGeneral]
                let zjOwnDrawn = 0
                for (const g of zjDrawers) {
                    if (!g?.alive) continue
                    const drawn = drawCards(state, 1)
                    g.hand.push(...drawn)
                    if (g === zjUser) zjOwnDrawn += drawn.length
                    addLog(state, `【${getGeneralName(g)}】因【战绝】摸一张牌`)
                }
                if (zjOwnDrawn > 0) {
                    zjUser.zhanjueDrawnThisPhase = (zjUser.zhanjueDrawnThisPhase ?? 0) + zjOwnDrawn
                }
            }
        }
    }
    if (playedSlash) {
        // 明哲（诸葛瑾/诸葛瑾）：决斗中打出红色【杀】也是“回合外打出红色牌”，
        // 补在这里而不是牌离手处，避免询问被后面的 shift/unshift 顶掉
        checkMingzhe(state, targetGeneral, playedSlash)
        noteExpansionCardUsed(state, targetGeneral, playedSlash, [], undefined, true)
        deps.markPlayedBasic(targetGeneral, playedSlash, BasicCardName.ATTACK, state)
        // 冲阵（SP赵云）：以【龙胆】将【闪】当【杀】打出后
        if (playedSlash.name === BasicCardName.DODGE) {
            deps.triggerChongzhen(state, targetGeneral, playedSlash, opponentIdx)
        }
    }
}

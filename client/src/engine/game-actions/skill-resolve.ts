import { enterDiscardPile, flushCardEnterDiscardHooks } from './card-loss-hooks'
/**
 * 技能结算：各武将技能的结算流程、虚拟牌使用与结算细则。
 * 依赖下层模块，不反向引用 index.ts。
 */

import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentUseCard, IntentUseSkill, IntentRespond, CardCategory } from 'sgsoffline-shared'
import { addLog, addFx, cardNameById, getAttackRange, getHandLimit, isSlashLikeCard } from '../game-state'
import { drawCards } from '../deck'
import { cardDisplayName, cardFullName, isSlashName, suitSymbol } from '../card-utils'
import { cardNameLength, cardNameLengthOf } from '../card-name-length'
import { resolveSkillX } from './skill-x'
import { getGeneralName } from '../generals'
import '../position-score'
import { rememberCards } from '../ai-memory'
import '../public-events'
import { randomInt, shuffleInPlace } from '../rng'
import '../skill-limit'
import '../combat-stats'
import '../general-metrics'
import { registerSkillHandler, registerSkillResponse, resolveTargets, SkillHandler, type ResponseHandler } from '../skill-registry'
import { noteSkillUsesReset } from '../rule-reconciler'
import { skillBlockedReason, skillKingdomAllowed } from '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import type { PendingSkillOption } from '../pending-context'
import { cardUseInfoOutsideAction, quoteVirtualUse, borrowSwordPairOk } from '../legal-actions'
import { pindianStart } from './pindian'
import { guardSkill } from './skill-primitives'
import type { MoukuiJingMark } from '../transient-marks'
import '../damage-opts'
import { pushNegateCheck, type DeferredTrickEffect } from '../negate'
import '../rule-hooks'
import '../turn-manager'
import { baozuSkillOf, cardKeepValue, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, discardCardsOf, drinkVirtualWine, equipCardsOf, aliveGeneralIndices, expansionCardUseBlocked, findCardInHandOrEquip, getCentralCards, hasCardInArea, hasCardInHandOrEquip, hasSkill, hasWeimu, indexOfGeneral, isLimitedSkillSpent, kingdomOf, markGoude, recoverHp, seatOrderFrom, triggerXiaoji, tryResetChain, virtualCardRegistry, wineUsableThisTurn, markWineUsed } from './base'
import { askChooseTarget, chainGeneral, dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { triggerQingjian } from './xiahoudun-skills'
import './damage'
import './damage'
import './dying'
import './expansion-cards'
import './duel-response'
import { performSkillJudge } from './judge'
import './dodge-response'
import './auto-execute'
import { handleUseCardImpl } from './card-use'
import { noteExpansionCardUsed } from './expansion-cards'
import { slashTargetsInRange } from './card-play-tail'
import './skill-packs-load'
import '../turn-phase-flow'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { syncJinfanLing } from './xingganning-skills'
import './target-registry'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, drawCardsForGeneral, equipCountOf } from './responses/shared'
import './shefu'
import './responses/slash'
import './responses/support'
import './respond-simple'
import { executeDeferredTrickEffect } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import './respond-batch'
import {
    VIRTUAL_TRICK_NAMES, askGiveCards, flipGeneral, handAndEquipOf,
    maybeLiyanDuliangFailure, noteRejectedAction, putDelayedTrickAs, recastYanghuCard,
    resetSanchenPhase, sameCardColor, yilieNameFree,
} from './respond'
import {
    XUANZHU_YANG_BASICS, XUANZHU_YIN_TRICKS, applyCaorenMouJushouCards, applyJinjinCards,
    applyXuanzhuPlace, executeJinmie, executeQingxi, finishGaoshi,
    finishShandao, gainArmorPoints, lingshuNoDamageThisTurn, ownAttackRange,
    pushWenkanChoice, startZuojun, virtualTrickUsable, xuanzhuBasicUsable,
} from './skill-asks'
import {
    GOUDE_SLASH, discardOneCardOf, drawTwoCount, isZhichiImmune,
    jieluDiscardBaseline, syncCardState,
} from './skill-core'
import {
    dispatchCardUse, distanceTooFarText, handleBasicCard, handleTrickCard,
    isDamageCard, slashQuotaThisTurn, useVirtualSlash, virtualSlashTargetIndices,
} from './card-play'
import {
    jianjiSlashTargets,
} from './skill-hooks'
import { kongchengBlocksTarget } from '../target-predicates'


/** 谋溃（界伏完）在牌上留下的结算标记 */
/**
 * 谋溃（界伏完）：选择摸一 / 弃其一 / 两项都选，并立刻执行可立即结算的部分，
 * 同时在此牌上留下标记，由 settleMoukuiJingCard 在该牌结算完毕后检查是否造成过伤害。
 *
 * 接入点：【杀】（handleBasicCard / handleWushengAttack）、普通锦囊与延时锦囊
 * （handleTrickCard 的 triggerMoukuiJingOnUse）。
 * 调用方（resolveSkillOption）已把本条响应出队，本函数不再 shift。
 */
export function resolveMoukuiJing(
    state: GameState,
    general: GeneralInstance,
    ctx: PendingContext,
    action: string,
): void {
    const name = getGeneralName(general)
    const targetIdx = ctx.fuwan_moukui_jingTargetIndex as number
    const target = state.generals[targetIdx]
    const attackCard = ctx.fuwan_moukui_jingCard as Card | undefined
    if (!attackCard || !target?.alive) return
    const hasCard = target.hand.length > 0 || Object.values(target.equip).some((e) => e != null)
    // 询问与新目标状态之间可能隔着这张牌的结算（如过河拆桥先拆光），
    // 此时“弃其一张牌”已不合法，按摸一张结算而不是放弃（技能是强制的）
    const wantsTargetCard = action === 'moukui_jing_discard' || action === 'moukui_jing_both'
    const mode: MoukuiJingMark['mode'] | undefined =
        action === 'moukui_jing_draw' || (wantsTargetCard && !hasCard) ? 'draw'
            : action === 'moukui_jing_discard' ? 'discard'
                : action === 'moukui_jing_both' ? 'both'
                    : undefined
    if (!mode) {
        addLog(state, `【${name}】放弃发动【谋溃】`)
        return
    }
    const marks = (attackCard.__moukuiJing as MoukuiJingMark[] | undefined) ?? []
    ;attackCard.__moukuiJing = [...marks, { ownerIdx: indexOfGeneral(state, general), targetIdx, mode }]
    const parts: string[] = []
    if (mode === 'draw' || mode === 'both') {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        parts.push(`摸${drawn.length}张牌`)
    }
    if (mode === 'discard' || mode === 'both') {
        parts.push(`弃置【${getGeneralName(target)}】的一张牌`)
        addLog(state, `【${name}】发动【谋溃】，${parts.join('，')}`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: { trickType: 'dismantle', noJudge: true, label: '谋溃', targetIndex: targetIdx },
        })
        return
    }
    addLog(state, `【${name}】发动【谋溃】，${parts.join('，')}`)
}


/** 据守（谋曹仁）：可弃置的牌 = 手牌 + 装备区 */
function caorenMouJushouPool(general: GeneralInstance): string[] {
    const ids = general.hand.map(c => c.id)
    for (const slot of Object.values(EquipSlot)) {
        const card = general.equip[slot]
        if (card) ids.push(card.id)
    }
    return ids
}


/** caoren_mou_jushou 的主动技结算（谋曹仁） */
export function runCaorenMouJushou(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'caoren_mou_jushou')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【据守】只能在出牌阶段发动' }
    }
    if (general.flipped) return { error: '武将牌背面朝上时不能发动【据守】' }
    if (general.skillsUsedThisTurn.includes('caoren_mou_jushou')) {
        return { error: '本回合已使用过此技能' }
    }
    general.skillsUsedThisTurn.push('caoren_mou_jushou')
    flipGeneral(state, general, '据守')
    const presetIds = (data.cardIds ?? []).filter(id => caorenMouJushouPool(general).includes(id))
    if (presetIds.length > 0) {
        applyCaorenMouJushouCards(state, general, presetIds)
        return
    }
    if (caorenMouJushouPool(general).length === 0) {
        addLog(state, `【${getGeneralName(general)}】【据守】没有牌可弃置`)
        return
    }
    askPickCard(state, general, 'caoren_mou_jushou', '据守',
        '弃置至多两张牌并获得等量“护甲”（弃置的装备牌可改为使用）',
        { count: 2, mode: 'discard', extra: { allowEquip: true, minCount: 1 } })
    return
}


/** 矫诏（司马懿-竞·修改二）：视为使用一张基本牌或普通锦囊牌 */
export function resolveJiaozhaoVirtual(
    state: GameState, owner: GeneralInstance, name: string, targetIdx?: number,
): void {
    const selfIdx = indexOfGeneral(state, owner)
    const ownerName = getGeneralName(owner)
    if (name === 'peach') {
        recoverHp(state, owner, 1)
        addLog(state, `【${ownerName}】【矫诏】视为使用【桃】，回复至 ${owner.hp}/${owner.maxHp}`)
        return
    }
    if (name === 'wine') {
        markWineUsed(state, owner)
        addLog(state, `【${ownerName}】【矫诏】视为使用【酒】，本回合下一张【杀】伤害+1`)
        return
    }
    if (name === 'draw_two') {
        const drawn = drawCards(state, drawTwoCount(state, owner))
        owner.hand.push(...drawn)
        addLog(state, `【${ownerName}】【矫诏】视为使用【无中生有】，摸了 ${drawn.length} 张牌`)
        triggerQingjian(state, owner)
        return
    }
    // 杀 / 过河拆桥 / 顺手牵羊 / 决斗：需要选择目标
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => {
            if (!g.alive || i === selfIdx) return false
            if (name === 'attack' || name === 'fire_slash' || name === 'thunder_slash') {
                return getAttackRange(owner, g, state.generals).inRange
            }
            if (name === 'dismantle' || name === 'steal') {
                return g.hand.length > 0 || Object.values(g.equip).some(Boolean)
                    || (name === 'dismantle' && g.judgeZone.length > 0)
            }
            return true
        })
        .map(({ i }) => i)
    if (candidates.length === 0) {
        addLog(state, `【${ownerName}】【矫诏】没有合法目标，视为使用失败`)
        return
    }
    // 声明牌名时已经点好目标：直接结算，不再弹一次选目标
    if (targetIdx !== undefined && candidates.includes(targetIdx)) {
        applyJiaozhaoVirtualTarget(state, owner, name, targetIdx)
        return
    }
    askChooseTarget(state, owner, 'jiaozhao_virtual', '矫诏',
        '选择【矫诏】视为使用的牌的目标', candidates,
        { simayi_jing_jiaozhao_virtualName: name })
}

/** 矫诏（修改二）：把“视为使用的牌”落到指定目标上 */
export function applyJiaozhaoVirtualTarget(
    state: GameState, owner: GeneralInstance, name: string, targetIdx: number,
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    if (name === 'attack' || name === 'fire_slash' || name === 'thunder_slash') {
        useVirtualSlash(state, owner, targetIdx, {
            label: '【矫诏】',
            nature: name === 'fire_slash' ? 'fire' : name === 'thunder_slash' ? 'thunder' : 'normal',
        })
        return
    }
    const trickName = name === 'dismantle' ? TrickCardName.DISMANTLE
        : name === 'steal' ? TrickCardName.STEAL : TrickCardName.DUEL
    const virtualCard: Card = {
        id: `jiaozhao_virtual_${state.log.length}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.TRICK,
        name: trickName,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    addLog(state, `【${getGeneralName(owner)}】【矫诏】视为对【${getGeneralName(target)}】使用${cardDisplayName(virtualCard)}`)
    const outcome = handleTrickCard(state, owner, virtualCard, -1, [target])
    if (outcome && 'error' in outcome) addLog(state, `【矫诏】${outcome.error}`)
}

/** 矫诏（修改零/一）：把已经声明的展示牌当该牌对目标使用 */
export function useJiaozhaoDeclaredCard(
    state: GameState, owner: GeneralInstance, targetIdx: number,
): { error: string } | void {
    if (!owner.jiaozhaoCardId || !owner.jiaozhaoAs) return
    if (!owner.playerId) return { error: '找不到该武将的玩家' }
    return handleUseCard(state, owner.playerId, {
        cardId: owner.jiaozhaoCardId,
        targetIndices: [targetIdx],
    } as IntentUseCard)
}


/**
 * 视为对多个目标使用一张【杀】（覆阵）。
 *
 * 与单目标版共用同一套校验与结算：距离由 `card.noRange` 豁免，目标数上限由
 * `fuzhenTargets` 豁免（见 slashMaxTargets），逐目标的闪 / 防具 / 加伤照旧，
 * `__ljPending` 让 noteSlashTargetResolved 在所有目标结算完后统一收尾。
 */
export function useVirtualSlashMulti(
    state: GameState,
    source: GeneralInstance,
    targetIndices: number[],
    opts: { label?: string; nature?: 'normal' | 'fire' | 'thunder'; onCreated?: (card: Card) => void } = {},
): { error: string } | void {
    const idxs = [...new Set(targetIndices)]
    const targets = idxs
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g && g.alive && g !== source)
    if (targets.length === 0) return { error: '目标无效' }
    const label = opts.label ?? ''
    const vc: Card = {
        id: `virtual_slash_multi_${state.log.length}_${targets.map(t => state.generals.indexOf(t)).join('_')}`,
        // 同 useVirtualSlash：凭空视为使用的【杀】无色
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
        nature: opts.nature ?? 'normal',
        virtual: true,
        noRange: true,
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    opts.onCreated?.(vc)
    const blocked = expansionCardUseBlocked(source, vc)
    if (blocked) {
        addLog(state, `【${getGeneralName(source)}】${label}${blocked}，无法使用【杀】`)
        return { error: blocked }
    }
    const names = targets.map(t => `【${getGeneralName(t)}】`).join('、')
    addLog(state, `【${getGeneralName(source)}】${label}视为对${names}使用一张${opts.nature === 'thunder' ? '雷' : opts.nature === 'fire' ? '火' : ''}【杀】`)
    markGoude(state, source, GOUDE_SLASH)
    source.usedCardTurnSerial = state.turnSerial
    for (const t of targets) t.targetedBySlashDuelTurn = state.turnSerial
    return handleBasicCard(state, source, vc, -1, targets)
}


export function handleUseCard(
    state: GameState,
    playerId: string,
    data: IntentUseCard
): { error: string } | void {
    const activeBefore = state.activeGeneralIndex
    // 锦帆（星甘宁）：用牌前先把已经不在手里（上一次被打出/弃置）的“铃”补牌
    syncJinfanLing(state)
    const result = handleUseCardImpl(state, playerId, data)
    if (!result) syncJinfanLing(state)
    if (result && 'error' in result) noteRejectedAction('use_card', result.error)
    if (!result) {
        const usedCardName = cardNameById(state, data.cardId)
        addFx(state, {
            kind: 'use',
            // 斗地主两名农民共用同一 playerId，按 playerId 反查会永远命中第一个农民；
            // 用牌者就是本次出牌阶段的行动者（activeBefore），按座位记才不会串人。
            actor: activeBefore,
            targets: data.targetIndices,
            cardName: usedCardName,
            // 重铸只弃牌摸牌，不结算牌面：界面据此改播「重铸」语音
            recast: data.extra?.recast === true && usedCardName === TrickCardName.IRON_CHAIN,
        })
    }
    maybeLiyanDuliangFailure(state)
    syncCardState(state, activeBefore)
    if (!result) flushCardEnterDiscardHooks(state)
    return result
}


/** 确认类响应（A）：按「响应类型|skillId」注册 */
/** 确认类响应（B）：按「响应类型|skillId」注册 */
/** 竭缘（灵雎）：摸同色牌 / 弃同色牌修正伤害 / 背水修改技能；攻击半与防御半共用 */
export function handleLingjuJieyuanConfirm(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): void {
    const action = data.action as string | undefined
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const atkSlot = ctx.skillId === 'lingju_jieyuan_atk'
    const name = getGeneralName(general)
    const resume = (delta: number) => {
        const amount = ((ctx.lingju_jieyuan_amount as number) ?? 1) + delta
        if (amount <= 0) return
        dealDamage(state, state.generals[ctx.lingju_jieyuan_attackerIndex as number],
            state.generals[ctx.lingju_jieyuan_targetIndex as number], amount,
            ctx.lingju_jieyuan_cardId as string | undefined,
            { ...(ctx.lingju_jieyuan_resumeOpts ?? {}), skipJieyuan: true })
    }
    if (action === 'beishui') {
        general.jieyuanMode = atkSlot ? 'atk' : 'def'
        addLog(state, `【${name}】【竭缘】背水：删除${atkSlot ? '受到' : '造成'}伤害时的效果，此后数值翻倍`)
        resume(0)
        return
    }
    if (action === 'gain') {
        const want = general.jieyuanMode ? 2 : 1
        const gained: Card[] = []
        for (let i = 0; i < want; i++) {
            const idx = state.deck.findIndex(c => atkSlot
                ? (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
                : (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND))
            if (idx < 0) break
            gained.push(state.deck.splice(idx, 1)[0])
        }
        if (gained.length > 0) {
            general.hand.push(...gained)
            addLog(state, `【${name}】【竭缘】获得牌堆中的${gained.map(c => cardFullName(c)).join('、')}`)
        }
        resume(0)
        return
    }
    if (action === 'discard') {
        const cands = general.hand.filter(c => atkSlot
            ? (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            : (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND))
        if (cands.length === 0) {
            resume(0)
            return
        }
        const delta = general.jieyuanMode ? 2 : 1
        askPickCard(state, general, ctx.skillId as string, '竭缘',
            atkSlot ? `弃置一张黑色手牌，令此伤害+${delta}` : `弃置一张红色手牌，令此伤害-${delta}`,
            { count: 1, mode: 'discard', candidateCardIds: cands.map(c => c.id),
                extra: { ...ctx, lingju_jieyuan_delta: delta } })
        return
    }
    resume(0)
}


// ═════════════════════════════════════════════════════════════
// 主动技注册表处理器（一）
// ═════════════════════════════════════════════════════════════

// ── 立牧（刘焉）：将一张♦牌当【乐不思蜀】置于自己的判定区，并回复1点体力
export function runLiuyanLimu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const cardIds = data.cardIds ?? []

    if (!hasSkill(general, 'liuyan_limu')) return { error: '你没有此技能' }
    if (general.abolishedJudgeZone) return { error: '你的判定区已废除，不能发动【立牧】' }
    if (general.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)) {
        return { error: '你的判定区已有【乐不思蜀】' }
    }
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    const limuFound = findCardInHandOrEquip(general, cardIds[0])
    if (!limuFound) return { error: '找不到该牌' }
    // 文本是「一张♦牌」，非♦牌不能当【乐不思蜀】
    if (limuFound.suit !== CardSuit.DIAMOND) return { error: '【立牧】只能将♦牌当【乐不思蜀】' }
    const limuCard = detachCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in limuCard) return limuCard
    general.limuUsedPhase = true
    general.skillsUsedThisTurn.push('liuyan_limu')
    putDelayedTrickAs(state, general, limuCard, TrickCardName.OVERINDULGENCE,
        `【${name}】发动【立牧】，将${cardFullName(limuCard)}当【乐不思蜀】置于自己的判定区`)
    if (general.hp < general.maxHp) recoverHp(state, general, 1)
    addLog(state, `【${name}】【立牧】回复1点体力（${general.hp}/${general.maxHp}）`)
    return
}


export function runChenlinSongci(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)

    if (!hasSkill(general, 'chenlin_songci')) return { error: '你没有此技能' }
    if (targets.length !== 1) return { error: '请选择一名角色' }
    const target = targets[0]
    const tIdx = indexOfGeneral(state, target)
    // 颂词写的是「令一名角色」，没有「其他」——可以对自己发动（手牌多于体力就自己摸两张）
    const phaseKey = currentPhaseKey(state)
    if (general.songciPhaseKey !== phaseKey) {
        general.songciPhaseKey = phaseKey
        general.songciUsedOptions = []
    }
    const used = general.songciUsedOptions ?? []
    const option = target.hand.length <= target.hp ? 'draw' : 'discard'
    if (used.includes(option)) {
        return { error: option === 'draw' ? '本阶段已发动过【颂词】的摸牌项' : '本阶段已发动过【颂词】的弃牌项' }
    }
    general.songciUsedOptions = [...used, option]
    if (option === 'draw') {
        const n = drawCardsForGeneral(state, target, 2)
        addLog(state, `【${name}】发动【颂词】，【${getGeneralName(target)}】摸${n}张牌`)
    } else {
        const cnt = Math.min(2, target.hand.length)
        addLog(state, `【${name}】发动【颂词】，【${getGeneralName(target)}】须弃置${cnt}张牌`)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: tIdx,
            context: {
                skillId: 'chenlin_songci_discard', skillName: '颂词',
                description: `弃置${cnt}张手牌`, count: cnt, exactCount: true, mode: 'discard',
            },
        })
    }
    return
}


export function runSunshaoBizheng(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    if (!hasSkill(general, 'sunshao_bizheng')) return { error: '你没有此技能' }
    const targets = resolveTargets(state, data)
    if (targets.length !== 1) return { error: '请选择一名角色' }
    if (general.skillsUsedThisTurn.includes('sunshao_bizheng')) {
        return { error: '本阶段已发动过【弼政】' }
    }
    const target = targets[0]
    if (!target?.alive) return { error: '目标无效' }
    const eligible = state.discard.filter(c =>
        c.category === CardCategory.EQUIPMENT
        || (c.category === CardCategory.TRICK && c.trickType === TrickType.INSTANT))
    if (eligible.length < 2) return { error: '弃牌堆中的普通锦囊牌或装备牌不足两张' }
    general.skillsUsedThisTurn.push('sunshao_bizheng')
    const targetIdx = indexOfGeneral(state, target)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'sunshao_bizheng_pick',
            skillName: '弼政',
            description: `从弃牌堆选择两张普通锦囊牌或装备牌交给【${getGeneralName(target)}】`,
            count: 2,
            exactCount: true,
            candidateCardIds: eligible.map(c => c.id),
            sunshao_bizheng_targetIndex: targetIdx,
        },
    })
    addLog(state, `【${name}】发动【弼政】，令【${getGeneralName(target)}】从弃牌堆获得两张普通锦囊牌或装备牌`)
    return
}

export function runLushuJingTamo(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)

    if (!hasSkill(general, 'lusu_jing_tamo')) return { error: '你没有此技能' }
    if (general.usedLimitedSkills.includes('lusu_jing_tamo')) return { error: '此限定技已使用' }
    if (state.generals.filter(g => g.alive).length < 2) return { error: '角色不足，无法换位' }
    general.usedLimitedSkills.push('lusu_jing_tamo')
    addLog(state, `【${name}】发动【榻谟】，失去1点体力并重新排列所有角色的座次`)
    loseHp(state, general, 1)
    if (!general.alive) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'lusu_jing_tamo', skillName: '榻谟',
            description: '选择第一名要换位的角色（统率三军模式中，换位不影响行动顺序）',
            candidateIndices: aliveGeneralIndices(state),
            lusu_jing_tamo_stage: 1,
        },
    })
    return
}


export function runLushuJingDingzhou(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const usedThisTurn = (id: string) => general.skillsUsedThisTurn.includes(id)

    if (!hasSkill(general, 'lusu_jing_dingzhou')) return { error: '你没有此技能' }
    if (usedThisTurn('lusu_jing_dingzhou')) return { error: '本回合已发动过【定州】' }
    if (targets.length !== 1) return { error: '请选择一名场上有牌的其他角色' }
    const dzTarget = targets[0]
    if (dzTarget === general) return { error: '不能选择自己' }
    const dzCount = equipCountOf(dzTarget) + dzTarget.judgeZone.length
    if (dzCount <= 0) return { error: '该角色场上没有牌' }
    if (general.hand.length < dzCount) return { error: `需要交给其${dzCount}张牌` }
    general.skillsUsedThisTurn.push('lusu_jing_dingzhou')
    askGiveCards(state, general, indexOfGeneral(state, dzTarget), 'lusu_jing_dingzhou', '定州',
        `交给其${dzCount}张牌，然后获得其场上的所有牌`, dzCount)
    addLog(state, `【${name}】发动【定州】，须交给【${getGeneralName(dzTarget)}】${dzCount}张牌`)
    return
}


export function runSunchenShiNigu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const usedThisTurn = (id: string) => general.skillsUsedThisTurn.includes(id)

    if (!hasSkill(general, 'sunchen_shi_nigu')) return { error: '你没有此技能' }
    if (usedThisTurn('sunchen_shi_nigu')) return { error: '本回合已发动过【逆固】' }
    if (general.hand.length === 0) return { error: '没有手牌可弃置' }
    general.skillsUsedThisTurn.push('sunchen_shi_nigu')
    askPickCard(state, general, 'sunchen_shi_nigu', '逆固',
        '弃置若干张花色不同的牌（至少一张，花色不能重复）',
        { count: general.hand.length, mode: 'discard', extra: { minCount: 1, mandatory: true } })
    addLog(state, `【${name}】发动【逆固】`)
    return
}


export function runPeixiuJuezhi(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)

    if (!hasSkill(general, 'peixiu_juezhi')) return { error: '你没有此技能' }
    if (general.hand.length < 2) return { error: '至少需要两张牌' }
    askPickCard(state, general, 'peixiu_juezhi', '爵制',
        '弃置至少两张牌（点数之和除以13的余数决定获得的牌）',
        { count: general.hand.length, mode: 'discard', extra: { minCount: 2 } })
    addLog(state, `【${name}】发动【爵制】`)
    return
}


export function runBaoxinTaotao(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const usedThisTurn = (id: string) => general.skillsUsedThisTurn.includes(id)

    if (!hasSkill(general, 'baoxin_taotao')) return { error: '你没有此技能' }
    if (usedThisTurn('baoxin_taotao')) return { error: '本回合已发动过【募讨】' }
    if (targets.length !== 1) return { error: '请选择一名角色' }
    const ttTarget = targets[0]
    // 【杀】按牌名族算（普通杀 / 火杀 / 雷杀 / 冰杀 / 刺杀）。用户 2026-12-09 确认这一步：
    // 火杀、雷杀也是【杀】，不该只认字面 attack（AI 侧已按同一口径挑目标）。
    const slashes = ttTarget.hand.filter(c => isSlashName(String(c.name)))
    if (slashes.length === 0) return { error: '该角色手牌中没有【杀】' }
    general.skillsUsedThisTurn.push('baoxin_taotao')
    ttTarget.hand = ttTarget.hand.filter(c => !isSlashName(String(c.name)))
    const pool = shuffleInPlace([...slashes])
    const alive = state.generals.filter(g => g.alive)
    const startPos = alive.indexOf(ttTarget)
    let last: GeneralInstance | undefined
    for (let i = 0; i < pool.length; i++) {
        const receiver = alive[(startPos + 1 + i) % alive.length]
        receiver.hand.push(pool[i])
        last = receiver
    }
    addLog(state, `【${name}】发动【募讨】，将【${getGeneralName(ttTarget)}】的${pool.length}张【杀】依次随机发给其下家起的每一名角色`)
    if (last) {
        const x = Math.min(2, last.hand.filter(c => isSlashName(String(c.name))).length)
        addLog(state, `【${getGeneralName(ttTarget)}】【募讨】：最后一名角色【${getGeneralName(last)}】手中有${x}张【杀】`)
        if (x > 0) dealDamage(state, ttTarget, last, x)
    }
    return
}


export function runLiuxieMizhao(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const selfIdx = indexOfGeneral(state, general)
    const usedThisTurn = (id: string) => general.skillsUsedThisTurn.includes(id)

    if (!hasSkill(general, 'liuxie_mizhao')) return { error: '你没有此技能' }
    if (usedThisTurn('liuxie_mizhao')) return { error: '本回合已发动过【密诏】' }
    if (general.hand.length === 0) return { error: '至少需要一张手牌' }
    if (targets.length !== 2) return { error: '请依次选择手牌接收者与拼点对象' }
    const receiver = targets[0]
    const opponent = targets[1]
    if (receiver === general || opponent === general || receiver === opponent) {
        return { error: '接收者与拼点对象须为两名不同的其他角色' }
    }
    general.skillsUsedThisTurn.push('liuxie_mizhao')
    const hand = [...general.hand]
    general.hand = []
    receiver.hand.push(...hand)
    addLog(state, `【${name}】发动【密诏】，将所有手牌交给【${getGeneralName(receiver)}】`)
    const started = pindianStart(state, receiver, opponent, 'liuxie_mizhao', '密诏',
        { mizhaoOwnerIndex: selfIdx })
    if (!started) addLog(state, `【密诏】：拼点双方须均有手牌，拼点未能进行`)
    return
}


// ═════════════════════════════════════════════════════════════
// 主动技注册表处理器（二）
// ═════════════════════════════════════════════════════════════

// ── 峻刑（满宠）：弃若干张手牌（至少一张），令一名其他角色弃等量牌并失1血，或翻面摸等量牌
export function runManchongJunxing(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)

    if (!hasSkill(general, 'manchong_junxing')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('manchong_junxing')) return { error: '本回合已使用过此技能' }
    if (general.hand.length === 0) return { error: '你没有可弃置的手牌' }
    const target = targets.find(t => t !== general)
    if (!target) return { error: '请选择一名其他角色' }
    general.skillsUsedThisTurn.push('manchong_junxing')
    addLog(state, `【${name}】发动【峻刑】，令【${getGeneralName(target)}】选择`)
    askPickCard(state, general, 'manchong_junxing', '峻刑', '弃置若干张手牌（至少一张）', {
        count: general.hand.length,
        mode: 'discard',
        extra: { manchong_junxing_targetIndex: state.generals.indexOf(target), minCount: 1, mandatory: true },
    })
    return
}


// ── 抚蛮（马忠）：交给一名其他角色一张手牌，其视为使用【杀】
export function runMazhongFuman(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const cardIds = data.cardIds ?? []

    if (!hasSkill(general, 'mazhong_fuman')) return { error: '你没有此技能' }
    const target = targets.find(t => t !== general)
    if (!target) return { error: '请选择一名其他角色' }
    const targetIdx = state.generals.indexOf(target)
    if ((general.fumanTargetsPhase ?? []).includes(targetIdx)) {
        return { error: '本阶段已对其发动过【抚蛮】' }
    }
    const picked = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!picked) return { error: '请选择一张手牌' }
    general.fumanTargetsPhase = [...(general.fumanTargetsPhase ?? []), targetIdx]
    general.hand.splice(general.hand.indexOf(picked), 1)
    target.hand.push(picked)
    target.mazhong_fuman_cardId = picked.id
    target.fumanTurn = state.turnSerial
    addLog(state, `【${name}】发动【抚蛮】，将${cardFullName(picked)}交给【${getGeneralName(target)}】，此牌视为【杀】`)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== targetIdx)
        .map(({ i }) => i)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'mazhong_fuman_use',
            skillName: '抚蛮',
            description: '将此牌视为【杀】使用，选择目标（可放弃）',
            candidateIndices: candidates,
            mazhong_fuman_cardId: picked.id,
            mazhong_fuman_ownerIndex: state.generals.indexOf(general),
        },
    })
    return
}


// ── 剑合（张华）：重铸至少两张同名牌或装备牌，令一名角色选择重铸或受1点雷电伤害
export function runZhanghuaJianhe(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const cardIds = data.cardIds ?? []

    if (!hasSkill(general, 'zhanghua_jianhe')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    // 文本是「出牌阶段每名角色限一次」：名单按阶段键重置，否则一次发动会永久封锁该角色
    // （殿军/贵相/观微造出的额外出牌阶段也算新的一个阶段）
    const jianhePhase = currentPhaseKey(state)
    if (general.jianhePhaseKey !== jianhePhase) {
        general.jianhePhaseKey = jianhePhase
        general.jianheTargetsPhase = []
    }
    const cards = cardIds
        .map(id => general.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (cards.length < 2) return { error: '请选择至少两张牌' }
    const allEquip = cards.every(c => c.category === CardCategory.EQUIPMENT)
    const sameName = cards.every(c => c.name === cards[0].name)
    if (!allEquip && !sameName) return { error: '须为同名牌或装备牌' }
    const target = targets[0]
    if (!target) return { error: '请选择一名角色' }
    const targetIdx = state.generals.indexOf(target)
    if (targetIdx === state.generals.indexOf(general)) return { error: '不能选择自己' }
    if ((general.jianheTargetsPhase ?? []).includes(targetIdx)) {
        return { error: '本阶段已对其发动过【剑合】' }
    }
    general.jianheTargetsPhase = [...(general.jianheTargetsPhase ?? []), targetIdx]
    for (const c of cards) {
        const removed = removeCardFromHandOrEquip(state, general, c.id)
        if ('error' in removed) return removed
    }
    const drawn = drawForGeneral(state, general, cards.length)
    general.hand.push(...drawn)
    addLog(state, `【${name}】发动【剑合】，重铸${cards.length}张牌，令【${getGeneralName(target)}】选择`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'zhanghua_jianhe_choice',
            skillName: '剑合',
            description: `重铸${cards.length}张此类别的牌，或受到1点雷电伤害`,
            options: [
                { action: 'recast', label: `重铸${cards.length}张牌` },
                { action: 'damage', label: '受到1点雷电伤害' },
            ],
            zhanghua_jianhe_ownerIndex: state.generals.indexOf(general),
            zhanghua_jianhe_category: allEquip ? CardCategory.EQUIPMENT : cards[0].category,
            zhanghua_jianhe_count: cards.length,
        },
    })
    return
}


// ── 自固（势孙綝）：弃一张牌，获得自己或一名有装备的其他角色装备区里的一张牌
export function runSunchenZigu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const cardIds = data.cardIds ?? []

    if (!hasSkill(general, 'sunchen_zigu')) return { error: '你没有此技能' }
    if (general.ziguTurn === state.turnSerial) return { error: '本回合已发动过【自固】' }
    const cost = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!cost) return { error: '请选择一张手牌弃置' }
    const target = targets[0] ?? general
    if (target !== general && !target.alive) return { error: '目标无效' }
    const equipSlot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
        .find(s => target.equip[s])
    if (!equipSlot) return { error: '该角色装备区里没有牌' }
    general.ziguTurn = state.turnSerial
    const removedCost = removeCardFromHandOrEquip(state, general, cost.id)
    if ('error' in removedCost) return removedCost
    const gained = clearEquipSlot(state, target, equipSlot)
    if (!gained) return
    triggerXiaoji(state, target)
    general.hand.push(gained)
    addLog(state, `【${name}】发动【自固】，获得【${getGeneralName(target)}】的${cardFullName(gained)}`)
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${name}】【自固】摸${drawn.length}张牌`)
    return
}


// ── 强峙（郑浑）：弃置你与一名其他角色的共计三张牌
export function runZhenghunQiangzhi(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)

    if (!hasSkill(general, 'zhenghun_qiangzhi')) return { error: '你没有此技能' }
    if (general.qiangzhiTurn === state.turnSerial) return { error: '本回合已发动过【强峙】' }
    const target = targets.find(t => t !== general)
    if (!target) return { error: '请选择一名其他角色' }
    const pool = [
        ...general.hand.map(c => c.id),
        ...equipCardsOf(general).map(c => c.id),
        ...target.hand.map(c => c.id),
        ...equipCardsOf(target).map(c => c.id),
    ]
    if (pool.length < 3) return { error: '你与该角色区域里的牌不足三张' }
    general.qiangzhiTurn = state.turnSerial
    askPickCard(state, general, 'zhenghun_qiangzhi_pick', '强峙',
        `选择弃置你与【${getGeneralName(target)}】的共计三张牌`, {
            count: 3,
            mode: 'qiangzhi',
            candidateCardIds: pool,
            extra: {
                allowEquip: true,
                minCount: 3,
                mandatory: true,
                zhenghun_qiangzhi_targetIndex: indexOfGeneral(state, target),
            },
        })
    return
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhenghun_qiangzhi_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[Number(ctx.zhenghun_qiangzhi_targetIndex ?? -1)]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const ownIds = new Set([...general.hand, ...equipCardsOf(general)].map(c => c.id))
    const otherIds = new Set([...target.hand, ...equipCardsOf(target)].map(c => c.id))
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== 3) return { error: '请选择三张牌' }
    if (!ids.every(id => ownIds.has(id) || otherIds.has(id))) return { error: '只能选择你与该角色区域里的牌' }
    state.pendingResponseQueue.shift()
    let lostSelf = 0
    let lostOther = 0
    for (const id of ids) {
        const owner = ownIds.has(id) ? general : target
        const removed = removeCardFromHandOrEquip(state, owner, id)
        if (removed && typeof removed === 'object' && 'error' in removed) continue
        if (owner === general) lostSelf += 1
        else lostOther += 1
    }
    addLog(state, `【${getGeneralName(general)}】发动【强峙】，弃置自己${lostSelf}张、弃置【${getGeneralName(target)}】${lostOther}张牌`)
    if (lostSelf >= 3) {
        dealDamage(state, general, target, 1)
    } else if (lostOther >= 3) {
        dealDamage(state, target, general, 1)
    }
}) as ResponseHandler)


// ── 移荣（族吴苋）：摸至/弃至手牌上限，然后手牌上限-1/+1
export function runWuxianZuYirong(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'wuxian_zu_yirong')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【移荣】只能在你的出牌阶段发动' }
    }
    if ((general.yirongUsesPhase ?? 0) >= 2) return { error: '本阶段已发动过两次【移荣】' }
    const limit = getHandLimit(general, state.generals)
    const options: { action: string; label: string }[] = []
    if (general.hand.length < limit) {
        options.push({ action: 'draw', label: `摸至${limit}张，然后手牌上限-1` })
    } else if (general.hand.length > limit) {
        options.push({ action: 'discard', label: `弃至${limit}张，然后手牌上限+1` })
    } else {
        options.push({ action: 'draw', label: '手牌上限-1' })
        options.push({ action: 'discard', label: '手牌上限+1' })
    }
    general.yirongUsesPhase = (general.yirongUsesPhase ?? 0) + 1
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'wuxian_zu_yirong_choice',
            skillName: '移荣',
            description: '选择一项',
            options,
            wuxian_zu_yirong_limit: limit,
        },
    })
    return
}


// ── 威抚（牵招）：弃一张牌并判定，本回合下一张同类别牌无距离限制且可多指定一个目标
export function runQianzhaoWeifu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const cardIds = data.cardIds ?? []

    if (!hasSkill(general, 'qianzhao_weifu')) return { error: '你没有此技能' }
    if (general.hand.length === 0) return { error: '需要弃置一张牌' }
    const weifuCost = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!weifuCost) return { error: '请选择一张手牌' }
    const weifuCostCategory = weifuCost.category
    const weifuRemoved = removeCardFromHandOrEquip(state, general, weifuCost.id)
    if ('error' in weifuRemoved) return weifuRemoved
    addLog(state, `【${name}】发动【威抚】，弃置${cardFullName(weifuCost)}并判定`)
    performSkillJudge(state, general, 'weifu', '威抚', { weifuCostCategory })
    return
}


/** 乱斗版技能响应：技能响应处理器，键为 `响应类型|skillId` */
// 新增武将：田畴（善刀）/ 高览（峻攻·等力）/ 崔琰（雅俊·尊嫡）/ 张翼（执义）
// 主动技已全部注册到 skill-registry，本段只放处理器与响应逻辑

/** 善刀：只有手牌/装备区的牌属于该角色，判定区的牌不能作为目标 */
function hasHandOrEquipCard(general: GeneralInstance): boolean {
    return general.hand.length > 0 || Object.values(general.equip).some(Boolean)
}


/** 善刀：逐个目标询问取牌（手牌 / 装备区各选一张） */
export function pushShandaoPick(
    state: GameState,
    general: GeneralInstance,
    picks: number[],
    queue: number[],
    stolen: Card[],
): void {
    const target = state.generals[queue[0]]
    if (!target?.alive || !hasHandOrEquipCard(target)) {
        // 目标状态变化（理论上不会发生）：跳过并继续下一个
        const rest = queue.slice(1)
        if (rest.length > 0) pushShandaoPick(state, general, picks, rest, stolen)
        else finishShandao(state, general, picks, stolen)
        return
    }
    const options: { action: string; label: string }[] = []
    for (const slot of Object.values(EquipSlot)) {
        const eq = target.equip[slot]
        if (eq) options.push({ action: `equip:${eq.id}`, label: `取装备区的${cardFullName(eq)}` })
    }
    if (target.hand.length > 0) options.push({ action: 'hand', label: '取一张手牌（随机）' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'tianchou_shandao_pick',
            skillName: '善刀',
            description: `将【${getGeneralName(target)}】的一张牌置于牌堆顶`,
            options,
            tianchou_shandao_pick_picks: picks,
            tianchou_shandao_pick_queue: queue,
            tianchou_shandao_pick_stolen: stolen,
        },
    })
}


/** 玄注当前形态是否有「可以视为使用」的牌（引擎校验、界面提示与 AI 报价共用） */
export function lukaiXuanzhuUsable(state: GameState, general: GeneralInstance): boolean {
    return general.xuanzhuYang !== false
        ? XUANZHU_YANG_BASICS.some(n => xuanzhuBasicUsable(state, general, n))
        : XUANZHU_YIN_TRICKS.some(n => virtualTrickUsable(state, general, n, true))
}


// ── 玄注（陆凯）：转换技，每回合限一次，将一张牌置于武将牌上，
//    阳：视为使用一张基本牌；阴：视为使用一张单目标普通锦囊
export function runLukaiXuanzhu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'lukai_xuanzhu')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '【玄注】只能在出牌阶段发动' }
    if (general.xuanzhuTurn !== undefined && general.xuanzhuTurn === state.turnSerial) {
        return { error: '本回合已发动过【玄注】' }
    }
    const yang = general.xuanzhuYang !== false
    if (!lukaiXuanzhuUsable(state, general)) {
        return { error: `【玄注】（${yang ? '阳' : '阴'}）没有可以视为使用的牌` }
    }
    const ownIds = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (ownIds.length === 0) return { error: '【玄注】需要先将一张牌置于武将牌上' }
    general.xuanzhuTurn = state.turnSerial
    general.skillsUsedThisTurn.push('lukai_xuanzhu')
    // 界面激活时已经选好了牌：直接结算，避免再问一次
    const pickedId = (data.cardIds ?? [])[0]
    if (pickedId && ownIds.includes(pickedId)) {
        const placed = applyXuanzhuPlace(state, general, pickedId)
        if (placed) return placed
        return
    }
    askPickCard(state, general, 'lukai_xuanzhu_place', '玄注',
        '将一张牌置于武将牌上（装备牌会移去所有“玄注”牌并摸等量的牌）',
        { count: 1, mode: 'discard', candidateCardIds: ownIds })
}


export function runXizhengWenkan(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'xizheng_wenkan')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '【文灿】只能在出牌阶段发动' }
    if (general.wenkanUsedPhase) return { error: '本阶段已发动过【文灿】' }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '【文灿】没有可以选择的角色' }
    // 界面激活时已经选好了角色：直接结算，避免再问一次
    const pickedFromUi = (data.targetIndices ?? [])
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive && g !== general)
    if (pickedFromUi.length > 0) {
        const started = startWenkanChoices(state, general, pickedFromUi)
        if (started) return started
        return
    }
    general.wenkanUsedPhase = true
    general.skillsUsedThisTurn.push('xizheng_wenkan')
    askChooseTarget(state, general, 'xizheng_wenkan_targets', '文灿',
        '选择至多两名体力值不同的其他角色', candidates,
        { multi: true, maxPicks: 2, minPicks: 1 })
}


/** 文灿：校验选定的角色后开始逐个询问 */
function startWenkanChoices(
    state: GameState,
    general: GeneralInstance,
    picked: GeneralInstance[],
): { error: string } | void {
    if (picked.length === 0) return { error: '请选择至少一名其他角色' }
    if (picked.length > 2) return { error: '最多选择两名角色' }
    if (new Set(picked.map(g => g.hp)).size !== picked.length) {
        return { error: '选择的角色体力值必须不同' }
    }
    general.wenkanUsedPhase = true
    general.skillsUsedThisTurn.push('xizheng_wenkan')
    addLog(state, `【${getGeneralName(general)}】发动【文灿】，选择${picked.map(g => `【${getGeneralName(g)}】`).join('')}`)
    const queue = seatOrderFrom(state, general, picked).map(g => indexOfGeneral(state, g))
    pushWenkanChoice(state, general, queue, 0)
}


// ── 善刀（田畴）：各取一张牌置顶，视为对这些角色使用【五谷丰登】，
//    再视为对其余存活角色（不含自己）使用【万箭齐发】
export function runTianchouShandao(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'tianchou_shandao')) return { error: '你没有此技能' }
    if (general.shandaoUsedPhase) return { error: '本阶段已发动过【善刀】' }
    const picks: GeneralInstance[] = []
    for (const idx of [...new Set(data.targetIndices ?? [])]) {
        const g = state.generals[idx]
        if (!g?.alive || picks.includes(g)) continue
        // 判定区的牌不属于该角色，不能作为善刀的目标
        if (!hasHandOrEquipCard(g)) continue
        picks.push(g)
    }
    if (picks.length === 0) return { error: '请选择至少一名手牌或装备区有牌的角色' }
    general.shandaoUsedPhase = true
    general.skillsUsedThisTurn.push('tianchou_shandao')
    // 逐目标选牌；五谷丰登的选牌顺序以田畴为起点按座次
    const ordered = seatOrderFrom(state, general, picks).map(g => indexOfGeneral(state, g))
    pushShandaoPick(state, general, ordered, ordered, [])
    return
}


// ── 峻攻（高览）：弃置 X 张牌或失去 X 点体力，视为使用一张无距离次数限制的【杀】
export function runGaolanJungong(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const jgBlocked = skillBlockedReason(general, 'gaolan_jungong', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
    })
    if (jgBlocked) return { error: jgBlocked }
    // 没有合法的【杀】目标时不发动，避免先付代价、再选不到目标
    if (virtualSlashTargetIndices(state, general).length === 0) {
        return { error: '【峻攻】没有可以作为【杀】目标的角色' }
    }
    const x = (general.jungongCount ?? 0) + 1
    const ownCards = general.hand.length + Object.values(general.equip).filter(Boolean).length
    const canDiscard = ownCards >= x
    const canLoseHp = general.hp > x
    if (!canDiscard && !canLoseHp) {
        return { error: `【峻攻】需要弃置${x}张牌或失去${x}点体力，你无法支付` }
    }
    const options = [
        ...(canDiscard ? [{ action: 'discard', label: `弃置${x}张牌` }] : []),
        ...(canLoseHp ? [{ action: 'loseHp', label: `失去${x}点体力` }] : []),
    ]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'gaolan_jungong',
            skillName: '峻攻',
            description: `支付代价：弃置${x}张牌或失去${x}点体力，视为使用一张无距离次数限制的【杀】`,
            options,
            gaolan_jungong_cost: x,
        },
    })
    return
}


// ── 尊嫡（崔琰）：弃一张手牌并选择一名角色，判定黑其摸三张 / 红其可移动场上一张牌
export function runCuiyanZundi(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)

    if (!hasSkill(general, 'cuiyan_zundi')) return { error: '你没有此技能' }
    if (general.zundiUsedPhase) return { error: '本阶段已发动过【尊嫡】' }
    if (general.hand.length === 0) return { error: '需要弃置一张手牌' }
    const target = targets[0] ?? general
    const costId = (data.cardIds ?? []).find(id => general.hand.some(c => c.id === id))
    if (!costId) return { error: '需要弃置一张手牌' }
    const removed = removeCardFromHandOrEquip(state, general, costId)
    if ('error' in removed) return removed
    general.zundiUsedPhase = true
    general.skillsUsedThisTurn.push('cuiyan_zundi')
    addLog(state, `【${name}】发动【尊嫡】，弃置${cardFullName(removed)}并选择【${getGeneralName(target)}】`)
    performSkillJudge(state, general, 'zundi', '尊嫡', {
        zundiTargetIndex: indexOfGeneral(state, target),
    })
    return
}


/** 整兵（闪张辽）：群势力技，出牌阶段限三次，重铸一张牌并按牌名获得对应效果。 */
export function runZhangliaoShanZhengbing(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!skillKingdomAllowed(general, 'zhangliao_shan_zhengbing')) return { error: '【整兵】需群势力' }
    if ((general.zhengbinCount ?? 0) >= 3) return { error: '本阶段【整兵】已发动三次' }
    const id = (data.cardIds ?? []).find(cid => general.hand.some(c => c.id === cid))
    if (!id) return { error: '需要重铸一张手牌' }
    const removed = removeCardFromHandOrEquip(state, general, id)
    if ('error' in removed) return removed
    // 重铸：移除函数已把这张牌放进弃牌堆，重复 push 会让牌堆里出现重牌
    general.zhengbinCount = (general.zhengbinCount ?? 0) + 1
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    const options = general.zhengbinOptions ?? (general.zhengbinOptions = [])
    if (isSlashLikeCard(removed)) {
        general.zhengbinHandLimit = (general.zhengbinHandLimit ?? 0) + 2
        if (!options.includes('sha')) options.push('sha')
        addLog(state, `【${getGeneralName(general)}】【整兵】重铸${cardFullName(removed)}，本回合手牌上限+2`)
    } else if (removed.name === BasicCardName.DODGE) {
        const extra = drawForGeneral(state, general, 1)
        general.hand.push(...extra)
        if (!options.includes('dodge')) options.push('dodge')
        addLog(state, `【${getGeneralName(general)}】【整兵】重铸${cardFullName(removed)}，摸${drawn.length + extra.length}张牌`)
    } else if (removed.name === BasicCardName.PEACH || removed.name === BasicCardName.WINE) {
        // 桃 / 酒：立即结算（用户口径），不再拖到回合结束的额外出牌阶段
        if (removed.name === BasicCardName.PEACH) {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【整兵】重铸${cardFullName(removed)}，视为使用【桃】回复1点体力`)
        } else {
            markWineUsed(state, general)
            addLog(state, `【${getGeneralName(general)}】【整兵】重铸${cardFullName(removed)}，视为使用【酒】`)
        }
        if (!options.includes('peach_jiu')) options.push('peach_jiu')
    } else {
        addLog(state, `【${getGeneralName(general)}】【整兵】重铸${cardFullName(removed)}`)
    }
    if (options.length >= 3 && general.kingdomOverride !== 'wei') {
        general.kingdomOverride = 'wei'
        addLog(state, `【${getGeneralName(general)}】【整兵】已触发所有选项，势力变更为魏`)
    }
}


/** 先著（闪张郃）：魏势力技，出牌阶段每个类型限一次，弃一张非伤害牌视为使用不计入次数限制的【杀】 */
export function runZhangheShanXianzhu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!skillKingdomAllowed(general, 'zhanghe_shan_xianzhu')) return { error: '【先著】需魏势力' }
    const cardId = (data.cardIds ?? [])[0]
    if (!cardId) return { error: '请选择一张非伤害牌' }
    const card = findCardInHandOrEquip(general, cardId)
    if (!card) return { error: '找不到选择的牌' }
    if (isDamageCard(card)) return { error: '【先著】只能弃置非伤害牌' }
    const usedCategories = general.xianzhuCategories ?? (general.xianzhuCategories = [])
    if (usedCategories.includes(card.category)) return { error: '本阶段已发动过此类型的【先著】' }
    const targets = resolveTargets(state, data)
    const target = targets[0]
    if (!target) return { error: '请选择一名目标角色' }
    const removed = removeCardFromHandOrEquip(state, general, cardId)
    if ('error' in removed) return removed
    usedCategories.push(card.category)
    general.xianzhuDiscardCardId = removed.id
    general.xianzhuSlashId = undefined
    addLog(state, `【${getGeneralName(general)}】发动【先著】，弃置${cardFullName(removed)}，视为使用一张不计入次数限制的【杀】`)
    const used = useVirtualSlash(state, general, state.generals.indexOf(target), {
        noLimit: true,
        label: '【先著】',
        onCreated: (vc) => { general.xianzhuSlashId = vc.id },
    })
    if (used && 'error' in used) {
        // 视为使用失败：本次弃置的牌不再可用
        general.xianzhuDiscardCardId = undefined
        return used
    }
}


/** 透髓（成济）：将任意张牌置于牌堆底，视为使用一张需等量张【闪】抵消的【杀】 */
export function runChengjiTousui(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length === 0) return { error: '请选择至少一张牌' }
    for (const id of ids) {
        if (!findCardInHandOrEquip(general, id)) return { error: '找不到选择的牌' }
    }
    const target = resolveTargets(state, data)[0]
    if (!target) return { error: '请选择一名目标角色' }
    if (target === general) return { error: '不能对自己使用【杀】' }
    if (!target.alive) return { error: '目标已阵亡' }
    if (kongchengBlocksTarget(target)) {
        return { error: `【${getGeneralName(target)}】发动【空城】，不能被【杀】指定` }
    }
    if (isZhichiImmune(state, target)) return { error: '【智迟】：【杀】对其无效' }
    if (!getAttackRange(general, target, state.generals).inRange) {
        return { error: distanceTooFarText(getGeneralName(target), getAttackRange(general, target, state.generals)) }
    }
    if (state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)) {
        return { error: `每回合最多使用 ${slashQuotaThisTurn(state, general)} 张【杀】` }
    }
    const moved: Card[] = []
    for (const id of ids) {
        const removed = detachCardFromHandOrEquip(state, general, id)
        if ('error' in removed) {
            if (moved.length > 0) general.hand.push(...moved)
            return removed
        }
        moved.push(removed)
    }
    state.deck.push(...moved)
    addLog(state, `【${getGeneralName(general)}】【透髓】将${moved.map(c => cardFullName(c)).join('、')}置于牌堆底，视为使用一张需要${moved.length}张【闪】才能抵消的【杀】`)
    if (moved.length > 0) {
        addLog(state, `【${getGeneralName(target)}】需使用${moved.length}张【闪】才能抵消此【杀】`)
    }
    const used = useVirtualSlash(state, general, state.generals.indexOf(target), {
        label: '【透髓】',
        requiredDodges: moved.length,
    })
    if (used && 'error' in used) {
        // 视为使用失败：牌已在牌堆底，按规则不再取回
        return used
    }
}


/** 选备（杨艳）：选一名其他角色区域内的一张牌，令其将此牌当无距离限制的【杀】对杨艳使用 */
export function runYangyanXuanbei(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    const phaseKey = currentPhaseKey(state)
    if (general.xuanbeiPhaseKey === phaseKey) return { error: '本阶段已发动过【选备】' }
    const target = resolveTargets(state, data)[0]
    if (!target) return { error: '请选择一名其他角色' }
    if (target === general) return { error: '不能选择自己' }
    if (!target.alive) return { error: '目标已阵亡' }
    const hasCard = target.hand.length > 0
        || Object.values(target.equip).some(Boolean)
        || target.judgeZone.length > 0
    if (!hasCard) return { error: '目标区域内没有牌' }
    general.xuanbeiPhaseKey = phaseKey
    general.xuanbeiSlashId = undefined
    general.xuanbeiDamaged = undefined
    state.pendingResponseQueue.push({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'yangyan_xuanbei',
            trickType: 'xuanbei',
            label: '选备',
            targetIndex: state.generals.indexOf(target),
            yangyan_xuanbei_targetIndex: state.generals.indexOf(target),
        },
    })
}


/** 选备选牌完成：取走所选牌并令其当【杀】对杨艳使用 */
/** 娴婉（杨艳）：横置时重置，视为使用【杀】 */
export function runYangyanXianwan(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!general.chained) return { error: '【娴婉】需横置时发动' }
    const target = resolveTargets(state, data)[0]
    if (!target) return { error: '请选择一名目标角色' }
    if (target === general) return { error: '不能对自己使用【杀】' }
    if (!target.alive) return { error: '目标已阵亡' }
    if (kongchengBlocksTarget(target)) {
        return { error: `【${getGeneralName(target)}】发动【空城】，不能被【杀】指定` }
    }
    if (!getAttackRange(general, target, state.generals).inRange) {
        return { error: distanceTooFarText(getGeneralName(target), getAttackRange(general, target, state.generals)) }
    }
    if (state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)) {
        return { error: `每回合最多使用 ${slashQuotaThisTurn(state, general)} 张【杀】` }
    }
    if (!tryResetChain(state, general, '娴婉')) {
        return { error: '武将牌未能重置，无法发动【娴婉】' }
    }
    addLog(state, `【${getGeneralName(general)}】【娴婉】重置武将牌，视为使用一张【杀】`)
    const used = useVirtualSlash(state, general, state.generals.indexOf(target), { label: '【娴婉】' })
    if (used && 'error' in used) return used
}


/** 义烈（周处）：出牌阶段主动使用——选两张同色手牌，再选当作哪张基本牌 */
export function runZhouchuYilie(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'zhouchu_yilie')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【义烈】只能在出牌阶段使用' }
    }
    const ids = data.cardIds ?? []
    if (ids.length !== 2) return { error: '请选择两张颜色相同的手牌' }
    const cards = ids.map(id => general.hand.find(c => c.id === id))
    if (cards.some(c => !c)) return { error: '手牌中没有该牌' }
    if (!sameCardColor(cards[0]!, cards[1]!)) return { error: '须选择颜色相同的两张手牌' }

    const options: { action: string; label: string }[] = []
    if (yilieNameFree(state, general, 'sha')
        && state.generals.some(g => g.alive && g !== general
            && getAttackRange(general, g, state.generals).inRange)) {
        options.push({ action: 'sha', label: '当【杀】使用' })
    }
    if (yilieNameFree(state, general, 'peach') && general.hp < general.maxHp) {
        options.push({ action: 'peach', label: '当【桃】使用' })
    }
    if (yilieNameFree(state, general, 'wine') && wineUsableThisTurn(state, general)) {
        options.push({ action: 'wine', label: '当【酒】使用' })
    }
    if (options.length === 0) return { error: '本轮已用【义烈】使用过这些基本牌' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhouchu_yilie_pick',
            skillName: '义烈',
            description: '选择将这两张牌当作哪张基本牌使用',
            options,
            zhouchu_yilie_cardIds: ids,
            zhouchu_yilie_targetIndices: data.targetIndices ?? [],
        },
    })
}


/** 崇信（羊祜）：出牌阶段限一次，令一名有手牌的其他角色与你各重铸一张牌 */
export function runYanghuChongxin(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'yanghu_chongxin')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【崇信】只能在出牌阶段发动' }
    }
    if (general.chongxinPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【崇信】' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target || !target.alive || target === general) {
        return { error: '请选择一名有手牌的其他角色' }
    }
    if (target.hand.length === 0) return { error: '该角色没有手牌' }
    const pickId = (data.cardIds ?? [])[0]
        ?? [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]?.id
    if (!pickId) return { error: '你没有可以重铸的牌' }
    if (!general.hand.some((c) => c.id === pickId)) return { error: '手牌中没有此牌' }
    general.chongxinPhaseKey = currentPhaseKey(state)
    if (!recastYanghuCard(state, general, pickId)) return { error: '重铸失败' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'yanghu_chongxin_recast',
            skillName: '崇信',
            count: 1,
            mode: 'recast',
            // 必须声明候选：`applySkillUseInputs` 会拿「发动时已点好的输入」直接作答，
            // 缺少候选集时它无从校验，会把发动者自己的那张牌（已进弃牌堆）当成目标的牌交上来。
            candidateCardIds: target.hand.map((c) => c.id),
            description: '【崇信】：重铸一张牌',
        },
    })
}


// ─────────────────────────────────────────────────────────────
// 势田丰：刚鲠 / 死谏
// ─────────────────────────────────────────────────────────────

/** 刚鲠：出牌阶段限一次，将至少两张手牌交给一名其他角色 */
export function runTianfengGanggeng(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'tianfeng_shi_ganggeng')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【刚鲠】只能在你的出牌阶段发动' }
    }
    if (general.ganggengPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【刚鲠】' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target || !target.alive || target === general) return { error: '请选择一名其他存活角色' }
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length < 2) return { error: '请选择至少两张手牌' }
    const cards: Card[] = []
    for (const id of ids) {
        const ci = general.hand.findIndex(c => c.id === id)
        if (ci < 0) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(ci, 1)[0])
    }
    general.ganggengPhaseKey = currentPhaseKey(state)
    target.hand.push(...cards)
    general.ganggengTargetIndex = targetIdx
    general.ganggengTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】发动【刚鲠】，将${cards.length}张手牌交给【${getGeneralName(target)}】`)
}


/** 三陈：出牌阶段限一次（成功后本阶段上限+1），令一名角色摸三张并弃置三张 */
export function runDuyuSanchen(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'duyu_sanchen')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【三陈】只能在你的出牌阶段发动' }
    }
    resetSanchenPhase(state, general)
    const limit = 1 + (general.sanchenBonus ?? 0)
    if ((general.sanchenUsed ?? 0) >= limit) return { error: '本阶段【三陈】发动次数已达上限' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target || !target.alive) return { error: '请选择一名存活角色' }
    if ((general.sanchenForbidden ?? []).includes(targetIdx)) return { error: '本阶段不能再选择该角色' }
    const selfIdx = state.generals.indexOf(general)
    general.sanchenUsed = (general.sanchenUsed ?? 0) + 1
    general.sanchenTotal = (general.sanchenTotal ?? 0) + 1
    const drawn = drawForGeneral(state, target, 3)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【三陈】，令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'duyu_sanchen_discard',
            skillName: '三陈',
            count: 3,
            mode: 'discard',
            // 文本是「弃置三张牌」：手牌与装备区都能弃
            description: '弃置三张牌（手牌或装备区）',
            candidateCardIds: handAndEquipOf(target).map(c => c.id),
            allowEquip: true,
            duyu_sanchen_ownerIndex: selfIdx,
        },
    })
}


/** 破竹：出牌阶段，弃一张手牌并展示一名其他角色的一张手牌，花色不同则造成1点伤害 */
export function runDuyuPozhou(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'duyu_pozhou')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【破竹】只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    if (general.pozhouDisabledTurn === turn) return { error: '本回合【破竹】已失效' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target || !target.alive || target === general) return { error: '请选择一名其他存活角色' }
    if (target.hand.length === 0) return { error: '该角色没有手牌' }
    const cardId = (data.cardIds ?? [])[0]
    const ownCard = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!ownCard) return { error: '请弃置一张手牌' }
    const removed = removeCardFromHandOrEquip(state, general, ownCard.id)
    if ('error' in removed) return removed
    const reveal = target.hand[randomInt(target.hand.length)]
    rememberCards(state, targetIdx, [reveal], '破竹')
    addLog(state, `【${getGeneralName(general)}】发动【破竹】，弃置${cardFullName(ownCard)}，展示【${getGeneralName(target)}】的${cardFullName(reveal)}`)
    if (ownCard.suit !== reveal.suit) {
        const hpBefore = target.hp
        dealDamage(state, general, target, 1)
        if (!target.alive || target.hp < hpBefore) return
        general.pozhouDisabledTurn = turn
        addLog(state, `【${getGeneralName(general)}】未对【${getGeneralName(target)}】造成伤害，本回合【破竹】失效`)
        return
    }
    general.pozhouDisabledTurn = turn
    addLog(state, `【${getGeneralName(general)}】展示的花色与弃置牌相同，本回合【破竹】失效`)
}


export function resolveMingdian(state: GameState, owner: GeneralInstance, cardIds: string[]): { error: string } | void {
    const round = currentRound(state)
    if (owner.mingdianRound !== round) {
        owner.mingdianRound = round
        owner.mingdianNames = []
    }
    const picked: Card[] = []
    for (const id of cardIds) {
        const card = owner.hand.find(c => c.id === id)
        if (!card) return { error: '选择的牌不在手牌中' }
        if (card.category !== CardCategory.BASIC) return { error: '只能重铸基本牌' }
        if ((owner.mingdianNames ?? []).includes(String(card.name))) {
            return { error: `【${cardFullName(card)}】本轮已重铸过` }
        }
        if (picked.some(c => c.name === card.name)) return { error: '同名基本牌每轮只能重铸一张' }
        picked.push(card)
    }
    if (picked.length === 0) return { error: '请选择要重铸的基本牌' }
    for (const card of picked) {
        const idx = owner.hand.indexOf(card)
        if (idx >= 0) owner.hand.splice(idx, 1)
        enterDiscardPile(state, card)
    }
    owner.mingdianNames = [...(owner.mingdianNames ?? []), ...picked.map(c => String(c.name))]
    const mingdianLog = `【${getGeneralName(owner)}】发动【明典】，重铸${picked.map(c => cardFullName(c)).join('、')}，摸{n}张牌`
    const mingdianTail = () => {
        const usedNames = owner.usedCardNamesThisTurn ?? []
        if (picked.some(c => usedNames.includes(String(c.name)))) {
            const handNames = new Set(owner.hand.map(c => String(c.name)))
            const gainIdx = state.deck.findIndex(c => c.category === CardCategory.BASIC && !handNames.has(String(c.name)))
            if (gainIdx >= 0) {
                const gained = state.deck.splice(gainIdx, 1)[0]
                owner.hand.push(gained)
                addLog(state, `【明典】重铸了本回合使用过的牌名，获得${cardFullName(gained)}`)
            } else {
                addLog(state, '【明典】牌堆中没有手牌未拥有牌名的基本牌')
            }
        }
    }
    if (drawAfterLoss(state, owner, picked.length, { mode: 'general', log: mingdianLog, after: mingdianTail })) return
    const drawn = drawForGeneral(state, owner, picked.length)
    owner.hand.push(...drawn)
    addLog(state, mingdianLog.replace('{n}', String(drawn.length)))
    mingdianTail()
}


// ── 奋剑（族陈泰）──

export function handleFenjian(state: GameState, owner: GeneralInstance, data: IntentUseSkill): { error: string } | void {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== state.generals.indexOf(owner)) {
        return { error: '【奋剑】只能在出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (owner.fenjianPhaseKey !== phaseKey) {
        owner.fenjianPhaseKey = phaseKey
        owner.fenjianUsed = []
        owner.fenjianLastTarget = undefined
    }
    const targetIdx = data.targetIndices?.[0]
    if (targetIdx === undefined) return { error: '请选择1名目标' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === owner) return { error: '目标无效' }
    const mine = ownAttackRange(state, owner)
    const theirs = ownAttackRange(state, target)
    const used = owner.fenjianUsed ?? []
    const options: { action: string; label: string }[] = []
    if (theirs < mine && !used.includes('lt')) {
        options.push({ action: 'lt', label: `攻击范围小于你（${theirs} < ${mine}）` })
    }
    if (theirs === mine && !used.includes('eq')) {
        options.push({ action: 'eq', label: `攻击范围等于你（${theirs} = ${mine}）` })
    }
    if (theirs > mine && !used.includes('gt')) {
        options.push({ action: 'gt', label: `攻击范围大于你（${theirs} > ${mine}）` })
    }
    if (options.length === 0) return { error: '该角色的攻击范围比较项本阶段已使用过' }
    const changedTarget = owner.fenjianLastTarget !== undefined && owner.fenjianLastTarget !== targetIdx
    let costId: string | undefined
    if (changedTarget) {
        costId = data.cardIds?.[0]
        if (!costId) return { error: '与上次选择的目标不同，须先弃置一张牌' }
        const hasCost = owner.hand.some(c => c.id === costId)
            || Object.values(owner.equip).some(c => c?.id === costId)
        if (!hasCost) return { error: '要弃置的牌不在你的手牌或装备区' }
    }
    // 代价不在询问前扣除：等玩家选定比较项后再弃置，取消/放弃时不会白丢牌
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'chentai_zu_fenjian_choice',
            skillName: '奋剑',
            description: `视为对【${getGeneralName(target)}】使用一张【杀】`,
            options,
            chentai_zu_fenjian_choice_targetIndex: targetIdx,
            ...(costId ? { chentai_zu_fenjian_choice_costId: costId } : {}),
        },
    })
}


export function resolveFenjianChoice(
    state: GameState,
    owner: GeneralInstance,
    option: 'lt' | 'eq' | 'gt',
    targetIdx: number,
    costId?: string,
): { error: string } | void {
    const target = state.generals[targetIdx]
    if (!owner.alive || !target?.alive || target === owner) return { error: '目标无效' }
    const phaseKey = currentPhaseKey(state)
    if (owner.fenjianPhaseKey !== phaseKey) {
        owner.fenjianPhaseKey = phaseKey
        owner.fenjianUsed = []
        owner.fenjianLastTarget = undefined
    }
    const used = owner.fenjianUsed ?? []
    if (used.includes(option)) return { error: '该角色的攻击范围比较项本阶段已使用过' }
    const mine = ownAttackRange(state, owner)
    const theirs = ownAttackRange(state, target)
    const actual: 'lt' | 'eq' | 'gt' = theirs < mine ? 'lt' : theirs === mine ? 'eq' : 'gt'
    if (actual !== option) return { error: '目标当前的攻击范围关系与所选比较项不符' }
    const changedTarget = owner.fenjianLastTarget !== undefined && owner.fenjianLastTarget !== targetIdx
    let cost: Card | undefined
    let origSlot: EquipSlot | undefined
    if (changedTarget) {
        if (!costId) return { error: '与上次选择的目标不同，须先弃置一张牌' }
        const hasCost = owner.hand.some(c => c.id === costId)
            || Object.values(owner.equip).some(c => c?.id === costId)
        if (!hasCost) return { error: '要弃置的牌不在你的手牌或装备区' }
        origSlot = (Object.keys(owner.equip) as EquipSlot[]).find(slot => owner.equip[slot]?.id === costId)
        const removed = removeCardFromHandOrEquip(state, owner, costId)
        if ('error' in removed) return removed
        cost = removed
        addLog(state, `【${getGeneralName(owner)}】【奋剑】弃置${cardFullName(cost)}（目标与上次不同）`)
    }
    const result = useVirtualSlash(state, owner, targetIdx, {
        label: '（奋剑）',
        // 卡面写的是「视为对一名角色使用一张不计入次数限制的【杀】」，点名目标 ⇒ 无距离限制
        noRange: true,
        // 漏掉 noLimit 会占掉本回合的出杀次数
        noLimit: true,
        onCreated: (card) => { owner.fenjianCardId = card.id },
    })
    if (result && 'error' in result) {
        // 兜底：视为使用失败时归还已经弃置的代价牌，避免询问失败白丢牌
        if (cost) {
            const di = state.discard.findIndex(c => c.id === cost!.id)
            if (di >= 0) state.discard.splice(di, 1)
            delete cost.centralTurn
            if (origSlot) owner.equip[origSlot] = cost
            else owner.hand.push(cost)
        }
        return result
    }
    owner.fenjianUsed = [...used, option]
    owner.fenjianLastTarget = targetIdx
    addLog(state, `【${getGeneralName(owner)}】【奋剑】（攻击范围${theirs < mine ? '小于' : theirs === mine ? '等于' : '大于'}你）视为对【${getGeneralName(target)}】使用【杀】`)
}


/** 拾昔：可记录的「单目标普通锦囊牌」白名单（铁索连环可指定 1~2 名目标，不属单目标） */
export const SHIXI_RECORDABLE_TRICKS = [
    TrickCardName.DRAW_TWO, TrickCardName.DISMANTLE, TrickCardName.STEAL,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD,
] as string[]

/** 拾昔：按记录的牌名与花色构造虚拟锦囊（保留原花色，供帷幕 / 火攻等判定） */
export function shixiMakeVirtualCard(state: GameState, general: GeneralInstance, suit: string, name: string): Card {
    const idx = indexOfGeneral(state, general)
    const id = `luyusheng_shixi_${state.turnSerial ?? 0}_${state.log?.length ?? 0}_${idx}_${name}_${suit}`
    const vc = {
        id, suit: suit as CardSuit, value: 1, category: CardCategory.TRICK,
        name: name as TrickCardName, trickType: TrickType.INSTANT, virtual: true,
    } as Card
    virtualCardRegistry.set(id, vc)
    return vc
}

/** 拾昔：弃置该花色所有手牌，视为使用记录的牌（走完整用牌流程，含目标合法性与用牌后触发） */
export function useShixiRecord(state: GameState, general: GeneralInstance, suit: string, targetIndices: number[] = []): { error: string } | void {
    const record = (general.shixiRecords ?? []).find(r => r.suit === suit)
    if (!record) return { error: '没有记录此花色' }
    if (!SHIXI_RECORDABLE_TRICKS.includes(record.name)) return { error: '此记录牌不是单目标普通锦囊，无法视为使用' }
    const cost = general.hand.filter(c => String(c.suit) === suit)
    if (cost.length === 0) return { error: '手中没有对应花色的牌' }
    const name = record.name as TrickCardName
    const vc = shixiMakeVirtualCard(state, general, suit, record.name)
    const targets: GeneralInstance[] = []
    if (name === TrickCardName.BORROW_SWORD) {
        if (targetIndices.length !== 2) {
            virtualCardRegistry.delete(vc.id)
            return { error: '【借刀杀人】需要选择持有武器者与被【杀】目标两名角色' }
        }
        const [holderIdx, victimIdx] = targetIndices
        const holder = state.generals[holderIdx]
        const victim = state.generals[victimIdx]
        if (!holder?.alive || !victim?.alive || !borrowSwordPairOk(state, general, vc, holderIdx, victimIdx)) {
            virtualCardRegistry.delete(vc.id)
            return { error: '【借刀杀人】目标不合法' }
        }
        targets.push(holder, victim)
    } else if (name !== TrickCardName.DRAW_TWO) {
        const targetIdx = targetIndices[0]
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        const legal = quoteVirtualUse(state, general, vc).targets
        if (!target?.alive || targetIdx === undefined || !legal.includes(targetIdx)) {
            virtualCardRegistry.delete(vc.id)
            return { error: '需要选择一名合法目标角色' }
        }
        targets.push(target)
    } else {
        const info = quoteVirtualUse(state, general, vc)
        if (!info.usable) {
            virtualCardRegistry.delete(vc.id)
            return { error: info.reason ?? '此刻无法使用【无中生有】' }
        }
    }
    for (const c of cost) {
        const idx = general.hand.indexOf(c)
        if (idx >= 0) general.hand.splice(idx, 1)
    }
    discardCardsOf(state, general, cost)
    const targetNames = targets.map(g => `【${getGeneralName(g)}】`).join('、')
    addLog(state, `【${getGeneralName(general)}】【拾昔】弃置${cost.length}张同花色牌，视为${targetNames ? `对${targetNames}` : ''}使用【${cardDisplayName({ name: record.name })}】`)
    const outcome = dispatchCardUse(state, general, vc, -1, targets)
    if (outcome && 'error' in outcome) {
        addLog(state, `【拾昔】使用失败：${outcome.error}`)
        return outcome
    }
}


/** 拾昔（族陆郁生）：选择要视为使用的记录牌 */
export function useLuyushengShixi(
    state: GameState,
    general: GeneralInstance,
): { error: string } | void {
    const records = general.shixiRecords ?? []
    if (records.length === 0) return { error: '还没有记录任何牌' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'luyusheng_zu_shixi', skillName: '拾昔',
            description: '选择要视为使用的记录牌（弃置手中所有对应花色的牌）',
            options: records.map(r => ({
                action: `shixi_${r.suit}`,
                label: `${suitSymbol(r.suit as CardSuit)}【${cardDisplayName({ name: r.name })}】`,
            })),
        },
    })
}


/** 探锋（族陆景）：视为使用一张【杀】 */
export function useLujingTanfeng(state: GameState, general: GeneralInstance): { error: string } | void {
    const tfKey = currentPhaseKey(state)
    if (general.tanfengPhaseKey === tfKey) {
        return { error: '本阶段已发动过【探锋】' }
    }
    const selfIdx = indexOfGeneral(state, general)
    // 候选必须按攻击范围过滤：只给「活着且不是自己」会让 AI 挑一个打不到的残血敌人，
    // 被拒一次就重问一次（自对弈 seed 2988 卡在同一个询问上超时）
    const candidates = slashTargetsInRange(state, general).filter(i => i !== selfIdx)
    if (candidates.length === 0) return { error: '攻击范围内没有可选目标' }
    // 与孤城同源的漏洞：这个标记以前只有读没有写，「出牌阶段限一次」不生效
    general.tanfengPhaseKey = tfKey
    askChooseTarget(state, general, 'lujing_zu_tanfeng_target', '探锋', '视为使用一张【杀】', candidates)
}


/** 孤城（族陆康）：选择一名角色依次拼点 */
export function useLukangGucheng(state: GameState, general: GeneralInstance): { error: string } | void {
    const gkKey = currentPhaseKey(state)
    if (general.guchengPhaseKey === gkKey) {
        return { error: '本阶段已发动过【孤城】' }
    }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx
            && (g.hand.length > 0 || equipCardsOf(g).length > 0))
        .map(({ idx }) => idx)
    if (candidates.length === 0) return { error: '没有可拼点的角色' }
    // 额度与计数都是「本阶段」的：这个标记以前只有读没有写（限一次形同虚设），
    // guchengCount 也从不清零，X 会跨阶段累积成整局的拼点总数
    general.guchengPhaseKey = gkKey
    general.guchengCount = 0
    askChooseTarget(state, general, 'lukang_zu_gucheng_target', '孤城', '选择一名角色依次拼点', candidates)
}


/** 高视：亮出的牌里需要玩家点目标的（其余交给引擎自行展开） */
const GAOSHI_SINGLE_TARGET_TRICKS = new Set<string>([
    TrickCardName.DUEL,
    TrickCardName.DISMANTLE,
    TrickCardName.STEAL,
    TrickCardName.FIRE_ATTACK,
    TrickCardName.OVERINDULGENCE,
    TrickCardName.SUPPLY_SHORTAGE,
    TrickCardName.NEAR_FAR,
    TrickCardName.IRON_CHAIN,
])


function gaoshiTargetsOthers(card: Card): boolean {
    return isSlashLikeCard(card) || GAOSHI_SINGLE_TARGET_TRICKS.has(card.name)
}


/** 高视：逐张询问是否使用亮出的牌，处理完收尾 */
export function continueGaoshi(state: GameState, general: GeneralInstance): void {
    if (!general.alive) {
        general.gaoshiPendingIds = undefined
        general.gaoshiRevealedCount = undefined
        general.gaoshiUsedCount = undefined
        return
    }
    const pending = general.gaoshiPendingIds ?? []
    while (pending.length > 0) {
        const id = pending[0]
        const card = state.discard.find(c => c.id === id)
        // 亮出的牌若已不在弃牌堆（被重洗进牌堆）或此刻用不了，直接跳过，避免张冠李戴
        if (!card || !cardUseInfoOutsideAction(state, general, card).usable) {
            pending.shift()
            continue
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'yangxiu_zu_gaoshi_use',
                skillName: '高视',
                description: `是否使用亮出的${cardFullName(card)}`,
                options: [
                    { action: 'use', label: `使用${cardFullName(card)}` },
                    { action: 'decline', label: '不使用' },
                ],
                yangxiu_zu_gaoshi_cardId: id,
            },
        })
        return
    }
    finishGaoshi(state, general)
}


/**
 * 高视：使用一张亮出的牌。
 *
 * 返回 'deferred' 表示这张牌要先选目标，目标询问已经入队，
 * 此时调用方不能再 continueGaoshi，否则会在目标还没选之前就问下一张牌。
 */
export function useGaoshiCard(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
    targetIdx?: number,
): 'deferred' | 'used' | 'failed' {
    if (!general.alive) return 'failed'
    const idx = state.discard.findIndex(c => c.id === cardId)
    if (idx < 0) return 'failed'
    const card = state.discard[idx]
    const info = cardUseInfoOutsideAction(state, general, card)
    if (!info.usable) {
        addLog(state, `【${getGeneralName(general)}】【高视】无法使用${cardFullName(card)}（${info.reason ?? '当前不能使用'}）`)
        return 'failed'
    }
    if (gaoshiTargetsOthers(card) && targetIdx === undefined) {
        if (info.targets.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【高视】${cardFullName(card)}没有可选目标`)
            return 'failed'
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'yangxiu_zu_gaoshi_target',
                skillName: '高视',
                description: `选择${cardFullName(card)}的目标`,
                candidateIndices: info.targets,
                yangxiu_zu_gaoshi_cardId: cardId,
            },
        })
        return 'deferred'
    }
    state.discard.splice(idx, 1)
    general.hand.push(card)
    const handIdx = general.hand.length - 1
    const targets = gaoshiTargetsOthers(card)
        ? (targetIdx === undefined ? [] : [state.generals[targetIdx]]).filter(Boolean)
        : info.targets.map(i => state.generals[i]).filter(Boolean)
    const outcome = dispatchCardUse(state, general, card, handIdx, targets)
    if (outcome && 'error' in outcome) {
        const hi = general.hand.findIndex(c => c.id === cardId)
        if (hi >= 0) general.hand.splice(hi, 1)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(general)}】【高视】无法使用${cardFullName(card)}，置入弃牌堆`)
        return 'failed'
    }
    // 牌若没离场（如被其他技能取消），同样归入弃牌堆
    const left = general.hand.findIndex(c => c.id === cardId)
    if (left >= 0) {
        general.hand.splice(left, 1)
        enterDiscardPile(state, card)
    }
    general.gaoshiUsedCount = (general.gaoshiUsedCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【高视】使用了亮出的${cardFullName(card)}`)
    return 'used'
}


/** 高视结算：亮牌直到命中本回合用过的牌名或达到 X 张，然后逐张询问是否使用 */
export function resolveGaoshi(state: GameState, general: GeneralInstance, limit: number): void {
    if (!general.alive || !hasSkill(general, 'yangxiu_zu_gaoshi')) return
    if (limit <= 0) return
    const usedNames = general.usedCardNamesThisTurn ?? []
    const revealed: Card[] = []
    while (revealed.length < limit && state.deck.length > 0) {
        const c = state.deck.shift()!
        revealed.push(c)
        if (usedNames.includes(String(c.name))) break
    }
    if (revealed.length === 0) return
    enterDiscardPile(state, ...revealed)
    general.gaoshiRevealedCount = revealed.length
    general.gaoshiUsedCount = 0
    general.gaoshiPendingIds = revealed.map(c => c.id)
    addLog(state, `【${getGeneralName(general)}】【高视】亮出${revealed.map(c => cardFullName(c)).join('、')}，可使用其中的牌`)
    continueGaoshi(state, general)
}


/** 捷悟（族杨修）：令一名角色的手牌本阶段对你可见 */
export function useYangxiuJiewu(state: GameState, general: GeneralInstance): { error: string } | void {
    if (general.jiewuTurn === state.turnSerial) return { error: '本回合已发动过【捷悟】' }
    const selfIdx = indexOfGeneral(state, general)
    // 捷悟选定的可见手牌角色可以是自己以外的任意角色
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return { error: '没有可选角色' }
    askChooseTarget(state, general, 'yangxiu_zu_jiewu_target', '捷悟',
        '令一名角色的手牌本阶段对你可见', candidates)
}


/** 驳龙（族王凌）：令一名其他角色选择一项 */
export function useWanglingBolong(state: GameState, general: GeneralInstance): { error: string } | void {
    if (general.bolongPhaseKey === currentPhaseKey(state)) {
        return { error: '本阶段已发动过【驳龙】' }
    }
    if (general.hand.length === 0 && equipCardsOf(general).length === 0) {
        return { error: '【驳龙】：没有可以交给目标的牌' }
    }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return { error: '没有可选目标' }
    askChooseTarget(state, general, 'wangling_zu_bolong_target', '驳龙', '令一名其他角色选择一项', candidates)
}


/** 族杨修 / 族杨众 / 族王凌技能响应：技能响应处理器，键为 `响应类型|skillId` */
/** 复原技能：清除限定技的消耗标记（惶汗②“复原技能保族”）；返回是否真的复原了 */
function restoreLimitedSkill(general: GeneralInstance, skillId: string): boolean {
    if (!general.usedLimitedSkills.includes(skillId)) return false
    general.usedLimitedSkills = general.usedLimitedSkills.filter(id => id !== skillId)
    return true
}


/**
 * 迂志②：每轮结束时，弃置标记牌，然后若本轮使用过的牌数或上一轮因此技能摸的牌数
 * 小于 X，选择一项：1.受到 1 点雷电伤害；2.失去技能“保族”。
 */
/** 迂志①结算：标记玩家展示的手牌并按牌名字数摸牌 */
export function resolveYuzhiReveal(state: GameState, general: GeneralInstance, cardId: string | undefined): void {
    if (!general.alive) return
    const marked = general.hand.find(c => c.id === cardId)
    if (!marked) {
        addLog(state, `【${getGeneralName(general)}】【迂志】没有可展示的手牌`)
        return
    }
    const x = cardNameLength(marked)
    general.yuzhiMarkedCardId = marked.id
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), marked.id])]
    general.yuzhiX = x
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【迂志】展示并标记${cardFullName(marked)}，摸${drawn.length}张牌（X=${x}）`)
}


/** 惶汗结算：摸 X 张，然后由玩家弃置已损失体力值张牌，再于本回合第 2 次起复原【保族】 */
export function resolveHuanghan(state: GameState, owner: GeneralInstance, x: number, discard: number): void {
    if (!owner.alive) return
    if (owner.huanghanTurn !== state.turnSerial) {
        owner.huanghanTurn = state.turnSerial
        owner.huanghanCount = 0
    }
    owner.huanghanCount = (owner.huanghanCount ?? 0) + 1
    const drawn = drawForGeneral(state, owner, Math.max(0, x))
    owner.hand.push(...drawn)
    const candidates = [
        ...owner.hand.map(c => c.id),
        ...Object.values(owner.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
    ]
    const need = Math.min(Math.max(0, discard), candidates.length)
    if (need > 0) {
        // 弃置哪几张由玩家自己选（手牌与装备区都可以作为代价）
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'zhongyu_zu_huanghan_pick', skillName: '惶汗',
                description: `弃置${need}张牌（手牌或装备区）`,
                count: need, minCount: need, maxCount: need, mode: 'discard',
                candidateCardIds: candidates,
                zhongyu_zu_huanghan_drawn: drawn.length,
                zhongyu_zu_huanghan_baozuId: (owner.huanghanCount ?? 0) > 1 ? baozuSkillOf(owner) : undefined,
            },
        })
        return
    }
    finishHuanghan(state, owner, drawn.length, 0, (owner.huanghanCount ?? 0) > 1 ? baozuSkillOf(owner) : undefined)
}

/** 惶汗：选牌弃置完成后补日志并处理第 2 次起的【保族】复原 */
export function finishHuanghan(
    state: GameState,
    owner: GeneralInstance,
    drawnCount: number,
    discardedCount: number,
    baozuId?: string,
): void {
    addLog(state, `【${getGeneralName(owner)}】【惶汗】摸${drawnCount}张牌，弃置${discardedCount}张牌（本回合第${owner.huanghanCount ?? 0}次）`)
    if ((owner.huanghanCount ?? 0) > 1) {
        const baozu = baozuId ?? baozuSkillOf(owner)
        if (baozu) {
            if (restoreLimitedSkill(owner, baozu)) noteSkillUsesReset(state, owner, baozu)
            addLog(state, `【${getGeneralName(owner)}】【惶汗】复原技能【保族】`)
        }
    }
}


/** 保族结算：标记限定技已用，横置濒死者并回复 1 点体力 */
export function resolveBaozu(
    state: GameState,
    owner: GeneralInstance,
    skillId: string,
    targetIdx: number,
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive || target.hp > 0 || target.chained) return
    owner.usedLimitedSkills.push(skillId)
    chainGeneral(state, target, '保族')
    recoverHp(state, target, 1)
    addLog(state, `【${getGeneralName(owner)}】发动【保族】，【${getGeneralName(target)}】横置并回复1点体力（${target.hp}/${target.maxHp}）`)
}


// ── 承启（族钟繇）──────────────────────────────────────────────

/**
 * 承启可转化出的牌名：基本牌（除【闪】）与普通锦囊。
 * 【无懈可击】没有主动使用时机（只能在无懈窗口响应），保留在名单外；
 * 【借刀杀人】需要「持武器者 + 被要求出杀者」两名目标，走两步选目标；
 * 【铁索连环】按 1 名目标横置/重置，与普通单目标结算一致。
 */
export const CHENGQI_NAMES: string[] = [
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    BasicCardName.PEACH, BasicCardName.WINE,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
    TrickCardName.DRAW_TWO, TrickCardName.DISMANTLE, TrickCardName.STEAL,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.IRON_CHAIN, TrickCardName.BORROW_SWORD,
]

/** 承启：群体锦囊（目标由 handleTrickCard 自行结算） */
export const CHENGQI_AOE_NAMES: string[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
]


export function isChengqiSlash(name: string): boolean {
    return name === BasicCardName.ATTACK || name === BasicCardName.FIRE_SLASH
        || name === BasicCardName.THUNDER_SLASH
}


/** 承启：选定牌名后的实际使用 */
export function performChengqiUse(
    state: GameState,
    owner: GeneralInstance,
    name: string,
    targetIdx: number,
    victimIdx?: number,
    skipDraw?: boolean,
): void {
    const label = cardDisplayName({ name })
    const selfIdx = indexOfGeneral(state, owner)
    const isBasic = isChengqiSlash(name) || name === BasicCardName.PEACH || name === BasicCardName.WINE
    const usedCard: Card = {
        id: `virtual_chengqi_used_${state.log.length}_${name}`,
        suit: CardSuit.NONE,
        value: 1,
        category: isBasic ? CardCategory.BASIC : CardCategory.TRICK,
        name: name as never,
        trickType: isBasic ? undefined : TrickType.INSTANT,
        virtual: true,
    }
    const recordUsed = (targets: number[]) => {
        owner.usedCardTurnSerial = state.turnSerial
        noteExpansionCardUsed(state, owner, usedCard, targets, undefined, false)
    }
    // 借刀杀人：先选定持有武器者与被要求出杀的目标，两个都齐了才进入实际使用
    if (name === TrickCardName.BORROW_SWORD && victimIdx === undefined) {
        const holder = state.generals[targetIdx]
        if (!holder?.alive || !holder.equip.weapon) {
            addLog(state, `【承启】目标没有武器，${label}未能使用`)
            return
        }
        const victims = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && g !== holder && g !== owner
                && !isZhichiImmune(state, g) && g.jianEImmuneThisTurn !== true
                && getAttackRange(holder, g, state.generals).inRange)
            .map(({ i }) => i)
        if (victims.length === 0) {
            addLog(state, `【承启】没有可被要求出杀的目标，${label}未能使用`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'zhongyao_zu_chengqi_victim',
                skillName: '承启',
                description: `【${getGeneralName(holder)}】持有武器：选择被要求对其使用【杀】的角色`,
                candidateIndices: victims,
                zhongyao_zu_chengqi_victim_holderIndex: targetIdx,
            },
        })
        return
    }
    // 承启②：牌名字数等于 X 时先由发动者选择摸牌角色，选定后再继续把这张牌用出去
    if (!skipDraw && cardNameLengthOf(name) === (owner.zhongyao_zu_chengqi_nameLength ?? -1)) {
        askChengqiDrawTarget(state, owner, { name, targetIdx, victimIdx })
        return
    }
    if (isChengqiSlash(name)) {
        const res = useVirtualSlash(state, owner, targetIdx, {
            label: '（承启）',
            nature: name === BasicCardName.FIRE_SLASH ? 'fire'
                : name === BasicCardName.THUNDER_SLASH ? 'thunder' : 'normal',
        })
        if (res && 'error' in res) {
            addLog(state, `【承启】${res.error}`)
            return
        }
        recordUsed([targetIdx])
    } else if (name === BasicCardName.PEACH) {
        recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【承启】视为使用【桃】，体力回复至 ${owner.hp}/${owner.maxHp}`)
        recordUsed([selfIdx])
    } else if (name === BasicCardName.WINE) {
        if (!drinkVirtualWine(state, owner)) {
            addLog(state, `【${getGeneralName(owner)}】【承启】本回合已使用过【酒】，此项未能使用`)
            return
        }
        addLog(state, `【${getGeneralName(owner)}】【承启】视为使用【酒】，本回合下一张【杀】伤害+1`)
        recordUsed([selfIdx])
    } else {
        const vc: Card = {
            id: `virtual_chengqi_${state.log.length}_${name}`,
            suit: CardSuit.NONE,
            value: 1,
            category: CardCategory.TRICK,
            name: name as TrickCardName,
            trickType: TrickType.INSTANT,
            virtual: true,
        }
        const trickTargets: GeneralInstance[] = CHENGQI_AOE_NAMES.includes(name)
            ? []
            : name === TrickCardName.DRAW_TWO
                ? [owner]
                : name === TrickCardName.BORROW_SWORD
                    ? [state.generals[targetIdx], state.generals[victimIdx!]]
                    : [state.generals[targetIdx]]
        const targetIndices = CHENGQI_AOE_NAMES.includes(name)
            ? []
            : name === TrickCardName.DRAW_TWO
                ? [selfIdx]
                : name === TrickCardName.BORROW_SWORD
                    ? [targetIdx, victimIdx!]
                    : [targetIdx]
        const out = handleTrickCard(state, owner, vc, -1, trickTargets.filter(t => !!t))
        if (out && 'error' in out) {
            addLog(state, `【承启】${label}未能生效（${out.error}）`)
            return
        }
        addLog(state, `【${getGeneralName(owner)}】【承启】视为使用${cardDisplayName(vc)}`)
        recordUsed(targetIndices)
    }
}

interface ChengqiDrawResume {
    name: string
    targetIdx: number
    victimIdx?: number
}

/** 承启②：令一名角色摸一张牌（由发动者选择；有续接时摸完继续把承启牌用出去） */
export function askChengqiDrawTarget(
    state: GameState,
    owner: GeneralInstance,
    resume?: ChengqiDrawResume,
): void {
    const cands = state.generals
        .map((g, i) => (g.alive ? i : -1))
        .filter(i => i >= 0)
    if (cands.length === 0) return
    if (cands.length === 1) {
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【承启】此牌牌名字数等于 X，${getGeneralName(owner)}摸一张牌`)
        if (resume) performChengqiUse(state, owner, resume.name, resume.targetIdx, resume.victimIdx, true)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhongyao_zu_chengqi_draw', skillName: '承启',
            description: '此牌牌名字数等于 X：令一名角色摸一张牌',
            candidateIndices: cands,
            ...(resume ? {
                zhongyao_zu_chengqi_resumeName: resume.name,
                zhongyao_zu_chengqi_resumeTargetIdx: resume.targetIdx,
                zhongyao_zu_chengqi_resumeVictimIdx: resume.victimIdx,
            } : {}),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【承启】牌名字数等于 X，选择令一名角色摸一张牌`)
}


/** 承启：出牌阶段主动发动（选择至少两张手牌，然后选择要转化成的牌名） */
export function handleChengqi(state: GameState, general: GeneralInstance, data: IntentUseSkill): { error: string } | void {
    if (!hasSkill(general, 'zhongyao_zu_chengqi')) return { error: '你没有此技能' }
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length < 2) return { error: '【承启】需要至少两张手牌' }
    const cost: Card[] = []
    for (const id of ids) {
        const card = general.hand.find(c => c.id === id)
        if (!card) return { error: '手牌中没有此牌' }
        cost.push(card)
    }
    const x = cost.reduce((sum, c) => sum + cardNameLength(c), 0)
    const used = new Set(general.usedCardNamesThisTurn ?? [])
    const options = CHENGQI_NAMES
        .filter(name => cardNameLengthOf(name) <= x && !used.has(name))
        .map(name => ({
            action: name,
            label: `${cardDisplayName({ name })}（${cardNameLengthOf(name)}字）`,
        }))
    if (options.length === 0) return { error: `没有牌名字数不大于 ${x} 且本回合未使用过的牌名` }
    addLog(state, `【${getGeneralName(general)}】【承启】展示${cost.map(c => cardFullName(c)).join('、')}（X=${x}）`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhongyao_zu_chengqi',
            skillName: '承启',
            description: `选择要当作哪张牌使用（牌名字数 ≤ ${x}，且本回合未使用过）`,
            options,
            zhongyao_zu_chengqi_nameLength: x,
            zhongyao_zu_chengqi_costIds: cost.map(c => c.id),
        },
    })
}


/** 求心：视为使用指定的普通锦囊 */
export function runQiuxinTrick(state: GameState, owner: GeneralInstance, targetIdx: number, kind: string): void {
    const target = state.generals[targetIdx]
    if (!target?.alive || target === owner) return
    if (hasWeimu(target)) {
        addLog(state, `【${getGeneralName(target)}】发动【帷幕】，【求心】的锦囊对其无效`)
        return
    }
    if (kind === 'duel' && kongchengBlocksTarget(target)) {
        addLog(state, `【${getGeneralName(target)}】发动【空城】，不能成为【决斗】的目标`)
        return
    }
    if (kind === 'dismantle' && target.judgeZone.length === 0 && target.hand.length === 0
        && !Object.values(target.equip).some(Boolean)) {
        addLog(state, `【${getGeneralName(target)}】没有可弃置的牌，【求心】的锦囊无效`)
        return
    }
    const name = kind === 'duel' ? TrickCardName.DUEL
        : kind === 'dismantle' ? TrickCardName.DISMANTLE
            : TrickCardName.STEAL
    const ownerIdx = indexOfGeneral(state, owner)
    const effect: DeferredTrickEffect = {
        type: kind,
        userIndex: ownerIdx,
        targetIndex: targetIdx,
        triggerJizhi: false,
        extra: kind === 'duel' ? { duelCardId: undefined } : undefined,
    }
    addLog(state, `【${getGeneralName(owner)}】【求心】视为对【${getGeneralName(target)}】使用${cardDisplayName({ name })}`)
    const deferred = pushNegateCheck(state, name, ownerIdx, targetIdx, getGeneralName(target), effect)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}


/** 离论：结算重铸，并提供“使用其中一张”的选项 */
export function resolveLilunRecast(state: GameState, owner: GeneralInstance, ids: string[]): { error: string } | void {
    if (ids.length !== 2) return { error: '请选择两张牌名相同的牌' }
    // 同一张牌选两次会让 first === second：循环里第一轮已把它删出手牌并进了弃牌堆，
    // 第二轮 indexOf 取不到却照样 push，同一张牌就在弃牌堆里多出一份副本，
    // 牌池的「每个 id 只有一张」不变量被破坏（后续离论会一直读到重名牌）。
    if (ids[0] === ids[1]) return { error: '请选择两张不同的牌' }
    const picked = ids.map(id => owner.hand.find(c => c.id === id)
        ?? Object.values(owner.equip).find(c => c?.id === id))
    if (picked.some(c => !c)) return { error: '选择的牌不在手牌或装备区中' }
    const [first, second] = picked as Card[]
    if (first.name !== second.name) return { error: '两张牌的牌名必须相同' }
    if (owner.lilunTurn !== state.turnSerial) {
        owner.lilunTurn = state.turnSerial
        owner.lilunNames = []
    }
    if ((owner.lilunNames ?? []).includes(String(first.name))) return { error: '该牌名本回合已重铸过' }
    for (const card of [first, second]) {
        // 离论可从装备区重铸：走统一离区入口，触发枭姬/旋/连营等失去牌/装备技能
        const removed = detachCardFromHandOrEquip(state, owner, card.id)
        if ('error' in removed) return removed
        enterDiscardPile(state, removed)
    }
    owner.lilunNames = [...(owner.lilunNames ?? []), String(first.name)]
    const lilunLog = `【${getGeneralName(owner)}】【离论】重铸${cardFullName(first)}、${cardFullName(second)}，摸{n}张牌`
    if (!drawAfterLoss(state, owner, 2, { mode: 'general', log: lilunLog })) {
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, lilunLog.replace('{n}', String(drawn.length)))
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'wangguang_zu_lilun_use',
            skillName: '离论',
            description: '然后你可以使用其中一张牌',
            options: [
                { action: `use:${first.id}`, label: `使用${cardFullName(first)}` },
                { action: `use:${second.id}`, label: `使用${cardFullName(second)}` },
                { action: 'decline', label: '不使用' },
            ],
        },
    })
}


/** 离论：从弃牌堆取回重铸牌并尝试使用 */
export function useLilunCard(state: GameState, owner: GeneralInstance, cardId: string): void {
    const discardIdx = state.discard.findIndex(c => c.id === cardId)
    if (discardIdx < 0) return
    const card = state.discard.splice(discardIdx, 1)[0]
    owner.hand.push(card)
    const handIdx = owner.hand.length - 1
    const slashCard = card.category === CardCategory.BASIC && isSlashLikeCard(card)
    const slashUsed = state.attackUsedThisTurn
    const limitBefore = owner.slashLimitDelta ?? 0
    if (slashCard) owner.slashLimitDelta = limitBefore + 1
    const orders: GeneralInstance[][] = []
    for (const t of state.generals) {
        if (!t.alive || t === owner) continue
        orders.push([t])
    }
    orders.push([owner])
    orders.push([])
    let used = false
    let idx = handIdx
    for (const targets of orders) {
        // 试探会真的消耗这张牌：失败的 dispatchCardUse 已经把它移出手牌并推进弃牌堆，
        // 继续拿旧下标重试等于对同一张牌反复结算，弃牌堆里就会留下同 id 的多份副本
        // （自对弈 seed 960064 里 card_96 在弃牌堆堆到 8 份，之后整局都读到重名牌）。
        // 每次重试前把牌取回手里，保证一张牌只结算一次。
        if (owner.hand[idx] !== card) {
            const backIdx = state.discard.findIndex(c => c === card)
            if (backIdx < 0) break
            state.discard.splice(backIdx, 1)
            owner.hand.push(card)
            idx = owner.hand.length - 1
        }
        const outcome = dispatchCardUse(state, owner, card, idx, targets, { __usedFromNonHand: true })
        if (!outcome || !('error' in outcome)) {
            used = true
            break
        }
    }
    if (slashCard) {
        owner.slashLimitDelta = limitBefore
        state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, slashUsed)
    }
    if (!used) {
        const hi = owner.hand.indexOf(card)
        if (hi >= 0) owner.hand.splice(hi, 1)
        // 最后一次失败的 dispatchCardUse 可能已经把它推进弃牌堆了，
        // 无条件再 push 会让同一张牌在弃牌堆里出现两份（同 id 重复，违反牌池唯一性）。
        if (!state.discard.includes(card)) enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(owner)}】【离论】未能使用${cardFullName(card)}，置入弃牌堆`)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【离论】使用了${cardFullName(card)}`)
}


/** 见机：各摸一张 / 视为使用一张【杀】（目标由玩家选择，见 wangguang_zu_jianji_slash） */
export function resolveJianji(
    state: GameState, owner: GeneralInstance, endingIdx: number, doDraw: boolean, doSlash: boolean,
): void {
    if (isLimitedSkillSpent(owner, 'wangguang_zu_jianji')) return
    const turnGeneral = state.generals[endingIdx]
    if (doDraw) {
        const mine = drawForGeneral(state, owner, 1)
        owner.hand.push(...mine)
        if (turnGeneral?.alive && turnGeneral !== owner) {
            const theirs = drawForGeneral(state, turnGeneral, 1)
            turnGeneral.hand.push(...theirs)
        }
        addLog(state, `【${getGeneralName(owner)}】【见机】与【${turnGeneral ? getGeneralName(turnGeneral) : '回合角色'}】各摸一张牌`)
        // 摸牌已落地，限定技计入已发动
        if (!isLimitedSkillSpent(owner, 'wangguang_zu_jianji')) {
            owner.usedLimitedSkills.push('wangguang_zu_jianji')
        }
    }
    if (doSlash) {
        const candidates = jianjiSlashTargets(state, owner)
        if (candidates.length === 0) return
        // 选目标由玩家决定；放弃目标则不计入限定技已发动（handler 里再计次）
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'wangguang_zu_jianji_slash',
                skillName: '见机',
                description: '视为使用一张【杀】：选择目标',
                candidateIndices: candidates,
            },
        })
    }
}


// ─────────────────────────────────────────────────────────────
// 佐军（谋沮授）
// ─────────────────────────────────────────────────────────────

export const useZuojun: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'jushou_mou_zuojun')) return { error: '你没有此技能' }
    const phaseKey = currentPhaseKey(state)
    if (general.zuojunPhaseKey === phaseKey) return { error: '本阶段已发动过【佐军】' }
    const chosen = resolveTargets(state, data)[0]
    if (chosen) return startZuojun(state, general, chosen)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有合法目标' }
    askChooseTarget(state, general, 'jushou_mou_zuojun', '佐军',
        '令一名角色摸三张牌，然后其选择一项', candidates)
}


// ─────────────────────────────────────────────────────────────
// 轻袭（SP许攸）
// ─────────────────────────────────────────────────────────────

export const useQingxi: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'xuyou_sp_qingxi')) return { error: '你没有此技能' }
    if (kingdomOf(general) !== 'qun') return { error: '【轻袭】仅在群势力时可用' }
    const phaseKey = currentPhaseKey(state)
    if (general.qingxiPhaseKey !== phaseKey) {
        general.qingxiPhaseKey = phaseKey
        general.qingxiTargets = []
    }
    const chosen = resolveTargets(state, data)[0]
    if (chosen) return executeQingxi(state, general, chosen)
    const used = general.qingxiTargets ?? []
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && g !== general && g.hand.length < general.hand.length
            && !used.includes(i))
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有手牌数小于你的角色' }
    askChooseTarget(state, general, 'xuyou_sp_qingxi', '轻袭',
        '选择一名手牌数小于你的角色：将手牌弃至与其相同，视为对其使用一张刺【杀】', candidates)
}


// ─────────────────────────────────────────────────────────────
// 烬灭（SP许攸）
// ─────────────────────────────────────────────────────────────

export const useJinmie: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'xuyou_sp_jinmie')) return { error: '你没有此技能' }
    if (kingdomOf(general) !== 'wei') return { error: '【烬灭】仅在魏势力时可用' }
    if (general.jinmiePhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【烬灭】' }
    const chosen = resolveTargets(state, data)[0]
    if (chosen) return executeJinmie(state, general, chosen)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > general.hand.length)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有手牌数大于你的角色' }
    askChooseTarget(state, general, 'xuyou_sp_jinmie', '烬灭',
        '选择一名手牌数大于你的角色：视为对其使用一张火【杀】', candidates)
}


/** 金烬：主动技入口（支持一次提交牌名 + 移出牌 + 目标的单动作协议） */
export const useJinjin: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'xizhicai_mou_jinjin')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段使用' }
    const declared = data?.extra?.xizhicai_mou_jinjin_name as TrickCardName | undefined
    if (declared && (data.cardIds?.length ?? 0) > 0) {
        return applyJinjinCards(state, general, declared, data.cardIds ?? [], data.targetIndices)
    }
    if (state.pendingResponseQueue.some(p => (pendingCtx(p).skillId ?? '').startsWith('xizhicai_mou_jinjin'))) {
        return { error: '【金烬】正在结算' }
    }
    const pool = getCentralCards(state)
    if (pool.length === 0) return { error: '本回合弃牌堆里没有牌' }
    const names = [TrickCardName.DRAW_TWO, ...VIRTUAL_TRICK_NAMES]
        .filter(n => virtualTrickUsable(state, general, n, false))
    if (names.length === 0) return { error: '没有可以声明的普通锦囊' }
    const options: { action: string; label: string }[] = names.map(n => ({ action: n, label: `【${n}】` }))
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xizhicai_mou_jinjin_name', skillName: '金烬',
            description: '声明一种普通锦囊牌名（无懈可击与延时锦囊除外）',
            options,
        },
    })
}


export function runChunyuqiongMouLingshu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'chunyuqiong_mou_lingshu')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【领戍】只能在出牌阶段使用' }
    }
    if (!lingshuNoDamageThisTurn(general)) return { error: '你本回合已造成或受到过伤害' }
    const id = (data.cardIds ?? [])[0]
    if (!id) return { error: '请选择一张非基本牌' }
    const card = general.hand.find(c => c.id === id)
    if (!card) return { error: '只能使用手牌' }
    if (card.category === CardCategory.BASIC) return { error: '须选择非基本牌' }
    const options: PendingSkillOption[] = []
    const hasTarget = state.attackUsedThisTurn < slashQuotaThisTurn(state, general)
        && state.generals.some(g => g.alive && g !== general
            && getAttackRange(general, g, state.generals).inRange)
    // 三种用法都列出来，条件不满足的置灰并写明原因（不再整项消失）
    options.push(hasTarget
        ? { action: 'sha', label: '当【杀】使用' }
        : {
            action: 'sha',
            label: '当【杀】使用',
            disabled: true,
            disabledReason: state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)
                ? '本回合【杀】的次数已用完'
                : '没有攻击范围内的目标',
        })
    const canPeach = general.hp < general.maxHp || general.peachToArmor === true
    options.push(canPeach
        ? { action: 'peach', label: '当【桃】使用' }
        : {
            action: 'peach',
            label: '当【桃】使用',
            disabled: true,
            disabledReason: '你的体力已满，不能当【桃】使用',
        })
    const canWine = wineUsableThisTurn(state, general)
    options.push(canWine
        ? { action: 'wine', label: '当【酒】使用' }
        : {
            action: 'wine',
            label: '当【酒】使用',
            disabled: true,
            disabledReason: '本回合的【酒】已用完',
        })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'chunyuqiong_mou_lingshu_pick', skillName: '领戍',
            description: '选择将这张非基本牌当作哪张基本牌使用',
            options,
            chunyuqiong_mou_lingshu_cardId: id,
            chunyuqiong_mou_lingshu_targetIndices: data.targetIndices ?? [],
        },
    })
}


// ═════════════════════════════════════════════════════════════
// 界吴国太 / 谋朱然 / 界郭图逢纪
// ═════════════════════════════════════════════════════════════

// ── 甘露（界吴国太）──

export function runWuguotaiGanlu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'wuguotai_jie_ganlu')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【甘露】只能在出牌阶段发动' }
    }
    if (general.skillsUsedThisTurn.includes('wuguotai_jie_ganlu')) {
        return { error: '本阶段已发动过【甘露】' }
    }
    const targets = resolveTargets(state, data)
    if (targets.length < 2 || targets[0] === targets[1]) return { error: '请选择两名角色' }
    const [first, second] = targets
    const hpLost = Math.max(0, resolveSkillX(state, general, 'wuguotai_jie_ganlu', 'x', general.maxHp - general.hp))
    // 交换前后装备区牌数之差不变；差大于已损失体力时须弃两张手牌，付不起就不能发动
    const diff = Math.abs(equipCardsOf(first).length - equipCardsOf(second).length)
    if (diff > hpLost && general.hand.length < 2) {
        return { error: '手牌不足两张，无法支付【甘露】' }
    }
    general.skillsUsedThisTurn.push('wuguotai_jie_ganlu')
    const slots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
    let firstLost = 0
    let secondLost = 0
    for (const slot of slots) {
        const a = first.equip[slot]
        const b = second.equip[slot]
        if (!a && !b) continue
        first.equip[slot] = b
        second.equip[slot] = a
        if (a) firstLost++
        if (b) secondLost++
    }
    for (let i = 0; i < firstLost; i++) triggerXiaoji(state, first)
    for (let i = 0; i < secondLost; i++) triggerXiaoji(state, second)
    addLog(state, `【${getGeneralName(general)}】发动【甘露】，令【${getGeneralName(first)}】与【${getGeneralName(second)}】交换装备区里的牌`)
    if (diff <= hpLost) return
    const junk = [...general.hand]
        .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
        .slice(0, 2)
    for (const card of junk) removeCardFromHandOrEquip(state, general, card.id)
    addLog(state, `【${getGeneralName(general)}】【甘露】装备区牌数差${diff}大于已损失体力${hpLost}，弃置${junk.length}张手牌`)
}


export function runZhuranMouJielu(
    state: GameState,
    general: GeneralInstance,
    data: IntentUseSkill,
): { error: string } | void {
    if (!hasSkill(general, 'zhuran_mou_jielu')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals.indexOf(general) !== state.activeGeneralIndex) {
        return { error: '【截路】只能在出牌阶段发动' }
    }
    const picked = resolveTargets(state, data)[0]
    // 没指定目标时自动挑一个可重置的：结营（神刘备）会取消重置，选了他等于白付代价
    const target = picked ?? state.generals.find(g => g.alive && g.chained
        && !hasSkill(g, 'liubei_shen_jieying') && hasCardInHandOrEquip(g))
    if (!target?.alive) return { error: '请选择一名已横置且有牌的角色' }
    if (!target.chained) return { error: '【截路】须选择已横置的角色' }
    if (!hasCardInHandOrEquip(target)) return { error: '该角色没有牌可弃置' }
    if (!tryResetChain(state, target, '截路')) return { error: '武将牌未能重置，无法发动【截路】' }
    const discarded = discardOneCardOf(state, target)
    if (!discarded) return
    general.jieluTurn = state.turnSerial
    general.jieluTargetIndex = state.generals.indexOf(target)
    general.jieluValue = discarded.value
    jieluDiscardBaseline.set(state, new Set(state.discard.map(c => c.id)))
    addLog(state, `【${getGeneralName(general)}】发动【截路】，重置【${getGeneralName(target)}】并弃置${cardFullName(discarded)}`)
}





// ─────────────────────────────────────────────────────────────
// 本模块实现的主动技处理器：模块求值时自登记（原集中在 skill-wiring.ts）
// ─────────────────────────────────────────────────────────────
registerSkillHandler('liuyan_limu', runLiuyanLimu)
registerSkillHandler('chenlin_songci', runChenlinSongci)
registerSkillHandler('sunshao_bizheng', runSunshaoBizheng)
registerSkillHandler('lusu_jing_tamo', runLushuJingTamo)
registerSkillHandler('lusu_jing_dingzhou', runLushuJingDingzhou)
registerSkillHandler('sunchen_shi_nigu', runSunchenShiNigu)
registerSkillHandler('peixiu_juezhi', runPeixiuJuezhi)
registerSkillHandler('baoxin_taotao', runBaoxinTaotao)
registerSkillHandler('liuxie_mizhao', runLiuxieMizhao)
registerSkillHandler('manchong_junxing', runManchongJunxing)
registerSkillHandler('mazhong_fuman', runMazhongFuman)
registerSkillHandler('zhanghua_jianhe', runZhanghuaJianhe)
registerSkillHandler('sunchen_zigu', runSunchenZigu)
registerSkillHandler('zhenghun_qiangzhi', runZhenghunQiangzhi)
registerSkillHandler('wuxian_zu_yirong', runWuxianZuYirong)
registerSkillHandler('qianzhao_weifu', runQianzhaoWeifu)
registerSkillHandler('tianchou_shandao', runTianchouShandao)
registerSkillHandler('gaolan_jungong', runGaolanJungong)
registerSkillHandler('cuiyan_zundi', runCuiyanZundi)
registerSkillHandler('lukai_xuanzhu', runLukaiXuanzhu)
registerSkillHandler('xizheng_wenkan', runXizhengWenkan)
registerSkillHandler('zhangliao_shan_zhengbing', runZhangliaoShanZhengbing)
registerSkillHandler('zhanghe_shan_xianzhu', runZhangheShanXianzhu)
registerSkillHandler('chengji_tousui', runChengjiTousui)
registerSkillHandler('yangyan_xuanbei', runYangyanXuanbei)
registerSkillHandler('yangyan_xianwan', runYangyanXianwan)
registerSkillHandler('zhouchu_yilie', runZhouchuYilie)
registerSkillHandler('yanghu_chongxin', runYanghuChongxin)
registerSkillHandler('tianfeng_shi_ganggeng', runTianfengGanggeng)
registerSkillHandler('duyu_sanchen', runDuyuSanchen)
registerSkillHandler('duyu_pozhou', runDuyuPozhou)
registerSkillHandler('zhongyao_zu_chengqi', handleChengqi)
registerSkillHandler('jushou_mou_zuojun', useZuojun)
registerSkillHandler('xuyou_sp_qingxi', useQingxi)
registerSkillHandler('xuyou_sp_jinmie', useJinmie)
registerSkillHandler('xizhicai_mou_jinjin', useJinjin)
registerSkillHandler('caoren_mou_jushou', runCaorenMouJushou)
registerSkillHandler('chunyuqiong_mou_lingshu', runChunyuqiongMouLingshu)
registerSkillHandler('wuguotai_jie_ganlu', runWuguotaiGanlu)
registerSkillHandler('zhuran_mou_jielu', runZhuranMouJielu)

// 族系列主动技：guardSkill 保底「没有此技能」，实现均在本模块
registerSkillHandler('chenqun_zu_mingdian',
    guardSkill('chenqun_zu_mingdian', (state, general, data) => resolveMingdian(state, general, data.cardIds ?? [])))
registerSkillHandler('chentai_zu_fenjian', guardSkill('chentai_zu_fenjian', handleFenjian))
registerSkillHandler('luyusheng_zu_shixi', guardSkill('luyusheng_zu_shixi', useLuyushengShixi))
registerSkillHandler('lujing_zu_tanfeng', guardSkill('lujing_zu_tanfeng', useLujingTanfeng))
registerSkillHandler('lukang_zu_gucheng', guardSkill('lukang_zu_gucheng', useLukangGucheng))
registerSkillHandler('yangxiu_zu_jiewu', guardSkill('yangxiu_zu_jiewu', useYangxiuJiewu))
registerSkillHandler('wangling_zu_bolong', guardSkill('wangling_zu_bolong', useWanglingBolong))

// 钟会（界）迂志：选牌响应；resolveYuzhiReveal 实现于本模块
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhonghui_zu_yuzhi_reveal',
    (state, general, _pending, data) => {
        state.pendingResponseQueue.shift()
        const picked = (data.cardIds as string[] | undefined)?.[0] ?? (data.cardId as string | undefined)
        resolveYuzhiReveal(state, general, picked)
    })

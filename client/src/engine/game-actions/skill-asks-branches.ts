import { enterDiscardPile } from './card-loss-hooks'
/**
 * `skill-asks.ts` 的第二份文件（按体量硬切的）：里面是会被询问的技能流程分支
 * （`confirm*` / `choose*` / `pick*`）与少量直接生效的实现（`execute*` / `apply*`）。
 *
 * 改名与减肥记录：原叫 `skill-asks-b.ts`（`-b` 只是个拆出来的后缀，没有语义）；
 * 2026-12-08 把这几个不属于任何武将的通用判断搬走了——
 * `equipCountOf` / `reduceMaxHp` / `gainArmorPoints` → `base.ts`，
 * 虚拟锦囊/借刀杀人的目标候选 → `skill-candidates.ts`。
 *
 * 新技能不要往这里加：按武将建包（`<武将 id>-skills.ts`），这里只收"按阶段分家时
 * 必须跟 skill-asks.ts 放在同一层的询问分支"。
 */
import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentRespond, CardCategory, EquipmentCardName, SkillType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, getHandLimit, isSlashLikeCard } from '../game-state'

import { borrowHolderCandidates, virtualTrickTargetCandidates, virtualTrickUsable } from './skill-candidates'
import { drawCards } from '../deck'
import { cardDisplayName, cardFullName, suitSymbol } from '../card-utils'
import '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import '../position-score'
import '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import '../skill-limit'
import { noteDeckDraws } from '../combat-stats'
import '../general-metrics'
import { ResponseHandler } from '../skill-registry'
import { registerSkillResponse } from '../skill-registry'
import '../skill-state'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import '../legal-actions'
import { pindianStart } from './pindian'
import '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import '../negate'
import '../rule-hooks'
import { continueFromPrepPhase, finishTurn, beginActionPhase, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, enterDiscardPhase } from '../turn-manager'
import { discardCardsOf, cardKeepValue, checkTuntian, clearCentralMark, clearEquipSlot, currentPhaseKey, detachCardFromHandOrEquip, aliveGeneralIndices, findCardInHandOrEquip, getCentralCards, hasCardInArea, hasSkill, indexOfGeneral, isHongyanHeart, isWithinDistanceOne, lowValueCard, recoverHp, seatOrderFrom, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, limuNoLimit, wenkanNoLimit, wineUsableThisTurn, equipCountOf, gainArmorPoints, reduceMaxHp, markWineUsed } from './base'
import { askChooseTarget, dealDamage, drawForGeneral, loseHp, pingjianSkillPool, pushTongxieDamageAsk, removeCardFromHandOrEquip, triggerNishou, TongxieDamageQueue } from './damage'
import { triggerDamagePassiveSkills } from './damage'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import './damage'
import { clearDyingRescuePrompts } from './dying'
import './expansion-cards'
import './duel-response'
import { performSkillJudge } from './judge'
import './dodge-response'
import './auto-execute'
import './card-use'
import './skill-packs-load'
import { runDrawPhase } from '../turn-phase-flow'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import './target-registry'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, categoryNameOf, drawCardsForGeneral } from './responses/shared'
import './shefu'
import './responses/slash'
import './responses/support'
import './respond-simple'
import './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import './respond-batch'
import {
    advanceTurnGuarded, baoxiTargetCandidates, isZhichiImmune, triggerLiangyin,
    turnDiscardSuitCount,
} from './skill-core'
import {
    dispatchCardUse, gainRandomCardFrom, getDirectionalTargets, handleEquipCard,
    handleTrickCard, isCardUsableAsAttack, markBasicUsed, slashDamageOpts,
    slashQuotaThisTurn, triggerCongshi, triggerJianjiang, useVirtualSlash,
    virtualSlashTargetIndices,
} from './card-play'
import {
    runManwangItem,
} from './skill-use'
import {
    AOE_VIRTUAL_TRICKS, VIRTUAL_TRICK_NAMES, calcKillDamage, executeVirtualTrick,
    flipGeneral, handAndEquipOf, handleRespond, markYilieUsed,
    pushTianxiangChoose, resolveSkillOption, resumeAfterJieXuanhuo, sameCardColor,
    settleXuanzhu, xiaofanCategoryCount, yilieNameFree,
} from './respond'
import { ownAttackRange } from './skill-asks'
import { kongchengBlocksTarget } from '../target-predicates'
import { registerDamageAftershock } from './damage-aftershock'


export function executeQingxi(
    state: GameState,
    owner: GeneralInstance,
    target: GeneralInstance,
): { error: string } | void {
    const idx = indexOfGeneral(state, target)
    if (!target.alive || target === owner) return { error: '目标无效' }
    if (owner.hand.length <= target.hand.length) return { error: '目标手牌数不小于你' }
    const phaseKey = currentPhaseKey(state)
    if (owner.qingxiPhaseKey !== phaseKey) {
        owner.qingxiPhaseKey = phaseKey
        owner.qingxiTargets = []
    }
    const used = owner.qingxiTargets ?? []
    if (used.includes(idx)) return { error: `本阶段已对【${getGeneralName(target)}】发动过【轻袭】` }
    owner.qingxiTargets = [...used, idx]
    // 弃到手牌与目标相同：弃哪几张由发动者自己挑，挑完再结算视为出的【杀】
    const qxDrop = owner.hand.length - target.hand.length
    if (pushPickOwnCardAsk(state, owner, {
        skillId: 'qingxi_discard',
        skillName: '轻袭',
        description: `【轻袭】选择${qxDrop}张手牌弃置（与【${getGeneralName(target)}】手牌数相同）`,
        count: qxDrop,
        allowEquip: false,
        extraContext: { qingxi_discard_targetIndex: idx },
    })) return
    return useVirtualSlash(state, owner, idx, {
        noRange: true,
        noLimit: true,
        label: '【轻袭】',
        onCreated: (vc) => { vc.stab = true },
    })
}

export const chooseQingxiTarget: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = data.targetIndex === undefined ? undefined : state.generals[data.targetIndex]
    if (!target?.alive) return
    return executeQingxi(state, general, target)
}

// 轻袭的弃牌落地：由发动者点的牌落地，然后视为对其使用【杀】
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'qingxi_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const dropped: Card[] = []
    for (const id of picked.ids) {
        const at = general.hand.findIndex((c) => c.id === id)
        if (at < 0) continue
        dropped.push(...general.hand.splice(at, 1))
    }
    const targetIdx = skillPendingCtx(pending, 'qingxi_discard').qingxi_discard_targetIndex
    if (dropped.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【轻袭】弃置${dropped.map(c => cardFullName(c)).join('、')}`)
    }
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) return
    return useVirtualSlash(state, general, targetIdx!, {
        noRange: true,
        noLimit: true,
        label: '【轻袭】',
        onCreated: (vc) => { vc.stab = true },
    })
}) as ResponseHandler)


export const chooseJinmieTarget: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = data.targetIndex === undefined ? undefined : state.generals[data.targetIndex]
    if (!target?.alive) return
    return executeJinmie(state, general, target)
}


export function executeJinmie(
    state: GameState,
    owner: GeneralInstance,
    target: GeneralInstance,
): { error: string } | void {
    const idx = indexOfGeneral(state, target)
    if (!target.alive || target === owner) return { error: '目标无效' }
    if (target.hand.length <= owner.hand.length) return { error: '目标手牌数不大于你' }
    if (owner.jinmiePhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【烬灭】' }
    owner.jinmiePhaseKey = currentPhaseKey(state)
    owner.skillsUsedThisTurn.push('xuyou_sp_jinmie')
    return useVirtualSlash(state, owner, idx, {
        noRange: true,
        noLimit: true,
        nature: 'fire',
        label: '【烬灭】',
        onCreated: (vc) => { vc.jinmieUserIndex = indexOfGeneral(state, owner) },
    })
}


// ═════════════════════════════════════════════════════════════
// 星董卓 / 谋戏志才 / 周不疑
// ═════════════════════════════════════════════════════════════

/** 已损失的体力值，雄进 X 的取值范围：1 – 3 */
export function xiongjinLostHp(general: GeneralInstance): number {
    return Math.min(3, Math.max(1, general.maxHp - general.hp))
}


export const confirmXiongjinSelf: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    if (!general.alive || !hasSkill(general, 'dongzhuo_xing_xiongjin')) return
    const x = xiongjinLostHp(general)
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    general.xiongjinDiscardKind = 'nonbasic'
    general.xiongjinDiscardTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【雄进】摸${drawn.length}张牌，本回合弃牌阶段开始时弃置所有非基本牌`)
}


export const confirmXiongjinOther: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const targetIdx = ctx.dongzhuo_xing_xiongjin_drawTargetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!general.alive || !hasSkill(general, 'dongzhuo_xing_xiongjin')) return
    if (!target?.alive || target === general) return
    const x = xiongjinLostHp(general)
    const drawn = drawForGeneral(state, target, x)
    target.hand.push(...drawn)
    target.xiongjinDiscardKind = 'basic'
    target.xiongjinDiscardTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【雄进】令【${getGeneralName(target)}】摸${drawn.length}张牌，本回合弃牌阶段开始时其弃置所有基本牌`)
}


export const confirmBaoxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const mode = ctx.dongzhuo_xing_baoxi_mode as 'duel' | 'slash' | undefined
    if (!mode) return
    if (!general.alive || general.maxHp <= 0 || general.hand.length === 0) return
    if (baoxiTargetCandidates(state, general, mode).length === 0) return
    askPickCard(state, general, 'dongzhuo_xing_baoxi_pick', '暴袭',
        '选择一张手牌作为转化牌', { count: 1, mode: 'discard', extra: { dongzhuo_xing_baoxi_mode: mode } })
}


export const pickBaoxiCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const cardId = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    if (!cardId || !general.hand.some(c => c.id === cardId)) return { error: '请选择一张手牌' }
    const mode = ctx.dongzhuo_xing_baoxi_mode as 'duel' | 'slash' | undefined
    if (!mode) return
    const candidates = baoxiTargetCandidates(state, general, mode)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'dongzhuo_xing_baoxi_target', '暴袭',
        mode === 'duel' ? '选择【决斗】的目标' : '选择【杀】的目标',
        candidates, { dongzhuo_xing_baoxi_mode: mode, dongzhuo_xing_baoxi_cardId: cardId })
}


export const chooseBaoxiTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const targetIdx = data.targetIndex
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    const mode = ctx.dongzhuo_xing_baoxi_mode as 'duel' | 'slash' | undefined
    const cardId = ctx.dongzhuo_xing_baoxi_cardId
    if (!target?.alive || !mode || !cardId) return
    if (!baoxiTargetCandidates(state, general, mode).includes(targetIdx!)) return { error: '目标无效' }
    if (!general.hand.some(c => c.id === cardId)) return { error: '手牌中没有此牌' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return
    if (general.maxHp <= 0) return
    reduceMaxHp(state, general, '【暴袭】代价')
    if (mode === 'duel') {
        const duelCard: Card = {
            id: `virtual_baoxi_duel_${state.log.length}_${targetIdx}`,
            suit: detached.suit,
            value: detached.value,
            category: CardCategory.TRICK,
            name: TrickCardName.DUEL,
            trickType: TrickType.INSTANT,
            virtual: true,
        }
        virtualCardRegistry.set(duelCard.id, duelCard)
        addLog(state, `【${getGeneralName(general)}】【暴袭】将${cardFullName(detached)}当【决斗】对【${getGeneralName(target)}】使用`)
        return handleTrickCard(state, general, duelCard, -1, [target])
    }
    useVirtualSlash(state, general, targetIdx!, {
        noLimit: true,
        label: '【暴袭】',
        onCreated: (vc) => { vc.suit = detached.suit; vc.value = detached.value },
    })
}


export const confirmXinchuan: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    if (!general.alive || !hasSkill(general, 'xizhicai_mou_xinchuan')) return
    const x = 4 - turnDiscardSuitCount(state)
    if (x <= 0) return
    const candidates = state.generals.map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive).map(({ idx }) => idx)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'xizhicai_mou_xinchuan_target', '薪传',
        `选择先摸${x}张牌的角色`, candidates, {xizhicai_mou_xinchuan_drawCount: x })
}


export const chooseXinchuanTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = data.targetIndex === undefined ? undefined : state.generals[data.targetIndex]
    const x = ctx.xizhicai_mou_xinchuan_drawCount as number | undefined
    if (!target?.alive || !x || x <= 0) return
    let current = target
    let drawn = 0
    while (drawn < x && current.alive) {
        const got = drawForGeneral(state, current, 1)
        current.hand.push(...got)
        drawn += got.length
        if (got.length === 0) break
        if (current.hand.length === current.hp) {
            const next = getDirectionalTargets(state, current, 'counterclockwise')[0]
            if (!next) break
            current = next
        }
    }
    if (drawn === 0) return
    addLog(state, `【薪传】依次摸${drawn}张牌，当前由【${getGeneralName(current)}】依次弃牌`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, current),
        context: {
            skillId: 'xizhicai_mou_xinchuan_discard', skillName: '薪传',
            description: `依次弃置${x}张牌`, count: 1, mode: 'discard',
            xizhicai_mou_xinchuan_drawCount: x, xizhicai_mou_xinchuan_done: 0,
        },
    })
}


export const pickXinchuanDiscard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const x = (ctx.xizhicai_mou_xinchuan_drawCount as number | undefined) ?? 0
    const done = (ctx.xizhicai_mou_xinchuan_done as number | undefined) ?? 0
    const cardId = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    if (data.action !== 'decline' && cardId) {
        const removed = removeCardFromHandOrEquip(state, general, cardId)
        if ('error' in removed) return removed
        addLog(state, `【${getGeneralName(general)}】【薪传】弃置${cardFullName(removed)}`)
    }
    let current = general
    if (current.hand.length === current.hp) {
        const next = getDirectionalTargets(state, current, 'counterclockwise')[0]
        if (next) current = next
    }
    const nextDone = done + 1
    if (nextDone >= x || !current.alive) return
    if (current.hand.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, current),
        context: {
            skillId: 'xizhicai_mou_xinchuan_discard', skillName: '薪传',
            description: `依次弃置${x}张牌`, count: 1, mode: 'discard',
            xizhicai_mou_xinchuan_drawCount: x, xizhicai_mou_xinchuan_done: nextDone,
        },
    })
}


/**
 * 虚拟锦囊的目标询问。kind 区分金烬 / 十计，决定响应 handler 与结束方式。
 */
function promptVirtualTrickTargets(
    state: GameState,
    actor: GeneralInstance,
    name: TrickCardName,
    suit: CardSuit,
    value: number,
    noSelf: boolean,
    kind: 'jinjin' | 'shiji',
    extraCtx: Record<string, unknown> = {},
    targetIndices?: number[],
): void {
    const base = kind === 'jinjin'
        ? { xizhicai_mou_jinjin_name: name, xizhicai_mou_jinjin_suit: suit, xizhicai_mou_jinjin_value: value, ...extraCtx }
        : { zhoubuyi_shiji_name: name, zhoubuyi_shiji_suit: suit, zhoubuyi_shiji_value: value, ...extraCtx }
    if (name === TrickCardName.DRAW_TWO || AOE_VIRTUAL_TRICKS.includes(name)) {
        executeVirtualTrick(state, actor, name, suit, value, [], noSelf)
        return
    }
    // 单动作协议：目标已随技能动作一起提交，不再二次询问
    if (targetIndices && targetIndices.length > 0) {
        if (name === TrickCardName.BORROW_SWORD) {
            const holderIdx = targetIndices[0]
            const victimIdx = targetIndices[1]
            const holder = state.generals[holderIdx]
            const victim = victimIdx === undefined ? undefined : state.generals[victimIdx]
            if (!holder?.alive || !holder.equip.weapon || !victim?.alive || victim === holder) return
            executeVirtualTrick(state, actor, name, suit, value, [holderIdx, victimIdx], noSelf)
            return
        }
        const directCands = virtualTrickTargetCandidates(state, actor, name, noSelf)
        const directTargets = targetIndices.filter(i => directCands.includes(i)).slice(0, 2)
        if (directTargets.length === 0) return
        executeVirtualTrick(state, actor, name, suit, value, directTargets, noSelf)
        return
    }
    if (name === TrickCardName.BORROW_SWORD) {
        const holders = borrowHolderCandidates(state, actor, noSelf)
        if (holders.length === 0) return
        askChooseTarget(state, actor, `${kind === 'jinjin' ? 'xizhicai_mou_jinjin' : 'zhoubuyi_shiji'}_holder`,
            kind === 'jinjin' ? '金烬' : '十计', '选择持有武器的角色（其须对另一名角色使用【杀】）',
            holders, { ...base, virtualTrickNoSelf: noSelf })
        return
    }
    const candidates = virtualTrickTargetCandidates(state, actor, name, noSelf)
    if (candidates.length === 0) return
    const multi = name === TrickCardName.IRON_CHAIN
    askChooseTarget(state, actor, `${kind === 'jinjin' ? 'xizhicai_mou_jinjin' : 'zhoubuyi_shiji'}_target`,
        kind === 'jinjin' ? '金烬' : '十计',
        multi ? '选择至多两名角色' : `选择【${name}】的目标`,
        candidates, { ...base, virtualTrickNoSelf: noSelf, ...(multi ? { multi: true, maxPicks: 2 } : {}) })
}


/** 从当前待响应上下文还原金烬 / 十计声明的锦囊 */
function virtualTrickCtx(pending: PendingResponse): {
    kind: 'jinjin' | 'shiji'
    name: TrickCardName
    suit: CardSuit
    value: number
    noSelf: boolean
} | undefined {
    const ctx = pendingCtx(pending)
    const skillId = ctx.skillId ?? ''
    const kind = skillId.startsWith('xizhicai_mou_jinjin') ? 'jinjin' : 'shiji'
    const name = (kind === 'jinjin' ? ctx.xizhicai_mou_jinjin_name : ctx.zhoubuyi_shiji_name) as TrickCardName | undefined
    const suit = (kind === 'jinjin' ? ctx.xizhicai_mou_jinjin_suit : ctx.zhoubuyi_shiji_suit) as CardSuit | undefined
    const value = (kind === 'jinjin' ? ctx.xizhicai_mou_jinjin_value : ctx.zhoubuyi_shiji_value) as number | undefined
    if (!name || suit === undefined || value === undefined) return undefined
    return { kind, name, suit, value, noSelf: ctx.virtualTrickNoSelf === true }
}


export const chooseVirtualTrickSingleTarget: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const info = virtualTrickCtx(pending)
    if (!info) return
    // 借刀杀人：第二段目标（持刀者已保存在上下文里）
    const ctx = pendingCtx(pending)
    const holderField = info.kind === 'jinjin' ? 'jinjinHolderIndex' : 'zhoubuyi_shiji_holderIndex'
    const holderIdx = ctx[holderField] as number | undefined
    if (holderIdx !== undefined) {
        if (info.name !== TrickCardName.BORROW_SWORD) return
        const holder = state.generals[holderIdx]
        const victimIdx = data.targetIndex
        const victim = victimIdx === undefined ? undefined : state.generals[victimIdx]
        if (!holder?.alive || !victim?.alive || holder === victim) return { error: '目标无效' }
        executeVirtualTrick(state, general, info.name, info.suit, info.value,
            [holderIdx, victimIdx!], info.noSelf)
        return
    }
    const indices = data.targetIndices
        ?? (data.targetIndex !== undefined ? [data.targetIndex] : [])
    const candidates = virtualTrickTargetCandidates(state, general, info.name, info.noSelf)
    const targets = indices.filter(i => candidates.includes(i))
    if (targets.length === 0) return { error: '目标无效' }
    if (info.name !== TrickCardName.IRON_CHAIN && targets.length !== 1) return { error: '需要指定一名目标' }
    if (targets.length > 2) return { error: '最多指定两名目标' }
    executeVirtualTrick(state, general, info.name, info.suit, info.value,
        targets.slice(0, 2), info.noSelf)
}


export const chooseVirtualTrickHolder: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const info = virtualTrickCtx(pending)
    const holderIdx = data.targetIndex
    const holder = holderIdx === undefined ? undefined : state.generals[holderIdx]
    if (!info || !holder?.alive || !holder.equip.weapon) return
    const noSelf = info.noSelf
    const victims = state.generals.map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && g !== holder && !isZhichiImmune(state, g)
            && (!noSelf || g !== general)
            && getAttackRange(holder, g, state.generals).inRange)
        .map(({ idx }) => idx)
    if (victims.length === 0) return
    const kind = info.kind
    const holderField = kind === 'jinjin' ? 'jinjinHolderIndex' : 'zhoubuyi_shiji_holderIndex'
    askChooseTarget(state, general, `${kind === 'jinjin' ? 'xizhicai_mou_jinjin' : 'zhoubuyi_shiji'}_target`,
        kind === 'jinjin' ? '金烬' : '十计', '选择被要求使用【杀】的角色', victims, {
            [`${kind}Name`]: info.name,
            [`${kind}Suit`]: info.suit,
            [`${kind}Value`]: info.value,
            [holderField]: holderIdx,
            virtualTrickNoSelf: noSelf,
        })
}


/** 金烬：移出本回合弃牌堆中不同花色的牌，声明并视为使用普通锦囊 */
export function applyJinjinCards(
    state: GameState,
    general: GeneralInstance,
    name: TrickCardName,
    ids: string[],
    targetIndices?: number[],
): { error: string } | void {
    if (!hasSkill(general, 'xizhicai_mou_jinjin')) return { error: '你没有此技能' }
    if (![...VIRTUAL_TRICK_NAMES, TrickCardName.DRAW_TWO].includes(name)) {
        return { error: '不能声明此牌名' }
    }
    if (!virtualTrickUsable(state, general, name, false)) return { error: '当前不能使用此普通锦囊' }
    const pool = getCentralCards(state)
    const picked: Card[] = []
    for (const id of [...new Set(ids)]) {
        const card = pool.find(c => c.id === id)
        if (card) picked.push(card)
    }
    if (picked.length === 0) return { error: '请选择至少一张牌' }
    if (new Set(picked.map(c => c.suit)).size !== picked.length) {
        return { error: '所选牌的花色必须互不相同' }
    }
    const gone = new Set(picked.map(c => c.id))
    for (let i = state.discard.length - 1; i >= 0; i--) {
        if (gone.has(state.discard[i].id)) state.discard.splice(i, 1)
    }
    for (const card of picked) clearCentralMark(card)
    general.jinjinCards = [...(general.jinjinCards ?? []), ...picked]
    general.lostSkills = [...(general.lostSkills ?? []), 'xizhicai_mou_jinjin']
    addLog(state, `【${getGeneralName(general)}】【金烬】移出${picked.map(c => cardFullName(c)).join('、')}，失去【金烬】`)
    promptVirtualTrickTargets(state, general, name, picked[0].suit, picked[0].value, false, 'jinjin', {}, targetIndices)
    return
}


export const chooseJinjinName: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = data.action
    if (!action || action === 'decline') return
    const name = action as TrickCardName
    if (!hasSkill(general, 'xizhicai_mou_jinjin')) return
    if (![...VIRTUAL_TRICK_NAMES, TrickCardName.DRAW_TWO].includes(name)) return { error: '不能声明此牌名' }
    const pool = getCentralCards(state)
    if (pool.length === 0 || !virtualTrickUsable(state, general, name, false)) return
    const maxPicks = new Set(pool.map(c => c.suit)).size
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xizhicai_mou_jinjin_pick', skillName: '金烬',
            description: `移出本回合弃牌堆中任意张不同花色的牌（至少一张，至多${maxPicks}张）`,
            count: maxPicks, minCount: 1, maxPicks, mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            xizhicai_mou_jinjin_name: name,
        },
    })
}


export const chooseJinjinCards: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const name = ctx.xizhicai_mou_jinjin_name as TrickCardName | undefined
    if (!name) return
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => !!id))]
    return applyJinjinCards(state, general, name, ids, data.targetIndices)
}


export const chooseJinjinReturnTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.jinjinOwnerIndex as number | undefined) ?? -1]
    const target = data.targetIndex === undefined ? undefined : state.generals[data.targetIndex]
    if (!owner || !target?.alive) return
    const cards = owner.jinjinCards ?? []
    owner.jinjinCards = []
    if (cards.length > 0) {
        target.hand.push(...cards)
        triggerLiangyin(state, 'in')
    }
    target.acquiredSkills = [...new Set([...(target.acquiredSkills ?? []), 'xizhicai_mou_jinjin'])]
    if (target === owner) {
        owner.lostSkills = (owner.lostSkills ?? []).filter(id => id !== 'xizhicai_mou_jinjin')
    }
    addLog(state, `【${getGeneralName(target)}】获得【金烬】移出的${cards.length}张牌和技能【金烬】`)
    advanceTurnGuarded(state)
}


// ── 十计 ────────────────────────────────────────────────────

// 十计：不能指定自己为目标，因此五谷丰登/桃园结义（默认目标包含自己且无法排除）不可声明；
// 无中生有（默认目标为自己）、无懈可击（没有目标角色）也不在 VIRTUAL_TRICK_NAMES 中。
export const SHIJI_TRICK_NAMES: TrickCardName[] = VIRTUAL_TRICK_NAMES.filter(
    n => n !== TrickCardName.PEACH_GARDEN && n !== TrickCardName.HARVEST,
)


export const confirmShiji: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = data.action
    if (!action || action === 'decline') {
        advanceTurnGuarded(state)
        return
    }
    const name = action as TrickCardName
    if (!SHIJI_TRICK_NAMES.includes(name)) return
    const endingIdx = ctx.zhoubuyi_shiji_endingIndex as number | undefined
    const ending = endingIdx === undefined ? undefined : state.generals[endingIdx]
    if (!general.alive || !ending?.alive) {
        advanceTurnGuarded(state)
        return
    }
    if (ending.hand.length === 0 && equipCountOf(ending) === 0) {
        advanceTurnGuarded(state)
        return
    }
    general.shijiNames = [...(general.shijiNames ?? []), name]
    askPickCard(state, ending, 'zhoubuyi_shiji_use', '十计',
        `选择一张牌当【${name}】使用（不能指定自己为目标）`,
        {
            count: 1, mode: 'discard',
            extra: {
                zhoubuyi_shiji_name: name,
                zhoubuyi_shiji_endingIndex: endingIdx,
                allowEquip: true,
            },
        })
}


export const pickShijiCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        advanceTurnGuarded(state)
        return
    }
    const cardId = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    const name = ctx.zhoubuyi_shiji_name as TrickCardName | undefined
    const endingIdx = ctx.zhoubuyi_shiji_endingIndex as number | undefined
    if (!cardId || !name || endingIdx === undefined) return { error: '请选择一张牌' }
    if (state.generals[endingIdx] !== general) return { error: '只能使用自己的牌' }
    if (!general.hand.some(c => c.id === cardId) && !Object.values(general.equip).some(c => c?.id === cardId)) {
        return { error: '找不到该牌' }
    }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return detached
    // 锦囊结算可能压入无懈等响应；结束后由自动节点收尾推进回合
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: endingIdx,
        context: { skillId: 'zhoubuyi_shiji_finish', skillName: '十计', autoExecute: true },
    })
    addLog(state, `【${getGeneralName(general)}】【十计】将${cardFullName(detached)}当【${name}】使用`)
    promptVirtualTrickTargets(state, general, name, detached.suit, detached.value, true, 'shiji')
}


/** 四论：四张牌全部处置完（或中途无牌可处置）后继续流程 */
function finishSilun(state: GameState, owner: GeneralInstance, prep: boolean): void {
    owner.zhoubuyi_silun_remaining = 0
    if (prep && state.turnPhase === TurnPhase.TURN_START && state.pendingResponseQueue.length === 0) {
        continueFromPrepPhase(state)
    }
}


function silunNextStep(state: GameState, owner: GeneralInstance, prep: boolean): void {
    if (!owner.alive) return
    const remaining = owner.zhoubuyi_silun_remaining ?? 0
    if (remaining <= 0) {
        finishSilun(state, owner, prep)
        return
    }
    if (owner.hand.length === 0 && equipCountOf(owner) === 0) {
        finishSilun(state, owner, prep)
        return
    }
    askPickCard(state, owner, 'zhoubuyi_silun_pick', '四论',
        '选择一张牌置于场上、牌堆顶或牌堆底',
        { count: 1, mode: 'discard', extra: { zhoubuyi_silun_prep: prep, allowEquip: true } })
}


export const confirmSilun: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const prep = ctx.zhoubuyi_silun_prep === true
    if (data.action === 'decline') {
        if (prep && state.turnPhase === TurnPhase.TURN_START && state.pendingResponseQueue.length === 0) {
            continueFromPrepPhase(state)
        }
        return
    }
    if (!general.alive || !hasSkill(general, 'zhoubuyi_silun')) return
    const drawn = drawForGeneral(state, general, 4)
    general.hand.push(...drawn)
    general.zhoubuyi_silun_remaining = 4
    addLog(state, `【${getGeneralName(general)}】【四论】摸${drawn.length}张牌`)
    silunNextStep(state, general, prep)
}


/** 四论：该牌能否“置于场上”，以及对应模式 */
function silunFieldMode(state: GameState, card: Card): { equip: boolean; delay: boolean } {
    if (card.category === CardCategory.EQUIPMENT && card.equipSlot) {
        const canEquip = state.generals.some(g => g.alive
            && !(g.abolishedSlots ?? []).includes(card.equipSlot!)
            && !g.equip[card.equipSlot!])
        return { equip: canEquip, delay: false }
    }
    if (card.trickType === TrickType.DELAYED) {
        const canDelay = state.generals.some(g => g.alive && !g.abolishedJudgeZone
            && !g.judgeZone.some(c => c.name === card.name))
        return { equip: false, delay: canDelay }
    }
    return { equip: false, delay: false }
}


export const pickSilunCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const prep = ctx.zhoubuyi_silun_prep === true
    if (data.action === 'decline') {
        finishSilun(state, general, prep)
        return
    }
    const cardId = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    const card = cardId
        ? general.hand.find(c => c.id === cardId)
            ?? Object.values(general.equip).find(c => c?.id === cardId)
        : undefined
    if (!card) return { error: '请选择一张牌' }
    const field = silunFieldMode(state, card)
    const options = [
        ...(field.equip || field.delay ? [{ action: 'field', label: '置于场上' }] : []),
        { action: 'top', label: '置于牌堆顶' },
        { action: 'bottom', label: '置于牌堆底' },
    ]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhoubuyi_silun_place', skillName: '四论',
            description: `选择${cardFullName(card)}的去处`,
            options,
            zhoubuyi_silun_cardId: card.id,
            zhoubuyi_silun_prep: prep,
            zhoubuyi_silun_fieldEquip: field.equip,
            zhoubuyi_silun_fieldDelay: field.delay,
        },
    })
}


/** 四论放置：执行放置并复原装备区牌数变化的角色 */
function placeSilunCard(
    state: GameState,
    owner: GeneralInstance,
    cardId: string,
    dest: 'top' | 'bottom' | 'equip' | 'delay',
    targetIdx: number | undefined,
    prep: boolean,
): void {
    const before = state.generals.map(equipCountOf)
    const detached = detachCardFromHandOrEquip(state, owner, cardId)
    if ('error' in detached) {
        finishSilun(state, owner, prep)
        return
    }
    const card = detached
    if (dest === 'top') {
        state.deck.unshift(card)
        addLog(state, `【${getGeneralName(owner)}】【四论】将${cardFullName(card)}置于牌堆顶`)
    } else if (dest === 'bottom') {
        state.deck.push(card)
        addLog(state, `【${getGeneralName(owner)}】【四论】将${cardFullName(card)}置于牌堆底`)
    } else {
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        if (!target?.alive) {
            state.deck.unshift(card)
            addLog(state, `【${getGeneralName(owner)}】【四论】目标无效，将${cardFullName(card)}置于牌堆顶`)
        } else if (dest === 'equip' && card.equipSlot) {
            target.equip[card.equipSlot] = card
            addLog(state, `【${getGeneralName(owner)}】【四论】将${cardFullName(card)}置于【${getGeneralName(target)}】的装备区`)
        } else {
            target.judgeZone.push(card)
            addLog(state, `【${getGeneralName(owner)}】【四论】将${cardFullName(card)}置于【${getGeneralName(target)}】的判定区`)
        }
    }
    for (let i = 0; i < state.generals.length; i++) {
        const g = state.generals[i]
        if (!g.alive || equipCountOf(g) === before[i]) continue
        if (g.flipped) flipGeneral(state, g, '四论')
        tryResetChain(state, g, '四论')
    }
    owner.zhoubuyi_silun_remaining = Math.max(0, (owner.zhoubuyi_silun_remaining ?? 0) - 1)
    silunNextStep(state, owner, prep)
}


export const chooseSilunPlace: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const prep = ctx.zhoubuyi_silun_prep === true
    const cardId = ctx.zhoubuyi_silun_cardId as string | undefined
    if (!cardId) {
        finishSilun(state, general, prep)
        return
    }
    const card: Card | undefined = general.hand.find(c => c.id === cardId)
        ?? Object.values(general.equip).find(c => c?.id === cardId)
    if (!card) {
        finishSilun(state, general, prep)
        return
    }
    const action = (data.action as string | undefined) ?? 'top'
    if (action === 'field') {
        if (ctx.zhoubuyi_silun_fieldEquip === true && card.equipSlot) {
            const candidates = state.generals.map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive
                    && !(g.abolishedSlots ?? []).includes(card.equipSlot!)
                    && !g.equip[card.equipSlot!])
                .map(({ idx }) => idx)
            if (candidates.length === 0) {
                placeSilunCard(state, general, cardId, 'top', undefined, prep)
                return
            }
            askChooseTarget(state, general, 'zhoubuyi_silun_field', '四论',
                `选择${cardFullName(card)}的装备目标`, candidates,
                { zhoubuyi_silun_cardId: cardId, zhoubuyi_silun_prep: prep, zhoubuyi_silun_fieldEquip: true })
            return
        }
        if (ctx.zhoubuyi_silun_fieldDelay === true) {
            const candidates = state.generals.map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive && !g.abolishedJudgeZone
                    && !g.judgeZone.some(c => c.name === card.name))
                .map(({ idx }) => idx)
            if (candidates.length === 0) {
                placeSilunCard(state, general, cardId, 'top', undefined, prep)
                return
            }
            askChooseTarget(state, general, 'zhoubuyi_silun_field', '四论',
                `选择${cardFullName(card)}的判定目标`, candidates,
                { zhoubuyi_silun_cardId: cardId, zhoubuyi_silun_prep: prep, zhoubuyi_silun_fieldDelay: true })
            return
        }
        placeSilunCard(state, general, cardId, 'top', undefined, prep)
        return
    }
    placeSilunCard(state, general, cardId, action === 'bottom' ? 'bottom' : 'top', undefined, prep)
}


export const chooseSilunField: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const prep = ctx.zhoubuyi_silun_prep === true
    const cardId = ctx.zhoubuyi_silun_cardId as string | undefined
    const targetIdx = data.targetIndex
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!cardId || !target?.alive) {
        finishSilun(state, general, prep)
        return
    }
    const dest = ctx.zhoubuyi_silun_fieldEquip === true ? 'equip' : 'delay'
    placeSilunCard(state, general, cardId, dest, targetIdx, prep)
}


// ── 蒋干：伪诚 / 盗书 ─────────────────────────────────────────

/** 伪诚（蒋干）：手牌被其他角色获得后，摸一张牌 */
export function confirmWeicheng(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【伪诚】`)
        return
    }
    if (!general.alive) return
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【伪诚】，摸${drawn.length}张牌`)
}


/** 盗书：选择目标后获得其一张手牌，并按花色结算 */
export function chooseDaoshuTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【盗书】`)
        return
    }
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!candidates.includes(idx)) return { error: '目标无效' }
    const target = state.generals[idx]
    if (!target?.alive || target.hand.length === 0) return { error: '目标没有手牌' }
    const gained = target.hand.splice(randomInt(target.hand.length), 1)[0]
    checkTuntian(state, target)
    triggerLianying(state, target)
    general.hand.push(gained)
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), gained.id])]
    addLog(state, `【${getGeneralName(general)}】【盗书】获得了【${getGeneralName(target)}】的${cardFullName(gained)}`)
    if (String(gained.suit) === String(ctx.jianggan_daoshu_target_suit)) {
        addLog(state, `【${getGeneralName(general)}】【盗书】花色相同，对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, general, target, 1)
        return
    }
    general.jianggan_daoshu_phaseKey = (ctx.jianggan_daoshu_phaseKey as string | undefined) ?? currentPhaseKey(state)
    const giveable = general.hand.filter(c => String(c.suit) !== String(gained.suit))
    if (giveable.length === 0) {
        general.revealedCardIds = [...new Set([
            ...(general.revealedCardIds ?? []),
            ...general.hand.map(c => c.id),
        ])]
        addLog(state, `【${getGeneralName(general)}】【盗书】没有其他花色的手牌，展示所有手牌`)
        return
    }
    askPickCard(state, general, 'jianggan_daoshu_give', '盗书',
        `交给【${getGeneralName(target)}】一张不为${suitSymbol(gained.suit)}花色的手牌`,
        { count: 1, mode: 'discard', candidateCardIds: giveable.map(c => c.id),
            extra: { jianggan_daoshu_targetIndex: idx, jianggan_daoshu_cardSuit: gained.suit } })
}


/** 盗书：选择交给目标的手牌 */
export function pickDaoshuGive(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const ids = data.cardIds ?? (data.cardId ? [data.cardId] : [])
    const card = ids.length > 0 ? general.hand.find(c => c.id === ids[0]) : undefined
    if (!card) return { error: '请选择一张手牌' }
    if (String(card.suit) === String(ctx.jianggan_daoshu_cardSuit)) return { error: '须为其他花色的手牌' }
    const targetIdx = (ctx.jianggan_daoshu_targetIndex as number | undefined) ?? -1
    const target = state.generals[targetIdx]
    state.pendingResponseQueue.shift()
    if (!target?.alive) return
    general.hand.splice(general.hand.indexOf(card), 1)
    target.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【盗书】交给【${getGeneralName(target)}】${cardFullName(card)}`)
}


export const confirmFuning: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【抚宁】`)
        return
    }
    if (!general.alive || !hasSkill(general, 'zhaoyan_sp_funing')) return
    if (general.funingTurn !== state.turnSerial) {
        general.funingTurn = state.turnSerial
        general.funingCount = 0
    }
    general.funingCount = (general.funingCount ?? 0) + 1
    const x = general.funingCount
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【抚宁】，摸${drawn.length}张牌，须弃置${x}张牌`)
    const equipCount = Object.values(general.equip).filter(Boolean).length
    const discardCount = Math.min(x, general.hand.length + equipCount)
    if (discardCount === 0) return
    askPickCard(state, general, 'zhaoyan_sp_funing_discard', '抚宁',
        `弃置${discardCount}张牌（X=${x}）`, {
            count: discardCount, mode: 'discard',
            extra: {
                allowEquip: true,
                zhaoyan_sp_funing_discardCount: discardCount,
            },
        })
}


export const pickFuningDiscard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const rawIds = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(rawIds)]
    const expected = (ctx.zhaoyan_sp_funing_discardCount as number | undefined) ?? ids.length
    if (ids.length !== expected) return { error: `须弃置${expected}张牌` }
    for (const id of ids) {
        if (!findCardInHandOrEquip(general, id)) return { error: '找不到该牌' }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const cards: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) return detached
        cards.push(detached)
    }
    enterDiscardPile(state, ...cards)
    if (cards.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【抚宁】弃置${cards.map(c => cardFullName(c)).join('、')}`)
    }
}


/** 秉纪：选择视为使用的牌，然后选择目标（已提前点好目标时一步结算） */
export function chooseBingjiCard(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    if (action !== 'peach' && action !== 'slash') return { error: '请选择【桃】或【杀】' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const selfIdx = indexOfGeneral(state, general)
    let candidates: number[]
    if (action === 'peach') {
        candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== selfIdx && g.hp < g.maxHp)
            .map(({ i }) => i)
    } else {
        // 原文只写「不计入次数限制的【杀】」，仍须在攻击范围内（与 bingjiHandler 的选项过滤一致）
        candidates = virtualSlashTargetIndices(state, general)
            .filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
    }
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【秉纪】没有合法目标`)
        return
    }
    // 发动时就点好了目标：不再弹“选择目标”
    const prePicked = (data.targetIndices ?? []).filter(i => candidates.includes(i))
    if (prePicked.length === 1) {
        applyBingjiTarget(state, general, action, prePicked[0])
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'zhaoyan_sp_bingji_target',
            skillName: '秉纪',
            description: action === 'peach' ? '视为使用【桃】，选择目标' : '视为使用【杀】，选择目标',
            candidateIndices: candidates,
            zhaoyan_sp_bingji_asCard: action,
            zhaoyan_sp_bingji_suit: ctx.zhaoyan_sp_bingji_suit as CardSuit | undefined,
        },
    })
}

/** 秉纪：把【桃】/【杀】真正落到目标身上（选项直连与二次选目标共用） */
function applyBingjiTarget(
    state: GameState,
    general: GeneralInstance,
    as: 'peach' | 'slash',
    idx: number,
): { error: string } | void {
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    if (as === 'peach') {
        if (target.hp >= target.maxHp) return { error: '目标体力已满' }
        addLog(state, `【${getGeneralName(general)}】【秉纪】视为对【${getGeneralName(target)}】使用【桃】`)
        recoverHp(state, target, 1)
        return
    }
    // 原文「不计入次数限制的【杀】」：不计次数，但保留距离校验
    useVirtualSlash(state, general, idx, { label: '【秉纪】', noLimit: true })
}

/** 秉纪：对目标结算视为使用的【桃】/【杀】 */
export function chooseBingjiTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) return { error: '请选择目标' }
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!candidates.includes(idx)) return { error: '目标无效' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    return applyBingjiTarget(state, general, ctx.zhaoyan_sp_bingji_asCard === 'peach' ? 'peach' : 'slash', idx)
}


export const confirmTongxie: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【同协】`)
        return
    }
    if (!general.alive || !hasSkill(general, 'zhaoyan_tongxie')) return
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhaoyan_tongxie_targets',
            skillName: '同协',
            description: '选择至多两名其他角色获得“协”标记',
            candidateIndices: candidates,
            multi: true,
        },
    })
}


/** 同协：选定“协”角色，令手牌唯一最少者摸一张牌 */
export function chooseTongxieTargets(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const singleIdx = data.targetIndex as number | undefined
    const multiIdx = data.targetIndices as number[] | undefined
    const picked = [...new Set(multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))]
    if (picked.length > 2) return { error: '至多选择两名其他角色' }
    if (picked.some(i => !candidates.includes(i))) return { error: '目标无效' }
    const selfIdx = indexOfGeneral(state, general)
    const seats = [selfIdx, ...picked]
    for (const i of seats) {
        const g = state.generals[i]
        if (!g?.alive) continue
        g.tongxieBy = selfIdx
        g.tongxieLostHpTurn = undefined
    }
    const markedNames = picked
        .map(i => `【${getGeneralName(state.generals[i])}】`)
        .join('')
    addLog(state, `【${getGeneralName(general)}】发动【同协】，你${markedNames ? `与${markedNames}` : ''}获得“协”标记直到你的下回合开始`)
    const counts = seats
        .map(i => ({ i, n: state.generals[i]?.hand.length ?? 0 }))
    const min = Math.min(...counts.map(c => c.n))
    const mins = counts.filter(c => c.n === min)
    if (mins.length === 1) {
        const lucky = state.generals[mins[0].i]
        if (lucky?.alive) {
            const drawn = drawForGeneral(state, lucky, 1)
            lucky.hand.push(...drawn)
            addLog(state, `【${getGeneralName(lucky)}】是“协”角色中手牌唯一最少者，摸${drawn.length}张牌`)
        }
    } else {
        addLog(state, '“协”角色中没有手牌唯一最少者，无人摸牌')
    }
}


export const confirmTongxieDamage: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const targetIdx = (ctx.zhaoyan_tongxie_damage_targetIndex as number | undefined) ?? -1
    const target = state.generals[targetIdx]
    const queue: TongxieDamageQueue = {
        candidates: (ctx.zhaoyan_tongxie_candidates as number[] | undefined) ?? [],
        pos: (ctx.zhaoyan_tongxie_candidatePos as number | undefined) ?? 0,
        targetIdx,
        attackerIdx: ctx.zhaoyan_tongxie_damage_attackerIndex as number | undefined,
        amount: (ctx.zhaoyan_tongxie_damage_amount as number | undefined) ?? 0,
        cardId: ctx.zhaoyan_tongxie_damage_cardId as string | undefined,
        resume: (ctx.zhaoyan_tongxie_damage_opts as DamageOpts | undefined) ?? {},
    }
    if (data.action === 'confirm') {
        if (!general.alive || !target?.alive) return
        general.tongxieLostHpTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【同协】失去1点体力，防止【${getGeneralName(target)}】受到的${queue.amount}点伤害`)
        loseHp(state, general, 1)
        return
    }
    if (pushTongxieDamageAsk(state, queue)) return
    const attacker = queue.attackerIdx === undefined ? null : state.generals[queue.attackerIdx]
    if (target?.alive) {
        dealDamage(state, attacker, target, queue.amount, queue.cardId, queue.resume)
    }
}


function resumeAfterXianying(state: GameState): void {
    if (state.turnPhase === TurnPhase.TURN_START && state.pendingResponseQueue.length === 0) {
        continueFromPrepPhase(state)
    }
}


export const confirmXianying: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        resumeAfterXianying(state)
        return
    }
    if (!general.alive || !hasSkill(general, 'qinlang_xianying')) return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【贤膺】，摸${drawn.length}张牌`)
    const round = state.roundSerial ?? 0
    if (general.xianyingRound !== round) {
        general.xianyingRound = round
        general.qinlang_xianying_discardCounts = []
    }
    const counts = general.qinlang_xianying_discardCounts ?? []
    // 「弃置任意张牌」的候选是手牌 + 装备区：只用 hand.length 会让「有装备没手牌」的人
    // 直接被判成「只能弃 0 张」，与 allowEquip 的意图相反
    const xianyingAreaCount = general.hand.length
        + Object.values(general.equip).filter((c) => !!c).length
    if (xianyingAreaCount === 0) {
        if (!counts.includes(0)) {
            general.qinlang_xianying_discardCounts = [...counts, 0].sort((a, b) => a - b)
            addLog(state, `【${getGeneralName(general)}】【贤膺】弃置0张牌`)
        }
        resumeAfterXianying(state)
        return
    }
    if (Array.from({ length: xianyingAreaCount + 1 }, (_, i) => i).every(n => counts.includes(n))) {
        resumeAfterXianying(state)
        return
    }
    askPickCard(state, general, 'qinlang_xianying_discard', '贤膺',
        '弃置任意张牌（不能选择本轮已弃置过的张数）', {
            count: xianyingAreaCount, mode: 'discard',
            extra: {
                minCount: 0,
                allowEquip: true,
                qinlang_xianying_discardCounts: counts,
            },
        })
}


export const pickXianyingDiscard: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const rawIds = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(rawIds)]
    const counts = general.qinlang_xianying_discardCounts ?? []
    if (counts.includes(ids.length)) {
        return { error: `本轮已以此法弃置过 ${ids.length} 张牌` }
    }
    const cards: Card[] = []
    for (const id of ids) {
        if (!findCardInHandOrEquip(general, id)) return { error: '找不到该牌' }
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) return detached
        cards.push(detached)
    }
    general.qinlang_xianying_discardCounts = [...counts, ids.length].sort((a, b) => a - b)
    if (cards.length > 0) {
        enterDiscardPile(state, ...cards)
        addLog(state, `【${getGeneralName(general)}】【贤膺】弃置${cards.map(c => cardFullName(c)).join('、')}`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【贤膺】弃置0张牌`)
    }
    const names = new Set(cards.map(c => c.name))
    if (cards.length > 0 && names.size === 1) {
        if (general.xianyingEndTurn !== state.turnSerial) {
            general.xianyingEndTurn = state.turnSerial
            general.xianyingEndCards = []
        }
        general.xianyingEndCards = [...(general.xianyingEndCards ?? []), { ...cards[0] }]
        addLog(state, `【${getGeneralName(general)}】【贤膺】弃置的牌牌名均相同，可于本回合结束时视为使用${cardFullName(cards[0])}`)
    }
    resumeAfterXianying(state)
}


/** 贤膺：该牌于回合结束时是否还能被“视为使用” */
function xianyingCardUsable(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (card.category === CardCategory.BASIC) {
        if (isSlashLikeCard(card)) {
            return virtualSlashTargetIndices(state, general)
                .some(i => getAttackRange(general, state.generals[i], state.generals).inRange)
        }
        if (card.name === BasicCardName.PEACH) {
            return general.hp < general.maxHp && !general.noRecoverUntilKill
        }
        if (card.name === BasicCardName.WINE) {
            return wineUsableThisTurn(state, general, card)
        }
        return false
    }
    if (card.category === CardCategory.EQUIPMENT) return !!card.equipSlot
    if (card.category !== CardCategory.TRICK) return false
    if (card.trickType === TrickType.DELAYED) {
        return state.generals.some(t => t.alive && t !== general && !t.abolishedJudgeZone
            && !t.judgeZone.some(c => c.name === card.name))
    }
    const name = card.name as TrickCardName
    if (name === TrickCardName.DRAW_TWO) return true
    if (name === TrickCardName.BORROW_SWORD) return borrowHolderCandidates(state, general, false).length > 0
    if (AOE_VIRTUAL_TRICKS.includes(name)) return true
    return virtualTrickTargetCandidates(state, general, name, false).length > 0
}


/** 回合结束时：询问贤膺是否使用本回合攒下的同名牌 */
export function maybeXianyingEnd(state: GameState): boolean {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, 'qinlang_xianying')) continue
        if (general.xianyingEndTurn !== state.turnSerial) continue
        const usable = (general.xianyingEndCards ?? []).filter(c => xianyingCardUsable(state, general, c))
        general.xianyingEndCards = usable
        if (usable.length === 0) {
            general.xianyingEndTurn = undefined
            continue
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'qinlang_xianying_end',
                skillName: '贤膺',
                description: `视为使用${cardFullName(usable[0])}`,
                qinlang_xianying_endCardId: usable[0].id,
            },
        })
        return true
    }
    return false
}


function removeXianyingEndCard(general: GeneralInstance, cardId: string): void {
    general.xianyingEndCards = (general.xianyingEndCards ?? []).filter(c => c.id !== cardId)
    if (general.xianyingEndCards.length === 0) general.xianyingEndTurn = undefined
}


function continueXianyingEnd(state: GameState, general: GeneralInstance): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'qinlang_xianying_end_finish',
            skillName: '贤膺',
            autoExecute: true,
        },
    })
}


function useXianyingVirtualCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    const virtual: Card = {
        ...card,
        id: `virtual_xianying_${state.log.length}_${indexOfGeneral(state, general)}`,
        virtual: true,
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(virtual.id, virtual)
    addLog(state, `【${getGeneralName(general)}】【贤膺】视为使用${cardFullName(virtual)}`)
    if (virtual.category === CardCategory.EQUIPMENT && virtual.equipSlot) {
        const slot = virtual.equipSlot
        const oldEquip = general.equip[slot]
        if (oldEquip) {
            clearEquipSlot(state, general, slot)
            pushReplacedEquip(state, oldEquip)
            triggerXiaoji(state, general)
            triggerNishou(state, general, oldEquip)
        }
        general.equip[slot] = virtual
        triggerCongshi(state, general)
        return
    }
    const targets = targetIndices.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    const outcome = dispatchCardUse(state, general, virtual, -1, targets)
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(general)}】【贤膺】无法使用${cardFullName(virtual)}：${outcome.error}`)
    }
}


export const confirmXianyingEnd: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const cardId = ctx.qinlang_xianying_endCardId
    const card = (general.xianyingEndCards ?? []).find(c => c.id === cardId)
    if (data.action === 'decline' || !card) {
        if (cardId) removeXianyingEndCard(general, cardId)
        if (data.action === 'decline') {
            general.xianyingEndCards = []
            general.xianyingEndTurn = undefined
            advanceTurnGuarded(state)
            return
        }
        continueXianyingEnd(state, general)
        return
    }
    if (card.category === CardCategory.BASIC && isSlashLikeCard(card)) {
        const candidates = virtualSlashTargetIndices(state, general)
            .filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
        if (candidates.length === 0) {
            removeXianyingEndCard(general, card.id)
            continueXianyingEnd(state, general)
            return
        }
        askChooseTarget(state, general, 'qinlang_xianying_end_target', '贤膺',
            '选择【杀】的目标', candidates, { qinlang_xianying_endCardId: card.id })
        return
    }
    if (card.category === CardCategory.TRICK) {
        const name = card.name as TrickCardName
        if (card.trickType === TrickType.DELAYED) {
            const candidates = state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive && g !== general && !g.abolishedJudgeZone
                    && !g.judgeZone.some(c => c.name === card.name))
                .map(({ idx }) => idx)
            if (candidates.length === 0) {
                removeXianyingEndCard(general, card.id)
                continueXianyingEnd(state, general)
                return
            }
            askChooseTarget(state, general, 'qinlang_xianying_end_target', '贤膺',
                `选择【${name}】的目标`, candidates, { qinlang_xianying_endCardId: card.id })
            return
        }
        if (name === TrickCardName.DRAW_TWO || AOE_VIRTUAL_TRICKS.includes(name)) {
            removeXianyingEndCard(general, card.id)
            continueXianyingEnd(state, general)
            useXianyingVirtualCard(state, general, card, [])
            return
        }
        if (name === TrickCardName.BORROW_SWORD) {
            const holders = borrowHolderCandidates(state, general, false)
            if (holders.length === 0) {
                removeXianyingEndCard(general, card.id)
                continueXianyingEnd(state, general)
                return
            }
            askChooseTarget(state, general, 'qinlang_xianying_end_holder', '贤膺',
                '选择持有武器的角色（其须对另一名角色使用【杀】）', holders,
                { qinlang_xianying_endCardId: card.id })
            return
        }
        const candidates = virtualTrickTargetCandidates(state, general, name, false)
        if (candidates.length === 0) {
            removeXianyingEndCard(general, card.id)
            continueXianyingEnd(state, general)
            return
        }
        const multi = name === TrickCardName.IRON_CHAIN
        askChooseTarget(state, general, 'qinlang_xianying_end_target', '贤膺',
            multi ? '选择至多两名角色' : `选择【${name}】的目标`, candidates,
            { qinlang_xianying_endCardId: card.id, ...(multi ? { multi: true, maxPicks: 2 } : {}) })
        return
    }
    removeXianyingEndCard(general, card.id)
    continueXianyingEnd(state, general)
    useXianyingVirtualCard(state, general, card, [])
}


export const chooseXianyingEndTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const cardId = ctx.qinlang_xianying_endCardId
    const card = (general.xianyingEndCards ?? []).find(c => c.id === cardId)
    if (!card) {
        continueXianyingEnd(state, general)
        return
    }
    if (data.action === 'decline') {
        removeXianyingEndCard(general, card.id)
        continueXianyingEnd(state, general)
        return
    }
    const holderIdx = ctx.qinlang_xianying_holderIndex
    if (holderIdx !== undefined) {
        const holder = state.generals[holderIdx]
        const victimIdx = data.targetIndex
        const victim = victimIdx === undefined ? undefined : state.generals[victimIdx]
        if (!holder?.alive || !victim?.alive || holder === victim) return { error: '目标无效' }
        removeXianyingEndCard(general, card.id)
        continueXianyingEnd(state, general)
        useXianyingVirtualCard(state, general, card, [holderIdx, victimIdx!])
        return
    }
    const indices = data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : [])
    const candidates = card.trickType === TrickType.DELAYED
        ? state.generals.map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== general && !g.abolishedJudgeZone
                && !g.judgeZone.some(c => c.name === card.name))
            .map(({ idx }) => idx)
        : card.category === CardCategory.BASIC
            ? virtualSlashTargetIndices(state, general)
                .filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
            : virtualTrickTargetCandidates(state, general, card.name as TrickCardName, false)
    const targets = indices.filter(i => candidates.includes(i))
    if (targets.length === 0) return { error: '目标无效' }
    if (card.trickType !== TrickType.DELAYED && card.name !== TrickCardName.IRON_CHAIN
        && targets.length !== 1) return { error: '需要指定一名目标' }
    if (targets.length > 2) return { error: '最多指定两名目标' }
    removeXianyingEndCard(general, card.id)
    continueXianyingEnd(state, general)
    useXianyingVirtualCard(state, general, card, targets)
}


export const chooseXianyingEndHolder: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.targetIndex === undefined) {
        if (ctx.qinlang_xianying_endCardId) removeXianyingEndCard(general, ctx.qinlang_xianying_endCardId)
        continueXianyingEnd(state, general)
        return
    }
    const holderIdx = data.targetIndex
    const holder = state.generals[holderIdx]
    if (!holder?.alive) return { error: '目标无效' }
    const victims = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && g !== holder && g !== general
            && !isZhichiImmune(state, g)
            && getAttackRange(holder, g, state.generals).inRange)
        .map(({ idx }) => idx)
    if (victims.length === 0) return { error: '没有合法目标' }
    askChooseTarget(state, general, 'qinlang_xianying_end_target', '贤膺',
        '选择【杀】的目标', victims, { qinlang_xianying_endCardId: ctx.qinlang_xianying_endCardId, qinlang_xianying_holderIndex: holderIdx })
}


export const finishXianyingEnd: ResponseHandler = (state) => {
    state.pendingResponseQueue.shift()
    if (maybeXianyingEnd(state)) return
    advanceTurnGuarded(state)
}


/** 侻失②：对手牌数小于你的角色使用的下一张牌无距离与次数限制 */
export function consumeTuishiBuff(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general.tuishiBuff || !hasSkill(general, 'pengyang_tuishi')) return
    if (!targets.some(t => t !== general && t.alive && t.hand.length < general.hand.length)) return
    general.tuishiBuff = false
    card.noRange = true
    card.noAttackLimit = true
    addLog(state, `【${getGeneralName(general)}】【侻失】${cardFullName(card)}无距离与次数限制`)
}


/** 嚣翻响应：选中牌后交回原响应流程结算 */
export const chooseXiaofanResponse: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!data.action || data.action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃用【嚣翻】响应`)
        return
    }
    if (!(ctx.pengyang_xiaofan_cardIds ?? []).includes(data.action)) return { error: '请选择一张可用于响应的牌' }
    const respPending = state.pendingResponseQueue[0]
    if (!respPending || respPending.targetGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '响应时机已过' }
    }
    const deckIdx = state.deck.findIndex(c => c.id === data.action)
    if (deckIdx < 0) return { error: '此牌已不在牌堆' }
    const [card] = state.deck.splice(deckIdx, 1)
    general.hand.push(card)
    const payload: IntentRespond = { cardId: card.id }
    if (respPending.type === ResponseType.PEACH_SAVE_ASK) payload.action = 'peach'
    addLog(state, `【${getGeneralName(general)}】【嚣翻】使用牌堆底的${cardFullName(card)}响应当前事件`)
    const result = handleRespond(state, general.playerId, payload)
    if (result && 'error' in result) {
        const idx = general.hand.findIndex(c => c.id === card.id)
        if (idx >= 0) general.hand.splice(idx, 1)
        state.deck.push(card)
        addLog(state, `【${getGeneralName(general)}】【嚣翻】不能使用${cardFullName(card)}响应（${result.error}），放回牌堆底`)
        return result
    }
    xiaofanAfter(state, general)
}


/** 嚣翻：把牌从牌堆底取出、经手牌走正常用牌流程；失败时放回牌堆底 */
function useXiaofanCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    const deckIdx = state.deck.findIndex(c => c.id === card.id)
    if (deckIdx < 0) return
    state.deck.splice(deckIdx, 1)
    general.hand.push(card)
    const handIdx = general.hand.findIndex(c => c.id === card.id)
    const targets = targetIndices
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    consumeTuishiBuff(state, general, card, targets)
    addLog(state, `【${getGeneralName(general)}】【嚣翻】使用牌堆底的${cardFullName(card)}`)
    const outcome = dispatchCardUse(state, general, card, handIdx, targets)
    if (outcome && 'error' in outcome) {
        const idx = general.hand.findIndex(c => c.id === card.id)
        if (idx >= 0) general.hand.splice(idx, 1)
        state.deck.push(card)
        addLog(state, `【${getGeneralName(general)}】【嚣翻】不能使用${cardFullName(card)}（${outcome.error}），放回牌堆底`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId: 'pengyang_xiaofan_after', skillName: '嚣翻', autoExecute: true },
    })
}


/** 嚣翻：确定视同使用的牌后选择目标 */
function proceedXiaofanUse(state: GameState, general: GeneralInstance, card: Card): void {
    if (card.category === CardCategory.EQUIPMENT) {
        useXiaofanCard(state, general, card, [])
        return
    }
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.ATTACK || isCardUsableAsAttack(general, card)) {
            const all = virtualSlashTargetIndices(state, general)
            const candidates = general.tuishiBuff
                ? all
                : all.filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
            if (candidates.length === 0) return
            askChooseTarget(state, general, 'pengyang_xiaofan_target', '嚣翻',
                '选择【杀】的目标', candidates, { pengyang_xiaofan_pickedId: card.id })
            return
        }
        // 桃 / 酒无目标；其余（闪）不可用
        useXiaofanCard(state, general, card, [])
        return
    }
    if (card.category !== CardCategory.TRICK) return
    const name = card.name as TrickCardName
    if (card.trickType === TrickType.DELAYED) {
        const candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== general && !g.abolishedJudgeZone
                && !g.judgeZone.some(c => c.name === card.name))
            .map(({ idx }) => idx)
        if (candidates.length === 0) return
        askChooseTarget(state, general, 'pengyang_xiaofan_target', '嚣翻',
            `选择【${name}】的目标`, candidates, { pengyang_xiaofan_pickedId: card.id })
        return
    }
    if (name === TrickCardName.DRAW_TWO || AOE_VIRTUAL_TRICKS.includes(name)) {
        useXiaofanCard(state, general, card, [])
        return
    }
    if (name === TrickCardName.BORROW_SWORD) {
        const holders = borrowHolderCandidates(state, general, false)
        if (holders.length === 0) return
        askChooseTarget(state, general, 'pengyang_xiaofan_holder', '嚣翻',
            '选择持有武器的角色（其须对另一名角色使用【杀】）', holders, { pengyang_xiaofan_pickedId: card.id })
        return
    }
    const candidates = virtualTrickTargetCandidates(state, general, name, false)
    if (candidates.length === 0) return
    const multi = name === TrickCardName.IRON_CHAIN
    askChooseTarget(state, general, 'pengyang_xiaofan_target', '嚣翻',
        multi ? '选择至多两名角色' : `选择【${name}】的目标`, candidates,
        { pengyang_xiaofan_pickedId: card.id, ...(multi ? { multi: true, maxPicks: 2 } : {}) })
}


/** 嚣翻：此牌结算结束后，依次执行前 X 项弃置 */
export function xiaofanAfter(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const steps = Math.min(3, xiaofanCategoryCount(state, general))
    if (steps >= 1 && general.judgeZone.length > 0) {
        const cards = general.judgeZone.splice(0)
        enterDiscardPile(state, ...cards)
        addLog(state, `【${getGeneralName(general)}】【嚣翻】弃置判定区${cards.map(c => cardFullName(c)).join('、')}`)
    }
    if (steps >= 2) {
        const lost: Card[] = []
        for (const slot of ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const) {
            const equip = general.equip[slot]
            if (!equip) continue
            clearEquipSlot(state, general, slot)
            pushReplacedEquip(state, equip)
            triggerXiaoji(state, general)
            triggerNishou(state, general, equip)
            lost.push(equip)
        }
        if (lost.length > 0) {
            addLog(state, `【${getGeneralName(general)}】【嚣翻】弃置装备区${lost.map(c => cardFullName(c)).join('、')}`)
        }
    }
    if (steps >= 3 && general.hand.length > 0) {
        const cards = general.hand.splice(0)
        enterDiscardPile(state, ...cards)
        addLog(state, `【${getGeneralName(general)}】【嚣翻】弃置所有手牌（${cards.length}张）`)
    }
}


export const chooseXiaofanCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃使用【嚣翻】看到的牌`)
        return
    }
    if (!data.action || !(ctx.pengyang_xiaofan_cardIds ?? []).includes(data.action)) return { error: '请选择可使用的牌' }
    const card = state.deck.find(c => c.id === data.action)
    if (!card) return { error: '此牌已不在牌堆' }
    proceedXiaofanUse(state, general, card)
}


/** 嚣翻：选择目标 / 借刀杀人目标角色后使用 */
export const chooseXiaofanTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const card = state.deck.find(c => c.id === ctx.pengyang_xiaofan_pickedId)
    if (!card) return
    if (data.action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃使用【嚣翻】看到的${cardFullName(card)}`)
        return
    }
    const holderIdx = ctx.pengyang_xiaofan_holderIndex
    if (holderIdx !== undefined) {
        const holder = state.generals[holderIdx]
        const victimIdx = data.targetIndex
        const victim = victimIdx === undefined ? undefined : state.generals[victimIdx]
        if (!holder?.alive || !victim?.alive || holder === victim) return { error: '目标无效' }
        useXiaofanCard(state, general, card, [holderIdx, victimIdx!])
        return
    }
    const indices = data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : [])
    const alive = indices.filter(i => state.generals[i]?.alive)
    if (alive.length === 0) return { error: '目标无效' }
    const multi = card.name === TrickCardName.IRON_CHAIN
    if (card.trickType === TrickType.DELAYED && alive.length !== 1) return { error: '延时锦囊需要指定一名目标' }
    if (!multi && card.trickType !== TrickType.DELAYED && alive.length !== 1) return { error: '需要指定一名目标' }
    if (alive.length > 2) return { error: '最多指定两名目标' }
    useXiaofanCard(state, general, card, alive)
}


/** 嚣翻：借刀杀人选择承担【杀】的目标 */
export const chooseXiaofanHolder: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const card = state.deck.find(c => c.id === ctx.pengyang_xiaofan_pickedId)
    if (!card) return
    if (data.action === 'decline' || data.targetIndex === undefined) {
        addLog(state, `【${getGeneralName(general)}】放弃使用【嚣翻】看到的${cardFullName(card)}`)
        return
    }
    const holder = state.generals[data.targetIndex]
    if (!holder?.alive) return { error: '目标无效' }
    const victims = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && g !== holder && g !== general
            && !isZhichiImmune(state, g)
            && getAttackRange(holder, g, state.generals).inRange)
        .map(({ idx }) => idx)
    if (victims.length === 0) return { error: '没有合法目标' }
    askChooseTarget(state, general, 'pengyang_xiaofan_target', '嚣翻',
        '选择【杀】的目标', victims, { pengyang_xiaofan_pickedId: card.id, pengyang_xiaofan_holderIndex: data.targetIndex })
}


// ── 领戍（谋淳于琼）──

export function lingshuNoDamageThisTurn(general: GeneralInstance): boolean {
    return (general.damageDealtThisTurn ?? 0) === 0 && (general.damageTakenThisTurn ?? 0) === 0
}


export const confirmLingshuPick: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = data.action as string | undefined
    if (action !== 'sha' && action !== 'peach' && action !== 'wine') {
        state.pendingResponseQueue.shift()
        return
    }
    const id = ctx.chunyuqiong_mou_lingshu_cardId as string | undefined
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (!card || card.category === CardCategory.BASIC) {
        return { error: '所选手牌已变化，无法发动【领戍】' }
    }
    if (!lingshuNoDamageThisTurn(general)) return { error: '你本回合已造成或受到过伤害' }
    if (action === 'sha') {
        const targetIdx = ((ctx.chunyuqiong_mou_lingshu_targetIndices as number[] | undefined) ?? [])[0]
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        if (!target?.alive || target === general) return { error: '请选择【杀】的目标' }
        if (!getAttackRange(general, target, state.generals).inRange) {
            return { error: '目标不在攻击范围内' }
        }
    }
    if (action === 'peach' && general.hp >= general.maxHp && general.peachToArmor !== true) {
        return { error: '你已满血' }
    }
    if (action === 'wine' && !wineUsableThisTurn(state, general)) {
        return { error: '本阶段已饮过酒' }
    }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, id!)
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【领戍】将${cardFullName(card)}当【${
        action === 'sha' ? '杀' : action === 'peach' ? '桃' : '酒'}】使用`)
    if (action === 'sha') {
        const targetIdx = ((ctx.chunyuqiong_mou_lingshu_targetIndices as number[] | undefined) ?? [])[0]
        return useVirtualSlash(state, general, targetIdx, { label: '（领戍）' })
    }
    if (action === 'peach') {
        recoverHp(state, general, 1)
        markBasicUsed(general, BasicCardName.PEACH)
        return
    }
    markWineUsed(state, general)
}


// ── 顽抗（谋淳于琼）──

export const confirmWankang: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    if (!general.alive || general.hp > 0) return
    general.wankangTurn = state.turnSerial
    recoverHp(state, general, 1)
    general.wankangMarks = (general.wankangMarks ?? 0) + 1
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【顽抗】回复1点体力，获得一个“抗”（${general.wankangMarks}）并摸${drawn.length}张牌`)
    const dyingIdx = indexOfGeneral(state, general)
    state.pendingResponseQueue = state.pendingResponseQueue.filter(p => {
        const ctx = pendingCtx(p)
        if (p.type === ResponseType.PEACH_SAVE_ASK) return ctx.dyingGeneralIndex !== dyingIdx
        if (ctx.caochong_renxin_targetIndex === dyingIdx || ctx.caochong_shu_renxin_targetIndex === dyingIdx
            || ctx.baozuTargetIndex === dyingIdx
            || ctx.caiwenji_sp_chenqing_dyingIndex === dyingIdx) return false
        return true
    })
}


// ═════════════════════════════════════════════════════════════
// 族陈泰【动虚】：改为响应时机（需要使用【闪】/【杀】被抵消后）
// ═════════════════════════════════════════════════════════════

/** 执行【动虚】当前形态：阳移装备，阴摸牌；执行后切换形态 */
export function applyDongxuForm(
    state: GameState,
    owner: GeneralInstance,
    cardId?: string,
    targetIdx?: number,
): { error: string } | void {
    if (!owner.alive) return { error: '角色已阵亡' }
    const yang = owner.dongxuYang !== false
    if (yang) {
        const equipChoices = (Object.values(EquipSlot) as EquipSlot[])
            .map(s => ({ slot: s, card: owner.equip[s] }))
            .filter((e): e is { slot: EquipSlot; card: Card } => !!e.card)
        if (equipChoices.length === 0) return { error: '阳：装备区里没有牌' }
        const chosen = cardId
            ? equipChoices.find(e => e.card.id === cardId)
            : [...equipChoices].sort((a, b) => cardKeepValue(a.card) - cardKeepValue(b.card))[0]
        if (!chosen) return { error: '请选择装备区里的一张牌' }
        const target = targetIdx !== undefined
            ? state.generals[targetIdx]
            : state.generals.find(g => g.alive && g !== owner)
        if (!target?.alive || target === owner) return { error: '阳：请选择一名其他角色' }
        const moving = chosen.card
        clearEquipSlot(state, owner, chosen.slot)
        triggerXiaoji(state, owner)
        const replaced = clearEquipSlot(state, target, chosen.slot)
        target.equip[chosen.slot] = moving
        if (replaced) {
            pushReplacedEquip(state, replaced)
            triggerXiaoji(state, target)
            triggerNishou(state, target, replaced)
        }
        addLog(state, `【${getGeneralName(owner)}】【动虚】（阳）将${cardFullName(moving)}置于【${getGeneralName(target)}】的装备区${replaced ? `，替换${cardFullName(replaced)}` : ''}`)
    } else {
        const cap = Math.min(5, Math.max(0, ownAttackRange(state, owner)))
        const need = cap - owner.hand.length
        if (need > 0) {
            const drawn = drawForGeneral(state, owner, need)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【动虚】（阴）将手牌摸至${cap}张，摸了${drawn.length}张牌`)
        } else {
            addLog(state, `【${getGeneralName(owner)}】【动虚】（阴）手牌数已达攻击范围（${cap}），未摸牌`)
        }
    }
    owner.dongxuYang = !yang
}


export const confirmDongxuPierce: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[(ctx.chentai_zu_dongxu_pierceTarget as number | undefined) ?? -1]
    const card = ctx.attackCard as Card | undefined
    if (!target?.alive || !general.alive) return
    const cardId = (data.cardId as string | undefined) ?? (data.cardIds as string[] | undefined)?.[0]
    const targetIdx = (data.targetIndex as number | undefined) ?? (data.targetIndices as number[] | undefined)?.[0]
    const form = applyDongxuForm(state, general, cardId, targetIdx)
    if (form && 'error' in form) {
        addLog(state, `【${getGeneralName(general)}】【动虚】${form.error}`)
        return
    }
    // 奋剑的【杀】被【闪】抵消时，结算末尾会先清掉奋剑标记；动虚令其依然造成伤害时恢复，让伤害钩子补记攻击范围-1
    if (ctx.chentai_zu_dongxu_fenjian && card && !general.fenjianCardId) {
        general.fenjianCardId = card.id
    }
    addLog(state, `【${getGeneralName(general)}】【动虚】此【杀】被抵消后依然造成伤害`)
    const dmg = calcKillDamage(state, general, target, card)
    dealDamage(state, general, target, dmg, card?.id,
        slashDamageOpts(general, card, state.weaponEnhance === true, state))
}


// ── 补益（界吴国太）──

export const confirmWuguotaiBuyi: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const dyingIdx = ctx.wuguotai_jie_buyi_dyingIndex as number | undefined
    if (dyingIdx === undefined) return
    const dying = state.generals[dyingIdx]
    if (!dying?.alive || dying.hp > 0 || dying.hand.length === 0) return
    const card = dying.hand[randomInt(dying.hand.length)]
    dying.revealedCardIds = [...new Set([...(dying.revealedCardIds ?? []), card.id])]
    addLog(state, `【${getGeneralName(general)}】发动【补益】，展示【${getGeneralName(dying)}】的${cardFullName(card)}`)
    if (card.category === CardCategory.BASIC) {
        addLog(state, `【${getGeneralName(dying)}】的${cardFullName(card)}为基本牌，【补益】不生效`)
        return
    }
    const cardIdx = dying.hand.findIndex(c => c.id === card.id)
    if (cardIdx < 0) return
    dying.hand.splice(cardIdx, 1)
    enterDiscardPile(state, card)
    recoverHp(state, dying, 1)
    addLog(state, `【${getGeneralName(dying)}】弃置${cardFullName(card)}并回复1点体力（${dying.hp}/${dying.maxHp}）`)
    if (dying.hand.length === 0) {
        const drawn = drawForGeneral(state, dying, 1)
        dying.hand.push(...drawn)
        addLog(state, `【${getGeneralName(dying)}】因此弃置了最后的手牌，摸${drawn.length}张牌`)
    }
    const saveAsk = state.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK
        && pendingCtx(p).dyingGeneralIndex === dyingIdx)
    if (dying.hp > 0) {
        clearDyingRescuePrompts(state, dyingIdx)
        if (!saveAsk) return
        const saveCtx = pendingCtx(saveAsk)
        const attacker = ((saveCtx.attackerGeneralIndex as number) ?? -1) >= 0
            ? state.generals[saveCtx.attackerGeneralIndex as number]
            : null
        if (saveCtx.dyingFromDamage !== false) {
            triggerDamagePassiveSkills(state, attacker, dying,
                saveCtx.damageCardId as string | undefined, (saveCtx.damageAmount as number) ?? 1,
                !!saveCtx.damageFlippedAt)
        }
    } else if (saveAsk) {
        pendingCtx(saveAsk).neededHp = 1 - dying.hp
    }
}


// 烬灭（SP许攸）：此【杀】造成伤害后，将其手牌弃至与许攸相同
registerDamageAftershock('afterDamageCard', 30, ({ state, target, amount, card }) => {
    const ownerIdx = card?.jinmieUserIndex
    if (ownerIdx === undefined || !card) return
    delete card.jinmieUserIndex
    const owner = state.generals[ownerIdx]
    if (amount <= 0 || !owner?.alive || !target.alive || target.hp <= 0) return
    if (target.hand.length <= owner.hand.length) return
    let drop = target.hand.length - owner.hand.length
    addLog(state, `【${getGeneralName(owner)}】【烬灭】令【${getGeneralName(target)}】弃置${drop}张手牌`)
    // 弃哪几张由被令的角色自己挑（原来按价值代弃）
    if (pushPickOwnCardAsk(state, target, {
        skillId: 'xuyou_sp_jinmie_discard',
        skillName: '烬灭',
        description: `【${getGeneralName(owner)}】【烬灭】：选择${drop}张手牌弃置（与许攸手牌数相同）`,
        count: drop,
        allowEquip: false,
    })) return
})

// 烬灭的弃牌落地：牌是被令的角色自己点的
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xuyou_sp_jinmie_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const moved: Card[] = []
    for (const id of picked.ids) {
        const at = general.hand.findIndex((c) => c.id === id)
        if (at < 0) continue
        moved.push(...general.hand.splice(at, 1))
    }
    enterDiscardPile(state, ...moved)
    addLog(state, `【${getGeneralName(general)}】【烬灭】弃置${moved.map(c => cardFullName(c)).join('、')}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 本模块实现的响应处理器：模块求值时自登记（原集中在 skill-wiring.ts）
// ─────────────────────────────────────────────────────────────
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_sp_jinmie', chooseJinmieTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_self', confirmXiongjinSelf)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_other', confirmXiongjinOther)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_baoxi', confirmBaoxi)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dongzhuo_xing_baoxi_pick', pickBaoxiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'dongzhuo_xing_baoxi_target', chooseBaoxiTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_xinchuan', confirmXinchuan)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_xinchuan_target', chooseXinchuanTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_xinchuan_discard', pickXinchuanDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_jinjin_name', chooseJinjinName)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_jinjin_pick', chooseJinjinCards)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_target', chooseVirtualTrickSingleTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_holder', chooseVirtualTrickHolder)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_return', chooseJinjinReturnTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_shiji', confirmShiji)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoubuyi_shiji_use', pickShijiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_target', chooseVirtualTrickSingleTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_holder', chooseVirtualTrickHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun', confirmSilun)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoubuyi_silun_pick', pickSilunCard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun_place', chooseSilunPlace)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_silun_field', chooseSilunField)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying', confirmXianying)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'qinlang_xianying_discard', pickXianyingDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying_end', confirmXianyingEnd)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying_end_finish', finishXianyingEnd)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qinlang_xianying_end_target', chooseXianyingEndTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qinlang_xianying_end_holder', chooseXianyingEndHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_weicheng', confirmWeicheng)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_daoshu_target', chooseDaoshuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_daoshu_give', pickDaoshuGive)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_sp_funing', confirmFuning)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhaoyan_sp_funing_discard', pickFuningDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_sp_bingji_choose', chooseBingjiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhaoyan_sp_bingji_target', chooseBingjiTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_tongxie', confirmTongxie)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhaoyan_tongxie_targets', chooseTongxieTargets)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_tongxie_damage', confirmTongxieDamage)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pengyang_xiaofan_choose', chooseXiaofanCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'pengyang_xiaofan_target', chooseXiaofanTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'pengyang_xiaofan_holder', chooseXiaofanHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pengyang_xiaofan_respond', chooseXiaofanResponse)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_lingshu_pick', confirmLingshuPick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_wankang', confirmWankang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chentai_zu_dongxu_damage', confirmDongxuPierce)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuguotai_jie_buyi', confirmWuguotaiBuyi)

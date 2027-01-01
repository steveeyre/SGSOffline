import { enterDiscardPile } from './card-loss-hooks'
/**
 * 简单的响应/续接处理器：灾祸类与「选一张/选一个人」的询问分支，
 * 依赖面小、逻辑线性，
 *
 * 仍留在主文件的 8 个函数（advanceTurnGuarded / handleSlashUse 等）与
 * turn-manager 入口由 initRespondSimple 注入，避免新模块引桶或反向依赖主干。
 */
import { rememberCards } from '../ai-memory'
import { cardFullName, valueName } from '../card-utils'
import { noteDeckDraws } from '../combat-stats'
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { PendingContext, SkillJudgeType, pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { anranCardBlocked, checkTuntian, clearEquipSlot, findCardInHandOrEquip, gezhiBlocksCard, hasSkill, indexOfGeneral, spendRenjie, triggerLianying, triggerXiaoji , hasWushuangSkill } from './base'
import { makeShengmoVirtualBasic, takeShengmoCardForResponse } from './shengmo-utils'
import { dealDamage, loseHp, maybeZongxuan, removeCardFromHandOrEquip } from './damage'
import { markDaili } from './expansion-cards'
import { noteMiaoyanShown, resolveMiaoyanNoDamage } from './wangyun-zu-skills'
import { shefuNegateOnUseWithResume } from './shefu'
import { resolveSkillJudge } from './judge'
import { handleDodgeSucceeded, markJianENegate } from './dodge-response'
import { maybeShize } from './skill-core'
import { resolveYanjiaoArrange } from './zhangchangpu-skills'
import { IntentUseSkill } from 'sgsoffline-shared'
import { BasicCardName, IntentRespond, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance, PendingResponse, ResponseType, TurnPhase } from 'sgsoffline-shared'

interface SkillUseCaseArgs {
    state: GameState
    general: GeneralInstance
    data: IntentUseSkill
    name: string
    targets: GeneralInstance[]
    cardIds: string[]
    checkOncePerTurn: (skillId: string) => { error: string } | void
    markUsed: (skillId: string) => void
    checkLimited: (skillId: string) => { error: string } | void
    markLimited: (skillId: string) => void
    removeCardsFromHand: (ids: string[]) => { error: string } | Card[]
}

export interface RespondSimpleDeps {
    advanceTurnGuarded: typeof import('./skill-core').advanceTurnGuarded
    continueEndPhase: typeof import('../turn-manager').continueEndPhase
    continueFromPrepPhase: typeof import('../turn-manager').continueFromPrepPhase
    continueJudgePhase: typeof import('../turn-judge-phase').continueJudgePhase
    continueTurnFromJudge: typeof import('../turn-manager').continueTurnFromJudge
    dropLuoyingAskFor: typeof import('./respond-helpers').dropLuoyingAskFor
    enterDiscardPhaseOrSkip: typeof import('../turn-discard-phase').enterDiscardPhaseOrSkip
    findJudgeIntervenor: typeof import('../turn-judge-phase').findJudgeIntervenor
    finishDrawPhaseAfterXunxun: typeof import('../turn-manager').finishDrawPhaseAfterXunxun
    finishJudgePhaseAndContinue: typeof import('../turn-phase-flow').finishJudgePhaseAndContinue
    finishTurn: typeof import('../turn-finish').finishTurn
    handleSlashUse: typeof import('./card-play').handleSlashUse
    isCardUsableAsAttack: typeof import('./card-play-tail').isCardUsableAsAttack
    judgeInterveneSkillName: typeof import('../turn-judge-phase').judgeInterveneSkillName
    maybeQianya: typeof import('./card-play').maybeQianya
    proceedAfterShuomeng: typeof import('../turn-discard-phase').proceedAfterShuomeng
    resumeShuomengPhase: typeof import('../turn-manager').resumeShuomengPhase
    pushHuiyunOptions: typeof import('./respond-helpers').pushHuiyunOptions
    startXiaofanResponse: typeof import('./respond-tail').startXiaofanResponse
    tuxiShownCard: typeof import('./respond-helpers').tuxiShownCard
    validateTuxiRequestedCard: typeof import('./respond-helpers').validateTuxiRequestedCard
    /** 卜算排列完成后接着结算的技能（果毅「依次执行」的第 2/3 项） */
    continueAfterBusuan?: (state: GameState, general: GeneralInstance, ctx: Record<string, unknown>) => void
}

let advanceTurnGuarded: RespondSimpleDeps['advanceTurnGuarded']
let continueEndPhase: RespondSimpleDeps['continueEndPhase']
let continueFromPrepPhase: RespondSimpleDeps['continueFromPrepPhase']
let continueJudgePhase: RespondSimpleDeps['continueJudgePhase']
let continueTurnFromJudge: RespondSimpleDeps['continueTurnFromJudge']
let dropLuoyingAskFor: RespondSimpleDeps['dropLuoyingAskFor']
let enterDiscardPhaseOrSkip: RespondSimpleDeps['enterDiscardPhaseOrSkip']
let findJudgeIntervenor: RespondSimpleDeps['findJudgeIntervenor']
let finishDrawPhaseAfterXunxun: RespondSimpleDeps['finishDrawPhaseAfterXunxun']
let finishJudgePhaseAndContinue: RespondSimpleDeps['finishJudgePhaseAndContinue']
let finishTurn: RespondSimpleDeps['finishTurn']
let handleSlashUse: RespondSimpleDeps['handleSlashUse']
let isCardUsableAsAttack: RespondSimpleDeps['isCardUsableAsAttack']
let judgeInterveneSkillName: RespondSimpleDeps['judgeInterveneSkillName']
let maybeQianya: RespondSimpleDeps['maybeQianya']
let proceedAfterShuomeng: RespondSimpleDeps['proceedAfterShuomeng']
let resumeShuomengPhase: RespondSimpleDeps['resumeShuomengPhase']
let pushHuiyunOptions: RespondSimpleDeps['pushHuiyunOptions']
let startXiaofanResponse: RespondSimpleDeps['startXiaofanResponse']
let tuxiShownCard: RespondSimpleDeps['tuxiShownCard']
let validateTuxiRequestedCard: RespondSimpleDeps['validateTuxiRequestedCard']
let continueAfterBusuan: RespondSimpleDeps['continueAfterBusuan']

export function initRespondSimple(deps: RespondSimpleDeps): void {
    advanceTurnGuarded = deps.advanceTurnGuarded
    continueEndPhase = deps.continueEndPhase
    continueFromPrepPhase = deps.continueFromPrepPhase
    continueJudgePhase = deps.continueJudgePhase
    continueTurnFromJudge = deps.continueTurnFromJudge
    dropLuoyingAskFor = deps.dropLuoyingAskFor
    enterDiscardPhaseOrSkip = deps.enterDiscardPhaseOrSkip
    findJudgeIntervenor = deps.findJudgeIntervenor
    finishDrawPhaseAfterXunxun = deps.finishDrawPhaseAfterXunxun
    finishJudgePhaseAndContinue = deps.finishJudgePhaseAndContinue
    finishTurn = deps.finishTurn
    handleSlashUse = deps.handleSlashUse
    isCardUsableAsAttack = deps.isCardUsableAsAttack
    judgeInterveneSkillName = deps.judgeInterveneSkillName
    maybeQianya = deps.maybeQianya
    proceedAfterShuomeng = deps.proceedAfterShuomeng
    resumeShuomengPhase = deps.resumeShuomengPhase
    pushHuiyunOptions = deps.pushHuiyunOptions
    startXiaofanResponse = deps.startXiaofanResponse
    tuxiShownCard = deps.tuxiShownCard
    validateTuxiRequestedCard = deps.validateTuxiRequestedCard
    continueAfterBusuan = deps.continueAfterBusuan
}

export function respondSkillFankuiPick(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const source = ctx.sourceGeneralIndex === undefined ? undefined : state.generals[ctx.sourceGeneralIndex]
    const hasSourceCards = !!source && (source.hand.length > 0
        || Object.values(source.equip).some(Boolean)
        || (!!ctx.lvbu_liyu_triggered && source.judgeZone.length > 0))
    if (!hasSourceCards || !source) {
        state.pendingResponseQueue.shift()
        return
    }
    // 利驭（界吕布）：获得牌后，不为装备牌则其摸一张；为装备牌则由其指定另一名角色，吕布视为对其使用【决斗】
    const completeLiyu = (got: Card): void => {
        if (!ctx.lvbu_liyu_triggered || !source) return
        if (got.category !== CardCategory.EQUIPMENT) {
            if (source.alive) {
                const drawn = drawCards(state, 1)
                source.hand.push(...drawn)
                addLog(state, `【利驭】获得的牌不为装备牌，【${getGeneralName(source)}】摸${drawn.length}张牌`)
            }
            return
        }
        const liyuCands = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && g !== targetGeneral && g !== source)
            .map(({ idx }) => idx)
        if (liyuCands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(source),
            context: {
                skillId: 'lvbu_jie_liyu_duel', skillName: '利驭',
                description: '选择另一名其他角色，视为【吕布】对其使用一张【决斗】',
                candidateIndices: liyuCands,
                lvbu_liyu_userIndex: state.generals.indexOf(targetGeneral),
            },
        })
    }
    if (!data.cardId) {
        return { error: '请选择一张牌（已确认发动技能，不能放弃）' }
    }
    // 随机手牌
    if (data.cardId === '__random_hand__') {
        if (source.hand.length === 0) return { error: '来源没有手牌' }
        const randIdx = randomInt(source.hand.length)
        const randCard = source.hand.splice(randIdx, 1)[0]
        targetGeneral.hand.push(randCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【${(ctx.skillName as string | undefined) ?? (ctx.lvbu_liyu_triggered ? '利驭' : '反馈')}】，获取了【${getGeneralName(source)}】的${cardFullName(randCard)}`)
        state.pendingResponseQueue.shift()
        completeLiyu(randCard)
        return
    }
    // 从来源手牌获取
    const fromHandIdx = source.hand.findIndex(c => c.id === data.cardId)
    if (fromHandIdx >= 0) {
        const gotCard = source.hand.splice(fromHandIdx, 1)[0]
        targetGeneral.hand.push(gotCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【${(ctx.skillName as string | undefined) ?? (ctx.lvbu_liyu_triggered ? '利驭' : '反馈')}】，获取了【${getGeneralName(source)}】的${cardFullName(gotCard)}`)
        state.pendingResponseQueue.shift()
        completeLiyu(gotCard)
        return
    }
    // 从来源装备获取
    for (const slot of Object.values(EquipSlot)) {
        if (source.equip[slot]?.id === data.cardId) {
            const gotEquip = source.equip[slot]!
            targetGeneral.hand.push(gotEquip)
            clearEquipSlot(state, source, slot)
            triggerXiaoji(state, source)
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【${(ctx.skillName as string | undefined) ?? (ctx.lvbu_liyu_triggered ? '利驭' : '反馈')}】，获取了【${getGeneralName(source)}】的${cardFullName(gotEquip)}`)
            state.pendingResponseQueue.shift()
            completeLiyu(gotEquip)
            return
        }
    }
    // 从来源判定区获取（仅利驭）
    if (ctx.lvbu_liyu_triggered) {
        const jIdx = source.judgeZone.findIndex(c => c.id === data.cardId)
        if (jIdx >= 0) {
            const gotJudge = source.judgeZone.splice(jIdx, 1)[0]
            targetGeneral.hand.push(gotJudge)
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【利驭】，获取了【${getGeneralName(source)}】判定区的${cardFullName(gotJudge)}`)
            state.pendingResponseQueue.shift()
            completeLiyu(gotJudge)
            return
        }
    }
    return { error: '指定的牌不存在' }
}

export function applyQiaobianSkip(
    state: GameState,
    general: GeneralInstance,
    phase: string,
    skipAction: boolean,
): void {
    const skipped = general.skippedPhasesThisTurn ?? []
    if (!skipped.includes(phase)) general.skippedPhasesThisTurn = [...skipped, phase]
    if (phase === 'judge') {
        continueTurnFromJudge(state, true, false, skipAction)
        return
    }
    if (phase === 'draw') {
        const candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== indexOfGeneral(state, general)
                && g.hand.length > 0)
            .map(({ idx }) => idx)
        if (candidates.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: 'zhanghe_qiaobian_draw',
                    skillName: '巧变',
                    description: '获得至多两名角色的各一张手牌',
                    candidateIndices: candidates,
                    multi: true,
                    maxPicks: 2,
                    zhanghe_qiaobian_draw_skipAction: skipAction,
                },
            })
            return
        }
        finishJudgePhaseAndContinue(state, general, skipAction, true)
        return
    }
    if (phase === 'action') {
        const moveSources = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive
                && (Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0))
            .map(({ idx }) => idx)
        if (moveSources.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: 'zhanghe_qiaobian_move',
                    skillName: '巧变',
                    description: '移动场上的一张牌：选择牌的来源角色',
                    candidateIndices: moveSources,
                },
            })
            return
        }
        enterDiscardPhaseOrSkip(state, general)
        return
    }
    // 弃牌阶段：跳过弃牌阶段，直接结算结束阶段
    finishTurn(state)
}

export function useCaseSimayiJieJiaozhao(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const jzSkillId = 'simayi_jing_jiaozhao'
    if (!hasSkill(general, jzSkillId)) return { error: '你没有此技能' }
    const jzMode = data.skillId.endsWith('_mod2') ? 2
        : data.skillId.endsWith('_mod1') ? 1 : 0
    // 矫诏修改一/二文本是「每轮限一次」：轮 = roundSerial
    const jzRound = state.roundSerial ?? 0
    if (jzMode === 0) {
        const jzErr = checkOncePerTurn(jzSkillId)
        if (jzErr) return jzErr
    } else {
        if ((general.jiaozhaoUpgrade ?? 0) < jzMode) return { error: '【矫诏】的修改等级不足' }
        const usedRound = jzMode === 1 ? general.jiaozhaoMod1Round : general.jiaozhaoMod2Round
        if (usedRound === jzRound) return { error: '本轮已发动过此修改' }
    }
    const jzVirtual = jzMode === 2
    if (jzVirtual) {
        general.jiaozhaoCardId = undefined
        general.jiaozhaoAs = undefined
        addLog(state, `【${name}】发动【矫诏】（修改二），视为使用一张牌`)
    } else {
        if (cardIds.length !== 1) return { error: '请选择一张牌' }
        const jzCard = findCardInHandOrEquip(general, cardIds[0])
        if (!jzCard) return { error: '找不到该牌' }
        general.jiaozhaoCardId = jzCard.id
        general.jiaozhaoAs = undefined
        addLog(state, `【${name}】发动【矫诏】${jzMode === 1 ? '（修改一）' : ''}`)
    }
    if (jzMode === 0) markUsed(jzSkillId)
    else if (jzMode === 1) general.jiaozhaoMod1Round = jzRound
    else general.jiaozhaoMod2Round = jzRound
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jiaozhao_declare',
            skillName: '矫诏',
            description: jzVirtual
                ? '声明一种牌名，视为使用该牌'
                : '声明一种牌名，本回合可将展示的牌当该牌使用',
            options: [
                { action: 'attack', label: '杀' },
                { action: 'fire_slash', label: '火杀' },
                { action: 'thunder_slash', label: '雷杀' },
                ...(jzVirtual ? [] : [{ action: 'dodge', label: '闪' }]),
                { action: 'peach', label: '桃' },
                { action: 'wine', label: '酒' },
                ...(jzMode >= 1 ? [
                    { action: 'draw_two', label: '无中生有' },
                    { action: 'dismantle', label: '过河拆桥' },
                    { action: 'steal', label: '顺手牵羊' },
                    { action: 'duel', label: '决斗' },
                ] : []),
            ],
            simayi_jing_jiaozhao_ownerIndex: state.generals.indexOf(general),
            simayi_jing_jiaozhao_virtual: jzVirtual,
        },
    })
    return
}

export function respondSkillGuanxingArrange(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)

    // 傲才面板（mode='aocai'）：玩家从观看到的牌堆顶若干张里选一张可用的【闪】；不选则留在原响应
    if (ctx.mode === 'aocai') {
        state.pendingResponseQueue.shift()
        const usableIds = ctx.zhugeke_aocai_usableIds ?? []
        const pickedId = data.cardId
        const picked = pickedId && usableIds.includes(pickedId)
            ? state.deck.find(c => c.id === pickedId)
            : undefined
        if (!picked) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【傲才】，未打出【闪】`)
            return
        }
        const deckIdx = state.deck.findIndex(c => c.id === picked.id)
        if (deckIdx >= 0) state.deck.splice(deckIdx, 1)
        enterDiscardPile(state, picked)
        if (ctx.zhugeke_aocai_source === 'aoe') {
            const underlying = state.pendingResponseQueue[0]
            if (underlying) {
                const srcIdx = pendingCtx(underlying).sourceGeneralIndex as number | undefined
                const source = srcIdx !== undefined ? state.generals[srcIdx] : undefined
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【傲才】，视为打出【闪】抵挡万箭齐发`)
                markJianENegate(state, targetGeneral)
                maybeShize(state, source)
            }
            return
        }
        const underlying = state.pendingResponseQueue[0]
        if (underlying && underlying.type === ResponseType.DODGE) {
            const dctx = pendingCtx(underlying)
            dctx.dodgeCards = [...(dctx.dodgeCards ?? []), picked]
            dctx.dodgesReceived = (dctx.dodgesReceived || 0) + 1
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【傲才】，视为打出【闪】（${dctx.dodgesReceived}/${dctx.requiredDodges}）`)
            if (dctx.dodgesReceived >= (dctx.requiredDodges ?? 1)) {
                addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
                handleDodgeSucceeded(state, targetGeneral, dctx as any)
            }
        }
        return
    }

    // 严教（张昌蒲）：目标将亮出的牌分到「给张昌蒲 / 给目标角色 / 未分组」
    if (ctx.mode === 'yanjiao') {
        return resolveYanjiaoArrange(state, targetGeneral, pending, data)
    }

    // 羽化（诸葛果）：观看牌堆顶 X 张后，人工分配任意数量置顶、其余置底
    if (ctx.mode === 'yuhua') {
        const yhCards = ctx.guanxingCards ?? []
        const yhTopIds = data.topCardIds ?? []
        const yhBottomIds = data.bottomCardIds ?? []
        const yhAllIds = yhCards.map(c => c.id)
        const yhSubmitted = [...yhTopIds, ...yhBottomIds]
        if (yhSubmitted.length !== yhAllIds.length
            || new Set(yhSubmitted).size !== yhSubmitted.length
            || !yhSubmitted.every(id => yhAllIds.includes(id))) {
            return { error: '请将全部牌分配到牌堆顶或牌堆底' }
        }
        const yhTop = yhTopIds.map(id => yhCards.find(c => c.id === id)!)
        const yhBottom = yhBottomIds.map(id => yhCards.find(c => c.id === id)!)
        state.deck.unshift(...yhTop)
        state.deck.push(...yhBottom)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】【羽化】${yhTop.length}张置顶、${yhBottom.length}张置底`)
        return
    }

    const guanxingCards = ctx.guanxingCards ?? []
    const topIds = data.topCardIds ?? []
    const bottomIds = data.bottomCardIds ?? []
    const allIds = guanxingCards.map(c => c.id)

    // 验证：所有牌必须被分配
    const submitted = [...topIds, ...bottomIds]
    if (submitted.length !== allIds.length || !submitted.every(id => allIds.includes(id))) {
        return { error: '请将所有牌分配到牌堆顶或牌堆底' }
    }

    // 按顺序放入牌堆
    const topCards = topIds.map(id => guanxingCards.find(c => c.id === id)!)
    const bottomCards = bottomIds.map(id => guanxingCards.find(c => c.id === id)!)

    // 卜算（洞烛先机 / 果毅）：任意张置顶、其余置底；`busuan_nodraw` 只排列不摸牌
    if (ctx.mode === 'busuan' || ctx.mode === 'busuan_nodraw') {
        state.deck.unshift(...topCards)
        state.deck.push(...bottomCards)
        state.pendingResponseQueue.shift()
        const busuanDrawCount = ctx.mode === 'busuan_nodraw' ? 0 : 2
        if (busuanDrawCount > 0) {
            const busuanDrawn = drawCards(state, busuanDrawCount)
            noteDeckDraws(state, busuanDrawn, { cause: 'card' })
            targetGeneral.hand.push(...busuanDrawn)
            addLog(state, `【${getGeneralName(targetGeneral)}】卜算完成（${topCards.length}张置顶，${bottomCards.length}张置底），摸了 ${busuanDrawn.length} 张牌`)
        } else {
            addLog(state, `【${getGeneralName(targetGeneral)}】卜算完成（${topCards.length}张置顶，${bottomCards.length}张置底）`)
        }
        // 果毅（SP罗宪）：卜算是「依次执行」的第一项，排列完接着第 2/3 项
        if (ctx.luoxian_sp_guoyi_kinds !== undefined && continueAfterBusuan) {
            continueAfterBusuan(state, targetGeneral, ctx as Record<string, unknown>)
        }
        return
    }

    // 潜流（SP伏皇后）：任意张置于牌堆顶、其余置于牌堆底
    if (ctx.mode === 'qianliu') {
        state.deck.unshift(...topCards)
        state.deck.push(...bottomCards)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】【潜流】${topCards.length}张置于牌堆顶，${bottomCards.length}张置于牌堆底`)
        return
    }

    // 恂恂（界李典）：两张置顶、其余置底，然后正常摸牌
    if (ctx.mode === 'xunxun') {
        if (topCards.length !== Math.min(2, allIds.length)) {
            return { error: '请将两张牌置于牌堆顶' }
        }
        state.deck.unshift(...topCards)
        noteDeckDraws(state, topCards, { skill: true })
        state.deck.push(...bottomCards)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】完成【恂恂】排列（${topCards.length}张置顶，${bottomCards.length}张置底）`)
        finishDrawPhaseAfterXunxun(state, targetGeneral, !!ctx.skipAction)
        return
    }

    // 潜龙（曹髦）：左栏为获得其中任意张（至多X），右栏为以任意顺序置于牌堆底的其余牌
    if (ctx.mode === 'qianlong') {
        const gainLimit = Math.min(Math.max(0, Number(ctx.caomao_qianlong_max ?? 0)), allIds.length)
        if (topCards.length > gainLimit) {
            return { error: `【潜龙】至多获得 ${gainLimit} 张牌` }
        }
        state.pendingResponseQueue.shift()
        if (topCards.length > 0) {
            noteDeckDraws(state, topCards)
            targetGeneral.hand.push(...topCards)
        }
        state.deck.push(...bottomCards)
        addLog(state, `【${getGeneralName(targetGeneral)}】【潜龙】展示${guanxingCards.map(c => cardFullName(c)).join('、')}，获得${topCards.length}张${topCards.length > 0 ? `（${topCards.map(c => cardFullName(c)).join('、')}）` : ''}，其余${bottomCards.length}张按所选顺序置于牌堆底`)
        return
    }

    // 罪论（诸葛瞻）：左栏为获得的牌，右栏为以任意顺序放回牌堆顶的牌
    if (ctx.mode === 'zuilun') {
        const gainLimit = Math.min(ctx.zhugezhan_zuilun_gainCount as number ?? 0, allIds.length)
        if (topCards.length !== gainLimit) {
            return { error: `请选择获得 ${gainLimit} 张牌` }
        }
        if (topCards.length > 0) {
            // 从牌堆顶挑出来获得的牌也算「过牌」（与观星同口径）
            noteDeckDraws(state, topCards)
            targetGeneral.hand.push(...topCards)
            addLog(state, `【${getGeneralName(targetGeneral)}】【罪论】获得${topCards.length}张牌：${topCards.map(c => cardFullName(c)).join('、')}`)
        }
        state.deck.unshift(...bottomCards)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】【罪论】将${bottomCards.length}张牌放回牌堆顶`)
        advanceTurnGuarded(state)
        return
    }

    // 称象（界曹冲）：左栏为获得的牌（点数之和≤13），右栏置入弃牌堆
    if (ctx.mode === 'chengxiang') {
        const sumLimit = (ctx.caochong_chengxiang_sumLimit as number) ?? 13
        const cxSum = topCards.reduce((acc, c) => acc + c.value, 0)
        if (cxSum > sumLimit) {
            return { error: `获得的牌点数之和须不大于 ${sumLimit}（当前${cxSum}）` }
        }
        state.pendingResponseQueue.shift()
        if (topCards.length > 0) {
            // 同观星：技能从牌堆顶挑出来获得的牌计入过牌
            noteDeckDraws(state, topCards)
            targetGeneral.hand.push(...topCards)
            addLog(state, `【${getGeneralName(targetGeneral)}】【称象】获得${topCards.length}张牌（点数之和${cxSum}）：${topCards.map(c => cardFullName(c)).join('、')}`)
        } else {
            addLog(state, `【${getGeneralName(targetGeneral)}】【称象】未获得任何牌`)
        }
        if (bottomCards.length > 0) enterDiscardPile(state, ...bottomCards)
        if (cxSum === sumLimit) {
            // 文本只说“下一次发动此技能亮出的牌数+1”：标记不可叠加，最多亮 5 张
            targetGeneral.chengxiangBonus = 1
            addLog(state, `【${getGeneralName(targetGeneral)}】【称象】获得的牌点数之和为${sumLimit}，下次发动时亮出的牌数+1（最多5张）`)
        } else {
            targetGeneral.chengxiangBonus = 0
        }
        return
    }

    state.deck.unshift(...topCards)
    // 观星：置顶的这几张是技能从未知牌里挑出来的，摸到时算「过牌」（见 combat-stats 的口径）
    noteDeckDraws(state, topCards, { skill: true })
    state.deck.push(...bottomCards)

    // 观星②（界诸葛亮/界姜维）：准备阶段将所有牌置于牌堆底，则本回合结束阶段可再次观星
    if ((targetGeneral.generalId === 'zhugeliang_jie' || targetGeneral.generalId === 'jiangwei_jie')
        && !ctx.guanxingEndPhase
        && topCards.length === 0 && bottomCards.length > 0) {
        targetGeneral.guanxingEndAgain = true
        addLog(state, `【${getGeneralName(targetGeneral)}】【观星】将所有牌置于牌堆底，本回合结束阶段可再次观星`)
    }

    addLog(state, `【${getGeneralName(targetGeneral)}】完成【观星】排列（${topCards.length}张置顶，${bottomCards.length}张置底）`)
    state.pendingResponseQueue.shift()
    if (ctx.guanxingEndPhase) {
        continueEndPhase(state)
        return
    }
    continueFromPrepPhase(state)
    return
}

export function respondFireAttackShow(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx<Required<Pick<PendingContext, 'userIndex'>>>(pending)

    if (ctx.stage === 'show') {
        // 询问入队时目标还有手牌，轮到响应时可能已被前面的结算用光。
        // 此时展示和放弃都凑不出牌，必须自己收尾，否则队列停在原地、
        // 调用方兜底的 decline 再撞一次同样的错误，只能强制跳过。
        if (targetGeneral.hand.length === 0) {
            addLog(state, `【${getGeneralName(targetGeneral)}】没有手牌，【火攻】未造成伤害`)
            state.pendingResponseQueue.shift()
            const fireUserNone = state.generals[ctx.userIndex]
            if (fireUserNone) resolveMiaoyanNoDamage(state, fireUserNone)
            return
        }
        // 展示是强制行为，手上必须亮一张。指定的牌不在手里（被前面的结算换走、
        // 或是别的响应类型复用了同一份负载）时由引擎代选第一张，
        // 而不是返回 error——那会让队列停在原地，兜底的放弃同样非法，只能强制跳过。
        const pickedIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
        const showIdx = pickedIdx >= 0 ? pickedIdx : 0
        const shownCard = targetGeneral.hand[showIdx]
        addLog(state, `【${getGeneralName(targetGeneral)}】展示了【${cardFullName(shownCard)}】（火攻）`)
        // 亮出的牌对所有角色可见：写入公开标记，界面按手牌区直接展示
        targetGeneral.revealedCardIds = [...new Set([...(targetGeneral.revealedCardIds ?? []), shownCard.id])]
        rememberCards(state, state.generals.indexOf(targetGeneral), [shownCard], '火攻')
        markDaili(state, targetGeneral, [shownCard])
        state.pendingResponseQueue.shift()
        const fireUser = state.generals[ctx.userIndex]
        // 谬焰（王瓘）：记下这张火攻展示过的手牌，阳项结算时一次性收回
        if (fireUser) noteMiaoyanShown(fireUser, shownCard.id)
        // 同三国杀 OL：无论是否有同花色手牌，都交由使用者确认是否弃牌/放弃；
// 没有可弃的牌时客户端把所有手牌置灰、保留「放弃」按钮，不能由引擎静默取消。
        if (fireUser?.alive) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.FIRE_ATTACK_SHOW,
                targetGeneralIndex: ctx.userIndex,
                context: {
                    stage: 'discard',
                    userIndex: ctx.userIndex,
                    victimIndex: state.generals.indexOf(targetGeneral),
                    shownCard,
                    fireAttackCardId: ctx.fireAttackCardId,
                },
            })
        } else {
            addLog(state, `【${getGeneralName(fireUser ?? targetGeneral)}】没有同花色的手牌，【火攻】未造成伤害`)
            if (fireUser) resolveMiaoyanNoDamage(state, fireUser)
        }
        // 晖云（胡班）：记录展示牌，结算结束后选择一项
        if (fireUser && hasSkill(fireUser, 'huban_huiyun')
            && fireUser.huiyunPending && fireUser.huiyunTurn === state.turnSerial) {
            fireUser.huiyunPending = false
            fireUser.huban_huiyun_shownCardId = shownCard.id
            fireUser.huban_huiyun_targetIndex = state.generals.indexOf(targetGeneral)
            pushHuiyunOptions(state, fireUser)
        }
        return
    }

    const victim = ctx.victimIndex !== undefined ? state.generals[ctx.victimIndex] : null
    const shownCard = ctx.shownCard
    if (!victim || !victim.alive || !shownCard) {
        state.pendingResponseQueue.shift()
        return
    }
    if (data.cardId) {
        const pickIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
        if (pickIdx === -1) return { error: '手牌中没有这张牌' }
        const discardCard = targetGeneral.hand[pickIdx]
        if (discardCard.suit !== shownCard.suit) return { error: '需要弃置与展示牌同花色的手牌' }
        targetGeneral.hand.splice(pickIdx, 1)
        enterDiscardPile(state, discardCard)
        maybeZongxuan(state, targetGeneral, [discardCard])
        addLog(state, `【${getGeneralName(targetGeneral)}】弃置【${cardFullName(discardCard)}】，【火攻】对【${getGeneralName(victim)}】造成1点火焰伤害`)
        state.pendingResponseQueue.shift()
        dealDamage(state, targetGeneral, victim, 1, ctx.fireAttackCardId, { nature: 'fire' })
    } else {
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃弃牌，【火攻】未造成伤害`)
        state.pendingResponseQueue.shift()
        resolveMiaoyanNoDamage(state, targetGeneral)
    }
    return
}

export function respondSkillTuxiChoose(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    if (!ctx.zhangliao_tuxi_pickedIndices) ctx.zhangliao_tuxi_pickedIndices = []
    let remainingPicks = ctx.remainingPicks ?? 0
    // 基础张辽／袭爵是放弃全部摸牌，不再补摸；界张辽为少摸等量张
    const zhangliao_tuxi_skipAll = ctx.zhangliao_tuxi_skipAll === true || targetGeneral.generalId === 'zhangliao'
    const zhangliao_tuxi_cap = (ctx.zhangliao_tuxi_cap as number | undefined) ?? 2
    // 支持单目标 targetIndex 或 多目标 targetIndices
    const singleIdx = data.targetIndex as number | undefined
    const multiIdx = data.targetIndices as number[] | undefined
    const targetIndices: number[] = multiIdx ?? (singleIdx !== undefined ? [singleIdx] : [])

    if (targetIndices.length > 0) {
        // 校验数量
        if (targetIndices.length > remainingPicks) return { error: `最多还能选${remainingPicks}名角色` }
        // 校验去重
        const uniqueSet = new Set(targetIndices)
        if (uniqueSet.size !== targetIndices.length) return { error: '不能选择相同的角色' }

        const requestedIds = Array.isArray(data.cardIds) ? data.cardIds
            : (typeof data.cardId === 'string' && targetIndices.length === 1 ? [data.cardId] : [])
        if (requestedIds.length > targetIndices.length) return { error: '指定的牌数超过目标数' }
        const requestedCards: Array<Card | undefined> = []
        for (let i = 0; i < targetIndices.length; i++) {
            const tIdx = targetIndices[i]
            const victim = state.generals[tIdx]
            if (!victim?.alive || victim.hand.length === 0) return { error: `【${getGeneralName(victim)}】没有手牌` }
            if (ctx.zhangliao_tuxi_pickedIndices.includes(tIdx)) return { error: '已经选过此角色' }
            if (tIdx === pending.targetGeneralIndex) return { error: '不能选自己' }
            const reqId = requestedIds[i] || undefined
            if (reqId) {
                const resolved = validateTuxiRequestedCard(targetGeneral, victim, reqId)
                if ('error' in resolved) return resolved
                requestedCards[i] = resolved.card
            }
        }

        // 逐个获取手牌
        for (let i = 0; i < targetIndices.length; i++) {
            const tIdx = targetIndices[i]
            const victim = state.generals[tIdx]
            const requested = requestedCards[i]
            let tuxiTaken: Card
            if (requested) {
                const idx = victim.hand.findIndex((c) => c.id === requested.id)
                tuxiTaken = victim.hand.splice(idx, 1)[0]
            } else {
                const randIdx = randomInt(victim.hand.length)
                tuxiTaken = victim.hand.splice(randIdx, 1)[0]
            }
            targetGeneral.hand.push(tuxiTaken)
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【突袭】，获取了【${getGeneralName(victim)}】的${tuxiShownCard(state, targetGeneral, victim, tuxiTaken)}`)
            ctx.zhangliao_tuxi_pickedIndices.push(tIdx)
            remainingPicks -= 1
        }
        ctx.remainingPicks = remainingPicks

        if (remainingPicks <= 0) {
            if (!ctx.skipAction) {
                const tuxiCount = zhangliao_tuxi_skipAll ? 0 : Math.max(0, zhangliao_tuxi_cap - ctx.zhangliao_tuxi_pickedIndices.length)
                const tuxiDraw = drawCards(state, tuxiCount)
                targetGeneral.hand.push(...tuxiDraw)
                if (tuxiDraw.length > 0) addLog(state, `【${getGeneralName(targetGeneral)}】【突袭】少摸${ctx.zhangliao_tuxi_pickedIndices.length}张，补摸${tuxiDraw.length}张`)
            }
            state.pendingResponseQueue.shift()
            if (ctx.skipAction) {
                state.turnPhase = TurnPhase.DISCARD
                if (targetGeneral.hand.length <= targetGeneral.hp) {
                    finishTurn(state)
                }
            } else {
                state.turnPhase = TurnPhase.ACTION
                addLog(state, `【${getGeneralName(targetGeneral)}】进入出牌阶段`)
            }
        }
    } else {
        // 手动结束：张虎乐綝「少摸若干张牌」= 至少少摸 1 张，未选任何目标不能直接结束；
        // 基础张辽是「放弃摸牌」可改为 0 名角色
        if (!zhangliao_tuxi_skipAll && (ctx.zhangliao_tuxi_pickedIndices?.length ?? 0) === 0) {
            return { error: '【突袭】少摸若干张牌（至少一张），请至少选择一名其他角色' }
        }
        if (!ctx.skipAction) {
            const tuxiCount2 = zhangliao_tuxi_skipAll ? 0 : Math.max(0, zhangliao_tuxi_cap - ctx.zhangliao_tuxi_pickedIndices.length)
            const tuxiDraw2 = drawCards(state, tuxiCount2)
            targetGeneral.hand.push(...tuxiDraw2)
            if (tuxiDraw2.length > 0) addLog(state, `【${getGeneralName(targetGeneral)}】【突袭】少摸${ctx.zhangliao_tuxi_pickedIndices.length}张，补摸${tuxiDraw2.length}张`)
        }
        state.pendingResponseQueue.shift()
        if (ctx.skipAction) {
            state.turnPhase = TurnPhase.DISCARD
            if (targetGeneral.hand.length <= targetGeneral.hp) {
                finishTurn(state)
            }
        } else {
            state.turnPhase = TurnPhase.ACTION
            addLog(state, `【${getGeneralName(targetGeneral)}】进入出牌阶段`)
        }
    }
    return
}

export function respondJudgeIntervene(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    // 判定类待响应一定带 judgingGeneralIndex（构造 pending 处必然写入）
    if (ctx.judgingGeneralIndex === undefined) return { error: '判定上下文缺少角色下标' }
    const judgingGeneral = state.generals[ctx.judgingGeneralIndex]
    const isSkillJudge = !!ctx.judgeType // 技能判定 vs 延时锦囊判定
    const declinedIntervenors: number[] = ctx.declinedIntervenors ?? []

    // 缓释两段式第一步：只问诸葛瑾是否发动；发动后才由判定者挑牌（种子 1973429898 .l60）
    if (ctx.zhugejin_huanshi_stage === 'ask' && typeof ctx.zhugejin_huanshi_ownerIndex === 'number') {
        const owner = state.generals[ctx.zhugejin_huanshi_ownerIndex]
        if (data.action === 'activate' && owner?.alive) {
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.JUDGE_INTERVENE,
                targetGeneralIndex: ctx.judgingGeneralIndex!,
                // 缓释已由诸葛瑾确认发动：由判定者从其牌里挑一张替换判定，没有放弃分支（方案 A）
                context: { ...ctx, zhugejin_huanshi_stage: 'pick', mandatory: true },
            })
            addLog(state, `【${getGeneralName(owner)}】发动【缓释】，由【${getGeneralName(judgingGeneral)}】从其手牌或装备区选择一张牌替换判定`)
            return
        }
        // 未发动：落到下面的「跳过」分支，按放弃处理
    }

    if (data.cardId) {
        const zhugejin_huanshi_ownerIndex = typeof ctx.zhugejin_huanshi_ownerIndex === 'number'
            ? ctx.zhugejin_huanshi_ownerIndex as number : undefined
        const huanshiOwner = zhugejin_huanshi_ownerIndex !== undefined
            ? state.generals[zhugejin_huanshi_ownerIndex] : undefined
        const isHuanshi = !!huanshiOwner
        const isJieGuidao = !isHuanshi && hasSkill(targetGeneral, 'zhangjiao_jie_guidao')
        const isGuidao = !isHuanshi && !isJieGuidao && hasSkill(targetGeneral, 'zhangjiao_guidao')
        const isJieGuicai = !isHuanshi && !isGuidao && !isJieGuidao && hasSkill(targetGeneral, 'simayi_jing_guicai')
        const isShenpin = !isHuanshi && !isGuidao && !isJieGuidao && !isJieGuicai && hasSkill(targetGeneral, 'weiguan_shenpin')
        let replacementCard: Card
        if (isHuanshi) {
            if (!huanshiOwner.alive) return
            // 缓释可用手牌或装备区的牌（装备离场走完整离场联动）
            const removed = removeCardFromHandOrEquip(state, huanshiOwner, data.cardId)
            if ('error' in removed) return { error: '缓释只能选择诸葛瑾的牌' }
            replacementCard = removed
        } else if (isGuidao || isJieGuidao || isJieGuicai) {
            if (isGuidao || isJieGuidao) {
                const picked = findCardInHandOrEquip(targetGeneral, data.cardId)
                if (!picked) return { error: '找不到该牌' }
                if (picked.suit !== CardSuit.SPADE && picked.suit !== CardSuit.CLUB) {
                    return { error: '鬼道须使用黑色牌' }
                }
            }
            const result = removeCardFromHandOrEquip(state, targetGeneral, data.cardId)
            if ('error' in result) return result
            replacementCard = result
        } else if (isShenpin) {
            const ci = targetGeneral.hand.findIndex(c => c.id === data.cardId)
            if (ci === -1) return { error: '神品只能打出手牌' }
            const picked = targetGeneral.hand[ci]
            const curJudge = (ctx.judgeCard as Card | undefined)
                ?? state.discard.find(c => c.id === ctx.judgeCardId)
            if (curJudge && curJudge.suit !== CardSuit.NONE && picked.suit !== CardSuit.NONE) {
                const aRed = curJudge.suit === CardSuit.HEART || curJudge.suit === CardSuit.DIAMOND
                const bRed = picked.suit === CardSuit.HEART || picked.suit === CardSuit.DIAMOND
                if (aRed === bRed) return { error: '神品须打出一张与判定牌颜色不同的牌' }
            }
            targetGeneral.hand.splice(ci, 1)
            enterDiscardPile(state, picked)
            replacementCard = picked
        } else {
            // 鬼才：只能用手牌
            const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
            if (cardIdx === -1) return { error: '手牌中没有此牌' }
            replacementCard = targetGeneral.hand.splice(cardIdx, 1)[0]
            enterDiscardPile(state, replacementCard)
        }

        const skillName = isHuanshi ? '缓释' : judgeInterveneSkillName(targetGeneral)
        const skillOwner = isHuanshi ? huanshiOwner : targetGeneral
        addLog(state, `【${getGeneralName(skillOwner)}】发动【${skillName}】，将判定牌替换为${cardFullName(replacementCard)}`)
        // 极略·鬼才（神司马懿）：以【极略】改判需移去 1 枚“忍”
        if (!isHuanshi && !isGuidao && !isJieGuidao && !isJieGuicai
            && hasSkill(targetGeneral, 'simayi_shen_guicai')
            && !hasSkill(targetGeneral, 'simayi_guicai')
            && !hasSkill(targetGeneral, 'simayi_jing_guicai')) {
            spendRenjie(state, targetGeneral)
        }
        // 鬼道（界张角）：打出的替换牌为♠2~9时摸一张
        if (isJieGuidao && replacementCard.suit === CardSuit.SPADE
            && replacementCard.value >= 2 && replacementCard.value <= 9) {
            const guidaoDraw = drawCards(state, 1)
            targetGeneral.hand.push(...guidaoDraw)
            addLog(state, `【${getGeneralName(targetGeneral)}】【鬼道】以${cardFullName(replacementCard)}替换判定，摸 ${guidaoDraw.length} 张牌`)
        }

        // 替换牌已在上面各分支放入弃牌堆（鬼才：splice 后 push；鬼道/缓释：removeCardFromHandOrEquip 内 push）
        // 此处不可重复 push，否则同一张牌会在弃牌堆出现两次，洗牌后牌堆出现重牌

        // 落英：替换牌先经弃牌逻辑入堆时可能已排队询问，撤下改由判定结算后统一发起
        dropLuoyingAskFor(state, replacementCard.id)

        state.pendingResponseQueue.shift()

        // 修改者加入已询问列表，继续询问剩余介入者
        const newDeclined = [...declinedIntervenors,
            isHuanshi ? zhugejin_huanshi_ownerIndex! : state.generals.indexOf(targetGeneral)]
        const nextIntervenor = findJudgeIntervenor(state, judgingGeneral, newDeclined)

        if (nextIntervenor) {
            const nextIsHuanshi = hasSkill(nextIntervenor, 'zhugejin_huanshi')
            // 还有其他人可以介入 → 继续询问
            state.pendingResponseQueue.unshift({
                type: ResponseType.JUDGE_INTERVENE,
                targetGeneralIndex: state.generals.indexOf(nextIntervenor),
                context: {
                    ...ctx,
                    judgeCardId: replacementCard.id,
                    judgeCard: replacementCard,
                    declinedIntervenors: newDeclined,
                    zhugejin_huanshi_ownerIndex: nextIsHuanshi ? state.generals.indexOf(nextIntervenor) : undefined,
                    zhugejin_huanshi_stage: nextIsHuanshi ? 'ask' : undefined,
                },
            })
            const nextSkillName = judgeInterveneSkillName(nextIntervenor)
            addLog(state, `【${getGeneralName(nextIntervenor)}】可发动【${nextSkillName}】修改判定`)
            return
        }

        // 无人介入 → 结算
        if (isSkillJudge) {
            resolveSkillJudge(state, judgingGeneral, replacementCard, ctx.judgeType as SkillJudgeType, ctx)
            continueFromPrepPhase(state)
        } else {
            const delayedCard = judgingGeneral.judgeZone.find((c: Card) => c.id === ctx.delayedTrickCardId)
                ?? state.discard.find((c: Card) => c.id === ctx.delayedTrickCardId)
            if (delayedCard && judgingGeneral) {
                continueJudgePhase(state, judgingGeneral, replacementCard, delayedCard,
                    ctx.toJudgeCardIds ?? [], ctx.currentJudgeIndex ?? 0, ctx.skipAction ?? false, ctx.skipDraw ?? false)
            }
        }
    } else {
        // 跳过 → 查找下一个介入者
        const currentHuanshiOwnerIndex = typeof ctx.zhugejin_huanshi_ownerIndex === 'number'
            ? ctx.zhugejin_huanshi_ownerIndex as number : undefined
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃修改判定`)

        const newDeclined = [...declinedIntervenors,
            currentHuanshiOwnerIndex !== undefined ? currentHuanshiOwnerIndex : pending.targetGeneralIndex]
        const nextIntervenor = findJudgeIntervenor(state, judgingGeneral, newDeclined)

        if (nextIntervenor) {
            // 还有人可以介入 → 换成新对象指向下一个介入者（对象身份用于判断这一步是否推进）
            const nextIsHuanshi = hasSkill(nextIntervenor, 'zhugejin_huanshi')
            const nextIntervenorIdx = state.generals.indexOf(nextIntervenor)
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.JUDGE_INTERVENE,
                targetGeneralIndex: nextIntervenorIdx,
                context: {
                    ...ctx,
                    declinedIntervenors: newDeclined,
                    zhugejin_huanshi_ownerIndex: nextIsHuanshi ? nextIntervenorIdx : undefined,
                    zhugejin_huanshi_stage: nextIsHuanshi ? 'ask' : undefined,
                },
            })
            const nextSkillName = judgeInterveneSkillName(nextIntervenor)
            addLog(state, `【${getGeneralName(nextIntervenor)}】可发动【${nextSkillName}】修改判定`)
            return
        }

        // 无人介入 → 用原判定牌结算
        state.pendingResponseQueue.shift()

        const origJudgeCard = state.discard.find((c: Card) => c.id === ctx.judgeCardId)
            ?? (ctx.judgeCard as Card | undefined)
        if (!origJudgeCard || !judgingGeneral) return

        if (isSkillJudge) {
            resolveSkillJudge(state, judgingGeneral, origJudgeCard, ctx.judgeType as SkillJudgeType, ctx)
            continueFromPrepPhase(state)
        } else {
            const delayedCard = judgingGeneral.judgeZone.find((c: Card) => c.id === ctx.delayedTrickCardId)
                ?? state.discard.find((c: Card) => c.id === ctx.delayedTrickCardId)
            if (delayedCard) {
                continueJudgePhase(state, judgingGeneral, origJudgeCard, delayedCard,
                    ctx.toJudgeCardIds ?? [], ctx.currentJudgeIndex ?? 0, ctx.skipAction ?? false, ctx.skipDraw ?? false)
            }
        }
    }
    return
}

export function respondSkillMijiGive(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const mctx = pendingCtx(pending)
    const giverIdx = state.generals.indexOf(targetGeneral)
    if (mctx.phase === 'target') {
        const chosenIdx = data.targetIndex as number | undefined
        if (chosenIdx === undefined || data.action === 'decline') {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃交牌（秘计）`)
            advanceTurnGuarded(state)
            return
        }
        const receiver = state.generals[chosenIdx]
        const candidates = (mctx.candidateIndices as number[]) ?? []
        if (!receiver || !receiver.alive || !candidates.includes(chosenIdx)) {
            return { error: '须选择一名其他存活角色' }
        }
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_MIJI_GIVE,
            targetGeneralIndex: giverIdx,
            context: {
                skillId: 'wangyi_miji',
                phase: 'cards',
                count: mctx.count ?? 0,
                wangyi_miji_receiverIndex: chosenIdx,
            },
        })
        addLog(state, `【${getGeneralName(targetGeneral)}】选择将手牌交给【${getGeneralName(receiver)}】`)
        return
    }

    const count = Math.max(0, mctx.count ?? 0)
    const receiverIdx = mctx.wangyi_miji_receiverIndex as number | undefined
    const receiver = receiverIdx !== undefined ? state.generals[receiverIdx] : undefined
    if (!receiver?.alive) {
        state.pendingResponseQueue.shift()
        advanceTurnGuarded(state)
        return
    }
    const ids: string[] = data.cardIds
        ?? (data.cardId ? [data.cardId] : [])
    if (ids.length === 0 || data.action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃交牌（秘计）`)
        advanceTurnGuarded(state)
        return
    }
    // 界王异可只交至多等量的手牌，基础王异须交足等量
    if (ids.length > count) return { error: `最多只能交 ${count} 张手牌` }
    if (targetGeneral.generalId !== 'wangyi_jie' && ids.length !== count) return { error: `须选择 ${count} 张手牌` }
    if (new Set(ids).size !== ids.length) return { error: '选择的牌重复' }
    const indices: number[] = []
    for (const id of ids) {
        const i = targetGeneral.hand.findIndex((c: Card) => c.id === id)
        if (i === -1) return { error: '手牌中没有此牌' }
        indices.push(i)
    }
    const gift = indices.sort((a, b) => b - a).map(i => targetGeneral.hand.splice(i, 1)[0])
    receiver.hand.push(...gift)
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(targetGeneral)}】将 ${gift.length} 张手牌交给【${getGeneralName(receiver)}】（秘计）`)
    advanceTurnGuarded(state)
    return
}

/**
 * 乱武中出【杀】的结算。
 * 设伏询问插在上面时牌还留在手里；放弃后由 shefu_resume 的 autoExecute 调用这里续接。
 */
export function resolveLuanwuSlashUse(
    state: GameState,
    userIndex: number,
    cardId: string,
    jiaxu_luanwu_userIndex: number,
    jiaxu_luanwu_remainingIndices: number[],
    jiaxu_luanwu_nearestIndices: number[],
): void {
    const targetGeneral = state.generals[userIndex]
    const cardIdx = targetGeneral?.hand.findIndex(c => c.id === cardId) ?? -1
    if (!targetGeneral?.alive || cardIdx < 0) return
    const card = targetGeneral.hand[cardIdx]
    targetGeneral.hand.splice(cardIdx, 1)
    enterDiscardPile(state, card)

    if (jiaxu_luanwu_nearestIndices.length === 1) {
        // 唯一最近 → 直接对该角色使用杀
        const nearestIdx = jiaxu_luanwu_nearestIndices[0]
        const nearest = state.generals[nearestIdx]
        addLog(state, `【${getGeneralName(targetGeneral)}】在乱武中对【${getGeneralName(nearest)}】使用了【杀】`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: nearestIdx,
            context: {
                attackerGeneralIndex: userIndex,
                attackCard: card,
                // 乱武视为该角色打出的【杀】，需尊重其【无双】
                requiredDodges: hasWushuangSkill(targetGeneral) ? 2 : 1,
                dodgesReceived: 0,
            },
        })
    } else if (jiaxu_luanwu_nearestIndices.length > 1) {
        // 多个最近 → 让玩家选目标
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_LUANWU_PICK_TARGET,
            targetGeneralIndex: userIndex,
            context: {
                attackCard: card,
                candidateIndices: jiaxu_luanwu_nearestIndices,
            },
        })
        const names = jiaxu_luanwu_nearestIndices.map(i => getGeneralName(state.generals[i])).join('、')
        addLog(state, `【${getGeneralName(targetGeneral)}】在乱武中出杀，距离最近有多人（${names}），请选择目标`)
    }

    state.pendingLuanwu = { jiaxu_luanwu_userIndex, jiaxu_luanwu_remainingIndices }
}

export function respondSkillLuanwuResponse(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)

    // 下一名角色等本次结算（出闪 / 伤害 / 濒死）全部结束后再询问
    const scheduleNext = () => {
        state.pendingLuanwu = {
            jiaxu_luanwu_userIndex: ctx.jiaxu_luanwu_userIndex ?? state.generals.indexOf(targetGeneral),
            jiaxu_luanwu_remainingIndices: ctx.jiaxu_luanwu_remainingIndices ?? [],
        }
    }

    // ── 嚣翻（彭羕）：观看牌堆底，取一张【杀】响应
    if (data.action === 'xiaofan') return startXiaofanResponse(state, targetGeneral, pending, 'slash')
    if (data.cardId) {
        const lwCard = targetGeneral.hand.find(c => c.id === data.cardId)
        if (lwCard && anranCardBlocked(state, lwCard)) return { error: '【岸然】：这张牌本回合不能使用' }
        if (lwCard && gezhiBlocksCard(state, targetGeneral, lwCard)) return { error: '【革制】：本回合只能使用指定类别的牌' }
    }
    // ── 剩墨（族王明山）：需要使用基本牌时，从本回合弃牌堆取牌，视为使用【杀】
    if (data.action === 'shengmo') {
        const sm = takeShengmoCardForResponse(state, targetGeneral, data.cardId, BasicCardName.ATTACK)
        if ('error' in sm) return sm
        if (!sm.usable) return
        state.pendingResponseQueue.shift()
        const userIndex = state.generals.indexOf(targetGeneral)
        const jiaxu_luanwu_userIndex = ctx.jiaxu_luanwu_userIndex ?? userIndex
        const jiaxu_luanwu_remainingIndices = ctx.jiaxu_luanwu_remainingIndices ?? []
        const nearest = ctx.jiaxu_luanwu_nearestIndices ?? []
        state.pendingLuanwu = { jiaxu_luanwu_userIndex, jiaxu_luanwu_remainingIndices }
        const vc = makeShengmoVirtualBasic(state, targetGeneral, BasicCardName.ATTACK)
        if (nearest.length === 1) {
            const nearestIdx = nearest[0]
            addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】在乱武中视为对【${getGeneralName(state.generals[nearestIdx])}】使用【杀】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: nearestIdx,
                context: {
                    attackerGeneralIndex: userIndex,
                    attackCard: vc,
                    requiredDodges: hasWushuangSkill(targetGeneral) ? 2 : 1,
                    dodgesReceived: 0,
                },
            })
        } else if (nearest.length > 1) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_LUANWU_PICK_TARGET,
                targetGeneralIndex: userIndex,
                context: { attackCard: vc, candidateIndices: nearest },
            })
            const names = nearest.map(i => getGeneralName(state.generals[i])).join('、')
            addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】在乱武中视为使用【杀】，距离最近有多人（${names}），请选择目标`)
        }
        return
    }

    if (data.cardId) {
        // 出杀
        const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
        if (cardIdx === -1) return { error: '手牌中找不到此牌' }
        const card = targetGeneral.hand[cardIdx]
        if (!isCardUsableAsAttack(targetGeneral, card)) return { error: '需要出【杀】' }
        state.pendingResponseQueue.shift()

        const userIndex = state.generals.indexOf(targetGeneral)
        const jiaxu_luanwu_userIndex = ctx.jiaxu_luanwu_userIndex ?? userIndex
        const jiaxu_luanwu_remainingIndices = ctx.jiaxu_luanwu_remainingIndices ?? []
        // 确认前点好了目标：直接用这个目标，不再弹“多个最近选一个”
        const pickedTargetIdx = data.targetIndex as number | undefined
        const jiaxu_luanwu_nearestIndices = typeof pickedTargetIdx === 'number'
            && (ctx.jiaxu_luanwu_nearestIndices ?? []).includes(pickedTargetIdx)
            ? [pickedTargetIdx]
            : (ctx.jiaxu_luanwu_nearestIndices ?? [])
        // 设伏（程昱 / ☆设伏）：乱武的【杀】也是“使用”，出牌阶段外同样要问
        if (shefuNegateOnUseWithResume(state, targetGeneral, card, {
            kind: 'luanwu_slash', userIndex, cardId: card.id,
            jiaxu_luanwu_userIndex, jiaxu_luanwu_remainingIndices, jiaxu_luanwu_nearestIndices,
        })) return
        resolveLuanwuSlashUse(state, userIndex, card.id, jiaxu_luanwu_userIndex, jiaxu_luanwu_remainingIndices, jiaxu_luanwu_nearestIndices)
    } else {
        // 放弃 → 失去1点体力
        state.pendingResponseQueue.shift()
        loseHp(state, targetGeneral, 1)
        scheduleNext()
    }
    return
}

export function respondSkillShuomengCard(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const sctx = pendingCtx(pending)
    const cardId = data.cardId
    if (!cardId) return { error: '请选择一张手牌拼点' }
    const cardIdx = targetGeneral.hand.findIndex((c: Card) => c.id === cardId)
    if (cardIdx === -1) return { error: '手牌中没有此牌' }

    if (sctx.phase !== 'second') {
        const opponent = state.generals[sctx.opponentIndex as number]
        // 拼点目标必须有手牌；没有手牌的角色不能作为说盟目标，无法拼点时取消
        if (!opponent || !opponent.alive || opponent.hand.length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】说盟的目标已无法拼点，取消`)
            resumeShuomengPhase(state, sctx.sunqian_shuomeng_resume as string | undefined, {
                skipAction: !!sctx.sunqian_shuomeng_skipAction,
                skipDraw: !!sctx.sunqian_shuomeng_skipDraw,
            })
            return
        }
        const card = targetGeneral.hand.splice(cardIdx, 1)[0]
        enterDiscardPile(state, card)
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_SHUOMENG_CARD,
            targetGeneralIndex: state.generals.indexOf(opponent),
            context: {
                skillId: 'sunqian_shuomeng',
                phase: 'second',
                opponentIndex: state.generals.indexOf(targetGeneral),
                sunqian_shuomeng_firstCard: card,
                sunqian_shuomeng_firstOwnerIndex: state.generals.indexOf(targetGeneral),
                sunqian_shuomeng_resume: sctx.sunqian_shuomeng_resume,
                sunqian_shuomeng_skipAction: sctx.sunqian_shuomeng_skipAction,
                sunqian_shuomeng_skipDraw: sctx.sunqian_shuomeng_skipDraw,
            },
        })
        addLog(state, `【${getGeneralName(targetGeneral)}】拼点亮出${cardFullName(card)}`)
        return
    }

    const card = targetGeneral.hand.splice(cardIdx, 1)[0]
    enterDiscardPile(state, card)
    state.pendingResponseQueue.shift()

    const sunqian_shuomeng_firstCard = sctx.sunqian_shuomeng_firstCard as Card
    const initiator = state.generals[sctx.sunqian_shuomeng_firstOwnerIndex as number]
    const smResume = sctx.sunqian_shuomeng_resume as string | undefined
    const smExtra = { skipAction: !!sctx.sunqian_shuomeng_skipAction, skipDraw: !!sctx.sunqian_shuomeng_skipDraw }
    if (!sunqian_shuomeng_firstCard || !initiator) {
        resumeShuomengPhase(state, smResume, smExtra)
        return
    }
    const win = sunqian_shuomeng_firstCard.value > card.value
    addLog(state, `【${getGeneralName(initiator)}】发动【说盟】与【${getGeneralName(targetGeneral)}】拼点：${valueName(sunqian_shuomeng_firstCard.value)} vs ${valueName(card.value)}，${win ? '赢' : '没赢'}`)
    if (win) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(initiator),
            context: {
                skillId: 'sunqian_shuomeng_wuzhong',
                skillName: '无中生有',
                description: '说盟拼点赢，视为使用【无中生有】',
                autoExecute: true,
                sunqian_shuomeng_resume: smResume,
                sunqian_shuomeng_skipAction: sctx.sunqian_shuomeng_skipAction,
                sunqian_shuomeng_skipDraw: sctx.sunqian_shuomeng_skipDraw,
            },
        })
        maybeQianya(state, initiator)
        addLog(state, `【${getGeneralName(initiator)}】视为使用【无中生有】`)
        return
    }
    // 没赢：其视为对孙乾使用【过河拆桥】
    const hasTargetCard = initiator.hand.length > 0
        || Object.values(initiator.equip).some((c) => !!c)
        || initiator.judgeZone.length > 0
    if (hasTargetCard) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                trickType: 'dismantle',
                targetIndex: state.generals.indexOf(initiator),
                label: '说盟',
                sunqian_shuomeng_resume: smResume,
                sunqian_shuomeng_skipAction: sctx.sunqian_shuomeng_skipAction,
                sunqian_shuomeng_skipDraw: sctx.sunqian_shuomeng_skipDraw,
            },
        })
        maybeQianya(state, initiator)
        addLog(state, `【${getGeneralName(targetGeneral)}】视为对【${getGeneralName(initiator)}】使用【过河拆桥】，由【${getGeneralName(targetGeneral)}】选择弃置哪张牌`)
        return
    }
    resumeShuomengPhase(state, smResume, smExtra)
    return
}

export function respondXuanbeiPick(
    state: GameState,
    yangyan: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx<Required<Pick<PendingContext, 'yangyan_xuanbei_targetIndex'>>>(pending)
    const chooser = state.generals[ctx.yangyan_xuanbei_targetIndex]
    if (!chooser?.alive || !yangyan.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const slotOrder = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
    const rawAction = data.action as string | undefined
    const actionHasCards = (a: string | undefined): boolean => {
        if (a === 'hand') return chooser.hand.length > 0
        if (a === 'judge') return chooser.judgeZone.length > 0
        return slotOrder.some(s => s === a && !!chooser.equip[s])
    }
    const autoSlot = slotOrder.find(s => !!chooser.equip[s])
    const action = actionHasCards(rawAction)
        ? rawAction as string
        : chooser.hand.length > 0 ? 'hand'
            : autoSlot ?? (chooser.judgeZone.length > 0 ? 'judge' : '')
    if (!action) {
        state.pendingResponseQueue.shift()
        return
    }

    let card: Card | undefined
    if (action === 'hand') {
        const wantCardId = data.cardId as string | undefined
        let idx = wantCardId && yangyan.faction === chooser.faction
            ? chooser.hand.findIndex(c => c.id === wantCardId)
            : -1
        if (idx === -1) idx = randomInt(chooser.hand.length)
        card = chooser.hand.splice(idx, 1)[0]
        checkTuntian(state, chooser)
        triggerLianying(state, chooser)
    } else if (action === 'judge') {
        card = chooser.judgeZone.splice(0, 1)[0]
    } else {
        const slot = action as keyof typeof chooser.equip
        card = chooser.equip[slot]
        if (!card) {
            state.pendingResponseQueue.shift()
            return
        }
        clearEquipSlot(state, chooser, slot)
        triggerXiaoji(state, chooser)
        checkTuntian(state, chooser)
    }
    state.pendingResponseQueue.shift()
    if (!card) return

    const slashCard: Card = {
        id: card.id,
        suit: card.suit,
        value: card.value,
        category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
        noRange: true,
        noAttackLimit: true,
    }
    if (chooser.cannotSlashTurn) {
        chooser.hand.push(card)
        addLog(state, `【${getGeneralName(chooser)}】无法使用【杀】，${cardFullName(card)}未被使用`)
        return
    }
    yangyan.xuanbeiSlashId = slashCard.id
    yangyan.xuanbeiDamaged = false
    addLog(state, `【${getGeneralName(yangyan)}】【选备】令【${getGeneralName(chooser)}】将${cardFullName(card)}当无距离限制的【杀】使用`)
    const used = handleSlashUse(state, chooser, slashCard, -1, [yangyan], false)
    if (used && 'error' in used) {
        yangyan.xuanbeiSlashId = undefined
        yangyan.xuanbeiDamaged = undefined
        chooser.hand.push(card)
        addLog(state, `【${getGeneralName(chooser)}】无法使用【杀】，${cardFullName(card)}未被使用`)
    }
}

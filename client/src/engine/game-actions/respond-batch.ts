import { enterDiscardPile } from './card-loss-hooks'
import { chizhangBlocksCard } from './legal-gates'
/**
 * 一批低依赖的响应/结算辅助处理器（无懈响应、南蛮万箭、防守闪、自动执行续接等）
 *
 * 仍留在主干的私有函数与 turn-manager 入口由 initRespondBatch(deps) 注入。
 */
import { rememberCards } from '../ai-memory'
import { anyoneHasNegate, canLiuxieZhuitingNegateCard, canRespondNegate, canUseFanceAsNegate, canUseGuojiaSpLunshiAsNegate, canUseQiongtu, cardDisplayName, cardFullName } from '../card-utils'
import { cardNameLength, cardNameLengthOf } from '../card-name-length'
import { claimDeckDraws, recordDraws } from '../combat-stats'
import { drawCards } from '../deck'
import { addFx, addLog, controlsGeneral, getActiveGeneral, getAttackRange, noteArmorNullify } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import type { PendingContext } from '../pending-context'
import { noteDecline } from '../public-events'
import { randomInt } from '../rng'
import { applyCardNullifiedHooks, applyNegateResolvedHooks } from '../rule-hooks'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { AUTO_EXECUTE_HANDLERS } from './auto-execute'
import { effectiveArmorOf, noteTongshangArmorEffect, noteTongshangSharedEffect, weaponEffectOf } from './tongshang-utils'
import { anranCardBlocked, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, findCardInHandOrEquip, getDiscardPileCards, gezhiBlocksCard, gezhiBlocksCategory, hasSkill, hasWeimu, markZhenyuUsed, pickZhenyuChainTarget, pushReplacedEquip, recoverHp, triggerXiaoji, xianzhenIgnoresArmor, zhanshenEffect, zhenyuBlockedReason , hasWushuangSkill, wineUsableThisTurn } from './base'
import { askJizhiAfterNegate, askSkill, chainGeneral, checkMingzhe, dealDamage, drawForGeneral, handleDeath, removeCardFromHandOrEquip, triggerNishou } from './damage'
import { maybeLiubaLiuzhuanMark } from './weizi-skills'
import { applyMengmoSwap, validateMengmoDiscard } from './mengmo-swap'
import { maybeZhujunShanJujiang } from './wangyun-zu-skills'
import { maybeZhangliaoMouTuxi } from './zhangliao-mou-skills'
import { runCardGainHooks, runHandIncreaseHooks } from './card-gain-hooks'
import { handleDodgeResponse, handleDodgeSucceeded, isCardUsableAsDodge, jianECannotNegate, markJianENegate, startAocaiPanel } from './dodge-response'
import { applyGuanhaiXiewanDodge } from './guanhai-response'
import { applyFutongDuanjuAoeDodge } from './futong-zhugedan-skills'
import { applyYingyingDodge } from './zhangni-skills'
import { noteExpansionCardUsed } from './expansion-cards'
import { runResponseCardUseHooks } from './response-card-use-hooks'
import { deferLonghunDiscardPick, resolveLonghunPairCards } from './longhun-utils'
import { enqueueDanlaoAoePrompt } from './yangxiu-yanbaihu-skills'

export { applyZanheResponse } from './feishi-skills'

import { BasicCardName, IntentRespond, Card, CardCategory, CardSuit, EquipmentCardName, GameMode, GameState, GeneralInstance, PendingResponse, ResponseType, TrickCardName, TrickType, TurnPhase, IntentUseSkill, isSpireVariant } from 'sgsoffline-shared'

import { noteTargetedCardRecord } from './target-registry'
import { kongchengBlocksTarget } from '../target-predicates'

interface TrickCaseArgs {
    state: GameState
    general: GeneralInstance
    card: Card
    targets: GeneralInstance[]
    triggerJizhi: boolean
    isBlackCard: boolean
    aoeExclude: number[]
    extra: Record<string, unknown> | undefined
}

interface ConfirmCaseArgs {
    state: GameState
    targetGeneral: GeneralInstance
    pending: PendingResponse
    data: IntentRespond
    ctx: PendingContext
    action: string | undefined
    name: string
}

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

export interface InitRespondBatchDeps {
    applyDongxuDodge: typeof import('./index').applyDongxuDodge
    applyLingshuResponse: typeof import('./index').applyLingshuResponse
    applyXuanzhuResponse: typeof import('./respond-tail').applyXuanzhuResponse
    applyZhendanRespond: typeof import('./respond-tail').applyZhendanRespond
    blockedByQianxi: typeof import('./respond-tail').blockedByQianxi
    cannotUseHandCards: typeof import('./skill-core').cannotUseHandCards
    consumeWineBonus: typeof import('./card-play-tail').consumeWineBonus
    continueFromPrepPhase: typeof import('../turn-manager').continueFromPrepPhase
    equippedCount: typeof import('./skill-core').equippedCount
    finishTurn: typeof import('../turn-finish').finishTurn
    fuqiBlocksResponse: typeof import('./skill-core').fuqiBlocksResponse
    gainedHandBaseline: typeof import('./respond-helpers').gainedHandBaseline
    getDirectionalTargets: typeof import('./card-play-tail').getDirectionalTargets
    isZhichiImmune: typeof import('./skill-core').isZhichiImmune
    isCardUsableAsAttack: typeof import('./card-play-tail').isCardUsableAsAttack
    maybeCongjian: typeof import('./skill-core').maybeCongjian
    maybeDoubleSwords: typeof import('./card-play').maybeDoubleSwords
    maybeHongyuan: typeof import('./skill-hooks').maybeHongyuan
    maybeQianya: typeof import('./card-play').maybeQianya
    maybeWeishuDraw: typeof import('./skill-hooks').maybeWeishuDraw
    maybeYingtuTrigger: typeof import('./skill-hooks').maybeYingtuTrigger
    ownershipBaseline: typeof import('./respond-helpers').ownershipBaseline
    resolveNegateWindow: typeof import('./skill-core').resolveNegateWindow
    slashLimitReached: typeof import('./skill-use').slashLimitReached
    triggerJianjiang: typeof import('./card-play-tail').triggerJianjiang
    tuxiPickCap: typeof import('./respond-helpers').tuxiPickCap
    tuxiShownCard: typeof import('./respond-helpers').tuxiShownCard
    validateTuxiRequestedCard: typeof import('./respond-helpers').validateTuxiRequestedCard
    zhenshanRequiredBasic: typeof import('./respond-tail').zhenshanRequiredBasic
}

let applyDongxuDodge: InitRespondBatchDeps['applyDongxuDodge']
let applyLingshuResponse: InitRespondBatchDeps['applyLingshuResponse']
let applyXuanzhuResponse: InitRespondBatchDeps['applyXuanzhuResponse']
let applyZhendanRespond: InitRespondBatchDeps['applyZhendanRespond']
let blockedByQianxi: InitRespondBatchDeps['blockedByQianxi']
let cannotUseHandCards: InitRespondBatchDeps['cannotUseHandCards']
let consumeWineBonus: InitRespondBatchDeps['consumeWineBonus']
let continueFromPrepPhase: InitRespondBatchDeps['continueFromPrepPhase']
let equippedCount: InitRespondBatchDeps['equippedCount']
let finishTurn: InitRespondBatchDeps['finishTurn']
let fuqiBlocksResponse: InitRespondBatchDeps['fuqiBlocksResponse']
let gainedHandBaseline: InitRespondBatchDeps['gainedHandBaseline']
let getDirectionalTargets: InitRespondBatchDeps['getDirectionalTargets']
let isZhichiImmune: InitRespondBatchDeps['isZhichiImmune']
let isCardUsableAsAttack: (general: GeneralInstance, card: Card) => boolean
let maybeCongjian: InitRespondBatchDeps['maybeCongjian']
let maybeDoubleSwords: InitRespondBatchDeps['maybeDoubleSwords']
let maybeHongyuan: InitRespondBatchDeps['maybeHongyuan']
let maybeQianya: InitRespondBatchDeps['maybeQianya']
let maybeWeishuDraw: InitRespondBatchDeps['maybeWeishuDraw']
let maybeYingtuTrigger: InitRespondBatchDeps['maybeYingtuTrigger']
let ownershipBaseline: InitRespondBatchDeps['ownershipBaseline']
let resolveNegateWindow: InitRespondBatchDeps['resolveNegateWindow']
let slashLimitReached: InitRespondBatchDeps['slashLimitReached']
let triggerJianjiang: InitRespondBatchDeps['triggerJianjiang']
let tuxiPickCap: InitRespondBatchDeps['tuxiPickCap']
let tuxiShownCard: InitRespondBatchDeps['tuxiShownCard']
let validateTuxiRequestedCard: InitRespondBatchDeps['validateTuxiRequestedCard']
let zhenshanRequiredBasic: InitRespondBatchDeps['zhenshanRequiredBasic']

export function initRespondBatch(deps: InitRespondBatchDeps): void {
    applyDongxuDodge = deps.applyDongxuDodge
    applyLingshuResponse = deps.applyLingshuResponse
    applyXuanzhuResponse = deps.applyXuanzhuResponse
    applyZhendanRespond = deps.applyZhendanRespond
    blockedByQianxi = deps.blockedByQianxi
    cannotUseHandCards = deps.cannotUseHandCards
    consumeWineBonus = deps.consumeWineBonus
    continueFromPrepPhase = deps.continueFromPrepPhase
    equippedCount = deps.equippedCount
    finishTurn = deps.finishTurn
    fuqiBlocksResponse = deps.fuqiBlocksResponse
    gainedHandBaseline = deps.gainedHandBaseline
    getDirectionalTargets = deps.getDirectionalTargets
    isZhichiImmune = deps.isZhichiImmune
    isCardUsableAsAttack = deps.isCardUsableAsAttack
    maybeCongjian = deps.maybeCongjian
    maybeDoubleSwords = deps.maybeDoubleSwords
    maybeHongyuan = deps.maybeHongyuan
    maybeQianya = deps.maybeQianya
    maybeWeishuDraw = deps.maybeWeishuDraw
    maybeYingtuTrigger = deps.maybeYingtuTrigger
    ownershipBaseline = deps.ownershipBaseline
    resolveNegateWindow = deps.resolveNegateWindow
    slashLimitReached = deps.slashLimitReached
    triggerJianjiang = deps.triggerJianjiang
    tuxiPickCap = deps.tuxiPickCap
    tuxiShownCard = deps.tuxiShownCard
    validateTuxiRequestedCard = deps.validateTuxiRequestedCard
    zhenshanRequiredBasic = deps.zhenshanRequiredBasic
}

/**
 * 承启当【无懈可击】的代价：调用方给了 cardIds 就用玩家的选牌（校验存在与至少两张），
 * 没给才由引擎挑一套最省的（优先两张，其次字数之和最小）。
 */
function pickChengqiNegateCost(
    general: GeneralInstance,
    ids: string[],
): { cards: Card[] } | { error: string } {
    if (ids.length > 0) {
        const cards: Card[] = []
        for (const id of [...new Set(ids)]) {
            const card = general.hand.find(c => c.id === id)
            if (!card) return { error: '手牌中没有这张牌' }
            cards.push(card)
        }
        if (cards.length < 2) return { error: '【承启】需要至少两张手牌' }
        return { cards }
    }
    const need = cardNameLengthOf(TrickCardName.NEGATE)
    const hand = general.hand
    let best: Card[] | undefined
    let bestSum = Infinity
    for (let i = 0; i < hand.length; i++) {
        for (let j = i + 1; j < hand.length; j++) {
            const sum = cardNameLength(hand[i]) + cardNameLength(hand[j])
            if (sum < need || sum >= bestSum) continue
            best = [hand[i], hand[j]]
            bestSum = sum
        }
    }
    if (best) return { cards: best }
    const cards: Card[] = []
    let sum = 0
    for (const c of [...hand].sort((a, b) => cardNameLength(b) - cardNameLength(a))) {
        cards.push(c)
        sum += cardNameLength(c)
        if (sum >= need && cards.length >= 2) return { cards }
    }
    return { error: `【承启】的牌名字数不足（需要 ${need} 字）` }
}

/**
 * 无懈响应的表现层事件：界面据此播「无懈可击」特效。
 * `counter` 标记这一次是反制无懈（对无懈的无懈），表现层会给一套更醒目的动画。
 */
/**
 * 【无懈可击】算「使用」（规则集：响应锦囊使用的【无懈可击】属于使用牌，不是打出牌）：
 * 它走独立的 negateWindow 分支、不经过 handleUseCard，所以这里补上统一的用牌记账，
 * 让「本阶段使用牌数」「本回合使用过的牌」以及「使用牌时/后」类技能都能看到它。
 */
function noteNegateCardUse(state: GameState, general: GeneralInstance, card?: Card): void {
    const played: Card = card
        ? { ...card, name: TrickCardName.NEGATE, category: CardCategory.TRICK, trickType: TrickType.INSTANT }
        : {
            id: `wuxie-${state.turnSerial ?? 0}-${state.generals.indexOf(general)}-${state.log.length}`,
            suit: CardSuit.NONE,
            value: 0,
            category: CardCategory.TRICK,
            name: TrickCardName.NEGATE,
            trickType: TrickType.INSTANT,
            virtual: true,
        }
    noteExpansionCardUsed(state, general, played, [], undefined, false)
    // 无懈可击属于使用牌：百出等「使用牌后」技能同样触发
    runResponseCardUseHooks(state, general, played)
}

function noteNegateFx(state: GameState, generalIndex: number, counter: boolean): void {
    const nw = state.negateWindow
    // 「最近行动」的无懈可击卡要显示目标：优先取被抵消锦囊的目标下标；
    // 无中生有 / 洞烛先机这类对自己结算的锦囊没有目标下标（-1），用窗口里记下的目标名回查座位。
    let targets: number[] = []
    if (nw) {
        if (nw.trickTargetIndex >= 0) {
            targets = [nw.trickTargetIndex]
        } else if (nw.trickTargetName) {
            const idx = state.generals.findIndex((g) => getGeneralName(g) === nw.trickTargetName)
            if (idx >= 0) targets = [idx]
        }
    }
    addFx(state, {
        kind: 'use',
        actor: generalIndex,
        targets,
        cardName: TrickCardName.NEGATE,
        counter,
        ...(nw?.trickCardName ? { targetCardName: nw.trickCardName } : {}),
    })
}

export function handleNegateRespondImpl(
    state: GameState,
    playerId: string,
    data: { cardId?: string; cardIds?: string[]; generalIndex: number; skillId?: string; targetIndex?: number },
): { error: string } | void {
    const nw = state.negateWindow
    if (!nw) return { error: '当前没有无懈可击询问' }

    // ── 反侧（昌豨）：将场上一张牌当【无懈可击】使用（需当前前半句排列下条件满足） ──
    if (data.skillId === 'changxi_fance') {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!hasSkill(general, 'changxi_fance')) return { error: '你没有此技能' }
        if (!canUseFanceAsNegate(state, general)) return { error: '【反侧】当前条件不满足或本阶段已发动过' }
        const rawId = String(data.cardId ?? data.cardIds?.[0] ?? '')
        const equipCard = Object.values(general.equip ?? {}).find(c => !!c && (c as Card).id === rawId) as Card | undefined
        const judgeIdx = general.judgeZone.findIndex(c => c.id === rawId)
        const fieldCard = equipCard ?? (judgeIdx >= 0 ? general.judgeZone[judgeIdx] : undefined)
        if (!fieldCard) return { error: '请选择你装备区或判定区的一张牌' }
        if (equipCard) {
            for (const slot of Object.keys(general.equip ?? {})) {
                if ((general.equip as any)[slot]?.id === fieldCard.id) (general.equip as any)[slot] = undefined
            }
        } else {
            general.judgeZone.splice(judgeIdx, 1)
        }
        enterDiscardPile(state, fieldCard)
        general.fancePhase = currentPhaseKey(state)
        const fanceCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, fanceCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = true
        nw.lastNegateCardId = fieldCard.id
        const fanceTrickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, nw.isCurrentlyNegated
            ? `【${getGeneralName(general)}】发动【反侧】，将${cardFullName(fieldCard)}当【无懈可击】使用，抵消了【${fanceTrickName}】对【${nw.trickTargetName}】的效果`
            : `【${getGeneralName(general)}】发动【反侧】，将${cardFullName(fieldCard)}当【无懈可击】使用，反制无懈，【${fanceTrickName}】继续生效`)
        noteNegateCardUse(state, general)
        applyNegateResolvedHooks(state, general)
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        return
    }
    // ── 盟谟（SP鲁肃）：弃手牌至与一名其他角色等量，视为使用【无懈可击】并与其交换区域内的牌 ──
    if (data.skillId === 'lusu_sp_mengmo' && !data.cardId) {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!hasSkill(general, 'lusu_sp_mengmo')) return { error: '你没有此技能' }
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) {
            return { error: '【伏骑】：你不能响应此牌' }
        }
        const targetIdx = data.targetIndex
        const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
        if (!target || !target.alive || target === general) {
            return { error: '【盟谟】请选择一名其他存活角色' }
        }
        if (target.hand.length > general.hand.length) {
            return { error: '【盟谟】只能在目标手牌数不多于你时发动' }
        }
        if (hasSkill(general, 'pengyang_tuishi')) return { error: '【侻失】：你不能使用【无懈可击】' }
        // 弃牌由发动者明确选择（人类在无懈面板自选，AI 传入低价值牌）；先校验再结算，失败不翻窗
        const discardCheck = validateMengmoDiscard(general, target, data.cardIds)
        if (!Array.isArray(discardCheck)) return discardCheck
        const mengmoCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, mengmoCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = true
        nw.lastNegateCardId = undefined
        const mengmoTrickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, nw.isCurrentlyNegated
            ? `【${getGeneralName(general)}】发动【盟谟】，视为使用【无懈可击】，抵消了【${mengmoTrickName}】对【${nw.trickTargetName}】的效果`
            : `【${getGeneralName(general)}】发动【盟谟】，视为使用【无懈可击】，反制无懈，【${mengmoTrickName}】继续生效`)
        noteNegateCardUse(state, general)
        applyNegateResolvedHooks(state, general)
        // 后半段：弃至等量 + 交换手牌、装备区与判定区（同一次发动，同步做完；弃牌按发动者的明确选择）
        applyMengmoSwap(state, general, target, data.cardIds)
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        return
    }
    // ── 穷途（闪张郃）：视为使用【无懈可击】并摸一张牌 ──
    if (data.skillId === 'zhanghe_shan_qiongtu' && !data.cardId) {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!canUseQiongtu(state, general)) return { error: '【穷途】本回合已发动过，或当前不是群势力' }
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) {
            return { error: '【伏骑】：你不能响应此牌' }
        }
        // 这次无懈所响应的牌：锦囊尚未被无懈时为锦囊本身，反制无懈时为上一张无懈
        general.qiongtuNegateCardId = nw.isCurrentlyNegated ? nw.lastNegateCardId : nw.trickCardId
        general.qiongtuPending = true
        general.qiongtuTurn = state.turnSerial
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        const qiongtuCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, qiongtuCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = true
        nw.lastNegateCardId = undefined
        const trickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, nw.isCurrentlyNegated
            ? `【${getGeneralName(general)}】发动【穷途】，视为使用【无懈可击】并摸${drawn.length}张牌，抵消了【${trickName}】对【${nw.trickTargetName}】的效果`
            : `【${getGeneralName(general)}】发动【穷途】，视为使用【无懈可击】并摸${drawn.length}张牌，反制无懈，【${trickName}】继续生效`)
        noteNegateCardUse(state, general)
        applyNegateResolvedHooks(state, general)
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        return
    }

    // ── 承启（族钟繇）：至少两张手牌当【无懈可击】使用 ──
    if (data.skillId === 'zhongyao_zu_chengqi' && !data.cardId) {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!hasSkill(general, 'zhongyao_zu_chengqi')) return { error: '你没有此技能' }
        if (hasSkill(general, 'pengyang_tuishi')) return { error: '【侻失】：你不能使用【无懈可击】' }
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) {
            return { error: '【伏骑】：你不能响应此牌' }
        }
        if (cannotUseHandCards(state, general)) {
            return { error: '【雄乱】：本回合不能使用或打出手牌' }
        }
        if (jianECannotNegate(general, nw.isCurrentlyNegated ? nw.lastNegateCardId : nw.trickCardId)) {
            return { error: '【謇谔】：本回合不能再抵消牌' }
        }
        const negateName = String(TrickCardName.NEGATE)
        if ((general.usedCardNamesThisTurn ?? []).includes(negateName)) {
            return { error: '【承启】：本回合已经使用过【无懈可击】' }
        }
        const picked = pickChengqiNegateCost(general, data.cardIds ?? [])
        if ('error' in picked) return picked
        const need = cardNameLengthOf(TrickCardName.NEGATE)
        const x = picked.cards.reduce((sum, c) => sum + cardNameLength(c), 0)
        if (x < need) return { error: `【承启】的牌名字数不足（需要 ${need} 字）` }

        for (const c of picked.cards) {
            const idx = general.hand.indexOf(c)
            if (idx >= 0) general.hand.splice(idx, 1)
        }
        enterDiscardPile(state, ...picked.cards)
        general.usedCardNamesThisTurn = [...(general.usedCardNamesThisTurn ?? []), negateName]

        const chengqiCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, chengqiCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = true
        nw.lastNegateCardId = picked.cards[0].id
        const trickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, `【${getGeneralName(general)}】【承启】将${picked.cards.map(c => cardFullName(c)).join('、')}当【无懈可击】使用（X=${x}）`)
        addLog(state, nw.isCurrentlyNegated
            ? `【无懈可击】抵消了【${trickName}】对【${nw.trickTargetName}】的效果`
            : `【无懈可击】被反制，【${trickName}】继续生效`)
        // 承启②：此牌的牌名字数等于 X 时，由发动者选择一名角色摸一张牌（与主动发动一致）
        // 无懈窗口未关闭时不能直接排选目标询问（会被“等待无懈可击结算”拒掉），记在窗口上待结算完再问
        if (need === x) {
            nw.zhongyao_zu_chengqi_negate_drawOwner = data.generalIndex
        }
        noteNegateCardUse(state, general, picked.cards[0])
        applyNegateResolvedHooks(state, general)
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        return
    }

    // ── 据守②（谋曹仁）：将装备区里的一张牌当【无懈可击】使用 ──
    if (data.skillId === 'caoren_mou_jushou' && data.cardId) {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!hasSkill(general, 'caoren_mou_jushou')) return { error: '你没有此技能' }
        if (hasSkill(general, 'pengyang_tuishi')) return { error: '【侻失】：你不能使用【无懈可击】' }
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) {
            return { error: '【伏骑】：你不能响应此牌' }
        }
        if (jianECannotNegate(general, nw.isCurrentlyNegated ? nw.lastNegateCardId : nw.trickCardId)) {
            return { error: '【謇谔】：本回合不能再抵消牌' }
        }
        const equipCard = Object.values(general.equip).find(c => c?.id === data.cardId)
        if (!equipCard) return { error: '装备区里没有此牌' }
        const detached = detachCardFromHandOrEquip(state, general, equipCard.id)
        if ('error' in detached) return { error: detached.error }
        const playedCard: Card = { ...detached, name: TrickCardName.NEGATE, category: CardCategory.TRICK }
        enterDiscardPile(state, playedCard)
        const jushouCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, jushouCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = true
        nw.lastNegateCardId = playedCard.id
        markJianENegate(state, general)
        const trickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, nw.isCurrentlyNegated
            ? `【${getGeneralName(general)}】发动【据守】，将${cardFullName(detached)}当【无懈可击】使用，抵消了【${trickName}】对【${nw.trickTargetName}】的效果`
            : `【${getGeneralName(general)}】发动【据守】，将${cardFullName(detached)}当【无懈可击】使用，反制无懈，【${trickName}】继续生效`)
        noteNegateCardUse(state, general, playedCard)
        applyNegateResolvedHooks(state, general)
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        return
    }

    // ── 论世（SP郭嘉）：黑色手牌数等于红色手牌数时，将一张手牌当不能被响应的【无懈可击】使用 ──
    if (data.skillId === 'guojia_sp_lunshi' && data.cardId) {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!hasSkill(general, 'guojia_sp_lunshi')) return { error: '你没有此技能' }
        if (!canUseGuojiaSpLunshiAsNegate(state, general)) {
            return { error: '【论世】：当前不是普通锦囊对其他角色生效，或黑色/红色手牌数不相等' }
        }
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) {
            return { error: '【伏骑】：你不能响应此牌' }
        }
        if (cannotUseHandCards(state, general)) {
            return { error: '【雄乱】：本回合不能使用或打出手牌' }
        }
        if (jianECannotNegate(general, nw.isCurrentlyNegated ? nw.lastNegateCardId : nw.trickCardId)) {
            return { error: '【謇谔】：本回合不能再抵消牌' }
        }
        const cardIdx = general.hand.findIndex(c => c.id === data.cardId)
        if (cardIdx === -1) return { error: '手牌中没有此牌' }
        const card = general.hand[cardIdx]
        if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
        // 论世把这张牌当【无懈可击】使用：按使用后的虚拟牌类别校验革制封牌
        if (gezhiBlocksCategory(state, general, CardCategory.TRICK)) return { error: '【革制】：本回合只能使用指定类别的牌' }
        if (!nw.isCurrentlyNegated && chizhangBlocksCard(state, nw.trickCardId, general, card)) {
            return { error: '【鸱张】：不能使用或打出该颜色的牌响应此牌' }
        }
        general.hand.splice(cardIdx, 1)
        const playedCard: Card = {
            ...card, name: TrickCardName.NEGATE, category: CardCategory.TRICK,
            trickType: TrickType.INSTANT, virtual: true,
        }
        enterDiscardPile(state, playedCard)
        const lunshiCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, lunshiCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = true
        nw.lastNegateCardId = playedCard.id
        markJianENegate(state, general)
        const trickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, nw.isCurrentlyNegated
            ? `【${getGeneralName(general)}】发动【论世】，将${cardFullName(card)}当不能被响应的【无懈可击】使用，抵消了【${trickName}】对【${nw.trickTargetName}】的效果`
            : `【${getGeneralName(general)}】发动【论世】，将${cardFullName(card)}当不能被响应的【无懈可击】使用，反制无懈，【${trickName}】继续生效`)
        noteNegateCardUse(state, general, playedCard)
        applyNegateResolvedHooks(state, general)
        // 不能被响应：不再进入反制链，直接结算本窗口
        resolveNegateWindow(state)
        return
    }

    // ── 龙魂（神赵云）：两张♠当【无懈可击】打出，弃置当前回合角色一张牌 ──
    if (!data.cardId && !data.skillId && (data.cardIds ?? []).length === 2) {
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        if (!hasSkill(general, 'zhaoyun_shen_longhun')) return { error: '你没有此技能' }
        if (hasSkill(general, 'pengyang_tuishi')) return { error: '【侻失】：你不能使用【无懈可击】' }
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) return { error: '【伏骑】：你不能响应此牌' }
        if (cannotUseHandCards(state, general)) return { error: '【雄乱】：本回合不能使用或打出手牌' }
        if (jianECannotNegate(general, nw.isCurrentlyNegated ? nw.lastNegateCardId : nw.trickCardId)) {
            return { error: '【謇谔】：本回合不能再抵消牌' }
        }
        const pair = resolveLonghunPairCards(general, data.cardIds, CardSuit.SPADE)
        if ('error' in pair) return pair
        for (const card of pair.cards) {
            if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
            if (gezhiBlocksCard(state, general, card)) return { error: '【革制】：本回合只能使用指定类别的牌' }
            if (blockedByQianxi(general, card)) return { error: '【潜袭】：不能打出该颜色的手牌' }
            if (!nw.isCurrentlyNegated && chizhangBlocksCard(state, nw.trickCardId, general, card)) {
                return { error: '【鸱张】：不能使用或打出该颜色的牌响应此牌' }
            }
        }
        const playedCards: Card[] = pair.cards.map(card => ({
            ...card, name: TrickCardName.NEGATE, category: CardCategory.TRICK,
            trickType: TrickType.INSTANT, virtual: true,
        }))
        for (const card of pair.cards) {
            const idx = general.hand.findIndex(c => c.id === card.id)
            if (idx >= 0) general.hand.splice(idx, 1)
            checkMingzhe(state, general, card)
        }
        enterDiscardPile(state, ...playedCards)
        const cardCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, cardCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = false
        nw.lastNegateCardId = playedCards[0].id
        markJianENegate(state, general)
        const trickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, `【${getGeneralName(general)}】发动【龙魂】，将${cardFullName(pair.cards[0])}、${cardFullName(pair.cards[1])}当【无懈可击】打出`)
        addLog(state, nw.isCurrentlyNegated
            ? `【${getGeneralName(general)}】打出${cardFullName(playedCards[0])}，抵消了【${trickName}】对【${nw.trickTargetName}】的效果`
            : `【${getGeneralName(general)}】打出${cardFullName(playedCards[0])}，反制无懈，【${trickName}】继续生效`)
        deferLonghunDiscardPick(state, general)
        noteNegateCardUse(state, general, playedCards[0])
        applyNegateResolvedHooks(state, general)
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        return
    }

    if (data.cardId) {
        // ── 玩家出无懈可击 ──
        const general = state.generals[data.generalIndex]
        if (!general || !general.alive) return { error: '武将不存在或已阵亡' }
        if (!controlsGeneral(state, playerId, general)) return { error: '不能操作对方武将' }
        // 侻失（彭羕）：你不能使用【无懈可击】
        if (hasSkill(general, 'pengyang_tuishi')) return { error: '【侻失】：你不能使用【无懈可击】' }
        // 謇谔①（陆凯）：被其牌生效的角色本回合不能再抵消牌（正在结算的这张牌除外）
        if (jianECannotNegate(general, nw.isCurrentlyNegated ? nw.lastNegateCardId : nw.trickCardId)) {
            return { error: '【謇谔】：本回合不能再抵消牌' }
        }

        const cardIdx = general.hand.findIndex(c => c.id === data.cardId)
        if (cardIdx === -1) return { error: '手牌中没有此牌' }
        const card = general.hand[cardIdx]
        if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
        if (gezhiBlocksCard(state, general, card)) return { error: '【革制】：本回合只能使用指定类别的牌' }
        // 伏骑（麹义）：与你距离为1的角色不能打出【无懈可击】
        if (nw.fuqiBlockedIndices?.includes(data.generalIndex)) {
            return { error: '【伏骑】：你不能响应此牌' }
        }
        // 雄乱（张绣）：本回合不能使用或打出手牌
        if (cannotUseHandCards(state, general)) {
            return { error: '【雄乱】：本回合不能使用或打出手牌' }
        }
        // 看破（卧龙诸葛）：黑色手牌当【无懈可击】；龙魂（神赵云）：◆牌当【无懈可击】
        const kanpoPlay = card.name !== TrickCardName.NEGATE && hasSkill(general, 'wolong_kanpo')
            && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)
        const longhunNegate = card.name !== TrickCardName.NEGATE && !kanpoPlay
            && hasSkill(general, 'zhaoyun_shen_longhun') && card.suit === CardSuit.SPADE
        // 辟奇（闪邓艾）：目标及其相邻角色可令【闪】视为【无懈可击】
        const pibiDodge = card.name === BasicCardName.DODGE && !kanpoPlay && !longhunNegate
            && (nw.pibiSeats ?? []).includes(data.generalIndex)
        // 坠庭（刘协主公技）：锦囊对主公生效前，其他群势力角色可用同色手牌当【无懈可击】
        const zhuitingNegate = card.name !== TrickCardName.NEGATE && !kanpoPlay && !longhunNegate && !pibiDodge
            && canLiuxieZhuitingNegateCard(state, general, card)
        if (card.name !== TrickCardName.NEGATE && !kanpoPlay && !longhunNegate && !pibiDodge && !zhuitingNegate) return { error: '此牌不是无懈可击' }
        if (blockedByQianxi(general, card)) return { error: '【潜袭】：不能打出该颜色的手牌' }
        // 鸱张（黄祖）：其他角色不能使用或打出与弃置牌颜色相同的牌响应此牌
        if (!nw.isCurrentlyNegated && chizhangBlocksCard(state, nw.trickCardId, general, card)) {
            return { error: '【鸱张】：不能使用或打出该颜色的牌响应此牌' }
        }

        general.hand.splice(cardIdx, 1)
        const playedCard: Card = kanpoPlay || longhunNegate || pibiDodge || zhuitingNegate
            ? { ...card, name: TrickCardName.NEGATE, category: CardCategory.TRICK }
            : card
        enterDiscardPile(state, playedCard)
        checkMingzhe(state, general, card)
        if (kanpoPlay) addLog(state, `【${getGeneralName(general)}】发动【看破】，将${cardFullName(card)}当【无懈可击】使用`)
        if (longhunNegate) addLog(state, `【${getGeneralName(general)}】发动【龙魂】，将${cardFullName(card)}当【无懈可击】打出`)
        if (pibiDodge) {
            const piqiOwner = state.generals.find((g) => g.alive && g.piqiPending && hasSkill(g, 'dengai_shan_piqi'))
            if (piqiOwner) piqiOwner.piqiResponder = data.generalIndex
            addLog(state, `【${getGeneralName(general)}】响应【辟奇】，将${cardFullName(card)}当【无懈可击】打出`)
        }
        if (zhuitingNegate) {
            addLog(state, `【${getGeneralName(general)}】发动【坠庭】，将${cardFullName(card)}当【无懈可击】使用`)
        }

        // 集智：无懈可击本身是普通锦囊，但这条响应分支不经过 handleUseCard，
        // 不在这里单独触发就会漏摸。看破/龙魂把别的牌当无懈属于“转化”，界黄月英不计。
        // 集智：无懈可击本身是普通锦囊，但这条响应分支不经过 handleTrickCard 的用牌流程，
        // 单独询问是否摸牌。看破/龙魂把别的牌当无懈属于“转化”，界黄月英不计。
        const negateAsTrick: Card = {
            ...playedCard,
            trickType: playedCard.trickType ?? TrickType.INSTANT,
            virtual: kanpoPlay || longhunNegate || zhuitingNegate || playedCard.virtual,
        }
        if (negateAsTrick.trickType === TrickType.INSTANT
            && hasSkill(general, 'huangyueying_jizhi')
            && (general.generalId !== 'huangyueying_jie' || !negateAsTrick.virtual)) {
            askJizhiAfterNegate(state, general)
        }

        const cardCounter = nw.isCurrentlyNegated
        nw.isCurrentlyNegated = !nw.isCurrentlyNegated
        noteNegateFx(state, data.generalIndex, cardCounter)
        nw.lastNegateByIdx = data.generalIndex
        nw.negateCount = (nw.negateCount ?? 0) + 1
        nw.lastNegateBySkill = false
        nw.lastNegateCardId = playedCard.id
        // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标
        markJianENegate(state, general)
        const trickName = cardDisplayName({ name: nw.trickCardName })
        if (nw.isCurrentlyNegated) {
            addLog(state, `【${getGeneralName(general)}】打出${cardFullName(playedCard)}，抵消了【${trickName}】对【${nw.trickTargetName}】的效果`)
        } else {
            addLog(state, `【${getGeneralName(general)}】打出${cardFullName(playedCard)}，反制无懈，【${trickName}】继续生效`)
        }
        noteNegateCardUse(state, general, playedCard)
        applyNegateResolvedHooks(state, general)

        // 重新检查是否还有人有无懈（可以反制）
        nw.passedPlayerIds = []
        nw.startedAt = Date.now()
        nw.anyoneHasNegate = anyoneHasNegate(state)
        // 如果没人有了，等 3 秒自动结算（由定时器或客户端触发）
    } else {
        // ── 玩家放弃 ──
        // 放弃无懈是一条公开观察：同一轮内、此后手牌没变多时，可据此压低
        // 该角色“手握无懈”的估计（读取方见 ai-memory 的 evidenceFactor）
        const ownFaction = state.players[playerId]?.faction
        let passerIndex = state.generals.findIndex((g) => g.playerId === playerId && g.alive)
        if (passerIndex < 0 && ownFaction) {
            passerIndex = state.generals.findIndex((g) => g.alive && g.faction === ownFaction)
        }
        if (passerIndex >= 0) noteDecline(state, passerIndex, 'negate', 0.45)
        // 同阵营共用一次放弃：斗地主两名农民各有独立 playerId，不能只标记其中一个
        const sideIds = Object.keys(state.players)
            .filter((pid) => ownFaction && state.players[pid]?.faction === ownFaction)
        for (const pid of (sideIds.length > 0 ? sideIds : [playerId])) {
            if (!nw.passedPlayerIds.includes(pid)) nw.passedPlayerIds.push(pid)
        }

        // 检查是否所有可响应的玩家都放弃了（看破/龙魂/穷途也算可响应，与 anyoneHasNegate 保持一致）
        const playerIds = Object.keys(state.players)
        const allRelevantPassed = playerIds.every(pid => {
            const hasNeg = state.generals.some(g =>
                g.playerId === pid && canRespondNegate(state, g)
            )
            // 没有无懈 → 不需要放弃；有无懈 → 必须已放弃
            return !hasNeg || nw.passedPlayerIds.includes(pid)
        })

        if (allRelevantPassed) {
            resolveNegateWindow(state)
        }
    }
}

export function resolveTrickArrows(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)

    // 群体锦囊从使用者开始按逆时针结算；只有统率三军允许改选方向
    const fixedDirection = (state.mode !== undefined && state.mode !== GameMode.CLASSIC)
        || isSpireVariant(state.variant)
    const direction = fixedDirection
        ? 'counterclockwise'
        : ((extra?.direction as string) || 'counterclockwise')
    let others: GeneralInstance[] = (getDirectionalTargets(state, general, direction) as GeneralInstance[]).filter(t => t.alive)
    // 非当前回合角色使用多目标牌时，从当前回合角色开始按座次结算
    const activeForAoe = getActiveGeneral(state)
    if (activeForAoe && activeForAoe !== general) {
        const at = others.indexOf(activeForAoe)
        if (at > 0) others = [...others.slice(at), ...others.slice(0, at)]
    }
    if (aoeExclude.length > 0) {
        others = others.filter(t => !aoeExclude.includes(state.generals.indexOf(t)))
    }
    const gIdx = state.generals.indexOf(general)

    // 帷幕：跳过不能被黑色锦囊指定的角色（万箭齐发是♥红色，标准不会触发，但防御性检查）
    if (isBlackCard) {
        others = others.filter(t => {
            if (hasWeimu(t)) {
                addLog(state, `【${getGeneralName(t)}】发动【帷幕】，免疫黑色锦囊【万箭齐发】`)
                return false
            }
            return true
        })
    }
    // 谦雅要按“成为目标”的名义名单触发；藤甲/智迟只是令牌无效，不影响已成目标
    const qianyaTargets = others.slice()
    card.resolvedTargetIndices = qianyaTargets.map(t => state.generals.indexOf(t))
    // 咏怀（阮籍）：【万箭齐发】按名义目标记账
    noteTargetedCardRecord(state, qianyaTargets, card)

    // 藤甲：万箭齐发（普通伤害）无效
    others = others.filter(t => {
        const tArmor = effectiveArmorOf(state, t)
        if (tArmor?.card.name === EquipmentCardName.VINE) {
            addLog(state, `【${getGeneralName(t)}】的【藤甲】使【万箭齐发】无效`)
            noteTongshangArmorEffect(state, t, tArmor.shared)
            noteArmorNullify(state, state.generals.indexOf(t), EquipmentCardName.VINE)
            return false
        }
        return true
    })

    // 智迟（陈宫）：普通锦囊牌对其无效
    others = others.filter(t => {
        if (isZhichiImmune(state, t)) {
            addLog(state, `【${getGeneralName(t)}】的【智迟】使【万箭齐发】对其无效`)
            return false
        }
        return true
    })

    for (let i = others.length - 1; i >= 0; i--) {
        const tIdx = state.generals.indexOf(others[i])
        triggerJianjiang(state, others[i], general)
        if (hasSkill(others[i], 'wangyi_zhenlie') || hasSkill(others[i], 'wangyi_jie_zhenlie')) {
            const zhenlieJie = hasSkill(others[i], 'wangyi_jie_zhenlie')
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: tIdx,
                context: {
                    skillId: zhenlieJie ? 'wangyi_jie_zhenlie' : 'wangyi_zhenlie',
                    skillName: '贞烈',
                    description: zhenlieJie
                        ? '失去1点体力，令【万箭齐发】对你无效，然后获得其一张牌或于本回合结束阶段发动“秘计”'
                        : '失去1点体力，令【万箭齐发】对你无效，然后弃置来源一张牌',
                    attackerIndex: gIdx,
                    wangyi_zhenlie_aoe: { responseType: ResponseType.AOE_DODGE, sourceIndex: gIdx, cardId: card.id, cardName: cardDisplayName(card) },
                },
            })
            continue
        }
        const arrowsCtx = {
                sourceGeneralIndex: gIdx,
                sourceCardId: card.id,
                needsNegate: true,
                trickCardName: card.name,
                trickTargetName: getGeneralName(others[i]),
                quyi_fuqi_noRespond: fuqiBlocksResponse(state, gIdx, tIdx) || undefined,
                unavoidable: card.unavoidable === true || undefined,
            }
        if (enqueueDanlaoAoePrompt(state, card, others[i], {
            responseType: ResponseType.AOE_DODGE,
            sourceIndex: gIdx,
            cardId: card.id,
            cardName: cardDisplayName(card),
            pendingContext: arrowsCtx,
        })) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.AOE_DODGE,
            targetGeneralIndex: tIdx,
            context: arrowsCtx,
        })
    }
    // 藤甲/智迟等未进入正式结算的杨修仍是【万箭齐发】目标，可发动【啖酪】
    for (const qt of qianyaTargets) {
        if (!others.includes(qt)) {
            enqueueDanlaoAoePrompt(state, card, qt, {
                responseType: ResponseType.AOE_DODGE,
                sourceIndex: gIdx,
                cardId: card.id,
                cardName: cardDisplayName(card),
            })
        }
    }

    // 从谏（张绣）：成为多目标普通锦囊牌的目标时触发（unshift 到最前，优先于各目标响应）
    // 舍宴（董允）：成为普通锦囊牌的目标时，可令此牌对另一名目标无效
    for (const syT of others) {
        if (!hasSkill(syT, 'dongyun_sheyan')) continue
        const syOthers = others
            .filter((o) => o !== syT && o.alive)
            .map((o) => state.generals.indexOf(o))
        if (syOthers.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(syT),
            context: {
                skillId: 'dongyun_sheyan',
                skillName: '舍宴',
                description: '选择一名其他目标，令此牌对其无效',
                candidateIndices: syOthers,
                dongyun_sheyan_cardName: card.name,
            },
        })
        addLog(state, `【${getGeneralName(syT)}】可发动【舍宴】`)
    }
    // 谦雅（孙乾）：成为【万箭齐发】的目标后（放在目标响应之后入队，因 unshift 反而优先结算）
    for (const t of qianyaTargets) maybeQianya(state, t)
    maybeCongjian(state, general, others)
}

export function processAutoExecutePendingImpl(state: GameState): void {
    // 兜底：体力已为 0、却没有任何濒死询问在排队（询问被外部丢弃或结算异常中断）时，
    // 直接按阵亡结算，避免该角色以 0 体力继续参与对局
    if (!state.pendingResponseQueue.some((p) => p.type === ResponseType.PEACH_SAVE_ASK)) {
        const stranded = state.generals.find((g) => g.alive && g.hp <= 0)
        if (stranded) handleDeath(state, null, stranded)
    }
    // 循环处理所有队首的自动执行 pending
    while (state.pendingResponseQueue.length > 0) {
        const pending = state.pendingResponseQueue[0]
        const ctx = pendingCtx(pending)

        // 仁王盾：目标有仁王盾 + 攻击牌为黑色 + 攻击者无青釭剑 → 自动防御
        if (pending.type === ResponseType.DODGE) {
            const dodgeCtx = ctx as { attackerGeneralIndex: number; attackCard?: Card; unavoidable?: boolean }
            const target = state.generals[pending.targetGeneralIndex]
            const attacker = dodgeCtx.attackerGeneralIndex >= 0 ? state.generals[dodgeCtx.attackerGeneralIndex] : null
            // 智迟（陈宫）：本回合受到伤害后，【杀】对其无效 → 直接取消（统一拦截所有“代为出杀”入口）
            if (target && isZhichiImmune(state, target)) {
                addLog(state, `【${getGeneralName(target)}】的【智迟】使【杀】对其无效`)
                state.pendingResponseQueue.shift()
                continue
            }
            // 不可被响应的【杀】（问计 / 伏骑 / 烈弓 / 诈降等）：不再询问出闪，直接按未出闪结算伤害。
            // 不能落到下面伏骑/自动结算分支——那里的 context 读的是 sourceGeneralIndex（锦囊），
            // 杀用的是 attackerGeneralIndex，会把 DODGE 出队后什么也不做（表现为「此杀未结算」）。
            if (target?.alive && dodgeCtx.unavoidable) {
                addLog(state, `【${getGeneralName(target)}】不能响应此【杀】`)
                handleDodgeResponse(state, target, pending, {} as any)
                continue
            }
            const rbArmor = target ? effectiveArmorOf(state, target) : undefined
            if (target && rbArmor?.card.name === EquipmentCardName.NIOH_SHIELD
                && !weaponEffectOf(state, attacker, EquipmentCardName.QINGGANG_SWORD)
                && !xianzhenIgnoresArmor(state, attacker, target)
                && dodgeCtx.attackCard
                && (dodgeCtx.attackCard.suit === CardSuit.SPADE || dodgeCtx.attackCard.suit === CardSuit.CLUB)) {
                addLog(state, `【${getGeneralName(target)}】的仁王盾抵消了黑色【杀】`)
                noteTongshangArmorEffect(state, target, rbArmor.shared)
                noteArmorNullify(state, state.generals.indexOf(target), EquipmentCardName.NIOH_SHIELD)
                applyCardNullifiedHooks(state, dodgeCtx.attackCard.id, state.generals.indexOf(target))
                handleDodgeSucceeded(state, target, dodgeCtx)
                continue
            }
        }

        // 桃园结义：无懈窗口已结算（needsNegate 为 false）且无活跃无懈窗口，自动执行治疗
        if (pending.type === ResponseType.PEACH_GARDEN_HEAL && !ctx?.needsNegate && !state.negateWindow) {
            state.pendingResponseQueue.shift()
            const target = state.generals[pending.targetGeneralIndex]
            if (target && target.alive && target.hp < target.maxHp) {
                if (recoverHp(state, target, 1) > 0) {
                    addLog(state, `【${getGeneralName(target)}】通过【桃园结义】回复至 ${target.hp}/${target.maxHp}`)
                }
            }
            continue
        }

        // 五谷丰登只剩最后一张时无需选择，直接收入手牌
        if (pending.type === ResponseType.HARVEST_PICK && !state.negateWindow
            && (state.harvestPool?.length ?? 0) === 1) {
            state.pendingResponseQueue.shift()
            const general = state.generals[pending.targetGeneralIndex]
            const picked = state.harvestPool!.splice(0, 1)[0]
            if (general && picked) {
                general.hand.push(picked)
                rememberCards(state, state.generals.indexOf(general), [picked], '五谷丰登')
                addLog(state, `【${getGeneralName(general)}】从五谷丰登中选择了${cardFullName(picked)}`)
            }
            if (!state.pendingResponseQueue.some(p => p.type === ResponseType.HARVEST_PICK)) {
                state.harvestPool = undefined
            }
            continue
        }

        // 伏骑（麹义）：距离为1的目标不能响应此牌，无懈窗口结束后不必询问，直接受到 1 点伤害
        if ((ctx?.quyi_fuqi_noRespond || ctx?.unavoidable) && !ctx.needsNegate && !state.negateWindow) {
            state.pendingResponseQueue.shift()
            const fuqiTarget = state.generals[pending.targetGeneralIndex]
            const fuqiSource = state.generals[ctx.sourceGeneralIndex as number]
            if (fuqiTarget?.alive && fuqiSource?.alive) {
                addLog(state, ctx.unavoidable
                    ? `【${getGeneralName(fuqiSource)}】的${cardDisplayName({ name: ctx.trickCardName ?? '' })}不能被响应，【${getGeneralName(fuqiTarget)}】直接受到1点伤害`
                    : `【${getGeneralName(fuqiSource)}】发动【伏骑】，【${getGeneralName(fuqiTarget)}】不能响应${cardDisplayName({ name: ctx.trickCardName ?? '' })}`)
                dealDamage(state, fuqiSource, fuqiTarget, 1, ctx.sourceCardId)
            }
            continue
        }

        // 其他 autoExecute pending（如苦肉摸牌）
        if (!ctx?.autoExecute) break

        state.pendingResponseQueue.shift()
        const general = state.generals[pending.targetGeneralIndex]
        if (!general) continue

        const autoHandler = AUTO_EXECUTE_HANDLERS[ctx.skillId as string]
        if (autoHandler) autoHandler(state, general, pending, ctx)
        continue
    }

    // 准备阶段的自动结算（如回合结束伤害触发濒死）清空队列后，接续本回合流程，
    // 否则 runTurnStart 因队列非空提前返回后会停在准备阶段
    if (state.pendingResponseQueue.length === 0 && state.turnPhase === TurnPhase.TURN_START) {
        continueFromPrepPhase(state)
    }
}

export function tryAoeVirtualDodge(
    state: GameState,
    targetGeneral: GeneralInstance,
    action: string | undefined,
    data: IntentRespond,
): { handled?: boolean; error?: string; awaitingPanel?: boolean } {
    if (!action) return {}
    if (action === 'zhendan') {
        const outcome = applyZhendanRespond(state, targetGeneral, data.cardId, BasicCardName.DODGE)
        if (outcome && 'error' in outcome) return { error: outcome.error }
        return { handled: true }
    }
    if (action === 'dongxu_dodge') {
        const outcome = applyDongxuDodge(state, targetGeneral, data)
        if (outcome && 'error' in outcome) return { error: outcome.error }
        return { handled: true }
    }
    if (action === 'lingshu_dodge') {
        const outcome = applyLingshuResponse(state, targetGeneral, data, BasicCardName.DODGE)
        if (outcome && 'error' in outcome) return { error: outcome.error }
        return { handled: true }
    }
    if (action === 'yingying_dodge') {
        const outcome = applyYingyingDodge(state, targetGeneral, data.cardIds)
        if (outcome && 'error' in outcome) return { error: outcome.error }
        return { handled: true }
    }
    if (action === 'duanju_dodge') {
        const outcome = applyFutongDuanjuAoeDodge(state, targetGeneral)
        if (outcome) return { error: outcome.error }
        return { handled: true }
    }
    if (action === 'weijing_dodge') {
        if (!hasSkill(targetGeneral, 'luzhi_weijing')) return { error: '你没有此技能' }
        const roundNo = currentRound(state)
        if (targetGeneral.weijingRound !== undefined && targetGeneral.weijingRound === roundNo) {
            return { error: '本轮已发动过【卫境】' }
        }
        targetGeneral.weijingRound = roundNo
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【卫境】，视为使用一张【闪】抵挡万箭齐发`)
        return { handled: true }
    }
    if (action === 'xiewan_dodge') {
        if (!hasSkill(targetGeneral, 'guanhai_xiewan')) return { error: '你没有此技能' }
        const outcome = applyGuanhaiXiewanDodge(state, targetGeneral, data.cardIds)
        if (outcome) return { error: outcome.error }
        return { handled: true }
    }
    if (action === 'zhenyu_dodge') {
        const zyReason = zhenyuBlockedReason(state, targetGeneral)
        if (zyReason) return { error: zyReason }
        const zyChain = pickZhenyuChainTarget(state, targetGeneral)
        if (!zyChain) return { error: '没有未横置的角色' }
        chainGeneral(state, zyChain, '镇御')
        markZhenyuUsed(state, targetGeneral, BasicCardName.DODGE)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【镇御】，横置【${getGeneralName(zyChain)}】，视为使用一张【闪】抵挡万箭齐发`)
        return { handled: true }
    }
    if (action === 'lukai_xuanzhu') {
        // 玄注（陆凯·阳）：万箭齐发要求“打出”【闪】，不能发动玄注（视为“使用”）
        return { error: '【玄注】只能在“使用”基本牌时发动，不能用于打出【闪】' }
    }
    if (action === 'huomo') {
        if (!hasSkill(targetGeneral, 'zhongyao_huomo')) return { error: '你没有此技能' }
        if (!data.cardId) return { error: '请选择一张黑色非基本牌' }
        const hmCard = findCardInHandOrEquip(targetGeneral, data.cardId)
        if (!hmCard) return { error: '找不到该牌' }
        const isBlackCard = hmCard.suit === CardSuit.SPADE || hmCard.suit === CardSuit.CLUB
        if (hmCard.category === CardCategory.BASIC || !isBlackCard) {
            return { error: '【活墨】须将一张黑色非基本牌置于牌堆顶' }
        }
        const hmRemoved = detachCardFromHandOrEquip(state, targetGeneral, hmCard.id)
        if ('error' in hmRemoved) return { error: hmRemoved.error }
        state.deck.unshift(hmCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【活墨】，将${cardFullName(hmCard)}置于牌堆顶，视为使用【闪】抵挡万箭齐发`)
        return { handled: true }
    }
    if (action === 'aocai') {
        if (!hasSkill(targetGeneral, 'zhugeke_aocai')) return { error: '你没有此技能' }
        if (state.activeGeneralIndex === state.generals.indexOf(targetGeneral)) {
            return { error: '【傲才】只能在回合外发动' }
        }
        const started = startAocaiPanel(state, targetGeneral, state.pendingResponseQueue[0], 'aoe')
        if (started && 'error' in started) return { error: started.error }
        return { handled: true, awaitingPanel: true }
    }
    if (action === 'shifei') {
        if (!hasSkill(targetGeneral, 'guotu_shifei')) return { error: '你没有此技能' }
        const turnGeneral = state.generals[state.activeGeneralIndex]
        if (!turnGeneral) return { error: '没有当前回合角色' }
        const sfDrawn = drawForGeneral(state, turnGeneral, 1)
        turnGeneral.hand.push(...sfDrawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【饰非】，【${getGeneralName(turnGeneral)}】摸${sfDrawn.length}张牌`)
        addLog(state, `【${getGeneralName(targetGeneral)}】因【饰非】视为使用【闪】抵挡万箭齐发`)
        return { handled: true }
    }
    if (action === 'zhenshan') {
        // 赈赡会改写 data.cardId/action 并压入邀名询问，后续由出闪分支正常结算
        const outcome = applyZhenshanResponse(state, targetGeneral, state.pendingResponseQueue[0], data)
        if (outcome && 'error' in outcome) return { error: outcome.error }
        return {}
    }
    return {}
}

export function confirmCaseZhangliaoTuxi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 袭爵（张虎乐綝）：移去1个“爵”发动
    if (ctx.xijueCost) {
        if ((targetGeneral.jueMarks ?? 0) <= 0) {
            addLog(state, `【${name}】没有“爵”，无法发动【突袭】`)
            let xjDraw = 2
            if (hasSkill(targetGeneral, 'zhouyu_yingzi') || hasSkill(targetGeneral, 'zhouyu_jie_yingzi')) xjDraw = 3
            const xjDrawn = drawCards(state, xjDraw)
            targetGeneral.hand.push(...xjDrawn)
            addLog(state, `【${getGeneralName(targetGeneral)}】摸了 ${xjDrawn.length} 张牌`)
            if (ctx.skipAction) {
                state.turnPhase = TurnPhase.DISCARD
                if (targetGeneral.hand.length <= targetGeneral.hp) finishTurn(state)
            } else {
                state.turnPhase = TurnPhase.ACTION
                addLog(state, `【${getGeneralName(targetGeneral)}】进入出牌阶段`)
            }
            return
        }
        targetGeneral.jueMarks = (targetGeneral.jueMarks ?? 0) - 1
        addLog(state, `【${name}】移去1个“爵”（剩${targetGeneral.jueMarks}个），发动【突袭】`)
    }
    // 发动时已选好目标：直接结算，不再二次询问
    const tuxiDirect = data.targetIndices as number[] | undefined
    if (Array.isArray(tuxiDirect) && tuxiDirect.length > 0) {
        const tuxiUnique = [...new Set(tuxiDirect)]
        if (tuxiUnique.length !== tuxiDirect.length) return { error: '不能选择相同的角色' }
        const tuxiSkipAllDraw = targetGeneral.generalId === 'zhangliao' || !!ctx.xijueCost
        const zhangliao_tuxi_cap = tuxiPickCap(targetGeneral, tuxiSkipAllDraw)
        if (tuxiUnique.length > zhangliao_tuxi_cap) return { error: `最多选择${zhangliao_tuxi_cap}名角色` }
        const tuxiSelfIdx = state.generals.indexOf(targetGeneral)
        const requestedIds = Array.isArray(data.cardIds) ? data.cardIds
            : (typeof data.cardId === 'string' && tuxiUnique.length === 1 ? [data.cardId] : [])
        if (requestedIds.length > tuxiUnique.length) return { error: '指定的牌数超过目标数' }
        const requestedCards: Array<Card | undefined> = []
        for (let i = 0; i < tuxiUnique.length; i++) {
            const tIdx = tuxiUnique[i]
            const victim = state.generals[tIdx]
            if (!victim?.alive || victim.hand.length === 0) return { error: `【${getGeneralName(victim)}】没有手牌` }
            if (tIdx === tuxiSelfIdx) return { error: '不能选自己' }
            const reqId = requestedIds[i] || undefined
            if (reqId) {
                const resolved = validateTuxiRequestedCard(targetGeneral, victim, reqId)
                if ('error' in resolved) return resolved
                requestedCards[i] = resolved.card
            }
        }
        for (let i = 0; i < tuxiUnique.length; i++) {
            const tIdx = tuxiUnique[i]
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
        }
        if (!ctx.skipAction) {
            const tuxiCount = tuxiSkipAllDraw ? 0 : Math.max(0, zhangliao_tuxi_cap - tuxiUnique.length)
            const tuxiDrawn = drawCards(state, tuxiCount)
            targetGeneral.hand.push(...tuxiDrawn)
            if (tuxiDrawn.length > 0) addLog(state, `【${getGeneralName(targetGeneral)}】【突袭】少摸${tuxiUnique.length}张，补摸${tuxiDrawn.length}张`)
        }
        if (ctx.skipAction) {
            state.turnPhase = TurnPhase.DISCARD
            if (targetGeneral.hand.length <= targetGeneral.hp) finishTurn(state)
        } else {
            state.turnPhase = TurnPhase.ACTION
            addLog(state, `【${getGeneralName(targetGeneral)}】进入出牌阶段`)
        }
        return
    }
    // 突袭确认：推选目标响应
    const tuxiManualSkip = targetGeneral.generalId === 'zhangliao' || !!ctx.xijueCost
    const tuxiManualCap = tuxiPickCap(targetGeneral, tuxiManualSkip)
    addLog(state, `【${name}】发动【突袭】，选择至多${tuxiManualCap}名有手牌的角色获取手牌`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_TUXI_CHOOSE,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'zhangliao_tuxi',
            remainingPicks: tuxiManualCap,
            skipAction: ctx.skipAction,
            zhangliao_tuxi_cap: tuxiManualCap,
            zhangliao_tuxi_skipAll: tuxiManualSkip,
        },
    })
    return
}

/**
 * 安国（界朱治）：选择一项令目标执行；若其此阶段因此技能获得的牌数不大于1，
 * 继续执行下一项。1/2/3/4 依次为：杀并补杀、弃牌堆装备、补闪并自己摸牌、护甲。
 */
function drawUntilHandHas(
    state: GameState,
    general: GeneralInstance,
    pred: (card: Card) => boolean,
): number {
    let drawn = 0
    for (let guard = 0; guard < 30 && state.deck.length > 0; guard++) {
        if (general.hand.some(pred)) break
        const cards = drawForGeneral(state, general, 1)
        if (cards.length === 0) break
        general.hand.push(...cards)
        drawn += cards.length
    }
    return drawn
}

export function askZhuzhiAnguoSlash(
    state: GameState,
    owner: GeneralInstance,
    targetIdx: number,
    step: number,
    gained: number,
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const slash = target.hand.find(c => isCardUsableAsAttack(target, c))
    const victims = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== targetIdx
            && getAttackRange(target, g, state.generals).inRange)
    if (!slash || victims.length === 0) {
        runZhuzhiAnguoStep(state, owner, targetIdx, step, gained)
        return
    }
    const options = victims.map(({ g, i }) => ({
        action: `slash:${i}`,
        label: `对【${getGeneralName(g)}】使用【杀】`,
    }))
    options.push({ action: 'skip', label: '不使用【杀】' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'zhuzhi_anguo_slash',
            skillName: '安国',
            description: '你可以使用一张【杀】，然后继续结算【安国】',
            options,
            zhuzhi_anguo_ownerIndex: state.generals.indexOf(owner),
            zhuzhi_anguo_targetIndex: targetIdx,
            zhuzhi_anguo_step: step,
            zhuzhi_anguo_gained: gained,
            zhuzhi_anguo_slashCardId: slash.id,
        },
    })
}

export function runZhuzhiAnguoStep(
    state: GameState,
    owner: GeneralInstance,
    targetIdx: number,
    step: number,
    gained: number,
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive || !owner.alive) return
    const name = getGeneralName(owner)
    if (step === 1) {
        const drawn = drawUntilHandHas(state, target, c => isCardUsableAsAttack(target, c))
        gained += drawn
        addLog(state, `【${name}】【安国】：【${getGeneralName(target)}】将手牌中【杀】补至1${drawn > 0 ? `，摸${drawn}张牌` : ''}`)
    } else if (step === 2) {
        const equips = getDiscardPileCards(state).filter(c => c.category === CardCategory.EQUIPMENT && c.equipSlot)
        if (equips.length > 0) {
            const pick = equips[randomInt(equips.length)]
            state.discard.splice(state.discard.indexOf(pick), 1)
            const slot = pick.equipSlot!
            const oldEquip = target.equip[slot]
            if (oldEquip) {
                clearEquipSlot(state, target, slot)
                pushReplacedEquip(state, oldEquip)
                triggerXiaoji(state, target)
                triggerNishou(state, target, oldEquip)
            }
            target.equip[slot] = pick
            gained += 1
            addLog(state, `【${name}】【安国】：将弃牌堆中的${cardFullName(pick)}置入【${getGeneralName(target)}】的装备栏`)
        } else {
            addLog(state, `【${name}】【安国】：弃牌堆中没有装备牌`)
        }
    } else if (step === 3) {
        const drawn = drawUntilHandHas(state, target, c => isCardUsableAsDodge(target, c))
        gained += drawn
        addLog(state, `【${name}】【安国】：【${getGeneralName(target)}】将手牌中【闪】补至1${drawn > 0 ? `，摸${drawn}张牌` : ''}`)
        const selfDrawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...selfDrawn)
        // 攻略口径：本阶段因此技能获得的牌数包含朱治自己摸的牌，超过1张即中断后续项
        gained += selfDrawn.length
        addLog(state, `【${name}】【安国】：你摸${selfDrawn.length}张牌`)
    } else if (step === 4) {
        target.armorPoints = (target.armorPoints ?? 0) + 1
        addLog(state, `【${name}】【安国】：【${getGeneralName(target)}】获得1点“护甲”（当前${target.armorPoints}点）`)
    }
    if (gained <= 1 && step < 4) {
        runZhuzhiAnguoStep(state, owner, targetIdx, step + 1, gained)
    }
}

/** 安国选项 1 的“使用【杀】”选择：用了杀就等闪避结算完再继续，否则直接进入补杀 */
export function resolveZhuzhiAnguoSlashChoice(
    state: GameState,
    pending: PendingResponse,
    action: string | undefined,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.zhuzhi_anguo_ownerIndex as number) ?? -1]
    const targetIdx = (ctx.zhuzhi_anguo_targetIndex as number) ?? -1
    const target = state.generals[targetIdx]
    const step = (ctx.zhuzhi_anguo_step as number) ?? 1
    const gained = (ctx.zhuzhi_anguo_gained as number) ?? 0
    if (!owner?.alive) return
    if (action?.startsWith('slash:') && target?.alive) {
        const victimIdx = Number(action.slice(6))
        const victim = state.generals[victimIdx]
        const slash = target.hand.find(c => c.id === ctx.zhuzhi_anguo_slashCardId)
        if (victim?.alive && slash) {
            target.hand.splice(target.hand.indexOf(slash), 1)
            enterDiscardPile(state, slash)
            addLog(state, `【${getGeneralName(target)}】因【安国】对【${getGeneralName(victim)}】使用${cardFullName(slash)}`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: victimIdx,
                context: {
                    attackerGeneralIndex: targetIdx,
                    requiredDodges: hasWushuangSkill(target) ? 2 : 1,
                    dodgesReceived: 0,
                    attackCard: slash,
                },
            })
            state.pendingResponseQueue.splice(1, 0, {
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: 'zhuzhi_anguo_after_slash',
                    autoExecute: true,
                    zhuzhi_anguo_ownerIndex: state.generals.indexOf(owner),
                    zhuzhi_anguo_targetIndex: targetIdx,
                    zhuzhi_anguo_step: step,
                    zhuzhi_anguo_gained: gained,
                },
            })
            return
        }
    }
    runZhuzhiAnguoStep(state, owner, targetIdx, step, gained)
}

export function useCaseZhuzhiAnguo(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, targets,
        checkOncePerTurn, markUsed,
    } = a
    if (!hasSkill(general, 'zhuzhi_anguo')) return { error: '你没有此技能' }
    const agErr = checkOncePerTurn('zhuzhi_anguo'); if (agErr) return agErr
    const agTarget = targets[0]
    if (!agTarget || !agTarget.alive) return { error: '请选择一名角色' }
    markUsed('zhuzhi_anguo')
    addLog(state, `【${getGeneralName(general)}】发动【安国】，选择【${getGeneralName(agTarget)}】`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhuzhi_anguo',
            skillName: '安国',
            description: `令【${getGeneralName(agTarget)}】执行一项，获得牌数不大于1则继续下一项`,
            options: [
                { action: '1', label: '1. 其可以使用一张【杀】，然后将手牌中【杀】补至1' },
                { action: '2', label: '2. 将弃牌堆中的一张随机装备牌置入其装备栏' },
                { action: '3', label: '3. 其将手牌中【闪】补至1，然后你摸一张牌' },
                { action: '4', label: '4. 令其获得1点“护甲”' },
            ],
            zhuzhi_anguo_ownerIndex: state.generals.indexOf(general),
            zhuzhi_anguo_targetIndex: state.generals.indexOf(agTarget),
        },
    })
    return
}

AUTO_EXECUTE_HANDLERS['zhuzhi_anguo_after_slash'] = (state, general, pending, ctx) => {
    const owner = state.generals[(ctx.zhuzhi_anguo_ownerIndex as number) ?? -1]
    if (!owner?.alive) return
    runZhuzhiAnguoStep(state, owner, (ctx.zhuzhi_anguo_targetIndex as number) ?? -1,
        (ctx.zhuzhi_anguo_step as number) ?? 1, (ctx.zhuzhi_anguo_gained as number) ?? 0)
}

export function confirmDengzhiSujian(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const sjGeneral = getActiveGeneral(state)
    if (!sjGeneral) return
    const eligible = new Set((ctx.dengzhi_sujian_eligibleIds as string[]) ?? [])
    const pickedIds = (data.cardIds ?? (data.cardId ? [data.cardId] : []))
        .filter(id => eligible.has(id))
    const picked = pickedIds
        .map(id => sjGeneral.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (action === 'sujian_give') {
        const receivers = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== sjGeneral)
        if (picked.length > 0 && receivers.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(sjGeneral),
                context: {
                    skillId: 'dengzhi_sujian_give', skillName: '素俭',
                    description: '选择获得这张牌的角色',
                    candidateIndices: receivers.map(({ i }) => i),
                    dengzhi_sujian_cardId: picked[0].id,
                    dengzhi_sujian_remaining: picked.slice(1).map(c => c.id),
                },
            })
            return
        }
    } else if (action === 'sujian_discard') {
        for (const c of picked) {
            sjGeneral.hand.splice(sjGeneral.hand.indexOf(c), 1)
            enterDiscardPile(state, c)
        }
        if (picked.length > 0) {
            addLog(state, `【${getGeneralName(sjGeneral)}】【素俭】弃置${picked.length}张牌`)
            // 文本是「弃置一名其他角色至多等量张牌」：弃谁由邓芝选，不能替他挑手牌最多的人
            const sjCandidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== sjGeneral && g.hand.length > 0)
                .map(({ i }) => i)
            if (sjCandidates.length > 0) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: state.generals.indexOf(sjGeneral),
                    context: {
                        skillId: 'dengzhi_sujian_target', skillName: '素俭',
                        description: `选择一名其他角色，弃置其至多${picked.length}张手牌`,
                        candidateIndices: sjCandidates,
                        dengzhi_sujian_target_count: picked.length,
                    },
                })
                return
            }
            addLog(state, `【素俭】没有可弃牌的其他角色`)
        }
    }
    finishTurn(state)
    return
}

export function useCaseEquipZhangbaSpear(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    // 丈八蛇矛：弃2张手牌当杀使用（同裳：共享伙伴的丈八蛇矛）
    const zbWeapon = weaponEffectOf(state, general, EquipmentCardName.ZHANGBA_SPEAR)
    if (!zbWeapon) return { error: '未装备丈八蛇矛' }
    // 武器效果受“限五次”规则约束
    if (skillUseBlocked(state, general, 'weapon:zhangba')) return { error: '本回合【丈八蛇矛】效果已发动5次' }
    if (cardIds.length !== 2) return { error: '需要选择2张手牌' }
    if (targets.length !== 1) return { error: '需要指定1个目标' }

    // 杀次数限制：与 handleSlashUse 同口径 —— 只约束当前回合角色自己的出牌阶段
    const quotaApplies = state.turnPhase === TurnPhase.ACTION
        && state.activeGeneralIndex === state.generals.indexOf(general)
    let maxAttacks = 1
    if (hasSkill(general, 'zhangfei_paoxiao') || hasSkill(general, 'zhangfei_mou_paoxiao')) maxAttacks = 999
    maxAttacks += (general.dufengBonus ?? 0) + (general.extraSlashCount ?? 0)
        + (zhanshenEffect(general, 4) ? 1 : 0)
        + (hasSkill(general, 'doudizhu_bahu') ? 1 : 0)
    if (quotaApplies && state.attackUsedThisTurn >= maxAttacks) return { error: '本回合出杀次数已满' }
    consumeSkillUse(state, general, 'weapon:zhangba')
    noteTongshangSharedEffect(state, general, zbWeapon.shared)

    const card1Idx = general.hand.findIndex(c => c.id === cardIds[0])
    const card2Idx = general.hand.findIndex(c => c.id === cardIds[1])
    if (card1Idx === -1 || card2Idx === -1) return { error: '手牌中找不到选择的牌' }

    const target = targets[0]
    // 不能杀自己
    if (target === general) return { error: '不能对自己使用【杀】' }
    // 空城
    if (kongchengBlocksTarget(target)) {
        return { error: '目标发动空城，不能被杀指定' }
    }

    // 弃2牌
    const cards = [general.hand[card1Idx], general.hand[card2Idx]]
    const sortedIndices = [card1Idx, card2Idx].sort((a, b) => b - a)
    sortedIndices.forEach(i => general.hand.splice(i, 1))
    enterDiscardPile(state, ...cards)
    state.slashUsedThisTurn = (state.slashUsedThisTurn ?? 0) + 1
    if (quotaApplies) state.attackUsedThisTurn++
    consumeWineBonus(state, general)

    addLog(state, `【${name}】发动【丈八蛇矛】（弃${cards.map(c => cardFullName(c)).join('、')}）对【${getGeneralName(target)}】使用了【杀】`)

    const targetIdx = state.generals.indexOf(target)
    const attackerIdx = state.generals.indexOf(general)
    const requiredDodges = hasWushuangSkill(general) ? 2 : 1

    // 推 DODGE
    state.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: targetIdx,
        context: {
            attackerGeneralIndex: attackerIdx,
            requiredDodges,
            dodgesReceived: 0,
            // 丈八蛇矛的杀没有单张 attackCard
        },
    })
    return
}

export function useCaseLiubeiRende(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const isJieRende = hasSkill(general, 'liubei_jie_rende')
    if (!hasSkill(general, 'liubei_rende') && !isJieRende) return { error: '你没有此技能' }
    // 口径：描述写「若干张手牌」= 至少 1 张（基础刘备与界刘备均已规范为「若干张手牌」）。
    if (cardIds.length === 0) return { error: '请选择要给出的手牌' }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能给自己' }
    const targetIdx = state.generals.indexOf(target)
    const result = removeCardsFromHand(cardIds)
    if ('error' in result) return result
    target.hand.push(...result)
    // 累计给牌数
    const prevGiven = general.rendeGivenThisTurn
    const newGiven = prevGiven + cardIds.length
    general.rendeGivenThisTurn = newGiven
    // 每回合最多回复1点体力：累计给出≥2张且本回合未回过血
    let healed = false
    if (!isJieRende && !general.rendeHealedThisTurn && newGiven >= 2 && general.hp < general.maxHp) {
        general.hp++
        general.rendeHealedThisTurn = true
        healed = true
    }
    addLog(state, `【${name}】发动【仁德】，给了【${getGeneralName(target)}】${cardIds.length}张牌${healed ? '，回复1点体力' : ''}`)
    // 界刘备：本阶段给出第二张“仁德”牌时，可视为使用一张基本牌
    if (isJieRende && !general.rendeSecondGivenThisTurn && prevGiven < 2 && newGiven >= 2) {
        general.rendeSecondGivenThisTurn = true
        const rendeSelfIdx = state.generals.indexOf(general)
        const slashTargets = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== rendeSelfIdx
                && !(kongchengBlocksTarget(g))
                && getAttackRange(general, g, state.generals).inRange)
        const rendeOptions: { action: string; label: string }[] = []
        // 视为使用的【杀】同样走 handleBasicCard 的次数限制，次数已满时给选项只会被拒
        if (slashTargets.length > 0 && !slashLimitReached(state, general)) {
            rendeOptions.push(
                { action: 'fire_slash', label: '视为使用【火杀】' },
                { action: 'thunder_slash', label: '视为使用【雷杀】' },
                { action: 'attack', label: '视为使用【杀】' },
            )
        }
        if (general.hp < general.maxHp) rendeOptions.push({ action: 'peach', label: '视为使用【桃】' })
        // 「本阶段已饮过酒」由 wineUsableThisTurn 统一判（wineDrunk 被【杀】消耗后仍可能本回合已用过【酒】），与 options.ts 校验同口径
        if (wineUsableThisTurn(state, general)) rendeOptions.push({ action: 'wine', label: '视为使用【酒】' })
        if (rendeOptions.length > 0) {
            rendeOptions.push({ action: 'decline', label: '不发动' })
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: rendeSelfIdx,
                context: {
                    skillId: 'liubei_jie_rende_use',
                    skillName: '仁德',
                    description: '你此次给出了本阶段的第二张“仁德”牌，可视为使用一张基本牌',
                    options: rendeOptions,
                },
            })
        }
    }
    return
}

export function confirmCaseDaqiaoLiuli({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 流离：弃1牌（手牌或装备），将杀转移给攻击范围内另一角色
    const atkCtx = ctx
    const attackerIdx = atkCtx.attackerIndex as number
    const attacker = state.generals[attackerIdx]

    if (!data.cardId) return { error: '请选择一张牌弃置' }
    // 先找到要弃的牌，检查是否是武器
    const cardToDiscard = findCardInHandOrEquip(targetGeneral, data.cardId)
    if (!cardToDiscard) return { error: '找不到此牌' }

    // 模拟弃牌后的攻击范围：如果弃的是武器，临时移除来计算
    const isWeapon = targetGeneral.equip.weapon?.id === data.cardId
    const savedWeapon = isWeapon ? targetGeneral.equip.weapon : undefined
    if (isWeapon) targetGeneral.equip.weapon = undefined

    // 计算可转移目标
    const candidates = state.generals.filter(g =>
        g.alive && g !== targetGeneral && g !== attacker &&
        getAttackRange(targetGeneral, g, state.generals).inRange
    )

    // 恢复武器（还没决定是否弃）
    if (isWeapon) targetGeneral.equip.weapon = savedWeapon

    if (candidates.length === 0) {
        return { error: '弃此牌后无法转移目标（攻击范围内无其他角色），请重新选择' }
    }

    // 确认弃牌
    const result = removeCardFromHandOrEquip(state, targetGeneral, data.cardId)
    if ('error' in result) return result

    if (candidates.length === 1) {
        const newTarget = candidates[0]
        addLog(state, `【${name}】发动【流离】，将杀转移给【${getGeneralName(newTarget)}】`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: state.generals.indexOf(newTarget),
            context: {
                attackerGeneralIndex: attackerIdx,
                requiredDodges: atkCtx.requiredDodges || 1,
                dodgesReceived: 0,
                attackCard: atkCtx.attackCard,
            },
        })
        // 流离转移后，检查雌雄双股剑（对新目标）
        maybeDoubleSwords(state, attackerIdx, state.generals.indexOf(newTarget), atkCtx.attackCard)
    } else {
        const candidateIndices = candidates.map(g => state.generals.indexOf(g))
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_LIULI_REDIRECT,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                candidateIndices,
                attackerIndex: attackerIdx,
                requiredDodges: atkCtx.requiredDodges || 1,
                attackCard: atkCtx.attackCard,
            },
        })
        addLog(state, `【${name}】发动【流离】，请选择转移目标`)
    }
    return
}

/** 诿解（郭图）：回合外需要基本牌时，可弃置一名距离1角色的一张手牌，牌名相同则视为使用或打出 */
export function applyWeijieResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    if (!hasSkill(general, 'guotu_weijie')) return { error: '你没有【诿解】' }
    if ((pendingCtx(pending) as { unavoidable?: boolean }).unavoidable) return { error: '此【杀】不能被响应' }
    const selfIdx = state.generals.indexOf(general)
    if (state.activeGeneralIndex === selfIdx) return { error: '【诿解】：只能于回合外发动' }
    const required = zhenshanRequiredBasic(pending)
    if (!required) return { error: '当前不是需要使用或打出基本牌的时机' }
    if (general.guotuWeijieTurn === state.turnSerial) return { error: '本回合已发动过【诿解】' }
    const targetIdx = Number(data.targetIndex ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive || targetIdx === selfIdx) return { error: '请选择一名距离为1的其他角色' }
    if (getAttackRange(general, target, state.generals).distance !== 1) return { error: '目标距离不为1' }
    if (target.hand.length === 0) return { error: '目标没有手牌' }
    const picked = typeof data.cardId === 'string'
        ? target.hand.find(c => c.id === data.cardId)
        : target.hand[randomInt(target.hand.length)]
    if (!picked) return { error: '选择的牌不在其手牌中' }
    general.guotuWeijieTurn = state.turnSerial
    target.hand = target.hand.filter(c => c.id !== picked.id)
    enterDiscardPile(state, picked)
    const basicName = required === BasicCardName.DODGE ? '闪'
        : required === BasicCardName.ATTACK ? '杀' : '桃'
    addLog(state, `【${getGeneralName(general)}】发动【诿解】，弃置【${getGeneralName(target)}】的${cardFullName(picked)}`)
    if (String(picked.name) !== String(required)) {
        addLog(state, `【诿解】弃置的牌不是【${basicName}】，未视为使用或打出`)
        // 次数已消耗、牌已弃置，应作为「未响应」继续结算，不能返回 error 让调用方回退成放弃重试
        data.action = 'decline'
        delete data.cardId
        return
    }
    const virtualId = `weijie_${state.turnSerial}_${selfIdx}_${state.log.length}`
    general.hand.push({
        id: virtualId,
        name: required,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        virtual: true,
    } as Card)
    ;data.cardId = virtualId
    ;data.action = pending.type === ResponseType.PEACH_SAVE_ASK ? 'peach' : undefined
    addLog(state, `【${getGeneralName(general)}】【诿解】视为使用或打出【${basicName}】`)
}

export function applyZhenshanResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    if (!hasSkill(general, 'quancong_zhenshan')) return { error: '你没有【赈赡】' }
    if (pendingCtx(pending).unavoidable) return { error: '此【杀】不能被响应' }
    const required = zhenshanRequiredBasic(pending)
    if (!required) return { error: '当前不是需要使用或打出基本牌的时机' }
    const freeActive = general.zhenshanFreeSeat === state.activeGeneralIndex
    if (!freeActive && general.zhenshanUseTurn === state.turnSerial) {
        return { error: '本回合已发动过【赈赡】' }
    }
    const selfIdx = state.generals.indexOf(general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length < general.hand.length)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有手牌数少于你的角色' }
    const chosenIdx = data.targetIndex as number | undefined
    if (chosenIdx === undefined || !candidates.includes(chosenIdx)) {
        return { error: '请选择一名手牌数少于你的角色' }
    }
    const partner = state.generals[chosenIdx]
    const ownHand = general.hand
    general.hand = partner.hand
    partner.hand = ownHand
    general.zhenshanUseTurn = state.turnSerial
    const basicName = required === BasicCardName.DODGE ? '闪'
        : required === BasicCardName.ATTACK ? '杀' : '桃'
    addLog(state, `【${getGeneralName(general)}】发动【赈赡】，与【${getGeneralName(partner)}】交换手牌，视为使用或打出【${basicName}】`)
    // 视为使用的基本牌无色：既不是红也不是黑，【潜袭】的颜色封锁自然不成立
    const virtualId = `zhenshan_${state.turnSerial}_${selfIdx}_${state.log.length}`
    general.hand.push({
        id: virtualId,
        name: required,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        virtual: true,
    } as Card)
    ;data.cardId = virtualId
    ;data.action = pending.type === ResponseType.PEACH_SAVE_ASK ? 'peach' : undefined
    // 然后可以发动一次【邀名】（排在当前响应之后结算）
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'quancong_yaoming_free',
            skillName: '邀名',
            description: '是否发动【邀名】？',
            options: [{ action: 'yaoming', label: '发动【邀名】' }, { action: 'decline', label: '不发动' }],
        },
    })
    return
}

/**
 * 恩怨①（法正）：一次性获得一名其他角色的至少两张牌后，可以令其摸一张牌。
 * 用「同一动作前后该角色手牌里新增了几张来自同一名角色的牌」判定「一次性获得」。
 */
function maybeEnyuanGain(state: GameState, owner: GeneralInstance, donors: Map<number, number>): void {
    if (!owner.alive || !hasSkill(owner, 'fazheng_enyuan')) return
    for (const [donorIdx, count] of donors) {
        if (count < 2) continue
        const donor = state.generals[donorIdx]
        if (!donor?.alive) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'fazheng_enyuan_gain'
            && pendingCtx(p).fazheng_jie_enyuan_donorIndex === donorIdx)) continue
        askSkill(state, owner, 'fazheng_enyuan_gain', '恩怨',
            `你一次获得了【${getGeneralName(donor)}】的${count}张牌：令其摸一张牌？`,
            { fazheng_jie_enyuan_donorIndex: donorIdx }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【恩怨】令【${getGeneralName(donor)}】摸一张牌`)
    }
}

export function noteGainedHandCards(state: GameState): void {
    const prev = gainedHandBaseline.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, new Set(g.hand.map(c => c.id))))
    gainedHandBaseline.set(state, cur)

    const prevOwn = ownershipBaseline.get(state)
    const curOwn = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        const ids = new Set<string>([
            ...g.hand.map(c => c.id),
            ...Object.values(g.equip).filter((c): c is Card => !!c).map(c => c.id),
        ])
        curOwn.set(i, ids)
    })
    ownershipBaseline.set(state, curOwn)

    if (!prev) return
    const transferredFrom = new Map<number, number>()
    for (const [idx, ids] of cur) {
        const before = prev.get(idx)
        if (!before) continue
        const added = [...ids].filter(id => !before.has(id))
        if (added.length === 0) continue
        const owner = state.generals[idx]
        if (!owner?.alive) continue
        // 流转（刘巴）：其他角色于其回合摸牌阶段外获得的牌打上标记
        maybeLiubaLiuzhuanMark(state, owner, added)
        const claim = claimDeckDraws(state, owner, added)
        // 拒降（闪朱儁）：摸牌阶段外获得牌后，可弃置之
        maybeZhujunShanJujiang(state, owner,
            added.map(id => owner.hand.find(c => c.id === id)).filter((c): c is Card => !!c))
        // 突袭（谋张辽）：你的回合内获得牌后（不因此技能），限两次
        maybeZhangliaoMouTuxi(state, owner, added)
        // 获得牌钩子（萦香等）：其他角色从某人处获得牌（顺手牵羊 / 突袭 / 装备区被拿走等）
        if (prevOwn) runCardGainHooks(state, owner, added, prevOwn, curOwn)
        // 手牌数增加：奉贽等「一名其他角色手牌数增加时」技能；只认张数真正变多，换牌不触发
        if (ids.size > before.size) runHandIncreaseHooks(state, owner, added)
        // 同一张牌从队友手牌/装备区进入该角色手牌：交给队友的牌
        let transferred = 0
        const enyuanDonors = new Map<number, number>()
        if (prevOwn) {
            for (const id of added) {
                if (claim.deckIds.has(id)) continue
                const fromAlly = state.generals.some((g, j) => j !== idx
                    && g.faction === owner.faction
                    && prevOwn.get(j)?.has(id) === true
                    && curOwn.get(j)?.has(id) !== true)
                if (fromAlly) transferred += 1
                // 伪诚（蒋干）：手牌从其他角色手中进入当前角色手牌，记录原持有者
                for (const [donorIdx, donorHand] of prev) {
                    if (donorIdx === idx || !donorHand.has(id)) continue
                    if (cur.get(donorIdx)?.has(id)) continue
                    transferredFrom.set(donorIdx, (transferredFrom.get(donorIdx) ?? 0) + 1)
                    enyuanDonors.set(donorIdx, (enyuanDonors.get(donorIdx) ?? 0) + 1)
                }
            }
        }
        recordDraws(state, owner, claim.selfDraws, claim.assists + transferred)
        maybeWeishuDraw(state, owner, claim.deckIds)
        maybeHongyuan(state, owner, added.length)
        maybeYingtuTrigger(state, owner)
        maybeEnyuanGain(state, owner, enyuanDonors)
        owner.gainedCardIdsThisTurn = [...(owner.gainedCardIdsThisTurn ?? []), ...added]
        // 自书②（马良）：自己回合内不因此技能获得牌时，摸一张
        if (hasSkill(owner, 'maliang_zishu') && state.activeGeneralIndex === idx
            && !owner.zishuDrawing) {
            const drawn = drawForGeneral(state, owner, 1)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】发动【自书】，摸${drawn.length}张牌`)
            // 因自书摸到的牌不计入“因此技能以外获得”
            const baseline = gainedHandBaseline.get(state) ?? cur
            baseline.set(idx, new Set(owner.hand.map(c => c.id)))
            gainedHandBaseline.set(state, baseline)
        }
    }
    // 伪诚（蒋干）：交给其他角色手牌后，或手牌被其他角色获得后，手牌数小于体力值则可摸一张
    for (const donorIdx of transferredFrom.keys()) {
        const donor = state.generals[donorIdx]
        if (!donor?.alive || !hasSkill(donor, 'jianggan_weicheng')) continue
        if (donor.hp <= donor.hand.length) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'jianggan_weicheng')) continue
        askSkill(state, donor, 'jianggan_weicheng', '伪诚',
            '你的手牌被其他角色获得：手牌数小于体力值，摸一张牌？')
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dengzhi_sujian', confirmDengzhiSujian)


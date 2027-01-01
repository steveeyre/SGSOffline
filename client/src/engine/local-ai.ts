import {
    ActionUnitType,
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    EquipSlot,
    Faction,
    GamePhase,
    GameMode,
    GameState,
    GeneralDefinition,
    GeneralInstance,
    ResponseType,
    SeatRole,
    SkillType,
    TrickCardName,
    TurnPhase,
    isSpireVariant,
} from 'sgsoffline-shared'
import { xiaofanCardUsable } from './game-actions/xiaofan-usable'
import { DiscardTrace } from './local-ai-play'
import { aiState } from './local-ai-state'
import { controlsGeneral, getActiveGeneral, checkGameOver, getAttackRange, getHandLimit } from './game-state'
import { isLordRole } from './lord-role'
import { getGeneralById, getSkillDefById, skillBaseId, skillMatches } from './generals'
import { canPlayAsNegate, canUseChengqiAsNegate, canUseFanceAsNegate, canUseGuojiaSpLunshiAsNegate, isBlackCard, isDodgeCard, isPeachCard, isRedCard, isSlashCard } from './card-utils'
import { cardNameLength } from './card-name-length'
import { targetedThisTurn } from './game-actions/target-registry'
import { canResetChainTarget, slashIgnoresQuota, wineUsableThisTurn } from './game-actions/base'
import { fenjianDuelCard } from './game-actions/xiahourong-skills'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import {
    checkAndOpenNegateWindow, countTuishiFailures, handleNegateRespond, handleRespond, handleUseCard, handleUseSkill,
    kingdomOf, lukaiXuanzhuUsable,
    negateWindowTimeout, processAutoExecutePending, setRejectedActionsMuted, virtualSlashTargetIndices,
    xiaofanCategoryCount, xiaofanResponseCandidates,
    currentPhaseKey,
    pingjianVisitorSkills,
} from './game-actions'
import { AI_PLAYER_ID, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { aiChooseBloodyActor } from '../modes/BloodyBattle/bloody-actor'
import { slashMaxTargets } from './game-actions/card-play'
import { getRandomCursor, randomInt, setRandomCursor } from './rng'
import { synergyWeight } from './general-meta'
import { bestDeployment, pickValue, positionScore, rankDeployments } from './position-score'
import { DECK_META_TONGSHUAI161, deckMetaOf, expectedSlashes, type DeckMeta } from './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateCounterDirection, negatePosteriorScore, negateScore, presetPriority, targetScore, enemyRankScore,
    reachableFocus, viableActions,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import { OBJECTIVE_TARGET_BONUS, detectObjective, objectiveFocusIndex, type ObjectivePlan } from './ai-objective'
import { aiObjectiveHint } from './ai-objective-hint'
import { decideUnregisteredSkill } from './ai-skill'
import { focusMargin, threatLevel } from './ai-taunt'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire, lossBenefit, suitAffinity } from './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import { chainSplashValue, dodgeHoldValue, delayedSuccessChance, evaluateAoe, aoeImmune, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, slashNature, teamView, trickImpactValue, trickLandChance } from './ai-forecast'
import { damageAppetite, damageSeverity } from './ai-damage'
import { planGuanxing } from './ai-guanxing'
import { aiArmorCard, aiHasWeapon, aiWeaponCard } from './ai-equip'
import {
    duplicateEquipPenalty, duplicateKeepDelta, equipKeepValue, keepBaseOf, keepTieBreak,
    skillKeepDelta, situationalKeepDelta, trickKeepValue,
} from './ai-keep'
import { macroBudget, macroScore, macroSearchPlan, pickMacroReps, sequentialStop, macroOf, MACRO_MARGIN, MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, expectimaxBudget, opponentWeights, combineBranches, responseBeliefKind, ismctsBudget, DECISION_NODE_CAP, decisionClassOf, medianStandardError, type MacroRepFunnel, type OpponentModel } from './ai-pimc'
import { ismcts, type IsmctsResult } from './ai-ismcts'
import { PEACH_PLAY_MARGIN } from './ai-peach-keep'
import { leafScore, valueOf } from './ai-value'
import { enemyPlans, exportDeckTop, exportMemory, guessHand, handDodgeChance, importDeckTop, importMemory, knownDeckTop, knownHand, knownSuits, rememberDeckTop } from './ai-memory'
import { declineOf, exportDeclines, importDeclines } from './public-events'
import { handTendencyOf, type HandTendency } from './hand-tendency'
import { killEndsGame, lethalLine, responseOdds } from './lethal'
import { determinizeUnknown, publicViolations } from './ai-determinize'
// 旧的导出位置保持不变：checks 与批处理脚本仍从 local-ai 取这两个函数
import { draftScore, predictRivalPick, scoreGeneral, scoreGeneralForRole, coreScoreOf, decidePickYield, aiDraftRaw, aiDraft } from './ai-draft'
import type { DraftScore, RivalPickPrediction, PickYieldDecision } from './ai-draft'
import { staticKeepValue, buildKeepContext, applyKeepContext, keepValue, contextualKeepValue, keepValueInContext, discardKeepDelta, keepObjectiveDelta, payCostList } from './ai-keep-context'
import type { KeepContext } from './ai-keep-context'
import {
    ROLLOUT_MAX_CANDIDATES, ROLLOUT_PLIES, ROLLOUT_SAMPLES, ROLLOUT_TIE_WINDOW,
    VALUE_MAX_CANDIDATES, VALUE_SWAP_MARGIN, VALUE_TIE_WINDOW,
    aiChooseUnit, applyPlayAction, applyRespondPatches, distanceTo, expectimaxRollout, finishRespond,
    initAiMcts, ismctsSearch, pickDirection, respondKeyOf, rolloutAction, rolloutNegate, rolloutRespond,
    sampleWorld, spareDraws, stealSlotOf, withSampledWorld,
} from './ai-sim'
import type { AiTraceSnapshot, CollectedPlayOption, PlayAction } from './ai-sim'
export { cloneGameState } from './ai-sim'
export type { PlayAction } from './ai-sim'
export type { DraftScore, RivalPickPrediction, PickYieldDecision }
export { draftScore, predictRivalPick, coreScoreOf, decidePickYield, aiDraft }
export type { KeepContext }
export { keepValueInContext, discardKeepDelta }
export { publicViolations }
import { borrowSwordPairOk, ENGINE_TARGET_TRICKS, cardUseInfo, quoteVirtualUse, skillUseInfo, slashQuota, usableCardIds, zhichiImmuneNow } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill, skillBlockedReason, skillKingdomAllowed } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { isDeclineResponseData, pendingIsMandatory } from './ask-policy'
import { forcedRespondPayload } from './ai-forced-respond'
import { beginDecision, endDecision, setAuditMuted } from './ai-audit'
import { activeTeachTable, isTeachComplex, teachAdjustment } from './ai-teach'
import { applyChoicePatches, applyPatchToOptions, experimentOn, forcedPlayRule, hasHookRules, noteExperiment, noteThresholdDecision, pickBestChoice, setVariantMuted, thresholdFor, type Choice } from './ai-variant'

import {
    EQUIP_SLOTS,
    blockedByKongcheng,
    blockedByWeimu,
    canWeijing,
    cardRiches,
    enemyTargetScore,
    firstFilledSlot,
    firstHandEquipCard,
    holdsLastHandForAoe,
    hongyuanDrawWorth,
    hongyuanPicks,
    negateOptions,
    otherAliveIndex,
    pickDimengPair,
    pickDodge,
    pickHarvestCard,
    fendiDodgeLimit,
    pickSlash,
    pickYijiReceiverByNeed,    pickYiliePair,
    pickZhenshanPartner,
    planPeachSave,
    rankEnemies,
    slashTargetValue,
    takeAoeDamageByChoice,
    initAiRespondHelpers,
} from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { initAiSkillOption, pickSkillOption } from './ai-skill-option'
import {
    initAiRespondBranches,
    respondChooseTarget,
    respondDodgeOrAoe,
    respondPeachSave,
    respondSkillActivateConfirm,
    respondSkillInteractions,
    respondSkillPickCard,
    respondSlashOrAoe,
} from './ai-respond-branches'
export type { GeneralView } from './ai-respond-helpers'

import { bestStealSlot, duanliangTargetLegal, isJiaozhaoSealed, jinjiuTurnsWineIntoSlash, pickBanghuaiChoice, pickDanshouChoice, pickJiefanTarget, pickQingnangPlan, pickYijiReceiver, rendeOpportunity, selfTargetOnly, stealableEquipSlots } from './general-playbook'
import { xiahuiLocksCard, jileiLocksCard } from './game-actions/legal-gates'

export const DAMAGE_TRICK_NAMES: string[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
]

/** 斩杀窗口里值得加分的直接伤害动作（键与 aiPlayOne 的 offer 调用一致）。
 *  口径与 _mistakes.ts 的 KILL_KEYS 对齐：除基础伤害键外，含转化杀、技能杀、锦囊伤害，
 *  以及拆/顺这类压制控制——斩杀窗口里铺牌/拆顺都该让位于补刀。 */
export const KILL_OFFER_KEYS = new Set([
    'slash', 'slash_conduit', 'longdan', 'huomo_slash', 'wusheng', 'yiji', 'longnu', 'lihuo', 'wine',
    'duel', 'barbarians', 'arrows', 'fire_attack', 'wolong_huoji',
    'dismantle', 'steal',
    'jiaozhao:attack', 'guanyinping_huxiao',
    'skill:qiangxi', 'skill:duwu', 'skill:xianzhou', 'skill:zhuifeng', 'skill:shizhan',
    'skill:sanyao', 'skill:paiyi', 'skill:yinglue_hp',
])

/** 斩杀窗口的一次性加分：覆盖装备与铺牌动作（各键加同一常量，不改变相互排序） */
export const KILL_WINDOW_BOOST = 120

export function isDamageCardLike(card: Card): boolean {
    return isSlashCard(card) || DAMAGE_TRICK_NAMES.includes(card.name)
}

export function isEnemy(state: GameState, g: { faction: Faction }, playerId: string): boolean {
    const ownFaction = state.players[playerId]?.faction
    return !!ownFaction && g.faction !== ownFaction
}

/**
 * 利熏①（李肃）：受到的伤害会被锁定技防止并转化为“珠”，
 * 放弃出【杀】/【闪】比交牌响应更划算。
 */
function lixunWillPrevent(state: GameState, targetIndex: number): boolean {
    const target = state.generals[targetIndex]
    return !!target && knowsSkill(target, 'lisu_lixun')
}

function aliveEnemies(state: GameState, playerId: string) {
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && isEnemy(state, g, playerId))
}

/** 盟谟：目标判定区里的延时锦囊会随交换落到自己头上，按负面负担计；自己判定区的牌换出去则是正收益。 */
function mengmoJudgeBurden(g: GeneralInstance): number {
    return (g.judgeZone ?? []).reduce((sum, c) => {
        if (c.name === TrickCardName.OVERINDULGENCE) return sum + 80
        if (c.name === TrickCardName.SUPPLY_SHORTAGE) return sum + 65
        if (c.name === TrickCardName.LIGHTNING) return sum + 45
        return sum + 35
    }, 0)
}

/**
 * 盟谟（SP鲁肃）换牌的自适应门槛：不再用固定 20 一刀切。
 * - 基线噪声边际：等量小交换时只留薄边际，避免小幅占优也被「该换不换」；
 * - 弃牌摩擦：自己要弃到与目标等量的 excess 张牌永久进弃牌堆，牌差越大摩擦越高；
 * - 核心牌泄漏：自己手里的桃/无懈/闪/防具会随交换落到敌方手里，漏核心时再加一档边际。
 */
export function mengmoPartnerGate(self: GeneralInstance, target: GeneralInstance): number {
    let gate = 12
    const excess = Math.max(0, self.hand.length - target.hand.length)
    gate += excess * 6
    const core = self.hand.filter((c) => isPeachCard(c) || c.name === TrickCardName.NEGATE || isDodgeCard(c)).length
        + (equippedCards(self).some((c) => c.equipSlot === EquipSlot.ARMOR) ? 1 : 0)
    gate += core * 4
    return gate
}

/** 盟谟（SP鲁肃）换牌对象：在「敌方且手牌数不多于自己」的角色里挑换过来最值钱的那个（含判定区负担）。 */
export function bestMengmoPartner(
    state: GameState,
    selfIndex: number,
    minGain?: number,
): { index: number; gain: number } | undefined {
    const self = state.generals[selfIndex]
    if (!self) return undefined
    const pileValue = (g: GeneralInstance) => [
        ...g.hand,
        ...Object.values(g.equip ?? {}).filter(Boolean),
    ].reduce((sum, c) => sum + keepValue(c as Card), 0) - mengmoJudgeBurden(g)
    const mine = pileValue(self)
    const best = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== selfIndex && g.hand.length <= self.hand.length
            && isEnemy(state, g, self.playerId))
        .map(({ g, index }) => ({ index, gain: pileValue(g) - mine, gate: mengmoPartnerGate(self, g) }))
        .sort((a, b) => b.gain - a.gain || a.index - b.index)[0]
    if (!best) return undefined
    const gate = minGain ?? best.gate
    return best.gain >= gate ? { index: best.index, gain: best.gain } : undefined
}

/** 盟谟（SP鲁肃）要弃的手牌：按牌值从低到高选出与目标等量所需的张数（由 AI 显式交给引擎） */
export function pickMengmoDiscardIds(general: GeneralInstance, count: number): string[] {
    if (count <= 0) return []
    return [...general.hand]
        .sort((a, b) => keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))
        .slice(0, count)
        .map(c => c.id)
}

export function myGenerals(state: GameState, playerId: string) {
    const faction = state.players[playerId]?.faction
    if (!faction) {
        return state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.playerId === playerId)
    }
    // 同阵营都算己方：斗地主两名农民各有独立 playerId，但由同一侧控制
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.faction === faction)
}

/** 该 pending 是否轮到指定玩家（或其同阵营）操作 */
export function aiOwnsPending(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const pending = state.pendingResponseQueue[0]
    if (!pending) return false
    const target = state.generals[pending.targetGeneralIndex]
    if (!target) return true
    if (target.playerId === playerId) return true
    const ownFaction = state.players[playerId]?.faction
    return !!ownFaction && target.faction === ownFaction
}

// ─────────────────────────────────────────────────────────────
// 牌与武将评分（AI 决策共用，全部为确定性规则）
// ─────────────────────────────────────────────────────────────

/** 对齐上游 QSanguosha smart-ai.lua 的 ai_use_revises：同栏已有同色装备时不再拿它当转化料 */
export function slotAlreadyMatches(g: GeneralView, card: Card, match: (c: Card) => boolean): boolean {
    const slot = card.equipSlot
    if (!slot) return false
    const equipped = g.equip[slot]
    return !!equipped && match(equipped)
}

export function isDelayedTrickInJudgeZone(card: Card): boolean {
    return card.name === TrickCardName.OVERINDULGENCE || card.name === TrickCardName.SUPPLY_SHORTAGE
        || card.name === TrickCardName.LIGHTNING
}

/**
 * 装备牌价值：武器看攻击范围，防具按强度，坐骑按类型。
 * 数值的唯一来源在 `ai-keep.equipKeepValue`（保留值与机会成本共用一张表），这里只保留导出名。
 */
export function equipCardValue(card: Card): number {
    return equipKeepValue(card)
}

/**
 * 锦囊保留价值：能直接换来节奏的牌留得更紧，需要配合的牌相对可弃。
 * 数值的唯一来源在 `ai-keep.trickKeepValue`；这里保留旧导出名，供既有调用方与检查使用。
 */
export function trickValue(card: Card): number {
    return trickKeepValue(card)
}

/** 保留价值的静态底价：只由牌本身决定 */
export let keepCtx: KeepContext | null = null
/** 出牌入口最近一次建上下文用的状态签名，避免同一阶段被重入时反复重建 */
let playCtxKey = ''

/** 敌方一回合最多能出几张杀：不限次数的技能/标记与诸葛连弩会突破一张的限制 */
export function enemySlashAttempts(
    g: GeneralView, meta: DeckMeta = DECK_META_TONGSHUAI161, state?: GameState,
): number {
    const base = expectedSlashes(g.hand.length, meta)
    const unlimited = knowsSkill(g, 'zhangfei_paoxiao') || knowsSkill(g, 'zhangfei_mou_paoxiao')
        || (knowsSkill(g, 'chenwu_yilie')
            && (g.xiongwangBasic ?? 0) === (g.xiongwangDrawTwo ?? 0))
        || !!(g as any).wuyiNoLimit
    if (unlimited) return Math.max(base, 2)
    // 同裳共享：连弩可能在伙伴的装备区里
    const crossbow = state
        ? aiHasWeapon(state, g, EquipmentCardName.CROSSBOW)
        : g.equip.weapon?.name === EquipmentCardName.CROSSBOW
    if (crossbow) return Math.max(base, 2)
    return base
}

/** 嚣翻响应是否值得：X=0 无后续弃置；X≥1 时按「待弃区域是否为空」估代价——
 *  对应区域本来就空的那一步等于无代价，不必等到残血才发动；区域里有牌时维持残血搏命口径。
 *  代价口径与引擎侧 xiaofanAfter 的前 X 项弃置一一对应：①判定区 ②装备区 ③全部手牌。 */
export function xiaofanResponseWorth(state: GameState, general: GameState['generals'][number]): boolean {
    const x = xiaofanCategoryCount(state, general)
    if (x === 0) return true
    const hasJudge = general.judgeZone.length > 0
    const hasEquip = equippedCards(general).length > 0
    const hasHand = general.hand.length > 0
    const hasCost = (x >= 1 && hasJudge) || (x >= 2 && hasEquip) || (x >= 3 && hasHand)
    return hasCost ? general.hp <= 2 : true
}

/** 保留价值：越高越不想弃掉。subject 用于代价支付时按持牌角色的体力评估 */
/** 给定局面下某张牌的保留价值（供回归检查使用） */
/** 观星顶牌摸进手里的价值：在本方回合优先让“现在就能用”的牌排在前面 */
function guanxingDrawValue(state: GameState, selfIndex: number, card: Card): number {
    const self = state.generals[selfIndex]
    const base = keepValue(card, self)
    if (!self) return base
    const hand = self.hand
    let bonus = 0
    if (isSlashCard(card) && !hand.some(isSlashCard)) {
        const reachable = aliveEnemies(state, self.playerId)
            .some(({ g }) => getAttackRange(self, g, state.generals).inRange)
        if (reachable) bonus += 12
    }
    if (isPeachCard(card) && self.hp < self.maxHp) bonus += 8
    if (isDodgeCard(card) && !hand.some(isDodgeCard)) bonus += 6
    if (card.category === CardCategory.EQUIPMENT) bonus += 6
    if (card.category === CardCategory.TRICK) bonus += 3
    return base + bonus
}

/**
 * 弃牌阶段的下回合视角：弃牌不是只按“这张牌自己值多少”选，
 * 还要看下一回合轮到我之前会挨几刀、够不够得到人、队友缺什么。
 */
interface DiscardContext {
    /** 我之后先动的敌人数（座次顺序就是行动顺序） */
    enemyRun: number
    /** 现在够不够得到敌人 */
    reachable: boolean
    /** 己方短板：空手或残血无桃的队友数 */
    allyShort: number
}

export function discardContext(state: GameState, playerId: string, selfIndex: number): DiscardContext {
    const faction = state.players[playerId]?.faction
    const self = state.generals[selfIndex]
    if (!faction || !self) return { enemyRun: 0, reachable: false, allyShort: 0 }
    const alive = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive)
    const enemyRun = alive.filter(({ g, index }) => g.faction !== faction && index > selfIndex).length
    const reachable = alive.some(({ g, index }) => index !== selfIndex && g.faction !== faction
        && getAttackRange(self, g, state.generals).inRange)
    const allyShort = alive.filter(({ g, index }) => index !== selfIndex && g.faction === faction
        && (g.hand.length === 0 || (g.hp <= 2 && !g.hand.some(isPeachCard)))).length
    return { enemyRun, reachable, allyShort }
}

/**
 * 弃牌阶段的修正：越多敌人排在我之后，闪越该留；够不到人时杀与武器先让路；
 * 队友残血无桃时自己把桃留紧一点。
 */
export function discardContextDelta(card: Card, ctx: DiscardContext): number {
    let delta = 0
    if (isDodgeCard(card)) delta += ctx.enemyRun >= 2 ? 8 : 0
    else if (isPeachCard(card)) delta += ctx.allyShort > 0 ? 6 : 0
    else if (isSlashCard(card)) delta += ctx.reachable ? 6 : -10
    else if (card.category === CardCategory.EQUIPMENT && card.equipSlot === EquipSlot.WEAPON) {
        delta += ctx.reachable ? 4 : -6
    }
    return delta
}

export function discardKeepScore(
    card: Card, active: GeneralView, dctx: DiscardContext, keepAggro: boolean,
): number {
    return keepValue(card) + suitAffinity(active, card) + discardContextDelta(card, dctx)
        + (keepAggro ? (isSlashCard(card) ? 10 : isDodgeCard(card) ? -8 : 0) : 0)
}

/** 弃牌阶段的修正量（供回归检查） */
/** 把一组牌映射成 id，并保证同一个 id 只出现一次 */
function distinctCardIds(cards: Card[]): string[] {
    const out: string[] = []
    const seen = new Set<string>()
    for (const card of cards) {
        if (seen.has(card.id)) continue
        seen.add(card.id)
        out.push(card.id)
    }
    return out
}

/** 弃牌阶段：优先弃价值最低的牌 */
function lowestValueCards(hand: Card[], count: number): string[] {
    // 支付类（贯石斧、流离、救主……）与弃牌阶段用的是同一条路径，但两者的目标不同：
    // 弃牌阶段是「留不住的牌」，支付是「这回合换来的收益值不值这一张」。
    // 目标定价开着时，进攻窗口下多余的桃/无懈先作支付料；别的场合仍是纯底价。
    const ctx = keepCtx
    if (ctx?.payIntent && count > 0 && hand.length > 0) {
        const picked = payCostList(hand, ctx, count)
        const plain = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, count)
        if (picked.some((c, i) => c.id !== plain[i]?.id)) noteExperiment('pay_intent')
        // 交出去的 id 必须互不相同：引擎按「张数 + 每张可移除」校验，
        // [x, x] 这种负载会被整条拒绝，技能白扔一次（悲歌梅花那两个张的教训）。
        return distinctCardIds(picked)
    }
    return distinctCardIds([...hand]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, count))
}

/** 手牌 + 已装备牌里价值最低的若干张（救主 / 贯石斧 / 流离等的代价）。
 *  装备牌占用栏位、弃出后不可收回，代价高于手牌：手牌优先，装备区只在手牌凑不够时兜底。 */
export function lowestValueCardsWithEquip(g: GeneralView | undefined, count: number, excludeIds: string[] = []): string[] {
    if (!g) return []
    const excluded = new Set(excludeIds)
    const hand = g.hand.filter((c) => !excluded.has(c.id))
    const equip = equippedCards(g).filter((c) => !excluded.has(c.id))
    const pickFrom = (cards: Card[], need: number): string[] => {
        if (need <= 0) return []
        const ctx = keepCtx
        if (ctx?.payIntent && cards.length > 0) {
            const picked = payCostList(cards, ctx, need, g, excludeIds)
            const plain = [...cards].sort((a, b) => keepValue(a, g) - keepValue(b, g)).slice(0, need)
            if (picked.some((c, i) => c.id !== plain[i]?.id)) noteExperiment('pay_intent')
            return distinctCardIds(picked)
        }
        return distinctCardIds([...cards].sort((a, b) => keepValue(a, g) - keepValue(b, g)).slice(0, need))
    }
    const handPicked = pickFrom(hand, count)
    if (handPicked.length >= count) return handPicked.slice(0, count)
    const used = new Set(handPicked)
    const equipPicked = pickFrom(equip.filter((c) => !used.has(c.id)), count - handPicked.length)
    return [...handPicked, ...equipPicked]
}

/** 已装备的牌 */
/** 先著（闪张郃·魏）：从手牌与装备区挑一张非伤害牌（每个类型限一次）。
 *  弃置的牌造成伤害后可收回再用，装备牌不能收回且会丢掉栏位，所以手牌优先、装备兜底。 */
export function xianzhuCandidateCard(active: GeneralInstance): Card | undefined {
    const used = active.xianzhuCategories ?? []
    const matches = (c: Card) => !isDamageCardLike(c) && !used.includes(c.category)
    const hand = active.hand.filter(matches)
    if (hand.length > 0) {
        return [...hand].sort((a, b) => keepValue(a, active) - keepValue(b, active))[0]
    }
    return equippedCards(active).filter(matches)
        .sort((a, b) => keepValue(a, active) - keepValue(b, active))[0]
}

/** 先著（闪张郃）：本阶段尚未使用的牌类型里是否还有非伤害牌 */
export function hasXianzhuCandidate(active: GeneralInstance): boolean {
    return !!xianzhuCandidateCard(active)
}

export function equippedCards(g: GeneralView | undefined): Card[] {
    if (!g) return []
    return Object.values(g.equip).filter((c): c is Card => !!c)
}

/** 超出安全数量的重复牌（第 4 张闪、第 4 张杀、第 2 张酒等），可用于制衡换牌 */
export function surplusCardIds(hand: Card[]): string[] {
    const counts = new Map<string, number>()
    const out: string[] = []
    for (const c of [...hand].sort((a, b) => keepValue(a) - keepValue(b))) {
        const key = isPeachCard(c) ? 'peach' : isDodgeCard(c) ? 'dodge' : isSlashCard(c) ? 'slash'
            : c.name === BasicCardName.WINE ? 'wine' : ''
        if (!key) continue
        const limit = key === 'peach' ? 2 : key === 'wine' ? 1 : 3
        const seen = counts.get(key) ?? 0
        if (seen >= limit) out.push(c.id)
        counts.set(key, seen + 1)
    }
    return out
}

/** 可安全弃置的“废牌”（价值低，不影响桃/闪/杀等核心；传入武将时按其花色偏好排序） */
export function junkCardIds(hand: Card[], max: number, g?: GeneralView, line?: number): string[] {
    // 「废牌」线默认 60，但实测底价最低就是闪电 56 / 借刀杀人 58：60 以下几乎无牌。
    // `experiments.junk_line_70` 把它抬到 70（把铁索 64 这类「能重铸但换不来收益」的牌算作废牌），
    // 由 KeepContext 带下来，方便用竞技场做 A/B。
    const score = (c: Card) => keepValue(c, g) + suitAffinity(g, c)
    // 出牌阶段里 keepCtx 可能还没建，所以门槛优先直接问武将所属阵营的开关（g.faction）
    const limit = line ?? (g?.faction
        ? (experimentOn(g.faction, 'junk_line_70', false) ? 70 : 60)
        : (keepCtx?.junkLine ?? 60))
    const pick = (limitLine: number) => [...hand]
        .filter((c) => keepValue(c, g) < limitLine)
        .sort((a, b) => score(a) - score(b))
        .slice(0, max)
        .map((c) => c.id)
    const ids = pick(limit)
    // 抬高门槛必须自报命中，否则竞技场会把它当成「空补丁基线」（F-241 的同类坑）
    if (ids.length > 0 && ids.some((id) => !pick(60).includes(id))) noteExperiment('junk_line_70')
    return ids
}

/** 强技能权重表（覆盖现有 32 名武将的核心技能） */
export const SKILL_SCORE: Record<string, number> = {
    // 魏
    caocao_jianxiong: 14, simayi_fankui: 22, simayi_guicai: 12, zhangliao_tuxi: 18,
    zhangliao_jie_tuxi: 18,
    guojia_tiandu: 8, guojia_yiji: 24, guojia_jie_yiji: 24, zhenji_luoshen: 20, zhenji_qingguo: 12,
    ruanyu_xingzuo: 14, ruanyu_miaoxian: 18,
    xiahouyuan_shensu: 10, xuhuang_jie_duanliang: 10, xiahoudun_ganglie: 16, wenpin_zhenwei: 12, wenpin_yushou: 12,
    // 蜀
    liubei_rende: 18, liubei_jie_jijiang: 12, guanyu_wusheng: 16, guanyu_zhongyi: 8, zhangfei_paoxiao: 20,
    zhugeliang_guanxing: 18, zhugeliang_kongcheng: 16, zhaoyun_longdan: 16, zhaoyun_jiuzhu: 8,
    machao_mashu: 10, machao_tieqi: 14, huangyueying_jizhi: 12, huangyueying_qicai: 12,
    jiangwei_tiaoxin: 12, jiangwei_zhiji: 8,
    // 吴
    sunquan_zhiheng: 22, ganning_qixi: 14, huanggai_kurou: 18, zhouyu_yingzi: 14,
    zhouyu_fanjian: 14, daqiao_guose: 14, daqiao_liuli: 16, sunshangxiang_jieyin: 10,
    sunshangxiang_xiaoji: 10, sunjian_yinghun: 12, xiaoqiao_tianxiang: 16, xiaoqiao_hongyan: 6,
    sunce_jiang: 10, sunce_jie_jiang: 10, sunce_hunzi: 6, sunce_jie_hunzi: 6, zhugejin_jie_mingzhe: 8, zhugejin_huanshi: 8, zhugejin_jie_hongyuan: 8,
    zhugejin_mingzhe: 8, zhugejin_hongyuan: 10, simayi_jing_guicai: 14, simayi_jing_jiaozhao: 16, simayi_jing_cangqi: 20, xuhuang_duanliang: 12, yujin_sp_lixing: 12,
    // 群
    huatuo_jijiu: 12, huatuo_qingnang: 14, lvbu_wushuang: 20, diaochan_lijian: 14,
    diaochan_biyue: 8, pangde_mashu: 10, pangde_jianchu: 14, jiaxu_wansha: 8,
    jiaxu_luanwu: 10, jiaxu_weimu: 10,
    // 平衡版扩展
    chengong_mingce: 14, chengong_zhichi: 12, jushou_jianying: 16, jushou_shibei: 10,
    fuwan_moukui: 12, zhangjiao_leiji: 14, zhangjiao_guidao: 12, zhangjiao_jie_leiji: 16, zhangjiao_jie_guidao: 12,
    lidian_xunxun: 16, lidian_wangxi: 10, lidian_jie_wangxi: 10,
    xuchu_jie_luoyi: 16, dengai_tuntian: 18, dengai_zaoxian: 12, dengai_jixi: 12,
    xunyou_qice: 20, xunyou_zhiyu: 10, xunyou_jie_zhiyu: 10, wangyi_zhenlie: 12, wangyi_miji: 10,
    wangji_qizhi: 14, wangji_jinqu: 8, yuejin_xiaoguo: 12,
    litong_tuifeng: 14, litong_jie_tuifeng: 14, caocao_jie_jianxiong: 16, dianwei_jie_qiangxi: 16,
    machao_jie_tieqi: 16, machao_mou_tieqi: 16, madai_qianxi: 14, madai_xing_juechou: 10, sp_sunshangxiang_liangzhu: 12,
    sp_sunshangxiang_fanxiang: 8, zhoucang_zhongyong: 14, zhoucang_jie_zhongyong: 14, yanyan_juzhan: 14,
    wangping_feijun: 14, wangping_binglue: 8, huangquan_dianhu: 14, huangquan_jianji: 12,
    sunqian_qianya: 10, sunqian_shuomeng: 8, lingtong_xuanfeng: 14, ganning_jie_fenwei: 10,
    zhouyu_jie_yingzi: 12, zhouyu_jie_fanjian: 14, luxun_jie_qianxun: 12, luxun_jie_lianying: 12,
    guyong_shenxing: 8, guyong_jie_shenxing: 8, guyong_bingyi: 10, guyong_jie_bingyi: 10, dingfeng_duanbing: 14, dingfeng_fenxun: 8,
    dingfeng_jie_duanbing: 14, dingfeng_jie_fenxun: 8,
    yufan_zongxuan: 8, yufan_jie_zongxuan: 8, yufan_zhiyan: 10, yufan_jie_zhiyan: 10, zumao_yinbing: 10, zumao_juedi: 10,
    jiangwan_jing_shengxi: 14, jiangwan_jing_shoucheng: 12,
    zhugeke_aocai: 10, zhugeke_duwu: 16, zhugeke_jie_duwu: 16, lingcao_dufeng: 14, caifuren_qieting: 8,
    caifuren_xianzhou: 10, lvbu_jing_zhanshen: 16, dianwei_jie_ninge: 14,
    xiahoudun_jing_ganglie: 16, xiahoudun_mou_ganglie: 18, xiahoudun_mou_qingjian: 14,
    // 乱斗版扩展（三）：界将升级
    sunshangxiang_jie_jieyin: 14, sunshangxiang_jie_xiaoji: 14, daqiao_jie_guose: 16,
    chengpu_jie_yinjian: 10, chengpu_chunlao: 10, caifuren_jie_qieting: 12,
    caoxiu_qianju: 10, wangyi_jie_zhenlie: 16, taishici_hanzhan: 12,
    // 乱斗版扩展（四）：新增武将
    guohuai_jingce: 16, sunxiu_yanzhu: 12, sunxiu_xingxue: 14,
    zhuhuan_fenli: 10, zhuhuan_pingkou: 14, huangzhong_liegong: 20,
    zhuzhi_anguo: 14, zhugezhan_zuilun: 12, zhugezhan_fuyin: 14,
    zhangxiu_xiongluan: 18, zhangxiu_congjian: 8, liru_juece: 10,
    liru_mieji: 12, liru_fencheng: 18, lisu_lixun: 14, lisu_kuizhu: 10,
    quyi_fuqi: 14, quyi_jiaozi: 16,
    // 乱斗版扩展（五）：新增武将
    zhonghui_quanji: 14, zhonghui_zili: 16, zhonghui_paiyi: 16,
    zhangchunhua_jueqing: 16, zhangchunhua_shangshi: 14, zhangchunhua_jianmie: 14,
    zhangsong_qiangshi: 12, zhangsong_xiantu: 12,
    fuhuanghou_zhuikong: 14, fuhuanghou_xuanqiu: 12, zhuran_danshou: 16,
    caochong_chengxiang: 18, caochong_renxin: 14, mizhu_ziyuan: 14, mizhu_jujia: 16,
    caorui_huituo: 18, caorui_mingjian: 14, liufeng_xiansi: 14, zhanghe_qiaobian: 16,
    xuezong_funan: 14, xuezong_jiexun: 12, jiangqin_shangyi: 12,
    jiangqin_jianyi: 10,
    // 乱斗版扩展（十）
    qiaozhou_zhiming: 14, qiaozhou_xingbu: 16,
    liuyan_tuyi: 18, liuyan_limu: 16,
    lvbu_jie_liyu: 18,
    // 竞版调整（界伏完 / 界刘封 / 界貂蝉 / 张郃-竞）
    fuwan_jie_moukui: 14, liufeng_qinling: 14, zhanghe_jie_qiaobian: 16,
    diaochan_jie_qiaoji: 12, diaochan_jie_lihun: 16,
    // 乱斗扩充
    yanyan_jie_juzhan: 14, machao_shan_zhuiming: 16,
    zhanghe_sp_zhouxuan: 18, xunyou_zu_baichu: 16, xunyou_zu_daojie: 10,
    xunyou_zu_qice: 18,
    caoshuang_mou_jianzhuan: 18, caoshuang_mou_fanshi: 12, caoshuang_mou_fudou: 16,
    liubei_shen_longnu: 16, liubei_shen_jieying: 12,
    simayi_shen_renjie: 16, simayi_shen_baiyin: 14, simayi_shen_lianpo: 20,
    simayi_shen_jilue: 22, simayi_shen_guicai: 12, simayi_shen_fangzhu: 14,
    simayi_shen_jizhi: 14, simayi_shen_zhiheng: 18, simayi_shen_wansha: 12,
    xushao_jie_yingmen: 16, xushao_jie_pingjian: 18,
    // 族钟氏
    zhaoyun_zhaduo: 14,
    zhonghui_zu_yuzhi: 14, zhonghui_zu_xieshu: 12, zhonghui_zu_baozu: 20,
    zhongyu_zu_jiejian: 14, zhongyu_zu_huanghan: 12, zhongyu_zu_baozu: 20,
    zhongyao_zu_chengqi: 16, zhongyao_zu_jieli: 10, zhongyao_zu_baozu: 20,
    // 族王氏
    wanghun_zu_fuxun: 14, wanghun_zu_chenya: 12, wanglun_zu_qiuxin: 16,
    wanglun_zu_jianyuan: 12, wangguang_zu_lilun: 16, wangguang_zu_jianji: 18,
    wangling_zu_zhongliu: 16,
    // 族荀采 / 族荀谌
    wuxian_zu_muyin: 12, xuncai_zu_lieshi: 16, xuncai_zu_dianzhan: 16,
    xuncai_zu_huanyin: 14, xuncai_zu_daojie: 10,
    xunchen_zu_sankuang: 18, xunchen_zu_beishi: 16, xunchen_zu_daojie: 10, xunshi_zu_qingjue: 14, xunshi_zu_yingxiang: 12, xunshi_zu_daojie: 10,
    // 兀突骨 / 谋黄权
    wutugu_ranshang: 6, wutugu_hanyong: 18, huangquan_mou_qiaodui: 18, huangquan_mou_tuicheng: 16,
    // 神孙权
    sunquan_shen_yuheng: 20, sunquan_shen_dianli: 18, sunquan_shen_shengzhi: 12,
    sunquan_shen_quandao: 16, sunquan_shen_chigang: 14,
    // 陈珪 / 谋沮授 / SP许攸
    chengui_yingtu: 18, chengui_congshi: 14,
    jushou_mou_zuojun: 18, jushou_mou_muwang: 14,
    xuyou_sp_lipan: 20, xuyou_sp_qingxi: 16, xuyou_sp_jinmie: 16,
    // 定位复核补登：原先落到默认 6 分（= 没有差异化）的被错判技能。
    // 口径照表内分档：8 = 弱 / 10–12 = 中 / 14–16 = 强 / 18–24 = 顶。
    // 天命：成为【杀】目标后弃 2 摸 2（回合外常空手 → 弃 0 摸 2），纯赚的续牌防御（§3.1-3）
    liuxie_tianming: 16, liuxie_mizhao: 12,
    // 薪传：己方摸 X、敌方弃 X（团队净牌差）；金烬把弃牌堆的牌当普通锦囊用（§11.6-8）
    xizhicai_mou_xinchuan: 12, xizhicai_mou_jinjin: 10,
    // 眩惑：摸牌阶段改为令他人摸 2，随后逼其出杀或夺其 2 张（§3.1-4）
    fazheng_enyuan: 10,
    // 落英：收「其他角色」判定 / 弃置进弃牌堆的牌（团队口径）；酒诗用翻面换【酒】并自保（§3.1-5）
    caozhi_jie_luoying: 14, caozhi_jie_jiushi: 8, caozhi_jie_chengzhang: 10,
    // 殿军：每回合自伤 1 点换一个额外出牌阶段（真多刀）；亢锐把首次受伤换成摸 1 / 加伤（§13.1）
    zhangyi_sp_dianjun: 16, zhangyi_sp_kangrui: 12,
    // 贵相：把手牌上限对应的阶段改写为出牌阶段（真多刀）；义容每阶段两次的小额收益（§13.1）
    wuxian_zu_guixiang: 14, wuxian_zu_yirong: 10,
    // 公清：攻击范围 < 3 的来源把伤害调为 1，> 3 的来源防止此伤害；观微是阶段改写的辅助（§3.2-21）
    panjun_guanwei: 12, panjun_gongqing: 8,
    // 节命：受伤后让一名角色摸至体力上限（≤5）；驱虎是拼点强拆（§3.2-3）
    xunyu_jieming: 18, xunyu_quhu: 12,
    // 品第：每类牌 / 每名角色各一次，单回合可反复发动；法恩是横置 / 翻面的补牌（§3.2-5）
    chenqun_pindi: 14, chenqun_faen: 10,
    sunquan_zhi_zhenxian: 12, chenqun_sp_dingpin: 14, zhangjiao_zhi_tianqi: 14,
    // 灭害（SP华佗）：两张牌换一张无距离次数限制的刺【杀】，结算还给受伤者补牌回血
    huatuo_sp_miehai: 20,
    // 普济（界华佗）：救活他人后给目标一次重铸 + 全红时自己摸一张，属于顺手的额外收益
    huatuo_jie_puji: 10,
    // 奇袭（界甘宁）：拆一张牌，弃黑牌还能复原再拆一次
    ganning_jie_qixi: 14,
    // 佯北（曹仁）：翻面摸三张（回合权换牌差）；阴锋把受伤者的伤害改为失去体力（锁定）
    caoren_bangbei: 14, caoren_yinfeng: 12,
    // 保城（严夫人）：把队友的【杀】改成【兵临城下】；长醉：酒对本回合所有【杀】生效 + 装备牌当酒
    yanfuren_baocheng: 12, yanfuren_changzui: 14,
    // 怀兵（SP刘封）：取两名敌人各一张手牌，并改写体力较低者下回合的摸牌/出杀/手牌上限
    liufeng_sp_huaibing: 14,
    // 火厄（糜芳）：结束阶段铺至多四人的火攻；贪惰把弃牌阶段换成摸牌（锁定）
    mifang_huoe: 14, mifang_tanduo: 8,
    // 迴策（SP荀彧）：两次拼点，双赢即两次1点伤害；谄谀（SP陆逊）拼点后交换一类手牌
    xunyu_sp_huice: 12, luxun_sp_chanju: 10,
    // 庇族（卞玥）：按手牌数补牌；无胁换手牌并把伤害牌压牌堆底
    bianyue_bizu: 10, bianyue_wuxie: 8,
    // 偕举（文钦）：令本回合成为过牌目标的角色依次视为使用【杀】
    wenqin_xieju: 20,
    // 疑城 / 破军（徐盛）：替己方补牌换装、把目标的牌压上武将牌
    xusheng_pojun: 16,
    xingganning_sheque: 15,
    // 奋剑（夏侯荣）：令自己本回合受到的伤害+1，换成一张视为使用的【决斗】/【桃】
    xiahourong_fenjian: 14,
    // 先辅：一桃两吃的团队续航；筹策是判定系联动；天妒与郭嘉同档（§3.2-4）
    xizhicai_xianfu: 14, xizhicai_chouce: 10, xizhicai_tiandu: 8,
    // 燕语：重铸【杀】换牌（需【杀】）；樵拾是摸牌阶段的补充（§11.6-10）
    xiahoushi_yanyu: 12, xiahoushi_qiaoshi: 8,
    // 督粮：夺对手一张牌且两种补偿都给被夺者（§3.1-6）；辅汉的收益走获得技能，不在报价表里
    liyan_duliang: 12,
    // 雄进：摸 X 后令其弃所有基本牌；镇边 / 暴袭是场上的控制与伤害（§7.6）
    dongzhuo_xing_xiongjin: 14, dongzhuo_xing_zhenbian: 12, dongzhuo_xing_baoxi: 10,
    // 放权：跳过出牌阶段把回合交给队友，是辅助的强节奏；享乐只挡【杀】（§12.2）
    liushan_jie_fangquan: 14, liushan_jie_xiangle: 12,
    // 乱斗池新增武将的主动技报价（按「一牌换一牌 / 一张【杀】」的基准对齐同族技能）
    // 定叛（步骘）：令装备角色摸一张再拆其装备或使其受伤，每阶段最多 X 次
    buzhi_dingpan: 12,
    // 卸尾 / 诱阙（关海）：两张手牌当【杀】或【闪】；用“饵”拼点后令其弃牌并反杀
    guanhai_xiewan: 14, guanhai_youque: 16,
    // 天妒（谋郭嘉）：阳面弃两张当普通锦囊，阴面判定并获得
    guojia_mou_tiandu: 14,
    // 诱进 / 待劳（闪陆逊）：出牌阶段开始时拼点换一刀；没牌可打时摸两张直接结束回合
    luxun_shan_yujin: 14, luxun_shan_dailao: 10,
    // 再起（界孟获）：弃牌阶段结束时按红色牌数令多名角色摸牌或回血
    menghuo_jie_zaiqi: 14,
    // 备战（审配）：失 1 点体力把手牌补到体力上限，代价换续航
    shenpei_beizhan: 14,
    // 岸然（族王沈）：按发动次数摸牌或令多名角色各摸一张
    wangchen_zu_anran: 16,
    // 援资（卫兹）：把手牌交给他人，之后自己摸两张
    weizi_yuanzi: 12,
    // 覆阵（SP文鸯）：失去 1 点体力使用多目标雷【杀】，结算后按伤害摸牌
    wenyang_sp_fuzhen: 18,
    // 斩钉（族吴班）：任意张牌当【杀】，命中后把手牌补到上限
    wuban_zu_zhanding: 14,
    // 相谶（张裕）：从三名同势力同体力武将的技能里获得一个（限本回合）
    zhangyu_xiangchen: 18,
    // 竭逐（朱绩）：弃到唯一手牌数后视为使用一张多目标【杀】，全命中再摸回来
    zhuji_jiezhu: 14,
    // 乱斗池缺口补齐：此前这些技能与界/竞形态都落到默认 6 分，选将时与「没有技能的武将」同权。
    // 档位沿用本表口径：8 = 弱 / 10–12 = 中 / 14–16 = 强 / 18–24 = 顶；分组后单行 3–4 个。
    // 8：一牌换一牌或净亏（翻面换基本牌、弃两张以上换一张随机牌、随机换牌、换位失血）
    liujinliupei_jiusi: 8, peixiu_juezhi: 8, caimao_zuolian: 8, jiangwan_jing_jincui: 8,
    // 10：小赚或条件收益（重铸、看牌换牌、延迟结算、觉醒送技）
    yanghu_chongxin: 10, yanghu_dezhang: 10, xushu_qianxin: 10, zhangyu_mingding: 10,
    zhongyu_jiesi: 10, tianfeng_shi_ganggeng: 10, yangyan_xuanbei: 10, pangtong_sp_guolun: 10,
    pangtong_sp_songsang: 10, luzhi_qingzhong: 10, zhangzhao_zhijian: 10, 
    lvmeng_jie_qinxue: 10, guanqiujian_hongju: 10, lusu_jing_tamo: 10, huanjie_jianli: 10,
    baoxin_taotao: 10, huaxiong_shizhan: 10, duyu_zhaotao: 10, dongyun_bingzheng: 10,
    chenqun_zu_mingdian: 10, chenlin_mou_yaozuo: 14,
    // 12：稳定一牌差或一次强拆（摸二弃二、获得一张、看牌弃牌、额外目标）
    sunjian_wulie: 12, cuiyan_zundi: 12, xushu_jianyan: 12, xuhuang_xing_zhiyan: 12,
    chendeng_zhouxuan: 12, feiyi_yanru: 12, handang_gongqi: 12, handang_jiefan: 12,
    bulianshi_anxu: 12, bulianshi_zhuiyi: 12, xizheng_wenkan: 12, lvfan_diaodu: 12,
    lvmeng_jie_gongxin: 12, zhenghun_qiangzhi: 12, huanjie_shi_zhengshuo: 12, jianyong_qiaoshuo: 12,
    yangqiu_saojian: 12, caoren_weikui: 12, zhangliao_mou_dengfeng: 12, qianzhao_weifu: 12,
    zhoufang_duanfa: 12, zhurong_sp_tanluan: 12, lukang_zu_gucheng: 12, guanqiujian_qingce: 12,
    cenhun_jishe: 12, huban_huiyun: 12, mazhong_fuman: 12, 
    sunjian_shan_pingtao: 12, wangling_zu_bolong: 12, zhangxingcai_qiangwu: 12, zhaoyan_sp_bingji: 12,
    zhanghe_shan_xianzhu: 12, guanyinping_wuji: 12, gaolan_jungong: 12, caoxing_liushi: 12,
    lujing_zu_tanfeng: 12, chengji_tousui: 12, sunchen_zigu: 12, duyu_pozhou: 12,
    jianggan_daoshu: 12, zhanghua_jianhe: 12, manchong_junxing: 12, xuyou_chenglue: 12,
    yanghuiyu_hongyi: 12, zhaoyun_jie_longjin: 12, wuguotai_jie_ganlu: 12, zhuran_mou_jielu: 12,
    // 14：两牌差 / 一刀 / 真多刀（决斗、无距离杀、换装备、拼点强拆）
    lusu_mou_yinglue: 14, lusu_mou_mengshi: 14, kuailiang_shenshi: 14, chenlin_songci: 14,
    lukai_xuanzhu: 14, ganning_shen_poxi: 14, wangyun_zu_jiexuan: 14,
    gongsunyuan_jie_huaiyi: 14, zhurong_sp_manhou: 14, guanyu_jie_yijue: 14, zhaoyan_tongxie: 14,
    sunchen_shi_nigu: 14, zhurong_mou_renche: 14, chentai_zu_fenjian: 14, guanyinping_huxiao: 14,
    zhangfei_tishen: 14, taishici_tianyi: 14, jiangwei_mou_ranji: 14, duyu_sanchen: 14,
    wenyang_zhuifeng: 14, liuchen_zhanjue: 14, zhurong_changbiao: 14, menghuo_sp_manwang: 14,
    zhanghe_xing_zhilue: 14, caomao_juetao: 14, caoren_mou_jushou: 14,
    // 乱斗池新增六将：按本表口径给分，锁定技也要给（不报价但始终生效）
    tianfeng_guijie: 10, yujin_sp_tansheng: 10, liuqi_sp_tunjiang: 10,
    tianfeng_gangjian: 12, caozhen_zhendi: 12, liuqi_sp_wenji: 12, wuyi_benxi: 12,
    weiyan_shi_yinzhan: 14, caozhen_mingfa: 14,
    weiyan_shi_zhuangshi: 16, weiyan_shi_guli: 16, wuyi_shibian: 16,
    // 董昭：妙略发【瞒天过海】并可在受伤后补牌 / 按牌名取牌，迎驾给一个额外回合
    dongzhao_miaolue: 12, dongzhao_yingjia: 16,
    // 管辂：稽疑每轮花一张牌换一次「目标 × 效果」的组合使用，观象让空手牌也能拼点
    guanlu_jiyi: 14, guanlu_guanxiang: 10,
    // SP邓艾：军屯以本回合失去的牌换取后续摸牌数成长，上限随触发增厚，6 体力耐打
    dengai_sp_juntun: 12,
    // 刘繇：野破把牌当【桃】/【杀】并在条件仍成立时重铸换直伤；狭局让上一名用桃/伤害牌的角色摸弃、关系不变则结束回合用弃牌堆的牌
    liuyao_yepo: 14, liuyao_xiaju: 12,
    // 阮籍：同醉翻面蹭他人仅指定自己的牌；咏怀把本回合唯一成为目标的牌改写成牌名字数和为5的虚拟牌
    ruanji_tongzui: 12, ruanji_yonghuai: 14,
    // 宗族与新将
    wangmingshan_zu_dianque: 12, wangmingshan_zu_shengmo: 12, wangmingshan_zu_zhongliu: 12,
    wangchang_zu_kaiji: 12, wangchang_zu_zhongliu: 12,
    yangci_zu_qieyi: 12, yangci_zu_jiandzhi: 12, yangci_zu_quhuo: 12,
    yangbiao_zu_jiannan: 12, yangbiao_zu_yichi: 12, yangbiao_zu_quhuo: 12,
    xunshuang_zu_banji: 12, xunshuang_zu_dandao: 12, xunshuang_zu_qingli: 12, xunshuang_zu_daojie: 12,
    xuncan_zu_fushen: 14, xuncan_zu_shangshen: 12, xuncan_zu_fenchai: 12, xuncan_zu_daojie: 12,
    lutan_zu_kuqu: 14, lutan_zu_anliu: 12, lutan_zu_zelie: 12,
    zhugedan_zu_jiaojie: 12, zhugedan_zu_fuyu: 12, zhuge_zu_fenshi: 12,
    zhugezhan_zu_chengwang: 14,
    zhugeguo_zu_fuyao: 14,
    weiguan_zhongyun: 12, weiguan_shenpin: 12,
    zhugejin_mou_houde: 12, zhugejin_mou_taozhou: 12, zhugejin_mou_ziqing: 12,
    huangzu_shi_chizhang: 12, huangzu_shi_duanyang: 12,
    tangzhou_xieji: 12,
    huangzu_jinggong: 12, huangzu_xiaojun: 12,
    lvdai_qinguo: 12, gongsunzan_sp_qiaomeng: 12, zhugeshan_chizhen: 12, zhugeshan_sidi: 10, zhugeshan_junsheng: 10,
    zaozhi_jisu: 12, xufuren_zhiro: 12, xufuren_donggang: 12, majun_qiaosi: 12, huoyi_jifeng: 12, huojun_jieyu: 12, huojun_sigong: 12,
    liaohua_dangxian: 12, liaohua_fuxi: 12,
    lechen_porui: 12, lechen_gonghu: 12, zhanghu_cuijian: 12, zhanghu_tongyuan: 12,
    ganfuren_zhijie: 12, ganfuren_shushen: 12,
    taishici_sp_zhenfeng: 12, taishici_sp_yinzhan: 12,
    dingfuren_fengyan: 12, dingfuren_fudao: 12, chendeng_sp_wangzu: 12, chendeng_sp_yingshuo: 12, chendeng_sp_fuyuan: 12,
    hulie_chuanyu: 12, hulie_yitou: 12, xuwen_fuhui: 12, xuwen_mohua: 12, wenpin_sp_bibu: 12, wenpin_sp_jintang: 12,
    pangtong_shen_luansuo: 12, pangtong_shen_fengliao: 14, pangtong_shen_kunyu: 10, lejiu_cuijin: 12,
    // 16：三牌以上差 / 团队级或不可响应（利诱式换牌、额外回合、封锁闪桃酒）
    xushao_pingjian: 16, lusu_jie_dimeng: 16, wangyun_zu_mingjie: 16, zhangliao_shan_zhengbing: 16,
    yangzhong_zu_kudu: 16, lusu_jing_dingzhou: 16, pangtong_jie_niepan: 16, caomao_sp_juejin: 16,
    weiyan_qimou: 16, gaoshun_xianzhen: 16, masu_sanyao: 16, tianchou_shandao: 16,
    yanghuiyu_quanfeng: 16,
    // 18：顶档（一次性获得两名武将的技能并回满）
    liyan_fuhan: 18,
    // 锁定技补齐：锁定技不报价，但始终生效，仍要按强度给分；6 分只留给纯负面或纯信息类。
    // 6：纯负面或只改摸牌位置（中流、寸目、止息、崩坏、嗜血式负面）
    pengyang_cunmu: 6, wangchen_zu_zhongliu: 6, wangyun_zu_zhongliu: 6, cenhun_lianhuo: 6,
    caoying_fujian: 6, zhanghua_bihun: 6, sunluyu_zhixi: 6, xuyou_cunmu: 6,
    dongzhuo_banghuai: 6,
    // 8：弱增益（距离-1、条件摸一、防御型改写）
    madai_mashu: 8, zhongyan_yifa: 8, xunyu_zu_daojie: 8, quhuang_nishou: 8,
    pengyang_tuishi: 8, chen_zu_shize: 8, gaoshun_jinjiu: 8, guanyu_sp_yijue: 8,
    caoxing_zhanwan: 8, zhanghua_chuanwu: 8, xunyu_sp_jizhi: 8, xuhuang_jiezi: 8,
    caiwenji_jie_duanchang: 8,
    // 10：中等（跳弃牌、拼点辅助、看牌、循环夺牌）
    wangchen_zu_gaobian: 10, lvmeng_jie_keji: 10, lukang_zu_xiubei: 10, guanqiujian_zhengrong: 10,
    xujing_sp_shangyu: 10, caomao_fensi: 10, luotong_renzheng: 10, wujing_liubing: 10,
    madai_xing_yinfeng: 10, wenyang_qiujue: 10, huaxiong_yaowu: 10, zhurong_juxiang: 10,
    shenpei_gangzhi: 10, wolong_jie_bazhen: 10, zhaoyun_shen_juejing: 10,
    // 12：稳定一牌差（摸二、弃牌阶段改写、横置/伤害联动）
    chendeng_fengji: 12, luyusheng_zu_jianbai: 12, lukai_jiane: 12, liuba_liuzhuan: 12,
    dengzhi_sujian: 12, liyan_yongsi: 12, yangzhong_zu_juetu: 12, wenqin_kuangao: 12,
    wenqin_huiqi: 12, zhangxingcai_shenxian: 12, madai_xing_longxiao: 12, zhangyi_murui: 14, zhangyi_aoren: 10,
    xunshu_zu_shenjun: 12, xunshu_zu_balong: 10, xunshu_zu_daojie: 7,
    xunguan_zu_dunji: 9, xunguan_zu_yunying: 13, xunguan_zu_daojie: 7,
    changxi_fance: 12, liulanzhi_xiangfu: 12, liulanzhi_yixin: 8,
    chenwu_yilie: 10, gongsunzan_yicong: 10, yuanshu_qingding: 8,
    chengji_chuming: 12, zhangliao_shen_duorui: 12, zhoutai_buqu: 12, luyusheng_cangxin: 12,
    menghuo_jie_huoshou: 12,
    wukuang_lianzhu: 10, zhugeliang_shi_kongcheng: 14, zhugeliang_shi_yuanlv: 10,
    xiangchong_weilv: 10, xiangchong_tongshang: 8,
    zhongyao_sp_huomo: 12, zhongyao_sp_zuoding: 12, zhongyao_sp_huihao: 6,
    lusu_sp_zhenji: 12, lusu_sp_mengmo: 10,
    simayi_sp_fuxiao: 14, simayi_sp_xuying: 10,
    wangbi_zhini: 12, wangbi_yingying: 8,
    feishi_zanhe: 9, feishi_anzuo: 12,
    xumu_xiaohuang: 8, xumu_shegeng: 8, xumu_yanjiao: 10, tiaoxin: 8,
    xuhuang_sp_changqu: 8, lijue_guosi_xiongsuan: 12, caozhang_jiangchi: 10,
    huangfusong_yanjing: 14, huangfusong_fenyue: 12,
    dongbai_lianzhu: 12, dongbai_xiahui: 10,
    menghuo_mou_jixu: 14, menghuo_mou_zaili: 8,
    gaoding_pantan: 10, gaoding_manyi: 10,
    sunziliufang_qinshen: 10, sunziliufang_weidang: 10,
    liyixiejing_douzhen: 12,
    liuzan_fenyin: 12, liuzan_liji: 14,
    // 杨仪：狷狭结束阶段连发单目标锦囊（欠账下回合才还），定措造成/受伤后摸两张
    yangyi_xiaan: 14, yangyi_dingcuo: 10,
    // 14：强（每回合白赚牌、距离改写、团队补牌）
    xuyou_mou_mouyou: 14, pangji_biguo: 14,
    yanghu_weishu: 14, maliang_zishu: 14, xunyu_zu_dingan: 14, sunquan_zhi_chengfan: 14,
    peixiu_xingtu: 14, pangtong_sp_zhanji: 14, sunchen_shi_lulian: 14, guanyu_mou_juao: 14, dianwei_mou_kuangzhan: 14, 
    zhujun_cuipo: 14, machao_sp_zhuiji: 14, xunyu_sp_yihe: 14, wangguan_shilu: 14,
    luji_huaiyu: 14,
    // 16：很强（伤害+1 常驻、废除装备栏、失去体力式伤害）
    zhouchu_shanduan: 16, huanggai_zhaxiang: 16, zhangliao_shen_zhiti: 16, jiaxu_sp_wansha: 16,
    luxun_shan_zhubei: 16,
    luxun_mou_zhanyan: 22, luxun_mou_junmou: 16,
    // 18：顶档（无双、潜龙多技能解锁）
    caomao_sp_qianlong: 18, lvbu_mou_wushuang: 18,
    caomao_sp_juetao: 12,
    // 被动技补齐：被动技不报价，但触发次数决定强度；按「触发频率 × 单次收益」分档。
    // 6：几乎不影响战力（开局改写一次限定技、同族手牌上限+1）
    caocao_jie_shuzhi: 6, wuban_zu_muyin: 6,
    // 8：小收益且触发窄（条件摸一、防伤给补牌、换牌型）
    lvbu_jing_xiaoxiong: 8, yanghu_huaiyuan: 8, kuailiang_jiandjiang: 8,
    sunshao_bizheng: 8, chenqun_shi_dingpin: 8, lu_zu_zelie: 8, yang_zu_quhuo: 8,
    jianggan_mou_jibian: 8, luoxian_daili: 8, lifeng_tunchu: 8, liuba_zhubi: 8,
    dengzhi_xiuhao: 8, zhujun_shan_jujiang: 8, jianyong_zongshi: 8, quhuang_qiejian: 8,
    kanze_kuanshi: 8, qianzhao_kuansai: 8, caimao_jingzhou: 8, chengong_sp_xiace: 8,
    zhanghe_shan_qiongtu: 8, gaolan_dengli: 8, xiahouyuan_shebian: 8, jiangwei_mou_kunfen: 8,
    jianggan_weicheng: 8, sunluyu_mumu: 8, luji_yili: 8, luji_zhenglun: 8,
    chunyuqiong_mou_wankang: 8, zhaoyun_jie_jiezhan: 8, luyusheng_runwei: 8, zhuran_mou_zhenyu: 8,
    zhaoang_zhongjie: 8, guotu_weijie: 8,
    // 10：中等（每回合一次的摸一/看牌/一牌差）
    caiwenji_jie_qvzhong: 10,
    xiahoudun_qingjian: 10, xushu_zhuhai: 10, liwan_biejun: 10, chenqun_sp_faen: 10,
    buzhi_hongde: 10, feiyi_hezhong: 10, tianfeng_shi_sijian: 10, luyusheng_zu_shixi: 10,
    mengda_goude: 10, yangyan_xianwan: 10, qinlang_sp_haochong: 10, qinlang_sp_jinjin: 10,
    guotu_jie_shifei: 10, wuyan_lanjiang: 10, xizheng_danyi: 10, sundeng_jie_kuangbi: 10,
    lvfan_diancai: 10, zhangzhao_guzheng: 10, zhangliao_shan_tuwei: 10,
    zhanghuyuechen_xiaoguo: 10, zhoufang_youdi: 10, quancong_yaoming: 10, lidian_ji_duanjin: 10,
    lidian_ji_kaigong: 10, caoren_lizhan: 10, diaochan_sp_sizhi: 10, lusu_jing_zhimeng: 10,
    lusu_mou_duduan: 10, chengong_sp_mangfu: 10, lukang_keshou: 10, lukang_zhuwei: 10,
    zhuji_huanshi: 10, zhuji_jianlv: 10, zhaoyan_sp_funing: 10, chentai_zu_dongxu: 10,
    xiahouyuan_zhengzi: 10, jiangwei_mou_zhuri: 10, dongcheng_chengzhao: 10, masu_zhiman: 10,
    baoxin_yimou: 10, hetaihou_qiluan: 10, jiaxu_sp_weimu: 10, zhurong_lierend: 10,
    manchong_yuce: 10, sunluyu_meibu: 10, caopi_jie_xingshang: 10, qinmi_jianzheng: 10,
    qinmi_tianbian: 10, chengyu_benyu: 10, chengyu_sp_benyu: 10, yujin_mou_xiayuan: 10, yujin_mou_jieyue: 10,
    zhoutai_fenji: 10, wolong_jie_kanpo: 10, wuguotai_jie_buyi: 10,
    zhaoang_sushou: 10, xuyou_mou_shiao: 10, pangji_douyu: 10, tianfeng_mou_xiaojie: 10,
    // 12：稳定收益（受伤摸二、每回合复用、一次强拆或 1 点伤害）
    dongzhao_mou_shunji: 12, dongzhao_mou_yishi: 12, guotu_qushi: 12, tianfeng_mou_zhijian: 12,
    caocao_jie_qingzheng: 12, xujing_boming: 12, xujing_ejian: 12, guojia_mou_yiji: 12,
    zhongyao_huomo: 12, zhongyao_zuoding: 12, zhoufei_liangyin: 12, lusu_jie_haoshi: 12,
    fazheng_jie_xuanhuo: 12, cuiyan_yajun: 12, sunshao_yidian: 12, liwan_liandui: 12,
    chenqun_shi_faen: 12, xunyu_zu_funing: 12, weizi_liejie: 12, zhongyu_zhidui: 12,
    chenlin_bifa: 12, zhouchu_yilie: 12, yangxiu_zu_jiewu: 12, liujinliupei_qixin: 12,
    jianggan_mou_mingfang: 12, qinlang_xianying: 12, guotu_jie_jigong: 12, shamoke_jili: 12,
    lifeng_shuliang: 12, luzhi_weijing: 12, lvboshe_shefu: 12, zhenghun_pitian: 12,
    zhujun_shan_fendi: 12, haozhao_zhengu: 12, kanze_xiashu: 12, zhangjiao_zhi_zhongxin: 12,
    jianggan_sp_zongheng: 12, jianggan_sp_duibian: 12, luxun_sp_congfeng: 12, zhanghuyuechen_tuxi: 12,
    quancong_zhenshan: 12, guanping_jie_longyin: 14, guanping_jie_jieyong: 12, pangtong_jie_lianhuan: 12, pangtong_jie_fuhuo: 12,
    caopi_jie_fangzhu: 12, chengong_sp_shefu: 12, fuhuanghou_sp_mitu: 12, fuhuanghou_sp_qianliu: 12,
    caomao_qianlong: 12, sunjian_shan_juelie: 12, caoying_xingshang: 12, luotong_jinjian: 12,
    zhurong_mou_yalian: 12, weiyan_kuanggu: 12, guanyinping_xuehen: 12, wujing_heji: 12,
    caiwenji_sp_chenqing: 12, lujing_zu_juewei: 12, zhangliao_shen_cuxi: 12, wangyuanji_shiyu: 12,
    wangyuanji_shuaijian: 12, hetaihou_zhendu: 12, wangai_qinli: 12, wenyang_quedi: 12,
    yanliang_shuangxiong: 12, wangguan_miaoyan: 12, menghuo_sp_panqin: 12, caoshuang_tuogu: 12,
    hanhaoshihuan_shenduan: 12, hanhaoshihuan_yonglue: 12, xuyou_shicai: 12, qinmi_zhuandui: 12,
    caoang_kangkai: 12, dongyun_sheyan: 12, chengyu_shefu: 12, wolong_jie_huoji: 12,
    wolong_jie_cangzhuo: 12, caoren_mou_jiewei: 12, chenqun_zu_gezhi: 12, dongzhuo_jiuse: 12,
    dongzhuo_hengzheng: 12,
    zhoubuyi_shiji: 12, chunyuqiong_mou_lingshu: 12, zhaoyun_shan_longlin: 12,
    // 14：强常驻（每回合白赚牌、改写出牌阶段、额外回合/多刀）
    zhongyan_bolan: 14, zhoufei_kongsheng: 14, maliang_yingyuan: 14, yangxiu_zu_gaoshi: 14,
    pengyang_xiaofan: 14, lvmeng_jie_botu: 14, xingganning_jinfan: 14, huanjie_shi_gongmou: 14,
    zhangliao_mou_tuxi: 14, zhangliao_xing_weifeng: 14, zhanghuyuechen_xijue: 14, huanjie_qingzheng: 14,
    xujing_sp_caixia: 14, caoxiu_jie_qingxi: 14, lvbu_mou_liyu: 14, lingju_jieyuan: 14,
    lingju_fenxin: 14, caoying_lingren: 14, machao_sp_shicou: 14, guanyu_sp_wusheng: 14,
    caochun_shanjia: 14, caiwenji_sp_moshi: 14, caiwenji_sp_linglong: 14, caiwenji_jie_beige: 14, sunchen_zuowei: 14,
    zhaoyun_sp_chongzhen: 14, liubei_sp_chengbian: 14, caoshuang_shanzhuan: 14,
    sunquan_sp_zhiheng: 16, lvmeng_sp_keji: 14, lvmeng_sp_botu: 14, lvmeng_sp_jiejiang: 12,
    zhangni_juanwang: 14, zhangni_shizhi: 12, malun_bianmei: 14, malun_yingying: 12,
    wangjun_talang: 14, wangjun_chengliu: 14,
    zhoubuyi_silun: 14, zhaoyun_shan_zhendan: 14,
    // 16：顶档（夺光对手手牌、额外出牌阶段、龙魂多形态）
    lvboshe_qingjun: 16, ganning_shen_jieying: 16, diaochan_sp_mihui: 16, zhaoyun_shen_longhun: 16,
    zhugeliang_sp_bingqu: 14, zhugeliang_sp_fanxin: 10,
    zhouyu_mou_zuifeng: 14, zhouyu_mou_guqu: 12,
    zuoci_jie_yihun: 14, zuoci_jie_xinsheng: 12,
    ganning_sp_qixi: 12, ganning_sp_fenwei: 10,
    dingfeng_xing_dangchen: 12, dingfeng_xing_jianyu: 10,
    zhugejin_xing_zunjian: 14, zhugejin_xing_hongya: 10,
    zhaoyun_shi_wuyi: 16, zhaoyun_shi_zhenyi: 12,
    // 神吕布 / 郝昭·整备
    shenlvbu_kuangbao: 16, lvbu_shen_wumou: 12, lvbu_shen_wuqian: 14, lvbu_shen_shenfen: 16,
    haozhao_zhengbei: 12,
    // 孟获 / 族钟琰 / 张芝
    menghuo_manwang: 16, menghuo_panqin: 14,
    zhongyan_zu_guangu: 16, zhongyan_zu_xiaoyong: 10, zhongyan_zu_baozu: 20,
    zhangzhi_bixin: 16, zhangzhi_ximuo: 12, zhangzhi_feibai: 14,
    // 闪将（黄忠 / 刘备 / 司马懿 / 张角 / 陆抗 / 马超 / 张辽）
    // 摧锋：限定技换一张无距离次数限制的唯一目标伤害牌（决斗 / 杀 / 火攻），是一次硬解
    huangzhong_shan_cuifeng: 18,
    // 登难：限定技换一张非伤害锦囊（无中 / 拆 / 顺 / 桃园 / 五谷），收益随局势但都是真牌差
    huangzhong_shan_dennan: 16,
    // 献馘：锁定技，回合结束按「未造成伤害或伤害 > 1」重置摧锋，等于把限定技变成每轮一次
    huangzhong_shan_xianguo: 16,
    // 积善：替人扛一次伤害（失去 1 点体力）并各摸一张，每名角色回合限一次；救人时收益远高于自损
    liubei_shan_jishan: 14,
    // 振鞘：攻击范围 +1；武器栏空时【杀】结算两次，是真双刀
    liubei_shan_zhenqiao: 16,
    // 鹰视：翻面时观牌堆底 3 张并用其中 N 张蓄谋，是判定控制（与鬼才同档偏下）
    simayi_shan_yingshi: 12,
    // 蜕骨：翻面摸 X（存活势力数）+ 手牌上限 +X，外带「本回合未行动过就再来一个回合」，节奏顶配
    simayi_shan_tuigu: 20,
    // 背誓：锁定技，有角色于自己回合内失去装备后其下次受到的伤害 +1，属加伤放大器
    simayi_shan_beishi: 12,
    // 相濡：致命伤害前弃两张牌（或先交一张）挡住，并给被救者补手牌，是团队保命
    zhangjiao_shan_xiangru: 16,
    // 悟道：觉醒 +1 上限、回 1 点、白拿惊雷并强化相濡
    zhangjiao_shan_wudao: 14,
    // 惊雷：准备阶段 / 有人死亡后令多名角色各对目标造成 1 点雷电伤害（合计数小于目标手牌），强控制
    zhangjiao_shan_jinglei: 18,
    // 筑围：移动场上装备并令「攻击范围内无人」的角色失去 2 点体力，是定点穿透
    lukang_shan_zhuwei: 14,
    // 匡谏：装备牌当任意基本牌（无次数限制），【杀】结算后装备回到目标装备区，多刀兼回收
    lukang_shan_kuangjian: 14,
    // 飏驹：摸牌阶段多摸「与全场最远距离」张，本回合每用一张牌距离 -1（越打越近）
    machao_shan_yangju: 14,
    // 闪将续批：邓艾 / 王濬 / 诸葛诞 / 甄姬 / 郭照
    // 辟奇：出牌阶段限两次，视为对两人各用一次【顺手牵羊】，结算完再视为对其及协防者使用【杀】
    dengai_shan_piqi: 16,
    // 骤临：锁定技，若本回合开始时不在受伤者的攻击范围内，【杀】伤害 +1（位置越好越疼）
    dengai_shan_zhoushuo: 12,
    // 乘流：准备阶段可对「装备少于你」的角色逐个造成 1 点伤害或火【杀】，弃一张装备再重复
    wangjun_shan_chengliu: 16,
    // 舰楼：使用装备摸一张；装备进弃牌堆可按副类别回收（每回合每类一次），是装备循环
    wangjun_shan_jianlou: 12,
    // 坐瞻：攻击范围 +X（X 为三名选中角色最大体力，至多 5），其中一人死亡后与另一人各补两张基本牌
    zhugedan_shan_zuozhan: 12,
    // 摧冰：出牌阶段结束把手牌摸/弃到「攻击范围内角色数」，弃了就拆场上等量牌，没弃就跳弃牌阶段
    zhugedan_shan_cuibing: 14,
    // 阑干：其他角色死亡后回 1 血或摸两张，代价攻击范围 -1（至多 -X）
    zhugedan_shan_langan: 12,
    // 济乡：每种牌名限一次，替他人打出基本牌并摸一张，还给称贤加次数（团队防御）
    zhenji_shan_jixiang: 12,
    // 称贤：出牌阶段限两次，一张手牌当本回合未用过的普通锦囊（决斗 / 顺手 / 无中都能变）
    zhenji_shan_chengxian: 16,
    // 偏宠：每阶段结束时若失去过牌就判定，按颜色摸「该阶段进弃牌堆同色牌数」
    guozhao_shan_pianchong: 12,
    // 尊位：每回合限一次三选一（摸至同手牌 ≤5 / 移装备 / 回血至同），一次用掉一项且不可重复
    guozhao_shan_zunwei: 16,
    // 据土：手牌多于体力时弃红牌免伤，回合结束未受伤且手牌≤体力再摸两张（可卖可不卖）
    liuzhang_mou_jutu: 16,
    // 仁善：每回合按体力值给牌次数（X 为体力值），给队友递废牌顺手补牌
    liuzhang_mou_renshan: 12,
    // 逐波：回合外伤害时失去 1 点体力二选一（双方各摸两张 / 伤害 +1），基本每回合一次
    yangfeng_mou_zhuobo: 16,
    // 挟势：其他角色结束阶段，若自己手牌数变了就复用一张本回合进弃牌堆的牌
    yangfeng_mou_xieshi: 18,
    // 歧抉：限定技，救人回两血摸两张，并把逐波改成「受到」或自身无代价版
    yangfeng_mou_qijue: 20,
    // SP罗宪 / 刘辩
    // 果毅：回合结束时按本回合失去过的牌类型数依次卜算3 / 摸2 / 伤害1，最多三项全给，是复合收益
    luoxian_sp_guoyi: 16,
    // 辖命：出牌阶段开始与结束各一次「给队友一张」，配合虚尊的用牌摸两张做手牌流转
    liubian_xiaming: 12,
    // 虚尊：出牌阶段每用一张牌就摸两张，超过上限两倍才结束出牌阶段，是极强的续牌引擎
    liubian_xuzun: 20,
    // 界于禁 / 界孙亮 / 司马朗 / 孙峻 / SP夏侯渊 / 花鬘 / 谋公孙瓒
    // 镇军：准备阶段按「手牌数 - 体力值」拆牌，再选自己弃等量或让其结束阶段摸等量，净拆 1~3 张
    yujin_jie_zhenjun: 16,
    // 毅重：低体力角色对自己用黑【杀】直接无效，反过来自己不响应条件时对方【闪】也无效
    yujin_jie_yizhong: 18,
    // 溃诛：每个阶段结束都能把本阶段失去的牌换成摸牌或等量点伤害，一回合可多次
    sunliang_jie_kuizhu: 16,
    // 掣政：对够不到自己的角色用牌要弃一张；场上非实体牌伤害会不断拆牌
    sunliang_jie_chezheng: 12,
    // 兴化：回复 1 点与摸两张互相带动，等于每次回血都白送两张牌
    simalang_xinghua: 16,
    // 去疾：弃两张换至多体力值名角色各回 1 点，黑牌才失去体力，是团队续航
    simalang_quji: 14,
    // 备诛：回合结束按受伤 / 弃牌 / 摸牌三个条件各执行相邻项，一回合最多两项收益
    sunjun_beizhu: 18,
    // 神速：每轮一次额外回合且该回合使用牌无距离限制，回合结束翻面的代价换一次爆发
    xiahouyuan_sp_shensu: 16,
    // 象阵：【南蛮入侵】免疫，且该牌造成伤害时自己与来源各摸一张
    huaman_xiangzhen: 12,
    // 芳踪：双向限制伤害类牌的目标，结束阶段摸至存活人数
    huaman_fangzong: 12,
    // 嬉战：他人回合开始弃一张牌换花色效果（酒 / 无中生有 / 铁索 / 火杀）
    huaman_xizhan: 14,
    // 剿狄：攻击范围等于体力值，唯一目标时按双方范围比较加伤或拆牌取牌
    gongsunzan_mou_jiaodi: 18,
    // 保京：出牌阶段限一次，调一名其他角色攻击范围 ±1 直到自己下个出牌阶段
    gongsunzan_mou_baojing: 8,
    // SP曹冲 / SP关平
    // 称象：受到伤害后按伤害点数摸牌，卖血将的续航来源
    caochong_shu_chengxiang: 14,
    // 仁心：替其他角色挡伤害（弃一张牌），是团队保护
    caochong_shu_renxin: 16,
    // 义继：红牌当【杀】使用或打出，无距离限制的菜刀转化
    guanping_sp_yiji: 12,
    // 龙吟：弃一张牌令此【杀】不计入次数，红【杀】/同色弃牌还有回合结束的补牌
    guanping_sp_longyin: 12,
    // 刘表：自守获得牌堆里同花色点数的全部牌，代价是本回合不能对其他角色用牌
    liubiao_zishou: 14,
    // 宗室：防止本回合自己造成的伤害，换判定/弃牌阶段改重铸——收益低，主要是防御姿态
    liubiao_zongshi: 6,
    // 抑挫（仓慈）：令手牌超过自己的角色弃两张或夺其一张，每回合一次的手牌控制
    cangci_yicuo: 14,
    // 清约（仓慈）：受伤时摸一弃二防止伤害，条件防御
    cangci_qingyue: 12,
    // 抑盈（董和）：锁定的高额获牌惩罚（用牌税或手牌调到上限）
    donghe_yiying: 16,
    // 抚恤（董和）：回合结束未额外获牌则双方各摸二，并可再交一张
    donghe_fuxu: 12,
    // 吉平 / 数张梁 / 王荣 / 王凌 / 辛宪英
    jiping_dandu: 10, jiping_zhishi: 12,
    shu_zhangliang_jijun: 14,
    zhangliang_jijun: 14, zhangliang_fangtong: 14,
    wangrong_jizhan: 14, wangrong_fengzi: 14, wangrong_fusong: 6,
    wangling_mibei: 12,
    xinxianying_caijian: 12, xinxianying_jieji: 12,
    zhangfei_sp_baohe: 12, zhangfei_sp_xushi: 8, sunshangxiang_xing_guiji: 10, sunshangxiang_xing_jiaohao: 8,
    zhangren_chuanxin: 10, caofang_zhaotu: 12, caofang_jingju: 8, caofang_weizhui: 6,
    simazhao_qiantun: 12, simazhao_xiezheng: 10, simazhao_zhaoxiong: 14, simazhao_weisi: 10, simazhao_dangyi: 10,
    // 乱斗池补登记（守「乱斗池技能全部登记」）
    liuqi_wenji: 12, liuqi_tunjiang: 12,
    xushi_wengua: 12, xushi_fuzhu: 14,
    zhangbu_chengxiong: 12, zhangbu_wangzhuan: 12,
    zhuzhi_sp_anguo: 12, zhuzhi_sp_fengzhi: 14,
    heqi_shi_shanxi: 14, heqi_shi_qizhou: 12,
    chengpu_shi_duzuo: 12, chengpu_shi_biqian: 12,
    chenshi_qingbei: 12,
    linglie_shouhu: 14, linglie_ningzhun: 12,
    zhangrang_taoluan: 14,
    zhangrang_xing_duhai: 12, zhangrang_xing_lingse: 12,
    duyu_sp_jianguo: 12, duyu_sp_qingshi: 12,
    gongsundu_zhenze: 12, gongsundu_anliao: 12,
    liuyong_zhuning: 12, liuyong_fengxiang: 12,
    xuelingyun_xialei: 12, xuelingyun_anzhi: 12,
    zhangxuan_tongli: 14, zhangxuan_shezang: 10,
    xunxu_diyin: 12, xunxu_boqia: 12,
    renwan_juanji: 12, renwan_renshuang: 12,
    zhuji_sp_shizun: 12, zhuji_sp_chengye: 14, zhuji_sp_danwei: 12,
    xuelingyun_sp_siqi: 12, xuelingyun_sp_qiaozhi: 14,
    sunyi_jiqiao: 12, sunyi_xiongyi: 12, sunyi_hunzi: 12,
    caoyi_miyi: 12, caoyi_yinjun: 12,
    xuxin_yuxian: 12, xuxin_minshan: 12,
    caozhen_shi_sifeng: 12,
    lvlingqi_guowu: 12, lvlingqi_zhuangrong: 12, lvlingqi_shenwei: 12, lvlingqi_wushuang: 12,
    taoqian_zhaohe: 12, taoqian_yixiang: 12, taoqian_yirang: 12,
    mouzhangxiu_fuxi: 12, mouzhangxiu_haoyi: 12,
    caosong_lilu: 12, caosong_yizheng: 12,
    caoxian_lingxi: 12, caoxian_zhifou: 12,
    guanning_dunshi: 12,
    panghong_pingzhi: 12, panghong_gangjian: 12,
    xiahoujie_liedan: 12, xiahoujie_zhuangdan: 12,
    // 乱斗池补登记（守「乱斗池技能全部登记」）
    caocao_hengshuo: 8, caocao_jie_hengshuo: 8, sunce_lijun: 8, sunce_jie_lijun: 8, caorui_xingshuai: 12, liushan_jie_ruoyu: 12,
    yuanshu_mou_jinming: 12, yuanshu_mou_xiaoshi: 14, yuanshu_mou_weidi: 8,
    pangdegong_heqia: 12, pangdegong_yinyi: 12,
    caomao_sp_zhushi: 8, caomao_zhushi: 8,
    laiyinger_xiaowu: 12, laiyinger_huaping: 12, laiyinger_shawu: 10,
    zhugeguo_qirang: 12, zhugeguo_yuhua: 12,
    sunquan_sp_renneng: 8, sunquan_jing_renneng: 8, liuyan_tongjue: 10,
    yanrou_choutao: 14, yanrou_xiangxu: 12,
    jiangwei_sp_youfu: 12, jiangwei_sp_anji: 10,
    wufu_zhonge: 14, wufu_juekai: 12,
    zhangmancheng_luecheng: 12, zhangmancheng_zhongji: 12,
    huzun_zhantao: 12, huzun_anjing: 12,
    wenchou_xing_lianzhan: 14, wenchou_xing_weiming: 12,
    zhangren_funi: 12, zhangjiao_jie_huangtian: 8,
    hejin_zhaobing: 12, hejin_zhuhuan: 12, hejin_yanhuo: 12,
    zerong_cansi: 14, zerong_fozong: 12,
    yuanshao_jie_luanji: 14, yuanshao_jie_xueyi: 10, liuchen_qinwang: 10,
    yanfuren_sp_channi: 12, yanfuren_sp_nifu: 10,
    yanliang_xing_xiaojue: 12, yanliang_xing_cuxia: 12,
    caopi_jie_jucai: 8, sunxiu_jie_zhaofu: 8,
    heyan_yaichai: 12, heyan_qingtan: 12,
    weifeng_huozhong: 12, weifeng_zhuguo: 10,
    diaochan_shen_feihuo: 12, diaochan_shen_shenmei: 12, diaochan_shen_mimeng: 10,
    huangchengyan_jiezhen: 12, huangchengyan_zecai: 10, huangchengyan_yinshi: 12,
    zhupeilan_cilv: 12, zhupeilan_tongdao: 12,
    sunluban_jie_zengling: 10, sunluban_jie_jiaojin: 8,
    dongzhuo_baonue: 8,
    // 乱斗池新增武将：补齐 SKILL_SCORE（锁定技也登记，避免选将落到默认 6 分）
    dianwei_mou_kangyong: 12,
    lvmeng_mou_hengye: 16, lvmeng_mou_yingbo: 16,
    chenlin_mou_zhuanwen: 14,
    chenzhi_quanshi: 14, chenzhi_chouxi: 14,
    guanyu_mou_guanwu: 16, guanyu_mou_weishi: 16,
    yangfeng_xuetu: 12, yangfeng_weiming: 12,
    chengyu_sp_shefu: 12,
    luotong_mou_juce: 12, luotong_mou_kangming: 14,
    zhangfei_mou_paoxiao: 20, zhangfei_mou_xieji: 16,
    zhaoyun_mou_longdan: 16, zhaoyun_mou_jizhu: 14,
    yangwan_youyan: 14, yangwan_zhuihuan: 12,
    yangwan_mou_mingxuan: 12, yangwan_mou_xianchou: 14,
    shixie_bili: 10, shixie_lixia: 14, shixie_xiuwen: 8,
    guojia_sp_xianmou: 14, guojia_sp_lunshi: 14, guojia_sp_yiji: 10,
    liuxie_zhuiting: 8, sunjian_polu: 10,
    caojie_jie_shouxi: 16, caojie_jie_huimin: 14,
    sunluyu_sp_meibu: 12, sunluyu_sp_mumu: 14, sunluyu_sp_zhixi: 10,
    chentai_jiuxian: 16, chentai_chenyong: 14,
    dongyuan_hexu: 8, dongyuan_zeguang: 12, dongyuan_chengen: 12,
    zhangchangpu_yanjiao: 16, zhangchangpu_shenshen: 14,
    masu_mou_chengce: 16, masu_mou_xinzhan: 14,
    huangyueying_mou_lixian: 14, huangyueying_mou_bingcai: 12,
    zhangte_kuangcheng: 14, zhangte_liangzi: 12, zhangte_shanyuan: 14,
    pangtong_mou_yinmou: 14, pangtong_mou_hongce: 16,
    wangyue_shifeng: 14, wangyue_jiandao: 14,
    wangcan_sanwen: 14, wangcan_qiai: 12, wangcan_denglou: 14,
    tadun_luanzhan: 14,
    yangxiu_danlao: 14, yangxiu_jilei: 14,
    yanbaihu_zhidao: 14, yanbaihu_jili: 14,
    furong_yilie: 16, furong_duanju: 14,
    zhugedan_gongao: 14, zhugedan_juyi: 16, zhugedan_benghuai: 12, zhugedan_weizhong: 14,
    huanggai_mou_lieji: 16, huanggai_mou_quzhou: 16,
    liuhong_yujue: 14, liuhong_zhihu: 14, liuhong_tuxing: 14,
    zhangbao_shoufu: 14, zhangbao_zhoufu: 14,
    xiahouba_huijia: 16, xiahouba_tuoxin: 14,
    zuti_jigu: 14, zuti_zhubing: 16,
    luzhi_lu_kejian: 16, luzhi_lu_kuimang: 14,
    xiahouhui_yishi: 16, xiahouhui_shidu: 14, xiahouhui_zhuide: 12,
    guohuai_sp_jingce: 18,
    hanfu_jieying: 14, hanfu_weipo: 14,
    yanjun_chaoxi: 12, yanjun_guanchao: 12,
    luxun_lianying: 16,
    zhouyu_shan_jiehuo: 16, zhouyu_shan_xianger: 15, zhouyu_shan_mieguo: 18,
    dongyun_xing_bishi: 15, dongyun_xing_zhengting: 15,
    huangzhong_xing_shidi: 14, huangzhong_xing_yishi: 14, huangzhong_xing_qishe: 14,
    zhangrang_mou_lucun: 16, zhangrang_mou_tuisheng: 18,
    duanwei_langmie: 14,
    zhangchunhua_sp_jueqing: 16,
    caozhen_sp_sidi: 16,
    liuling_shizui: 14, liuling_xiaoye: 14,
    yuanhuan_qushu: 16, yuanhuan_liming: 12,
    fuqian_pojiang: 15, fuqian_jueyong: 15,
    yangzhi_huaishuang: 12, yangzhi_wanyi: 14,
    wanniangongzhu_zhenge: 14, wanniangongzhu_xinghan: 14,
    jiangwei_shen_tianren: 16, jiangwei_shen_jiufa: 16, jiangwei_shen_pingxiang: 18,
    niufu_xiaoxi: 16, niufu_xiong_rao: 18,
    sunluban_sp_dangfa: 14, sunluban_sp_changxiu: 10,
    sima_hui_jiancai: 14, sima_hui_yinshi: 14, wolong_huoji: 12, pangtong_lianhuan: 12,
    pangyu_fujian: 15, pangyu_ganyi: 14,
    xiahoushang_wenfeng: 15,
}

/** 未登记技能的中性分：选将时不能让它与「有差异评分的技能」同权 */
export const DEFAULT_SKILL_SCORE = 6

/**
 * 技能评分解析：显式登记 → 按 `skillBaseId` 继承界/竞形态的基技能分 → 中性默认。
 * 界/竞形态没单独登记时若直接落到默认分，等于把「界关羽」当没有技能。
 */
export function skillScoreOf(skillId: string): number {
    const direct = SKILL_SCORE[skillId]
    if (direct !== undefined) return direct
    const inherited = SKILL_SCORE[skillBaseId(skillId)]
    return inherited ?? DEFAULT_SKILL_SCORE
}

/** 前锋位额外权重：偏向输出与压制能力 */
export const FLANK_SKILL_SCORE: Record<string, number> = {
    zhangfei_paoxiao: 14, lvbu_wushuang: 14, machao_tieqi: 10, pangde_jianchu: 10,
    guanyu_wusheng: 10, zhaoyun_longdan: 10, huanggai_kurou: 10, sunquan_zhiheng: 10,
    zhouyu_fanjian: 10, diaochan_lijian: 10, jiangwei_tiaoxin: 8, ganning_qixi: 8,
    daqiao_guose: 8, jiaxu_luanwu: 8, xuhuang_jie_duanliang: 6, guojia_yiji: 6, guojia_jie_yiji: 6,
    huatuo_qingnang: 6, sunshangxiang_jieyin: 6,
    dianwei_jie_qiangxi: 8, zhugeke_duwu: 8, zhugeke_jie_duwu: 8, lingcao_dufeng: 8, madai_qianxi: 6,
    xunyou_qice: 6, wangping_feijun: 6, dingfeng_duanbing: 8, dingfeng_jie_duanbing: 8, xuchu_jie_luoyi: 8,
    machao_jie_tieqi: 8, machao_mou_tieqi: 8,
    // 乱斗版扩展（三）：界将升级（前锋位加成）
    zhangfei_tishen: 8, caoxiu_jie_qingxi: 8,
    taishici_hanzhan: 6, sunshangxiang_jie_jieyin: 6,
}

/** 主帅位适配度：支援型（郭嘉/华佗/刘备）与压制型（甘宁/大乔/周瑜/孙权/黄盖）优先，张辽/文聘不适合主帅 */
export const COMMANDER_FIT: Record<string, number> = {
    guojia: 24, huatuo: 22, liubei: 20, liubei_jie: 20,
    ganning: 16, sunquan: 16, daqiao: 14, zhouyu: 14, huanggai: 12,
    simayi: 10, zhugeliang: 8, caocao: 8, xiahoudun: 8, xiaoqiao: 6, sunjian: 6,
    zhangfei: 4, lvbu: 4, machao: 4, guanyu: 4, zhaoyun_jing: 4,
    pangde: 2, zhenji: 2, diaochan: 2, xuhuang: 2, jiaxu: 2,
    zhangliao: -30, wenpin: -14, xiahouyuan: -6, sunce: -4,
    wenpin_jing: -14, jiangwei_jie: 2, sunqian_jie: 5,
    guyong: 10, sunqian: 4, dengai: 6, jushou: 4, huangquan: 4,
    wangping: 4, zhouyu_jie: 8, zhugeke: 6, caifuren: 2, lingtong: 4, yanyan: 4,
    zhoucang: 4, dingfeng: 4, xunyou: 6, xunyou_jie: 6, lidian_jie: 4, simayi_jing: 6, wangji: 6,
    xiahoudun_jing: 8,
    sunquan_sp: 10, lvmeng_sp: 8, zhangni: 6, malun: 4, wangjun: 8,
    ruanyu: 4,
    guojia_jie: 22, wolong_jie: 14, lusu_jie: 12, xunyu: 12, chenqun: 8, kuailiangkuaiyue: 8,
    sunjian_jie: 8, zhoufei_jie: 6, bulianshi_jie: 6, caoren_mou: 6, zhangzhaozhanghong_jie: 6,
    zhugeliang_jie: 8, sunce_jie: 2, xiahouyuan_jie: 0, guanyinping: 2, taishici_jie: 4,
    gaoshun_jie: 2, dongzhuo: -4, pangtong_jie: 6, liushan_jie: 10, zhoufang: 4,
    // 乱斗池主帅候选补齐：定位含 support / tank 但此前没有先验的武将。
    // 口径同表头：支援核心 12–18、一般辅助 8–12、坦克 4–10、输出/坦克混合 2–6。
    guojia_mou: 18, lusu_mou: 14, guyong_jie: 12, fazheng_jie: 12, liwan: 12,
    zhangsong_jie: 12, caorui: 12, chendeng: 12, xunyu_zu: 12, sundeng_jie: 12,
    lvboshe: 12, huanjie_shi: 12, huanjie: 12, shenpei: 12, sunshangxiang_jie: 12,
    caoren: 10, liuba: 10, quancong: 10, sunxiu_jie: 10, diaochan_sp: 10,
    chengong_jie: 10, zhuzhi_jie: 10, yanfuren: 10, wangyuanji: 10, qiaozhou: 10,
    zhugejin_jie: 10, yanghuiyu: 10, luji: 10, luyusheng: 10,
    wuguotai_jie: 10, mizhu: 10, sunshangxiang_sp: 10, zhongyao: 10, chenqun_sp: 10,
    chenqun_shi: 10, bianyue: 10, buzhi: 10, weizi: 10, liujinliupei: 10,
    caocao_jie: 8, xiaoqiao_jie: 8, xiahoushi: 8,
    wanghun_zu: 8, qinlang_sp: 8, guotu_jie: 8, wangchen_zu: 8, lvmeng_mou: 8,
    haozhao: 8, jiangqin: 8, xuezong: 8, liufeng_sp: 8, caifuren_jie: 8,
    luotong: 8, huatuo_sp: 8, xusheng: 8, yufan_jie: 8, fuhuanghou_jie: 8,
    wangyi_jie: 8, caochong_jie: 8, zhuran_mou: 8, xujing_sp: 8,
    luxun_sp: 10, xujing: 6, guohuai_jie: 6, lisu: 6, chunyuqiong_mou: 6, chengpu_jie: 6,
    zumao: 4, zhoucang_jie: 4, zhuhuan: 4, wangai: 4, xiahoudun_mou: 4,
    huaxiong_jie: 2, zhaoyun_jie: 2, menghuo_jie: 2,
    zhugeliang_sp: 6, zuoci_jie: 2, zhugejin_xing: 8,
    // 谋黄权 / 族荀莳都是辅助定位
    huangquan_mou: 8, xunshi_zu: 10,
    // 族荀淑 / 昌豨 / 刘兰芝都是辅助定位
    xunshu_zu: 12, changxi: 10, liulanzhi: 10,
    menghuo: 6, zhongyan_zu: 8, zhangzhi: 10,
    // 向宠是辅助定位（废栏换装备+共享装备）
    xiangchong: 10, zhongyao_sp: 10, lusu_sp: 10, simayi_sp: 10, wangbi: 8, feishi: 8, xumu: 8, xuhuang_sp: 8, lijue_guosi: 8, caozhang: 8,
}

/** 冷色偏压制型主帅，暖色偏支援型主帅 */
export const SUPPORT_COMMANDERS = ['guojia', 'huatuo', 'liubei', 'liubei_jie']
export const PRESSURE_COMMANDERS = ['ganning', 'daqiao', 'zhouyu', 'sunquan', 'huanggai', 'xiahoudun', 'zhangfei', 'lvbu']

/**
 * 出牌阶段入口的 keep 上下文（`experiments.keep_ctx_play`，默认关）。
 *
 * 以前 `keepCtx` 只在对牌/应答路径建立，出牌阶段的 `keepValue` 一律是静态底价：
 * 于是「废牌线」「支付按目标定价」这些判据在出牌阶段等于全部失效。
 * 开关打开后，出牌阶段也用同一套「静态底价 + 目标修正」。
 */
/** 清掉当前 keep 上下文（出牌入口的开关关闭时要回到旧行为；检查里也用来复位） */
export function clearKeepContext(): void {
    keepCtx = null
}

export function enterPlayKeepContext(state: GameState, playerId: string, selfIndex: number): void {
    const faction = state.players[playerId]?.faction
    if (!faction || !experimentOn(faction, 'keep_ctx_play', false)) return
    // 一个回合只建一次：`hpPressure` / `teamPeaches` / `killWindow` 在回合内允许略滞后，
    // `ctx.self` 是武将对象引用，手牌变化仍然实时反映。重建一次是 0–1ms 量级，但被重入时次数会很大。
    const self = state.generals[selfIndex]
    const key = `${faction}|${state.turnSerial ?? -1}|${selfIndex}`
    if (key === playCtxKey && keepCtx) return
    const ctx = buildKeepContext(state, playerId, selfIndex)
    keepCtx = ctx
    playCtxKey = key
    // 目标修正真的参与了判断才自报：只看「手里的牌被修正了至少 5 分」这一条，避免空转刷命中
    if (self && self.hand.some((c) => Math.abs(keepObjectiveDelta(c, self, ctx)) >= 5)) {
        noteExperiment('keep_ctx_play')
    }
}

// ─────────────────────────────────────────────────────────────
// 抓将评分与响应期候选构造已下沉到 ai-respond-helpers.ts。
// 引擎判定（isSlashCard / isPeachCard / isDodgeCard / isRedCard / isEnemy / aliveEnemies /
// equippedCards / isDelayedTrickInJudgeZone / lowestValueCardsWithEquip）留在本文件，
// 由注入交给对方，注入后两边保持单向依赖。
// ─────────────────────────────────────────────────────────────
initAiRespondHelpers({
    aliveEnemies, equippedCards, isDelayedTrickInJudgeZone, isDodge: isDodgeCard,
    isEnemy, isPeach: isPeachCard, isRedCard, isSlash: isSlashCard, lowestValueCardsWithEquip,
})

initAiSkillOption({
    equipCardValue, equippedCards, isDodge: isDodgeCard, isEnemy, isPeach: isPeachCard, isRedCard, isSlash: isSlashCard,
    virtualSlashTargetIndices,
    noteSkillTrace: (trace) => { aiState.lastSkillTrace = trace },
})

initAiRespondBranches({
    aliveEnemies, myGenerals, equippedCards,
    isDodge: isDodgeCard, isEnemy, isPeach: isPeachCard, isSlash: isSlashCard, lowestValueCardsWithEquip,
    lowestValueCards, equipCardValue,
    lixunWillPrevent, xiaofanResponseCandidates, xiaofanResponseWorth,
    guanxingDrawValue, getRolloutDepth: () => aiState.rolloutDepth,
    isRedCard, isDelayedTrickInJudgeZone,
})


/** 处理当前 pending（调用方需保证该项属于该玩家） */
export function aiRespond(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const pending = state.pendingResponseQueue[0]
    if (!pending) return false
    const ctx = pendingCtx(pending)
    const targetIndex = pending.targetGeneralIndex
    const responder = state.generals[targetIndex]
    if (responder && state.players[playerId]?.faction === responder.faction) playerId = responder.playerId
    keepCtx = buildKeepContext(state, playerId, targetIndex)
    const payload: any = {}
    aiState.lastRespondTrace = null
    aiState.lastRespondSearch = null
    const traceCandidates: RespondTrace['candidates'] = []
    const traceMeta: Record<string, unknown> = {}
    let traceChosenKey: string | undefined

    switch (pending.type) {
        case ResponseType.DODGE:
        case ResponseType.AOE_DODGE: {
            respondDodgeOrAoe(state, playerId, pending, ctx, targetIndex, payload, traceCandidates, traceMeta)
            break
        }
        case ResponseType.ATTACK_DUEL:
        case ResponseType.AOE_ATTACK:
        case ResponseType.BARBARIANS_RESPONSE:
        case ResponseType.ARROWS_RESPONSE: {
            respondSlashOrAoe(state, playerId, pending, ctx, targetIndex, payload, traceCandidates, traceMeta)
            break
        }
        case ResponseType.PEACH_SAVE_ASK: {
            traceChosenKey = respondPeachSave(state, playerId, pending, ctx, targetIndex, payload, traceCandidates, traceMeta) ?? traceChosenKey
            break
        }
        case ResponseType.SKILL_ACTIVATE_CONFIRM: {
            respondSkillActivateConfirm(state, playerId, ctx, targetIndex, payload)
            // 观测：技能「能不能发」的询问点。pickSkillOption 只覆盖选项型技能，
            // 主动技发没发要在这里记；只写 trace，不参与决策。
            aiState.lastSkillTrace = {
                skillId: String(ctx.skillId ?? ''),
                options: ['confirm', 'decline'],
                chosen: String(payload.action ?? 'decline'),
                // 有 options 的询问在 respondSkillActivateConfirm 末尾交给 pickSkillOption 打分，
                // 只有不带 options 的才吃默认 decline。这一位用来区分两者。
                hasOptions: Array.isArray((ctx as { options?: unknown }).options)
                    && ((ctx as { options?: unknown[] }).options as unknown[]).length > 0,
            }
            break
        }
        default:
            traceChosenKey = respondSkillInteractions(state, playerId, pending, ctx, targetIndex, payload, traceCandidates, traceMeta) ?? traceChosenKey
            break
    }

    const dc = beginDecision(state, playerId, 'respond', {
        my_hp: state.generals[targetIndex]?.hp ?? 0,
    })
    const peachRolloutKey = maybeRolloutPeachSave(state, playerId, pending.type, payload)
    if (peachRolloutKey) traceChosenKey = peachRolloutKey
    const rolloutKey = maybeRolloutCardResponse(
        state, playerId, pending.type, targetIndex, payload)
    if (rolloutKey) traceChosenKey = rolloutKey
    // 搜索改写了响应选择时，把候选分同步成推演值。否则复盘看到的仍是规则分
    // （例如 dodge:decline 一直显示 88 vs 12，实际是 card=<推演> / decline=<推演>），
    // 复盘与失误分类只能靠 search.baseValue/altValue 交叉推算，容易看错。
    // 显式取一次并断言：maybeRolloutCardResponse 是外部写入，TS 仍把模块级 let 收窄成 null。
    const respondSearch = aiState.lastRespondSearch as RespondSearch | null
    if (respondSearch?.swapped
        && respondSearch.baseValue !== null && respondSearch.altValue !== null) {
        const pushed: Record<string, number> = {
            [respondSearch.baseKey]: respondSearch.baseValue,
            [respondSearch.chosenKey]: respondSearch.altValue,
        }
        for (const cand of traceCandidates) {
            const v = pushed[cand.key]
            if (v !== undefined) cand.score = Math.round(v)
        }
    }
    // 响应阶段的补丁层：把「这一步可以怎么响应」摊成候选，交给 veto/guard/priority 处理。
    // 只覆盖有明确备选的场景；其余 pending 的 payload 由上面各分支自行决定。
    applyRespondPatches(dc, pending.type, payload, state, targetIndex)
    // 分敌（闪朱儁）：展示期间只有展示过的牌能当【闪】打。
    // 各分支（倾国/龙胆/傲才/卫境/活墨…）自己决定交哪张牌，统一在这里按引擎同一条口径收口，
    // 否则候选层认为合法、结算层直接拒。
    // 「只能使用或打出手牌」只管手牌：八卦阵判定、傲才/嚣翻读牌堆、卫境/镇御/娴婉这类
    // 不带手牌的动作照常放行（作者口径 2026-12-04）。
    if (pending.type === ResponseType.DODGE || pending.type === ResponseType.AOE_DODGE) {
        const allowed = fendiDodgeLimit(state, targetIndex, (ctx as { attackCard?: { id?: string } }).attackCard?.id)
        if (allowed) {
            const handCardIllegal = typeof payload.cardId === 'string' && !allowed.includes(payload.cardId)
            const pairIllegal = Array.isArray(payload.cardIds)
                && !(payload.cardIds as string[]).every(id => allowed.includes(id))
            if (payload.action !== 'decline' && (handCardIllegal || pairIllegal)) {
                traceMeta.fendiIllegal = true
                delete payload.cardId
                delete payload.skillId
                delete payload.cardIds
                payload.action = 'decline'
            }
        }
    }
    // 黠慧（董白）：带“黠慧”标记的黑牌在持有者体力值减少前不能使用/打出。
    // 上面这些响应类型都要交一张手牌给结算层，分支自己挑错（酒自救、临时转化出口……）就会
    // 整条被拒；与上面的分敌收口同理，在出口处按引擎同一条口径再兜一次。
    const XIAHUI_RESPOND_TYPES = new Set<string>([
        ResponseType.DODGE, ResponseType.AOE_DODGE, ResponseType.NEGATE, ResponseType.NEGATE_CHANCE,
        ResponseType.ATTACK_DUEL, ResponseType.AOE_ATTACK, ResponseType.BARBARIANS_RESPONSE,
        ResponseType.ARROWS_RESPONSE, ResponseType.PEACH_SAVE, ResponseType.PEACH_SAVE_ASK,
        ResponseType.BORROW_SWORD_RESPONSE, ResponseType.JUDGE_INTERVENE,
        ResponseType.SKILL_TIAOXIN_RESPONSE, ResponseType.SKILL_LUANWU_RESPONSE,
    ])
    if (XIAHUI_RESPOND_TYPES.has(pending.type)) {
        const holder = state.generals[targetIndex]
        const lockedId = [payload.cardId, ...(Array.isArray(payload.cardIds) ? payload.cardIds : [])]
            .find((id): id is string => typeof id === 'string'
                && !!holder?.hand.some((c) => c.id === id && xiahuiLocksCard(holder, c)))
        if (lockedId) {
            delete payload.cardId
            delete payload.cardIds
            delete payload.skillId
            payload.action = 'decline'
        }
    }
    // 方案 A：强制窗不接受放弃。各分支默认值 / 保牌收口把负载压成 decline 时，
    // 在出口处换成引擎会接受的合法强制应答（引擎侧 handleRespondImpl 同样拒绝 decline）。
    if (pendingIsMandatory(ctx) && isDeclineResponseData(payload, pending.type)) {
        const forced = forcedRespondPayload(state, pending)
        if (forced) {
            for (const key of Object.keys(payload)) delete payload[key]
            Object.assign(payload, forced)
            traceMeta.forcedMandatory = true
        }
    }
    const respondKey = respondKeyOf(pending.type, payload)
    // 轨迹候选与实际响应共用同一份 payload。补丁或保牌策略改写最终选择后，
    // 选中项仍以出口值为准；未选中的明确 decline 也可独立重放。
    for (const candidate of traceCandidates) {
        if (candidate.act) continue
        if (candidate.key === respondKey) candidate.act = { payload: { ...payload } }
        else if (candidate.key.endsWith(':decline')) candidate.act = { payload: { action: 'decline' } }
    }
    endDecision(dc, 'respond', respondKey, [], {
        pendingType: pending.type,
        action: payload.action ?? null,
        hasCard: typeof payload.cardId === 'string',
    })
    // 技能交互类分支（选目标/交牌/选牌/排序等）只产出 payload，不写候选分。
    // 统一在这里落一条记录：即使没有备选，也要让统计看见「这一步做了什么」，
    // 否则约 45 个分支在自对弈里完全不可观测。noCandidates 用来区分
    // 「只有一个可行动作」与「压根没记录」。
    aiState.lastRespondTrace = {
        pendingType: pending.type,
        targetIndex,
        chosen: traceChosenKey ?? respondKey,
        candidates: traceCandidates,
        meta: traceCandidates.length > 0 ? traceMeta : { ...traceMeta, noCandidates: true },
        search: aiState.lastRespondSearch,
    }
    return finishRespond(state, playerId, payload)
}


/**
 * 响应决策的规则标签。除 cardId/skillId/action 外，还有只带排列或目标数组的 pending
 * （观星/恂恂/称象的 topCardIds、突袭的 targetIndices 等）：这些同样是“执行了技能”，
 * 不能落进 decline，否则筛选与 A/B 统计会把真实技能使用算成放弃。
 */
/** 推演内部不再继续前瞻，否则候选数按指数增长 */
/** 观测用：最近一段推演实际推进了多少个决策步（不参与决策） */
/** 观测用：最近一段搜索里局面克隆的耗时与次数（不参与决策） */
/** 观测用：对手响应节点实际展开过几次（推演内被静音，由调用方补记命中） */

/** 多世界采样取中位数；全部失败时返回 null */
function sampleMedian(
    run: (seed: number) => number | null,
    seedBase: number,
    samples = ROLLOUT_SAMPLES,
): number | null {
    return sampleMedianStats(run, seedBase, samples).median
}

/**
 * 采样中位数 + 它的标准误（`medianStandardError`，MAD 估计；样本 <4 时为 Infinity）。
 * 响应期显著性门槛（`respond_blend` 口径 2）要用两侧的标准误判断「中位数差是否只是采样噪声」，
 * 等于把写死的 12 叶分门槛换成随局面噪声浮动的门槛。
 */
function sampleMedianStats(
    run: (seed: number) => number | null,
    seedBase: number,
    samples = ROLLOUT_SAMPLES,
): { median: number | null; se: number } {
    const values: number[] = []
    for (let sample = 0; sample < samples; sample++) {
        const value = run((seedBase + sample * 0x85ebca6b) >>> 0)
        if (value !== null) values.push(value)
    }
    const sd = medianStandardError(values)
    return { median: medianOf(values), se: sd }
}

export function medianOf(samples: number[]): number | null {
    if (samples.length === 0) return null
    samples.sort((a, b) => a - b)
    const mid = samples.length >> 1
    return samples.length % 2 === 1
        ? samples[mid]
        : (samples[mid - 1] + samples[mid]) / 2
}

/** 推演里当作“值得搜索”的响应：闪与杀响应；桃/无懈各自在调用点单独处理 */
function isCardResponseType(type: string): boolean {
    return type === ResponseType.DODGE
        || type === ResponseType.AOE_DODGE
        || type === ResponseType.ATTACK_DUEL
        || type === ResponseType.AOE_ATTACK
        || type === ResponseType.BARBARIANS_RESPONSE
        || type === ResponseType.ARROWS_RESPONSE
}

const RESPOND_ROLLOUT_MARGIN = 12
/**
 * 反制门槛：把规则层「保留无懈」翻成「打出无懈」需要多挣的推演边际。
 * 规则门槛（NEGATE_THRESHOLD）已经表达「这锦囊值不值得一张无懈」；反制只是用一张无懈
 * 去换一次翻盘，低价值锦囊（补牌这类）被搜索噪声翻成打出是净亏损
 * （自对弈 seed 1009 #150 关羽：无懈价值 40 < 门槛 45，规则选保留，搜索边际 16 反制，
 * 等于用无懈换两张牌）。覆盖 pass 用更高边际，避免把成熟策略整条推翻。
 */
const PASS_OVERRIDE_MARGIN = 20
/** 关键响应（濒危/主帅/手牌见底、AOE 与无懈链）的固定深搜预算 */
const RESPOND_SEARCH_PLIES = 32
/**
 * 采样数按 `DECISION_NODE_CAP.simple` 反推：一次响应要各跑一遍「打出 / 放弃」，
 * 所以总步数 = plies × samples × 2。原来是写死的 96（6144 步，比 play 的复杂档
 * 上限 3840 还高），实测单次响应决策 20 秒以上；斗地主里一回合两三次响应就冻住界面
 * （seed 3056995277 族吴苋回合）。仍用固定节点数，不用墙钟裁剪，结论可复现。
 */
const RESPOND_SEARCH_SAMPLES = Math.max(8, Math.floor(DECISION_NODE_CAP.simple / (RESPOND_SEARCH_PLIES * 2)))

/**
 * 响应分支的「采样标准误显著性门槛」（实验开关 `respond_blend`，口径 2）。
 *
 * 口径 1（把规则先验差折进门槛：need = 12 + 先验差）在 100 种子 / 200 局成对 A/B 里
 * 判了 REJECT（48.0%，p = 0.62，见 `docs/design/ai-strength-roadmap.md` §9）。
 * 口径 2 回到噪声本身：响应期两侧各有 RESPOND_SEARCH_SAMPLES 个采样世界，
 * 用中位数标准误（`medianStandardError`，MAD 估计）代替写死的 12 叶分门槛——
 *   need = z · sqrt(se_当前² + se_对方²)，z = 1.645（单侧 95%，与 sequentialStop 同口径）
 * 噪声大（采样世界分歧大）时门槛自动抬高，噪声小（多数世界给出同一结论）时门槛自动降低；
 * 标准误不可用（样本不足 4 / 非有限数）时退回旧的 12 叶分。
 */
export const RESPOND_SIG_Z = 1.645

export function respondSignificanceNeed(seCurrent: number, seAlt: number): number {
    if (!Number.isFinite(seCurrent) || !Number.isFinite(seAlt)) return RESPOND_ROLLOUT_MARGIN
    return RESPOND_SIG_Z * Math.hypot(Math.max(0, seCurrent), Math.max(0, seAlt))
}

/**
 * 响应期前瞻：只在“这张闪/杀用掉还是留着”确实影响生存或资源结构时，
 * 对当前选择与放弃各采样若干世界，比较推演值后必要时改写 payload。
 * 返回最终应记入 trace 的候选 key（null 表示未干预）。
 */
function maybeRolloutCardResponse(
    state: GameState,
    playerId: string,
    pendingType: string,
    targetIndex: number,
    payload: Record<string, unknown>,
): string | null {
    if (aiState.rolloutDepth !== 0) return null
    const faction = state.players[playerId]?.faction
    if (!experimentOn(faction, 'respond_rollout', true)) return null
    if (!isCardResponseType(pendingType)) return null
    // 留闪/留杀是规则层已经做过的跨回合判断；两层推演看不到下一刀，
    // 只允许从「打出」改判为「放弃」，不反向推翻留牌决策。
    if (typeof payload.cardId !== 'string') return null
    const g = state.generals[targetIndex]
    if (!g?.alive) return null
    // 这一刀会打到濒死（含 1 血吃 1 点）时不允许改判为放弃：
    // 濒死要付出桃、走一轮求桃、甚至掉人，叶节点却按 12 分/点体力估价，
    // 「吃 1 伤留 1 闪」被算成净零、出闪反而算亏，于是持续选择硬吃
    // （seed 3000 四处改写全是 1 点伤害，其中一处是 1 血）。
    const rctx = state.pendingResponseQueue[0]?.context as PendingContext | undefined
    const incoming = typeof rctx?.damageAmount === 'number' && rctx.damageAmount > 0
        ? rctx.damageAmount : 1
    if (g.hp <= incoming) return null
    // 濒危、主帅、或手牌见底时才值得为一张响应牌做推演；
    // 手里有牌可换时，规则分已经足够稳定。
    const critical = g.hp <= 2 || isLordRole(g.seatRole) || g.hand.length <= 2
    if (!critical) return null
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
    const searchStarted = Date.now()
    const useBelief = experimentOn(faction, 'belief_respond')
    if (useBelief) noteExperiment('belief_respond')
    const cardStats = sampleMedianStats(
        (seed) => rolloutRespond(state, playerId, payload, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES, belief: useBelief }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const declineStats = sampleMedianStats(
        (seed) => rolloutRespond(state, playerId, { action: 'decline' }, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES, belief: useBelief }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const cardValue = cardStats.median
    const declineValue = declineStats.median
    if (cardValue === null || declineValue === null) return null
    let need = RESPOND_ROLLOUT_MARGIN
    if (experimentOn(faction, 'respond_blend', false)) {
        // 口径 2（采样标准误显著性门槛）：用两侧中位数的标准误代替写死的 12 叶分
        need = respondSignificanceNeed(cardStats.se, declineStats.se)
        noteExperiment('respond_blend')
    }
    const swapped = declineValue > cardValue + need
    aiState.lastRespondSearch = {
        window: 'respond',
        reps: 2,
        plies: RESPOND_SEARCH_PLIES,
        samples: RESPOND_SEARCH_SAMPLES,
        evaluated: RESPOND_SEARCH_SAMPLES * 2,
        elapsedMs: Date.now() - searchStarted,
        baseKey: `${pendingType}:card`,
        chosenKey: swapped ? `${pendingType}:decline` : `${pendingType}:card`,
        swapped,
        margin: Math.round(Math.abs(declineValue - cardValue)),
        need,
        baseValue: cardValue,
        altValue: declineValue,
    }
    if (swapped) {
        noteExperiment('respond_rollout')
        for (const key of Object.keys(payload)) delete payload[key]
        Object.assign(payload, { action: 'decline' })
        return `${pendingType}:decline`
    }
    return null
}

/**
 * 无懈「打出 / 保留」的搜索改判。
 * 只有另一条线明显更优才改判：两条线打平时维持规则层结论（±10000 的终局采样就是打平）。
 * 规则层已判「保留」时要多挣 PASS_OVERRIDE_MARGIN 才允许翻盘；已判「打出」时沿用原边际。
 */
export function decideNegateByValue(current: boolean, playValue: number, passValue: number, extra = 0): boolean {
    const margin = (current ? RESPOND_ROLLOUT_MARGIN : PASS_OVERRIDE_MARGIN) + extra
    return decideNegateByThreshold(current, playValue, passValue, margin)
}

/**
 * 按给定门槛判断要不要改判无懈：
 * 规则判「打出」→ 保留要赢过门槛才翻；规则判「保留」→ 打出要赢过门槛才翻。
 */
export function decideNegateByThreshold(current: boolean, playValue: number, passValue: number, margin: number): boolean {
    return current ? !(passValue > playValue + margin) : playValue > passValue + margin
}

/**
 * 【盟谟】（SP鲁肃）不能接着上一条【盟谟】再顶一次。
 *
 * 两边各有一名 SP鲁肃时，一方用盟谟把牌换过来，换完的牌堆又让另一方「换过来更值钱」；
 * 而引擎每次用完会清 `passedPlayerIds` 重开一问（这是无懈反制的正常口径），
 * 于是两边来回换、窗口永不了结：实测自对弈 4/4 局 8000 步打满、盟谟日志 12.7 万条。
 *
 * 判定只看窗口自己记的「上一次无懈是谁、用什么打的」（`lastNegateByIdx` / `lastNegateBySkill`），
 * 不看牌价——牌价在换完之后本来就会反过来。
 */
export function mengmoChainBlocked(state: GameState): boolean {
    const nw = state.negateWindow
    if (!nw || nw.lastNegateBySkill !== true || nw.lastNegateByIdx === undefined) return false
    return knowsSkill(state.generals[nw.lastNegateByIdx], 'lusu_sp_mengmo')
}

/**
 * 被乐（【乐不思蜀】）的代价是否值得留无懈：手牌超出上限越多、身上有武器/防具越该留。
 * 「手牌偏厚」对齐手牌上限（旧固定 hand>=5 会漏掉低上限武将刚超上限的局面）。
 */
export function overindulgenceReserveWorthy(
    general: GeneralInstance, handLimit: number, state?: GameState,
): boolean {
    const excess = Math.max(0, general.hand.length - handLimit)
    // 同裳共享：装备也可能在伙伴的装备区里
    const hasEquip = state
        ? !!(aiWeaponCard(state, general) || aiArmorCard(state, general))
        : (!!general.equip.weapon || !!general.equip.armor)
    return excess >= 2
        || (excess >= 1 && hasEquip)
        || general.hand.length >= handLimit + 1
}

/** 出牌阶段「留桃 / 吃桃」的推演预算：比响应期窄一档，这只是候选生成里的一次取舍 */
const PEACH_PLAY_PLIES = 24
const PEACH_PLAY_SAMPLES = Math.max(6, Math.floor(DECISION_NODE_CAP.simple / (PEACH_PLAY_PLIES * 2)))
/**
 * 出牌阶段「留桃 / 吃桃」的推演裁决：只在规则层判成两可时调用。
 *
 * 桃在出牌阶段只能对自己用，所以比较的是「现在吃掉」与「留着继续打」：
 * 前者用 `rolloutAction` 真正执行一张桃，后者走 `withSampledWorld` 的空动作基线
 * （同样推演 plies 步、同样采样世界），两边中位数差过 `PEACH_PLAY_MARGIN` 才改判。
 *
 * 返回 `null` 表示推演没给出结论（未开实验 / 已在推演内 / 采样失败），由调用方退回规则口径。
 */
export function deepEatPeach(
    state: GameState,
    playerId: string,
    selfIndex: number,
    cardId: string,
): boolean | null {
    if (aiState.rolloutDepth !== 0) return null
    const faction = state.players[playerId]?.faction
    if (!experimentOn(faction, 'peach_rollout')) return null
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
    const eatAction: PlayAction = { kind: 'card', cardId, targetIndices: [selfIndex] }
    const eatValue = sampleMedian(
        (seed) => rolloutAction(state, playerId, eatAction, knownIds, seed,
            { plies: PEACH_PLAY_PLIES }),
        seedBase,
        PEACH_PLAY_SAMPLES,
    )
    const holdValue = sampleMedian(
        (seed) => withSampledWorld(state, playerId, knownIds, seed, () => true,
            { plies: PEACH_PLAY_PLIES }),
        seedBase,
        PEACH_PLAY_SAMPLES,
    )
    if (eatValue === null || holdValue === null) return null
    if (eatValue > holdValue + PEACH_PLAY_MARGIN) {
        noteExperiment('peach_rollout')
        return true
    }
    if (holdValue > eatValue + PEACH_PLAY_MARGIN) return false
    return null
}

/**
 * 无懈窗口的前瞻：只在启发式分数贴近门槛时比较「打出 / 保留」，
 * 避免每次锦囊询问都付出采样成本。
 */
function maybeRolloutNegate(
    state: GameState,
    playerId: string,
    payload: { cardId?: string; generalIndex: number; ruleTop?: number },
    current: boolean,
    nearThreshold: boolean,
): boolean {
    if (aiState.rolloutDepth !== 0 || !nearThreshold || !payload.cardId) return current
    const faction = state.players[playerId]?.faction
    if (!experimentOn(faction, 'negate_rollout', true)) return current
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
    const searchStarted = Date.now()
    const useBelief = experimentOn(faction, 'belief_respond')
    if (useBelief) noteExperiment('belief_respond')
    const playStats = sampleMedianStats(
        (seed) => rolloutNegate(state, playerId, payload, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES, belief: useBelief }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const passStats = sampleMedianStats(
        (seed) => rolloutNegate(state, playerId, { generalIndex: payload.generalIndex }, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES, belief: useBelief }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const playValue = playStats.median
    const passValue = passStats.median
    if (playValue === null || passValue === null) return current
    // 改判必须是「另一条线明显更优」，不能把两条线打平当成「该保留」的证据：
    // 采样局常常在推演深度内直接分出胜负，两边中位数同为 ±10000，差值 0。
    // 旧写法在打平时恒为 false，规则层的「打出」会被系统性改判成「保留」
    // （seed=7001 step=219：队友被拆，两条线都是 10000，无懈被压掉）。
    const blendOn = experimentOn(faction, 'respond_blend', false)
    const floor = current ? RESPOND_ROLLOUT_MARGIN : PASS_OVERRIDE_MARGIN
    let need = floor
    if (blendOn) {
        // 口径 2（采样标准误显著性门槛）：规则判「打出」时用 sig 门槛代替 12；
        // 规则判「保留」时保留 PASS_OVERRIDE_MARGIN 这道保守下限，取两者较大。
        const sig = respondSignificanceNeed(playStats.se, passStats.se)
        need = current ? sig : Math.max(PASS_OVERRIDE_MARGIN, sig)
        noteExperiment('respond_blend')
    }
    const preferPlay = decideNegateByThreshold(current, playValue, passValue, need)
    aiState.lastRespondSearch = {
        window: 'negate',
        reps: 2,
        plies: RESPOND_SEARCH_PLIES,
        samples: RESPOND_SEARCH_SAMPLES,
        evaluated: RESPOND_SEARCH_SAMPLES * 2,
        elapsedMs: Date.now() - searchStarted,
        baseKey: current ? 'negate:play' : 'negate:pass',
        chosenKey: preferPlay ? 'negate:play' : 'negate:pass',
        swapped: preferPlay !== current,
        margin: Math.round(Math.abs(playValue - passValue)),
        ...(blendOn ? { need } : {}),
        // baseValue/altValue 要跟着 baseKey/chosenKey 走，否则复盘会把两条线的值读反
        baseValue: current ? playValue : passValue,
        altValue: current ? passValue : playValue,
        // 规则层的无懈取值：失误分类器靠它判断「搜索是否把一手好棋换差了」
        // （search-swap-missed）。这个字段声明了却一直没赋值，该失误类永远命中 0。
        ruleTop: payload.ruleTop,
        negateValue: payload.ruleTop,
    }
    if (preferPlay !== current) noteExperiment('negate_rollout')
    return preferPlay
}

/**
 * 濒死求桃的前瞻：比较「我现在出牌救」与「我放弃、交给后面的询问者」。
 * 规则层只用固定机会成本排序（120 - cost），看不到两张账：
 *   - 现在这张桃付出去，下一轮自己可能空手；
 *   - 我不救，后面的人可能救得起，也可能救不起。
 * 推演能把这两笔都走一遍（放弃后引擎会轮转到下一个 asker）。
 * 默认关闭：它会改变救人结论，必须先在成对 A/B 里证明胜率不降。
 */
function maybeRolloutPeachSave(
    state: GameState,
    playerId: string,
    pendingType: string,
    payload: Record<string, unknown>,
): string | null {
    if (aiState.rolloutDepth !== 0) return null
    if (pendingType !== ResponseType.PEACH_SAVE_ASK) return null
    const faction = state.players[playerId]?.faction
    if (!experimentOn(faction, 'peach_rollout')) return null
    const paying = typeof payload.cardId === 'string'
        || (Array.isArray(payload.cardIds) && payload.cardIds.length > 0)
        || (typeof payload.action === 'string' && payload.action !== 'decline')
    if (!paying) return null
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
    const searchStarted = Date.now()
    const useBelief = experimentOn(faction, 'belief_respond')
    if (useBelief) noteExperiment('belief_respond')
    const saveValue = sampleMedian(
        (seed) => rolloutRespond(state, playerId, payload, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES, belief: useBelief }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const passValue = sampleMedian(
        (seed) => rolloutRespond(state, playerId, { action: 'decline' }, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES, belief: useBelief }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    if (saveValue === null || passValue === null) return null
    const preferPass = passValue > saveValue + RESPOND_ROLLOUT_MARGIN
    aiState.lastRespondSearch = {
        window: 'respond',
        reps: 2,
        plies: RESPOND_SEARCH_PLIES,
        samples: RESPOND_SEARCH_SAMPLES,
        evaluated: RESPOND_SEARCH_SAMPLES * 2,
        elapsedMs: Date.now() - searchStarted,
        baseKey: `${pendingType}:save`,
        chosenKey: preferPass ? `${pendingType}:decline` : `${pendingType}:save`,
        swapped: preferPass,
        margin: Math.round(Math.abs(passValue - saveValue)),
        baseValue: saveValue,
        altValue: passValue,
    }
    if (!preferPass) return null
    noteExperiment('peach_rollout')
    for (const key of Object.keys(payload)) delete payload[key]
    payload.action = 'decline'
    return `${pendingType}:decline`
}

/**
 * 技能候选的推演动作：与 useSkill 的入参一一对应。
 * 没有 act 的候选会被 pickMacroReps 过滤掉——规则首选若是技能，搜索就看不见它，
 * 改写比较的分母（第二名）也随之失真（seed 3000 三处青囊被无中生有/拆/杀 盖掉）。
 */
export function skillAction(skillId: string, targetIndices: number[] = [], cardIds: string[] = [],
    extra?: Record<string, unknown>): PlayAction {
    return { kind: 'skill', skillId, targetIndices, cardIds, extra }
}

import { aiPlayOne, PlayTrace, SkillTrace, RespondTrace, RespondSearch, DraftTrace } from './local-ai-play'
export { aiPlayOne, takePlayTrace } from './local-ai-play'
export type { PlayTrace, SkillTrace, RespondTrace, RespondSearch, DiscardTrace, DraftTrace } from './local-ai-play'


/** 取走最近一次技能选项决策 */
export function takeSkillTrace(): SkillTrace | null {
    const trace = aiState.lastSkillTrace
    aiState.lastSkillTrace = null
    return trace
}

/** 取走最近一次关键响应决策（闪/桃/无懈/拼点/改判） */
export function takeRespondTrace(): RespondTrace | null {
    const trace = aiState.lastRespondTrace
    aiState.lastRespondTrace = null
    return trace
}

/** 取走最近一次弃牌阶段的决策（只记录真正弃牌的回合） */
export function takeDiscardTrace(): DiscardTrace | null {
    const trace = aiState.lastDiscardTrace
    aiState.lastDiscardTrace = null
    return trace
}

/** 记录一次选将/布阵决策（斗地主与 3v3 共用） */
export function setDraftTrace(trace: DraftTrace): void {
    aiState.draftTraces.push(trace)
}

/** 取走最近一轮的选将/布阵决策（一次可能补多个座位） */
export function takeDraftTraces(): DraftTrace[] {
    const traces = aiState.draftTraces
    aiState.draftTraces = []
    return traces
}



// ─────────────────────────────────────────────────────────────
// 前瞻推演的注入点：推演模块不反向持有本文件的模块级可变状态
// ─────────────────────────────────────────────────────────────

/** 推演期间的 trace 快照：把会影响真实对局记录的模块级状态整体摘下来 */
function snapshotAiTraces(): AiTraceSnapshot {
    return {
        play: aiState.lastPlayTrace,
        skill: aiState.lastSkillTrace,
        respond: aiState.lastRespondTrace,
        draft: aiState.draftTraces,
        collected: aiState.collectedPlayOptions,
    }
}

function resetAiTraces(): void {
    aiState.lastPlayTrace = null
    aiState.lastSkillTrace = null
    aiState.lastRespondTrace = null
    aiState.draftTraces = []
    aiState.collectedPlayOptions = null
}

function restoreAiTraces(snapshot: AiTraceSnapshot): void {
    aiState.lastPlayTrace = snapshot.play as PlayTrace | null
    aiState.lastSkillTrace = snapshot.skill as SkillTrace | null
    aiState.lastRespondTrace = snapshot.respond as RespondTrace | null
    aiState.draftTraces = snapshot.draft as DraftTrace[]
    aiState.collectedPlayOptions = snapshot.collected as CollectedPlayOption[] | null
}

function takeCollectedPlayOptions(): CollectedPlayOption[] {
    const all = aiState.collectedPlayOptions ?? []
    aiState.collectedPlayOptions = null
    return all
}

initAiMcts({
    isEnemy,
    equippedCards,
    equipCardValue,
    keepValue,
    pickDodge,
    aiAct,
    aiRespond,
    aiPlayOne,
    handleRespond,
    handleNegateRespond,
    handleUseCard,
    handleUseSkill,
    processAutoExecutePending,
    checkAndOpenNegateWindow,
    negateWindowTimeout,
    setRejectedActionsMuted,
    snapshotTraces: snapshotAiTraces,
    resetTraces: resetAiTraces,
    restoreTraces: restoreAiTraces,
    resetCollected: () => { aiState.collectedPlayOptions = null },
    takeCollected: takeCollectedPlayOptions,
    bumpRolloutDepth: () => { aiState.rolloutDepth++ },
    dropRolloutDepth: () => { aiState.rolloutDepth-- },
    bumpRolloutSteps: () => { aiState.rolloutSteps++ },
    addCloneMs: (ms: number) => { aiState.rolloutCloneMs += ms },
    bumpCloneCount: () => { aiState.rolloutCloneCount++ },
    bumpRespondBranch: () => { aiState.respondBranchCount++ },
})

export interface AiPlayOptionView {
    id: string
    key: string
    score: number
    gain: number
    risk: number
    strategic: number
    turnValue: number
}

const OPTION_LABELS: Record<string, string> = {
    slash: '使用【杀】',
    fire_slash: '使用【火杀】',
    thunder_slash: '使用【雷杀】',
    peach: '使用【桃】',
    wine: '使用【酒】',
    draw_two: '使用【无中生有】',
    dismantle: '使用【过河拆桥】',
    steal: '使用【顺手牵羊】',
    duel: '使用【决斗】',
    arrows: '使用【万箭齐发】',
    barbarians: '使用【南蛮入侵】',
    peach_garden: '使用【桃园结义】',
    harvest: '使用【五谷丰登】',
    diaohu_lishan: '使用【调虎离山】',
    yiyi_dailao: '使用【以逸待劳】',
    iron_chain: '使用【铁索连环】',
    iron_chain_recast: '重铸【铁索连环】',
    equip_weapon: '装备武器',
    equip_armor: '装备防具',
    equip_plus_horse: '装备+1马',
    equip_minus_horse: '装备-1马',
    equip_treasure: '装备宝物',
    huomo_peach: '使用【桃】（火攻后）',
}

/** 把选项 key 转成中文说明，写复盘日志用；key 形如 slash / skill:kurou / equip_weapon */
export function describeOption(key: string): string {
    const direct = OPTION_LABELS[key]
    if (direct) return direct
    const skillId = key.startsWith('skill:') ? key.slice(6) : key
    const skill = getSkillDefById(skillId)
    if (skill) return `发动技能【${skill.name}】`
    if (key.startsWith('equip:')) return `装备${key.slice(6)}`
    return key
}

/**
 * 一张手牌对应的出牌候选键（与 `offer` 用的键同一套命名）。
 *
 * 只服务示教样本：玩家是从手牌里直接选牌打出的，不知道规则 AI 的内部键名，
 * 日志里只有 `cardId / targetIndices`。转化（龙胆/武圣/活墨等）走技能通道，
 * 键名与技能名绑定，这里返回 null，不把转化算成这张牌本身的使用值。
 */
export function optionKeyOfCard(
    state: GameState,
    seat: number,
    card: Card,
    targetIndices: readonly number[],
): string | null {
    const active = state.generals[seat]
    const target = state.generals[targetIndices[0]]
    const targetIsAlly = !!active && !!target && target.faction === active.faction
    switch (card.name) {
        case BasicCardName.ATTACK:
        case BasicCardName.FIRE_SLASH:
        case BasicCardName.THUNDER_SLASH:
        case BasicCardName.ICE_SLASH:
        case BasicCardName.ASSASSINATE:
            return 'slash'
        case BasicCardName.DODGE:
            return null
        case BasicCardName.PEACH:
            return 'peach'
        case BasicCardName.WINE:
            return 'wine'
        case TrickCardName.DRAW_TWO:
            return 'draw_two'
        case TrickCardName.DISMANTLE:
            return targetIsAlly ? 'dismantle_ally' : 'dismantle'
        case TrickCardName.STEAL:
            return targetIsAlly ? 'steal_ally' : 'steal'
        case TrickCardName.DUEL:
            return 'duel'
        case TrickCardName.FIRE_ATTACK:
            return 'fire_attack'
        case TrickCardName.BARBARIANS:
            return 'barbarians'
        case TrickCardName.ARROWS:
            return 'arrows'
        case TrickCardName.PEACH_GARDEN:
            return 'peach_garden'
        case TrickCardName.HARVEST:
            return 'harvest'
        case TrickCardName.DIAOHU_LISHAN:
            return 'diaohu_lishan'
        case TrickCardName.YIYI_DAILAO:
            return 'yiyi_dailao'
        case TrickCardName.IRON_CHAIN:
            return 'iron_chain'
        case TrickCardName.NEGATE:
            return null
        default:
            break
    }
    if (card.category === CardCategory.EQUIPMENT && card.equipSlot) {
        if (card.equipSlot === EquipSlot.WEAPON) return 'equip_weapon'
        if (card.equipSlot === EquipSlot.ARMOR) return 'equip_armor'
        if (card.equipSlot === EquipSlot.PLUS_HORSE) return 'equip_plus_horse'
        if (card.equipSlot === EquipSlot.MINUS_HORSE) return 'equip_minus_horse'
        return 'equip_treasure'
    }
    return card.name
}

/** 枚举当前出牌阶段可执行的全部动作（与规则 AI 共用同一张决策表） */
export function listPlayOptions(state: GameState, playerId: string): AiPlayOptionView[] {
    aiState.collectedPlayOptions = null
    try {
        aiPlayOne(state, playerId, true)
    } catch (err) {
        console.warn('[local-ai] 枚举动作选项失败', err)
    }
    const all = (aiState.collectedPlayOptions as CollectedPlayOption[] | null) ?? []
    aiState.collectedPlayOptions = null
    const peersAt = (index: number) => all
        .filter((_, other) => other !== index)
        .map((peer) => ({ immediate: peer.score, plans: peer.plans }))
    return all.map((option, index) => ({
        id: `o${index + 1}`,
        key: option.key,
        score: Math.round(option.score),
        gain: Math.round(option.value.gain),
        risk: Math.round(option.value.risk),
        strategic: Math.round(option.value.strategic),
        turnValue: Math.round(turnValueOf(option.score, option.plans, peersAt(index))),
    }))
}

/** 执行 listPlayOptions 里的某个选项；返回是否真的推进了局面 */
export function runPlayOption(state: GameState, playerId: string, id: string): boolean {
    aiState.collectedPlayOptions = null
    try {
        aiPlayOne(state, playerId, true)
    } catch (err) {
        console.warn('[local-ai] 执行动作选项时枚举失败', err)
        return false
    }
    const all = (aiState.collectedPlayOptions as CollectedPlayOption[] | null) ?? []
    aiState.collectedPlayOptions = null
    const index = Number(id.replace(/^o/, '')) - 1
    const option = Number.isInteger(index) ? all[index] : undefined
    if (!option) return false
    try {
        return !!option.run()
    } catch (err) {
        console.warn('[local-ai] 执行动作选项抛出异常', err)
        return false
    }
}

function aiDiscard(state: GameState, playerId: string): boolean {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) return false
    if (state.turnPhase !== TurnPhase.DISCARD) return false
    const handLimit = getHandLimit(active, state.generals)
    const excess = (active.hand?.length ?? 0) - handLimit
    // 没超出上限也要把弃牌阶段走完，否则回合会停在这里
    if (excess <= 0) return handleDiscard(state, playerId, []) === undefined
    // 花色偏好（急救的红牌、倾国的黑牌等）计入保留价值；下回合视角再修正一层：
    // 行动顺序（我之后还有几个敌人）、距离（够不够得到人）、队友短板（残血无桃）
    const dctx = discardContext(state, playerId, state.activeGeneralIndex)
    // 留牌结构实验（keep_aggro）：双将/多回合模式里进攻密度比「手里攥着闪」更值钱，
    // 弃牌阶段把【杀】的相对保留价值抬高、【闪】压低一档。默认关闭，靠补丁开关做 A/B。
    const keepAggro = experimentOn(state.players[playerId]?.faction, 'keep_aggro', false)
    const scored = (c: Card) => discardKeepScore(c, active, dctx, keepAggro)
    // 弃牌阶段的补丁层：每张手牌是一个候选，分数沿用保留价值（越低越先弃）。
    // 补丁可以按牌名 veto 某类牌（例如「保留全部【闪】」），或用 priority 改写价值。
    const dc = beginDecision(state, playerId, 'discard')
    const usePatch = dc ? hasHookRules(dc, 'discard') : false
    const ordered = [...active.hand]
        .filter((c) => !xiahuiLocksCard(active, c) && !jileiLocksCard(active, c))
        .sort((a, b) => scored(a) - scored(b))
    const picked = usePatch && dc
        ? pickDiscardWithPatch(dc, ordered, excess, scored)
        : ordered.slice(0, excess)
    const ids = picked.map((c) => c.id)
    // 开关必须自报命中：否则 rules 为空 + 无命中会被 `_audit` 判成「空补丁基线」，
    // 真实生效的实验反被读成「没改过」。只在这一档真的改变了弃牌选择时才计数。
    if (keepAggro && excess > 0) {
        const plain = [...active.hand]
            .sort((a, b) => (keepValue(a) + suitAffinity(active, a) + discardContextDelta(a, dctx))
                - (keepValue(b) + suitAffinity(active, b) + discardContextDelta(b, dctx)))
            .slice(0, excess)
        if (plain.some((c) => !ids.includes(c.id))) noteExperiment('keep_aggro')
    }
    if (aiState.rolloutDepth === 0) {
        aiState.lastDiscardTrace = {
            excess,
            handBefore: active.hand.length,
            handLimit,
            candidates: ordered.map((card) => ({
                id: card.id,
                name: card.name,
                keep: Math.round(scored(card)),
                chosen: ids.includes(card.id),
            })),
        }
    }
    endDecision(dc, 'discard', 'discard', [], {
        excess,
        handBefore: active.hand.length,
        handLimit,
    })
    const res = handleDiscard(state, playerId, ids)
    return res === undefined
}

/**
 * 按补丁调整后的保留价值选要弃的牌。
 *
 * 候选分直接沿用 keepValue（越高越想留），选分最低的若干张弃掉，
 * 与未启用补丁时的 `sort(scored) .slice(0, excess)` 完全等价。
 * 补丁加分 = 更想保留；补丁否决 = 这张牌退出弃牌池（不足时按原顺序补齐）。
 */
function pickDiscardWithPatch(
    dc: NonNullable<ReturnType<typeof beginDecision>>,
    pool: Card[],
    excess: number,
    scored: (c: Card) => number,
): Card[] {
    const choices: Choice[] = pool.map((c) => ({ ruleId: c.id, score: scored(c) }))
    const patched = applyChoicePatches(dc, 'discard', choices)
    const byId = new Map(patched.map((choice) => [choice.ruleId, choice.score]))
    const allowed = new Set(byId.keys())
    // 稳定排序：先按调整后的价值，再把被 veto 的排到最后（弃牌数不够时才用到）
    const ordered = [...pool]
        .map((card, order) => ({ card, order }))
        .sort((a, b) => {
            const av = allowed.has(a.card.id) ? 0 : 1
            const bv = allowed.has(b.card.id) ? 0 : 1
            if (av !== bv) return av - bv
            const byScore = (byId.get(a.card.id) ?? scored(a.card)) - (byId.get(b.card.id) ?? scored(b.card))
            return byScore !== 0 ? byScore : a.order - b.order
        })
    return ordered.slice(0, excess).map((entry) => entry.card)
}

/** 选将/部署阶段的 AI 行为 */
/**
 * 探针专用：把某一条宏线整体提前。
 *
 * 语义很窄，只为 `probe:turn-dp` 服务：排序完成后，如果存在属于该宏线的可行动作，
 * 就把其中排位最高的一条提到第一位；找不到就不干预。默认 `null`，正常对局与竞技场的
 * 决策路径完全不受影响（不设置时这一行是死代码）。
 *
 * 走这条钩子而不是「取候选表再自己落子」，是因为候选里的 `plans` 带宏线标注，
 * 技能动作也有，不必再维护一张手写的牌名→宏线映射；而且回合由真实 `aiPlayOne` 推进，
 * 不会因为在外面重放动作而与线上行为分叉。
 */
let playPlanBias: PlanKind | null = null

export function setPlayPlanBias(kind: PlanKind | null): void {
    playPlanBias = kind
}

export function getPlayPlanBias(): PlanKind | null {
    return playPlanBias
}

/** 带选项的技能提示：按收益挑选选项 action */
export function aiAct(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false
    // 斗地主两名农民各有独立 playerId：调用方按阵营委托时，落到真正要行动/响应的座位上
    const pendingOwner = state.pendingResponseQueue[0]
        ? state.generals[state.pendingResponseQueue[0].targetGeneralIndex]
        : undefined
    if (pendingOwner && pendingOwner.faction === aiFaction) {
        playerId = pendingOwner.playerId
    } else {
        const activeGen = getActiveGeneral(state)
        if (activeGen && activeGen.faction === aiFaction) playerId = activeGen.playerId
    }
    aiState.lastRespondTrace = null
    aiState.lastRespondSearch = null
    // 观测字段：每次行动前清空，避免上一次出牌的目标评分残留到本次
    aiState.lastTargetScores = null

    if (aiDraft(state, playerId)) return true

    if (state.phase !== GamePhase.PLAYING) return false

    // 弃牌/代价支付都按“谁在行动”评估牌值；不在己方回合时退到己方第一名存活武将
    const acting = state.generals[state.activeGeneralIndex]
    const keepIndex = acting && acting.faction === aiFaction
        ? state.activeGeneralIndex
        : state.generals.findIndex((g) => g.alive && g.faction === aiFaction)
    keepCtx = buildKeepContext(state, playerId, keepIndex >= 0 ? keepIndex : undefined)

    if (state.roundState.waitingForYield) {
        if (aiFaction === Faction.COOL) {
            return handleYieldChoice(state, playerId, false) === undefined
        }
        return false
    }

    if (state.negateWindow) {
        const nw = state.negateWindow
        if (nw.passedPlayerIds?.includes(playerId)) return false
        const ownIndex = state.generals.findIndex((g) => g.alive && controlsGeneral(state, playerId, g))
        const negateTeam = negateOptions(state, playerId)
        const negateOwner = negateTeam[0]
        // 穷途（闪张郃）：群势力、本回合未发动时可不打实体牌，视为使用【无懈可击】
        const qiongtuIndex = state.generals.findIndex((g) => controlsGeneral(state, playerId, g) && g.alive
            && knowsSkill(g, 'zhanghe_shan_qiongtu')
            && skillKingdomAllowed(g, 'zhanghe_shan_qiongtu')
            && g.qiongtuTurn !== state.turnSerial)
        // 承启（族钟繇）：两张手牌当【无懈可击】，是实体无懈 / 穷途之后的替代响应
        const chengqiIndex = state.generals.findIndex((g) => controlsGeneral(state, playerId, g) && g.alive
            && knowsSkill(g, 'zhongyao_zu_chengqi') && canUseChengqiAsNegate(g))
        // 论世（SP郭嘉）：黑红手牌数相等时，一张手牌当不可响应无懈
        const lunshiIndex = state.generals.findIndex((g) => controlsGeneral(state, playerId, g) && g.alive
            && knowsSkill(g, 'guojia_sp_lunshi') && canUseGuojiaSpLunshiAsNegate(state, g))
        // 盟谟（SP鲁肃）：无懈窗口里弃至等量、视为无懈并交换手牌、装备区与判定区。
        // 它不白给——换来的牌可能更差，所以这里按牌价算净差，只选「换过来更值钱」的对象。
        // 不能接着上一条【盟谟】再报一次（原因见 mengmoChainBlocked）。
        const mengmoIndex = state.generals.findIndex((g) => controlsGeneral(state, playerId, g) && g.alive
            && knowsSkill(g, 'lusu_sp_mengmo') && !mengmoChainBlocked(state))
        // 反侧（昌豨）：当前前半句排列下条件满足时，可用装备区/判定区一张牌当【无懈可击】
        const fanceIndex = state.generals.findIndex((g) => controlsGeneral(state, playerId, g) && g.alive
            && knowsSkill(g, 'changxi_fance') && canUseFanceAsNegate(state, g))
        const mengmoPick = mengmoIndex >= 0 ? bestMengmoPartner(state, mengmoIndex) : undefined
        const target = state.generals[nw.trickTargetIndex]
        const trickUser = state.generals[nw.trickUserIndex]
        const ownTrick = !!trickUser && trickUser.faction === aiFaction
        const allyTarget = !!target && !!aiFaction && target.faction === aiFaction
        const name = nw.trickCardName
        // 无懈按威胁分级，而不是"有锦囊就无懈"
        // 高：己方被判定的乐/兵粮、拆顺己方判定区与关键装备、会致死的一击
        const allyHand = target?.hand ?? []
        const lethalOnAlly = allyTarget && (
            (name === TrickCardName.ARROWS && target!.hp <= 1 && !allyHand.some(isDodgeCard)) ||
            (name === TrickCardName.BARBARIANS && target!.hp <= 1 && !allyHand.some(isSlashCard)) ||
            (name === TrickCardName.DUEL && target!.hp <= 1 && !allyHand.some(isSlashCard)) ||
            (name === TrickCardName.FIRE_ATTACK && target!.hp <= 1)
        )
        const enemyTrick = !!trickUser && trickUser.faction !== aiFaction
        const myNegates = negateTeam.reduce((sum, option) => sum + option.cards.length, 0)
        const commanderLow = myGenerals(state, playerId).some(
            ({ g }) => isLordRole(g.seatRole) && g.alive && g.hp <= 2)
        // 无懈窗口的「反制方向」必须按**打出前**的状态判定：handleNegateRespond 会把
        // isCurrentlyNegated 翻一次，writeNegateTrace 在其后才记录，所以 trace 里现成的
        // isCurrentlyNegated 是打完后的值，不能拿来判方向。
        const negatedBefore = !!nw.isCurrentlyNegated
        const counterDirection = negateCounterDirection(ownTrick, negatedBefore)
        // 分级响应：保护关键控制 > 挡致死一击 > 保关键牌 > 保主帅 > 抢节奏。
        // 己方使用的锦囊不主动无懈，只有被敌方无懈后才反制。
        // 分级口径的输入先各自命名：P5 的后验口径要用同一组事实，两套口径不能各写一遍条件
        const allyKeyDelayedFlag = !!allyTarget &&
            (name === TrickCardName.OVERINDULGENCE || name === TrickCardName.SUPPLY_SHORTAGE)
        // 拆/顺只掉一张牌，无懈是保命资源：只有可能掉到关键牌（延时、牌见底、
        // 装备成堆、本人已经残血）才值得拦
        const allyLosingKeyCardFlag = !!allyTarget &&
            (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL) &&
            (target!.judgeZone.some(isDelayedTrickInJudgeZone) || target!.hand.length <= 2 ||
                equippedCards(target!).length >= 2 || target!.hp <= 2)
        // 帷幕贾诩的防具 / +1 马不会被后续黑色锦囊干扰，能长期兜底；
        // 被拆顺时用无懈保住它比普通单张装备更值钱，被集火时再加一档。
        const weimuEquipFlag = !!allyTarget && !ownTrick && !negatedBefore && enemyTrick
            && (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL)
            && !!target && (knowsSkill(target, 'jiaxu_weimu')
                || knowsSkill(target, 'jiaxu_jie_weimu')
                || knowsSkill(target, 'jiaxu_sp_weimu'))
            && !!(target.equip.armor || target.equip.plus_horse)
        const weimuEquipBonus = weimuEquipFlag
            ? (focusMargin(state, nw.trickTargetIndex) > 0 ? 12 : 6)
            : 0
        const mediumOnAllyFlag = !!allyTarget &&
            (name === TrickCardName.DUEL || name === TrickCardName.FIRE_ATTACK) &&
            (target!.hp <= 2 || isLordRole(target!.seatRole))
        const enemyLowHandDrawFlag = !ownTrick && !allyTarget && name === TrickCardName.DRAW_TWO &&
            enemyTrick && (trickUser?.hand.length ?? 9) <= 1
        const enemyGreedyValueFlag = !ownTrick && !allyTarget && name === TrickCardName.DRAW_TWO && enemyTrick
        const aoeNonLethalFlag = !!allyTarget &&
            (name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS)
        const negateRuleValue = negateScore({
            ownTrick,
            allyTarget,
            isCurrentlyNegated: negatedBefore,
            allyKeyDelayed: allyKeyDelayedFlag,
            lethalOnAlly: !!lethalOnAlly,
            allyLosingKeyCard: allyLosingKeyCardFlag || weimuEquipFlag,
            mediumOnAlly: mediumOnAllyFlag,
            enemyLowHandDraw: enemyLowHandDrawFlag,
            enemyGreedyValue: enemyGreedyValueFlag,
            aoeNonLethal: aoeNonLethalFlag,
            myNegates,
            savingNegate: commanderLow || myNegates <= 1,
        })
        // P5 模型层（experiment `negate_posterior`）：把「分级常数」换成
        // 「落地概率 × 后果价值」。反制（锦囊已被无懈掉）仍走规则口径——那里比的是方向，不是概率。
        const negateImpact = trickImpactValue({
            lethalOnAlly: !!lethalOnAlly,
            allyKeyDelayed: allyKeyDelayedFlag,
            allyLosingKeyCard: allyLosingKeyCardFlag || weimuEquipFlag,
            mediumOnAlly: mediumOnAllyFlag,
            enemyLowHandDraw: enemyLowHandDrawFlag,
            enemyGreedyValue: enemyGreedyValueFlag,
            aoeNonLethal: aoeNonLethalFlag,
        })
        const negateRawValue = (experimentOn(aiFaction, 'negate_posterior', false)
            && !ownTrick && negateImpact > 0
            ? negatePosteriorScore(
                trickLandChance(state, playerId, name, nw.trickTargetIndex),
                negateImpact,
                myNegates,
                commanderLow || myNegates <= 1,
            )
            : negateRuleValue) + weimuEquipBonus
        // 敌方手里明有【乐不思蜀】且己方有【桃】时，无懈留给大概率会乐前置位队友的乐：
        // 当前致死单点锦囊让目标濒死可以用桃救（目标即使就是前置位队友也一样），而被乐跳过出牌会损失整回合与超出手牌上限的牌。
        const reserveNegateForOverindulgence = (() => {
            if (ownTrick || negatedBefore || !enemyTrick || !lethalOnAlly || myNegates > 1) return false
            if (name !== TrickCardName.DUEL && name !== TrickCardName.FIRE_ATTACK) return false
            if (teamView(state, playerId).peaches <= 0) return false
            const actorKnown = guessHand(state, playerId, nw.trickUserIndex).known
            if (!actorKnown.some((c) => c.name === TrickCardName.OVERINDULGENCE)) return false
            const n = state.generals.length
            let frontIndex = -1
            for (let step = 1; step < n; step++) {
                const idx = (nw.trickUserIndex + step) % n
                const g = state.generals[idx]
                if (!g?.alive || g.faction !== aiFaction) continue
                frontIndex = idx
                break
            }
            if (frontIndex < 0) return false
            const front = state.generals[frontIndex]
            return overindulgenceReserveWorthy(front, getHandLimit(front, state.generals), state)
        })()
        // 目标自己手里是【无懈+桃】时，用他自己的无懈挡拆/顺会把他的手牌压到只剩【桃】；
        // 敌方若反无懈（明牌无懈 p=1），拆/顺必然命中桃。放行时敌方随机选 n 张中的 1 张，
        // 桃被拿走的概率只有 1/n，而打出后是 p/(n-1)——p > (n-1)/n 时才值得放行。
        const counterNegatePeachChance = (() => {
            if (ownTrick || negatedBefore || !enemyTrick || !allyTarget || !trickUser || !target?.alive) return null
            if (name !== TrickCardName.STEAL && name !== TrickCardName.DISMANTLE) return null
            if (negateOwner?.index !== nw.trickTargetIndex) return null
            const n = target.hand.length
            if (n < 2 || !target.hand.some(isPeachCard)) return null
            if (stealSlotOf(state, trickUser.playerId, target)) return null
            const chance = guessHand(state, playerId, nw.trickUserIndex).atLeastOneKey('negate')
            return chance > (n - 1) / n ? chance : null
        })()
        const avoidCounterNegateOnPeach = counterNegatePeachChance !== null
        const negateValue = reserveNegateForOverindulgence || avoidCounterNegateOnPeach ? 0 : negateRawValue
        const dc = beginDecision(state, playerId, 'negate', { under_threat: commanderLow })
        const negateThreshold = thresholdFor(dc, 'NEGATE_THRESHOLD', NEGATE_THRESHOLD)
        // 与 PASS_SCORE 同一口径：门槛真的改变了「用不用无懈」才算生效。
        // 只记录读阈值会把「该不该救」的分歧算进来，A/B 的生效次数就没有意义。
        if (dc && negateOwner && negateThreshold !== NEGATE_THRESHOLD
            && (negateValue >= NEGATE_THRESHOLD) !== (negateValue >= negateThreshold)) {
            noteThresholdDecision('NEGATE_THRESHOLD')
        }
        // 团队里最便宜的那张无懈，而不是询问顺序里的第一张
        const negateCard = negateOwner
            ? [...negateOwner.cards].sort((a, b) => keepValue(a) - keepValue(b))[0]
            : undefined
        // 龙魂（神赵云）：双♠当【无懈可击】时顺手弃当前回合角色一张牌。
        // 仅在当前回合角色是敌人且还有牌可弃、第二张♠代价可接受时改走双牌。
        const negateSpades = negateOwner
            ? negateOwner.cards.filter((c) => c.suit === CardSuit.SPADE)
                .sort((a, b) => keepValue(a) - keepValue(b))
            : []
        const negateActive = state.generals[state.activeGeneralIndex]
        const negateActiveHasCard = !!negateActive?.alive
            && (negateActive.hand.length > 0 || Object.values(negateActive.equip).some(Boolean))
        const useNegatePair = !!(negateOwner && negateCard && negateSpades.length >= 2
            && negateCard.suit === CardSuit.SPADE && negateCard.name !== TrickCardName.NEGATE
            && knowsSkill(negateOwner.g, 'zhaoyun_shen_longhun')
            && negateActive && negateActive !== negateOwner.g && negateActiveHasCard
            && isEnemy(state, negateActive, playerId)
            && (keepValue(negateSpades[1]) <= 55 || negateValue >= negateThreshold + 20))
        const negatePair = useNegatePair ? negateSpades.slice(0, 2) : undefined
        const shouldNegate = negateOwner && negateCard
            ? maybeRolloutNegate(
                state, playerId,
                { cardId: negateCard.id, generalIndex: negateOwner.index, ruleTop: negateValue },
                negateValue >= negateThreshold,
                Math.abs(negateValue - negateThreshold) <= 12,
            )
            : false
        // 前瞻为什么没跑：区分「队伍根本没有无懈」「有牌但离门槛太远」两种，
        // 否则 negate 窗口的 searches=0 无法解释（seed 3000 一整局 111 次询问、0 次搜索）。
        const negateSearchSkipped = !negateOwner || !negateCard
            ? 'no-card'
            : Math.abs(negateValue - negateThreshold) > 12
                ? 'far-from-threshold'
                : null
        const writeNegateTrace = (chosen: 'play' | 'pass') => {
            aiState.lastRespondTrace = {
                pendingType: 'negate',
                targetIndex: nw.trickTargetIndex,
                chosen: `negate:${chosen}`,
                candidates: [
                    { key: 'negate:play', score: negateValue, note: negateOwner ? `可支付者@${negateOwner.index}` : '无无懈' },
                    { key: 'negate:pass', score: negateThreshold, note: '保留无懈' },
                ],
                meta: {
                    trick: name,
                    trickUser: nw.trickUserIndex,
                    targetIndex: nw.trickTargetIndex,
                    ownTrick,
                    allyTarget,
                    /** 打出前锦囊是否已被抵消；反制方向由这一位推出 */
                    negatedBefore,
                    counterDirection,
                    negateValue,
                    negateRawValue,
                    reservedForOverindulgence: reserveNegateForOverindulgence,
                    avoidCounterNegateOnPeach,
                    counterNegatePeachChance,
                    threshold: negateThreshold,
                    /** 与门槛的距离；≤12 才会进入前瞻 */
                    thresholdGap: Math.abs(negateValue - negateThreshold),
                    /** 前瞻未跑的原因；null 表示真跑了（或本该跑） */
                    searchSkipped: negateSearchSkipped,
                    teamNegates: myNegates,
                    owner: negateOwner?.index ?? null,
                    card: negateCard?.id ?? null,
                    savingNegate: commanderLow || myNegates <= 1,
                },
                search: aiState.lastRespondSearch,
            }
        }
        if (negateOwner && shouldNegate && negateCard) {
            const negateResult = handleNegateRespond(state, playerId, negatePair
                ? { cardIds: negatePair.map((c) => c.id), generalIndex: negateOwner.index }
                : { cardId: negateCard.id, generalIndex: negateOwner.index })
            if (!negateResult || !('error' in negateResult)) {
                endDecision(dc, 'negate', 'negate:play', [], {
                    negateValue, threshold: negateThreshold, trick: name,
                })
                writeNegateTrace('play')
                return true
            }
        }
        // 没有实体无懈时，穷途作为替代响应
        if (qiongtuIndex >= 0 && negateValue >= negateThreshold) {
            const qiongtuResult = handleNegateRespond(state, playerId, {
                generalIndex: qiongtuIndex,
                skillId: 'zhanghe_shan_qiongtu',
            })
            if (!qiongtuResult || !('error' in qiongtuResult)) {
                endDecision(dc, 'negate', 'negate:play', [], {
                    negateValue, threshold: negateThreshold, trick: name,
                })
                writeNegateTrace('play')
                return true
            }
        }
        // 论世（SP郭嘉）：不可响应的虚拟无懈，付一张最便宜的手牌
        if (lunshiIndex >= 0 && negateValue >= negateThreshold) {
            const lsGeneral = state.generals[lunshiIndex]
            const lsCard = [...lsGeneral.hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (lsCard) {
                const lunshiResult = handleNegateRespond(state, playerId, {
                    generalIndex: lunshiIndex,
                    skillId: 'guojia_sp_lunshi',
                    cardId: lsCard.id,
                })
                if (!lunshiResult || !('error' in lunshiResult)) {
                    endDecision(dc, 'negate', 'negate:play', [], {
                        negateValue, threshold: negateThreshold, trick: name,
                    })
                    writeNegateTrace('play')
                    return true
                }
            }
        }
        // 反侧（昌豨）：用场上一张牌当【无懈可击】（优先判定区的延时锦囊，其次低价值装备）
        if (fanceIndex >= 0 && negateValue >= negateThreshold) {
            const fg = state.generals[fanceIndex]
            const fieldCard = fg.judgeZone[0]
                ?? Object.values(fg.equip ?? {}).find(c => !!c) as typeof fg.hand[number] | undefined
            if (fieldCard) {
                const fanceResult = handleNegateRespond(state, playerId, {
                    generalIndex: fanceIndex,
                    skillId: 'changxi_fance',
                    cardId: fieldCard.id,
                } as any)
                if (!fanceResult || !('error' in fanceResult)) {
                    endDecision(dc, 'negate', 'negate:play', [], {
                        negateValue, threshold: negateThreshold, trick: name,
                    })
                    writeNegateTrace('play')
                    return true
                }
            }
        }
        // 盟谟（SP鲁肃）：不花无懈牌，代价是弃至目标等量并把手牌、装备区与判定区跟其换一遍。
        // 只换敌方（队友间换牌不增团队收益），按牌值挑选要弃的低价值手牌。
        if (mengmoIndex >= 0 && mengmoPick && negateValue >= negateThreshold) {
            const mengmoGeneral = state.generals[mengmoIndex]
            const mengmoTarget = state.generals[mengmoPick.index]
            const mengmoCardIds = pickMengmoDiscardIds(
                mengmoGeneral, mengmoGeneral.hand.length - mengmoTarget.hand.length)
            const mengmoResult = handleNegateRespond(state, playerId, {
                generalIndex: mengmoIndex,
                skillId: 'lusu_sp_mengmo',
                targetIndex: mengmoPick.index,
                cardIds: mengmoCardIds,
            })
            if (!mengmoResult || !('error' in mengmoResult)) {
                endDecision(dc, 'negate', 'negate:play', [], {
                    negateValue, threshold: negateThreshold, trick: name,
                })
                writeNegateTrace('play')
                return true
            }
        }
        // 没有实体无懈 / 穷途时，承启作为替代响应（代价是两张手牌，所以排在穷途之后）
        if (chengqiIndex >= 0 && negateValue >= negateThreshold) {
            const chengqiResult = handleNegateRespond(state, playerId, {
                generalIndex: chengqiIndex,
                skillId: 'zhongyao_zu_chengqi',
            })
            if (!chengqiResult || !('error' in chengqiResult)) {
                endDecision(dc, 'negate', 'negate:play', [], {
                    negateValue, threshold: negateThreshold, trick: name,
                })
                writeNegateTrace('play')
                return true
            }
        }
        endDecision(dc, 'negate', 'negate:pass', [], {
            negateValue, threshold: negateThreshold, trick: name,
        })
        const passResult = handleNegateRespond(state, playerId, { generalIndex: Math.max(ownIndex, 0) })
        if (passResult && 'error' in passResult) negateWindowTimeout(state)
        writeNegateTrace('pass')
        return true
    }

    if (state.pendingResponseQueue.length > 0) {
        if (!aiOwnsPending(state, playerId)) return false
        return aiRespond(state, playerId)
    }

    // 血战到底：没有统率行动单元；等待选角时由本方 AI 选一名未行动角色，选完再出牌
    if (state.mode === GameMode.BLOODY_BATTLE) {
        if (state.bloodyBattle?.waitingActorSide) {
            if (aiChooseBloodyActor(state, playerId)) return true
            return false
        }
    } else if (!isSpireVariant(state.variant)
        && state.mode !== GameMode.DOUDIZHU && state.mode !== GameMode.HUANLE_SHUANG
        && state.mode !== GameMode.FOUR_VS_FOUR
        && aiChooseUnit(state, playerId)) return true

    if (aiPlayOne(state, playerId)) return true
    if (aiDiscard(state, playerId)) return true

    const active = getActiveGeneral(state)
    if (active?.playerId === playerId && state.turnPhase === TurnPhase.ACTION) {
        return handleEndTurn(state, playerId) === undefined
    }
    return false
}













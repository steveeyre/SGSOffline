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
    ResponseType,
    SeatRole,
    SkillType,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { getActiveGeneral, checkGameOver, getAttackRange, getHandLimit } from './game-state'
import { getGeneralById, getSkillDefById, skillBaseId, skillMatches } from './generals'
import { canPlayAsNegate, canUseChengqiAsNegate, isBlackCard, isDodgeCard, isPeachCard, isRedCard, isSlashCard } from './card-utils'
import { cardNameLength } from './card-name-length'
import { targetedThisTurn } from './game-actions/target-registry'
import { canResetChainTarget, slashIgnoresQuota, wineUsableThisTurn } from './game-actions/base'
import { fenjianDuelCard } from './game-actions/xiahourong-skills'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import {
    checkAndOpenNegateWindow, countTuishiFailures, handleNegateRespond, handleRespond, handleUseCard, handleUseSkill,
    kingdomOf, lukaiXuanzhuUsable,
    negateWindowTimeout, processAutoExecutePending, setRejectedActionsMuted, virtualSlashTargetIndices,
    xiaofanCardUsable, xiaofanCategoryCount, xiaofanResponseCandidates,
    currentPhaseKey,
    pingjianVisitorSkills,
} from './game-actions'
import { AI_PLAYER_ID, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { getRandomCursor, randomInt, setRandomCursor } from './rng'
import { hasRole, rolesOf, synergyWeight } from './general-meta'
import { bestDeployment, pickValue, positionScore, rankDeployments } from './position-score'
import { expectedSlashes } from './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateCounterDirection, negateScore, presetPriority, targetScore, enemyRankScore,
    reachableFocus, viableActions,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import { OBJECTIVE_TARGET_BONUS, detectObjective, objectiveFocusIndex, type ObjectivePlan } from './ai-objective'
import { decideUnregisteredSkill } from './ai-skill'
import { threatLevel } from './ai-taunt'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire, lossBenefit, suitAffinity } from './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import { chainSplashValue, dodgeHoldValue, delayedSuccessChance, evaluateAoe, aoeImmune, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, slashNature, teamView } from './ai-forecast'
import { damageAppetite, damageSeverity } from './ai-damage'
import { planGuanxing } from './ai-guanxing'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta, situationalKeepDelta } from './ai-keep'
import { macroBudget, macroScore, macroSearchPlan, pickMacroReps, sequentialStop, macroOf, MACRO_MARGIN, MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, expectimaxBudget, opponentWeights, combineBranches, responseBeliefKind, ismctsBudget, DECISION_NODE_CAP, decisionClassOf, type MacroRepFunnel, type OpponentModel } from './ai-pimc'
import { ismcts, type IsmctsResult } from './ai-ismcts'
import { leafScore, valueOf } from './ai-value'
import { enemyPlans, exportDeckTop, exportMemory, guessHand, handDodgeChance, importDeckTop, importMemory, knownDeckTop, knownHand, knownSuits, rememberDeckTop } from './ai-memory'
import { declineOf, exportDeclines, importDeclines } from './public-events'
import { handTendencyOf, type HandTendency } from './hand-tendency'
import { killEndsGame, lethalLine, responseOdds } from './lethal'
import { determinizeUnknown, publicViolations, takeDeterminizeStats } from './ai-determinize'
// 旧的导出位置保持不变：checks 与批处理脚本仍从 local-ai 取这两个函数
import { draftScore, predictRivalPick, scoreGeneral, scoreGeneralForRole, coreScoreOf, decidePickYield, aiDraftRaw, aiDraft } from './ai-draft'
import type { DraftScore, RivalPickPrediction, PickYieldDecision } from './ai-draft'
import { staticKeepValue, buildKeepContext, applyKeepContext, keepValue, contextualKeepValue, keepValueInContext, discardKeepDelta } from './ai-keep-context'
import type { KeepContext } from './ai-keep-context'
import {
    ROLLOUT_MAX_CANDIDATES, ROLLOUT_PLIES, ROLLOUT_SAMPLES, ROLLOUT_TIE_WINDOW,
    VALUE_MAX_CANDIDATES, VALUE_SWAP_MARGIN, VALUE_TIE_WINDOW,
    aiChooseUnit, applyPlayAction, applyRespondPatches, distanceTo, expectimaxRollout, finishRespond,
    initAiMcts, ismctsSearch, pickDirection, respondKeyOf, rolloutAction, rolloutNegate, rolloutRespond,
    sampleWorld, spareDraws, stealSlotOf, withSampledWorld,
} from './ai-mcts'
import type { AiTraceSnapshot, CollectedPlayOption, PlayAction } from './ai-mcts'
export { cloneGameState } from './ai-mcts'
export type { PlayAction } from './ai-mcts'
export type { DraftScore, RivalPickPrediction, PickYieldDecision }
export { draftScore, predictRivalPick, coreScoreOf, decidePickYield, aiDraft }
export type { KeepContext }
export { keepValueInContext, discardKeepDelta }
export { publicViolations, takeDeterminizeStats }
import { ENGINE_TARGET_TRICKS, cardUseInfo, quoteVirtualUse, skillUseInfo, slashQuota, usableCardIds, zhichiImmuneNow } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill, skillBlockedReason, skillKingdomAllowed } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { beginDecision, endDecision, setAuditMuted } from './ai-audit'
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
    pickSlash,
    pickYijiReceiverByNeed,
    pickYiliePair,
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

import { bestStealSlot, duanliangTargetLegal, isJiaozhaoSealed, jinjiuTurnsWineIntoSlash, juzhanForbiddenIndex, pickBanghuaiChoice, pickDanshouChoice, pickJiefanTarget, pickQingnangPlan, pickYijiReceiver, rendeOpportunity, selfTargetOnly, stealableEquipSlots } from './general-playbook'

// 判定实现统一放在 card-utils；这里保留旧名字，供 ai-* 依赖注入与 ai-keep-context 使用
export const isSlash = isSlashCard
export const isDodge = isDodgeCard
export const isPeach = isPeachCard

const DAMAGE_TRICK_NAMES: string[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
]

/** 斩杀窗口里值得加分的直接伤害动作（键与 aiPlayOne 的 offer 调用一致）。
 *  口径与 _mistakes.ts 的 KILL_KEYS 对齐：除基础伤害键外，含转化杀、技能杀、锦囊伤害，
 *  以及拆/顺这类压制控制——斩杀窗口里铺牌/拆顺都该让位于补刀。 */
const KILL_OFFER_KEYS = new Set([
    'slash', 'longdan', 'huomo_slash', 'wusheng', 'longnu', 'lihuo', 'wine',
    'duel', 'barbarians', 'arrows', 'fire_attack', 'wolong_huoji',
    'dismantle', 'steal',
    'jiaozhao:attack', 'guanyinping_huxiao',
    'skill:qiangxi', 'skill:duwu', 'skill:xianzhou', 'skill:zhuifeng', 'skill:shizhan',
])

/** 斩杀窗口的一次性加分：覆盖装备与铺牌动作（各键加同一常量，不改变相互排序） */
const KILL_WINDOW_BOOST = 120

function isDamageCardLike(card: Card): boolean {
    return isSlash(card) || DAMAGE_TRICK_NAMES.includes(card.name)
}

function isEnemy(state: GameState, g: { faction: Faction }, playerId: string): boolean {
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

function myGenerals(state: GameState, playerId: string) {
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.playerId === playerId)
}

/** 该 pending 是否轮到指定玩家操作 */
export function aiOwnsPending(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const pending = state.pendingResponseQueue[0]
    if (!pending) return false
    const target = state.generals[pending.targetGeneralIndex]
    if (!target) return true
    return target.playerId === playerId
}

// ─────────────────────────────────────────────────────────────
// 牌与武将评分（AI 决策共用，全部为确定性规则）
// ─────────────────────────────────────────────────────────────

/** 对齐上游 QSanguosha smart-ai.lua 的 ai_use_revises：同栏已有同色装备时不再拿它当转化料 */
function slotAlreadyMatches(g: GeneralView, card: Card, match: (c: Card) => boolean): boolean {
    const slot = card.equipSlot
    if (!slot) return false
    const equipped = g.equip[slot]
    return !!equipped && match(equipped)
}

function isDelayedTrickInJudgeZone(card: Card): boolean {
    return card.name === TrickCardName.OVERINDULGENCE || card.name === TrickCardName.SUPPLY_SHORTAGE
        || card.name === TrickCardName.LIGHTNING
}

/** 装备牌价值：武器看攻击范围，防具按强度，坐骑按类型 */
export function equipCardValue(card: Card): number {
    if (card.category !== CardCategory.EQUIPMENT) return 0
    if (card.equipSlot === EquipSlot.WEAPON) return 40 + (card.attackRange ?? 1) * 8
    switch (card.name) {
        case EquipmentCardName.EIGHT_TRIGRAMS:
            return 95
        case EquipmentCardName.NIOH_SHIELD:
            return 90
        case EquipmentCardName.VINE:
            return 72
        case EquipmentCardName.SILVER_LION:
            return 66
        default:
            break
    }
    if (card.equipSlot === EquipSlot.MINUS_HORSE) return 70
    if (card.equipSlot === EquipSlot.PLUS_HORSE) return 68
    return 60
}

/** 锦囊保留价值：能直接换来节奏的牌留得更紧，需要配合的牌相对可弃 */
export function trickValue(card: Card): number {
    switch (card.name) {
        case TrickCardName.NEGATE: return 92
        case TrickCardName.DRAW_TWO: return 90
        case TrickCardName.CANDLE: return 92
        case TrickCardName.STEAL: return 78
        case TrickCardName.DISMANTLE: return 76
        case TrickCardName.NEAR_FAR: return 80
        case TrickCardName.OVERINDULGENCE: return 76
        case TrickCardName.SUPPLY_SHORTAGE: return 74
        case TrickCardName.DUEL: return 72
        case TrickCardName.BARBARIANS:
        case TrickCardName.ARROWS: return 70
        case TrickCardName.HARVEST:
        case TrickCardName.PEACH_GARDEN: return 66
        case TrickCardName.FIRE_ATTACK: return 64
        case TrickCardName.BORROW_SWORD: return 58
        case TrickCardName.IRON_CHAIN: return 64
        case TrickCardName.LIGHTNING: return 56
        default: return 70
    }
}

/** 保留价值的静态底价：只由牌本身决定 */
export let keepCtx: KeepContext | null = null

/** 敌方一回合最多能出几张杀：连弩、咆哮会突破一张的限制 */
export function enemySlashAttempts(g: GeneralView): number {
    const base = expectedSlashes(g.hand.length)
    if (knowsSkill(g, 'zhangfei_paoxiao')) return Math.max(base, 2)
    if (g.equip.weapon?.name === EquipmentCardName.CROSSBOW) return Math.max(base, 2)
    return base
}

/** 嚣翻响应是否值得：回合外 X=0 无后续弃置，自己回合 X≥1 时只在残血搏命 */
function xiaofanResponseWorth(state: GameState, general: GameState['generals'][number]): boolean {
    return xiaofanCategoryCount(state, general) === 0 || general.hp <= 2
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
    if (isSlash(card) && !hand.some(isSlash)) {
        const reachable = aliveEnemies(state, self.playerId)
            .some(({ g }) => getAttackRange(self, g, state.generals).inRange)
        if (reachable) bonus += 12
    }
    if (isPeach(card) && self.hp < self.maxHp) bonus += 8
    if (isDodge(card) && !hand.some(isDodge)) bonus += 6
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
        && (g.hand.length === 0 || (g.hp <= 2 && !g.hand.some(isPeach)))).length
    return { enemyRun, reachable, allyShort }
}

/**
 * 弃牌阶段的修正：越多敌人排在我之后，闪越该留；够不到人时杀与武器先让路；
 * 队友残血无桃时自己把桃留紧一点。
 */
export function discardContextDelta(card: Card, ctx: DiscardContext): number {
    let delta = 0
    if (isDodge(card)) delta += ctx.enemyRun >= 2 ? 8 : 0
    else if (isPeach(card)) delta += ctx.allyShort > 0 ? 6 : 0
    else if (isSlash(card)) delta += ctx.reachable ? 6 : -10
    else if (card.category === CardCategory.EQUIPMENT && card.equipSlot === EquipSlot.WEAPON) {
        delta += ctx.reachable ? 4 : -6
    }
    return delta
}

/** 弃牌阶段的修正量（供回归检查） */
/** 弃牌阶段：优先弃价值最低的牌 */
function lowestValueCards(hand: Card[], count: number): string[] {
    return [...hand]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, count)
        .map((c) => c.id)
}

/** 手牌 + 已装备牌里价值最低的若干张（救主 / 贯石斧 / 流离等的代价） */
function lowestValueCardsWithEquip(g: GeneralView | undefined, count: number, excludeIds: string[] = []): string[] {
    if (!g) return []
    const pool: Card[] = [...g.hand, ...equippedCards(g)].filter((c) => !excludeIds.includes(c.id))
    return pool
        .sort((a, b) => keepValue(a, g) - keepValue(b, g))
        .slice(0, count)
        .map((c) => c.id)
}

/** 已装备的牌 */
function equippedCards(g: GeneralView | undefined): Card[] {
    if (!g) return []
    return Object.values(g.equip).filter((c): c is Card => !!c)
}

/** 超出安全数量的重复牌（第 4 张闪、第 4 张杀等），可用于制衡换牌 */
function surplusCardIds(hand: Card[]): string[] {
    const counts = new Map<string, number>()
    const out: string[] = []
    for (const c of [...hand].sort((a, b) => keepValue(a) - keepValue(b))) {
        const key = isPeach(c) ? 'peach' : isDodge(c) ? 'dodge' : isSlash(c) ? 'slash' : ''
        if (!key) continue
        const limit = key === 'peach' ? 2 : 3
        const seen = counts.get(key) ?? 0
        if (seen >= limit) out.push(c.id)
        counts.set(key, seen + 1)
    }
    return out
}

/** 可安全弃置的“废牌”（价值低，不影响桃/闪/杀等核心；传入武将时按其花色偏好排序） */
function junkCardIds(hand: Card[], max: number, g?: GeneralView): string[] {
    return [...hand]
        .filter((c) => keepValue(c, g) < 60)
        .sort((a, b) => (keepValue(a, g) + suitAffinity(g, a)) - (keepValue(b, g) + suitAffinity(g, b)))
        .slice(0, max)
        .map((c) => c.id)
}

/** 强技能权重表（覆盖现有 32 名武将的核心技能） */
export const SKILL_SCORE: Record<string, number> = {
    // 魏
    caocao_jianxiong: 14, simayi_fankui: 22, simayi_guicai: 12, zhangliao_tuxi: 18,
    zhangliao_jie_tuxi: 18,
    guojia_tiandu: 8, guojia_yiji: 24, guojia_jie_yiji: 24, zhenji_luoshen: 20, zhenji_qingguo: 12,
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
    sunce_jiang: 10, sunce_jie_jiang: 10, sunce_hunzi: 6, sunce_jie_hunzi: 6, zhugejin_mingzhe: 8, zhugejin_huanshi: 8, zhugejin_hongyuan: 8,
    zhugejin_jing_mingzhe: 8, zhugejin_jing_hongyuan: 10, simayi_jing_guicai: 14, simayi_jing_jiaozhao: 16, simayi_jing_cangqi: 20, xuhuang_duanliang: 12,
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
    zhugeke_aocai: 10, zhugeke_duwu: 16, lingcao_dufeng: 14, caifuren_qieting: 8,
    caifuren_xianzhou: 10, lvbu_jing_zhanshen: 16, dianwei_jie_ninge: 14,
    xiahoudun_jing_ganglie: 16, xiahoudun_mou_ganglie: 18, xiahoudun_mou_qingjian: 14,
    // 乱斗版扩展（三）：界将升级
    sunshangxiang_jie_jieyin: 14, sunshangxiang_jie_xiaoji: 14, daqiao_jie_guose: 16,
    chengpu_jie_lihuo: 16, chengpu_chunlao: 10, caifuren_jie_qieting: 12,
    caoxiu_qianju: 10, wangyi_jie_zhenlie: 16, taishici_hanzhan: 12,
    // 乱斗版扩展（四）：新增武将
    guohuai_jingce: 16, sunxiu_yanzhu: 12, sunxiu_xingxue: 14,
    zhuhuan_fenli: 10, zhuhuan_pingkou: 14, huangzhong_liegong: 20,
    zhuzhi_anguo: 14, zhugezhan_zuilun: 12, zhugezhan_fuyin: 14,
    zhangxiu_xiongluan: 18, zhangxiu_congjian: 8, liru_juece: 10,
    liru_mieji: 12, liru_fencheng: 18, lisu_lixun: 14, lisu_kuizhu: 10,
    xujing_yuxu: 14, xujing_shijian: 8, quyi_fuqi: 14, quyi_jiaozi: 16,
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
    liuyan_tushe: 18, liuyan_limu: 16,
    lvbu_jie_liyu: 18,
    // 竞版调整（界伏完 / 界刘封 / 界貂蝉 / 张郃-竞）
    fuwan_jie_moukui: 14, liufeng_qinling: 14, zhanghe_jing_qiaobian: 16,
    diaochan_jie_qiaoji: 12, diaochan_jie_lihun: 16,
    // 乱斗扩充
    yanyan_jie_juzhan: 14, machao_zhuan_zhuiming: 16, machao_zhuan_mashu: 10,
    zhanghe_sp_zhouxuan: 18, xunyou_zu_baichu: 16, xunyou_zu_daojie: 10,
    xunyou_zu_qice: 18,
    // 乱斗扩充 第二批
    caoshuang_mou_jianzhuan: 18, caoshuang_mou_fanshi: 12, caoshuang_mou_fudou: 16,
    liubei_shen_longnu: 16, liubei_shen_jieying: 12,
    // 乱斗扩充 第三批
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
    xunchen_zu_sankuang: 18, xunchen_zu_beishi: 16, xunchen_zu_daojie: 10,
    // 神孙权
    sunquan_shen_yuheng: 20, sunquan_shen_dianli: 18, sunquan_shen_shengzhi: 12,
    sunquan_shen_quandao: 16, sunquan_shen_chigang: 14,
    // 陈珪 / 谋沮授 / 承许攸
    chengui_yingtu: 18, chengui_congshi: 14,
    jushou_mou_zuojun: 18, jushou_mou_muwang: 14,
    xuyou_cheng_lipan: 20, xuyou_cheng_qingxi: 16, xuyou_cheng_jinmie: 16,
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
    zhangyi_jing_dianjun: 16, zhangyi_jing_kangrui: 12,
    // 贵相：把手牌上限对应的阶段改写为出牌阶段（真多刀）；义容每阶段两次的小额收益（§13.1）
    wuxian_zu_guixiang: 14, wuxian_zu_yirong: 10,
    // 公清：攻击范围 < 3 的来源把伤害调为 1，> 3 反而 +1，是双刃；观微是阶段改写的辅助（§3.2-21）
    panjun_guanwei: 12, panjun_gongqing: 8,
    // 节命：受伤后让一名角色摸至体力上限（≤5）；驱虎是拼点强拆（§3.2-3）
    xunyu_jieming: 18, xunyu_quhu: 12,
    // 品第：每类牌 / 每名角色各一次，单回合可反复发动；法恩是横置 / 翻面的补牌（§3.2-5）
    chenqun_pindi: 14, chenqun_faen: 10,
    sunquan_zhi_zhenxian: 12, chenqun_sp_dingpin: 14, zhangjiao_zhi_tianqi: 14,
    // 灭害（SP华佗）：两张牌换一张无距离次数限制的刺【杀】，结算还给受伤者补牌回血
    huatuo_sp_miehai: 20,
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
    xusheng_yicheng: 14, xusheng_pojun: 16,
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
    // 诱进 / 待劳（谋陆逊）：出牌阶段开始时拼点换一刀；没牌可打时摸两张直接结束回合
    luxun_mou_yujin: 14, luxun_mou_dailao: 10,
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
}

/** 前锋位额外权重：偏向输出与压制能力 */
export const FLANK_SKILL_SCORE: Record<string, number> = {
    zhangfei_paoxiao: 14, lvbu_wushuang: 14, machao_tieqi: 10, pangde_jianchu: 10,
    guanyu_wusheng: 10, zhaoyun_longdan: 10, huanggai_kurou: 10, sunquan_zhiheng: 10,
    zhouyu_fanjian: 10, diaochan_lijian: 10, jiangwei_tiaoxin: 8, ganning_qixi: 8,
    daqiao_guose: 8, jiaxu_luanwu: 8, xuhuang_jie_duanliang: 6, guojia_yiji: 6, guojia_jie_yiji: 6,
    huatuo_qingnang: 6, sunshangxiang_jieyin: 6,
    dianwei_jie_qiangxi: 8, zhugeke_duwu: 8, lingcao_dufeng: 8, madai_qianxi: 6,
    xunyou_qice: 6, wangping_feijun: 6, dingfeng_duanbing: 8, dingfeng_jie_duanbing: 8, xuchu_jie_luoyi: 8,
    machao_jie_tieqi: 8, machao_mou_tieqi: 8,
    // 乱斗版扩展（三）：界将升级（前锋位加成）
    zhangfei_tishen: 8, caoxiu_jie_qingxi: 8, chengpu_jie_lihuo: 8,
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
    guyong: 10, sunqian: 4, dengai: 6, jushou: 4, huangquan_jing: 4,
    wangping: 4, zhouyu_jie: 8, zhugeke: 6, caifuren: 2, lingtong: 4, yanyan: 4,
    zhoucang: 4, dingfeng: 4, xunyou: 6, xunyou_jie: 6, lidian_jie: 4, simayi_jing: 6, wangji: 6,
    xiahoudun_jing: 8,
    guojia_jie: 22, wolong: 14, lusu: 12, xunyu: 12, chenqun: 8, kuailiangkuaiyue: 8,
    sunjian_jie: 8, zhoufei: 6, bulianshi_jie: 6, caoren_mou: 6, zhangzhaozhanghong_jie: 6,
    zhugeliang_jie: 8, sunce_jie: 2, xiahouyuan_jie: 0, guanyinping: 2, taishici: 4,
    gaoshun_jie: 2, dongzhuo: -4, pangtong: 6, liushan_jie: 10, zhoufang: 4,
}

/** 冷色偏压制型主帅，暖色偏支援型主帅 */
export const SUPPORT_COMMANDERS = ['guojia', 'huatuo', 'liubei', 'liubei_jie']
export const PRESSURE_COMMANDERS = ['ganning', 'daqiao', 'zhouyu', 'sunquan', 'huanggai', 'xiahoudun', 'zhangfei', 'lvbu']

// ─────────────────────────────────────────────────────────────
// 抓将评分与响应期候选构造已下沉到 ai-respond-helpers.ts。
// 引擎判定（isSlash / isPeach / isDodge / isRedCard / isEnemy / aliveEnemies /
// equippedCards / isDelayedTrickInJudgeZone / lowestValueCardsWithEquip）留在本文件，
// 由注入交给对方，注入后两边保持单向依赖。
// ─────────────────────────────────────────────────────────────
initAiRespondHelpers({
    aliveEnemies, equippedCards, isDelayedTrickInJudgeZone, isDodge,
    isEnemy, isPeach, isRedCard, isSlash, lowestValueCardsWithEquip,
})

initAiSkillOption({
    equipCardValue, equippedCards, isDodge, isEnemy, isPeach, isRedCard, isSlash,
    virtualSlashTargetIndices,
    noteSkillTrace: (trace) => { lastSkillTrace = trace },
})

initAiRespondBranches({
    aliveEnemies, myGenerals, equippedCards,
    isDodge, isEnemy, isPeach, isSlash, lowestValueCardsWithEquip,
    lowestValueCards, equipCardValue,
    lixunWillPrevent, xiaofanResponseCandidates, xiaofanResponseWorth,
    guanxingDrawValue, getRolloutDepth: () => rolloutDepth,
    isRedCard, isDelayedTrickInJudgeZone,
})


/** 处理当前 pending（调用方需保证该项属于该玩家） */
export function aiRespond(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const pending = state.pendingResponseQueue[0]
    if (!pending) return false
    const ctx = pendingCtx(pending)
    const targetIndex = pending.targetGeneralIndex
    keepCtx = buildKeepContext(state, playerId, targetIndex)
    const payload: any = {}
    lastRespondTrace = null
    lastRespondSearch = null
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
    const respondSearch = lastRespondSearch as RespondSearch | null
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
    const respondKey = respondKeyOf(pending.type, payload)
    endDecision(dc, 'respond', respondKey, [], {
        pendingType: pending.type,
        action: payload.action ?? null,
        hasCard: typeof payload.cardId === 'string',
    })
    // 技能交互类分支（选目标/交牌/选牌/排序等）只产出 payload，不写候选分。
    // 统一在这里落一条记录：即使没有备选，也要让统计看见「这一步做了什么」，
    // 否则约 45 个分支在自对弈里完全不可观测。noCandidates 用来区分
    // 「只有一个可行动作」与「压根没记录」。
    lastRespondTrace = {
        pendingType: pending.type,
        targetIndex,
        chosen: traceChosenKey ?? respondKey,
        candidates: traceCandidates,
        meta: traceCandidates.length > 0 ? traceMeta : { ...traceMeta, noCandidates: true },
        search: lastRespondSearch,
    }
    return finishRespond(state, playerId, payload)
}

/**
 * 响应决策的规则标签。除 cardId/skillId/action 外，还有只带排列或目标数组的 pending
 * （观星/恂恂/称象的 topCardIds、突袭的 targetIndices 等）：这些同样是“执行了技能”，
 * 不能落进 decline，否则筛选与 A/B 统计会把真实技能使用算成放弃。
 */
/** 推演内部不再继续前瞻，否则候选数按指数增长 */
let rolloutDepth = 0
/** 观测用：最近一段推演实际推进了多少个决策步（不参与决策） */
let rolloutSteps = 0
/** 观测用：最近一段搜索里局面克隆的耗时与次数（不参与决策） */
let rolloutCloneMs = 0
let rolloutCloneCount = 0
/** 观测用：对手响应节点实际展开过几次（推演内被静音，由调用方补记命中） */
let respondBranchCount = 0

/** 多世界采样取中位数；全部失败时返回 null */
function sampleMedian(
    run: (seed: number) => number | null,
    seedBase: number,
    samples = ROLLOUT_SAMPLES,
): number | null {
    const values: number[] = []
    for (let sample = 0; sample < samples; sample++) {
        const value = run((seedBase + sample * 0x85ebca6b) >>> 0)
        if (value !== null) values.push(value)
    }
    return medianOf(values)
}

function medianOf(samples: number[]): number | null {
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
const RESPOND_SEARCH_SAMPLES = 96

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
    if (rolloutDepth !== 0) return null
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
    const rctx = (state.pendingResponseQueue[0]?.context ?? {}) as { damageAmount?: unknown }
    const incoming = typeof rctx.damageAmount === 'number' && rctx.damageAmount > 0
        ? rctx.damageAmount : 1
    if (g.hp <= incoming) return null
    // 濒危、主帅、或手牌见底时才值得为一张响应牌做推演；
    // 手里有牌可换时，规则分已经足够稳定。
    const critical = g.hp <= 2 || g.seatRole === SeatRole.COMMANDER || g.hand.length <= 2
    if (!critical) return null
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
    const searchStarted = Date.now()
    const cardValue = sampleMedian(
        (seed) => rolloutRespond(state, playerId, payload, knownIds, seed, { plies: RESPOND_SEARCH_PLIES }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const declineValue = sampleMedian(
        (seed) => rolloutRespond(state, playerId, { action: 'decline' }, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    if (cardValue === null || declineValue === null) return null
    const swapped = declineValue > cardValue + RESPOND_ROLLOUT_MARGIN
    lastRespondSearch = {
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
export function decideNegateByValue(current: boolean, playValue: number, passValue: number): boolean {
    const margin = current ? RESPOND_ROLLOUT_MARGIN : PASS_OVERRIDE_MARGIN
    return current ? !(passValue > playValue + margin) : playValue > passValue + margin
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
    if (rolloutDepth !== 0 || !nearThreshold || !payload.cardId) return current
    const faction = state.players[playerId]?.faction
    if (!experimentOn(faction, 'negate_rollout', true)) return current
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
    const searchStarted = Date.now()
    const playValue = sampleMedian(
        (seed) => rolloutNegate(state, playerId, payload, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const passValue = sampleMedian(
        (seed) => rolloutNegate(state, playerId, { generalIndex: payload.generalIndex }, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    if (playValue === null || passValue === null) return current
    // 改判必须是「另一条线明显更优」，不能把两条线打平当成「该保留」的证据：
    // 采样局常常在推演深度内直接分出胜负，两边中位数同为 ±10000，差值 0。
    // 旧写法在打平时恒为 false，规则层的「打出」会被系统性改判成「保留」
    // （seed=7001 step=219：队友被拆，两条线都是 10000，无懈被压掉）。
    const preferPlay = decideNegateByValue(current, playValue, passValue)
    lastRespondSearch = {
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
    if (rolloutDepth !== 0) return null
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
    const saveValue = sampleMedian(
        (seed) => rolloutRespond(state, playerId, payload, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    const passValue = sampleMedian(
        (seed) => rolloutRespond(state, playerId, { action: 'decline' }, knownIds, seed,
            { plies: RESPOND_SEARCH_PLIES }),
        seedBase,
        RESPOND_SEARCH_SAMPLES,
    )
    if (saveValue === null || passValue === null) return null
    const preferPass = passValue > saveValue + RESPOND_ROLLOUT_MARGIN
    lastRespondSearch = {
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
function skillAction(skillId: string, targetIndices: number[] = [], cardIds: string[] = []): PlayAction {
    return { kind: 'skill', skillId, targetIndices, cardIds }
}

/** 出牌阶段执行一个动作；返回 false 表示无牌可出 */
function aiPlayOne(state: GameState, playerId: string, collectOnly = false): boolean {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    // 矫诏（界郭皇后）声明过的牌仍留在手里，但只能通过矫诏本身打出：引擎会先拦到矫诏
    // 分支，而该分支拒绝以自己为目标，装备/无中生有这类候选必然整张作废。
    const hand = (active.hand ?? []).filter((c) => !isJiaozhaoSealed(active, c.id))
    const self = state.activeGeneralIndex
    // 惴恐 / 龙临：本回合（阶段）使用牌只能指定自己为目标。引擎只在使用牌这条
    // 通道上校验（handleUseCardImpl），技能通道不受限，所以技能不套这层拦截。
    // 判据只有「显式指定了他人」：群体锦囊的目标由引擎内部展开，targetIndices 为空时
    // 引擎那侧的 targets 也是空的，some() 恒为假 —— 桃园/五谷/南蛮/万箭/铁索在惴恐下
    // 全部合法，把它们一并拦掉会让整个出牌阶段空过。
    const selfOnly = selfTargetOnly(state, active)
    // 拒战（严颜）：引擎按“显式指定的目标”比对，命中就整张拒绝
    const juzhanBlocked = juzhanForbiddenIndex(state, active)
    const targetsOthers = (indices: number[]): boolean =>
        indices.some((i) => i !== self)

    const use = (card: Card, targetIndices: number[], extra?: Record<string, unknown>): boolean => {
        if (selfOnly && targetsOthers(targetIndices)) return false
        if (juzhanBlocked !== undefined && targetIndices.includes(juzhanBlocked)) return false
        // 手牌先过一遍统一口径（legal-actions.ts）：引擎要拒的牌不必真的打到引擎里，
        // 一次拒绝就会让整张作废。闪/无懈在技能转化后仍可用，所以只看非 responseOnly 的原因。
        // 重铸不是「使用」，允许空目标
        const recasting = extra?.recast === true
        // 【杀】与需要目标的锦囊空目标必然被引擎拒绝：无论牌在不在手牌里都先挡住。
        // 但南蛮/万箭这类群体的目标是引擎内部展开的，legal-actions 对它们返回空 targets，
        // 空目标正是正确用法 —— 一并拦掉会让这两张牌永远报得出候选、却永远打不出去。
        const engineTargets = ENGINE_TARGET_TRICKS.has(card.name)
        if (!recasting && targetIndices.length === 0 && !engineTargets
            && (isSlash(card) || DAMAGE_TRICK_NAMES.includes(card.name))) return false
        // 龙怒（神刘备）阴形态：普通锦囊视为雷【杀】，只能指定一名攻击范围内的角色
        if (active.longnuThunderPhase && card.category === CardCategory.TRICK
            && card.name !== TrickCardName.NEGATE && targetIndices.length !== 1) return false
        if (active.hand.some((c) => c.id === card.id)) {
            const info = cardUseInfo(state, playerId, card.id)
            if (!info.usable && !info.responseOnly) return false
            // 需要目标的牌（杀 / 决斗 / 火攻 / 借刀 / 铁索…）空目标必然被引擎拒绝，直接不报价
            if (!recasting && info.targets.length > 0 && targetIndices.length === 0) return false
            if (info.targets.length > 0 && targetIndices.some((i) => !info.targets.includes(i))) return false
        }
        return handleUseCard(state, playerId, { cardId: card.id, targetIndices, extra }) === undefined
    }

    const useSkill = (skillId: string, targetIndices: number[] = [], cardIds: string[] = [],
        extra?: Record<string, unknown>): boolean => {
        // 与 use() 的 cardUseInfo 对称：引擎要拒的技能不必真的打到引擎里。
        // 引擎一次拒绝就会让这条候选整条作废，高价候选被拒还会把出牌阶段拉空。
        if (!skillUseInfo(state, active, skillId).usable) return false
        return handleUseSkill(state, playerId, { skillId, targetIndices, cardIds, extra }) === undefined
    }

    // 战略层：本回合的集火目标与对手意图（只用公开信息）
    const strategy = analyzeStrategy(state, playerId)
    // 记忆层：对手手里的明牌，以及他们下一回合大概能打出什么
    const plans = enemyPlans(state, playerId)
    const planOf = (index: number) => plans.find((p) => p.index === index)
    // 敌方按威胁排序：主帅 > 低血 > 少手牌，集火目标再额外加权
    const enemies = rankEnemies(state, playerId, strategy.focusIndex)
    const allies = myGenerals(state, playerId).filter(({ g }) => g.alive)
    const allyIndices = allies.map(({ index }) => index)
    const otherAllies = allyIndices.filter((i) => i !== self)
    const hasCard = (g: GeneralView) => g.hand.length > 0 || equippedCards(g).length > 0
    // 明牌让“谁的牌更值钱”有了实据：知道对方握着桃/无懈时优先拆他。
    // guessHand 每次调用都要重建整手牌的期望分布，而这个值只在排序比较器里用，
    // 一次决策会被取几十次；先整场算一遍再查表。
    const guessByIndex = new Map<number, ReturnType<typeof guessHand>>()
    for (let i = 0; i < state.generals.length; i++) {
        if (!state.generals[i].alive) continue
        guessByIndex.set(i, guessHand(state, playerId, i))
    }
    const knownRich = (index: number) =>
        (guessByIndex.get(index)?.known ?? []).reduce((sum, c) => sum + keepValue(c), 0)
    // 引擎按基础 id 记「本回合已发动」（skillKey = skillBaseId），这里必须同口径，
    // 否则界/竞形态的技能会被重复报价
    const onceUsed = (skillId: string) =>
        active.skillsUsedThisTurn.some((id) => skillBaseId(id) === skillBaseId(skillId))
    const limitedUsed = (skillId: string) => active.usedLimitedSkills.includes(skillId)
    const unlimitedSlashes = knowsSkill(active, 'zhangfei_paoxiao') || active.equip.weapon?.name === EquipmentCardName.CROSSBOW
    // 出牌决策表：基础分 + 动态修正分（数值见 ai-policy.ts）。
    // 每个候选标注它属于哪条计划，由计划总分决定先走哪条线；
    // 执行成功后 aiAct 会重新进入本函数，用最新状态重新评分。
    type PlayOption = {
        key: string
        score: number
        plans: PlanKind[]
        value: ActionEstimate
        run: () => unknown
        /** 可供前瞻推演重放的结构化动作；没有标注的候选不参与 rollout */
        act?: PlayAction
    }
    let objective: ObjectivePlan | null = null
    const options: PlayOption[] = []
    // 全部候选都收集，负分候选也保留：复盘时要能看到被排除的选项。
    // 传了 value 的动作给出收益/风险/战略分解；目标匹配的动作再按序列位置加分。
    const offer = (
        key: string, score: number, plans: PlanKind[], run: () => unknown,
        value?: ActionEstimate | PlayAction,
        act?: PlayAction,
    ): void => {
        const preset = presetPriority(key)
        const at = objective ? objective.sequence.indexOf(key) : -1
        const boost = objective && at >= 0
            ? Math.round(objective.priority * 0.25 * Math.max(0.4, 1 - at * 0.1))
            : 0
        // 斩杀窗口下，能直接致死的伤害动作要压过任意非伤害动作。目标层的 sequence 加权
        // （约 +25）压不过装备分（+1 马 70、武器 burst +50）与非伤害锦囊（五谷 90、铁索重铸 78），
        // 导致 AI 在斩杀线选了铺牌/装备/拆顺而错过斩杀（自对弈复盘 82% 的错手是 missed-kill）。
        // 一次性 +120 覆盖所有非伤害动作，且对各伤害键加同一常量、不改变它们之间的相对排序。
        const killBoost = killWindow && KILL_OFFER_KEYS.has(key) ? KILL_WINDOW_BOOST : 0
        // 斩杀窗口下压装备键：+1 马 70、武器 burst +50 会盖过斩杀伤害键（约 50~60+），
        // 让 AI 在斩杀线去上马/武器而错过斩杀（focus-drift）。装备收益是长线的，
        // 让位于眼前能杀的人；扣到斩杀伤害键之下即可。
        const killPenalty = killWindow && key.startsWith('equip_') ? -KILL_WINDOW_BOOST : 0
        const totalBoost = boost + killBoost + killPenalty
        // 预览用动作可以直接放在第 5 参（`offer(..., run, skillAction(...))`）：
        // 按形状分流，否则会被当成估值参与 strategic + boost 的 NaN 计算。
        const actionValue = value && 'kind' in value ? value as PlayAction : undefined
        const estimate = value && !actionValue
            ? {
                ...value as ActionEstimate,
                strategic: (value as ActionEstimate).strategic + totalBoost,
                immediate: (value as ActionEstimate).immediate + totalBoost,
            }
            : estimateAction({ preset, gain: 0, risk: 0, strategic: score - preset + totalBoost })
        options.push({ key, score: estimate.immediate, plans, value: estimate, run, act: act ?? actionValue })
    }

    const slashesInHand = hand.filter(isSlash)
    // 濒死时的【酒】救不了命，且禁酒持有者的酒只能当杀打（且必须选目标），
    // 若当作「喝一口酒加伤」直接出，引擎会报「请选择【杀】的目标」并整回合空过。
    const wineCard = jinjiuTurnsWineIntoSlash(active) ? undefined : hand.find((c) => c.name === BasicCardName.WINE)
    // 一回合只能用一次酒：酒杀会清空 wineDrunk，光看它会重复报价并被引擎拒绝
    const wineReady = !!wineCard && wineUsableThisTurn(state, active, wineCard)
    const inRangeFoes = enemies.filter(
        ({ g, index }) => !blockedByKongcheng(g) && index !== juzhanBlocked
            && getAttackRange(active, g, state.generals).inRange
    )
    // 用配额判定而不是「首张杀」：连弩第 5 张、天义落败后的杀都会被引擎拒绝，
    // 一次被拒就整回合空过（配额口径与引擎、界面提示共用 legal-actions.ts）。
    // 「不计入次数限制」的【杀】不占额度，次数用完后这些杀仍然算得出牌。
    const canAttack = state.attackUsedThisTurn < slashQuota(state, active)
        || hand.some(c => isSlash(c) && slashIgnoresQuota(state, active, c, inRangeFoes.map(f => f.g)))
    // 陷阵（界高顺）拼点没赢：本回合不能对该角色使用【杀】（跨回合不生效）。
    // 引擎在 handleBasicCard 的杀分支里整张拒绝，而求援会在结算时追加目标，
    // 只要原目标里有这个人这张杀就永远出不去 —— seed 6246 因此把同一张杀
    // 重复选了近 3 万次，一局停在 5 位武将的第 84 大回合。
    const xianzhenBlocked = active.xianzhenTurn === state.turnSerial ? active.xianzhenLoseIndex : undefined
    const slashFoes = inRangeFoes.filter(({ index }) => index !== xianzhenBlocked)
    // 斩杀线：杀/酒之外还算上决斗、南蛮万箭与火攻（口径集中在 lethal.ts）
    const lethalOf = (index: number) => lethalLine(state, playerId, index, {
        wineReady,
        canSlash: canAttack,
    })
    const killTarget = enemies.find(({ index }) => lethalOf(index).lethal)
    const killWindow = !!killTarget
    // 本回合最大可造成伤害：供复盘与贴延时前的判断使用
    const damagePotential = enemies.reduce((max, { index }) => Math.max(max, lethalOf(index).maxDamage), 0)
    // 先手方拿二连，资源前置更激进；后手方四连，前期收敛保留
    const aiFaction = state.players[playerId]?.faction
    const aggressive = state.roundState?.firstMover === aiFaction
    const useDamageAppetite = experimentOn(aiFaction, 'damage_appetite')
    // 斩杀期望：把“能杀”折成“真能杀掉”（闪/防具 → 桃救 → 无懈），默认关闭
    const useKillExpectimax = experimentOn(aiFaction, 'kill_expectimax')
    const killExpectimaxTarget = (targetIndex: number, block: number): number => {
        noteExperiment('kill_expectimax')
        return responseOdds(state, playerId, targetIndex, { block }).land
    }
    const useTeamAoe = experimentOn(aiFaction, 'aoe_team_value')
    // 对手响应节点：根动作之后显式展开「响应 / 放弃」两支，默认关闭
    const useOpponentExpectimax = experimentOn(aiFaction, 'opponent_expectimax')
    const opponentModel: OpponentModel = experimentOn(aiFaction, 'opponent_worst')
        ? 'worst'
        : experimentOn(aiFaction, 'opponent_conservative')
            ? 'conservative'
            : 'average'
    // ISMCTS 原型：主回合出牌用信息集树代替 PIMC，默认关闭
    const useIsmcts = experimentOn(aiFaction, 'ismcts_root')
    const useNeedGift = experimentOn(aiFaction, 'gift_need_model', true)
    // 受威胁程度：主帅血线优先，其次残血边锋与人数差
    const commander = myGenerals(state, playerId).find(({ g }) => g.seatRole === SeatRole.COMMANDER)?.g
    const underThreat = (commander?.hp ?? 9) <= 2 || allies.some(({ g }) => g.hp <= 1) || enemies.length > allies.length
    const enemyCommander = enemies.find(({ g }) => g.seatRole === SeatRole.COMMANDER)
    const commanderKill = !!enemyCommander && lethalOf(enemyCommander.index).lethal
    // 目标层：先定“这一回合最该达成的一件事”，再让候选围绕它排序
    objective = detectObjective({
        focusIndex: strategy.focusIndex,
        allies,
        enemies,
        plans,
        killWindow,
        commanderKill,
    })
    // 目标层落地：detectObjective 选定的座位就是本回合默认的敌方目标。
    // 保护队友/解延时打的是自己人，这两类不参与敌方目标加权，退回战略层集火目标。
    const objectiveTarget = objectiveFocusIndex(objective, enemies)
    const preferredTarget = objectiveTarget >= 0 ? objectiveTarget : strategy.focusIndex
    const tempo = matchTempo(state, playerId, { killWindow, commanderKill })
    // 对手正在针对谁：主帅被压就转防守，自己被压就提前穿防具
    if (strategy.pressureIndex >= 0) {
        const pressed = state.generals[strategy.pressureIndex]
        if (pressed?.seatRole === SeatRole.COMMANDER) tempo.defense += 10
        if (strategy.pressureIndex === self) tempo.defense += 8
    }
    // 对手在攒牌：他们大概率握着杀/无懈，决斗与关键锦囊都要打折
    if (strategy.enemySaving) tempo.hold += 8
    const deck = deckInfo(state, active)
    const peaches = hand.filter(isPeach).length
    const dodges = hand.filter(isDodge).length
    const danger = underThreat || active.hp <= 1
    const edgeGain = enemies.length > allies.length ? 1 : 0
    // 目标评分统一入口：防御期望与斩杀概率按动作类型给出，其余项共用
    const terms = (target: GeneralView, extra: { defense?: number; killChance?: number; armorMatch?: boolean; ally?: boolean; allyRisk?: number }) =>
        targetScore(target, { threat: threatLevel(state, target), edgeGain, chained: target.chained, ...extra })
            + (state.generals.indexOf(target) === preferredTarget ? OBJECTIVE_TARGET_BONUS : 0)
    // 闪的风险：明牌里有闪就是 1，其余按剩余牌池里闪的密度折算
    const dodgeRisk = (target: GeneralView) =>
        handDodgeChance(state, playerId, state.generals.indexOf(target))
    // 集火加权只对够得着的目标生效：够不着的人继续吃加权只会把伤害摊薄
    const focusTarget = reachableFocus(preferredTarget, inRangeFoes.map(({ index }) => index))
    const focusBias = (index: number) => (index === focusTarget ? 12 : 0)
    // 预想之后的几个回合：本大回合还剩多少角色没动，决定是提前布置还是先保命
    const team = teamView(state, playerId)
    if (team.ourRemainingTurns > team.enemyRemainingTurns) tempo.burst += 6
    else if (team.ourRemainingTurns < team.enemyRemainingTurns) tempo.defense += 8
    // 预测对手后几个回合：主帅这一轮预计要吃的伤害，决定先布防还是继续输出
    // 预测对手后几个回合：主帅这一轮预计要吃的伤害，决定先布防还是继续输出。
    // 用上面已经算好的 plans 累加，不再让 incomingDamage 重跑一遍敌人预测。
    const incoming = plans.reduce((sum, plan) => sum + plan.damage, 0)
    if (incoming >= 0.8) tempo.defense += Math.min(18, Math.round(incoming * 8))

    // 桃：出牌阶段只能对自己用，留一张应对濒死，确实溢出时才吃
    if (active.hp < active.maxHp) {
        const peach = hand.find(isPeach)
        const surplusPeach = peaches >= 2
        if (peach && (surplusPeach || active.hp <= 1)) {
            offer('peach', BASE_SCORE.peach + (surplusPeach ? 20 : 0) + (active.hp <= 1 ? 15 : 0),
                ['defense'], () => use(peach, []))
        }
    }
    // 活墨（钟繇）：手里没有桃时，黑色非基本牌当桃救急
    if (active.hp < active.maxHp && knowsSkill(active, 'zhongyao_huomo')
        && !(active.basicUsedThisTurn ?? []).includes(BasicCardName.PEACH)) {
        const blackForPeach = hand
            .filter((c) => c.category !== CardCategory.BASIC &&
                (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (blackForPeach && active.hp <= 1 && !peaches) {
            offer('huomo_peach', BASE_SCORE.peach - 12, ['defense'],
                () => use(blackForPeach, [self], { huomo: 'peach' }))
        }
    }
    const drawTwo = hand.find((c) => c.name === TrickCardName.DRAW_TWO)
    if (drawTwo && spareDraws(state) > 0) {
        offer('draw_two', BASE_SCORE.draw_two, ['value'], () => use(drawTwo, [self]), undefined,
            { kind: 'card', cardId: drawTwo.id, targetIndices: [self] })
    }

    // 铁索：先确认过属性伤害才连；没有属性伤害时重铸本身就是过一张未知牌
    const ironChain = hand.find((c) => c.name === TrickCardName.IRON_CHAIN)
    const hasElemental = hand.some((c) => c.name === BasicCardName.FIRE_SLASH) ||
        hand.some((c) => c.name === BasicCardName.THUNDER_SLASH) ||
        hand.some((c) => c.name === TrickCardName.FIRE_ATTACK)
    const unchainedFoes = ironChain
        ? enemies
            .filter(({ g }) => !g.chained && !blockedByWeimu(g, ironChain))
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g) || a.index - b.index)
        : []
    // 手里有属性伤害且能连两人时，杀要等铁索结算完再出
    const wantsChainFirst = !!ironChain && hasElemental && unchainedFoes.length >= 2
    // 铁索不用于横置时，这一张应当整回合最先过掉：先看摸到什么，再决定杀谁、要不要喝酒。
    const chainRecastPending = !!ironChain && !wantsChainFirst && spareDraws(state) > 0
    // 「还得先过一手牌」：重铸与无中生有都是零成本的换牌，不占出杀次数、不需要目标。
    // 在这之前喝酒/青囊等于拿未知牌赌——酒喝完摸到的可能是另一张杀或闪，青囊弃掉的
    // 可能是刚从牌堆里换来的关键牌。所以这两个动作都要等过牌结算完再报价。
    const cyclePending = chainRecastPending || (!!drawTwo && spareDraws(state) > 0)
    if (ironChain) {
        if (wantsChainFirst) {
            // 铁索在属性伤害前：两人传导的溢出才是主要的 +40
            const chainTargets = unchainedFoes.slice(0, 2).map(({ index }) => index)
            offer('iron_chain', BASE_SCORE.iron_chain_ready + 40 + tempo.burst, ['burst'],
                () => use(ironChain, chainTargets), undefined,
                { kind: 'card', cardId: ironChain.id, targetIndices: chainTargets })
        } else if (spareDraws(state) > 0) {
            // 铁索不用于横置（手里没属性伤害，或连不到两人）时，它的价值就是重铸过一张
            // 未知牌。这张牌不需要任何前置条件，所以整条出牌序列里应当最先出：
            // 先看看摸到什么，再决定杀谁、要不要喝酒——顺序反过来（先酒再重铸）等于
            // 拿着一张未知牌去赌，自对弈 seed 1000 r5 马超就是这么整回合空过的。
            offer('iron_chain_recast', BASE_SCORE.iron_chain_recast, ['value'],
                () => use(ironChain, [], { recast: true }), undefined,
                { kind: 'card', cardId: ironChain.id, targetIndices: [], extra: { recast: true } })
        }
    }

    const allyDeficit = allyIndices.reduce(
        (sum, i) => sum + Math.max(0, state.generals[i].maxHp - state.generals[i].hp), 0
    )
    const enemyDeficit = enemies.reduce((sum, { g }) => sum + Math.max(0, g.maxHp - g.hp), 0)
    const garden = hand.find((c) => c.name === TrickCardName.PEACH_GARDEN)
    if (garden && allyDeficit > enemyDeficit) {
        offer('peach_garden', BASE_SCORE.peach_garden + (allyDeficit - enemyDeficit) * 6, ['value'],
            () => use(garden, [], { direction: pickDirection(state, self, true) }))
    }
    const harvest = hand.find((c) => c.name === TrickCardName.HARVEST)
    if (harvest && allies.length >= enemies.length) {
        const net = (allies.length - enemies.length) * 8 + (allyDeficit > enemyDeficit ? 6 : -6)
        offer('harvest', BASE_SCORE.harvest + net, ['value'],
            () => use(harvest, [], { direction: pickDirection(state, self, true) }))
    }

    // ── 技能：每个技能单独进候选池，按“收益 − 代价 − 目标质量”评分 ──
    // 给牌类按 cardFit（这名队友能拿这张牌做什么）与两人配合权重选人。
    const alliesButSelf = allies.filter(({ index }) => index !== self)
    const giftReceiver = (card: Card | undefined) => {
        if (useNeedGift) {
            noteExperiment('gift_need_model')
            return bestGiftTargetByNeed(alliesButSelf, card, active.generalId)
        }
        return bestGiftTarget(alliesButSelf, card, active.generalId)
    }
    // 卖血/反击将：非致死的伤害收益要打折
    const backfire = (g: GeneralView) => (g.hp <= 1 ? 0 : damageBackfire(g))

    // 苦肉：体力充裕、手里没桃且缺牌时用 1 点体力换 2 张牌
    if (knowsSkill(active, 'huanggai_kurou')) {
        if (knowsSkill(active, 'huanggai_jie_kurou')) {
            // 界黄盖：限一次，弃 1 张最没用的牌换 3 张，还能让本阶段红杀不可闪
            if (!onceUsed('huanggai_kurou') && active.hp >= 2) {
                const fodder = [...hand].filter((c) => !isPeach(c))
                    .sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (fodder) {
                    const safe = active.hp > 2 || hand.some(isPeach)
                    offer('skill:kurou', safe ? 58 : 42, ['value'],
                        () => useSkill('huanggai_kurou', [], [fodder.id]), skillAction('huanggai_kurou', [], [fodder.id]))
                }
            }
        } else {
            // 主帅阵亡直接输，苦肉只在满血且手牌见底时换牌；前锋可放宽到 3 张手牌。
            const tunedSafety = experimentOn(active.faction, 'huanggai_kurou_safety')
            const tunedMore = experimentOn(active.faction, 'huanggai_kurou_more')
            const legacyKurou = active.hp > 2 && hand.length <= 2 && !hand.some(isPeach)
            let kurouOk = legacyKurou
            if (active.seatRole === SeatRole.COMMANDER && tunedSafety) {
                kurouOk = active.hp >= active.maxHp && hand.length <= 2 && !hand.some(isPeach)
            } else if (active.seatRole !== SeatRole.COMMANDER && tunedMore) {
                kurouOk = active.hp > 2 && hand.length <= 3 && !hand.some(isPeach)
            }
            if (kurouOk !== legacyKurou) {
                if (active.seatRole === SeatRole.COMMANDER && tunedSafety) noteExperiment('huanggai_kurou_safety')
                if (active.seatRole !== SeatRole.COMMANDER && tunedMore) noteExperiment('huanggai_kurou_more')
            }
            if (kurouOk) {
                offer('skill:kurou', 60 + (hand.length === 0 ? 8 : 0), ['value'],
                    () => {
                        const used = useSkill('huanggai_kurou')
                        if (used && active.seatRole === SeatRole.COMMANDER && tunedSafety) {
                            noteExperiment('huanggai_kurou_safety')
                        }
                        if (used && active.seatRole !== SeatRole.COMMANDER && tunedMore) {
                            noteExperiment('huanggai_kurou_more')
                        }
                        return used
                    })
            }
        }
    }
    // 涅槃（谋庞统）：限定技，弃置全部区域牌换 3 点体力、三张牌与【覆火】。
    // 手牌/装备不多（弃得少）或已受伤时发动；拿到的【覆火】能把后续伤害转成火焰。
    if (knowsSkill(active, 'pangtong_niepan') && !limitedUsed('pangtong_niepan')) {
        const npCards = hand.length
            + Object.values(active.equip ?? {}).filter(Boolean).length
            + active.judgeZone.length
        const npGain = 3 + (active.maxHp - active.hp) * 2 - npCards * 2
        if ((active.hp < active.maxHp || npCards <= 2) && npGain >= 0) {
            offer('skill:niepan', 44 + npGain, ['value', 'defense'],
                () => useSkill('pangtong_niepan'), skillAction('pangtong_niepan'))
        }
    }
    // 青囊（华佗）：弃一张手牌给已受伤的角色回复 1 点，敌方只在濒死边缘才救。
    // 青囊要弃一张牌，先【无中生有】补牌再青囊才有牌可弃、也不会把关键牌抵消掉。
    // 这里直接让位给过牌（cyclePending）：等换来的那张牌结算完再报价，而不是靠分数
    // 压过 draw_two——分数受 tempo.defense 与防具/座次加成影响，一旦过牌被别的候选
    // 顶掉，青囊就会抢先弃掉一张本来不用的牌。
    const qingnangPlan = pickQingnangPlan(active, self, state.generals, aiFaction, state.turnSerial)
    if (qingnangPlan && !cyclePending) {
        const qnTarget = state.generals[qingnangPlan.targetIndex]
        // 青囊要弃一张牌，报价压在 draw_two(90)/无中生有之下，让过牌先行；
        // 己方濒死时才允许顶到过牌之上（封顶 74）。过牌已经让位（cyclePending）时
        // 这段报价根本不会挂上，所以这里的上限只决定它和别的技能之间的次序。
        const qnBase = (qnTarget.faction === aiFaction ? 30 : 0) +
            (qnTarget.seatRole === SeatRole.COMMANDER ? 16 : 0) +
            (qnTarget.maxHp - qnTarget.hp) * 4
        const qnHeal = Math.min(qnBase, 74) + Math.min(tempo.defense, 12)
        offer('skill:qingnang', qnHeal,
            ['defense', 'value'],
            () => useSkill('huatuo_qingnang', [qingnangPlan.targetIndex], [qingnangPlan.cardId]),
            undefined,
            skillAction('huatuo_qingnang', [qingnangPlan.targetIndex], [qingnangPlan.cardId]))
    }

    // 制衡：每换掉一张废牌都是净收益，桃/闪不参与
    const zhihengSkill = knowsSkill(active, 'sunquan_jing_zhiheng') ? 'sunquan_jing_zhiheng' : 'sunquan_zhiheng'
    if (knowsSkill(active, zhihengSkill) && !onceUsed(zhihengSkill)) {
        const paid = [...new Set([...junkCardIds(hand, 3, active), ...surplusCardIds(hand)])].slice(0, 3)
        if (paid.length > 0) {
            offer('skill:zhiheng', 52 + paid.length * 8, ['value'],
                () => useSkill(zhihengSkill, [], paid))
        }
    }
    // 制衡（极略·神司马懿）：移去1枚“忍”换掉废牌
    if (knowsSkill(active, 'simayi_shen_zhiheng') && !onceUsed('simayi_shen_zhiheng')
        && (active.renjieMarks ?? 0) > 0) {
        const jlPaid = [...new Set([...junkCardIds(hand, 3, active), ...surplusCardIds(hand)])].slice(0, 3)
        if (jlPaid.length > 0) {
            offer('skill:simayi_shen_zhiheng', 50 + jlPaid.length * 8, ['value'],
                () => useSkill('simayi_shen_zhiheng', [], jlPaid))
        }
    }
    // 捷悟（族杨修）：让敌方手牌可见，之后展示摸牌
    if (knowsSkill(active, 'yangxiu_zu_jiewu') && !onceUsed('yangxiu_zu_jiewu')
        && active.jiewuTurn !== state.turnSerial) {
        const jwTarget = enemies[0]?.g
        if (jwTarget) {
            offer('skill:yangxiu_zu_jiewu', 30, ['value'],
                () => useSkill('yangxiu_zu_jiewu', [state.generals.indexOf(jwTarget)]), skillAction('yangxiu_zu_jiewu', [state.generals.indexOf(jwTarget)]))
        }
    }
    // 驳龙（族王凌）：交给其一张牌后视为雷【杀】
    if (knowsSkill(active, 'wangling_zu_bolong') && !onceUsed('wangling_zu_bolong') && hand.length >= 1
        && active.bolongPhaseKey !== currentPhaseKey(state)) {
        const blTarget = enemies[0]?.g
        if (blTarget) {
            offer('skill:wangling_zu_bolong', 34, ['value'],
                () => useSkill('wangling_zu_bolong', [state.generals.indexOf(blTarget)]), skillAction('wangling_zu_bolong', [state.generals.indexOf(blTarget)]))
        }
    }
    // 评鉴（界许劭）：不限次数，但只有访客里确实存在锁定/被动技时才报价（否则会被引擎拒绝）
    const pjjPickable = (active.yingmenVisitors ?? [])
        .some((id) => pingjianVisitorSkills(id).length > 0)
    if (knowsSkill(active, 'xushao_jie_pingjian') && pjjPickable) {
        offer('skill:xushao_jie_pingjian', 46, ['value'],
            () => useSkill('xushao_jie_pingjian'), skillAction('xushao_jie_pingjian'))
    }
    // 仁德：攒够 2 张换回血/牌差，优先给能吃下这类牌的队友
    const jieRende = knowsSkill(active, 'liubei_jie_rende')
    if ((knowsSkill(active, 'liubei_rende') || jieRende) && hand.length >= 2) {
        const rendeReceived = active.rendeReceivedThisPhase ?? []
        const rendeAllies = jieRende
            ? alliesButSelf.filter(({ index }) => !rendeReceived.includes(index))
            : alliesButSelf
        const rende = rendeOpportunity(active, rendeAllies.map(({ g }) => g), active.rendeHealedThisTurn)
        if (rende.trigger) {
            // 全是桃时不送：引擎要求至少一张给出牌，空 cardIds 会被整次拒绝
            const giftIds = [...hand].filter((c) => !isPeach(c))
                .sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2)
            // 按两张牌里更值钱的那张挑接收者
            const bestGift = giftIds[giftIds.length - 1]
            const receiver = giftIds.length === 2 ? giftReceiver(bestGift) : undefined
            const eligibleReceiver = receiver && rendeAllies.some(({ index }) => index === receiver.index)
                ? receiver : (useNeedGift ? undefined : rendeAllies[0])
            if (giftIds.length > 0 && eligibleReceiver) {
                const rendeSkill = jieRende ? 'liubei_jie_rende' : 'liubei_rende'
                offer('skill:rende', (rende.wantHeal ? 66 : 50) + cardFit(eligibleReceiver.g, bestGift) * 4, ['value'],
                    () => useSkill(rendeSkill, [eligibleReceiver.index], giftIds.map((c) => c.id)))
            }
        }
    }
    // 挑衅：目标空手时几乎无风险（只能弃牌）；界姜维可选范围外角色，对方只能弃牌
    if (knowsSkill(active, 'jiangwei_tiaoxin') && !onceUsed('jiangwei_tiaoxin')) {
        const tiaoxinJieAi = active.generalId === 'jiangwei_jie'
        const tiaoxinTarget = enemies.find(
            ({ g }) => g.hand.length === 0 && hasCard(g)
                && (tiaoxinJieAi || getAttackRange(g, active, state.generals).inRange)
        )
        if (tiaoxinTarget) {
            offer('skill:tiaoxin', 58 - backfire(tiaoxinTarget.g) * 0.5, ['control'],
                () => useSkill('jiangwei_tiaoxin', [tiaoxinTarget.index]), skillAction('jiangwei_tiaoxin', [tiaoxinTarget.index]))
        }
    }
    // 离间：弃一张废牌，令两名男性敌人决斗。
    // 结算等同 t2 对 t1 使用一张♠【决斗】，因此 t1 不能是【空城】【帷幕】【智迟】这类
    // 决斗打不进去的角色；否则引擎会整条驳回，白弃一张牌。
    if (knowsSkill(active, 'diaochan_lijian') && !onceUsed('diaochan_lijian')) {
        const males = enemies.filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male')
        // 虚拟【决斗】恒为♠（黑色），帷幕必定生效
        const duelableMales = males.filter(({ g }) => !blockedByKongcheng(g)
            && !(knowsSkill(g, 'jiaxu_weimu') || knowsSkill(g, 'jiaxu_sp_weimu'))
            && !zhichiImmuneNow(state, state.generals.indexOf(g)))
        const junkCard = [...hand].filter((c) => keepValue(c) <= 70).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (duelableMales.length >= 2 && junkCard) {
            offer('skill:lijian', 60, ['control'],
                () => useSkill('diaochan_lijian', [duelableMales[0].index, duelableMales[1].index], [junkCard.id]))
        }
    }
    // 侵凌（界刘封）：弃一张废牌视为使用【杀】；造成伤害则摸一张，否则弃置的牌置为“逆”
    if (knowsSkill(active, 'liufeng_qinling') && active.qinlingTurn !== state.turnSerial) {
        const qlFoe = inRangeFoes[0]
        const qlJunk = [...hand].filter((c) => keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (qlFoe && qlJunk && canAttack && !blockedByKongcheng(qlFoe.g)) {
            offer('skill:qinling', 56 + terms(qlFoe.g, { defense: 0.4 }), ['burst'],
                () => useSkill('liufeng_qinling', [qlFoe.index], [qlJunk.id]), skillAction('liufeng_qinling', [qlFoe.index], [qlJunk.id]))
        }
    }
    // 渐营②（界沮授）：弃一张废牌当基本牌使用，优先补一刀
    if (knowsSkill(active, 'jushou_jie_jianying')
        && active.jianyingUsePhase !== currentPhaseKey(state)) {
        const jyFoe = slashFoes[0]
        const jyJunk = [...hand].filter((c) => keepValue(c) <= 60)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (jyFoe && jyJunk && canAttack) {
            offer('skill:jianying_use', 44 + terms(jyFoe.g, { defense: 0.4 }), ['burst'],
                () => useSkill('jushou_jie_jianying', [], [jyJunk.id]), skillAction('jushou_jie_jianying', [], [jyJunk.id]))
        }
    }
    // 离魂（界貂蝉，巧计获得）：弃一张废牌并翻面，获得一名男性角色的所有手牌；
    // 该阶段结束要交还其体力值张牌，只有净赚牌差时才发动
    if (knowsSkill(active, 'diaochan_jie_lihun') && !onceUsed('diaochan_jie_lihun')) {
        const lhFoe = enemies
            .filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male' && g.hand.length > g.hp)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const lhJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (lhFoe && lhJunk) {
            offer('skill:lihun', 58 + (lhFoe.g.hand.length - lhFoe.g.hp) * 6, ['value', 'control'],
                () => useSkill('diaochan_jie_lihun', [lhFoe.index], [lhJunk.id]), skillAction('diaochan_jie_lihun', [lhFoe.index], [lhJunk.id]))
        }
    }
    // 明策：给队友一张“他能用出去”的牌，令其视为对敌方出杀
    if (knowsSkill(active, 'chengong_mingce') && !onceUsed('chengong_mingce')) {
        const gift = [...hand]
            .filter((c) => (c.category === CardCategory.EQUIPMENT ? keepValue(c) <= 60 : isSlash(c)))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const receiver = gift ? giftReceiver(gift) : undefined
        if (gift && receiver) {
            const slashTarget = enemies.find(({ g }) =>
                g.alive && !blockedByKongcheng(g) && getAttackRange(receiver.g, g, state.generals).inRange
            )
            const targetIndices = slashTarget ? [receiver.index, slashTarget.index] : [receiver.index]
            offer('skill:mingce', 54 + cardFit(receiver.g, gift) * 4 + (slashTarget ? 6 : 0), ['value'],
                () => useSkill('chengong_mingce', targetIndices, [gift.id]))
        }
    }
    // 激将（界刘备）：主帅请边锋出一张【杀】，视为自己使用一张无距离限制的普通【杀】。
    // 边锋手里有杀、目标在打击范围内（刘备无距离限制），残血/主帅目标优先
    if (knowsSkill(active, 'liubei_jie_jijiang') && active.seatRole === SeatRole.COMMANDER
        && !onceUsed('liubei_jie_jijiang') && canAttack) {
        const jjFlankHasSlash = allies.some(({ g }) => g !== active && g.seatRole !== SeatRole.COMMANDER
            && g.hand.some(c => isSlash(c)))
        const jjTarget = jjFlankHasSlash
            ? enemies.filter(({ g }) => g.alive && !blockedByKongcheng(g) && !zhichiImmuneNow(state, state.generals.indexOf(g)))
                .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length)[0]
            : undefined
        if (jjTarget) {
            offer('skill:jijiang', 50 + terms(jjTarget.g, { defense: 0.4 }), ['burst'],
                () => useSkill('liubei_jie_jijiang', [jjTarget.index]), skillAction('liubei_jie_jijiang', [jjTarget.index]))
        }
    }
    // 乱武：敌方普遍没牌且我方总血量占优才发动
    if (knowsSkill(active, 'jiaxu_luanwu') && !limitedUsed('jiaxu_luanwu')) {
        const enemyCards = enemies.reduce((sum, { g }) => sum + g.hand.length, 0)
        const myHp = allies.reduce((sum, { g }) => sum + g.hp, 0)
        const enemyHp = enemies.reduce((sum, { g }) => sum + g.hp, 0)
        if (enemies.length > 0 && enemyCards <= enemies.length && myHp >= enemyHp) {
            offer('skill:luanwu', 62, ['control'], () => useSkill('jiaxu_luanwu'), skillAction('jiaxu_luanwu'))
        }
    }
    // 潜龙③（SP曹髦）：四个门槛（2 / 5 / 10 / 15）都过了以后，多出来的“决”除了换牌没有别的用处；
    // 技能是随“决”数收回的，门槛没走完之前换牌等于把 ② 的技能换掉，所以只在 15 个以上时动
    if (knowsSkill(active, 'caomao_sp_qianlong') && (active.jueMarks ?? 0) > 15
        && active.qianlongJuePhase !== currentPhaseKey(state)) {
        offer('skill:qianlong', 34, ['value'], () => useSkill('caomao_sp_qianlong'),
            skillAction('caomao_sp_qianlong'))
    }
    // 决进（SP曹髦）：攒到 15 个“决”拿到限定技后，场上的【闪】【桃】【酒】够多就一次删干净
    if (knowsSkill(active, 'caomao_sp_juejin') && !limitedUsed('caomao_sp_juejin')) {
        const isJuejinCard = (c: { name?: string }) => c.name === BasicCardName.DODGE
            || c.name === BasicCardName.PEACH || c.name === BasicCardName.WINE
        let field = 0
        for (const { g } of [...allies, ...enemies]) {
            field += g.hand.filter(isJuejinCard).length
            for (const c of Object.values(g.equip ?? {})) if (c && isJuejinCard(c as any)) field++
        }
        if (field >= 8) {
            offer('skill:juejin', 68, ['control'], () => useSkill('caomao_sp_juejin'), skillAction('caomao_sp_juejin'))
        }
    }
    // 忠义（关羽）：给至多两名能用出【杀】的己方各放一张“忠义”牌——
    // 既是把废牌换成等量新牌的牌差，也给这些角色一次无视防具、伤害+1 的【杀】
    if (knowsSkill(active, 'guanyu_zhongyi') && !limitedUsed('guanyu_zhongyi')) {
        // 该角色接下来大概能打出几次杀（连弩/咆哮按两张封顶，转化技按可用牌数估）
        const slashPower = (g: GeneralView): number => {
            let count = g.hand.filter(isSlash).length
            if (knowsSkill(g, 'guanyu_wusheng') || knowsSkill(g, 'shenzhaoyun_longhun')) {
                count = Math.max(count, g.hand.filter(isRedCard).length)
            }
            if (knowsSkill(g, 'zhaoyun_longdan')) {
                count = Math.max(count, g.hand.filter(isDodge).length)
            }
            if (count === 0) return 0
            const multi = knowsSkill(g, 'zhangfei_paoxiao')
                || g.equip.weapon?.name === EquipmentCardName.CROSSBOW
            return multi ? Math.min(2, count) : 1
        }
        const zyCandidates = allies
            .filter(({ g }) => (g.zhongyiCards?.length ?? 0) === 0)
            .map((entry) => ({ ...entry, power: slashPower(entry.g) }))
            // 自己总要放（手牌里一定有杀路），队友只在确实能用出【杀】时放
            .filter((entry) => entry.index === self || entry.power > 0)
            .sort((a, b) => b.power - a.power)
        const zyCount = Math.min(zyCandidates.length, hand.length, 2)
        if (zyCount > 0) {
            const zyPicks = zyCandidates.slice(0, zyCount)
            const zyJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, zyCount)
            const zyScore = 40 + zyCount * 6 + Math.round(zyPicks.reduce((sum, p) => sum + p.power, 0) * 4)
            offer('skill:zhongyi', zyScore, ['value', 'burst'],
                () => useSkill('guanyu_zhongyi', zyPicks.map((p) => p.index), zyJunk.map((c) => c.id)),
                skillAction('guanyu_zhongyi', zyPicks.map((p) => p.index), zyJunk.map((c) => c.id)))
        }
    }
    // 奇袭 / 国色 / 断粮：把废牌转化为控制
    const blackJunk = [...hand]
        .filter((c) => isBlackCard(c) && keepValue(c) <= 70 && !slotAlreadyMatches(active, c, isBlackCard))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (knowsSkill(active, 'ganning_qixi') && blackJunk) {
        if (experimentOn(active.faction, 'ganning_qixi_targets', true)) {
            // 第一优先：拆队友（含自己）判定区的乐/兵粮，等于一次免费解控。
            const trouble = [{ index: self, g: active }, ...otherAllies.map((index) => ({ index, g: state.generals[index] }))]
                .find(({ g }) => g.judgeZone.some(isDelayedTrickInJudgeZone) && !blockedByWeimu(g, blackJunk))
            if (trouble) {
                offer('skill:qixi_ally', 78 + (trouble.g.seatRole === SeatRole.COMMANDER ? 8 : 0)
                    + (trouble.index === self ? 6 : 0), ['control'],
                    () => {
                        const used = useSkill('ganning_qixi', [trouble.index], [blackJunk.id])
                        if (used) noteExperiment('ganning_qixi_targets')
                        return used
                    })
            } else {
                // 敌方只拆实牌：只剩判定区时拆掉等于帮对手解乐/兵粮。
                const target = enemies
                    .filter(({ g }) => hasCard(g) && !blockedByWeimu(g, blackJunk))
                    .sort((a, b) => (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index))
                        || a.index - b.index)[0]
                if (target) {
                    const equipGain = (target.g.equip.armor ? 8 : 0) + (target.g.equip.weapon ? 5 : 0)
                        + (target.g.equip.plus_horse ? 5 : 0) + (target.g.equip.minus_horse ? 2 : 0)
                    offer('skill:qixi', 54 + equipGain + Math.min(8, knownRich(target.index) * 0.08), ['control'],
                        () => {
                            const used = useSkill('ganning_qixi', [target.index], [blackJunk.id])
                            if (used) noteExperiment('ganning_qixi_targets')
                            return used
                        })
                }
            }
        } else {
            const target = enemies
                .filter(({ g }) => !blockedByWeimu(g, blackJunk) && (hasCard(g) || g.judgeZone.length > 0))
                .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
            if (target) {
                offer('skill:qixi', 56 + (target.g.judgeZone.length > 0 ? 6 : 0), ['control'],
                    () => useSkill('ganning_qixi', [target.index], [blackJunk.id]), skillAction('ganning_qixi', [target.index], [blackJunk.id]))
            }
        }
    }
    const diamondJunk = [...hand]
        .filter((c) => c.suit === CardSuit.DIAMOND && keepValue(c) <= 70
            && !slotAlreadyMatches(active, c, (e) => e.suit === CardSuit.DIAMOND))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    // knowsSkill 按基础 id 匹配，界大乔也会命中基础版；两者结算口径不同（界版限一次且摸牌），
    // 由下面的界版分支接管，这里必须排除，否则会重复报价并被「本回合已使用过此技能」拒绝。
    if (knowsSkill(active, 'daqiao_guose') && !knowsSkill(active, 'daqiao_jie_guose') && diamondJunk) {
        const target = enemies.find(({ g }) => !g.abolishedJudgeZone
            && !g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
        if (target) {
            offer('skill:guose', 60 + terms(target.g, { defense: 0.3 }), ['control'],
                () => useSkill('daqiao_guose', [target.index], [diamondJunk.id]), skillAction('daqiao_guose', [target.index], [diamondJunk.id]))
        }
    }
    // 国色（界大乔）：♦牌当【乐不思蜀】，或弃♦牌拆场上的【乐不思蜀】；结算后摸一张
    if (knowsSkill(active, 'daqiao_jie_guose') && !onceUsed('daqiao_jie_guose') && diamondJunk) {
        const ourLe = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.alive && g.faction === active.faction
                && g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
        const jieGuoseTarget = enemies
            .find(({ g }) => !g.abolishedJudgeZone
                && !g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
        if (ourLe.length > 0) {
            offer('skill:guose_jie_discard', 70, ['control'],
                () => useSkill('daqiao_jie_guose_discard', [ourLe[0].index], [diamondJunk.id]))
        } else if (jieGuoseTarget) {
            offer('skill:guose_jie', 58 + terms(jieGuoseTarget.g, { defense: 0.3 }), ['control'],
                () => useSkill('daqiao_jie_guose', [jieGuoseTarget.index], [diamondJunk.id]), skillAction('daqiao_jie_guose', [jieGuoseTarget.index], [diamondJunk.id]))
        }
    }
    // 结姻（经典孙尚香）：弃两张手牌，令自己与一名受伤男性各回复1点。
    // 旧实现只接了界版，经典版整局不会发动；这里按“自己是否受伤 + 目标关键度”给分。
    // knowsSkill 按基础 id 匹配，界孙尚香也会命中经典【结姻】；两人结算口径不同（1 张 vs 2 张），
    // 由界版分支接管，这里必须排除，否则界孙尚香会拿两张牌去撞界版的单牌校验。
    if (knowsSkill(active, 'sunshangxiang_jieyin') && !knowsSkill(active, 'sunshangxiang_jie_jieyin')
        && !onceUsed('sunshangxiang_jieyin')
        && experimentOn(active.faction, 'ssx_jieyin', true)) {
        const jyTarget = alliesButSelf
            .filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male' && g.hp < g.maxHp)
            .sort((a, b) =>
                Number(b.g.seatRole === SeatRole.COMMANDER) - Number(a.g.seatRole === SeatRole.COMMANDER)
                || (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
                || a.g.hp - b.g.hp || a.index - b.index)[0]
        const payPool = hand.filter((c) => !isPeach(c)).sort((a, b) => keepValue(a) - keepValue(b))
        if (jyTarget && payPool.length >= 2) {
            const paid = payPool.slice(0, 2)
            const selfWounded = active.hp < active.maxHp
            const score = 48 + (selfWounded ? 14 : 0)
                + (jyTarget.g.seatRole === SeatRole.COMMANDER ? 8 : 0)
                + Math.min(8, (jyTarget.g.maxHp - jyTarget.g.hp) * 4)
                + (jyTarget.g.hp <= 1 ? 6 : 0)
                - (hand.length <= 2 ? 8 : 0)
            offer('skill:jieyin', score, ['value'],
                () => {
                    const used = useSkill('sunshangxiang_jieyin', [jyTarget.index], paid.map((c) => c.id))
                    if (used) noteExperiment('ssx_jieyin')
                    return used
                })
        }
    }
    // 结姻（界孙尚香）：弃一张牌换成“体力高者摸牌、体力低者回血”
    if (knowsSkill(active, 'sunshangxiang_jie_jieyin') && !onceUsed('sunshangxiang_jie_jieyin') && hand.length > 0) {
        const jyMale = alliesButSelf
            .filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male')
            .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp))[0]
        const jyCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (jyMale && jyCard && (active.hp !== jyMale.g.hp
            || active.hp < active.maxHp || jyMale.g.hp < jyMale.g.maxHp)) {
            const jyValue = (active.hp < active.maxHp ? 12 : 0) + (jyMale.g.maxHp - jyMale.g.hp) * 8 + 10
            offer('skill:jieyuan', jyValue, ['value'],
                () => useSkill('sunshangxiang_jie_jieyin', [jyMale.index], [jyCard.id]), skillAction('sunshangxiang_jie_jieyin', [jyMale.index], [jyCard.id]))
        }
    }
    // 矫诏：已声明的牌要打出去，否则这次发动就白费了
    if (active.jiaozhaoAs && active.jiaozhaoCardId) {
        const jzShown = active.hand.find((c) => c.id === active.jiaozhaoCardId)
        const jzFoe = inRangeFoes[0]
        if (jzShown) {
            const jzName = active.jiaozhaoAs
            if (jzName === 'peach' && active.hp < active.maxHp && active.hp <= 2) {
                offer('jiaozhao:peach', 58, ['value'], () => use(jzShown, []))
            } else if (jzName === 'wine' && wineReady && jzFoe && slashesInHand.length > 0) {
                offer('jiaozhao:wine', 60, ['burst'], () => use(jzShown, []))
            } else if (jzName === 'attack' && jzFoe && canAttack) {
                offer('jiaozhao:attack', 56 + terms(jzFoe.g, { defense: 0.4 }), ['burst'],
                    () => use(jzShown, [jzFoe.index]))
            } else if (jzName === 'draw_two') {
                offer('jiaozhao:draw_two', 50, ['value'], () => use(jzShown, []))
            } else if (jzName === 'dismantle' || jzName === 'steal' || jzName === 'duel') {
                const jzTarget = enemies.filter(({ g }) => hasCard(g) || g.judgeZone.length > 0)
                    .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
                if (jzTarget) {
                    offer('jiaozhao:trick', 54, ['control'], () => use(jzShown, [jzTarget.index]))
                }
            }
        }
    }
    // 矫诏（界郭皇后 / 司马懿-竞）：本阶段限一次当基本牌；修改一/二为每轮限一次的额外用法
    const jzJing = knowsSkill(active, 'simayi_jing_jiaozhao')
    if (jzJing) {
        const jzSkill = 'simayi_jing_jiaozhao'
        const jzRound = state.roundState?.roundNumber ?? 0
        const jzJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const jzUpgrade = active.jiaozhaoUpgrade ?? 0
        if (!onceUsed(jzSkill) && jzJunk) {
            offer('skill:jiaozhao_jie', 42, ['value'],
                () => useSkill(jzSkill, [], [jzJunk.id]))
        }
        if (jzUpgrade >= 1 && active.jiaozhaoMod1Round !== jzRound && jzJunk) {
            offer('skill:jiaozhao_jie_mod1', 38, ['value'],
                () => useSkill(`${jzSkill}_mod1`, [], [jzJunk.id]))
        }
        if (jzUpgrade >= 2 && active.jiaozhaoMod2Round !== jzRound && inRangeFoes.length > 0) {
            offer('skill:jiaozhao_jie_mod2', 52 + tempo.output, ['burst'],
                () => useSkill(`${jzSkill}_mod2`))
        }
    }
    // 断粮（徐晃 / 界徐晃）：两者同名不同规则，报价时必须带上各自真实的技能 id
    const duanliangId = knowsSkill(active, 'xuhuang_jie_duanliang') ? 'xuhuang_jie_duanliang'
        : knowsSkill(active, 'xuhuang_duanliang') ? 'xuhuang_duanliang' : undefined
    if (duanliangId) {
        const blackBasic = [...hand]
            .filter((c) => isBlackCard(c) && keepValue(c) <= 70 &&
                (c.category === CardCategory.BASIC || c.category === CardCategory.EQUIPMENT))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const target = enemies.find(({ g }) =>
            duanliangTargetLegal(active, g, getAttackRange(active, g, state.generals).distance))
        if (blackBasic && target) {
            offer('skill:duanliang', 56 + (target.g.hand.length <= 2 ? 8 : 0), ['control'],
                () => useSkill(duanliangId, [target.index], [blackBasic.id]))
        }
    }
    // 强袭（界典韦）：弃武器几乎无代价，掉血只在能斩杀时做
    if (knowsSkill(active, 'dianwei_jie_qiangxi') && (active.qiangxiUsesPhase ?? 0) < 2
        && active.hp > 1 && enemies.length > 0) {
        const usedTargets = active.qiangxiTargetsPhase ?? []
        const qiangxiTarget = enemies
            .filter(({ index }) => !usedTargets.includes(index))
            .sort((a, b) => (enemyTargetScore(state, b.g) - backfire(b.g)) - (enemyTargetScore(state, a.g) - backfire(a.g)))[0]
        if (qiangxiTarget) {
            const junkWeapon = equippedCards(active).find(c => c.equipSlot === EquipSlot.WEAPON && keepValue(c) <= 70)
            const paidIds = junkWeapon ? [junkWeapon.id] : []
            const score = junkWeapon ? 62 : (qiangxiTarget.g.hp <= 1 ? 58 : 42)
            offer('skill:qiangxi', score - backfire(qiangxiTarget.g) * 0.5, ['burst', 'control'],
                () => useSkill('dianwei_jie_qiangxi', [qiangxiTarget.index], paidIds))
        }
    }
    // 强易（斗地主地主技）：整局一次，换走敌方一张手牌再还一张废牌
    if (knowsSkill(active, 'doudizhu_qiangyi') && state.mode === GameMode.DOUDIZHU
        && !(active.usedLimitedSkills ?? []).includes('doudizhu_qiangyi')) {
        const qyVictim = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const qyGive = [...hand].filter(c => keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 整局限一次，早用早收益：换牌不消耗出【杀】次数，手牌越多的敌人越值得换
        if (qyVictim && qyGive) {
            offer('skill:doudizhu_qiangyi', 64 + (qyVictim.g.hand.length >= 4 ? 4 : 0), ['control', 'value'],
                () => useSkill('doudizhu_qiangyi', [qyVictim.index]), skillAction('doudizhu_qiangyi', [qyVictim.index]))
        }
    }
    // 立牧（刘焉）：判定区没有牌时，用一张废牌换回复与“无距离/次数限制”
    if (knowsSkill(active, 'liuyan_limu') && !active.limuUsedPhase
        && active.judgeZone.length === 0 && !active.abolishedJudgeZone && hand.length >= 2
        && (active.hp < active.maxHp || hand.some(isSlash))) {
        const limuJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (limuJunk) {
            offer('skill:limu', active.hp < active.maxHp ? 58 : 46, ['value', 'burst'],
                () => useSkill('liuyan_limu', [], [limuJunk.id]), skillAction('liuyan_limu', [], [limuJunk.id]))
        }
    }
    // 慎行（顾雍）：手牌溢出时弃两张废牌摸一张
    const shenxingId = knowsSkill(active, 'guyong_jie_shenxing') ? 'guyong_jie_shenxing'
        : knowsSkill(active, 'guyong_shenxing') ? 'guyong_shenxing' : undefined
    if (shenxingId && hand.length >= 5) {
        const shenxingCards = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2)
        if (shenxingCards.length === 2) {
            offer('skill:shenxing', 38, ['value'],
                () => useSkill(shenxingId, [], shenxingCards.map(c => c.id)))
        }
    }
    // 战绝（刘谌）：手牌不多时把全部手牌当【决斗】，本阶段最多换两次摸牌
    if (!skillBlockedReason(active, 'liuchen_zhanjue', {
        turnSerial: state.turnSerial, roundNumber: state.roundState?.roundNumber ?? 0,
    })
        && (active.zhanjueDrawnThisPhase ?? 0) < 2
        && hand.length >= 1 && hand.length <= 2 && enemies.length > 0) {
        const zhanjueTarget = enemies
            .filter(({ g }) => g.hand.length > 0 || !knowsSkill(g, 'zhugeliang_kongcheng'))
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (zhanjueTarget && zhanjueTarget.g.hand.length <= 2) {
            offer('skill:zhanjue', 46 + (hand.length <= 1 ? 8 : 0), ['burst'],
                () => useSkill('liuchen_zhanjue', [zhanjueTarget.index]), skillAction('liuchen_zhanjue', [zhanjueTarget.index]))
        }
    }
    // 势斩（界华雄）：让缺杀的敌人对自己发起决斗，每阶段至多两次
    if (knowsSkill(active, 'huaxiong_shizhan')
        && active.skillsUsedThisTurn.filter(id => id === 'huaxiong_shizhan').length < 2
        && active.hp >= 2 && enemies.length > 0) {
        const shizhanTarget = enemies
            .filter(({ g }) => g.hand.length <= 1)
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
        if (shizhanTarget) {
            offer('skill:shizhan', 44, ['burst'],
                () => useSkill('huaxiong_shizhan', [shizhanTarget.index]), skillAction('huaxiong_shizhan', [shizhanTarget.index]))
        }
    }
    // 椎锋（文鸯）：失去1点体力视为使用【决斗】，每阶段至多两次
    if (!skillBlockedReason(active, 'wenyang_zhuifeng', {
        turnSerial: state.turnSerial, roundNumber: state.roundState?.roundNumber ?? 0,
    })
        && active.skillsUsedThisTurn.filter(id => id === 'wenyang_zhuifeng').length < 2
        && active.hp >= 2 && enemies.length > 0) {
        const zhuifengTarget = enemies
            .filter(({ g }) => g.hand.filter(isSlash).length <= 1)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (zhuifengTarget) {
            offer('skill:zhuifeng', 40, ['burst'],
                () => useSkill('wenyang_zhuifeng', [zhuifengTarget.index]), skillAction('wenyang_zhuifeng', [zhuifengTarget.index]))
        }
    }
    // 奇谋（魏延限定技）：血量充足时用体力换距离与杀次数
    if (knowsSkill(active, 'weiyan_qimou') && !limitedUsed('weiyan_qimou')
        && active.hp >= 3 && enemies.length > 0) {
        offer('skill:qimou', 52, ['burst'], () => useSkill('weiyan_qimou', []), skillAction('weiyan_qimou', []))
    }
    // ── 新增武将（田畴 / 高览 / 崔琰）主动技 ──
    // 善刀（田畴）：各取一张牌置顶，视为对这些人【五谷丰登】、对其余角色【万箭齐发】
    // 判定区的牌不属于角色，目标只算有手牌/装备的人
    const shandaoEligible = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
    if (knowsSkill(active, 'tianchou_shandao') && !active.shandaoUsedPhase
        && shandaoEligible.length >= 2) {
        const shandaoPick = [...shandaoEligible]
            .sort((a, b) => Number(isEnemy(state, b.g, playerId)) - Number(isEnemy(state, a.g, playerId)))
            .slice(0, 2)
        if (shandaoPick.length > 0) {
            offer('skill:shandao', 56 + shandaoPick.filter(({ g }) => isEnemy(state, g, playerId)).length * 4,
                ['value', 'control'],
                () => useSkill('tianchou_shandao', shandaoPick.map(({ i }) => i)))
        }
    }
    // 峻攻（高览）：X 递增，本阶段第一次（弃 1 张）最划算；没有合法【杀】目标时不发动
    const jungongFoes = virtualSlashTargetIndices(state, active)
        .filter(i => isEnemy(state, state.generals[i], playerId))
    if (jungongFoes.length > 0
        && !skillBlockedReason(active, 'gaolan_jungong', {
            turnSerial: state.turnSerial, roundNumber: state.roundState?.roundNumber ?? 0,
        })
        && (active.jungongCount ?? 0) === 0) {
        const jungongJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (jungongJunk) {
            offer('skill:jungong', 50 + (active.hp > 2 ? 4 : 0), ['burst'],
                () => useSkill('gaolan_jungong', []), skillAction('gaolan_jungong', []))
        }
    }
    // 尊嫡（崔琰）：弃一张废牌判定，黑则目标摸三张、红则移装备
    if (knowsSkill(active, 'cuiyan_zundi') && !active.zundiUsedPhase && hand.length >= 2) {
        const zundiCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (zundiCost) {
            offer('skill:zundi', 44, ['value'], () => useSkill('cuiyan_zundi', [self], [zundiCost.id]), skillAction('cuiyan_zundi', [self], [zundiCost.id]))
        }
    }
    // 玄注（陆凯）：置一张废牌，视为使用一张【杀】或单目标锦囊
    if (knowsSkill(active, 'lukai_xuanzhu') && active.xuanzhuTurn !== state.turnSerial
        && hand.length >= 2 && enemies.length > 0 && lukaiXuanzhuUsable(state, active)) {
        offer('skill:xuanzhu', 48 + (active.xuanzhuYang === false ? 2 : 0), ['burst', 'value'],
            () => useSkill('lukai_xuanzhu', []), skillAction('lukai_xuanzhu', []))
    }
    // 克己（谋吕蒙）：觉醒前叠护甲。体力≥3 时用失血项换 2 点护甲，否则弃一张废牌
    if (knowsSkill(active, 'lvmeng_mou_keji') && !active.awakened) {
        const kejiPhase = currentPhaseKey(state)
        if (active.kejiAiPhase !== kejiPhase) {
            const kejiJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
            const kejiLoseHp = active.hp >= 3 && (active.armorPoints ?? 0) < 3
            if (kejiLoseHp || kejiJunk) {
                offer('skill:keji', kejiLoseHp ? 38 : 32, ['defense'], () => {
                    active.kejiAiPhase = kejiPhase
                    return useSkill('lvmeng_mou_keji', [], kejiLoseHp ? [] : [kejiJunk!.id])
                })
            }
        }
    }
    // 定叛（步骘）：敌方装备区有牌时，逼其二选一（掉装备或收回装备挨1点伤害）
    // 出牌阶段限 X 次（X = 敌对存活人数），超过的次数引擎会驳回，这里先按同一口径挡住
    const dpKey = currentPhaseKey(state)
    const dpUsed = active.dingpanPhase === dpKey ? (active.dingpanCount ?? 0) : 0
    if (knowsSkill(active, 'buzhi_dingpan') && enemies.length > 0 && dpUsed < enemies.length) {
        const dpTarget = enemies.find(({ g }) => Object.values(g.equip ?? {}).some((c) => !!c))
        if (dpTarget) {
            offer('skill:dingpan', 34 + (dpTarget.g.hp <= 1 ? 8 : 0), ['value'], () =>
                useSkill('buzhi_dingpan', [dpTarget.index], []),
            skillAction('buzhi_dingpan', [dpTarget.index], []))
        }
    }
    // 斩钉（族吴班）：手里有废牌、够得到敌人时，把废牌转换成【杀】
    if (knowsSkill(active, 'wuban_zu_zhanding') && hand.length > 0) {
        const zdTarget = enemies.find(({ g }) => getAttackRange(active, g, state.generals).inRange)
        const zdJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (zdTarget && zdJunk && keepValue(zdJunk) <= 8) {
            offer('skill:zhanding', 30, ['burst'], () =>
                useSkill('wuban_zu_zhanding', [zdTarget.index], [zdJunk.id]),
            skillAction('wuban_zu_zhanding', [zdTarget.index], [zdJunk.id]))
        }
    }
    // 竭逐（朱绩）：把手牌弃到「全场唯一手牌数」后换一张多目标【杀】。
    // 只有能弃出至少 1 张、且敌人够多（X>=2）时才值；弃到 0 张等于白丢回合。
    if (knowsSkill(active, 'zhuji_jiezhu') && active.jiezhuTurn !== state.turnSerial && enemies.length > 0) {
        const others = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== state.generals.indexOf(active))
            .map(({ g }) => g.hand.length)
        let jzTarget = active.hand.length
        while (jzTarget > 0 && others.includes(jzTarget)) jzTarget--
        const jzDrop = active.hand.length - jzTarget
        const jzFoes = enemies.filter(({ g }) => g.alive).length
        if (jzDrop >= 1 && jzFoes >= 1) {
            const jzScore = 26 + Math.min(3, jzDrop) * 6 + (jzFoes >= jzDrop ? 6 : 0)
            offer('skill:jiezhu', jzScore, ['burst'], () =>
                useSkill('zhuji_jiezhu', [], []), skillAction('zhuji_jiezhu', [], []))
        }
    }
    // 还施③（朱绩）：非濒死时用不了【酒】，那就把它重铸掉
    if (knowsSkill(active, 'zhuji_huanshi')) {
        const hsWine = hand.find((c) => c.name === BasicCardName.WINE)
        if (hsWine) {
            offer('skill:huanshi_jiu', 24, ['value'], () =>
                useSkill('zhuji_huanshi', [], [hsWine.id]), skillAction('zhuji_huanshi', [], [hsWine.id]))
        }
    }
    // 卸尾（管亥）：两张废牌换一张【杀】
    if (knowsSkill(active, 'guanhai_xiewan') && hand.length >= 3) {
        const xwTarget = enemies.find(({ g }) => getAttackRange(active, g, state.generals).inRange)
        const xwCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2).map(c => c.id)
        if (xwTarget && xwCost.length === 2) {
            offer('skill:xiewan', 28, ['burst'], () => useSkill('guanhai_xiewan', [], xwCost))
        }
    }
    // 诱阙（管亥）：有♠“饵”时拼点，逼没赢的一方弃掉大牌
    if (knowsSkill(active, 'guanhai_youque')
        && (active.erCards ?? []).some(c => c.suit === CardSuit.SPADE)) {
        const yqTarget = enemies.find(({ g }) => g.hand.length > 0)
        if (yqTarget) offer('skill:youque', 32, ['value'], () => useSkill('guanhai_youque', [], []))
    }
    // 相谶（张裕）：白拿一个技能（回合结束时失去）；出牌阶段限一次，体力变化后引擎会清阶段键
    if (knowsSkill(active, 'zhangyu_xiangchen')
        && active.zhangyuPhaseKey !== currentPhaseKey(state)) {
        offer('skill:xiangchen', 36, ['value'], () => useSkill('zhangyu_xiangchen', [], []))
    }
    // 待劳（谋陆逊）：手里的牌一张都用不出去时，摸两张并结束回合
    if (knowsSkill(active, 'luxun_mou_dailao') && hand.length > 0
        && usableCardIds(state, active.playerId).length === 0) {
        offer('skill:dailao', 45, ['value'], () => useSkill('luxun_mou_dailao', [], []))
    }
    // 据守（谋曹仁）：正面朝上时翻面换护甲；装备区的牌“改为使用”等于白拿护甲
    if (knowsSkill(active, 'caoren_mou_jushou') && !active.flipped
        && !active.skillsUsedThisTurn.includes('caoren_mou_jushou')
        && (active.armorPoints ?? 0) < 3) {
        const jushouEquipIds = Object.values(active.equip ?? {})
            .filter((c): c is Card => !!c)
            .sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, 1)
            .map(c => c.id)
        const jushouHandIds = hand
            .filter(c => c.category !== CardCategory.EQUIPMENT)
            .sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, 2 - jushouEquipIds.length)
            .map(c => c.id)
        const jushouIds = [...jushouEquipIds, ...jushouHandIds]
        if (jushouIds.length > 0 && (hand.length > active.hp || jushouEquipIds.length > 0)) {
            offer('skill:jushou', 34, ['defense'], () => useSkill('caoren_mou_jushou', [], jushouIds))
        }
    }
    // 领戍（谋淳于琼）：本回合未造成/受到伤害时，把非基本牌当【杀】/【桃】
    if (knowsSkill(active, 'chunyuqiong_mou_lingshu')
        && active.lingshuAiTurn !== state.turnSerial
        && (active.damageDealtThisTurn ?? 0) === 0 && (active.damageTakenThisTurn ?? 0) === 0) {
        const lingshuCard = [...hand]
            .filter(c => c.category !== CardCategory.BASIC)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const lingshuFoe = enemies.find(({ g }) =>
            getAttackRange(active, g, state.generals).inRange)
        if (lingshuCard && (lingshuFoe || active.hp < active.maxHp)) {
            offer('skill:lingshu', 44, ['burst', 'value'], () => {
                active.lingshuAiTurn = state.turnSerial
                return useSkill('chunyuqiong_mou_lingshu',
                    lingshuFoe ? [lingshuFoe.index] : [], [lingshuCard.id])
            })
        }
    }
    // 文灿（郤正）：令敌人弃牌，或换掉对其的距离与次数限制
    if (knowsSkill(active, 'xizheng_wenkan') && !active.wenkanUsedPhase && enemies.length > 0) {
        offer('skill:wenkan', 46, ['control'], () => useSkill('xizheng_wenkan', []), skillAction('xizheng_wenkan', []))
    }
    // 佐军（谋沮授）：给自己摸三张，随后由自己决定标记蓄牌或失去体力用牌
    if (knowsSkill(active, 'jushou_mou_zuojun')
        && !active.skillsUsedThisTurn.includes('jushou_mou_zuojun')) {
        offer('skill:zuojun', 46, ['value'], () => useSkill('jushou_mou_zuojun', [self]), skillAction('jushou_mou_zuojun', [self]))
    }
    // 烬灭（承许攸）：魏势力时对手牌多于自己的敌人使用无限制火【杀】
    if (knowsSkill(active, 'xuyou_cheng_jinmie') && kingdomOf(active) === 'wei'
        && !active.skillsUsedThisTurn.includes('xuyou_cheng_jinmie')
        && enemies.some(({ g }) => g.hand.length > active.hand.length)) {
        const jinmieFoe = enemies
            .filter(({ g }) => g.hand.length > active.hand.length)
            .sort((a, b) => (b.g.hand.length - b.g.hp) - (a.g.hand.length - a.g.hp))[0]
        if (jinmieFoe) {
            offer('skill:jinmie', 54, ['burst'], () => useSkill('xuyou_cheng_jinmie', [jinmieFoe.index]), skillAction('xuyou_cheng_jinmie', [jinmieFoe.index]))
        }
    }
    // 轻袭（承许攸）：群势力时弃至与敌方手牌数相同，换取无视距离次数的刺【杀】
    if (knowsSkill(active, 'xuyou_cheng_qingxi') && kingdomOf(active) === 'qun'
        && hand.length > 1) {
        const qingxiFoe = enemies
            .filter(({ g, index }) => g.hand.length < active.hand.length
                && !(active.qingxiTargets ?? []).includes(index))
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (qingxiFoe) {
            offer('skill:qingxi', 50, ['burst'], () => useSkill('xuyou_cheng_qingxi', [qingxiFoe.index]), skillAction('xuyou_cheng_qingxi', [qingxiFoe.index]))
        }
    }
    // 飞军（王平）：弃废牌，令敌方交牌或弃其装备
    if (knowsSkill(active, 'wangping_feijun') && active.feijunPhaseKey !== currentPhaseKey(state)
        && hand.length >= 2) {
        const feijunCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const feijunTarget = enemies.find(({ g }) =>
            g.alive && (g.hand.length > active.hand.length
                || equippedCards(g).length > equippedCards(active).length))
        if (feijunTarget) {
            const score = equippedCards(feijunTarget.g).length > 0 ? 60 : 48
            offer('skill:feijun', score, ['control'],
                () => useSkill('wangping_feijun', [feijunTarget.index], [feijunCard.id]), skillAction('wangping_feijun', [feijunTarget.index], [feijunCard.id]))
        }
    }
    // ── 乱斗版第十批主动技 ──
    // 峻刑（满宠）：弃废牌，令手牌最多的敌人弃等量牌并失血或翻面
    if (knowsSkill(active, 'manchong_junxing') && !onceUsed('manchong_junxing')
        && hand.length >= 2 && enemies.length > 0) {
        const junxingTarget = [...enemies].sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        offer('skill:junxing', 56, ['control'],
            () => useSkill('manchong_junxing', [junxingTarget.index]), skillAction('manchong_junxing', [junxingTarget.index]))
    }
    // 抚蛮（马忠）：把废牌交给队友，令其视为使用【杀】
    if (knowsSkill(active, 'mazhong_fuman') && hand.length >= 1 && alliesButSelf.length > 0) {
        const fumanCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const fumanTarget = [...alliesButSelf]
            .filter(({ index }) => !(active.fumanTargetsPhase ?? []).includes(index))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (fumanTarget) {
            offer('skill:fuman', 44, ['value'],
                () => useSkill('mazhong_fuman', [fumanTarget.index], [fumanCard.id]), skillAction('mazhong_fuman', [fumanTarget.index], [fumanCard.id]))
        }
    }
    // 剑合（张华）：重铸同名牌/装备，令敌人重铸或受雷电伤害
    if (knowsSkill(active, 'zhanghua_jianhe') && enemies.length > 0) {
        const equipPair = hand.filter(c => c.category === CardCategory.EQUIPMENT).slice(0, 2)
        let jianhePair = equipPair.length === 2 ? equipPair : undefined
        if (!jianhePair) {
            const byName = new Map<string, Card[]>()
            for (const c of hand) {
                const arr = byName.get(c.name) ?? []
                arr.push(c)
                byName.set(c.name, arr)
            }
            for (const arr of byName.values()) {
                if (arr.length >= 2) { jianhePair = arr.slice(0, 2); break }
            }
        }
        if (jianhePair) {
            const jianheTarget = enemies.find(({ index }) =>
                !(active.jianheTargetsPhase ?? []).includes(index))
            if (jianheTarget) {
                const pairIds = jianhePair.map(c => c.id)
                offer('skill:jianhe', 50, ['control'],
                    () => useSkill('zhanghua_jianhe', [jianheTarget.index], pairIds))
            }
        }
    }
    // 自固（势孙綝）：弃废牌，获得装备
    if (knowsSkill(active, 'sunchen_zigu') && active.ziguTurn !== state.turnSerial
        && hand.length >= 1) {
        const ziguCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const ziguTarget = enemies.find(({ g }) => equippedCards(g).length > 0)
        if (ziguTarget || equippedCards(active).length > 0) {
            offer('skill:zigu', 48, ['value'],
                () => useSkill('sunchen_zigu',
                    ziguTarget ? [ziguTarget.index] : [], [ziguCard.id]))
        }
    }
    // 强峙（郑浑）：弃置双方共三张牌
    if (knowsSkill(active, 'zhenghun_qiangzhi') && active.qiangzhiTurn !== state.turnSerial
        && hand.length >= 1 && enemies.length > 0) {
        const qiangzhiTarget = enemies.find(({ g }) =>
            g.hand.length + equippedCards(g).length >= 1)
        if (qiangzhiTarget) {
            offer('skill:qiangzhi', 54, ['control'],
                () => useSkill('zhenghun_qiangzhi', [qiangzhiTarget.index]), skillAction('zhenghun_qiangzhi', [qiangzhiTarget.index]))
        }
    }
    // 移荣（族吴苋）：手牌偏离上限时调整
    if (knowsSkill(active, 'wuxian_zu_yirong') && (active.yirongUsesPhase ?? 0) < 2
        && hand.length !== getHandLimit(active)) {
        offer('skill:yirong', 40, ['value'], () => useSkill('wuxian_zu_yirong', []), skillAction('wuxian_zu_yirong', []))
    }
    // 蛮王（SP孟获）：弃废牌依次执行收益项；已持有叛侵时只为回血再发动
    if (knowsSkill(active, 'menghuo_sp_manwang') && hand.length >= 2) {
        const mwJunk = junkCardIds(hand, 4, active)
        const mwWounded = active.hp < active.maxHp
        // 未持有叛侵：先拿 1 项（获得叛侵，本阶段弃掉的牌正好当叛侵的燃料）；
        // 已持有叛侵：只有在能凑够 3 项回血时才再发动，避免“弃1摸1”空转
        const mwCount = mwWounded && mwJunk.length >= 3
            ? 3
            : (active.panqinOwned ? 0 : (mwJunk.length >= 1 ? 1 : 0))
        if (mwCount > 0 && hand.length > mwCount) {
            const mwIds = mwJunk.slice(0, mwCount)
            const mwScore = 42 + (mwWounded ? 8 : 0) + (active.panqinOwned ? 0 : 6)
            offer('skill:manwang', mwScore, ['value', 'defense'],
                () => useSkill('menghuo_sp_manwang', [], mwIds))
        }
    }
    // 谏计（黄权）：让最缺牌的队友摸一张并尝试使用
    if (knowsSkill(active, 'huangquan_jianji') && !onceUsed('huangquan_jianji')) {
        const jianjiTarget = [...alliesButSelf].sort(
            (a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        if (jianjiTarget) {
            offer('skill:jianji', 52, ['value'],
                () => useSkill('huangquan_jianji', [jianjiTarget.index]), skillAction('huangquan_jianji', [jianjiTarget.index]))
        }
    }
    // 尚义（蒋钦）：用最没用的牌换敌方一张手牌，并看清其手牌
    if (knowsSkill(active, 'jiangqin_shangyi') && !onceUsed('jiangqin_shangyi') && hand.length >= 2) {
        const shangyiCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const shangyiTarget = [...enemies]
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (shangyiTarget && shangyiCard) {
            offer('skill:shangyi', 54, ['control'],
                () => useSkill('jiangqin_shangyi', [shangyiTarget.index], [shangyiCard.id]), skillAction('jiangqin_shangyi', [shangyiTarget.index], [shangyiCard.id]))
        }
    }
    // 反间（界周瑜）：把最没用的牌塞给敌方，逼迫其弃牌或失血
    if (knowsSkill(active, 'zhouyu_jie_fanjian') && !onceUsed('zhouyu_jie_fanjian')
        && hand.length >= 1 && enemies.length > 0) {
        const fanjianCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        offer('skill:fanjian', 58, ['control'],
            () => useSkill('zhouyu_jie_fanjian', [enemies[0].index], [fanjianCard.id]))
    }
    // 奋迅（丁奉 / 界丁奉）：拉近与远处敌人的距离；界版没有「未造成伤害则弃牌」的代价
    const fenxunId = knowsSkill(active, 'dingfeng_jie_fenxun') ? 'dingfeng_jie_fenxun'
        : knowsSkill(active, 'dingfeng_fenxun') ? 'dingfeng_fenxun' : undefined
    if (fenxunId && !onceUsed(fenxunId) && hand.some(isSlash) && state.attackUsedThisTurn === 0
        && (fenxunId === 'dingfeng_jie_fenxun' || hand.length >= 2)) {
        const fenxunTarget = enemies.find(({ g }) => g.alive && distanceTo(state, active, g) > 1)
        if (fenxunTarget) {
            const fenxunCost = fenxunId === 'dingfeng_jie_fenxun'
                ? []
                : [[...hand].sort((a, b) => keepValue(a) - keepValue(b))[0].id]
            offer('skill:fenxun', 44, ['control'],
                () => useSkill(fenxunId, [fenxunTarget.index], fenxunCost), skillAction(fenxunId, [fenxunTarget.index], fenxunCost))
        }
    }
    // 黩武（诸葛恪）：按目标体力付牌换 1 点伤害，只在能斩杀或目标极残时划算
    if (!skillBlockedReason(active, 'zhugeke_duwu', {
        turnSerial: state.turnSerial, roundNumber: state.roundState?.roundNumber ?? 0,
    }) && hand.length >= 2) {
        const duwuTarget = enemies
            .filter(({ g }) => g.alive && g.hp >= 1 && g.hp <= hand.length &&
                getAttackRange(active, g, state.generals).inRange)
            .sort((a, b) => a.g.hp - b.g.hp || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (duwuTarget) {
            const duwuCards = [...hand].sort((a, b) => keepValue(a) - keepValue(b))
                .slice(0, duwuTarget.g.hp).map(c => c.id)
            const lethal = duwuTarget.g.hp <= 1
            offer('skill:duwu', lethal ? 62 : 34 - duwuTarget.g.hp * 3, ['burst'],
                () => useSkill('zhugeke_duwu', [duwuTarget.index], duwuCards))
        }
    }
    // 献州（蔡夫人限定技）：把装备区交给最需要牌的队友
    if (knowsSkill(active, 'caifuren_xianzhou') && !limitedUsed('caifuren_xianzhou')
        && equippedCards(active).length > 0) {
        const xianzhouAlly = giftReceiver(equippedCards(active)[0])
        if (xianzhouAlly) {
            offer('skill:xianzhou', 42, ['value'],
                () => useSkill('caifuren_xianzhou', [xianzhouAlly.index]), skillAction('caifuren_xianzhou', [xianzhouAlly.index]))
        }
    }
    // 急袭（邓艾）：用“田”当顺手牵羊，优先顺有装备/判定区牌的敌人
    if (knowsSkill(active, 'dengai_jixi') && (active.generalPile?.length ?? 0) > 0) {
        const jixiTarget = enemies
            .filter(({ g }) => g.alive && distanceTo(state, active, g) <= 1 &&
                (g.hand.length > 0 || equippedCards(g).length > 0)
                // 急袭视为【顺手牵羊】：贾诩的帷幕会让引擎直接拒绝整个技能
                && !(knowsSkill(g, 'jiaxu_weimu') || knowsSkill(g, 'jiaxu_sp_weimu')))
            .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
        if (jixiTarget) {
            offer('skill:jixi', 56, ['control'], () => useSkill('dengai_jixi', [jixiTarget.index]), skillAction('dengai_jixi', [jixiTarget.index]))
        }
    }
    // 奇策（荀攸）：视为【决斗】，拼点资源够才用
    if (knowsSkill(active, 'xunyou_qice') && !onceUsed('xunyou_qice')
        && hand.length >= 2 && enemies.length > 0) {
        const qiceTarget = enemies
            .find(({ g }) => g.alive && !blockedByKongcheng(g) && !(knowsSkill(g, 'jiaxu_weimu') || knowsSkill(g, 'jiaxu_sp_weimu')) &&
                hand.filter(isSlash).length >= Math.ceil(expectedSlashes(g.hand.length) + 1))
        if (qiceTarget) {
            offer('skill:qice', 60, ['burst'], () => useSkill('xunyou_qice', [qiceTarget.index]), skillAction('xunyou_qice', [qiceTarget.index]))
        }
    }

    // 承启（族钟繇）：至少两张手牌当一张牌名字数不大于 X 的基本牌或普通锦囊
    if (knowsSkill(active, 'zhongyao_zu_chengqi') && hand.length >= 3) {
        const cqCost = junkCardIds(hand, 2)
        if (cqCost.length >= 2) {
            offer('skill:chengqi', 42, ['value'],
                () => useSkill('zhongyao_zu_chengqi', [], cqCost))
        }
    }
    // 抚循（族王浑）：拿走手牌最多的敌人的一张牌
    if (knowsSkill(active, 'wanghun_zu_fuxun') && !onceUsed('wanghun_zu_fuxun')) {
        const fuxunTarget = enemies
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (fuxunTarget) {
            offer('skill:fuxun', 44, ['control'],
                () => useSkill('wanghun_zu_fuxun', [fuxunTarget.index]), skillAction('wanghun_zu_fuxun', [fuxunTarget.index]))
        }
    }
    // 求心（族王沦）：有敌人就声明，后续视为锦囊/杀
    if (knowsSkill(active, 'wanglun_zu_qiuxin') && !onceUsed('wanglun_zu_qiuxin') && enemies.length > 0) {
        const qiuxinTarget = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (qiuxinTarget) {
            offer('skill:qiuxin', 43, ['control'],
                () => useSkill('wanglun_zu_qiuxin', [qiuxinTarget.index]), skillAction('wanglun_zu_qiuxin', [qiuxinTarget.index]))
        }
    }
    // 离论（族王广）：手里有本回合未重铸过的同名牌才发动
    if (knowsSkill(active, 'wangguang_zu_lilun') && active.lilunPhaseKey !== currentPhaseKey(state) && hand.length >= 2) {
        const lilunUsed = active.lilunTurn === state.turnSerial
            ? new Set(active.lilunNames ?? [])
            : new Set<string>()
        const nameCounts = new Map<string, number>()
        for (const card of hand) {
            const key = String(card.name)
            nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
        }
        const hasPair = [...nameCounts.entries()].some(([name, count]) => count >= 2 && !lilunUsed.has(name))
        if (hasPair) offer('skill:lilun', 40, ['value'], () => useSkill('wangguang_zu_lilun', []), skillAction('wangguang_zu_lilun', []))
    }
    // 烈誓（族荀采）：有零代价选项就发动；否则在体力充足且判定区未废除时先废除判定区。
    // 技能本身不限次，但「缺闪或缺杀」几乎长期成立，不自己限一次就会在同一回合反复发动
    // （自对弈 seed 8005 曾因此跑到 6 万步仍未结束）。
    if (knowsSkill(active, 'xuncai_zu_lieshi') && !onceUsed('xuncai_zu_lieshi')) {
        const ownDodge = hand.filter(c => c.name === BasicCardName.DODGE).length
        const ownSlash = hand.filter(isSlash).length
        if (ownDodge === 0 || ownSlash === 0) {
            offer('skill:lieshi', 44, ['control'], () => useSkill('xuncai_zu_lieshi', []), skillAction('xuncai_zu_lieshi', []))
        } else if (active.hp >= 3 && !active.abolishedJudgeZone) {
            offer('skill:lieshi', 32, ['control'], () => useSkill('xuncai_zu_lieshi', []), skillAction('xuncai_zu_lieshi', []))
        }
    }
    // 奇策（族荀攸·百出授予）：所有手牌当【决斗】，手里杀够多才用
    if (knowsSkill(active, 'xunyou_zu_qice') && !onceUsed('xunyou_zu_qice')
        && hand.length >= 2 && enemies.length > 0) {
        const zqTarget = enemies
            .find(({ g }) => g.alive && !blockedByKongcheng(g) && !(knowsSkill(g, 'jiaxu_weimu') || knowsSkill(g, 'jiaxu_sp_weimu')) &&
                hand.filter(isSlash).length >= Math.ceil(expectedSlashes(g.hand.length) + 1))
        if (zqTarget) {
            offer('skill:qice_zu', 58, ['burst'], () => useSkill('xunyou_zu_qice', [zqTarget.index]), skillAction('xunyou_zu_qice', [zqTarget.index]))
        }
    }

    // ── 乱斗版新增主动技能 ──
    if (knowsSkill(active, 'xuyou_chenglue') && !onceUsed('xuyou_chenglue') && hand.length >= 2
        && junkCardIds(hand, 1).length > 0) {
        offer('skill:chenglue', 50, ['value'], () => useSkill('xuyou_chenglue', []), skillAction('xuyou_chenglue', []))
    }
    if (knowsSkill(active, 'handang_gongqi') && !onceUsed('handang_gongqi')) {
        const gongqiJunk = junkCardIds(hand, 1)
        const hasDistantTarget = enemies.some(({ g }) => g.alive && !getAttackRange(active, g, state.generals).inRange)
        if (gongqiJunk.length > 0 && hand.some(isSlash) && hasDistantTarget) {
            offer('skill:gongqi', 62, ['burst'], () => useSkill('handang_gongqi', [], gongqiJunk))
        }
    }
    if (knowsSkill(active, 'handang_jiefan') && !limitedUsed('handang_jiefan')) {
        const jiefanPlan = pickJiefanTarget(state.generals, active.faction, (targetIdx) =>
            state.generals.filter((e) => e.alive && isEnemy(state, e, playerId)
                && getAttackRange(e, state.generals[targetIdx], state.generals).inRange).length)
        if (jiefanPlan) {
            offer('skill:jiefan', 54 + jiefanPlan.enemies * 4, ['control'],
                () => useSkill('handang_jiefan', [jiefanPlan.targetIndex]), skillAction('handang_jiefan', [jiefanPlan.targetIndex]))
        }
    }
    // 散谣（界马谡）：弃 N 张对 N 名“除自己以外体力值最大”的角色各 1 点伤害
    if (knowsSkill(active, 'masu_sanyao') && enemies.length > 0
        && !active.skillsUsedThisTurn.includes('masu_sanyao')) {
        const syOthers = state.generals.filter((g) => g.alive && g !== active)
        if (syOthers.length > 0) {
            const syTopHp = Math.max(...syOthers.map((g) => g.hp))
            const syTopAlive = syOthers.filter((g) => g.hp === syTopHp)
            const syFoeCount = syTopAlive.filter((g) => isEnemy(state, g, playerId)).length
            const syJunk = junkCardIds(hand, Math.max(1, Math.min(syFoeCount, hand.length)))
            if (syFoeCount > 0 && syJunk.length > 0) {
                const syTargets = syTopAlive
                    .map((g) => ({ g, index: state.generals.indexOf(g) }))
                    .filter(({ g }) => isEnemy(state, g, playerId))
                    .slice(0, syJunk.length)
                    .map(({ index }) => index)
                offer('skill:sanyao', 52 + syTargets.length * 6, ['burst'],
                    () => useSkill('masu_sanyao', syTargets, syJunk))
            }
        }
    }
    if (knowsSkill(active, 'cenhun_jishe') && active.hp > 1 && hand.length <= active.hp
        && getHandLimit(active) > 0) {
        offer('skill:jishe', 30, ['value'], () => useSkill('cenhun_jishe', []), skillAction('cenhun_jishe', []))
    }
    if (knowsSkill(active, 'xiahoushi_yanyu') && (active.yanyuRecast ?? 0) < 2
        && hand.filter(isSlash).length >= 2) {
        const spareSlash = [...hand].filter(isSlash).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (spareSlash) {
            offer('skill:yanyu', 44, ['value'], () => useSkill('xiahoushi_yanyu', [], [spareSlash.id]), skillAction('xiahoushi_yanyu', [], [spareSlash.id]))
        }
    }
    if (knowsSkill(active, 'gongsunyuan_huaiyi') && !onceUsed('gongsunyuan_huaiyi') && hand.length >= 2) {
        const huaiyiRed = hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        if (huaiyiRed > 0 && huaiyiRed < hand.length) {
            offer('skill:huaiyi', 47, ['value'], () => useSkill('gongsunyuan_huaiyi', []), skillAction('gongsunyuan_huaiyi', []))
        }
    }

    // ── 乱斗版扩展（五）：新增武将主动技 ──
    // 排异（界钟会）：移去一张“权”，敌方受1点伤害（手牌多则再执行另一项）
    if (knowsSkill(active, 'zhonghui_paiyi')
        && (active.generalPile?.length ?? 0) > 0
        && (active.paiyiUsesPhase ?? 0) < (active.paiyiLimitPhase ?? 1)) {
        const pyTarget = enemies[0]
        if (pyTarget) {
            const pyLethal = pyTarget.g.hp <= 1
            offer('skill:paiyi', 56 + (pyLethal ? 30 : 0) + focusBias(pyTarget.index), ['burst', 'control'],
                () => useSkill('zhonghui_paiyi', [pyTarget.index]), skillAction('zhonghui_paiyi', [pyTarget.index]))
        }
    }
    // 翦灭（界张春华）：与敌方各弃一种颜色的手牌
    if (knowsSkill(active, 'zhangchunhua_jianmie') && !onceUsed('zhangchunhua_jianmie')) {
        const jmTarget = enemies
            .filter(({ g }) => g.hand.length >= 2)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (jmTarget) {
            offer('skill:zhangchunhua_jianmie', 46 + Math.min(12, jmTarget.g.hand.length * 2), ['control'],
                () => useSkill('zhangchunhua_jianmie', [jmTarget.index]), skillAction('zhangchunhua_jianmie', [jmTarget.index]))
        }
    }
    // 胆守（界朱然）：每项限一次，按场面挑一个目标执行
    if (knowsSkill(active, 'zhuran_danshou')
        && hand.length + equippedCards(active).length > 0 && (active.danshouItems?.length ?? 0) < 4) {
        const dsItems = active.danshouItems ?? []
        const dsFoe = enemies.find(({ g }) => g.alive)
        const dsLethal = !!dsFoe && dsFoe.g.hp <= 1 && !dsItems.includes(3)
        if (dsFoe) {
            offer('skill:danshou', 50 + (dsLethal ? 30 : 0) + focusBias(dsFoe.index), ['burst', 'control'],
                () => useSkill('zhuran_danshou', [dsFoe.index]), skillAction('zhuran_danshou', [dsFoe.index]))
        } else {
            offer('skill:danshou', 34, ['value'], () => useSkill('zhuran_danshou', [self]), skillAction('zhuran_danshou', [self]))
        }
    }
    // 资援（糜竺）：把手牌凑成13点交给受伤的队友
    if (knowsSkill(active, 'mizhu_ziyuan') && !onceUsed('mizhu_ziyuan')) {
        const zyReach: boolean[] = new Array(14).fill(false)
        zyReach[0] = true
        for (const c of hand) {
            for (let v = 13; v >= c.value; v--) {
                if (zyReach[v - c.value]) zyReach[v] = true
            }
        }
        const zyAlly = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => g.alive && g.hp < g.maxHp)
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
        if (zyReach[13] && zyAlly) {
            offer('skill:ziyuan', 50 + (zyAlly.g.hp <= 1 ? 20 : 0), ['value', 'defense'],
                () => useSkill('mizhu_ziyuan', [zyAlly.index]), skillAction('mizhu_ziyuan', [zyAlly.index]))
        }
    }
    // 明鉴（曹叡）：把所有手牌交给队友，为其下回合加成
    if (knowsSkill(active, 'caorui_mingjian') && !onceUsed('caorui_mingjian') && hand.length >= 2) {
        const mjCard = [...hand].sort((a, b) => keepValue(b) - keepValue(a))[0]
        const mjAlly = useNeedGift
            ? giftReceiver(mjCard)
            : otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => g.alive)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (mjAlly) {
            offer('skill:mingjian', 40 + hand.length * 3, ['value'],
                () => useSkill('caorui_mingjian', [mjAlly.index]), skillAction('caorui_mingjian', [mjAlly.index]))
        }
    }

    // 装备按收益窗口穿：防御装在集火窗口前，武器只在扩到新目标或进入爆发时提前。
    // 顶替规则：新装备比旧装备高 20 分以上才换，不因为“新装备更好”就换。
    const equipCards = hand.filter((c) => c.category === CardCategory.EQUIPMENT && c.equipSlot)
    const needFire = hand.some((c) => c.name === BasicCardName.FIRE_SLASH || c.name === TrickCardName.FIRE_ATTACK)
    const enemyFire = state.discard.some((c) =>
        c.name === BasicCardName.FIRE_SLASH || c.name === TrickCardName.FIRE_ATTACK)
    const aoeHeavy = enemies.filter(({ g }) => g.hand.length >= 3).length >= 2
    const equipCtx = (card: Card) => ({
        active,
        tempo,
        slashes: slashesInHand.length,
        reachGain: enemies.some(({ g }) => {
            const before = getAttackRange(active, g, state.generals).inRange
            const after = getAttackRange(
                { ...active, equip: { ...active.equip, [card.equipSlot!]: card } } as typeof active,
                g, state.generals,
            ).inRange
            return !before && after
        }),
        burst: killWindow || wantsChainFirst,
        enemyFire,
        aoeHeavy,
        needFire,
        targetArmor: enemies.some(({ g }) => !!g.equip.armor),
        targetHorse: enemies.some(({ g }) => !!(g.equip.plus_horse || g.equip.minus_horse)),
        targetBare: enemies.some(({ g }) => g.hand.length === 0),
        targetOppositeGender: enemies.some(({ g }) =>
            getGeneralById(g.generalId)?.gender !== getGeneralById(active.generalId)?.gender),
    })
    for (const card of equipCards) {
        const slot = card.equipSlot!
        const score = equipmentScore(card, equipCtx(card))
        const current = active.equip[slot]
        if (current && score - equipmentScore(current, equipCtx(current)) <= 20) continue
        const plans: PlanKind[] = slot === EquipSlot.WEAPON ? ['burst'] : ['defense']
        const key = slot === EquipSlot.WEAPON ? 'equip_weapon'
            : slot === EquipSlot.ARMOR ? 'equip_armor'
                : slot === EquipSlot.PLUS_HORSE ? 'equip_plus_horse' : 'equip_minus_horse'
        offer(key, score, plans, () => use(card, []))
    }

    // 破坏手牌：目标是集火对象且手里还有牌时，先用杀逼闪/掉血，再跟拆/顺收掉剩下的关键牌。
    // 拆/顺仍保留给非集火目标，避免为了“先杀”把控制打偏。
    const hasHandDisrupt = hand.some((c) => c.name === TrickCardName.DISMANTLE || c.name === TrickCardName.STEAL)
    const disruptFoe = hasHandDisrupt && strategy.focusIndex >= 0
        ? enemies.find(({ index, g }) => index === strategy.focusIndex && g.hand.length >= 2)
        : undefined

    // 层 1：即时的拆顺手跟在延时控制之后——拆桥不受距离限制，通常先打
    // 拆牌收益：先拆最影响后续集火的那张（+1 马 > 防具 > 判定区 > 手牌）
    const dismantleGain = (target: GeneralView, index: number): number => {
        let gain = 0
        if (target.equip.plus_horse) gain += index === strategy.focusIndex ? 10 : 6
        if (target.equip.armor) gain += 6
        if (target.judgeZone.some(isDelayedTrickInJudgeZone)) gain += 8
        gain += Math.min(4, Math.max(0, 3 - target.hand.length))
        return gain
    }
    const dismantle = hand.find((c) => c.name === TrickCardName.DISMANTLE)
    if (dismantle) {
        const allyTrouble = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .find(({ g }) => g.judgeZone.some(isDelayedTrickInJudgeZone) && !blockedByWeimu(g, dismantle))
        if (allyTrouble) {
            offer('dismantle_ally', BASE_SCORE.dismantle + 30, ['control'],
                () => use(dismantle, [allyTrouble.index]))
        }
        // 不选只剩判定区牌的敌人：拆掉敌方判定区的乐/兵粮等于帮了对手
        const dismantleTargets = enemies
            .filter(({ g }) => hasCard(g) && !blockedByWeimu(g, dismantle))
            .sort((a, b) => (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index)) ||
                a.index - b.index)
        const dismantlePick = (disruptFoe
            ? dismantleTargets.find(({ index }) => index === disruptFoe.index)
            : undefined) ?? dismantleTargets[0]
        if (dismantlePick) {
            const value = estimateAction({
                preset: BASE_SCORE.dismantle,
                gain: dismantleGain(dismantlePick.g, dismantlePick.index),
                risk: disruptFoe && dismantlePick.index === disruptFoe.index ? 10 : 0,
                strategic: (hand.some((c) => c.name === TrickCardName.STEAL) ? 8 : 0) +
                    (slashesInHand.length > 0 ? 6 : 0) +
                    terms(dismantlePick.g, { defense: dodgeRisk(dismantlePick.g) * 0.4 }),
            })
            offer('dismantle', value.immediate, ['control'],
                () => use(dismantle, [dismantlePick.index]), value,
                { kind: 'card', cardId: dismantle.id, targetIndices: [dismantlePick.index] })
        }
    }
    const steal = hand.find((c) => c.name === TrickCardName.STEAL)
    if (steal) {
        const stealTargets = enemies
            .filter(({ g }) => hasCard(g) && !blockedByWeimu(g, steal) &&
                (knowsSkill(active, 'huangyueying_qicai') || distanceTo(state, active, g) <= 1))
            .sort((a, b) => (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index)) ||
                a.index - b.index)
        const stealPick = (disruptFoe
            ? stealTargets.find(({ index }) => index === disruptFoe.index)
            : undefined) ?? stealTargets[0]
        if (stealPick) {
            // 收益：偷到一张的平均价值；明牌多、手牌少的目标更容易偷到关键牌
            const averageValue = cardRiches(stealPick.g) / Math.max(1, stealPick.g.hand.length)
            const value = estimateAction({
                preset: BASE_SCORE.steal,
                gain: Math.min(14, 4 + Math.round(averageValue)),
                risk: disruptFoe && stealPick.index === disruptFoe.index ? 10 : 0,
                strategic: (slashesInHand.length > 0 ? 6 : 0) +
                    terms(stealPick.g, { defense: dodgeRisk(stealPick.g) * 0.4 }),
            })
            offer('steal', value.immediate, ['control'], () => use(steal, [stealPick.index]), value,
                { kind: 'card', cardId: steal.id, targetIndices: [stealPick.index] })
        }
        // 顺队友只用来替他拆判定区的乐/兵粮：拿队友手牌是零和交换，还会暴露他的牌
        const allyTrouble = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => knowsSkill(active, 'huangyueying_qicai') || distanceTo(state, active, g) <= 1)
            .find(({ g }) => !blockedByWeimu(g, steal) &&
                g.judgeZone.some(isDelayedTrickInJudgeZone))
        if (allyTrouble) {
            offer('steal_ally', BASE_SCORE.steal + 30, ['control'], () => use(steal, [allyTrouble.index]),
                undefined, { kind: 'card', cardId: steal.id, targetIndices: [allyTrouble.index] })
        }
    }

    // 层 3：不消耗杀次数的输出先打，杀留到最后
    const mySlashes = slashesInHand.length
    const duel = hand.find((c) => c.name === TrickCardName.DUEL)
    if (duel) {
        // 对手手里已知的杀直接算数：明牌没杀时这一决斗几乎白拿。
        // 门槛只留 predictDuel 的胜面：斩杀线的决斗路径用的是同一个判据，
        // 这里再额外加条件（例如“自己手里得有杀”）会让斩杀线声称能杀、候选却整条不报价
        // （自对弈 seed 3 step 160：对方只剩一张【无懈】，我方无杀，决斗必胜却不报价）。
        const duelTarget = enemies
            .filter(({ g }) => !blockedByKongcheng(g) && !blockedByWeimu(g, duel) &&
                predictDuel(state, playerId, mySlashes, g).winChance >= 0.6)
            // 能靠决斗直接收人时优先收人，其次看期望伤害
            .sort((a, b) => {
                const oa = predictDuel(state, playerId, mySlashes, a.g)
                const ob = predictDuel(state, playerId, mySlashes, b.g)
                const weight = (entry: typeof a, outlook: typeof oa) => {
                    if (!useDamageAppetite || entry.g.hp <= outlook.expectedDamage) return 1
                    return damageSeverity(entry.g, { state, source: active, card: duel }) / 14
                }
                const va = (a.g.hp <= 1 ? 20 : 0) + oa.expectedDamage * weight(a, oa)
                const vb = (b.g.hp <= 1 ? 20 : 0) + ob.expectedDamage * weight(b, ob)
                return vb - va || a.index - b.index
            })[0]
        if (duelTarget) {
            const outlook = predictDuel(state, playerId, mySlashes, duelTarget.g)
            // 斩杀期望：锦囊伤害还要过敌方无懈这一层，默认关闭时只看决斗本身的胜面
            const killChance = duelTarget.g.hp <= 1
                ? (useKillExpectimax
                    ? outlook.winChance * (1 - responseOdds(state, playerId, duelTarget.index, { trick: true }).negate)
                    : outlook.winChance)
                : 0
            const backfire = useDamageAppetite && duelTarget.g.hp > outlook.expectedDamage
                ? Math.max(0, 14 - damageSeverity(duelTarget.g, {
                    state, source: active, card: duel,
                })) * outlook.expectedDamage
                : 0
            const value = estimateAction({
                preset: BASE_SCORE.duel,
                gain: Math.max(0, Math.round(outlook.expectedDamage * 6 - backfire)),
                risk: strategy.enemySaving ? 8 : 0,
                strategic: tempo.output +
                    terms(duelTarget.g, { defense: (1 - outlook.winChance) * 0.5, killChance }),
            })
            offer('duel', value.immediate, ['burst', 'value'], () => use(duel, [duelTarget.index]), value,
                { kind: 'card', cardId: duel.id, targetIndices: [duelTarget.index] })
        }
    }
    // 群体锦囊：按双方期望掉血估算净收益，只有净赚（或持平但有后续）才开
    const aoeEstimate = (kind: 'barbarians' | 'arrows', card: Card): ActionEstimate | null => {
        if (useTeamAoe) {
            noteExperiment('aoe_team_value')
            // 逐目标判响应/免疫/卖血收益；自己人主帅可能被打死时直接不开
            const aoe = evaluateAoe(state, playerId, kind, card, self)
            if (aoe.allImmune || aoe.expectedHits < 0.05) return null
            if (aoe.ownCommanderLethal > 0.01) return null
            if (aoe.score <= 0
                && !(aoe.score === 0 && enemies.length > otherAllies.length && hand.length >= 3)) return null
            return estimateAction({
                preset: kind === 'barbarians' ? BASE_SCORE.barbarians : BASE_SCORE.arrows,
                gain: Math.min(120, Math.round(aoe.score)),
                risk: Math.round(negateRisk(state, playerId) * 6),
                strategic: (aggressive ? 3 : 0) + Math.round(aoe.enemyCommanderLethal * 12),
            })
        }
        const aoe = predictAoe(state, playerId, kind)
        // 能直接打死「阵亡即结束对局」的角色时，净收益不再是准入门槛：这一发赢下整局。
        // 只看敌方：自己的主帅被这一发打死反而是负收益，仍走下面的净收益判断。
        // 必须同时满足“确实只剩 1 血”“不被藤甲/帷幕等免疫”“可能没有响应”，
        // 否则任何满血敌方主帅都会被当成可斩杀，AOE 直接拿到 +120 的保底分。
        const wins = state.generals.some((g, index) => g.alive && g.faction !== state.players[playerId]?.faction
            && g.hp <= 1
            && !aoeImmune(state, g, kind, card)
            && killEndsGame(state, index)
            && 1 - guessHand(state, playerId, index).atLeastOne(
                kind === 'barbarians' ? 'slash' : 'dodge') > 0)
        if (aoe.net < 0 && !wins) return null
        if (aoe.net === 0 && !wins && !(enemies.length > otherAllies.length && hand.length >= 3)) return null
        return estimateAction({
            preset: kind === 'barbarians' ? BASE_SCORE.barbarians : BASE_SCORE.arrows,
            gain: wins ? 120 : Math.round(aoe.net * 14),
            risk: Math.round(negateRisk(state, playerId) * 6),
            strategic: wins ? 60 : aggressive ? 3 : 0,
        })
    }
    const barbarians = hand.find((c) => c.name === TrickCardName.BARBARIANS)
    if (barbarians) {
        const value = aoeEstimate('barbarians', barbarians)
        if (value) {
            const direction = pickDirection(state, self, false)
            offer('barbarians', value.immediate, ['value'],
                () => use(barbarians, [], { direction }), value,
                { kind: 'card', cardId: barbarians.id, targetIndices: [], extra: { direction } })
        }
    }
    const arrows = hand.find((c) => c.name === TrickCardName.ARROWS)
    if (arrows) {
        const value = aoeEstimate('arrows', arrows)
        if (value) {
            const direction = pickDirection(state, self, false)
            offer('arrows', value.immediate, ['value'],
                () => use(arrows, [], { direction }), value,
                { kind: 'card', cardId: arrows.id, targetIndices: [], extra: { direction } })
        }
    }
    const fireAttack = hand.find((c) => c.name === TrickCardName.FIRE_ATTACK)
    if (fireAttack) {
        // 火攻要先看对方展示的牌，再弃一张同花色手牌：
        // 已知明牌的花色是确定命中，未知部分按手牌数与花色覆盖估
        const mySuits = new Set(hand.map((c) => c.suit))
        const suitCover = mySuits.size / 4
        const fireTargets = enemies
            .filter(({ g }) => g.hand.length > 0 && !blockedByWeimu(g, fireAttack))
            .map((entry) => {
                const guess = guessByIndex.get(entry.index) ?? guessHand(state, playerId, entry.index)
                const guaranteed = [...knownSuits(state, entry.index)].some((suit) => mySuits.has(suit))
                const chance = guaranteed ? 1 : guess.unknown === 0 ? 0 :
                    1 - Math.pow(1 - suitCover, guess.unknown)
                const severity = useDamageAppetite && entry.g.hp > 1
                    ? damageSeverity(entry.g, { state, source: active, card: fireAttack, nature: 'fire' })
                    : 14
                const chain = entry.g.chained
                    ? chainSplashValue(state, active, entry.index, 1, 'fire')
                    : 0
                return { ...entry, chance, severity: severity + chain, chain }
            })
            .sort((a, b) => {
                const sa = a.chance * (a.severity / 14) + (a.g.hp <= 1 ? 0.3 : 0)
                const sb = b.chance * (b.severity / 14) + (b.g.hp <= 1 ? 0.3 : 0)
                return sb - sa || a.index - b.index
            })
        const fireTarget = fireTargets[0]
        // 火攻要弃一张同花色牌才命中：命中率不足一半、或手牌太少（付完就没防御）时不赌
        if (fireTarget && fireTarget.chance >= 0.5 && hand.length >= 3) {
            const backfire = fireTarget.g.hp > 1
                ? Math.max(0, 14 - fireTarget.severity) * fireTarget.chance
                : 0
            const value = estimateAction({
                preset: BASE_SCORE.fire_attack,
                gain: Math.max(0, Math.round(fireTarget.chance * (24 + fireTarget.chain) - backfire)),
                risk: 0,
                strategic: tempo.output +
                    terms(fireTarget.g, { defense: (1 - fireTarget.chance) * 0.4 }),
            })
            offer('fire_attack', value.immediate, ['burst', 'value'],
                () => use(fireAttack, [fireTarget.index]), value,
                { kind: 'card', cardId: fireAttack.id, targetIndices: [fireTarget.index] })
        }
    }

    // ── 爬塔模式专属锦囊（加牌池）──
    // 这六张牌只会出现在爬塔共用牌堆里，报价只依赖公开信息（装备区、手牌数、体力）
    const rogueTrickOk = (card: Card) => (entry: { index: number; g: GeneralView }) =>
        !blockedByWeimu(entry.g, card)
    const equipCountOf = (g: GeneralView): number => Object.values(g.equip).filter(Boolean).length

    const binglin = hand.find((c) => c.name === TrickCardName.BINGLIN)
    if (binglin) {
        // 牌堆顶四张里约四分之一的【杀】：目标越怕挨杀越值得打
        const foe = enemies.filter(rogueTrickOk(binglin))
            .sort((a, b) => (b.g.hp - a.g.hp) || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.binglin,
                gain: 10,
                risk: 0,
                strategic: tempo.output + terms(foe.g, { defense: dodgeRisk(foe.g) * 0.3 }),
            })
            offer('binglin', value.immediate, ['burst'], () => use(binglin, [foe.index]), value,
                { kind: 'card', cardId: binglin.id, targetIndices: [foe.index] })
        }
    }

    const chuyi = hand.find((c) => c.name === TrickCardName.CHUYI)
    if (chuyi) {
        // 花色不同即造成 1 点伤害：四分之三命中，优先收残血
        const foe = enemies.filter(rogueTrickOk(chuyi))
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.chuyi,
                gain: foe.g.hp <= 1 ? 40 : 12,
                risk: 0,
                strategic: tempo.output,
            })
            offer('chuyi', value.immediate, ['value'], () => use(chuyi, [foe.index]), value,
                { kind: 'card', cardId: chuyi.id, targetIndices: [foe.index] })
        }
    }

    const shushang = hand.find((c) => c.name === TrickCardName.SHUSHANG)
    if (shushang) {
        // 弃两张废牌换两张：只有手里确实压着废牌、或手牌溢出时才划算
        const junk = hand.filter((c) => c.id !== shushang.id)
            .sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, 2)
        const worthCycling = junk.length > 0
            && (keepValue(junk[0]) <= 55 || hand.length >= getHandLimit(active))
        if (worthCycling) {
            const value = estimateAction({ preset: BASE_SCORE.shushang, gain: 8, risk: 0, strategic: 0 })
            offer('shushang', value.immediate, ['value'], () => use(shushang, []), value)
        }
    }

    const shuiyan = hand.find((c) => c.name === TrickCardName.SHUIYAN)
    if (shuiyan) {
        // 逼目标在「丢掉全部装备」与「掉 1 点血」之间二选一，装备越多的目标越亏
        const foe = enemies.filter(rogueTrickOk(shuiyan))
            .filter(({ g }) => equipCountOf(g) > 0)
            .sort((a, b) => equipCountOf(b.g) - equipCountOf(a.g) || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.shuiyan,
                gain: 8 + equipCountOf(foe.g) * 6,
                risk: 0,
                strategic: tempo.output,
            })
            offer('shuiyan', value.immediate, ['control'], () => use(shuiyan, [foe.index]), value,
                { kind: 'card', cardId: shuiyan.id, targetIndices: [foe.index] })
        }
    }

    const chenhuo = hand.find((c) => c.name === TrickCardName.CHENHUO)
    if (chenhuo) {
        // 交牌还是掉血由目标自己选：对手牌多、血少的敌人最难受
        const foe = enemies.filter(rogueTrickOk(chenhuo))
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.chenhuo,
                gain: foe.g.hp <= 1 ? 40 : 14,
                risk: 0,
                strategic: tempo.output,
            })
            offer('chenhuo', value.immediate, ['value'], () => use(chenhuo, [foe.index]), value,
                { kind: 'card', cardId: chenhuo.id, targetIndices: [foe.index] })
        }
    }

    const tuixin = hand.find((c) => c.name === TrickCardName.TUIXIN)
    if (tuixin) {
        // 拿目标装备区的牌再还手牌：只在目标有装备、且自己有富余手牌时做
        const qicaiRange = knowsSkill(active, 'huangyueying_qicai')
        const foe = enemies.filter(rogueTrickOk(tuixin))
            .filter(({ g }) => hasCard(g) && equipCountOf(g) > 0)
            .filter(({ g }) => qicaiRange || distanceTo(state, active, g) <= 1)
            .sort((a, b) => equipCountOf(b.g) - equipCountOf(a.g) || a.index - b.index)[0]
        if (foe && hand.length >= 3) {
            const value = estimateAction({
                preset: BASE_SCORE.tuixin,
                gain: 6 + equipCountOf(foe.g) * 5,
                risk: 0,
                strategic: tempo.output,
            })
            offer('tuixin', value.immediate, ['control'], () => use(tuixin, [foe.index]), value,
                { kind: 'card', cardId: tuixin.id, targetIndices: [foe.index] })
        }
    }

    // 层 2：斩杀准备——酒只在下一张杀值得加伤时喝，分数高于杀以保证先喝。
    // 集火目标且酒杀大概率命中时不再限制对方体力；手牌溢出时酒本来也要弃，喝掉换伤害。
    const handLimit = getHandLimit(active)
    const wineWorthTarget = (g: GeneralView): boolean => {
        // 没有武器时攻击范围只有 1：够不到的目标这一刀落空，酒就是白喝。
        // 集火目标也一样——够不到就是够不到，交给下面的命中率判断没有意义。
        if (!active.equip.weapon && !getAttackRange(active, g, state.generals).inRange) return false
        const sample = slashesInHand[0]
        const normalDamage = sample ? slashDamageAgainst(state, active, g, sample) : 1
        const wineDamage = sample ? slashDamageAgainst(state, active, g, sample, 1) : 2
        if (wineDamage <= normalDamage) return false // 白银狮子把酒杀压回 1 点
        if (g.hp <= wineDamage) return true
        // 满血卖血将挨这一下本来就想触发技能，酒杀只会把收益送给他
        if (useDamageAppetite && damageAppetite(g) >= 0.5) return false
        const idx = state.generals.indexOf(g)
        const hit = sample
            ? predictSlash(g, sample, {
                damage: wineDamage,
                ignoresArmor: active.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD,
                dodgeChance: handDodgeChance(state, playerId, idx),
            }).hitChance
            : 0
        if (idx === strategy.focusIndex && hit >= 0.65) return true
        if (hand.length > handLimit) return true
        return g.hp <= 3 && g.hand.length === 0 && !g.equip.armor && hit >= 0.99
    }
    // 还施（朱绩）：非濒死时引擎不接受【酒】，干脆不报价（重铸那条单独报）
    const hsWineBlocked = knowsSkill(active, 'zhuji_huanshi') && active.hp > 0
    if (wineReady && canAttack && slashesInHand.length > 0 && !cyclePending && !hsWineBlocked) {
        const worthWine = inRangeFoes.some(({ g }) => wineWorthTarget(g))
        if (worthWine) {
            offer('wine', BASE_SCORE.wine + 60 + tempo.burst, ['burst'], () => use(wineCard, [self]))
        }
    }

    // 长醉（严夫人）：手牌里没有真【酒】时，拿装备牌当【酒】——反正这个回合的每一刀都吃酒
    if (!wineCard && canAttack && slashesInHand.length > 0
        && knowsSkill(active, 'yanfuren_changzui')
        && wineUsableThisTurn(state, active)) {
        const equipWine = hand.find((c) => c.category === CardCategory.EQUIPMENT)
        const worthEquipWine = !!equipWine && inRangeFoes.some(({ g }) => wineWorthTarget(g))
        if (worthEquipWine) {
            offer('yanfuren_changzui', BASE_SCORE.wine + 40 + tempo.burst, ['burst'],
                () => useSkill('yanfuren_changzui', [], [equipWine.id]))
        }
    }

    // 杀通常最后出：此时对手的防御结构已被前面的牌改变。
    // 例外是“破坏手牌窗口”（disruptFoe）：先杀逼出闪，再让拆/顺收掉剩下的牌。
    // 疠火②（界程普）：把普通【杀】改成火【杀】，对藤甲/连环目标收益明显
    if (canAttack && knowsSkill(active, 'chengpu_jie_lihuo') && active.hp > 1) {
        const plainSlash = slashesInHand.find((c) => c.name === BasicCardName.ATTACK)
        const lihuoFoe = inRangeFoes.find(({ g }) => g.equip.armor?.name === EquipmentCardName.VINE)
            ?? inRangeFoes.find(({ g }) => g.chained)
        if (plainSlash && lihuoFoe) {
            offer('lihuo', BASE_SCORE.slash + 10 + tempo.output, ['burst'],
                () => use(plainSlash, [lihuoFoe.index], { lihuo: true }))
        }
    }
    if (canAttack) {
        if (useDamageAppetite) noteExperiment('damage_appetite')
        const slash = slashesInHand[0]
        // 每一杀的伤害按目标单独算：酒/裸衣/古锭刀/忠义/藤甲/白银狮子都会改变点数
        const damageOf = (target: GeneralView, source: Card | undefined) => slashDamageAgainst(
            state, active, target, source ?? ({ name: BasicCardName.ATTACK } as Card),
        )
        // 无效目标直接排除：仁王盾黑杀、藤甲普通杀（青釭剑/属性杀除外）
        const slashCandidates = slashFoes.filter(({ g }) => {
            const armor = g.equip.armor?.name
            const armorMatch = armor === EquipmentCardName.VINE &&
                (slash?.name === BasicCardName.FIRE_SLASH || slash?.name === BasicCardName.THUNDER_SLASH ||
                    active.equip.weapon?.name === EquipmentCardName.ZHUQUE_FAN)
            const vineBlocked = armor === EquipmentCardName.VINE && !armorMatch &&
                active.equip.weapon?.name !== EquipmentCardName.QINGGANG_SWORD
            return !vineBlocked && slashTargetValue(state, g, slash, damageOf(g, slash), useDamageAppetite) > -50
        })
        // 斩杀窗口优先，其次集火目标，最后才按目标价值排序
        const lethalFoe = slashCandidates.find(({ g }) => g.hp <= damageOf(g, slash))
        const focusFoe = slashCandidates.find(({ index }) => index === strategy.focusIndex)
        const slashTarget = lethalFoe ?? focusFoe ?? slashCandidates
            .slice()
            .sort((a, b) => (slashTargetValue(state, b.g, slash, damageOf(b.g, slash), useDamageAppetite) + focusBias(b.index)) -
                (slashTargetValue(state, a.g, slash, damageOf(a.g, slash), useDamageAppetite) + focusBias(a.index)) || a.index - b.index)[0]
        // 这一杀实际被闪开的概率：手牌里的闪 + 防具（青釭剑无视防具）
        const slashOdds = (target: GeneralView, source: Card | undefined) => predictSlash(
            target,
            source ?? ({ name: BasicCardName.ATTACK } as Card),
            {
                damage: damageOf(target, source),
                ignoresArmor: active.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD,
                // 明牌里已经看到闪，这一杀就是必被闪；反过来没看到闪就近乎必中
                dodgeChance: handDodgeChance(state, playerId, state.generals.indexOf(target)),
            },
        )
        // 铁索还能免费重铸时先重铸再出杀：换来的那张未知牌可能直接改变该杀谁、要不要喝酒。
        // 斩杀也一样——重铸不占出杀次数，先看牌再杀不会亏。（无中生有不在此列：它本来就
        // 排在杀之前，压掉杀反而会把三线采样的宏观候选砍掉一条。）
        if (slash && slashTarget && !chainRecastPending) {
            const odds = slashOdds(slashTarget.g, slash)
            const targetDamage = damageOf(slashTarget.g, slash)
            // 斩杀概率按“不被闪”折算；主帅被杀直接获胜，边锋被杀顺带摸牌
            const lethalChance = slashTarget.g.hp <= targetDamage
                ? (useKillExpectimax
                    ? killExpectimaxTarget(slashTarget.index, 1 - odds.hitChance)
                    : odds.hitChance)
                : 0
            // 属性杀命中横置目标还会把伤害传导给其他横置角色
            const chainBonus = slashTarget.g.chained
                ? chainSplashValue(state, active, slashTarget.index, targetDamage, slashNature(slash)) * odds.hitChance
                : 0
            // 下一回合就要出手的敌人：现在打不死，回头就是他打我们
            const slashPlan = planOf(slashTarget.index)
            const urgency = slashPlan?.actsThisRound
                ? Math.min(8, Math.round(slashPlan.threat * 0.8))
                : 0
            const killBonus = lethalChance *
                (slashTarget.g.seatRole === SeatRole.COMMANDER ? 40 : 12) + urgency * lethalChance
            // 酒与铁索是杀的前置动作，未完成时压后出杀
            const needsWineFirst = wineReady && wineWorthTarget(slashTarget.g)
            const armorMatch = slashTarget.g.equip.armor?.name === EquipmentCardName.VINE &&
                (slash.name === BasicCardName.FIRE_SLASH || slash.name === BasicCardName.THUNDER_SLASH ||
                    active.equip.weapon?.name === EquipmentCardName.ZHUQUE_FAN)
            // 藤甲免疫普通杀：没有火杀/雷杀/朱雀扇、也没青釭剑时这一杀完全浪费
            const vineBlocked = slashTarget.g.equip.armor?.name === EquipmentCardName.VINE && !armorMatch &&
                active.equip.weapon?.name !== EquipmentCardName.QINGGANG_SWORD
            // 集火对象手里还有牌、这一刀又不是斩杀：提前出手逼闪，为后面的拆/顺开路
            const disruptBonus = disruptFoe && slashTarget.index === disruptFoe.index &&
                disruptFoe.g.hand.length >= 2 && disruptFoe.g.hp > targetDamage &&
                !vineBlocked ? 22 : 0
            // 收益：期望伤害 + 空手目标的压制 + 铁索传导；风险：藤甲/前置动作造成的浪费
            const value = estimateAction({
                preset: BASE_SCORE.slash,
                gain: Math.round((odds.expectedDamage - 0.5) * 8) +
                    Math.round(chainBonus) +
                    (slashTarget.g.hand.length === 0 ? 10 : 0),
                risk: (vineBlocked ? 32 : 0) + (wantsChainFirst ? 14 : 0) + (needsWineFirst ? 22 : 0),
                strategic: tempo.output +
                    terms(slashTarget.g, { defense: odds.dodgeChance, killChance: lethalChance, armorMatch }) +
                    killBonus + disruptBonus,
            })
            offer('slash', value.immediate, ['burst', 'value'], () => use(slash, [slashTarget.index]), value,
                { kind: 'card', cardId: slash.id, targetIndices: [slashTarget.index] })
        }
        // 龙胆（闪当杀）/ 武圣（红牌当杀）补刀
        if (!slash && slashTarget && knowsSkill(active, 'zhaoyun_longdan')) {
            const dodge = [...hand].filter(isDodge).sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (dodge) {
                const odds = slashOdds(slashTarget.g, dodge)
                const score = BASE_SCORE.slash - 6 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(dodge, { peaches, dodges, danger })
                offer('longdan', score, ['burst', 'value'], () => use(dodge, [slashTarget.index]))
            }
        }
        if (!slash && slashTarget && knowsSkill(active, 'zhongyao_huomo')
            && !(active.basicUsedThisTurn ?? []).includes(BasicCardName.ATTACK)) {
            const blackForSlash = [...hand]
                .filter((c) => c.category !== CardCategory.BASIC &&
                    (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (blackForSlash) {
                const odds = slashOdds(slashTarget.g, blackForSlash)
                const score = BASE_SCORE.slash - 10 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(blackForSlash, { peaches, dodges, danger })
                offer('huomo_slash', score, ['burst', 'value'],
                    () => use(blackForSlash, [slashTarget.index], { huomo: 'attack' }))
            }
        }
        if (!slash && slashTarget && knowsSkill(active, 'guanyu_wusheng')) {
            const red = [...hand]
                .filter((c) => isRedCard(c) && keepValue(c) <= 70)
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (red) {
                const odds = slashOdds(slashTarget.g, red)
                const score = BASE_SCORE.slash - 8 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(red, { peaches, dodges, danger })
                offer('wusheng', score, ['burst', 'value'], () => use(red, [slashTarget.index], { wusheng: true }))
            }
        }
        // 龙怒（神刘备）：阳→红色手牌当火【杀】（无距离限制，但仍计次数）；阴→锦囊牌当雷【杀】（不计入次数限制）
        if (!slash && slashTarget && knowsSkill(active, 'liubei_shen_longnu')
            && (active.longnuThunderPhase || canAttack)) {
            const lnPool = active.longnuFirePhase
                ? [...hand].filter((c) => isRedCard(c) && !isPeach(c) && keepValue(c) <= 80)
                : active.longnuThunderPhase
                    ? [...hand].filter((c) => c.category === CardCategory.TRICK && keepValue(c) <= 76)
                    : []
            const lnCard = lnPool.sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (lnCard) {
                const odds = slashOdds(slashTarget.g, lnCard)
                const score = BASE_SCORE.slash - 6 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(lnCard, { peaches, dodges, danger })
                offer('longnu', score, ['burst', 'value'],
                    () => use(lnCard, [slashTarget.index], { longnu: true }))
            }
        }
    }

    // 借刀杀人：令持械敌人攻击其同伴，多半会被拒绝而交出武器
    const borrowSword = hand.find((c) => c.name === TrickCardName.BORROW_SWORD)
    if (borrowSword) {
        // 智迟（陈宫）生效时借刀对其无效，持刀者与被杀者都要跳过
        const pair = enemies
            .filter((holder) => !!holder.g.equip.weapon && !blockedByWeimu(holder.g, borrowSword)
                && !zhichiImmuneNow(state, holder.index))
            .map((holder) => ({
                holder,
                killTarget: enemies.find(({ g, index }) =>
                    index !== holder.index && getAttackRange(holder.g, g, state.generals).inRange
                    && !blockedByWeimu(g, borrowSword) && !zhichiImmuneNow(state, index))
            }))
            .find((p) => !!p.killTarget)
        if (pair?.killTarget) {
            offer('borrow_sword', BASE_SCORE.borrow_sword + 8, ['control'],
                () => use(borrowSword, [pair.holder.index, pair.killTarget!.index]), undefined,
                { kind: 'card', cardId: borrowSword.id, targetIndices: [pair.holder.index, pair.killTarget!.index] })
        }
    }

    // 帷幕（SP贾诩）：手里没有【借刀杀人】时，把黑色非锦囊牌当【借刀杀人】用
    if (!borrowSword && knowsSkill(active, 'jiaxu_sp_weimu')) {
        const wmCard = [...hand]
            .filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
                && c.category !== CardCategory.TRICK && keepValue(c) <= 60)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (wmCard) {
            const wmPair = enemies
                .filter((holder) => !!holder.g.equip.weapon && !zhichiImmuneNow(state, holder.index))
                .map((holder) => ({
                    holder,
                    killTarget: enemies.find(({ g, index }) =>
                        index !== holder.index && getAttackRange(holder.g, g, state.generals).inRange
                        && !zhichiImmuneNow(state, index)),
                }))
                .find((p) => !!p.killTarget)
            if (wmPair?.killTarget) {
                offer('weimu_borrow', BASE_SCORE.borrow_sword + 2, ['control'],
                    () => use(wmCard, [wmPair.holder.index, wmPair.killTarget!.index], { weimu: true }), undefined,
                    { kind: 'card', cardId: wmCard.id, targetIndices: [wmPair.holder.index, wmPair.killTarget!.index] })
            }
        }
    }

    // 层 1：延时控制。判定区"后到先判"——本次贴上的那张最先判定，
    // 所以要乐先判就直接贴乐；要兵粮先判（对手手牌已见底时更痛）就贴兵粮。
    // 能斩杀的目标不贴，避免刚贴上就被打死。
    const hasJudge = (g: GeneralView, name: string) => g.judgeZone.some((c) => c.name === name)
    // 能斩杀的目标不贴，避免刚贴上就被打死；空手残血的目标也大概率被后续伤害带走
    const likelyDeadThisTurn = (index: number): boolean => {
        if (lethalOf(index).lethal) return true
        const g = state.generals[index]
        return canAttack && slashesInHand.length > 0 && g.hp <= 2 && g.hand.length === 0
            && getAttackRange(active, g, state.generals).inRange
    }
    const delayedFoes = enemies.filter(({ index }) => !likelyDeadThisTurn(index))
    const over = hand.find((c) => c.name === TrickCardName.OVERINDULGENCE)
    if (over) {
        // 贴给下一回合最危险的那个人：手里的杀、连弩、能否够到主帅都算在内
        const overTarget = delayedFoes
            .filter(({ g }) => !hasJudge(g, TrickCardName.OVERINDULGENCE) && !blockedByWeimu(g, over))
            .sort((a, b) => (planOf(b.index)?.threat ?? 0) - (planOf(a.index)?.threat ?? 0) ||
                a.index - b.index)[0]
        if (overTarget) {
            const starved = overTarget.g.hand.length <= 2
            const plan = planOf(overTarget.index)
            // 判红心即解除；对方有改判将时收益打折，敌方还留着无懈也要扣
            const success = delayedSuccessChance(state, overTarget.g)
            offer('overindulgence', BASE_SCORE.overindulgence + tempo.control -
                (starved ? 6 : 0) - (strategy.enemySaving ? 6 : 0) +
                Math.round((success - 0.75) * 24) - Math.round(negateRisk(state, playerId) * 8) +
                Math.min(12, Math.round((plan?.threat ?? 0) * (plan?.actsThisRound ? 1 : 0.5))) +
                terms(overTarget.g, { defense: 0.3 }),
                ['control'], () => use(over, [overTarget.index]), undefined,
                { kind: 'card', cardId: over.id, targetIndices: [overTarget.index] })
        }
    }
    const supply = hand.find((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)
    if (supply) {
        // 兵粮寸断断的是摸牌：手牌见底、又马上要行动的目标最疼
        const supplyTarget = delayedFoes
            .filter(({ g }) => !hasJudge(g, TrickCardName.SUPPLY_SHORTAGE)
                && distanceTo(state, active, g) <= 1 && !blockedByWeimu(g, supply))
            .sort((a, b) => (planOf(b.index)?.threat ?? 0) - (planOf(a.index)?.threat ?? 0) ||
                a.index - b.index)[0]
        if (supplyTarget) {
            const starved = supplyTarget.g.hand.length <= 2
            const plan = planOf(supplyTarget.index)
            const success = delayedSuccessChance(state, supplyTarget.g)
            offer('supply_shortage', BASE_SCORE.supply_shortage + tempo.control +
                (starved ? 10 : 0) + Math.round((success - 0.75) * 24) -
                Math.round(negateRisk(state, playerId) * 8) +
                Math.min(12, Math.round(plan?.threat ?? 0)) +
                terms(supplyTarget.g, { defense: 0.3 }),
                ['control'], () => use(supply, [supplyTarget.index]), undefined,
                { kind: 'card', cardId: supply.id, targetIndices: [supplyTarget.index] })
        }
    }

    // 闪电：只能贴给自己，判定区干净时直接放上去博概率
    const lightning = hand.find((c) => c.name === TrickCardName.LIGHTNING)
    if (lightning) {
        const selfIdx = state.generals.indexOf(active)
        const selfHasLightning = active.judgeZone.some((c) => c.name === TrickCardName.LIGHTNING)
        if (selfIdx >= 0 && !selfHasLightning) {
            offer('lightning', 54, ['control'], () => use(lightning, [selfIdx]))
        }
    }

    // ── 乱斗版扩展（二）：主动技按“牌换收益”的顺序进入候选表
    // 虎啸：对体力值不小于你的角色造成1点火焰伤害，本回合用牌无距离限制
    if (knowsSkill(active, 'guanyinping_huxiao') && !onceUsed('guanyinping_huxiao')) {
        const hxFoe = enemies
            .filter(({ g }) => g.hp >= active.hp)
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (hxFoe) {
            offer('guanyinping_huxiao', 58, ['burst'], () =>
                useSkill('guanyinping_huxiao', [hxFoe.index]))
        }
    }
    // 武继：修改雪恨直到本阶段结束（后续以雪恨牌造成伤害时摸牌）
    if (knowsSkill(active, 'guanyinping_wuji')
        && !active.usedLimitedSkills.includes('guanyinping_wuji')) {
        offer('guanyinping_wuji', 34, ['value'], () => useSkill('guanyinping_wuji'), skillAction('guanyinping_wuji'))
    }
    // 长标：把手里的废牌整体当一张杀
    if (knowsSkill(active, 'zhurong_changbiao') && !onceUsed('zhurong_changbiao') && canAttack) {
        const cbJunk = hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c) && keepValue(c) <= 3)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const cbFoe = slashFoes[0]
        if (cbJunk && cbFoe) {
            offer('zhurong_changbiao', 58, ['burst'], () =>
                useSkill('zhurong_changbiao', [cbFoe.index], [cbJunk.id]))
        }
    }
    // 魄袭（神甘宁）：弃四张不同花色换资源，目标手牌够多时才值得
    if (knowsSkill(active, 'ganning_shen_poxi') && !onceUsed('ganning_shen_poxi')
        && hand.length >= 2 && enemies.length > 0) {
        const pxFoe = enemies.filter(({ g }) => g.hand.length >= 3)[0]
        if (pxFoe) {
            offer('ganning_shen_poxi', 52, ['control'], () =>
                useSkill('ganning_shen_poxi', [pxFoe.index]))
        }
    }
    // 攻心（界吕蒙·觉醒后）：观看敌方手牌并弃置其中一张♥
    if ((knowsSkill(active, 'lvmeng_jie_gongxin')
        || (active.acquiredSkills ?? []).includes('lvmeng_jie_gongxin'))
        && !onceUsed('lvmeng_jie_gongxin') && enemies.length > 0) {
        const gxFoe = enemies.filter(({ g }) => g.hand.length > 0)[0]
        if (gxFoe) {
            offer('lvmeng_jie_gongxin', 54, ['control'], () =>
                useSkill('lvmeng_jie_gongxin', [gxFoe.index]))
        }
    }
    // 流矢（曹性）：拿一张♥废牌换一张无距离限制的杀，顺带压目标手牌上限
    if (knowsSkill(active, 'caoxing_liushi') && canAttack && enemies.length > 0) {
        const lsHeart = hand
            .filter((c) => c.suit === CardSuit.HEART && !isPeach(c) && keepValue(c) <= 4)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (lsHeart) {
            offer('caoxing_liushi', 57, ['burst'], () =>
                useSkill('caoxing_liushi', [enemies[0].index], [lsHeart.id]))
        }
    }
    // 品第：对敌人弃牌，或给缺牌的队友补牌（同一类别/同一目标每回合只能用一次）
    if (knowsSkill(active, 'chenqun_pindi') && hand.length >= 2) {
        const pdUsedCats = active.pindiCategories ?? []
        const pdUsedTargets = active.pindiTargets ?? []
        const pdCard = [...hand].filter((c) => !pdUsedCats.includes(c.category))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const pdCount = (active.pindiCount ?? 0) + 1
        const pdFoe = enemies.filter(({ g, index }) => !pdUsedTargets.includes(index)
            && g.hand.length >= pdCount).sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pdAlly = allies.filter(({ g, index }) => index !== self && !pdUsedTargets.includes(index)
            && g.hand.length < pdCount && g.hp < g.maxHp)[0]
        if (pdCard && pdFoe) {
            offer('chenqun_pindi_foe', 44, ['control'], () =>
                useSkill('chenqun_pindi', [pdFoe.index], [pdCard.id]))
        } else if (pdCard && pdAlly) {
            offer('chenqun_pindi_ally', 38, ['burst'], () =>
                useSkill('chenqun_pindi', [pdAlly.index], [pdCard.id]))
        }
    }
    // 镇舷（志孙权）：重铸低价值牌；剩余次数不用会在阶段结束时掉“志”，所以尽量用满；
    // 与本回合上次重铸点数相邻时优先（能拿一个“志”），否则会掉一个
    if (knowsSkill(active, 'sunquan_zhi_zhenxian')) {
        const cfPhase = currentPhaseKey(state)
        const cfUsedValues = active.chengfanRecastPhase === cfPhase
            ? (active.chengfanRecastValues ?? []) : []
        const cfUsedCount = active.chengfanRecastPhase === cfPhase
            ? (active.chengfanRecastCount ?? 0) : 0
        const cfLimit = active.chengfanRecastPhase === cfPhase
            ? (active.chengfanStartZhi ?? 0) : (active.zhiMarks ?? 0)
        if (cfLimit > 0 && cfUsedCount < cfLimit) {
            const cfPrev = active.chengfanLastRecastTurn === state.turnSerial
                ? active.chengfanLastRecastValue : undefined
            const cfAdjacent = (v: number) => (cfPrev !== undefined && Math.abs(cfPrev - v) === 1 ? 1 : 0)
            const cfCard = [...hand]
                .filter((c) => !cfUsedValues.includes(c.value))
                .sort((a, b) => cfAdjacent(b.value) - cfAdjacent(a.value) || keepValue(a) - keepValue(b))[0]
            if (cfCard) {
                offer('sunquan_zhi_zhenxian', 30, ['burst'], () =>
                    useSkill('sunquan_zhi_zhenxian', [], [cfCard.id]))
            }
        }
    }
    // 天启（志张角）：把敌人手里“本回合被使用过牌名”的牌扣置，等同拆牌
    if (knowsSkill(active, 'zhangjiao_zhi_tianqi') && !onceUsed('zhangjiao_zhi_tianqi')) {
        const usedNames = new Set(state.usedCardNamesThisTurn ?? [])
        const tqFoe = enemies
            .filter(({ g }) => usedNames.size > 0
                && g.hand.some(c => usedNames.has(c.name)))
            .sort((a, b) => b.g.hand.filter(c => usedNames.has(c.name)).length
                - a.g.hand.filter(c => usedNames.has(c.name)).length)[0]
        if (tqFoe) {
            offer('zhangjiao_zhi_tianqi', 30, ['control'], () => useSkill('zhangjiao_zhi_tianqi', [tqFoe.index]))
        }
    }
    // 奋剑（夏侯荣）：视为对一名敌人使用【决斗】；代价是自己本回合受到的伤害+1，残血时不发。
    // 目标用 fenjianDuelCard 造同一张黑色虚拟【决斗】去问 quoteVirtualUse，
    // 帷幕（黑色锦囊不能指定）/ 空城 / 智迟这些与引擎同口径；謇谔另补一刀
    if (knowsSkill(active, 'xiahourong_fenjian')
        && active.fenjianDuelTurn !== (state.turnSerial ?? 0) && active.hp > 1) {
        const fjTurn = state.turnSerial ?? 0
        const fjAllowed = new Set(quoteVirtualUse(state, active, fenjianDuelCard(fjTurn, -1)).targets)
        const fjFoe = enemies
            .filter(({ g, index }) => g.alive && fjAllowed.has(index) && g.jianEImmuneThisTurn !== true)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (fjFoe) {
            // 手牌越少越答不上【杀】，决斗越容易落地
            const fjScore = 30 + (fjFoe.g.hand.length <= 1 ? 8 : 0)
            offer('xiahourong_fenjian', fjScore, ['burst'], () =>
                useSkill('xiahourong_fenjian', [fjFoe.index]))
        }
    }
    // 定品（SP陈群）：弃一类本回合没用过的牌，令已受伤的敌人判定（黑色按其已损失体力补牌）
    if (knowsSkill(active, 'chenqun_sp_dingpin')) {
        const dpTurn = state.turnSerial ?? 0
        const dpUsedCats = active.dingpinSpTurn === dpTurn ? (active.dingpinSpCategories ?? []) : []
        const dpBlocked = active.dingpinSpTurn === dpTurn ? (active.dingpinSpBlocked ?? []) : []
        const dpCard = [...hand].filter((c) => !dpUsedCats.includes(c.category))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const dpFoe = enemies
            .filter(({ g, index }) => g.hp < g.maxHp && !dpBlocked.includes(index))
            .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp))[0]
        if (dpCard && dpFoe) {
            offer('chenqun_sp_dingpin', 40, ['control'], () =>
                useSkill('chenqun_sp_dingpin', [dpFoe.index], [dpCard.id]))
        }
    }
    // 灭害（SP华佗）：两张牌当无距离与次数限制的刺【杀】。
    // 刺【杀】被闪抵消时目标还要弃一张手牌，所以对空手的敌人等于必然命中；残血敌人也值得换。
    if (knowsSkill(active, 'huatuo_sp_miehai') && hand.length >= 2) {
        const mhFoe = enemies
            .filter(({ g }) => g.alive && (g.hand.length === 0 || g.hp <= 2)
                // 空城（无手牌）与謇谔②会被引擎直接拒绝，别报价
                && !(g.hand.length === 0 && knowsSkill(g, 'zhugeliang_kongcheng'))
                && g.jianEImmuneThisTurn !== true)
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (mhFoe) {
            const mhCards = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2)
            offer('huatuo_sp_miehai', 34, ['burst'], () =>
                useSkill('huatuo_sp_miehai', [mhFoe.index], mhCards.map(c => c.id)))
        }
    }
    // 拼点系列：手上有牌就值得一试
    if (hand.length > 0) {
        const pindianFoe = enemies.filter(({ g }) => g.hand.length > 0)[0]
        if (pindianFoe) {
            if (knowsSkill(active, 'taishici_tianyi') && !onceUsed('taishici_tianyi')) {
                offer('taishici_tianyi', 56, ['burst'], () => useSkill('taishici_tianyi', [pindianFoe.index]), skillAction('taishici_tianyi', [pindianFoe.index]))
            }
            if (knowsSkill(active, 'gaoshun_xianzhen') && !onceUsed('gaoshun_xianzhen')) {
                offer('gaoshun_xianzhen', 54, ['burst'], () => useSkill('gaoshun_xianzhen', [pindianFoe.index]), skillAction('gaoshun_xianzhen', [pindianFoe.index]))
            }
            const quhuFoe = enemies.filter(({ g }) => g.hp > active.hp && g.hand.length > 0)[0]
            if (knowsSkill(active, 'xunyu_quhu') && !onceUsed('xunyu_quhu') && quhuFoe) {
                offer('xunyu_quhu', 52, ['burst'], () => useSkill('xunyu_quhu', [quhuFoe.index]), skillAction('xunyu_quhu', [quhuFoe.index]))
            }
            // 迴策（SP荀彧）：与两名有手牌的敌人依次拼点，赢了各打一次
            if (knowsSkill(active, 'xunyu_sp_huice') && !onceUsed('xunyu_sp_huice') && active.hand.length >= 2) {
                const hcFoes = enemies.filter(({ g }) => g.hand.length > 0)
                if (hcFoes.length >= 2) {
                    const hcIdx = [hcFoes[0].index, hcFoes[1].index]
                    offer('xunyu_sp_huice', 44, ['burst'], () => useSkill('xunyu_sp_huice', hcIdx), skillAction('xunyu_sp_huice', hcIdx))
                }
            }
        }
    }
    // 偕举（文钦）：本回合成为过牌目标的角色越多越赚
    if (knowsSkill(active, 'wenqin_xieju') && !onceUsed('wenqin_xieju')) {
        const xjCount = targetedThisTurn(state).filter((i: number) => state.generals[i]?.alive).length
        if (xjCount > 0) offer('wenqin_xieju', 30, ['burst'], () => useSkill('wenqin_xieju', []))
    }
    // 庇族（卞玥）：手牌数相同的角色越多越赚（自己也是目标）
    if (knowsSkill(active, 'bianyue_bizu') && active.biyueDisabledTurn !== state.turnSerial) {
        const bySame = state.generals.filter((g) => g.alive && g.hand.length === active.hand.length).length
        if (bySame >= 2) {
            offer('bianyue_bizu', 24, ['control'], () => useSkill('bianyue_bizu', []))
        }
    }
    // 谄谀（SP陆逊）：令敌人先摸牌，再用最低点数手牌拼点，赢则交换一类手牌
    if (knowsSkill(active, 'luxun_sp_chanju') && !onceUsed('luxun_sp_chanju') && hand.length > 0) {
        const cjFoe = [...enemies].sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (cjFoe) {
            offer('luxun_sp_chanju', 32, ['control'], () => useSkill('luxun_sp_chanju', [cjFoe.index]), skillAction('luxun_sp_chanju', [cjFoe.index]))
        }
    }
    // 缔盟：把队友的牌换成敌人的牌
    if (knowsSkill(active, 'lusu_dimeng') && !onceUsed('lusu_dimeng') && hand.length >= 2) {
        const dmPair = pickDimengPair(allies, enemies, self, hand.length)
        if (dmPair) {
            offer('lusu_dimeng', 48, ['control'], () => useSkill('lusu_dimeng', [dmPair.ally, dmPair.foe]), skillAction('lusu_dimeng', [dmPair.ally, dmPair.foe]))
        }
    }
    // 巧说（界简雍）：与敌人拼点，赢则下一张基本牌多指定一个目标
    if (!skillBlockedReason(active, 'jianyong_qiaoshuo', {
        turnSerial: state.turnSerial, roundNumber: state.roundState?.roundNumber ?? 0,
    }) && !onceUsed('jianyong_qiaoshuo') && hand.length > 0) {
        const qsFoe = enemies.filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (qsFoe) {
            offer('jianyong_qiaoshuo', 34, ['control'],
                () => useSkill('jianyong_qiaoshuo', [qsFoe.index]), skillAction('jianyong_qiaoshuo', [qsFoe.index]))
        }
    }
    // 过论（SP庞统）：换走对手一张手牌，自己出点数最小的牌（交换前点数小者摸牌）
    if (knowsSkill(active, 'pangtong_sp_guolun') && !onceUsed('pangtong_sp_guolun') && hand.length > 0) {
        const glFoe = enemies.filter(({ g }) => g.hand.length > 0)[0]
        if (glFoe) {
            offer('pangtong_sp_guolun', 38, ['value'],
                () => useSkill('pangtong_sp_guolun', [glFoe.index]), skillAction('pangtong_sp_guolun', [glFoe.index]))
        }
    }
    // 督粮（李严）：抢敌方一张牌，再决定给牌堆顶基本牌还是让其多摸
    if (knowsSkill(active, 'liyan_duliang') && !onceUsed('liyan_duliang')) {
        const dlFoe = enemies.filter(({ g }) => hasCard(g))[0]
        if (dlFoe) offer('liyan_duliang', 46, ['value'], () => useSkill('liyan_duliang', [dlFoe.index]), skillAction('liyan_duliang', [dlFoe.index]))
    }
    // 治严（星徐晃）：补到体力上限优先，其次把手牌压回体力值
    if (knowsSkill(active, 'xuhuang_xing_zhiyan')) {
        if (!onceUsed('xuhuang_xing_zhiyan_fill') && hand.length < active.maxHp) {
            offer('xuhuang_xing_zhiyan', 44, ['value'], () => useSkill('xuhuang_xing_zhiyan', []), skillAction('xuhuang_xing_zhiyan', []))
        } else if (!onceUsed('xuhuang_xing_zhiyan_give') && hand.length > active.hp) {
            const zyAlly = allies.filter(({ g, index }) => index !== self && g.alive)[0]
            if (zyAlly) {
                offer('xuhuang_xing_zhiyan', 30, ['value'],
                    () => useSkill('xuhuang_xing_zhiyan', [zyAlly.index]), skillAction('xuhuang_xing_zhiyan', [zyAlly.index]))
            }
        }
    }
    // 晏如（费祎）：奇偶两种形态各限一次，手牌足够时等于净赚三张
    if (knowsSkill(active, 'feiyi_yanru') && hand.length >= 3) {
        const yanruKey = hand.length % 2 === 1 ? 'feiyi_yanru_odd' : 'feiyi_yanru_even'
        if (!onceUsed(yanruKey)) {
            offer('feiyi_yanru', 42, ['value'], () => useSkill('feiyi_yanru', []), skillAction('feiyi_yanru', []))
        }
    }
    // 缔盟（界鲁肃）：代价延后到本阶段结束时弃置，条件更宽松
    if (knowsSkill(active, 'lusu_jie_dimeng') && !onceUsed('lusu_jie_dimeng') && hand.length >= 2) {
        const dmjPair = pickDimengPair(allies, enemies, self, hand.length)
        if (dmjPair) {
            offer('lusu_jie_dimeng', 48, ['control'], () => useSkill('lusu_jie_dimeng', [dmjPair.ally, dmjPair.foe]), skillAction('lusu_jie_dimeng', [dmjPair.ally, dmjPair.foe]))
        }
    }
    // 安恤：从两名有牌的角色各拿一张，再转手给手牌少的
    if (knowsSkill(active, 'bulianshi_anxu') && !onceUsed('bulianshi_anxu')) {
        const axPool = useNeedGift
            ? (() => {
                const foe = [...enemies].filter(({ g }) => hasCard(g))
                    .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
                const ally = [...alliesButSelf].filter(({ g }) => hasCard(g))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (foe && ally) return [foe, ally]
                return [...enemies, ...allies]
                    .filter(({ g, index }) => index !== self && hasCard(g)).slice(0, 2)
            })()
            : [...enemies, ...allies].filter(({ g, index }) => index !== self && hasCard(g)).slice(0, 2)
        if (axPool.length >= 2) {
            if (useNeedGift) noteExperiment('gift_need_model')
            offer('bulianshi_anxu', 50, ['value'], () => useSkill('bulianshi_anxu', axPool.map(({ index }) => index)))
        }
    }
    // 直谏：多余的装备换一张手牌
    if (knowsSkill(active, 'zhangzhao_zhijian')) {
        const zjEquip = hand.filter((c) => c.category === CardCategory.EQUIPMENT)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const zjReceiver = allies.filter(({ index }) => index !== self)[0]
        if (zjEquip && zjReceiver) {
            offer('zhangzhao_zhijian', 34, ['value'], () => useSkill('zhangzhao_zhijian', [zjReceiver.index], [zjEquip.id]), skillAction('zhangzhao_zhijian', [zjReceiver.index], [zjEquip.id]))
        }
    }
    // 审时（阳）：令手牌最少的队友摸至 5-X 张（X = 所选人数）
    // 引擎按阶段记（shenshiPhaseKey），onceUsed 只到回合粒度；审时阳/阴是同一技能
    // 两次形态，本阶段用过任一侧之后另一侧还会被报出来，引擎只拒不选。两条都要挡。
    if (knowsSkill(active, 'kuailiang_shenshi') && !onceUsed('kuailiang_shenshi')
        && active.shenshiPhaseKey !== currentPhaseKey(state)
        && active.shenshiYin !== true) {
        const ssPoor = allies
            .filter(({ g }) => g.alive && g.hand.length < 4)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (ssPoor) {
            offer('kuailiang_shenshi', 38, ['value'], () => useSkill('kuailiang_shenshi', [ssPoor.index]), skillAction('kuailiang_shenshi', [ssPoor.index]))
        }
    }
    // 审时（阴）：敌人各弃一张，再对其中手牌唯一最多者造成 1 点伤害
    if (knowsSkill(active, 'kuailiang_shenshi') && onceUsed('kuailiang_shenshi') === false
        && active.shenshiPhaseKey !== currentPhaseKey(state)
        && active.shenshiYin === true) {
        const ssFoes = enemies.filter(({ g }) => g.alive && g.hand.length > 0)
        if (ssFoes.length > 0) {
            offer('kuailiang_shenshi', 42, ['control'], () => useSkill('kuailiang_shenshi', ssFoes.map(({ index }) => index)))
        }
    }
    // 知略（星张郃）：视为使用普通【杀】（不计次数与距离）
    if (knowsSkill(active, 'zhanghe_xing_zhilue')
        && !(active.zhilueUsed ?? []).includes('slash') && enemies.length > 0) {
        offer('zhanghe_xing_zhilue', 52, ['burst'],
            () => useSkill('zhanghe_xing_zhilue', [], [], { mode: 'slash' }))
    }
    // 知略·移动：把敌人的装备/判定牌搬给自己（有合法目标时才发）
    if (knowsSkill(active, 'zhanghe_xing_zhilue')
        && !(active.zhilueUsed ?? []).includes('move')) {
        const zlField = enemies.filter(({ g }) => g.alive && equippedCards(g).length > 0)[0]
        if (zlField) {
            offer('zhanghe_xing_zhilue', 34, ['value'],
                () => useSkill('zhanghe_xing_zhilue', [], [], { mode: 'move' }))
        }
    }
    // 枪舞（张星彩）：弃一张废牌，本阶段的【杀】获得无距离/无次数与乘势加伤。
    // 引擎按阶段记（qiangwuPhaseKey），onceUsed 只到回合粒度——本阶段用过之后
    // 技能通道仍会把它报成两条候选（弃手牌、弃牌堆顶），引擎只拒不选，白占一次决策。
    if (knowsSkill(active, 'zhangxingcai_qiangwu') && !onceUsed('zhangxingcai_qiangwu')
        && active.qiangwuPhaseKey !== currentPhaseKey(state) && hand.length > 0) {
        const qwCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const qwFoe = enemies.find(({ g }) => g.alive)
        if (qwCard && qwFoe) {
            offer('zhangxingcai_qiangwu', 50, ['burst'],
                () => useSkill('zhangxingcai_qiangwu', [], [qwCard.id]), skillAction('zhangxingcai_qiangwu', [], [qwCard.id]))
        }
    }
    // 甘露（界吴国太）：把装备最多的敌人与装备最少的队友交换，顺手拉平装备差
    if (knowsSkill(active, 'wuguotai_jie_ganlu') && !onceUsed('wuguotai_jie_ganlu')) {
        const glRich = [...enemies]
            .filter(({ g }) => g.alive && equippedCards(g).length > 0)
            .sort((a, b) => equippedCards(b.g).length - equippedCards(a.g).length)[0]
        const glPoor = [...alliesButSelf]
            .sort((a, b) => equippedCards(a.g).length - equippedCards(b.g).length)[0]
        const glDiff = glRich && glPoor
            ? Math.abs(equippedCards(glRich.g).length - equippedCards(glPoor.g).length) : 0
        const glLost = Math.max(0, active.maxHp - active.hp)
        if (glRich && glPoor && (glDiff <= glLost || hand.length >= 2)) {
            offer('skill:ganlu', 42, ['value'], () => useSkill('wuguotai_jie_ganlu', [glRich.index, glPoor.index]), skillAction('wuguotai_jie_ganlu', [glRich.index, glPoor.index]))
        }
    }
    // 截路（谋朱然）：重置横置的敌人并弃其一张牌，下一张进入弃牌堆的牌更大就追加1点伤害。
    // 目标能不能被重置走 canResetChainTarget（与引擎的 tryResetChain 同一份判据）：
    // 结营（神刘备）会取消重置，选了他只会被引擎拒掉
    if (knowsSkill(active, 'zhuran_mou_jielu')) {
        const jlFoe = [...enemies]
            .filter(({ g }) => canResetChainTarget(g)
                && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (jlFoe) {
            offer('skill:jielu', 38, ['control'], () => useSkill('zhuran_mou_jielu', [jlFoe.index]), skillAction('zhuran_mou_jielu', [jlFoe.index]))
        }
    }
    // 断发：黑色废牌过牌
    if (knowsSkill(active, 'zhoufang_duanfa')) {
        const dfBlack = hand.filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 3)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const dfLeft = Math.max(0, active.maxHp - (active.duanfaCount ?? 0))
        if (dfBlack && dfLeft > 0) {
            offer('zhoufang_duanfa', 40, ['value'], () => useSkill('zhoufang_duanfa', [], [dfBlack.id]), skillAction('zhoufang_duanfa', [], [dfBlack.id]))
        }
    }
    // 火计：红牌当火攻
    if (knowsSkill(active, 'wolong_huoji') && inRangeFoes.length > 0) {
        const hjRed = hand.filter((c) => (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) && keepValue(c) <= 3)[0]
        if (hjRed) {
            offer('wolong_huoji', 42, ['burst'], () => useSkill('wolong_huoji', [inRangeFoes[0].index], [hjRed.id]))
        }
    }

    // 谬焰（王瓘）：黑牌当【火攻】
    if (knowsSkill(active, 'wangguan_miaoyan') && inRangeFoes.length > 0
        && active.miaoyanDisabledRound === undefined) {
        const myBlack = hand.filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 3)[0]
        const myTarget = inRangeFoes.filter(({ g }) => g.hand.length > 0)[0]
        if (myBlack && myTarget) {
            offer('wangguan_miaoyan', 42, ['burst'], () => useSkill('wangguan_miaoyan', [myTarget.index], [myBlack.id]), skillAction('wangguan_miaoyan', [myTarget.index], [myBlack.id]))
        }
    }
    // 解悬（族王允）：限定技，红牌当【顺手牵羊】/ 黑牌当【过河拆桥】
    if (knowsSkill(active, 'wangyun_zu_jiexuan')
        && !active.usedLimitedSkills.includes('wangyun_zu_jiexuan')) {
        const jxYang = active.jiexuanYang !== false
        const jxRed = jxYang
            ? (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
            : (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
        const jxCard = hand.filter((c) => jxRed(c) && keepValue(c) <= 4)[0]
        const jxFoe = [...enemies]
            .filter(({ g }) => g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (jxCard && jxFoe) {
            offer('wangyun_zu_jiexuan', 46, ['control'], () => useSkill('wangyun_zu_jiexuan', [jxFoe.index], [jxCard.id]), skillAction('wangyun_zu_jiexuan', [jxFoe.index], [jxCard.id]))
        }
    }
    // 平讨（闪孙坚）：逼目标交牌或出杀
    if (knowsSkill(active, 'shansunjian_pingtao')
        && !active.skillsUsedThisTurn.includes('shansunjian_pingtao')) {
        const ptFoe = [...enemies]
            .filter(({ g }) => g.alive && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length))[0]
        if (ptFoe) {
            offer('shansunjian_pingtao', 34, ['control'], () => useSkill('shansunjian_pingtao', [ptFoe.index]), skillAction('shansunjian_pingtao', [ptFoe.index]))
        }
    }
    // 弘仪（羊徽瑜）：标记手牌最多的敌人，其造成伤害时判定——红色受伤角色摸牌、黑色伤害-1
    if (knowsSkill(active, 'yanghuiyu_hongyi')
        && !active.skillsUsedThisTurn.includes('yanghuiyu_hongyi')) {
        const hyFoe = [...enemies]
            .filter(({ g }) => g.alive && g.hongyiOwnerIndex === undefined)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (hyFoe) {
            offer('yanghuiyu_hongyi', hyFoe.g.hand.length >= 3 ? 40 : 28, ['control'],
                () => useSkill('yanghuiyu_hongyi', [hyFoe.index]), skillAction('yanghuiyu_hongyi', [hyFoe.index]))
        }
    }
    // 刃掣（谋祝融）：弃牌逼敌人弃牌，非【杀】还能补牌
    if (knowsSkill(active, 'zhurong_mou_renche') && hand.length >= 2) {
        const rcUsed = active.rencheUsesTurn === (state.turnSerial ?? 0) ? (active.rencheUses ?? 0) : 0
        const rcSlash = state.discard.filter((c) => isSlash(c) && c.discardTurn === state.turnSerial).length
        const rcLimit = Math.max(1, rcSlash)
        const rcFoe = [...enemies].filter(({ g }) => g.alive && (g.hand.length > 0 || equippedCards(g).length > 0))[0]
        if (rcUsed < rcLimit && rcFoe) {
            offer('zhurong_mou_renche', 32, ['control'], () => useSkill('zhurong_mou_renche', [rcFoe.index]), skillAction('zhurong_mou_renche', [rcFoe.index]))
        }
    }

    // 威临（谋关羽）：一张牌当【杀】，并令目标同色手牌本回合视为【杀】。
    // 目标与次数都走 quoteVirtualUse（与引擎同一份判据）：这张【杀】照样计入出杀次数，
    // 额度用完时就报不出任何目标
    if (knowsSkill(active, 'guanyu_mou_weilin')
        && !active.skillsUsedThisTurn.includes('guanyu_mou_weilin')) {
        const wlCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (wlCard && keepValue(wlCard) <= 70) {
            const wlVirtual: Card = {
                id: 'quote_weilin', suit: wlCard.suit, value: wlCard.value,
                category: CardCategory.BASIC, name: BasicCardName.ATTACK,
            }
            const wlAllowed = new Set(quoteVirtualUse(state, active, wlVirtual).targets)
            const wlFoe = [...inRangeFoes].filter(({ index }) => wlAllowed.has(index))
                .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp)
                    || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
            if (wlFoe) {
                offer('skill:weilin', wlFoe.g.hp <= 1 ? 60 : 44, ['burst'],
                    () => useSkill('guanyu_mou_weilin', [wlFoe.index], [wlCard.id]), skillAction('guanyu_mou_weilin', [wlFoe.index], [wlCard.id]))
            }
        }
    }
    // 英略（谋鲁肃）：①削敌人1点体力（可斩杀），代价是其下回合多摸两张；②给己方补两张
    if (knowsSkill(active, 'lusu_mou_yinglue')) {
        const ylKey = currentPhaseKey(state)
        const ylUsed = active.yingluePhaseKey === ylKey ? (active.yinglueUsed ?? []) : []
        const ylFoe = [...enemies].filter(({ g }) => g.alive && g.hp <= 2)
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (!ylUsed.includes('hp') && ylFoe) {
            offer('skill:yinglue_hp', ylFoe.g.hp <= 1 ? 58 : 36, ['burst'],
                () => useSkill('lusu_mou_yinglue', [ylFoe.index], [], { mode: 'hp' }))
        }
        if (!ylUsed.includes('draw') && hand.length <= 3) {
            offer('skill:yinglue_draw', 30, ['value'],
                () => useSkill('lusu_mou_yinglue', [self], [], { mode: 'draw' }))
        }
    }
    // 探乱（SP祝融）：白用一张本回合弃置的牌
    if (knowsSkill(active, 'zhurong_sp_tanluan') && !active.tanluanLost
        && !active.skillsUsedThisTurn.includes('zhurong_sp_tanluan')) {
        const tlUsed = active.tanluanTurn === (state.turnSerial ?? 0) ? (active.tanluanUsedIds ?? []) : []
        const tlCands = [...state.discard].reverse()
            .filter((c) => c.discardTurn === state.turnSerial && !tlUsed.includes(c.id)
                && c.name !== TrickCardName.NEGATE)
        // 探乱拿出来的牌走 handleBasicCard / handleTrickCard 结算，合法性必须与「从手里打出」同口径：
        // quoteVirtualUse 统一算次数、距离与目标是否合法；借刀杀人（要两名目标）与延时锦囊
        // （判定区还有额外限制）单目标技能给不全，那里直接判不可用
        const tlInfo = (c: Card) => quoteVirtualUse(state, active, c)
        const tlCard = tlCands.find((c) => tlInfo(c).usable)
        if (tlCard) {
            // 目标优先给敌方；有益锦囊（无中生有等）没有目标，交回引擎自选
            const tlTargets = tlInfo(tlCard).targets
            const tlTarget = tlTargets.find((i) => isEnemy(state, state.generals[i], playerId))
                ?? tlTargets[0]
            offer('skill:tanluan', 34, ['value'],
                () => useSkill('zhurong_sp_tanluan', tlTarget === undefined ? [] : [tlTarget], [tlCard.id]))
        }
    }
    // 蛮后（SP祝融）：摸牌换对手一张场上的牌；体力足够就做满四段（末段失去1点体力取回探乱）
    if (knowsSkill(active, 'zhurong_sp_manhou') && active.manhouTurn !== (state.turnSerial ?? 0)) {
        const mhVictim = [...enemies]
            .filter(({ g }) => g.alive && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        const mhCount = active.hp >= 3 && mhVictim ? 4 : mhVictim ? 3 : 2
        offer('skill:manhou', mhCount === 4 ? 40 : 30, ['value'],
            () => useSkill('zhurong_sp_manhou', [], [], { count: mhCount }))
    }
    // 纠思（刘衿刘佩）：翻面换一张【杀】，只在能斩杀时值得
    if (knowsSkill(active, 'liujin_liupei_jiusi') && active.jiusiTurn !== (state.turnSerial ?? 0)
        && !active.flipped && !active.skillsUsedThisTurn.includes('liujin_liupei_jiusi')) {
        const jsFoe = [...inRangeFoes]
            .filter(({ g }) => g.hp <= 1)
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (jsFoe) {
            offer('skill:jiusi', 55, ['burst'], () => useSkill('liujin_liupei_jiusi', [jsFoe.index]), skillAction('liujin_liupei_jiusi', [jsFoe.index]))
        }
    }
    // 捷思（钟毓）：按牌名字数从牌堆白拿一张，优先装备与锦囊
    if (knowsSkill(active, 'zhongyu_jiesi')) {
        const jiesiKey = currentPhaseKey(state)
        const jsUsed = active.jiesiPhaseKey === jiesiKey ? (active.jiesiUses ?? 0) : 0
        const jsLimit = active.jiesiPhaseKey === jiesiKey ? (active.jiesiLimit ?? 1) : 1
        if (jsUsed < jsLimit) {
            const jsWant = state.deck.some((c) => cardNameLength(c) === 4) ? 4
                : state.deck.some((c) => cardNameLength(c) === 2) ? 2 : 3
            // 捷思拿到的牌随后要按字数弃回等量张：手牌不足字数时会把刚拿到的牌
            // 连同全部手牌一起弃光（自对弈 seed 4002 step 199：钟毓用闪/桃/雷杀换了一张
            // 立即被弃的牌，手牌清空后仍连发 5 次）。至少留一张牌才值得发动。
            if (hand.length >= jsWant) {
                offer('skill:jiesi', 30, ['value'],
                    () => useSkill('zhongyu_jiesi', [], [], { count: jsWant }))
            }
        }
    }

    // 透髓（成济）：把手牌置于牌堆底，视为需要等量张【闪】的【杀】
    if (knowsSkill(active, 'chengji_tousui') && canAttack && slashFoes.length > 0 && hand.length >= 2) {
        const tsFoe = [...slashFoes]
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp)
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        const tsWant = hand.length >= 4 && tsFoe.g.hp >= 2 ? 2 : 1
        const tsPay = [...hand].sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, Math.min(tsWant, hand.length - 1))
        if (tsPay.length > 0) {
            offer('skill:tousui', tsPay.length >= 2 ? 54 : 44, ['burst'],
                () => useSkill('chengji_tousui', [tsFoe.index], tsPay.map((c) => c.id)))
        }
    }
    // 先著（闪张郃·魏）：弃非伤害牌视为不计入次数限制的【杀】，每个类型限一次
    if (knowsSkill(active, 'shanzhanghe_xianzhu') && skillKingdomAllowed(active, 'shanzhanghe_xianzhu')
        && inRangeFoes.length > 0) {
        const xzUsedCats = active.xianzhuCategories ?? []
        const xzCard = [...hand]
            .filter((c) => !isDamageCardLike(c) && !xzUsedCats.includes(c.category))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const xzFoe = [...inRangeFoes]
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
        if (xzCard && xzFoe && keepValue(xzCard) <= 70) {
            offer('skill:xianzhu', 48, ['burst'],
                () => useSkill('shanzhanghe_xianzhu', [xzFoe.index], [xzCard.id]), skillAction('shanzhanghe_xianzhu', [xzFoe.index], [xzCard.id]))
        }
    }
    // 整兵（闪张辽·群）：重铸废牌，按牌名换手牌上限 / 摸牌 / 额外出牌阶段
    if (knowsSkill(active, 'shanzhangliao_zhengbing') && skillKingdomAllowed(active, 'shanzhangliao_zhengbing')
        && (active.zhengbinCount ?? 0) < 3 && hand.length >= 3) {
        const zbJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (zbJunk && keepValue(zbJunk) <= 60) {
            offer('skill:zhengbing', 36, ['value'],
                () => useSkill('shanzhangliao_zhengbing', [], [zbJunk.id]), skillAction('shanzhangliao_zhengbing', [], [zbJunk.id]))
        }
    }
    // 选备（杨艳）：令目标用区域内一张牌当【杀】杀自己，未受伤摸1张、受伤摸2张
    const xbPhaseKey = currentPhaseKey(state)
    if (knowsSkill(active, 'yangyan_xuanbei') && active.xuanbeiPhaseKey !== xbPhaseKey
        && (active.hp >= 2 || hand.some(isDodge))) {
        const xbFoe = [...enemies]
            .filter(({ g }) => g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0)
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length))[0]
        if (xbFoe) {
            offer('skill:xuanbei', 44, ['value'], () => useSkill('yangyan_xuanbei', [xbFoe.index]), skillAction('yangyan_xuanbei', [xbFoe.index]))
        }
    }
    // 义烈（周处）：两张同色手牌当基本牌，优先当【桃】补血，其次当【杀】
    if (knowsSkill(active, 'zhouchu_yilie') && hand.length >= 2) {
        const ylRound = state.roundState?.roundNumber ?? 0
        const ylUsed = active.yilieRound === ylRound ? (active.yilieNames ?? []) : []
        const ylIsRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
        const ylPairs: Card[][] = []
        for (let i = 0; i < hand.length; i++) {
            for (let j = i + 1; j < hand.length; j++) {
                if (ylIsRed(hand[i]) === ylIsRed(hand[j])) ylPairs.push([hand[i], hand[j]])
            }
        }
        const ylPair = ylPairs
            .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))[0]
        const ylCost = ylPair ? keepValue(ylPair[0]) + keepValue(ylPair[1]) : Number.POSITIVE_INFINITY
        const ylIds = ylPair?.map((c) => c.id) ?? []
        const ylRanged = inRangeFoes.filter(({ g }) => g !== active)
        if (ylPair && !ylUsed.includes('peach') && active.hp < active.maxHp && ylCost <= 100) {
            offer('skill:yilie_peach', 40 + (active.maxHp - active.hp) * 6, ['defense'],
                () => useSkill('zhouchu_yilie', [], ylIds))
        } else if (ylPair && !ylUsed.includes('sha') && ylRanged.length > 0 && ylCost <= 80) {
            const ylVictim = [...ylRanged].sort((a, b) => a.g.hp - b.g.hp)[0]
            offer('skill:yilie_sha', 42, ['burst'],
                () => useSkill('zhouchu_yilie', [ylVictim.index], ylIds))
        }
    }
    // 刚鲠（势田丰）：把废牌交给手牌最多的队友，回合结束时其仍最多则摸一张
    if (knowsSkill(active, 'tianfeng_shi_ganggeng')
        && active.ganggengPhaseKey !== currentPhaseKey(state)) {
        const ggJunk = junkCardIds(hand, 2, active)
        const ggAlly = [...alliesButSelf].sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (ggJunk.length === 2 && ggAlly) {
            offer('skill:ganggeng', 30, ['value'],
                () => useSkill('tianfeng_shi_ganggeng', [ggAlly.index], ggJunk))
        }
    }
    // 崇信（羊祜）：各重铸一张废牌，纯换牌
    if (knowsSkill(active, 'yanghu_chongxin')
        && active.chongxinPhaseKey !== currentPhaseKey(state)) {
        const cxJunk = junkCardIds(hand, 1, active)
        const cxTarget = [...alliesButSelf]
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (cxJunk.length === 1 && cxTarget) {
            offer('skill:chongxin', 32, ['value'],
                () => useSkill('yanghu_chongxin', [cxTarget.index], cxJunk))
        }
    }
    // 三陈（杜预）：手里的废牌够三张就换一轮，弃出不同类别还能多摸一张
    if (knowsSkill(active, 'duyu_sanchen') && hand.length >= 3) {
        const scKey = currentPhaseKey(state)
        const scSamePhase = active.sanchenPhaseKey === scKey
        const scUsed = scSamePhase ? (active.sanchenUsed ?? 0) : 0
        // 本阶段限一次；类别均不同时“视为未发动”，所以实际靠 sanchenUsed 回退来放行
        const scForbidden = scSamePhase ? (active.sanchenForbidden ?? []) : []
        const scJunk = junkCardIds(hand, 3, active)
        if (scUsed < 1 && scJunk.length === 3 && !scForbidden.includes(self)) {
            offer('skill:sanchen', 36, ['value'], () => useSkill('duyu_sanchen', [self]), skillAction('duyu_sanchen', [self]))
        }
    }
    // 破竹（杜预）：弃一张牌展示敌人手牌，花色不同造成伤害；命中率低时只在能斩杀时用
    if (knowsSkill(active, 'duyu_pozhou') && hand.length > 0) {
        if (active.pozhouDisabledTurn !== (state.turnSerial ?? 0)) {
            const pzTarget = [...enemies]
                .filter(({ g }) => g.hand.length > 0)
                .sort((a, b) => a.g.hp - b.g.hp)[0]
            if (pzTarget) {
                const suitCount = new Map<CardSuit, number>()
                for (const c of pzTarget.g.hand) suitCount.set(c.suit, (suitCount.get(c.suit) ?? 0) + 1)
                const pzCard = [...hand]
                    .sort((a, b) => (suitCount.get(a.suit) ?? 0) - (suitCount.get(b.suit) ?? 0)
                        || keepValue(a) - keepValue(b))[0]
                const pzOdds = 1 - (suitCount.get(pzCard.suit) ?? 0) / Math.max(1, pzTarget.g.hand.length)
                const pzLethal = pzTarget.g.hp <= 1
                if (pzOdds >= 0.6 || pzLethal) {
                    if (pzLethal || keepValue(pzCard) <= 60) {
                        offer('skill:pozhou', 30 + pzOdds * 20, ['control'],
                            () => useSkill('duyu_pozhou', [pzTarget.index], [pzCard.id]), skillAction('duyu_pozhou', [pzTarget.index], [pzCard.id]))
                    }
                }
            }
        }
    }

    // 秉纪（SP赵俨）：手牌同花色时，有敌人可杀就杀，否则治疗受伤队友
    if (knowsSkill(active, 'zhaoyan_sp_bingji') && hand.length > 0) {
        const bjSuit = hand[0].suit
        const bjSameSuit = hand.every((c) => c.suit === bjSuit)
        const bjKey = currentPhaseKey(state)
        const bjUsed = active.bingjiPhaseKey === bjKey ? (active.bingjiSuits ?? []) : []
        if (bjSameSuit && !bjUsed.some((s) => String(s) === String(bjSuit))) {
            const bjFoe = inRangeFoes[0]
            const bjHurtAlly = [...alliesButSelf]
                .filter(({ g }) => g.hp < g.maxHp)
                .sort((a, b) => a.g.hp - b.g.hp)[0]
            if (bjFoe) {
                offer('skill:bingji_sha', 44, ['burst'], () => useSkill('zhaoyan_sp_bingji'), skillAction('zhaoyan_sp_bingji'))
            } else if (bjHurtAlly) {
                offer('skill:bingji_peach', 28, ['defense'], () => useSkill('zhaoyan_sp_bingji'), skillAction('zhaoyan_sp_bingji'))
            }
        }
    }
    // 盗书（蒋干）：本阶段未发动时，从手牌最多的敌人手里偷一张并赌花色
    if (knowsSkill(active, 'jianggan_daoshu')) {
        const dsKey = currentPhaseKey(state)
        const dsFoe = [...enemies]
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (active.daoshuPhaseKey !== dsKey && dsFoe) {
            offer('skill:daoshu', 38, ['control'], () => useSkill('jianggan_daoshu'), skillAction('jianggan_daoshu'))
        }
    }
    // 嚣翻（彭羕）：X≤1 时惩罚只有弃判定区（或没有），牌堆底有可用牌就翻
    if (knowsSkill(active, 'pengyang_xiaofan')
        && active.xiaofanDisabledTurn !== (state.turnSerial ?? 0)
        && active.xiaofanDeclinedPhaseKey !== currentPhaseKey(state)
        && countTuishiFailures(state, active) < 3) {
        const xfX = xiaofanCategoryCount(state, active)
        const xfView = Math.min(xfX + 1, state.deck.length)
        const xfUsable = state.deck.slice(-xfView).some((c) => xiaofanCardUsable(state, active, c))
        if (xfX <= 1 && xfUsable) {
            offer('skill:xiaofan', 40, ['value'], () => useSkill('pengyang_xiaofan'), skillAction('pengyang_xiaofan'))
        }
    }
    // 计划评分：同一条线的前三步按 1 / 0.85 / 0.7 折算，胜出的计划拿到少量加成，
    // 只用来打破跨计划的同分；执行成功后重新评分。低于门槛就留牌结束阶段。
    if (collectOnly) {
        collectedPlayOptions = options
        return false
    }
    // 审计/补丁层：记录局面特征，并允许补丁在排序前改分或淘汰规则
    const dc = beginDecision(state, playerId, 'play', {
        kill_window: killWindow,
        commander_kill: commanderKill,
        under_threat: underThreat,
        enemy_saving: strategy.enemySaving,
        is_aggressive: aggressive,
    })
    const candidates = dc ? applyPatchToOptions(dc, options) : options
    // 候选表要覆盖「一条规则都没产生动作」和「有动作但分数全不为正」两种情况：
    // 复盘时只有前者才算规则缺失，后者是门槛/评分问题，混在一起就没法归因。
    const candidateRecords = candidates.map((candidate) => ({
        ruleId: candidate.key,
        score: Math.round(candidate.score),
        plan: candidate.plans.join(','),
    }))
    // 执行门槛先于计划评分：不打算执行的动作不能给同计划的其他动作抬分。
    // 手牌溢出：出牌阶段结束时超出手牌上限的牌会被迫弃掉，能现在用掉就别留着。
    // 溢出越多门槛越低，避免「手里一堆牌只能丢」却还主动空过。
    const handOverflow = Math.max(0, active.hand.length - getHandLimit(active))
    // 反向：手牌离上限还有余量时抬高门槛。手里牌本来就不多，
    // 把最后几张换成微弱收益，等于拿下一回合的【闪】/【桃】去换几点即时分。
    // 这条改动主观上更稳但没有胜率证据，所以挂在实验开关后面、默认关闭。
    // 已成对实测（--swing --games 200，400 局，命中 1916 次）：
    // 胜率 49.8%，95%CI [44.9%, 54.6%]，p=0.92 —— 看不到效果，故保持默认关闭。
    const handSlack = Math.max(0, getHandLimit(active) - active.hand.length)
    const slackBias = handSlack > 0 && experimentOn(aiFaction, 'hand_pressure_slack')
        ? Math.min(3, handSlack) * 1.5
        : 0
    if (slackBias !== 0) noteExperiment('hand_pressure_slack')
    // 空城：手里只剩一两张时，出掉最后一张就能重新获得空城保护，门槛略降。
    const kongchengPressure = experimentOn(aiFaction, 'keep_skill_model', true)
        && knowsSkill(active, 'zhugeliang_kongcheng')
        && active.hand.length > 0 && active.hand.length <= 2
        ? active.hand.length * 4
        : 0
    if (kongchengPressure > 0) noteExperiment('keep_skill_model')
    const basePass = handOverflow > 0
        ? Math.max(0, PASS_SCORE - handOverflow * 6)
        : PASS_SCORE + slackBias - kongchengPressure
    const passScore = thresholdFor(dc, 'PASS_SCORE', basePass)
    const viable = viableActions(candidates, passScore)
    if (viable.length === 0) {
        endDecision(dc, 'play', 'PASS', candidateRecords, { reason: 'no-viable', plan: null })
        return false
    }
    const plan = choosePlan(viable)
    // 回合总收益期望：本动作 + 同计划后续动作的折算；用它排序，避免孤立高分把整条线拆散。
    const peersOf = (index: number) => viable
        .filter((_, other) => other !== index)
        .map((peer) => ({ immediate: peer.score, plans: peer.plans }))
    const ranked = viable
        .map((option, index) => ({
            option,
            final: turnValueOf(option.score, option.plans, peersOf(index)) +
                (option.plans.includes(plan) ? PLAN_BONUS : 0),
        }))
        .sort((a, b) => b.final - a.final)
    // 反事实干预：命中谓词时把指定规则提到最前，并允许它绕过 PASS_SCORE 门槛
    const forced = dc ? forcedPlayRule(dc) : null
    const forcedOption = forced ? candidates.find((option) => option.key === forced) : undefined
    const appliedForce = forcedOption ? forced : null
    if (forcedOption) {
        const at = ranked.findIndex((entry) => entry.option.key === forcedOption.key)
        if (at >= 0) ranked.unshift(...ranked.splice(at, 1))
        else ranked.unshift({ option: forcedOption, final: forcedOption.score })
    }
    // 门槛真正改变结论时才算「生效」：有候选够过门槛却被拦下，或本不够而被放行。
    if (dc && passScore !== basePass) {
        const topScore = candidates.reduce((best, option) => Math.max(best, option.score), -Infinity)
        if ((topScore < basePass) !== (topScore < passScore)) noteThresholdDecision('PASS_SCORE')
    }
    // 前瞻只在“规则分看不出高下”时介入：对并列的高影响候选采样若干未知世界，
    // 用真实 AI 推进几步后按兵力/手牌/主公血量裁决。分差明显时仍以规则分为准，
    // 避免一次有偏采样推翻整体策略。
    // 阶段 B：宏动作 PIMC。先把候选压成几条主线（集火/蓄爆/防守/控制/过牌），
    // 每条线只保留先验最高的具象动作，再按信念采样推演几步比较主线收益。
    // 推演只做微调，且必须与第二名拉开 MACRO_MARGIN 才改写排序，避免有偏采样制造抖动。
    let searchMeta: PlayTrace['search'] = null
    if (!appliedForce && rolloutDepth === 0 && experimentOn(aiFaction, 'macro_pimc', true)) {
        const baseTop = ranked[0]
        const topK = experimentOn(aiFaction, 'macro_rep_topk', true)
        // 代表选择的漏斗计数：用来判断 spread=12 与 perMacro=2 是否真的在筛东西
        const funnel: MacroRepFunnel = {
            candidates: 0, buckets: 0, perMacroDropped: 0,
            spreadDropped: 0, limitDropped: 0, gapSum: 0, gapCount: 0,
        }
        // 斩杀窗口强制准入：规则层可能把斩杀线排在一条非伤害动作之后（实测 seed 1000
        // step 141 是「铁索 149 vs 杀 110」），而 spread=12 会把落后 39 分的杀直接筛掉，
        // 搜索就永远看不到斩杀支路。斩杀/主帅斩杀窗口下放开门槛与 spread，
        // 保证「杀」与规则首选至少两条支路进搜索；其余窗口保持原准入不变。
        const killAdmit = killWindow || commanderKill
        const reps = pickMacroReps(
            ranked.map((entry) => ({
                item: entry,
                key: entry.option.key,
                final: entry.final,
                plans: entry.option.plans,
            })).filter((entry) => !!entry.item.option.act),
            killAdmit ? Number.NEGATIVE_INFINITY : passScore,
            killAdmit ? 4 : topK ? 4 : 3,
            killAdmit ? { perMacro: 2 } : topK ? { perMacro: 2, spread: MACRO_REP_SPREAD } : {},
            funnel,
        )
        if (killAdmit && reps.length >= 2) noteExperiment('kill_search_admit')
        // 规则首选本身没进搜索（缺 act）时不能把“剩下的最优”当成改写。
        // 那种情况下 best 只是矮子里拔将军，second 也没有对比意义，MACRO_MARGIN 失效。
        const baseInReps = reps.some((rep) => rep.entry.item.option === baseTop.option)
        if (reps.length >= 2) {
            const tier = experimentOn(aiFaction, 'macro_pimc_deep')
                ? 'deep'
                : killWindow || underThreat ? 'critical' : 'normal'
            const budget = macroBudget(reps.length, tier)
            const plan = macroSearchPlan(reps.length, tier, experimentOn(aiFaction, 'macro_focus', true))
            // 对手响应节点把每个采样世界的推演翻倍：在同一节点上限内先下调采样数，
            // 而不是让单次决策越过 5s/15s 的口径
            const exBudget = useOpponentExpectimax ? expectimaxBudget(reps.length, tier) : null
            if (exBudget) {
                plan.samples = Math.min(plan.samples, exBudget.samples)
                plan.probeSamples = Math.min(plan.probeSamples, plan.samples)
            }
            // 斩杀窗口会多准入 1–2 条支路：按总步数反推每支采样数，
            // 保证「支路数 × 采样数 × plies」不随准入放宽而放大（实测否则单次决策可到 200 秒以上）
            const stepCap = DECISION_NODE_CAP[decisionClassOf(tier)]
            const perSampleSteps = Math.max(1, budget.plies * Math.max(1, reps.length) * (exBudget?.branches ?? 1))
            plan.samples = Math.min(plan.samples, Math.max(8, Math.floor(stepCap / perSampleSteps)))
            plan.probeSamples = Math.min(plan.probeSamples, plan.samples)
            const ismPlan = useIsmcts ? ismctsBudget(tier) : null
            let ismctsMeta: { iterations: number; simulated: number; nodes: number; maxDepth: number } | null = null
            const searchStarted = Date.now()
            const knownIds = state.generals.map((_, index) =>
                new Set(knownHand(state, index).map((c) => c.id)))
            const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
            let evaluated = 0
            rolloutSteps = 0
            rolloutCloneMs = 0
            rolloutCloneCount = 0
            const samplesByRep = reps.map(() => [] as number[])
            const runSample = (sample: number, targets: number[]) => {
                const seed = (seedBase + sample * 0x85ebca6b) >>> 0
                const world = sampleWorld(state, playerId, knownIds, seed, true)
                if (!world) return
                for (let at = 0; at < targets.length; at++) {
                    const index = targets[at]
                    const action = reps[index].entry.item.option.act!
                    const consumeWorld = at === targets.length - 1
                    const branchesBefore = respondBranchCount
                    // 开启对手响应节点时，根动作之后显式展开「响应 / 放弃」两支；
                    // 未开启时保持原来的单线推演，行为逐位不变
                    const value = exBudget
                        ? expectimaxRollout(state, playerId, action, knownIds, seed, {
                            plies: budget.plies,
                            model: opponentModel,
                            world,
                            consumeWorld,
                        })
                        : rolloutAction(state, playerId, action, knownIds, seed, {
                            plies: budget.plies,
                            belief: true,
                            world,
                            consumeWorld,
                        })
                    // 推演内静音，命中要在这里补记，否则 A/B 报告读不出接线是否生效
                    if (respondBranchCount > branchesBefore) noteExperiment('opponent_expectimax')
                    if (value !== null) {
                        samplesByRep[index].push(value)
                        evaluated++
                    }
                }
            }
            if (ismPlan) {
                // ISMCTS 原型：同一批宏线作为根动作，树向下只走到我方本回合的
                // 下一个出牌决策；统计来自每次重新确定化的世界
                const searchFaction = state.players[playerId]?.faction
                const search = searchFaction
                    ? ismctsSearch(state, playerId, searchFaction,
                        reps.map((rep) => ({
                            key: rep.entry.key,
                            act: rep.entry.item.option.act!,
                            final: rep.entry.final,
                        })), knownIds, seedBase, ismPlan)
                    : null
                if (search) {
                    ismctsMeta = search.stats
                    evaluated = search.stats.simulated
                    noteExperiment('ismcts_root')
                    for (const child of search.children) {
                        const at = reps.findIndex((rep) => rep.entry.key === child.key)
                        if (at < 0) continue
                        // 平均叶分按访问次数铺开，medianOf 取到的就是这次搜索的均值
                        for (let n = 0; n < child.visits; n++) samplesByRep[at].push(child.value)
                    }
                }
            }
            // 序贯采样默认关闭：只有补丁显式打开才允许按方差提前停
            const sequential = experimentOn(aiFaction, 'macro_sequential')
            const priors = reps.map((rep) => rep.entry.final)
            let stoppedAt: number | null = null
            const allTargets = reps.map((_, index) => index)
            let targets = allTargets
            for (let sample = 0; sample < (ismPlan ? 0 : plan.samples); sample++) {
                runSample(sample, targets)
                // 粗筛跑完后按分数把预算压到前几条线；与原来的两段式顺序一致
                if (sample + 1 === plan.probeSamples && plan.focus > 0 && plan.focus < reps.length) {
                    const coarse = reps
                        .map((rep, index) => ({
                            index,
                            score: macroScore(rep.entry.final, medianOf(samplesByRep[index])),
                        }))
                        .sort((a, b) => b.score - a.score || a.index - b.index)
                    targets = coarse.slice(0, plan.focus).map((entry) => entry.index)
                }
                // 序贯采样：领先幅度按中位数标准误打折后仍稳过门槛就提前停，
                // 每 8 个世界看一次，避免每一步都重算中位数与偏差
                if (sequential && (sample + 1) % 8 === 0 && sample + 1 < plan.samples
                    && sequentialStop({
                        samples: samplesByRep,
                        targets,
                        priors,
                        floor: MACRO_SEQUENTIAL_FLOOR,
                        margin: MACRO_MARGIN,
                    }) === 'confident') {
                    stoppedAt = sample + 1
                    noteExperiment('macro_sequential')
                    break
                }
            }
            const scored = reps
                .map((rep, index) => {
                    const median = medianOf(samplesByRep[index])
                    return {
                        rep,
                        index,
                        median,
                        score: macroScore(rep.entry.final, median),
                    }
                })
                .sort((a, b) => b.score - a.score)
            const best = scored[0]
            const second = scored[1]
            let swapped = false
            if (baseInReps && best.rep.entry.item.option !== baseTop.option
                && best.score - second.score >= MACRO_MARGIN) {
                const at = ranked.findIndex((entry) => entry.option === best.rep.entry.item.option)
                if (at > 0) {
                    ranked.unshift(...ranked.splice(at, 1))
                    swapped = true
                    noteExperiment('macro_pimc')
                }
            }
            const chosenOption = swapped ? best.rep.entry.item.option : baseTop.option
            searchMeta = {
                tier,
                reps: reps.length,
                plies: ismPlan ? ismPlan.advancePlies : budget.plies,
                probe: ismPlan ? 0 : plan.probeSamples,
                focus: ismPlan ? 0 : plan.focus,
                samples: ismPlan ? ismPlan.iterations : plan.samples,
                evaluated,
                steps: rolloutSteps,
                cloneCount: rolloutCloneCount,
                cloneMs: Math.round(rolloutCloneMs * 10) / 10,
                elapsedMs: Date.now() - searchStarted,
                baseKey: baseTop.option.key,
                bestKey: best.rep.entry.key,
                chosenKey: chosenOption.key,
                swapped,
                /** 规则首选是否真的进了搜索结果集；false 时不可能改写 */
                baseAdmitted: baseInReps,
                margin: Math.round(best.score - second.score),
                funnel,
                sequential: stoppedAt === null ? null : { stoppedAt, planned: plan.samples },
                algorithm: ismPlan ? 'ismcts' : 'pimc',
                expectimax: exBudget
                    ? { branches: exBudget.branches, model: opponentModel, nodes: exBudget.nodes }
                    : null,
                ismcts: ismctsMeta,
                details: scored.map(({ rep, index, median, score }) => ({
                    macro: rep.macro,
                    key: rep.entry.key,
                    prior: Math.round(rep.entry.final),
                    median,
                    score: Math.round(score),
                    samples: samplesByRep[index].length,
                    chosen: rep.entry.item.option === chosenOption,
                })),
            }
        }
    } else if (!appliedForce && rolloutDepth === 0 && experimentOn(aiFaction, 'play_rollout')) {
        const baseTop = ranked[0]
        const near = ranked
            .filter((entry) => !!entry.option.act && entry.final >= passScore &&
                baseTop.final - entry.final <= ROLLOUT_TIE_WINDOW)
            .slice(0, ROLLOUT_MAX_CANDIDATES)
        if (near.length >= 2) {
            const knownIds = state.generals.map((_, index) =>
                new Set(knownHand(state, index).map((c) => c.id)))
            const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
            const values = new Map<PlayOption, number>()
            for (const entry of near) {
                const samples: number[] = []
                for (let sample = 0; sample < ROLLOUT_SAMPLES; sample++) {
                    const value = rolloutAction(state, playerId, entry.option.act!,
                        knownIds, (seedBase + sample * 0x85ebca6b) >>> 0)
                    if (value !== null) samples.push(value)
                }
                if (samples.length > 0) {
                    samples.sort((a, b) => a - b)
                    const mid = samples.length >> 1
                    const median = samples.length % 2 === 1
                        ? samples[mid]
                        : (samples[mid - 1] + samples[mid]) / 2
                    values.set(entry.option, median)
                }
            }
            if (values.size >= 2) {
                const bonusOf = (option: PlayOption): number => {
                    const value = values.get(option)
                    return value === undefined ? 0 : macroScore(0, value) - 0
                }
                ranked.sort((a, b) => (b.final + bonusOf(b.option)) - (a.final + bonusOf(a.option)))
                if (ranked[0].option !== baseTop.option) noteExperiment('play_rollout')
            }
        }
    } else if (!appliedForce && rolloutDepth === 0 && experimentOn(aiFaction, 'value_prior')) {
        // 阶段 C：从自对弈蒸馏的线性价值先验。只比较规则分接近的候选：
        // 克隆局面执行一步，按公开特征（兵力/手牌/装备/判定区/行动方）估胜率，
        // 胜率差达到 VALUE_SWAP_MARGIN 才改写排序，避免先验压过规则的即时判断。
        const baseTop = ranked[0]
        const near = ranked
            .filter((entry) => !!entry.option.act && entry.final >= passScore &&
                baseTop.final - entry.final <= VALUE_TIE_WINDOW)
            .slice(0, VALUE_MAX_CANDIDATES)
        const baseEntry = near.find((entry) => entry === baseTop)
        const valueFaction = aiFaction ?? state.generals[state.activeGeneralIndex]?.faction
        if (valueFaction && near.length >= 2 && baseEntry) {
            const before = valueOf(state, valueFaction)
            const knownIds = state.generals.map((_, index) =>
                new Set(knownHand(state, index).map((c) => c.id)))
            const deltas = near.map((entry) => {
                const after = withSampledWorld(state, playerId, knownIds, 0,
                    (clone) => applyPlayAction(clone, playerId, entry.option.act!),
                    { plies: 0, evaluate: (clone) => valueOf(clone, valueFaction) })
                return { entry, delta: after === null ? -Infinity : after - before }
            })
            const baseDelta = deltas.find((item) => item.entry === baseEntry)!.delta
            const best = deltas.reduce((a, b) => (b.delta > a.delta ? b : a))
            if (Number.isFinite(baseDelta) && Number.isFinite(best.delta)
                && best.entry !== baseEntry && best.delta - baseDelta >= VALUE_SWAP_MARGIN) {
                const at = ranked.indexOf(best.entry)
                if (at > 0) {
                    ranked.unshift(...ranked.splice(at, 1))
                    noteExperiment('value_prior')
                }
            }
        }
    }
    // 计划加权后的排序分要全部记下来：判定 focus-drift 时必须与实际选人同口径，
    // 只比原始 score 会把「计划加成后确实更高的装备」误判成走神（自对弈 seed 8002 step 55：
    // equip_armor score=75 但 defense 计划加成后 103，高于 slash 的 88）。
    // 按候选对象本身索引，不能按 key：同一回合里多张同名装备都报 equip_weapon，
    // 字符串键会让它们的 final 互相覆盖，只剩末位那条的分（自对弈 seed 200027 step 66
    // 手里三把武器，三条候选的 final 全被写成排序最低那条的 52，实际选中的是 116 那条）。
    const finalByCandidate = new Map(ranked.map((entry) => [entry.option, Math.round(entry.final)]))
    // 每条候选都要带上排序分，不只是被选中的那条：复盘筛选用
    // 「other.score > chosen.score 且 other.final < chosen.final」判计划加成翻盘，
    // 缺 final 时 other.final 退化成 0，凡是原始分更高的候选都会被记成假冲突
    // （8 局 486 条出牌决策里 49 条假冲突）。候选表按 candidates 的顺序生成，
    // 用同下标回查对象，避免同名候选（多把武器都报 equip_weapon）互相覆盖。
    const finalRecords = candidateRecords.map((record, index) => {
        const final = finalByCandidate.get(candidates[index])
        return { ...record, final }
    })
    for (const { option, final } of ranked) {
        if (final < passScore && option.key !== appliedForce) break
        if (option.run()) {
            // 只有强制规则真的被执行才算「干预生效」，run() 失败后落到别的动作不能计入
            const forceApplied = appliedForce === option.key ? appliedForce : null
            endDecision(dc, 'play', option.key, finalRecords.map((record, index) => ({
                ...record,
                chosen: record.ruleId === option.key,
                final: candidates[index] === option ? Math.round(final) : record.final,
            })), { plan, forced: forceApplied })
            lastPlayTrace = {
                plan,
                objective: objective ? {
                    kind: objective.kind,
                    targetIndex: objective.targetIndex,
                    reason: objective.reason,
                    sequence: objective.sequence,
                } : null,
                candidates: options.map((candidate) => ({
                    key: candidate.key,
                    score: Math.round(candidate.score),
                    gain: Math.round(candidate.value.gain),
                    risk: Math.round(candidate.value.risk),
                    strategic: Math.round(candidate.value.strategic),
                    final: finalByCandidate.get(candidate),
                    chosen: candidate === option,
                })),
                search: searchMeta,
            }
            return true
        }
    }
    endDecision(dc, 'play', 'PASS', finalRecords, { plan, forced: null })
    return false
}

export interface PlayTrace {
    plan: string
    /** 本次出牌围绕的最高优先级目标；没有明确目标时为 null */
    objective?: {
        kind: string
        targetIndex: number
        reason: string
        sequence: string[]
    } | null
    candidates: Array<{
        key: string
        score: number
        gain?: number
        risk?: number
        strategic?: number
        final?: number
        chosen?: boolean
    }>
    /** 本次宏动作 PIMC 的预算与耗时；未进入搜索时为 null（耗时仅观测，不参与决策） */
    search?: {
        tier: string
        reps: number
        plies: number
        /** 粗筛阶段每条线的采样数；与 samples 相同表示未分段 */
        probe: number
        /** 深筛保留的线数；0 表示全部线跑满 */
        focus: number
        samples: number
        evaluated: number
        steps: number
        cloneCount: number
        cloneMs: number
        elapsedMs: number
        /** 规则先验第一名；用于判断搜索有没有改写 */
        baseKey: string
        /** 搜索分第一名 */
        bestKey: string
        /** 搜索后准备执行的候选 */
        chosenKey: string
        /** 搜索是否真的改写了规则首选 */
        swapped: boolean
        /** 规则首选是否进了搜索结果集；false 时搜索没有改写基准 */
        baseAdmitted?: boolean
        /** 第一名与第二名的搜索分差 */
        margin: number
        /** 代表选择的漏斗计数：判断 spread=12 与 perMacro=2 是否真的在筛东西 */
        funnel?: MacroRepFunnel
        /** 序贯采样提前停止：实际停在第几个世界与计划数；未停为 null */
        sequential?: { stoppedAt: number; planned: number } | null
        /** 搜索算法：PIMC（默认）或 ISMCTS 原型 */
        algorithm?: 'pimc' | 'ismcts'
        /** 对手响应节点的展开情况；未开启时为 null */
        expectimax?: { branches: number; model: string; nodes: number } | null
        /** ISMCTS 的迭代与树规模；未走 ISMCTS 时为 null */
        ismcts?: { iterations: number; simulated: number; nodes: number; maxDepth: number } | null
        /** 每条被搜索的宏线代表的先验、推演中位数与最终分 */
        details: Array<{
            macro: string
            key: string
            prior: number
            median: number | null
            score: number
            samples: number
            chosen: boolean
        }>
    } | null
}

export interface SkillTrace {
    skillId: string
    options: string[]
    chosen: string
}

/**
 * 响应阶段的关键决策快照。只记录闪/桃/无懈/拼点/改判这类会直接影响
 * 血量与资源的询问，供自对弈统计与回归定位“响应期变笨”。
 */
export interface RespondTrace {
    pendingType: string
    targetIndex: number
    /** 当前选择；没有动作即放弃 */
    chosen: string
    candidates: Array<{ key: string; score: number; note?: string }>
    meta: Record<string, unknown>
    /** 无懈窗口里的无懈取值，供失误分类复核 */
    negateValue?: number
    /** 响应期前瞻的预算与结论；未进入搜索时为空（耗时仅观测，不参与决策） */
    search?: RespondSearch | null
}

/**
 * 响应/无懈窗口的前瞻遥测。窗口里只有「当前动作」与「放弃」两个候选，
 * 所以 reps 恒为 2；字段名与 PlayTrace.search 对齐，便于同一套统计聚合。
 */
export interface RespondSearch {
    window: 'respond' | 'negate'
    reps: number
    plies: number
    samples: number
    evaluated: number
    elapsedMs: number
    /** 规则层原本的选择 */
    baseKey: string
    /** 推演后实际执行的选择 */
    chosenKey: string
    /** 推演是否推翻了规则层选择 */
    swapped: boolean
    margin: number
    /** 当前动作与放弃的推演中位数；用于复核「差一点就改」的决策 */
    baseValue: number | null
    altValue: number | null
    /** 无懈窗口：规则层的最高分与无懈取值，供失误分类复核 */
    ruleTop?: number
    negateValue?: number
}

export interface DiscardTrace {
    /** 需要弃掉的张数（手牌上限溢出量）；为 0 时不记录 */
    excess: number
    handBefore: number
    handLimit: number
    /** 每张手牌的保留价值；chosen 表示最终被弃掉 */
    candidates: Array<{ id: string; name: string; keep: number; chosen: boolean }>
}

export interface DraftTrace {
    phase: 'pick' | 'deploy'
    candidates: Array<{ id: string; score: number; chosen?: boolean }>
    chosenId: string
}

let lastPlayTrace: PlayTrace | null = null
let lastSkillTrace: SkillTrace | null = null
let lastRespondTrace: RespondTrace | null = null
let lastRespondSearch: RespondSearch | null = null
let lastDiscardTrace: DiscardTrace | null = null
let draftTraces: DraftTrace[] = []

/** 取走最近一次出牌决策的候选与选择（供对局日志记录） */
export function takePlayTrace(): PlayTrace | null {
    const trace = lastPlayTrace
    lastPlayTrace = null
    return trace
}

/** 取走最近一次技能选项决策 */
export function takeSkillTrace(): SkillTrace | null {
    const trace = lastSkillTrace
    lastSkillTrace = null
    return trace
}

/** 取走最近一次关键响应决策（闪/桃/无懈/拼点/改判） */
export function takeRespondTrace(): RespondTrace | null {
    const trace = lastRespondTrace
    lastRespondTrace = null
    return trace
}

/** 取走最近一次弃牌阶段的决策（只记录真正弃牌的回合） */
export function takeDiscardTrace(): DiscardTrace | null {
    const trace = lastDiscardTrace
    lastDiscardTrace = null
    return trace
}

/** 记录一次选将/布阵决策（斗地主与 3v3 共用） */
export function setDraftTrace(trace: DraftTrace): void {
    draftTraces.push(trace)
}

/** 取走最近一轮的选将/布阵决策（一次可能补多个座位） */
export function takeDraftTraces(): DraftTrace[] {
    const traces = draftTraces
    draftTraces = []
    return traces
}


let collectedPlayOptions: CollectedPlayOption[] | null = null

// ─────────────────────────────────────────────────────────────
// 前瞻推演的注入点：推演模块不反向持有本文件的模块级可变状态
// ─────────────────────────────────────────────────────────────

/** 推演期间的 trace 快照：把会影响真实对局记录的模块级状态整体摘下来 */
function snapshotAiTraces(): AiTraceSnapshot {
    return {
        play: lastPlayTrace,
        skill: lastSkillTrace,
        respond: lastRespondTrace,
        draft: draftTraces,
        collected: collectedPlayOptions,
    }
}

function resetAiTraces(): void {
    lastPlayTrace = null
    lastSkillTrace = null
    lastRespondTrace = null
    draftTraces = []
    collectedPlayOptions = null
}

function restoreAiTraces(snapshot: AiTraceSnapshot): void {
    lastPlayTrace = snapshot.play as PlayTrace | null
    lastSkillTrace = snapshot.skill as SkillTrace | null
    lastRespondTrace = snapshot.respond as RespondTrace | null
    draftTraces = snapshot.draft as DraftTrace[]
    collectedPlayOptions = snapshot.collected as CollectedPlayOption[] | null
}

function takeCollectedPlayOptions(): CollectedPlayOption[] {
    const all = collectedPlayOptions ?? []
    collectedPlayOptions = null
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
    resetCollected: () => { collectedPlayOptions = null },
    takeCollected: takeCollectedPlayOptions,
    bumpRolloutDepth: () => { rolloutDepth++ },
    dropRolloutDepth: () => { rolloutDepth-- },
    bumpRolloutSteps: () => { rolloutSteps++ },
    addCloneMs: (ms: number) => { rolloutCloneMs += ms },
    bumpCloneCount: () => { rolloutCloneCount++ },
    bumpRespondBranch: () => { respondBranchCount++ },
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
    iron_chain: '使用【铁索连环】',
    iron_chain_recast: '重铸【铁索连环】',
    equip_weapon: '装备武器',
    equip_armor: '装备防具',
    equip_plus_horse: '装备+1马',
    equip_minus_horse: '装备-1马',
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

/** 枚举当前出牌阶段可执行的全部动作（与规则 AI 共用同一张决策表） */
export function listPlayOptions(state: GameState, playerId: string): AiPlayOptionView[] {
    collectedPlayOptions = null
    try {
        aiPlayOne(state, playerId, true)
    } catch (err) {
        console.warn('[local-ai] 枚举动作选项失败', err)
    }
    const all = (collectedPlayOptions as CollectedPlayOption[] | null) ?? []
    collectedPlayOptions = null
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
    collectedPlayOptions = null
    try {
        aiPlayOne(state, playerId, true)
    } catch (err) {
        console.warn('[local-ai] 执行动作选项时枚举失败', err)
        return false
    }
    const all = (collectedPlayOptions as CollectedPlayOption[] | null) ?? []
    collectedPlayOptions = null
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
    const handLimit = getHandLimit(active)
    const excess = (active.hand?.length ?? 0) - handLimit
    // 没超出上限也要把弃牌阶段走完，否则回合会停在这里
    if (excess <= 0) return handleDiscard(state, playerId, []) === undefined
    // 花色偏好（急救的红牌、倾国的黑牌等）计入保留价值；下回合视角再修正一层：
    // 行动顺序（我之后还有几个敌人）、距离（够不够得到人）、队友短板（残血无桃）
    const dctx = discardContext(state, playerId, state.activeGeneralIndex)
    const scored = (c: Card) => keepValue(c) + suitAffinity(active, c) + discardContextDelta(c, dctx)
    // 弃牌阶段的补丁层：每张手牌是一个候选，分数沿用保留价值（越低越先弃）。
    // 补丁可以按牌名 veto 某类牌（例如「保留全部【闪】」），或用 priority 改写价值。
    const dc = beginDecision(state, playerId, 'discard')
    const usePatch = dc ? hasHookRules(dc, 'discard') : false
    const ordered = [...active.hand].sort((a, b) => scored(a) - scored(b))
    const picked = usePatch && dc
        ? pickDiscardWithPatch(dc, ordered, excess, scored)
        : ordered.slice(0, excess)
    const ids = picked.map((c) => c.id)
    if (rolloutDepth === 0) {
        lastDiscardTrace = {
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
    return handleDiscard(state, playerId, ids) === undefined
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
 * AI 推进一步。返回是否真的执行了动作，供本地驱动循环判断是否继续。
 */

/** 选将/部署阶段的 AI 行为 */
/** 带选项的技能提示：按收益挑选选项 action */
export function aiAct(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false
    lastRespondTrace = null
    lastRespondSearch = null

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
        const ownIndex = state.generals.findIndex((g) => g.playerId === playerId && g.alive)
        const negateTeam = negateOptions(state, playerId)
        const negateOwner = negateTeam[0]
        // 穷途（闪张郃）：群势力、本回合未发动时可不打实体牌，视为使用【无懈可击】
        const qiongtuIndex = state.generals.findIndex((g) => g.playerId === playerId && g.alive
            && knowsSkill(g, 'shanzhanghe_qiongtu')
            && skillKingdomAllowed(g, 'shanzhanghe_qiongtu')
            && g.qiongtuTurn !== state.turnSerial)
        // 承启（族钟繇）：两张手牌当【无懈可击】，是实体无懈 / 穷途之后的替代响应
        const chengqiIndex = state.generals.findIndex((g) => g.playerId === playerId && g.alive
            && knowsSkill(g, 'zhongyao_zu_chengqi') && canUseChengqiAsNegate(g))
        const target = state.generals[nw.trickTargetIndex]
        const trickUser = state.generals[nw.trickUserIndex]
        const ownTrick = !!trickUser && trickUser.faction === aiFaction
        const allyTarget = !!target && !!aiFaction && target.faction === aiFaction
        const name = nw.trickCardName
        // 无懈按威胁分级，而不是"有锦囊就无懈"
        // 高：己方被判定的乐/兵粮、拆顺己方判定区与关键装备、会致死的一击
        const allyHand = target?.hand ?? []
        const lethalOnAlly = allyTarget && (
            (name === TrickCardName.ARROWS && target!.hp <= 1 && !allyHand.some(isDodge)) ||
            (name === TrickCardName.BARBARIANS && target!.hp <= 1 && !allyHand.some(isSlash)) ||
            (name === TrickCardName.DUEL && target!.hp <= 1 && !allyHand.some(isSlash)) ||
            (name === TrickCardName.FIRE_ATTACK && target!.hp <= 1)
        )
        const enemyTrick = !!trickUser && trickUser.faction !== aiFaction
        const myNegates = negateTeam.reduce((sum, option) => sum + option.cards.length, 0)
        const commanderLow = myGenerals(state, playerId).some(
            ({ g }) => g.seatRole === SeatRole.COMMANDER && g.alive && g.hp <= 2)
        // 无懈窗口的「反制方向」必须按**打出前**的状态判定：handleNegateRespond 会把
        // isCurrentlyNegated 翻一次，writeNegateTrace 在其后才记录，所以 trace 里现成的
        // isCurrentlyNegated 是打完后的值，不能拿来判方向。
        const negatedBefore = !!nw.isCurrentlyNegated
        const counterDirection = negateCounterDirection(ownTrick, negatedBefore)
        // 分级响应：保护关键控制 > 挡致死一击 > 保关键牌 > 保主帅 > 抢节奏。
        // 己方使用的锦囊不主动无懈，只有被敌方无懈后才反制。
        const negateValue = negateScore({
            ownTrick,
            allyTarget,
            isCurrentlyNegated: negatedBefore,
            allyKeyDelayed: allyTarget &&
                (name === TrickCardName.OVERINDULGENCE || name === TrickCardName.SUPPLY_SHORTAGE),
            lethalOnAlly: !!lethalOnAlly,
            // 拆/顺只掉一张牌，无懈是保命资源：只有可能掉到关键牌（延时、牌见底、
            // 装备成堆、本人已经残血）才值得拦
            allyLosingKeyCard: allyTarget &&
                (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL) &&
                (target!.judgeZone.some(isDelayedTrickInJudgeZone) || target!.hand.length <= 2 ||
                    equippedCards(target!).length >= 2 || target!.hp <= 2),
            mediumOnAlly: allyTarget &&
                (name === TrickCardName.DUEL || name === TrickCardName.FIRE_ATTACK) &&
                (target!.hp <= 2 || target!.seatRole === SeatRole.COMMANDER),
            enemyLowHandDraw: !ownTrick && !allyTarget && name === TrickCardName.DRAW_TWO &&
                enemyTrick && (trickUser?.hand.length ?? 9) <= 1,
            enemyGreedyValue: !ownTrick && !allyTarget && name === TrickCardName.DRAW_TWO && enemyTrick,
            aoeNonLethal: allyTarget &&
                (name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS),
            myNegates,
            savingNegate: commanderLow || myNegates <= 1,
        })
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
            lastRespondTrace = {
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
                search: lastRespondSearch,
            }
        }
        if (negateOwner && shouldNegate && negateCard) {
            const negateResult = handleNegateRespond(state, playerId, { cardId: negateCard.id, generalIndex: negateOwner.index })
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
                skillId: 'shanzhanghe_qiongtu',
            })
            if (!qiongtuResult || !('error' in qiongtuResult)) {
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

    // 斗地主/欢乐成双没有行动单元的概念，直接由座次轮转
    if (state.mode !== GameMode.DOUDIZHU && state.mode !== GameMode.HUANLE_SHUANG
        && aiChooseUnit(state, playerId)) return true

    if (aiPlayOne(state, playerId)) return true
    if (aiDiscard(state, playerId)) return true

    const active = getActiveGeneral(state)
    if (active?.playerId === playerId && state.turnPhase === TurnPhase.ACTION) {
        return handleEndTurn(state, playerId) === undefined
    }
    return false
}

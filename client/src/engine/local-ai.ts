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
} from 'sgs3v3-shared'
import { getActiveGeneral, checkGameOver, getAttackRange, getHandLimit } from './game-state'
import { getGeneralById, getSkillDefById, skillBaseId, skillMatches } from './generals'
import { canPlayAsNegate, isBlackCard } from './card-utils'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import {
    checkAndOpenNegateWindow, countTuishiFailures, handleNegateRespond, handleRespond, handleUseCard, handleUseSkill,
    kingdomOf, lukaiXuanzhuUsable,
    negateWindowTimeout, processAutoExecutePending, setRejectedActionsMuted, virtualSlashTargetIndices,
    xiaofanCardUsable, xiaofanCategoryCount, xiaofanResponseCandidates,
} from './game-actions'
import { AI_PLAYER_ID, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { getRandomCursor, randomInt, setRandomCursor } from './rng'
import { hasRole, rolesOf, synergyWeight } from './general-meta'
import { bestDeployment, pickValue, positionScore, rankDeployments } from './position-score'
import { expectedSlashes } from './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateScore, presetPriority, targetScore,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import { detectObjective, type ObjectivePlan } from './ai-objective'
import { tauntScore, tauntVector, threatLevel } from './ai-taunt'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire, lossBenefit, suitAffinity } from './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import { chainSplashValue, dodgeHoldValue, delayedSuccessChance, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, slashNature, teamView } from './ai-forecast'
import { damageAppetite, damageSeverity } from './ai-damage'
import { planGuanxing } from './ai-guanxing'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta, situationalKeepDelta } from './ai-keep'
import { macroBudget, macroScore, macroSearchPlan, pickMacroReps, MACRO_MARGIN, MACRO_REP_SPREAD } from './ai-pimc'
import { valueOf } from './ai-value'
import { enemyPlans, exportMemory, guessHand, handDodgeChance, importMemory, knownHand, knownSuits } from './ai-memory'
import { declineOf, exportDeclines, importDeclines } from './public-events'
import { handTendencyOf, type HandTendency } from './hand-tendency'
import { lethalLine } from './lethal'
import { cardUseInfo, slashQuota, zhichiImmuneNow } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill, skillBlockedReason, skillKingdomAllowed } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { beginDecision, endDecision, setAuditMuted } from './ai-audit'
import { applyChoicePatches, applyPatchToOptions, experimentOn, forcedPlayRule, hasHookRules, noteExperiment, noteThresholdDecision, pickBestChoice, setVariantMuted, thresholdFor, type Choice } from './ai-variant'
import { bestStealSlot, duanliangTargetLegal, isJiaozhaoSealed, jinjiuTurnsWineIntoSlash, juzhanForbiddenIndex, pickBanghuaiChoice, pickDanshouChoice, pickJiangchiChoice, pickJiefanTarget, pickQingnangPlan, pickYijiReceiver, rendeOpportunity, selfTargetOnly, stealableEquipSlots } from './general-playbook'

const SLASH_NAMES: string[] = [BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH]

function isSlash(card: Card): boolean {
    return card.category === CardCategory.BASIC && SLASH_NAMES.includes(card.name)
}

function isDodge(card: Card): boolean {
    return card.category === CardCategory.BASIC && card.name === BasicCardName.DODGE
}

function isPeach(card: Card): boolean {
    return card.category === CardCategory.BASIC && card.name === BasicCardName.PEACH
}

const DAMAGE_TRICK_NAMES: string[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
]

function isDamageCardLike(card: Card): boolean {
    return isSlash(card) || DAMAGE_TRICK_NAMES.includes(card.name)
}

function isEnemy(state: GameState, g: { faction: Faction }, playerId: string): boolean {
    const ownFaction = state.players[playerId]?.faction
    return !!ownFaction && g.faction !== ownFaction
}

/**
 * 巧言（李肃）：回合外且武将牌上没有“珠”时，受到的伤害会被锁定技防止，
 * 放弃出【杀】/【闪】比交牌响应更划算。
 */
function qiaoyanWillPrevent(state: GameState, targetIndex: number): boolean {
    const target = state.generals[targetIndex]
    return !!target && knowsSkill(target, 'lisu_qiaoyan')
        && state.activeGeneralIndex !== targetIndex
        && (target.generalPile?.length ?? 0) === 0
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

function isRedCard(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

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
function equipCardValue(card: Card): number {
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
function trickValue(card: Card): number {
    switch (card.name) {
        case TrickCardName.NEGATE: return 92
        case TrickCardName.DRAW_TWO: return 90
        case TrickCardName.STEAL: return 78
        case TrickCardName.DISMANTLE: return 76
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
function staticKeepValue(card: Card): number {
    if (isPeach(card)) return 100
    if (isDodge(card)) return 90
    if (isSlash(card)) return 80
    if (card.name === BasicCardName.WINE) return 55
    if (card.category === CardCategory.EQUIPMENT) return equipCardValue(card)
    if (card.category === CardCategory.TRICK) return trickValue(card)
    return 70
}

/**
 * 当前决策的情境。同一张牌在不同局面下价值不同：
 * 残血时闪/酒更值钱，满血且没人打得到时闪可以让路，
 * 能斩杀时杀/酒/武器更值钱。
 */
interface KeepContext {
    self?: GeneralView
    /** 敌方下一轮预计能落到自己身上的【杀】（已扣除手里已有的闪） */
    hpPressure: number
    /** 自己这回合是否能直接砍到一个残血敌人 */
    killWindow: boolean
    /** 我方（含自己）手里的桃数 */
    teamPeaches: number
    /** 技能留牌模型：按武将偏好、延时锦囊与潜袭威胁调整 */
    skillModel: boolean
    /** 重复牌衰减：第 3 张闪/杀开始降值 */
    duplicateModel: boolean
    allyJudgeNeedsNegate: boolean
    qianxiPressure: boolean
}

let keepCtx: KeepContext | null = null

/** 敌方一回合最多能出几张杀：连弩、咆哮会突破一张的限制 */
function enemySlashAttempts(g: GeneralView): number {
    const base = expectedSlashes(g.hand.length)
    if (knowsSkill(g, 'zhangfei_paoxiao')) return Math.max(base, 2)
    if (g.equip.weapon?.name === EquipmentCardName.CROSSBOW) return Math.max(base, 2)
    return base
}

function buildKeepContext(state: GameState, playerId: string, selfIndex?: number): KeepContext {
    const faction = state.players[playerId]?.faction
    const self = selfIndex !== undefined && selfIndex >= 0 ? state.generals[selfIndex] : undefined
    const skillModel = experimentOn(faction, 'keep_skill_model', true)
    const duplicateModel = experimentOn(faction, 'keep_duplicate_decay', true)
    let hpPressure = 0
    let teamPeaches = 0
    let killWindow = false
    let allyJudgeNeedsNegate = false
    let qianxiPressure = false
    if (faction) {
        for (const g of state.generals) {
            if (!g.alive) continue
            if (g.faction === faction) {
                teamPeaches += g.hand.filter(isPeach).length
                continue
            }
            if (self && getAttackRange(self, g, state.generals).inRange && g.hp <= 1) killWindow = true
        }
        if (self) {
            // 己方手牌是明牌：手里有几张闪就抵消几刀，剩下的才是真压力
            let attempts = 0
            for (const g of state.generals) {
                if (!g.alive || g.faction === faction) continue
                // 够不到的敌人出不了杀
                if (getAttackRange(g, self, state.generals).inRange) attempts += enemySlashAttempts(g)
            }
            hpPressure = Math.max(0, attempts - self.hand.filter(isDodge).length)
            if (skillModel) {
                const judgedAllies = state.generals.filter((g) =>
                    g.alive && g.faction === faction && (g.judgeZone?.length ?? 0) > 0)
                allyJudgeNeedsNegate = self.hand.length > 3
                    && judgedAllies.some((g) => !g.hand.some((c) => canPlayAsNegate(g, c)))
                qianxiPressure = state.generals.some((g) =>
                    g.alive && g.faction !== faction && knowsSkill(g, 'madai_qianxi')
                    && getAttackRange(g, self, state.generals).distance <= 1)
            }
        }
    }
    if (skillModel && self
        && (allyJudgeNeedsNegate || qianxiPressure || self.hand.some((c) => skillKeepDelta(c, self) !== 0))) {
        noteExperiment('keep_skill_model')
    }
    if (duplicateModel && self && self.hand.some((c) => duplicateKeepDelta(c, self.hand) < 0)) {
        noteExperiment('keep_duplicate_decay')
    }
    return {
        self,
        hpPressure: Math.min(3, hpPressure),
        killWindow,
        teamPeaches,
        skillModel,
        duplicateModel,
        allyJudgeNeedsNegate,
        qianxiPressure,
    }
}

function applyKeepContext(
    base: number,
    card: Card,
    self: GeneralView | undefined,
    ctx: Pick<KeepContext, 'hpPressure' | 'killWindow' | 'teamPeaches'>,
): number {
    if (!self) return base
    const lowHp = self.hp <= 2
    const fullHp = self.hp >= self.maxHp
    const pressured = ctx.hpPressure >= 0.9
    const quiet = ctx.hpPressure < 0.4
    let v = base
    if (isPeach(card)) {
        // 残血且队里只有这一张桃：比什么都金贵
        if (lowHp && ctx.teamPeaches <= 1) v += 8
        // 满血、队里桃够分：这张桃可以当成普通资源弃掉
        else if (fullHp && ctx.teamPeaches >= 2) v -= 12
    } else if (isDodge(card)) {
        if (lowHp) v += 8
        if (pressured) v += 10
        else if (quiet && self.hp >= 3) v -= 14
    } else if (isSlash(card)) {
        if (ctx.killWindow) v += 23
    } else if (card.name === BasicCardName.WINE) {
        // 酒既能配合斩杀，也能在自己濒死时当桃
        if (ctx.killWindow) v += 18
        if (lowHp) v += 12
    } else if (card.category === CardCategory.EQUIPMENT) {
        if (card.equipSlot === EquipSlot.ARMOR && pressured) v += 6
        else if (card.equipSlot === EquipSlot.PLUS_HORSE && pressured) v += 5
        else if (card.equipSlot === EquipSlot.WEAPON && ctx.killWindow) v += 5
        else if (card.equipSlot === EquipSlot.MINUS_HORSE && ctx.killWindow) v += 3
    }
    return v
}

/** 嚣翻响应是否值得：回合外 X=0 无后续弃置，自己回合 X≥1 时只在残血搏命 */
function xiaofanResponseWorth(state: GameState, general: GameState['generals'][number]): boolean {
    return xiaofanCategoryCount(state, general) === 0 || general.hp <= 2
}

/** 保留价值：越高越不想弃掉。subject 用于代价支付时按持牌角色的体力评估 */
function keepValue(card: Card, subject?: GeneralView): number {
    const ctx = keepCtx
    if (!ctx) return staticKeepValue(card) + keepTieBreak(card)
    return contextualKeepValue(card, subject ?? ctx.self, ctx)
}

function contextualKeepValue(card: Card, subject: GeneralView | undefined, ctx: KeepContext): number {
    let value = applyKeepContext(staticKeepValue(card), card, subject, ctx)
    if (subject) {
        if (ctx.skillModel) {
            value += skillKeepDelta(card, subject)
            // 延时锦囊/潜袭威胁只看自己手里的牌，替别人选弃牌时不套用
            if (subject === ctx.self) value += situationalKeepDelta(card, ctx)
        }
        if (ctx.duplicateModel) value += duplicateKeepDelta(card, subject.hand)
    }
    return value + keepTieBreak(card)
}

/** 给定局面下某张牌的保留价值（供回归检查使用） */
export function keepValueInContext(state: GameState, playerId: string, selfIndex: number, card: Card): number {
    const ctx = buildKeepContext(state, playerId, selfIndex)
    return contextualKeepValue(card, ctx.self, ctx)
}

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
const SKILL_SCORE: Record<string, number> = {
    // 魏
    caocao_jianxiong: 14, simayi_fankui: 22, simayi_guicai: 12, zhangliao_tuxi: 18,
    guojia_tiandu: 8, guojia_yiji: 24, guojia_jie_yiji: 24, zhenji_luoshen: 20, zhenji_qingguo: 12,
    xiahouyuan_shensu: 10, xuhuang_jie_duanliang: 10, xiahoudun_ganglie: 16, wenpin_zhenwei: 12,
    // 蜀
    liubei_rende: 18, guanyu_wusheng: 16, guanyu_zhongyi: 8, zhangfei_paoxiao: 20,
    zhugeliang_guanxing: 18, zhugeliang_kongcheng: 16, zhaoyun_longdan: 16, zhaoyun_jiuzhu: 8,
    machao_mashu: 10, machao_tieqi: 14, huangyueying_jizhi: 12, huangyueying_qicai: 12,
    jiangwei_tiaoxin: 12, jiangwei_zhiji: 8,
    // 吴
    sunquan_zhiheng: 22, ganning_qixi: 14, huanggai_kurou: 18, zhouyu_yingzi: 14,
    zhouyu_fanjian: 14, daqiao_guose: 14, daqiao_liuli: 16, sunshangxiang_jieyin: 10,
    sunshangxiang_xiaoji: 10, sunjian_yinghun: 12, xiaoqiao_tianxiang: 16, xiaoqiao_hongyan: 6,
    sunce_jiang: 10, sunce_jie_jiang: 10, sunce_hunzi: 6, sunce_jie_hunzi: 6, zhugejin_mingzhe: 8, zhugejin_huanshi: 8, zhugejin_hongyuan: 8,
    zhugejin_jing_mingzhe: 8, zhugejin_jing_hongyuan: 10, simayi_jing_guicai: 14, simayi_jing_jiaozhao: 16, simayi_jing_cangqi: 20, xuhuang_jing_duanliang: 12,
    // 群
    huatuo_jijiu: 12, huatuo_qingnang: 14, lvbu_wushuang: 20, diaochan_lijian: 14,
    diaochan_biyue: 8, pangde_mashu: 10, pangde_jianchu: 14, jiaxu_wansha: 8,
    jiaxu_luanwu: 10, jiaxu_weimu: 10,
    // 平衡版扩展
    chengong_mingce: 14, chengong_zhichi: 12, jushou_jianying: 16, jushou_shibei: 10,
    fuwan_moukui: 12, zhangjiao_leiji: 14, zhangjiao_guidao: 12, zhangjiao_jie_leiji: 16, zhangjiao_jie_guidao: 12,
    lidian_xunxun: 16, lidian_wangxi: 10,
    xuchu_jie_luoyi: 16, dengai_tuntian: 18, dengai_zaoxian: 12, dengai_jixi: 12,
    xunyou_qice: 20, xunyou_zhiyu: 10, wangyi_zhenlie: 12, wangyi_miji: 10,
    wangji_qizhi: 14, wangji_jinqu: 8, yuejin_xiaoguo: 12,
    litong_tuifeng: 14, caocao_jie_jianxiong: 16, dianwei_jie_qiangxi: 16,
    machao_jie_tieqi: 16, madai_qianxi: 14, sp_sunshangxiang_liangzhu: 12,
    sp_sunshangxiang_fanxiang: 8, zhoucang_zhongyong: 14, zhoucang_jie_zhongyong: 14, yanyan_juzhan: 14,
    wangping_feijun: 14, wangping_binglue: 8, huangquan_dianhu: 14, huangquan_jianji: 12,
    sunqian_qianya: 10, sunqian_shuomeng: 8, lingtong_xuanfeng: 14, ganning_jie_fenwei: 10,
    zhouyu_jie_yingzi: 12, zhouyu_jie_fanjian: 14, luxun_jie_qianxun: 12, luxun_jie_lianying: 12,
    guyong_shenxing: 8, guyong_jie_shenxing: 8, guyong_bingyi: 10, guyong_jie_bingyi: 10, dingfeng_duanbing: 14, dingfeng_fenxun: 8,
    yufan_zongxuan: 8, yufan_jie_zongxuan: 8, yufan_zhiyan: 10, yufan_jie_zhiyan: 10, zumao_yinbing: 10, zumao_juedi: 10,
    jiangwan_jing_shengxi: 14, jiangwan_jing_shoucheng: 12,
    zhugeke_aocai: 10, zhugeke_duwu: 16, lingcao_dufeng: 14, caifuren_qieting: 8,
    caifuren_xianzhou: 10, lvbu_jing_zhanshen: 16, dianwei_jie_ninge: 14,
    xiahoudun_jing_ganglie: 16, lvbu_jing_mashu: 10,
    // 洛书版扩展（三）：界将升级
    sunshangxiang_jie_jieyin: 14, sunshangxiang_jie_xiaoji: 14, daqiao_jie_guose: 16,
    chengpu_jie_lihuo: 16, chengpu_chunlao: 10, caifuren_jie_qieting: 12,
    caoxiu_qianju: 10, wangyi_jie_zhenlie: 16, taishici_hanzhan: 12,
    // 洛书版扩展（四）：新增武将
    guohuai_jingce: 16, sunxiu_yanzhu: 12, sunxiu_xingxue: 14,
    zhuhuan_fenli: 10, zhuhuan_pingkou: 14, huangzhong_liegong: 20,
    zhuzhi_anguo: 14, zhugezhan_zuilun: 12, zhugezhan_fuyin: 14,
    zhangxiu_xiongluan: 18, zhangxiu_congjian: 8, liru_juece: 10,
    liru_mieji: 12, liru_fencheng: 18, lisu_qiaoyan: 12, lisu_xianzhu: 10,
    xujing_yuxu: 14, xujing_shijian: 8, quyi_fuqi: 14, quyi_jiaozi: 16,
    // 洛书版扩展（五）：新增武将
    zhonghui_quanji: 14, zhonghui_zili: 16, zhonghui_paiyi: 16,
    zhangchunhua_jueqing: 16, zhangchunhua_shangshi: 14, zhangchunhua_jianmie: 14,
    caozhang_jiangchi: 14, zhangsong_qiangshi: 12, zhangsong_xiantu: 12,
    fuhuanghou_zhuikong: 14, fuhuanghou_xuanqiu: 12, zhuran_danshou: 16,
    caochong_chengxiang: 18, caochong_renxin: 14, mizhu_ziyuan: 14, mizhu_jujia: 16,
    caorui_huituo: 18, caorui_mingjian: 14, liufeng_xiansi: 14, zhanghe_qiaobian: 16,
    xuezong_funan: 14, xuezong_jiexun: 12, jiangqin_shangyi: 12,
    jiangqin_jianyi: 10,
    // 洛书版扩展（十）
    qiaozhou_zhiming: 14, qiaozhou_xingbu: 16,
    liuyan_tushe: 18, liuyan_limu: 16,
    lvbu_jie_liyu: 18,
    // 竞版调整（伏完-竞 / 界刘封 / 界貂蝉 / 张郃-竞）
    fuwan_jing_moukui: 14, liufeng_qinling: 14, zhanghe_jing_qiaobian: 16,
    diaochan_jie_qiaoji: 12, diaochan_jie_lihun: 16,
    // 洛书扩充（2026-11-13）
    yanyan_jie_juzhan: 14, machao_zhuan_zhuiming: 16, machao_zhuan_mashu: 10,
    zhanghe_sp_zhouxuan: 18, xunyou_zu_baichu: 16, xunyou_zu_daojie: 10,
    xunyou_zu_qice: 18,
    // 洛书扩充 第二批（2026-11-13）
    caoshuang_mou_jianzhuan: 18, caoshuang_mou_fanshi: 12, caoshuang_mou_fudou: 16,
    liubei_shen_longnu: 16, liubei_shen_jieying: 12,
    // 洛书扩充 第三批（2026-11-13）
    simayi_shen_renjie: 16, simayi_shen_baiyin: 14, simayi_shen_lianpo: 20,
    simayi_shen_jilue: 22, simayi_shen_guicai: 12, simayi_shen_fangzhu: 14,
    simayi_shen_jizhi: 14, simayi_shen_zhiheng: 18, simayi_shen_wansha: 12,
    xushao_jie_yingmen: 16, xushao_jie_pingjian: 18,
    // 族钟氏（2026-11-14）
    zhonghui_zu_yuzhi: 14, zhonghui_zu_xieshu: 12, zhonghui_zu_baozu: 20,
    zhongyu_zu_jiejian: 14, zhongyu_zu_huanghan: 12, zhongyu_zu_baozu: 20,
    zhongyao_zu_chengqi: 16, zhongyao_zu_jieli: 10, zhongyao_zu_baozu: 20,
    // 族王氏（2026-11-14）
    wanghun_zu_fuxun: 14, wanghun_zu_chenya: 12, wanglun_zu_qiuxin: 16,
    wanglun_zu_jianyuan: 12, wangguang_zu_lilun: 16, wangguang_zu_jianji: 18,
    wangling_zu_zhongliu: 16,
    // 族荀采 / 族荀谌（2026-11-14）
    wuxian_zu_muyin: 12, xuncai_zu_lieshi: 16, xuncai_zu_dianzhan: 16,
    xuncai_zu_huanyin: 14, xuncai_zu_daojie: 10,
    xunchen_zu_sankuang: 18, xunchen_zu_beishi: 16, xunchen_zu_daojie: 10,
    // 神孙权（2026-11-14）
    sunquan_shen_yuheng: 20, sunquan_shen_dianli: 18, sunquan_shen_shengzhi: 12,
    sunquan_shen_quandao: 16, sunquan_shen_chigang: 14,
    // 陈珪 / 谋沮授 / 承许攸（2026-11-16）
    chengui_yingtu: 18, chengui_congshi: 14,
    jushou_mou_zuojun: 18, jushou_mou_muwang: 14,
    xuyou_cheng_lipan: 20, xuyou_cheng_qingxi: 16, xuyou_cheng_jinmie: 16,
}

/** 前锋位额外权重：偏向输出与压制能力 */
const FLANK_SKILL_SCORE: Record<string, number> = {
    zhangfei_paoxiao: 14, lvbu_wushuang: 14, machao_tieqi: 10, pangde_jianchu: 10,
    guanyu_wusheng: 10, zhaoyun_longdan: 10, huanggai_kurou: 10, sunquan_zhiheng: 10,
    zhouyu_fanjian: 10, diaochan_lijian: 10, jiangwei_tiaoxin: 8, ganning_qixi: 8,
    daqiao_guose: 8, jiaxu_luanwu: 8, xuhuang_jie_duanliang: 6, guojia_yiji: 6, guojia_jie_yiji: 6,
    huatuo_qingnang: 6, sunshangxiang_jieyin: 6,
    dianwei_jie_qiangxi: 8, zhugeke_duwu: 8, lingcao_dufeng: 8, madai_qianxi: 6,
    xunyou_qice: 6, wangping_feijun: 6, dingfeng_duanbing: 8, xuchu_jie_luoyi: 8,
    machao_jie_tieqi: 8,
    // 洛书版扩展（三）：界将升级（前锋位加成）
    zhangfei_tishen: 8, caoxiu_jie_qingxi: 8, chengpu_jie_lihuo: 8,
    taishici_hanzhan: 6, sunshangxiang_jie_jieyin: 6,
}

/**
 * 2013 统率三军抓将梯度（社区经验，非官方数值）
 * 首抓：郭嘉 > 刘备 ≈ 张辽 > 华佗 > 黄月英 > 黄盖 > 诸葛亮 ≈ 司马懿 > 孙权
 */
const GENERAL_TIER_SCORE: Record<string, number> = {
    guojia: 26, liubei: 22, liubei_jie: 22, zhangliao: 21, huatuo: 20,
    huangyueying: 16, huanggai: 14, zhugeliang: 8, simayi: 8, sunquan: 5,
    zhangfei: 6, lvbu: 5, machao: 4, zhaoyun_jing: 4, guanyu: 4, zhouyu: 4,
    daqiao: 4, ganning: 4, diaochan: 3, pangde: 3, xiahoudun: 3, caocao: 3,
    xiaoqiao: 2, sunshangxiang: 2, zhenji: 2, sunjian: 2, xuhuang_jing: 2,
    zhangjiao_jie: 6,
    zhugejin: 1, jiaxu: 1, jiangwei: 1, wenpin: 0, xiahouyuan: 0, sunce: 0,
    jiangwei_jie: 7, wenpin_jing: 3,
    // 平衡版扩展（自用，权重为体验向估计）
    simayi_jing: 6, xuchu_jie: 4, lidian_jie: 5, dengai: 6, xunyou: 6, wangyi: 3,
    wangji: 4, yuejin: 2, litong: 3, caocao_jie: 3, dianwei_jie: 4,
    machao_jie: 4, madai: 4, sunshangxiang_sp: 3, zhoucang: 3, yanyan: 3,
    wangping: 4, huangquan_jing: 3, sunqian: 3, lingtong: 4, ganning_jie: 3,
    sunqian_jie: 4,
    zhouyu_jie: 5, luxun_jie: 5, guyong: 4, dingfeng: 5, yufan: 3, zumao: 3,
    zhugeke: 5, lingcao: 4, caifuren: 3, lvbu_jing: 4, chengong: 5, jushou: 4,
    fuwan: 3, zhangjiao: 4, xiahoudun_jing: 4,
    // 洛书版扩展（权重为体验向估计）
    liuchen: 5, huaxiong_jie: 4, weiyan: 4,
    luji: 6, haozhao: 5, xuyou: 7, handang: 5, fazheng: 6, masu: 4, zhongyao: 5,
    chengpu: 5, cenhun: 3, sundeng: 4, guotu: 5, caoxiu: 4, 
    xiahoushi: 3, gongsunyuan: 4, quancong: 4,
    // 洛书版扩展（二）
    xiahouyuan_jie: 5, caoren: 6, guanyinping: 5, chenqun: 5, xunyu: 7,
    zhurong_jie: 5, liushan: 5, zhangzhaozhanghong_jie: 5, dongzhuo: 5, pangtong: 5,
    yanliangwenchou_jie: 5, wolong: 7, taishici: 6, zhoufei: 4, lusu: 6,
    bulianshi_jie: 4, kuailiangkuaiyue: 5, gaoshun_jie: 5, zhoufang: 4,
    zhugeliang_jie: 8, sunjian_jie: 7, sunce_jie: 7, guojia_jie: 8, huanggai_jie: 6,
    pangde_jie: 5, jiaxu_jie: 6, chengong_jie: 6,
    // 洛书版扩展（三）：界将升级
    sunshangxiang_jie: 4, daqiao_jie: 5, chengpu_jie: 6, caifuren_jie: 4,
    caoxiu_jie: 5, wangyi_jie: 5, zhangfei_jie: 7, taishici_jie: 7,
    // 洛书版扩展（四）：新增武将
    guohuai_jie: 5, sunxiu: 5, zhuhuan: 5, huangzhong_jie: 6, zhuzhi: 5, zhugezhan: 5,
    zhangxiu: 5, liru: 6, lisu: 3, xujing: 6, quyi: 5,
    // 洛书版扩展（五）：新增武将
    zhonghui_jie: 6, zhangchunhua_jie: 5, caozhang_jie: 5, zhangsong_jie: 5,
    fuhuanghou_jie: 5, zhuran_jie: 6, caochong_jie: 6, mizhu: 5, caorui: 6,
    xuezong: 6,
    // 洛书版扩展（十）
    qiaozhou: 5, liuyan: 6, lvbu_jie: 5,
    // 新增吴景
    wujing: 6,
    // 族钟氏（2026-11-14）
    zhonghui_zu: 5, zhongyu_zu: 5, zhongyao_zu: 6,
}

/** 主帅位适配度：支援型（郭嘉/华佗/刘备）与压制型（甘宁/大乔/周瑜/孙权/黄盖）优先，张辽/文聘不适合主帅 */
const COMMANDER_FIT: Record<string, number> = {
    guojia: 24, huatuo: 22, liubei: 20, liubei_jie: 20,
    ganning: 16, sunquan: 16, daqiao: 14, zhouyu: 14, huanggai: 12,
    simayi: 10, zhugeliang: 8, caocao: 8, xiahoudun: 8, xiaoqiao: 6, sunjian: 6,
    zhangfei: 4, lvbu: 4, machao: 4, guanyu: 4, zhaoyun_jing: 4,
    pangde: 2, zhenji: 2, diaochan: 2, xuhuang_jing: 2, jiaxu: 2,
    zhangliao: -30, wenpin: -14, xiahouyuan: -6, sunce: -4,
    wenpin_jing: -14, jiangwei_jie: 2, sunqian_jie: 5,
    guyong: 10, sunqian: 4, dengai: 6, jushou: 4, huangquan_jing: 4,
    wangping: 4, zhouyu_jie: 8, zhugeke: 6, caifuren: 2, lingtong: 4, yanyan: 4,
    zhoucang: 4, dingfeng: 4, xunyou: 6, lidian_jie: 4, simayi_jing: 6, wangji: 6,
    xiahoudun_jing: 8,
    guojia_jie: 22, wolong: 14, lusu: 12, xunyu: 12, chenqun: 8, kuailiangkuaiyue: 8,
    sunjian_jie: 8, zhoufei: 6, bulianshi_jie: 6, caoren: 6, zhangzhaozhanghong_jie: 6,
    zhugeliang_jie: 8, sunce_jie: 2, xiahouyuan_jie: 0, guanyinping: 2, taishici: 4,
    gaoshun_jie: 2, dongzhuo: -4, pangtong: 6, liushan: 10, zhoufang: 4,
}

/** 冷色偏压制型主帅，暖色偏支援型主帅 */
const SUPPORT_COMMANDERS = ['guojia', 'huatuo', 'liubei', 'liubei_jie']
const PRESSURE_COMMANDERS = ['ganning', 'daqiao', 'zhouyu', 'sunquan', 'huanggai', 'xiahoudun', 'zhangfei', 'lvbu']

/** 与已选武将的组合协同加成（按真实联动权重累加，封顶 12） */
function synergyBonus(generalId: string, picked: GeneralDefinition[]): number {
    let bonus = 0
    for (const g of picked) bonus += synergyWeight(generalId, g.id)
    return Math.min(bonus, 12)
}

/** 拆对方组合：对手已有搭档时，抢走其缺的那一半；抢核心搭档的价值高于普通同定位补位 */
function denialBonus(generalId: string, rivalPicked: GeneralDefinition[]): number {
    let best = 0
    for (const g of rivalPicked) best = Math.max(best, synergyWeight(generalId, g.id))
    return Math.min(10, Math.round(best * 1.2))
}

/**
 * 阵容缺口：主帅（辅助/盾）一席、边锋（输出/核心）两席，
 * 缺哪个位置就补哪个位置，凑齐后同定位继续堆叠边际收益递减。
 */
function compositionBonus(generalId: string, myPicked: GeneralDefinition[]): number {
    if (myPicked.length === 0) return 0
    const owned = myPicked.map((g) => rolesOf(g.id))
    const damageCount = owned.filter((roles) => roles.includes('damage') || roles.includes('core')).length
    const supportCount = owned.filter((roles) => roles.includes('support') || roles.includes('tank')).length
    const canDamage = hasRole(generalId, 'damage') || hasRole(generalId, 'core')
    const canSupport = hasRole(generalId, 'support') || hasRole(generalId, 'tank')
    const bonus = Math.max(damageCount < 2 && canDamage ? 14 : 0, supportCount < 1 && canSupport ? 14 : 0)
    const overlap = rolesOf(generalId).filter((role) => owned.some((roles) => roles.includes(role))).length
    return bonus - overlap * 3
}

const DRAFT_POSITIONS = ['commander', 'flankA', 'flankB'] as const

/**
 * 克制：候选人在对位修正（双方能力向量）下最好的一席。
 * 压制敌方输出、又扛得住敌方伤害的武将得正分，被敌方克制得负分。
 */
function counterBonus(def: GeneralDefinition, rivalPicked: GeneralDefinition[], faction: Faction): number {
    if (rivalPicked.length === 0) return 0
    const best = Math.max(...DRAFT_POSITIONS.map((position) =>
        positionScore(def, position, { faction, rival: rivalPicked }).matchup))
    return best * 1.5
}

export type DraftScore = { base: number; synergy: number; denial: number; composition: number; counter: number; position: number; total: number }

/** 抓将评分拆解：base 看武将本身，position 看加入后的最佳三人部署提升，其余看局势 */
export function draftScore(
    def: GeneralDefinition,
    myPicked: GeneralDefinition[],
    rivalPicked: GeneralDefinition[],
    ctx?: { faction: Faction; pickStep: number },
): DraftScore {
    const base = scoreGeneral(def)
    const synergy = synergyBonus(def.id, myPicked)
    const denial = denialBonus(def.id, rivalPicked)
    const composition = compositionBonus(def.id, myPicked)
    const faction = ctx?.faction ?? Faction.COOL
    const counter = counterBonus(def, rivalPicked, faction)
    const position = pickValue(def, {
        faction,
        pickStep: ctx?.pickStep ?? 0,
        team: myPicked,
        rival: rivalPicked,
    }).deployGain
    // 位置项只做同强度下的排序修正；系数压到 0.5，避免位置先验盖过抢人与武将强度
    return {
        base, synergy, denial, composition, counter, position,
        total: base + synergy + denial + composition + counter + position * 0.5,
    }
}

/** 武将综合评分：抓将梯度 + 体力 + 技能数量/类型 + 强技能权重 */
function scoreGeneral(def: GeneralDefinition): number {
    if (!def) return 0
    let score = def.maxHp * 10 + (GENERAL_TIER_SCORE[def.id] ?? 0)
    for (const skill of def.skills ?? []) {
        score += SKILL_SCORE[skill.id] ?? 6
        if (skill.type === SkillType.ACTIVE) score += 5
        else if (skill.type === SkillType.LOCKED) score += 4
        else if (skill.type === SkillType.LIMITED) score += 2
        else if (skill.type === SkillType.AWAKENED) score += 1
        else score += 3
    }
    // 3 血武将容错更低，适当扣分
    if (def.maxHp <= 3) score -= 6
    return score
}

/** 按座位职责评分：主帅看体力与主帅适配度，前锋看输出/控制；保留作 A/B 对照 */
function scoreGeneralForRole(def: GeneralDefinition, role: 'commander' | 'flank', faction: Faction): number {
    const base = scoreGeneral(def)
    const roles = rolesOf(def.id)
    if (role === 'commander') {
        let fit = COMMANDER_FIT[def.id] ?? 0
        if (faction === Faction.COOL && PRESSURE_COMMANDERS.includes(def.id)) fit += 6
        if (faction === Faction.WARM && SUPPORT_COMMANDERS.includes(def.id)) fit += 6
        // 主帅要活到中后期：辅助/盾将适配，纯输出往后站
        if (roles.includes('support')) fit += 8
        if (roles.includes('tank')) fit += 6
        if (roles.includes('damage')) fit -= 6
        return base + def.maxHp * 4 + fit
    }
    let flankFit = 0
    if (roles.includes('damage')) flankFit += 6
    if (roles.includes('control')) flankFit += 3
    if (roles.includes('support')) flankFit -= 3
    return base + flankFit + (def.skills ?? []).reduce((sum, skill) => sum + (FLANK_SKILL_SCORE[skill.id] ?? 0), 0)
}

/**
 * 敌方威胁评分：先把嘲讽向量压成标量。
 * 主动能力越高越该先压；被动惩罚越重、健康状态越好越该绕开；身份单独按主帅价值计价。
 */
function enemyTargetScore(state: GameState, g: GeneralView): number {
    const v = tauntVector(state, g)
    return tauntScore(v) * 0.25 + v.identity * 0.55
}

/**
 * 出【杀】的目标价值：无手牌几乎必中、可斩杀优先，再叠加威胁分。
 * 黑色【杀】对仁王盾无效，直接压到最低。
 */
function slashTargetValue(
    state: GameState, g: GeneralView, slash?: Card, damage = 1, appetite = false,
): number {
    if (slash && g.equip.armor?.name === EquipmentCardName.NIOH_SHIELD && isBlackCard(slash)) return -100
    let score = enemyTargetScore(state, g)
    if (g.hand.length === 0) score += 35
    else if (g.hand.length === 1) score += 8
    // 一击必杀优先：主帅倒地直接赢，边锋倒地有击杀奖励（摸2张），
    // 价值高于继续压一个血还厚的目标
    if (g.hp <= damage) score += g.seatRole === SeatRole.COMMANDER ? 70 : 50
    else if (g.hp === 2) score += 10
    if (g.equip.armor?.name === EquipmentCardName.EIGHT_TRIGRAMS) score -= 5
    if (g.hp > damage) {
        if (appetite) {
            // 卖血将、体力高于自身最佳线的目标：这一下对他们未必是损失
            const source = state.generals[state.activeGeneralIndex]
            score += damageSeverity(g, {
                state, source, card: slash,
                amount: damage,
                nature: slash ? slashNature(slash) : 'normal',
            }) - 14
        } else {
            score -= damageBackfire(g)
        }
    }
    // 属性【杀】命中横置目标会把同点数伤害传导给所有横置角色，按敌我净收益加权
    if (slash && g.chained && damage > 0) {
        const source = state.generals[state.activeGeneralIndex]
        score += chainSplashValue(state, source, state.generals.indexOf(g), damage, slashNature(slash)) * 0.6
    }
    return score
}

/** 敌方按威胁降序；传入集火目标时给它加权，避免伤害摊薄 */
function rankEnemies(state: GameState, playerId: string, focusIndex = -1) {
    const value = (e: { g: GeneralView; index: number }) =>
        enemyTargetScore(state, e.g) + (e.index === focusIndex ? 10 : 0)
    return aliveEnemies(state, playerId).sort(
        (a, b) => value(b) - value(a) || a.index - b.index
    )
}

/** 敌方“可拆价值”：装备与判定区延时锦囊越多越值得拆 */
function cardRiches(g: GeneralView): number {
    const equipCount = equippedCards(g).length
    const delayed = g.judgeZone.filter(isDelayedTrickInJudgeZone).length
    return equipCount * 2 + delayed * 3
}

/** 謇谔（陆凯）②：本回合不能再成为牌的目标（AI 侧的目标过滤） */
function immuneToCardsView(g: GeneralView): boolean {
    return g.jianEImmuneThisTurn === true
}

/** 帷幕：黑色锦囊不能指定贾诩 */
function blockedByWeimu(g: GeneralView, card: Card): boolean {
    if (immuneToCardsView(g)) return true
    return isBlackCard(card) && knowsSkill(g, 'jiaxu_weimu')
}

/** 空城：诸葛亮无手牌时不能被【杀】/【决斗】指定 */
function blockedByKongcheng(g: GeneralView): boolean {
    return immuneToCardsView(g) || (knowsSkill(g, 'zhugeliang_kongcheng') && g.hand.length === 0)
}

/** 潜袭：该角色本回合不能使用/打出指定颜色的手牌 */
function blockedByQianxiView(g: GeneralView, c: Card): boolean {
    if (!g.qianxiColor) return false
    const isRed = c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    return (g.qianxiColor === 'red') === isRed
}

/** 找一张可当【闪】用的牌（含倾国 / 龙胆转换） */
function pickDodge(state: GameState, index: number): string | undefined {
    const g = state.generals[index]
    if (!g) return undefined
    const dodge = g.hand.find((c) => isDodge(c) && !blockedByQianxiView(g, c))
    if (dodge) return dodge.id
    // 倾国：黑色手牌当闪
    if (knowsSkill(g, 'zhenji_qingguo')) {
        const black = [...g.hand].filter((c) => isBlackCard(c) && !blockedByQianxiView(g, c)).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (black) return black.id
    }
    // 龙胆：普通【杀】当闪（火杀/雷杀不可）
    if (knowsSkill(g, 'zhaoyun_longdan')) {
        const slash = [...g.hand]
            .filter((c) => c.name === BasicCardName.ATTACK && !blockedByQianxiView(g, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (slash) return slash.id
    }
    // 龙魂（神赵云）：♣牌当【闪】
    if (knowsSkill(g, 'shenzhaoyun_longhun')) {
        const club = [...g.hand]
            .filter((c) => c.suit === CardSuit.CLUB && !blockedByQianxiView(g, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (club) return club.id
    }
    return undefined
}

/** 义烈（周处）：挑两张最便宜的同色手牌，本轮该牌名还没用过时返回 */
function pickYiliePair(
    state: GameState,
    g: GeneralView | undefined,
    name: string,
): Card[] | undefined {
    if (!g?.alive || !knowsSkill(g, 'zhouchu_yilie')) return undefined
    const round = state.roundState?.roundNumber ?? 0
    if (g.yilieRound === round && (g.yilieNames ?? []).includes(name)) return undefined
    const usable = (c: Card) => !blockedByQianxiView(g, c)
    const reds = g.hand.filter((c) => isRedCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const blacks = g.hand.filter((c) => isBlackCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const pairs = [reds, blacks]
        .filter((arr) => arr.length >= 2)
        .map((arr) => [arr[0], arr[1]])
        .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))
    return pairs[0]
}

/** 找一张可当【杀】用的牌（含龙胆 / 武圣转换） */
function pickSlash(state: GameState, index: number): string | undefined {
    const g = state.generals[index]
    if (!g) return undefined
    const slash = g.hand.find((c) => isSlash(c) && !blockedByQianxiView(g, c))
    if (slash) return slash.id
    if (knowsSkill(g, 'zhaoyun_longdan')) {
        const dodge = [...g.hand].filter((c) => isDodge(c) && !blockedByQianxiView(g, c)).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (dodge) return dodge.id
    }
    if (knowsSkill(g, 'guanyu_wusheng')) {
        const red = [...g.hand]
            .filter((c) => isRedCard(c) && keepValue(c) <= 70 && !blockedByQianxiView(g, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (red) return red.id
    }
    return undefined
}

/** 遗计（郭嘉）给牌：按“这两张牌对谁最有用”选人，而不是只看谁手牌少 */
function pickYijiReceiverByNeed(
    state: GameState, selfIndex: number, faction: Faction | undefined, cardIds: string[],
): number {
    const cards: Card[] = []
    for (const id of cardIds) {
        for (const g of state.generals) {
            const found = g.hand.find((c) => c.id === id)
            if (found) { cards.push(found); break }
        }
    }
    if (cards.length === 0) return pickYijiReceiver(state.generals, selfIndex, faction)
    const receivers = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction === faction)
    const value = ({ g, index }: { g: GeneralView; index: number }) =>
        cards.reduce((sum, card) => sum + cardNeedScore(g, card), 0) / cards.length +
        (index === selfIndex ? -6 : 0)
    const best = receivers.sort((a, b) => value(b) - value(a) || a.index - b.index)[0]
    return best ? best.index : -1
}

/** 赈赡（界全琮）：可交换手牌的最优对象（己方手牌最少者优先，其次敌方手牌最少者） */
function pickZhenshanPartner(state: GameState, selfIdx: number, playerId: string): number | undefined {
    const self = state.generals[selfIdx]
    if (!self || !knowsSkill(self, 'quancong_zhenshan')) return undefined
    if (self.zhenshanFreeSeat !== state.activeGeneralIndex && self.zhenshanUseTurn === state.turnSerial) return undefined
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length < self.hand.length)
        .sort((a, b) => {
            const ea = isEnemy(state, a.g, playerId) ? 1 : 0
            const eb = isEnemy(state, b.g, playerId) ? 1 : 0
            return ea - eb || a.g.hand.length - b.g.hand.length
        })
    return candidates[0]?.i
}

/** 卫境（鲁芝）：每轮限一次的视为【杀】/【闪】是否仍可用 */
function canWeijing(g: GeneralView | undefined, state: GameState): boolean {
    if (!g?.alive || !knowsSkill(g, 'luzhi_weijing')) return false
    // 必须与引擎的记账口径一致：引擎用 roundState.roundNumber 写 weijingRound，
    // 这里原先读 roundSerial（另一个递增计数），两者永不相等 → AI 永远以为还能发动，
    // 被引擎拒绝后改发放弃，本该出【闪】/【杀】的场合直接白丢一次防御。
    const roundNo = state.roundState?.roundNumber ?? 0
    return g.weijingRound === undefined || g.weijingRound !== roundNo
}

const EQUIP_SLOTS = [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE] as const

type GeneralView = GameState['generals'][number]

function firstFilledSlot(g: GeneralView | undefined): string | undefined {
    if (!g) return undefined
    return EQUIP_SLOTS.find((slot) => !!g.equip[slot])
}

function firstHandEquipCard(g: GeneralView | undefined): string | undefined {
    return g?.hand.find((c) => c.category === CardCategory.EQUIPMENT)?.id
}

/** 优先选敌方，其次任意其他存活角色 */
function otherAliveIndex(state: GameState, excludeIndex: number, playerId: string): number | undefined {
    const others = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== excludeIndex)
    const enemy = others.find(({ g }) => isEnemy(state, g, playerId))
    return (enemy ?? others[0])?.index
}

// ─────────────────────────────────────────────────────────────
// 求桃的团队协同：先算清每个己方角色“最便宜”的救援方式，
// 只让全局最便宜的人付账，其余人依次放弃。
// ─────────────────────────────────────────────────────────────

interface SaveMethod {
    action: string
    cardId?: string
    cardIds?: string[]
    targetIndex?: number
    label: string
    /** 机会成本：越低越该由这个人救 */
    cost: number
}

interface SaveOption {
    index: number
    method: SaveMethod
}

/** 该角色救活濒死者所有可行方式中最便宜的一种 */
function bestSaveMethod(
    state: GameState,
    askerIndex: number,
    dyingIndex: number,
    playerId: string,
): SaveMethod | undefined {
    const asker = state.generals[askerIndex]
    const dying = state.generals[dyingIndex]
    if (!asker?.alive || !dying) return undefined
    const methods: SaveMethod[] = []

    // 桃：多出来的第二、三张桃机会成本递减
    const peaches = asker.hand.filter(isPeach)
    if (peaches.length > 0) {
        const peach = [...peaches].sort((a, b) => keepValue(a) - keepValue(b))[0]
        methods.push({
            action: 'peach',
            cardId: peach.id,
            label: '桃',
            cost: 100 - Math.min(peaches.length - 1, 2) * 8,
        })
    }
    // 酒只能自救；濒死时救命的酒比留着酒杀更值
    if (askerIndex === dyingIndex) {
        const wine = asker.hand.find((c) => c.name === BasicCardName.WINE)
        if (wine) methods.push({ action: 'peach', cardId: wine.id, label: '酒', cost: 46 })
    }
    // 龙魂（神赵云）：红桃当桃，保留价值高于桃的红桃才轮得到它
    if (knowsSkill(asker, 'shenzhaoyun_longhun')) {
        const heart = asker.hand
            .filter((c) => c.suit === CardSuit.HEART && !isPeach(c) && c.name !== BasicCardName.WINE)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (heart) methods.push({ action: 'peach', cardId: heart.id, label: '龙魂', cost: keepValue(heart) + 10 })
    }
    // 醇醪：移去“醇”，不消耗手牌；界程普每轮成本递增
    if (knowsSkill(asker, 'chengpu_chunlao')) {
        const chunPile = asker.generalPile?.length ?? 0
        const chunCost = knowsSkill(asker, 'chengpu_jie_lihuo')
            ? Math.max(1, asker.chunlaoWineRound === (state.roundState?.roundNumber ?? 0)
                ? (asker.chunlaoWineCount ?? 0) : 0)
            : 1
        if (chunPile >= chunCost) methods.push({ action: 'chunlao', label: '醇醪', cost: 8 + chunCost * 8 })
    }
    // 活墨：黑色非基本牌置于牌堆顶
    if (knowsSkill(asker, 'zhongyao_huomo')) {
        const hmName = (askerIndex === dyingIndex
            ? [BasicCardName.PEACH, BasicCardName.WINE]
            : [BasicCardName.PEACH])
            .find((n) => !(asker.basicUsedThisTurn ?? []).includes(n))
        const black = asker.hand
            .filter((c) => c.category !== CardCategory.BASIC && isBlackCard(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (hmName && black) {
            methods.push({ action: 'huomo', cardId: black.id, label: '活墨', cost: keepValue(black) + 10 })
        }
    }
    // 救主：失去 1 体力再弃 1 牌；体力见底时这一下可能把自己送进濒死
    if (knowsSkill(asker, 'zhaoyun_jiuzhu') && askerIndex !== dyingIndex && asker.hp > 1) {
        const cardId = lowestValueCardsWithEquip(asker, 1)[0]
        if (cardId) {
            const card = [...asker.hand, ...equippedCards(asker)].find((c) => c.id === cardId)
            methods.push({
                action: 'jiuzhu',
                cardId,
                label: '救主',
                cost: 74 + (card ? keepValue(card) : 70) * 0.25 + (asker.hp <= 2 ? 16 : 0),
            })
        }
    }
    // 急救：回合外红色牌当桃
    if (knowsSkill(asker, 'huatuo_jijiu') && state.activeGeneralIndex !== askerIndex) {
        const red = [...asker.hand, ...equippedCards(asker)]
            .filter((c) => isRedCard(c) && !isPeach(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (red) methods.push({ action: 'jijiu', cardId: red.id, label: '急救', cost: keepValue(red) + 12 })
    }
    // 赈赡：交换手牌视为桃，手上没有桃时的兜底
    const partner = pickZhenshanPartner(state, askerIndex, playerId)
    if (partner !== undefined) methods.push({ action: 'zhenshan', targetIndex: partner, label: '赈赡', cost: 106 })
    // 义烈（周处）：两张同色手牌当【桃】
    const yiliePair = pickYiliePair(state, asker, 'peach')
    if (yiliePair) {
        methods.push({
            action: 'yilie',
            cardIds: yiliePair.map((c) => c.id),
            label: '义烈',
            cost: keepValue(yiliePair[0]) + keepValue(yiliePair[1]) + 10,
        })
    }

    return methods.sort((a, b) => a.cost - b.cost)[0]
}

/**
 * 求桃的指定付款人：把当前及后续询问者都算一遍，只让最便宜的人出手。
 * 同价时先被问的人付，保证队列一定会结算出结果。
 */
function planPeachSave(
    state: GameState,
    playerId: string,
    currentAsker: number,
    ctx: PendingContext,
): { payerIndex: number; method: SaveMethod; options: SaveOption[] } | undefined {
    const dyingIndex = ctx.dyingGeneralIndex
    if (typeof dyingIndex !== 'number') return undefined
    const dying = state.generals[dyingIndex]
    const myFaction = state.players[playerId]?.faction
    if (!dying || !myFaction || dying.faction !== myFaction) return undefined

    const queue = [currentAsker, ...(ctx.remainingAskers ?? [])]
    const options: SaveOption[] = []
    for (const index of queue) {
        const g = state.generals[index]
        if (!g?.alive || g.playerId !== playerId) continue
        const method = bestSaveMethod(state, index, dyingIndex, playerId)
        if (method) options.push({ index, method })
    }
    if (options.length === 0) return undefined
    const payer = options.reduce((best, cur) => cur.method.cost < best.method.cost ? cur : best)
    return { payerIndex: payer.index, method: payer.method, options }
}

/**
 * 己方所有能打出无懈的角色及其可用的无懈牌。
 * 无懈是团队资源：优先让“牌最多、最便宜”的人出，而不是询问顺序里的第一个人。
 */
function negateOptions(state: GameState, playerId: string): Array<{ index: number; g: GeneralView; cards: Card[] }> {
    return state.generals
        .map((g, index) => ({
            index,
            g,
            cards: g.alive && g.playerId === playerId
                && !(state.negateWindow?.fuqiBlockedIndices ?? []).includes(index)
                ? g.hand.filter((c) => canPlayAsNegate(g, c) && !blockedByQianxiView(g, c)
                    && g.jianEBlockNegateThisTurn !== true)
                : [],
        }))
        .filter((option) => option.cards.length > 0)
        .sort((a, b) => {
            const costA = Math.min(...a.cards.map((c) => keepValue(c)))
            const costB = Math.min(...b.cards.map((c) => keepValue(c)))
            return b.cards.length - a.cards.length || costA - costB || a.index - b.index
        })
}

/** 五谷丰登：先看自己的即时需求；下家是队友时留下他缺的牌，是敌人时拿走他最缺的牌 */
function pickHarvestCard(state: GameState, selfIndex: number): Card | undefined {
    const pool = state.harvestPool ?? []
    if (pool.length <= 1) return pool[0]
    const self = state.generals[selfIndex]
    if (!self) return pool[0]
    let nextAlive: GeneralView | undefined
    for (let step = 1; step < state.generals.length; step++) {
        const g = state.generals[(selfIndex + step) % state.generals.length]
        if (g?.alive) { nextAlive = g; break }
    }
    const nextAlly = !!nextAlive && nextAlive.faction === self.faction
    // 五谷按座次依次选牌，下家会拿走剩余牌里对他最有价值的一张；
    // 所以本家选哪张，要连同“下家最终能拿到什么”一起算总账。
    const scored = pool.map((card) => {
        const ownValue = keepValue(card, self)
        const rest = pool.filter((c) => c.id !== card.id)
        const nextBest = nextAlive && rest.length > 0
            ? Math.max(...rest.map((c) => keepValue(c, nextAlive)))
            : 0
        const value = ownValue + (nextAlly ? nextBest : -nextBest)
        // 总账接近时，把队友更需要的那张留给他。
        const ownNeed = cardNeedScore(self, card)
        const leftNeed = nextAlive && rest.length > 0
            ? Math.max(...rest.map((c) => cardNeedScore(nextAlive, c)))
            : 0
        const tieBreak = nextAlly ? leftNeed - ownNeed : 0
        return { card, value, tieBreak }
    })
    return scored.sort((a, b) => b.value - a.value || b.tieBreak - a.tieBreak)[0]?.card ?? pool[0]
}

/** 空城且空手：此时给他牌/让他摸牌会亲手拆掉防线 */
function isKongchengEmpty(g: GeneralView): boolean {
    return knowsSkill(g, 'zhugeliang_kongcheng') && g.hand.length === 0
}

/**
 * 弘援的受援者：摸牌版只帮队友（空手空城除外），给牌版同理；
 * 给牌版没有可给队友时，可以给“空手空城”的敌人，顺手破掉他的空城。
 */
function hongyuanPicks(
    state: GameState, playerId: string, candidates: number[], give: boolean,
): number[] {
    const valid = candidates.filter((i) => state.generals[i]?.alive)
    const need = (i: number): number => {
        const g = state.generals[i]
        return (g.seatRole === SeatRole.COMMANDER ? 10 : 0)
            + Math.max(0, 3 - g.hand.length) * 6
            + Math.max(0, g.maxHp - g.hp) * 4
    }
    const allies = valid
        .filter((i) => !isEnemy(state, state.generals[i], playerId) && !isKongchengEmpty(state.generals[i]))
        .sort((a, b) => need(b) - need(a) || a - b)
        .slice(0, 2)
    if (!give) return allies
    // 给牌版：队友不够两人时，可以用一张牌破掉敌方空手的空城
    if (allies.length >= 2) return allies
    const sabotage = valid
        .filter((i) => isEnemy(state, state.generals[i], playerId) && isKongchengEmpty(state.generals[i]))
        .slice(0, 2 - allies.length)
    return [...allies, ...sabotage]
}

/** 弘援（少摸一张）是否值得发动：至少要有一名能正常受益的队友，两张才净赚 */
function hongyuanDrawWorth(state: GameState, playerId: string, selfIndex: number): number {
    return state.generals.filter((g, i) =>
        i !== selfIndex && g.alive && !isEnemy(state, g, playerId) && !isKongchengEmpty(g)).length
}

/** 群体锦囊的响应牌（用于判断卖血收益） */
function aoeSourceCard(state: GameState, ctx: PendingContext): Card | undefined {
    const id = ctx.sourceCardId
    if (!id) return undefined
    for (const g of state.generals) {
        const inHand = g.hand.find((c) => c.id === id)
        if (inHand) return inHand
        const inEquip = Object.values(g.equip).find((c): c is Card => !!c && c.id === id)
        if (inEquip) return inEquip
    }
    return state.discard.find((c) => c.id === id)
}

/** 卖血将是否宁可硬吃 1 点 AOE 伤害：只有体力安全时才换收益 */
function takeAoeDamageByChoice(state: GameState, targetIndex: number, ctx: PendingContext): boolean {
    const g = state.generals[targetIndex]
    if (!g?.alive || g.hp <= 2) return false
    const sourceIndex = ctx.sourceGeneralIndex ?? ctx.attackerGeneralIndex ?? -1
    const source = sourceIndex >= 0 ? state.generals[sourceIndex] : undefined
    return damageSeverity(g, { state, source, card: aoeSourceCard(state, ctx) }) < 9
}

/** 仅为一张群体锦囊交出最后的手牌是否值得：只有关键防御牌才留 */
function holdsLastHandForAoe(state: GameState, targetIndex: number, cardId: string): boolean {
    const g = state.generals[targetIndex]
    if (!g || g.hand.length !== 1) return false
    const only = g.hand[0]
    return only.id === cardId && keepValue(only, g) >= 70
}

/** 处理当前 pending（调用方需保证该项属于该玩家） */
export function aiRespond(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const pending = state.pendingResponseQueue[0]
    if (!pending) return false
    const ctx = pendingCtx(pending)
    const targetIndex = pending.targetGeneralIndex
    keepCtx = buildKeepContext(state, playerId, targetIndex)
    const payload: any = {}
    lastRespondTrace = null
    const traceCandidates: RespondTrace['candidates'] = []
    const traceMeta: Record<string, unknown> = {}
    let traceChosenKey: string | undefined

    switch (pending.type) {
        case ResponseType.DODGE:
        case ResponseType.AOE_DODGE: {
            const declineKey = `${pending.type}:decline`
            // 巧言（李肃）：回合外无“珠”时受伤会被防止，直接放弃响应
            if (qiaoyanWillPrevent(state, targetIndex)) {
                traceCandidates.push({ key: declineKey, score: 84, note: '巧言可免伤，保留手牌' })
                break
            }
            // 卖血将血量安全时宁可吃下这 1 点，换遗计/奸雄等收益
            if (pending.type === ResponseType.AOE_DODGE
                && takeAoeDamageByChoice(state, targetIndex, ctx)) {
                traceCandidates.push({ key: declineKey, score: 78, note: '卖血收益高于 1 点体力' })
                break
            }
            // 不可被响应的【杀】（伏骑/烈弓/诈降等）：直接放弃
            if (pending.type === ResponseType.DODGE && ctx.unavoidable) {
                traceMeta.unavoidable = true
                traceCandidates.push({ key: declineKey, score: 100, note: '不可闪避' })
                break
            }
            // 謇谔（陆凯）①：本回合不能再抵消牌（正在结算的这张牌除外）
            {
                const jianESelf = state.generals[targetIndex]
                const jianECardId = pending.type === ResponseType.DODGE
                    ? (ctx.attackCard as Card | undefined)?.id
                    : (ctx.sourceCardId as string | undefined)
                if (jianESelf?.jianEBlockNegateThisTurn === true
                    && (!jianECardId || jianESelf.jianEBlockExemptCardId !== jianECardId)) {
                    traceCandidates.push({ key: declineKey, score: 100, note: '謇谔：本回合不能再抵消牌' })
                    break
                }
            }
            const armor = state.generals[targetIndex]?.equip.armor
            const attacker = (ctx.attackerGeneralIndex ?? -1) >= 0 ? state.generals[ctx.attackerGeneralIndex ?? -1] : undefined
            const qinggang = attacker?.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD
            // 八卦阵不消耗手牌：先判定，失败后仍可再出【闪】，没有理由先用闪
            const hasBagua = armor
                ? armor.name === EquipmentCardName.EIGHT_TRIGRAMS
                : knowsSkill(state.generals[targetIndex], 'wolong_bazhen')
            if (hasBagua && !qinggang && state.deck.length > 0
                && !ctx.eightTrigramsUsed) {
                traceMeta.eightTrigrams = true
                traceCandidates.push({ key: `${pending.type}:eight_trigrams`, score: 88 })
                traceCandidates.push({ key: declineKey, score: 20 })
                payload.action = 'eight_trigrams'
                break
            }
            const cardId = pickDodge(state, targetIndex)
            // 留闪：之后大概率吃到酒杀等更痛的一刀时，宁可硬吃这一下
            const hold = cardId && pending.type === ResponseType.DODGE
                ? dodgeHoldValue(state, playerId, targetIndex, ctx.attackerGeneralIndex ?? -1)
                : null
            traceMeta.dodgeAvailable = !!cardId
            traceMeta.hp = state.generals[targetIndex]?.hp ?? 0
            if (hold) {
                traceMeta.hold = hold
                traceMeta.currentDamage = hold.currentDamage
                traceMeta.futureDamage = hold.futureDamage
                traceMeta.futureRisk = hold.futureRisk
            }
            // 只有一张关键防御牌时，为一张 AOE 交光手牌不划算
            if (pending.type === ResponseType.AOE_DODGE && cardId
                && holdsLastHandForAoe(state, targetIndex, cardId)) {
                traceCandidates.push({ key: declineKey, score: 72, note: '保留最后一张关键牌' })
                break
            }
            if (cardId) {
                traceCandidates.push({
                    key: `${pending.type}:card`,
                    score: hold?.hold ? 35 : 88,
                    note: hold?.hold ? `留闪：${hold.reason}` : '出闪',
                })
                traceCandidates.push({
                    key: declineKey,
                    score: hold?.hold ? 80 : 12,
                    note: hold?.hold ? hold.reason : '硬吃伤害',
                })
                if (!hold?.hold) payload.cardId = cardId
                // 留闪时也必须就此结束：继续往下走会让活墨/饰非/傲才/卫境/赈赡
                // 这些比闪更贵的资源替这一刀埋单，比直接出闪亏得更多。
                break
            }
            // 玄注（陆凯·阳）：没有【闪】时置一张牌换【闪】，代价是手里最没用的那张
            {
                const xzSelf = state.generals[targetIndex]
                const xzUsable = (xzSelf?.hand.length ?? 0) > 0
                    && knowsSkill(xzSelf, 'lukai_xuanzhu')
                    && xzSelf?.xuanzhuYang !== false
                    && xzSelf?.xuanzhuTurn !== state.turnSerial
                if (xzUsable) {
                    const junk = [...(xzSelf?.hand ?? [])].sort((a, b) => keepValue(a) - keepValue(b))[0]
                    if (junk) {
                        traceCandidates.push({ key: `${pending.type}:lukai_xuanzhu`, score: 70 })
                        traceCandidates.push({ key: declineKey, score: 45 })
                        payload.action = 'lukai_xuanzhu'
                        payload.cardId = junk.id
                        break
                    }
                }
            }
            // 嚣翻（彭羕）：手牌无【闪】时从牌堆底取一张，回合外无后续代价
            const xfDodgeSelf = state.generals[targetIndex]
            if (knowsSkill(xfDodgeSelf, 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, xfDodgeSelf!, 'dodge').length > 0
                && xiaofanResponseWorth(state, xfDodgeSelf!)) {
                traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 72 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'xiaofan'
                break
            }
            // 义烈（周处）：没有【闪】时两张同色手牌当【闪】，只在危险或代价不高时用
            const ylDodgeSelf = state.generals[targetIndex]
            const ylDodgePair = pickYiliePair(state, ylDodgeSelf, 'dodge')
            if (ylDodgePair) {
                const ylDodgeCost = keepValue(ylDodgePair[0]) + keepValue(ylDodgePair[1])
                if ((ylDodgeSelf?.hp ?? 0) <= 2 || ylDodgeCost <= 70) {
                    traceCandidates.push({ key: `${pending.type}:yilie`, score: 66 })
                    traceCandidates.push({ key: declineKey, score: 45 })
                    payload.action = 'yilie'
                    payload.cardIds = ylDodgePair.map((c) => c.id)
                    break
                }
            }
            // 活墨（钟繇）：无【闪】时可将黑色非基本牌置于牌堆顶顶替
            const huomoGeneral = state.generals[targetIndex]
            const huomoCard = huomoGeneral?.hand.find((c) =>
                c.category !== CardCategory.BASIC
                && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
            if (knowsSkill(huomoGeneral, 'zhongyao_huomo') && huomoCard) {
                traceCandidates.push({ key: `${pending.type}:huomo`, score: 55 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'huomo'
                payload.cardId = huomoCard.id
                break
            }
            // 饰非（郭图逢纪）：无【闪】时视为使用一张【闪】
            if (knowsSkill(huomoGeneral, 'guotu_shifei') && !ctx.shifeiTried) {
                traceCandidates.push({ key: `${pending.type}:shifei`, score: 62 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'shifei'
                break
            }
            // 傲才（诸葛恪）：回合外无【闪】时尝试牌堆顶两张
            const dodgeGeneral = state.generals[targetIndex]
            if (knowsSkill(dodgeGeneral, 'zhugeke_aocai')
                && state.activeGeneralIndex !== targetIndex
                && state.deck.length > 0
                && !ctx.aocaiTried) {
                traceCandidates.push({ key: `${pending.type}:aocai`, score: 58 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'aocai'
                break
            }
            // 卫境（鲁芝）：每轮限一次的免费【闪】，优于需要交换手牌的赈赡
            if (canWeijing(state.generals[targetIndex], state)) {
                traceCandidates.push({ key: `${pending.type}:weijing_dodge`, score: 78 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'weijing_dodge'
                break
            }
            // 娴婉（杨艳）：未横置时横置武将牌换一张【闪】
            if (knowsSkill(state.generals[targetIndex], 'yangyan_xianwan')
                && !state.generals[targetIndex]?.chained) {
                traceCandidates.push({ key: `${pending.type}:xianwan_dodge`, score: 76 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'xianwan_dodge'
                break
            }
            // 赈赡（界全琮）：无【闪】时交换手牌视为使用【闪】
            const zsDodgePartner = pickZhenshanPartner(state, targetIndex, playerId)
            if (zsDodgePartner !== undefined) {
                traceCandidates.push({ key: `${pending.type}:zhenshan`, score: 50 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'zhenshan'
                payload.targetIndex = zsDodgePartner
            } else {
                traceCandidates.push({ key: declineKey, score: 60, note: '无闪可用' })
            }
            break
        }
        case ResponseType.ATTACK_DUEL:
        case ResponseType.AOE_ATTACK:
        case ResponseType.BARBARIANS_RESPONSE:
        case ResponseType.ARROWS_RESPONSE: {
            const declineKey = `${pending.type}:decline`
            const isAoe = pending.type !== ResponseType.ATTACK_DUEL
            // 巧言（李肃）：回合外无“珠”时受伤会被防止，直接放弃响应
            if (qiaoyanWillPrevent(state, targetIndex)) {
                traceCandidates.push({ key: declineKey, score: 84, note: '巧言可免伤，保留手牌' })
                break
            }
            if (isAoe && takeAoeDamageByChoice(state, targetIndex, ctx)) {
                traceCandidates.push({ key: declineKey, score: 78, note: '卖血收益高于 1 点体力' })
                break
            }
            const cardId = pickSlash(state, targetIndex)
            traceMeta.slashAvailable = !!cardId
            if (isAoe && cardId && holdsLastHandForAoe(state, targetIndex, cardId)) {
                traceCandidates.push({ key: declineKey, score: 72, note: '保留最后一张关键牌' })
                break
            }
            // 义烈（周处）：没有【杀】时两张同色手牌当【杀】，只在危险或代价不高时用
            const ylSlashPair = pickYiliePair(state, state.generals[targetIndex], 'sha')
            const ylSlashOk = !!ylSlashPair
                && ((state.generals[targetIndex]?.hp ?? 0) <= 2
                    || keepValue(ylSlashPair[0]) + keepValue(ylSlashPair[1]) <= 70)
            if (cardId) {
                traceCandidates.push({ key: `${pending.type}:card`, score: 82 })
                traceCandidates.push({ key: declineKey, score: 10 })
                payload.cardId = cardId
            } else if (knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
                && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
                traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 72 })
                traceCandidates.push({ key: declineKey, score: 30 })
                payload.action = 'xiaofan'
            } else if (ylSlashPair && ylSlashOk) {
                traceCandidates.push({ key: `${pending.type}:yilie`, score: 60 })
                traceCandidates.push({ key: declineKey, score: 30 })
                payload.action = 'yilie'
                payload.cardIds = ylSlashPair.map((c) => c.id)
            } else if (canWeijing(state.generals[targetIndex], state)) {
                traceCandidates.push({ key: `${pending.type}:weijing_slash`, score: 70 })
                traceCandidates.push({ key: declineKey, score: 30 })
                payload.action = 'weijing_slash'
            } else if (knowsSkill(state.generals[targetIndex], 'yangyan_xianwan')
                && state.generals[targetIndex]?.chained) {
                traceCandidates.push({ key: `${pending.type}:xianwan_slash`, score: 68 })
                traceCandidates.push({ key: declineKey, score: 30 })
                payload.action = 'xianwan_slash'
            } else {
                const zsSlashPartner = pickZhenshanPartner(state, targetIndex, playerId)
                if (zsSlashPartner !== undefined) {
                    traceCandidates.push({ key: `${pending.type}:zhenshan`, score: 48 })
                    traceCandidates.push({ key: declineKey, score: 40 })
                    payload.action = 'zhenshan'
                    payload.targetIndex = zsSlashPartner
                } else {
                    traceCandidates.push({ key: declineKey, score: 60, note: '无杀可用' })
                }
            }
            break
        }
        case ResponseType.PEACH_SAVE_ASK: {
            const declineKey = `${pending.type}:decline`
            const plan = planPeachSave(state, playerId, targetIndex, ctx)
            if (!plan) {
                traceCandidates.push({ key: declineKey, score: 80, note: '无人可救' })
                break
            }
            // 嚣翻（彭羕）：轮到自己出桃时，牌堆底有桃/酒就免手牌救援
            const xfPeachSelf = state.generals[targetIndex]
            const xfDying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
            if (plan.payerIndex === targetIndex && knowsSkill(xfPeachSelf, 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, xfPeachSelf!, 'peach', xfDying).length > 0) {
                traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 118 })
                traceCandidates.push({ key: declineKey, score: 12 })
                traceChosenKey = `${pending.type}:xiaofan`
                payload.action = 'xiaofan'
                break
            }
            traceMeta.dying = ctx.dyingGeneralIndex
            traceMeta.askers = [targetIndex, ...(ctx.remainingAskers ?? [])]
            traceMeta.payer = plan.payerIndex
            traceMeta.chosenMethod = plan.method.label
            traceMeta.options = plan.options.map((o) => ({
                index: o.index,
                label: o.method.label,
                cost: o.method.cost,
            }))
            for (const option of plan.options) {
                const key = `${pending.type}:${option.method.action}:${option.method.label}@${option.index}`
                traceCandidates.push({ key, score: 120 - option.method.cost, note: option.method.label })
                if (option.index === plan.payerIndex) traceMeta.payerKey = key
            }
            traceCandidates.push({ key: declineKey, score: 12 })
            if (plan.payerIndex === targetIndex) {
                traceChosenKey = traceMeta.payerKey as string
                payload.action = plan.method.action
                if (plan.method.cardId) payload.cardId = plan.method.cardId
                if (plan.method.cardIds) payload.cardIds = plan.method.cardIds
                if (plan.method.targetIndex !== undefined) payload.targetIndex = plan.method.targetIndex
            } else {
                traceChosenKey = declineKey
            }
            break
        }
        case ResponseType.SKILL_ACTIVATE_CONFIRM: {
            const self = state.generals[targetIndex]
            const skillId = (ctx.skillId as string) ?? ''
            // 默认放弃；下列分支只在确有收益时改为 confirm
            payload.action = 'decline'

            // 带选项的技能：直接选择收益最高的选项
            const aiOptions = ctx.options as { action: string; label: string }[] | undefined
            if (aiOptions && aiOptions.length > 0) {
                payload.action = pickSkillOption(state, self, playerId, skillId, aiOptions, ctx)
                break
            }

            // 掠城（张曼成）：目标可对敌方张曼成依次使用手中的【杀】
            if (skillId === 'zhangmancheng_luecheng_end') {
                const lcSrc = state.generals[(ctx.luechengSourceIndex as number) ?? -1]
                if (lcSrc?.alive && isEnemy(state, lcSrc, playerId)) payload.action = 'confirm'
                break
            }
            // 叛侵（SP孟获）：弃牌数不大于目标数时还能执行蛮王最后一项，有牌就发动
            if (skillId === 'menghuo_sp_panqin') {
                if (((ctx.panqinCount as number) ?? 0) > 0) payload.action = 'confirm'
                break
            }
            // 突围（闪张辽）：攻击范围内有能拿牌的敌人时发动
            if (skillId === 'shanzhangliao_tuwei') {
                const twSelf = state.generals[targetIndex]
                const twFoe = !!twSelf && state.generals.some((g, i) => g.alive && i !== targetIndex
                    && isEnemy(state, g, playerId)
                    && getAttackRange(twSelf, g, state.generals).inRange
                    && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
                if (twFoe) payload.action = 'confirm'
                break
            }
            // 博览（钟琰）：自己发动不付体力，否则代价 1 点体力换本阶段一个随机主动技
            if (skillId === 'zhongyan_bolan') {
                const blHolder = state.generals.find((g) => g.alive && knowsSkill(g, 'zhongyan_bolan'))
                const blFree = blHolder === self || blHolder?.playerId === playerId
                if ((blFree || (self?.hp ?? 0) >= 2) && (self?.hand.length ?? 0) > 0) payload.action = 'confirm'
                break
            }
            // 先著（闪张郃）：弃置牌造成伤害后，能主动使用就接回来
            if (skillId === 'shanzhanghe_xianzhu_use') {
                const xzId = ctx.xianzhuCardId as string | undefined
                const xzCard = xzId ? state.discard.find((c) => c.id === xzId) : undefined
                if (xzCard && xzCard.name !== BasicCardName.DODGE && xzCard.name !== TrickCardName.NEGATE
                    && !(xzCard.name === BasicCardName.PEACH && (self?.hp ?? 0) >= (self?.maxHp ?? 0))) {
                    payload.action = 'confirm'
                }
                break
            }

            // 抚宁（赵俨-竞）：前两次发动是净赚牌（摸二弃一 / 摸二弃二），之后停手
            if (skillId === 'zhaoyan_jing_funing') {
                const used = self && self.funingTurn === state.turnSerial ? (self.funingCount ?? 0) : 0
                if (used < 2) payload.action = 'confirm'
                break
            }
            // 同协②（赵俨）：只替己方挡下可能致命或残血的伤害
            if (skillId === 'zhaoyan_tongxie_damage') {
                const txTarget = state.generals[(ctx.tongxieTargetIndex as number) ?? -1]
                const txAmount = (ctx.tongxieAmount as number) ?? 1
                if (txTarget?.alive && !isEnemy(state, txTarget, playerId)
                    && (txTarget.hp - txAmount <= 0 || txTarget.hp <= 2)) {
                    payload.action = 'confirm'
                }
                break
            }

            // 洛书版扩展（二）：无额外代价、只有收益的时机技直接确认
            const aiAutoConfirm = new Set([
                'xunyu_jieming', 'xunyu_jieming_draw', 'chenqun_faen', 'caoren_jiewei_front', 'xiahouyuan_shebian',
                'wujing_heji',
                'xunyu_quhu', 'taishici_tianyi', 'gaoshun_xianzhen', 'zhurong_lierend',
                'bulianshi_zhuiyi', 'zhoufang_youdi', 'yanliang_shuangxiong',
                'lusu_haoshi', 'zhoufei_kongsheng', 'caoren_jushou', 'guanyinping_wuji',
                'xiahoudun_qingjian', 'kuailiang_jiandjiang', 'zhangzhao_guzheng',
                'zhoufei_liangyin_out', 'zhoufei_liangyin_in',
                'sunshangxiang_jie_xiaoji', 'taishici_hanzhan_gain',
                'guanqiujian_hongju',
                // 洛书版扩展（九）：纯收益时机技
                'hetaihou_qiluan', 'sunluyu_mumu', 'caochun_shanjia', 'caiwenji_sp_moshi',
                'chengyu_benyu_draw', 'lifeng_tunchu', 'panjun_guanwei', 'xizhicai_chouce',
                'liuxie_tianming', 'liuxie_tianming_other', 'shamoke_jili', 'chenlin_bifa',
                // 洛书扩充（2026-11-13）：拒战两段都是纯收益；周旋把牌置于武将牌上换后续摸牌
                'yanyan_jie_juzhan', 'zhanghe_sp_zhouxuan',
                // 洛书扩充 第三批：极略·集智只花 1 枚“忍”换一张牌
                'simayi_shen_jizhi',
                // 族王氏：沉雅 / 简远只花重铸换牌，直接发动
                'wanghun_zu_chenya', 'wanglun_zu_jianyuan',
                // 乱斗池扩充：调度 / 调度给牌后使用 / 典财 / 弼政 / 澜疆都是纯收益
                'lvfan_diaodu', 'lvfan_diaodu_use', 'lvfan_diancai',
                'sunshao_bizheng', 'wuyan_lanjiang',
                // 陈珪：营图抢一张再交出一张，整体是净收益，且给装备还能触发从势
                'chengui_yingtu',
                // 周不疑：四论摸四再放回四张，只有收益
                'zhoubuyi_silun',
                // 界曹植：落英白拿判定/弃置牌；酒诗翻面回正面并摸锦囊（濒死那一问是保命）
                'caozhi_jie_luoying', 'caozhi_jie_jiushi_flip', 'caozhi_jie_jiushi_wine',
                // 乱斗池扩充（2026-11-16）：贤膺摸二弃任意张、伪诚白摸一张、同协只赚不亏
                'qinlang_xianying', 'qinlang_xianying_end', 'jianggan_weicheng', 'zhaoyan_tongxie',
                // 新增武将：耽意按相同目标补牌，纯收益
                'xizheng_danyi',
            ])
            if (aiAutoConfirm.has(skillId)) {
                payload.action = 'confirm'
                break
            }
            // 澜疆（吾彦）：自己或队友受益才响应
            if (skillId === 'wuyan_lanjiang_ask') {
                const ljOwner = state.generals[(ctx.lanjiangOwnerIndex as number) ?? -1]
                if (ljOwner?.alive && !isEnemy(state, ljOwner, playerId)) payload.action = 'confirm'
                break
            }
            // 图射（刘焉）/ 星卜（谯周）：无额外代价的纯收益
            if (skillId === 'liuyan_tushe' || skillId === 'qiaozhou_xingbu') {
                payload.action = 'confirm'
                break
            }
            // 新增武将：等力（体力相等摸一张）/ 尊嫡的移动装备，都是纯收益
            if (skillId === 'gaolan_dengli' || skillId === 'cuiyan_zundi_move') {
                payload.action = 'confirm'
                break
            }
            // 革制（族陈群）：伤害来源是敌人、且自己有牌可弃时发动
            if (skillId === 'chenqun_zu_gezhi') {
                const gzSource = state.generals[(ctx.gezhiSourceIndex as number) ?? -1]
                if (gzSource?.alive && isEnemy(state, gzSource, playerId)
                    && (self?.hand.length ?? 0) + equippedCards(self).length >= 2) {
                    payload.action = 'confirm'
                }
                break
            }
            // 明典（族陈群）：手里有基本牌就重铸换牌
            if (skillId === 'chenqun_zu_mingdian') {
                if ((self?.hand ?? []).some(c => c.category === CardCategory.BASIC)) {
                    payload.action = 'confirm'
                }
                break
            }
            // 雅俊②（崔琰）：手牌不至于打空时拼点
            if (skillId === 'cuiyan_yajun') {
                if ((self?.hand.length ?? 0) >= 2) payload.action = 'confirm'
                break
            }
            // 利驭（界吕布）：目标有非装备牌时拿牌不触发决斗；只有装备牌时不值得冒险
            if (skillId === 'lvbu_jie_liyu') {
                const liyuVictim = state.generals[(ctx.liyuTargetIndex as number) ?? -1]
                const safe = !!liyuVictim && (liyuVictim.judgeZone.length > 0
                    || liyuVictim.hand.some(c => c.category !== CardCategory.EQUIPMENT))
                if (safe) payload.action = 'confirm'
                break
            }
            if (skillId === 'shenlusu_zhimeng') {
                // 智盟：目标手牌多于自己时才值得平分（否则自己的牌会被分出去）
                const ownHand = self?.hand.length ?? 0
                const gains = ((ctx.candidateIndices as number[]) ?? [])
                    .some((i) => (state.generals[i]?.hand.length ?? 0) > ownHand)
                if (gains) payload.action = 'confirm'
                break
            }
            if (skillId === 'doudizhu_feiyang') {
                // 飞扬：用两张最废的手牌换掉一张判定牌；濒死时不能把最后一张桃当废牌弃掉
                const fySelf = self
                if (fySelf && fySelf.judgeZone.length > 0 && fySelf.hand.length >= 2) {
                    const junk = [...fySelf.hand].sort((a, b) => keepValue(a) - keepValue(b))
                    const peaches = fySelf.hand.filter(isPeach).length
                    const overflow = fySelf.hand.length - getHandLimit(fySelf)
                    const wouldDiscardPeach = junk.slice(0, 2).some(isPeach)
                    if (!isWeak(fySelf) || !wouldDiscardPeach || peaches > 1 || overflow > 1) {
                        payload.action = 'confirm'
                    }
                }
                break
            }
            // 洛书版扩展（七）：新增武将的发动决策
            if (skillId === 'hanhaosihuan_shenduan' || skillId === 'shanzhaoyun_zhendan_draw'
                || skillId === 'caoang_kangkai' || skillId === 'caoang_kangkai_use'
                || skillId === 'zhangjiao_jie_leiji') {
                payload.action = 'confirm'
                break
            }
            if (skillId === 'hanhaosihuan_yonglue') {
                // 勇略：弃置敌方判定区的牌并视为使用【杀】
                const ylJudging = state.generals[ctx.yonglueTargetIndex as number]
                if (ylJudging?.alive && isEnemy(state, ylJudging, playerId)) payload.action = 'confirm'
                break
            }
            if (skillId === 'shanzhaoyun_longlin') {
                // 龙临：只有对手杀自己（或队友）时才值得弃牌
                const llAttacker = state.generals[ctx.longlinUserIndex as number]
                if (llAttacker?.alive && isEnemy(state, llAttacker, playerId)
                    && (self?.hand.length ?? 0) > 1) payload.action = 'confirm'
                break
            }
            if (skillId === 'shanzhaoyun_longlin_duel') {
                // 龙临：对方主动拼决斗多半亏，手牌多时再上
                if ((self?.hand.length ?? 0) >= 3) payload.action = 'confirm'
                break
            }
            if (skillId === 'qinmi_jianzheng') {
                const jzAtk = state.generals[ctx.jianzhengAttackerIndex as number]
                if (jzAtk && isEnemy(state, jzAtk, playerId)) payload.action = 'confirm'
                break
            }
            if (skillId === 'qinmi_zhuandui_atk' || skillId === 'qinmi_zhuandui_def') {
                if ((self?.hand.length ?? 0) >= 2) payload.action = 'confirm'
                break
            }
            if (skillId === 'kanze_xiashu') {
                // 下书：手牌少时才值得交出去换牌
                if ((self?.hand.length ?? 0) <= 2) payload.action = 'confirm'
                break
            }
            // 洛书版扩展（四）：新增武将的发动决策
            if (skillId === 'guohuai_jingce' || skillId === 'zhuhuan_fenli_discard'
                || skillId === 'xujing_yuxu') {
                payload.action = 'confirm'
                break
            }
            if (skillId === 'zhugezhan_zuilun') {
                // 罪论：有满足的选项才发动（否则要与一名角色各失去1点体力）
                if (((ctx.zuilunMet as string[]) ?? []).length > 0) payload.action = 'confirm'
                break
            }
            if (skillId === 'xujing_shijian') {
                // 实荐：给队友补【誉虚】才有意义
                const sjTarget = state.generals[ctx.shijianTargetIndex as number]
                if (sjTarget && !isEnemy(state, sjTarget, playerId) && (self?.hand.length ?? 0) > 1) {
                    payload.action = 'confirm'
                }
                break
            }
            if (skillId === 'zhangxiu_congjian') {
                if ((self?.hand.length ?? 0) > 1) payload.action = 'confirm'
                break
            }
            // 迂志（族钟会）：体力高于1时宁吃1点雷电伤害，留住保族
            if (skillId === 'zhonghui_zu_yuzhi') {
                const yzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                    .map((o) => o.action)
                if (self && self.hp <= 1 && yzOptions.includes('lose_baozu')) payload.action = 'lose_baozu'
                else if (yzOptions.includes('thunder')) payload.action = 'thunder'
                else payload.action = yzOptions[0]
                break
            }
            // 挟术（族钟会）：已受伤、且手牌够付代价时换牌
            if (skillId === 'zhonghui_zu_xieshu') {
                if (self && (self.maxHp - self.hp) >= 1
                    && self.hand.length >= ((ctx.xieshuX as number) ?? 99)) {
                    payload.action = 'confirm'
                }
                break
            }
            // 惶汗（族钟毓）：白赚摸牌，直接发动
            if (skillId === 'zhongyu_zu_huanghan') {
                payload.action = 'confirm'
                break
            }
            // 保族：同族濒死必救（限定技）
            if (skillId === 'zhonghui_zu_baozu' || skillId === 'zhongyu_zu_baozu'
                || skillId === 'zhongyao_zu_baozu') {
                const bzTarget = state.generals[(ctx.baozuTargetIndex as number) ?? -1]
                if (bzTarget && !isEnemy(state, bzTarget, playerId)) payload.action = 'confirm'
                break
            }
            // 诫厉（族钟繇）：看自己或队友的手牌再换牌
            if (skillId === 'zhongyao_zu_jieli') {
                if (((ctx.jieliCandidates as number[]) ?? []).length > 0) payload.action = 'confirm'
                break
            }
            // 承启（族钟繇）：按牌名字数上限挑一张最实用的牌名
            if (skillId === 'zhongyao_zu_chengqi') {
                const cqOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                    .map((o) => o.action)
                const cqPrefer = ['peach', 'draw_two', 'duel', 'steal', 'dismantle',
                    'fire_attack', 'attack', 'arrows', 'harvest', 'wine']
                payload.action = cqPrefer.find((a) => cqOptions.includes(a)) ?? cqOptions[0]
                break
            }
            switch (skillId) {
                case 'caocao_jianxiong': {
                    // 奸雄：收回造成伤害的牌，无额外代价
                    if (typeof ctx.damageCardId === 'string') payload.action = 'confirm'
                    break
                }
                case 'simayi_fankui': {
                    // 反馈：获取伤害来源一张牌，需要对方有牌
                    const source = state.generals[ctx.sourceGeneralIndex ?? -1]
                    if (source && (source.hand.length > 0 || equippedCards(source).length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'guojia_yiji':
                case 'guojia_jie_yiji': {
                    // 遗计：摸2张并分配给任意角色（含自己）
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'xiahoudun_ganglie': {
                    // 刚烈：判定非♥则伤害来源弃2牌或受1伤
                    const attacker = state.generals[ctx.attackerGeneralIndex ?? -1]
                    if (state.deck.length > 0 && attacker?.alive) payload.action = 'confirm'
                    break
                }
                case 'machao_tieqi':
                case 'machao_jie_tieqi': {
                    // 铁骑：判定成功则目标不能出闪，只对敌方有利；被借刀杀人逼着砍队友时不应发动
                    const tieqiTarget = state.generals[ctx.tieqiTargetIndex ?? -1]
                    if (state.deck.length > 0 && tieqiTarget?.alive && isEnemy(state, tieqiTarget, playerId)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'huangquan_jianji': {
                    // 谏计：目标自己决定是否用掉刚摸到的牌
                    payload.action = 'confirm'
                    break
                }
                case 'xiahouyuan_shensu_1':
                case 'xiahouyuan_shensu_2': {
                    // 神速：判定成功即可视为出杀/弃牌，牌堆还有牌就发动
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'huanggai_kurou_draw': {
                    payload.action = 'confirm'
                    break
                }
                case 'zhenji_luoshen_continue': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'jiangwei_zhiji_choice': {
                    payload.action = 'confirm'
                    break
                }
                case 'zhugejin_jing_hongyuan': {
                    // 少摸一张换两名队友各摸一张才净赚；只有一名受益者时宁可不发动
                    if (hongyuanDrawWorth(state, playerId, targetIndex) >= 2) payload.action = 'confirm'
                    break
                }
                case 'zhugejin_jing_mingzhe': {
                    payload.action = 'confirm'
                    break
                }
                case 'zhugejin_hongyuan': {
                    const hyCandidates = (ctx.hongyuanCandidates as number[]) ?? []
                    if (hongyuanPicks(state, playerId, hyCandidates, true).length > 0) payload.action = 'confirm'
                    break
                }
                case 'zhangliao_tuxi': {
                    // 突袭：改成摸敌方手牌，敌方有手牌才划算
                    if (aliveEnemies(state, playerId).some(({ g }) => g.hand.length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'sp_sunshangxiang_liangzhu': {
                    const healer = state.generals[ctx.healerIndex as number]
                    payload.action = healer && !isEnemy(state, healer, playerId) ? 'target' : 'confirm'
                    break
                }
                case 'luxun_jie_qianxun': {
                    if (self && self.hand.length > 0) payload.action = 'confirm'
                    break
                }
                case 'sunqian_qianya': {
                    const candidates = (ctx.candidateIndices as number[]) ?? []
                    if (self && self.hand.length > 0 && candidates.length > 0) payload.action = 'confirm'
                    break
                }
                case 'sunqian_jie_qianya_draw': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'lidian_wangxi': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'xunyou_zhiyu': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'litong_tuifeng': {
                    if (self && self.hand.length > 1) payload.action = 'confirm'
                    break
                }
                case 'yanyan_juzhan': {
                    payload.action = 'confirm'
                    break
                }
                case 'madai_qianxi': {
                    const qianxiTargets = (ctx.qianxiCandidates as number[]) ?? []
                    if (state.deck.length > 0 && qianxiTargets.length > 0) payload.action = 'confirm'
                    break
                }
                case 'lidian_xunxun': {
                    if (state.deck.length >= 2) payload.action = 'confirm'
                    break
                }
                case 'lingtong_xuanfeng': {
                    const xfTargets = (ctx.xuanfengCandidates as number[]) ?? []
                    if (xfTargets.length > 0) payload.action = 'confirm'
                    break
                }
                case 'caifuren_qieting': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'taishici_hanzhan': {
                    // 酣战①：对手改为随机出牌，只有在对手是敌方时才划算
                    const pinOpp = state.pindian
                        ? state.generals[state.pindian.opponentIndex]
                        : undefined
                    if (pinOpp && isEnemy(state, pinOpp, playerId)) payload.action = 'confirm'
                    break
                }
                case 'zhangfei_tishen': {
                    // 替身：限定技，损失2点体力以上或濒死时才用
                    if (self && (self.maxHp - self.hp >= 2 || self.hp <= 1)) payload.action = 'confirm'
                    break
                }
                case 'wangyi_zhenlie':
                case 'wangyi_jie_zhenlie': {
                    // 贞烈：失去1点体力令对方使用的牌无效，只对敌方的牌发动
                    const zlSourceIdx = ctx.attackerIndex
                    const zlSource = typeof zlSourceIdx === 'number' ? state.generals[zlSourceIdx] : undefined
                    if (self && self.hp > 1 && zlSource && isEnemy(state, zlSource, playerId)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'jushou_jianying': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'yujin_mou_xiayuan': {
                    // 狭援：弃两张手牌补回队友护甲，只在目标是友方时值得
                    const xyTarget = state.generals[ctx.xiayuanTargetIndex as number]
                    if (xyTarget && !isEnemy(state, xyTarget, playerId)) payload.action = 'confirm'
                    break
                }
                case 'yujin_mou_jieyue': {
                    // 节钺：结束阶段白送队友1点护甲并可能收回一张牌
                    payload.action = 'confirm'
                    break
                }
                case 'caiwenji_jie_beige': {
                    // 悲歌：有牌就发，判定花色不论正反都有收益
                    if (self && (self.hand.length > 0 || equippedCards(self).length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'zhoutai_fenji': {
                    // 奋激：1点体力换队友两张牌
                    if (self && self.hp > 1) payload.action = 'confirm'
                    break
                }
                case 'xushu_zhuhai': {
                    // 诛害：只对敌方补刀
                    const zhTarget = state.generals[ctx.zhuhaiTargetIndex as number]
                    if (zhTarget?.alive && isEnemy(state, zhTarget, playerId)) payload.action = 'confirm'
                    break
                }
                case 'guanping_longyin': {
                    // 龙吟：弃一张牌换回出杀次数，红色还能摸一张
                    if (self && (self.hand.length > 0 || equippedCards(self).length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'dongcheng_chengzhao': {
                    payload.action = 'confirm'
                    break
                }
                case 'jiangwei_mou_ranji': {
                    // 燃己：优先拿【诈降】的摸牌收益，两选项都能选时也偏向诈降
                    const rjOptions = (ctx.options as { action: string }[] | undefined) ?? []
                    const rjPick = rjOptions.find((o) => o.action === 'zhaoxiang') ?? rjOptions[0]
                    if (rjPick) payload.action = rjPick.action
                    break
                }
                case 'jiangwei_mou_ranji_adjust': {
                    // 燃己：缺血补血，否则补手牌
                    payload.action = self && self.hp <= self.maxHp - 2 ? 'hp' : 'hand'
                    break
                }
                case 'jiangwei_mou_kunfen': {
                    // 困奋：1点体力换两张牌，受伤前才发动
                    if (self && self.hp > 1) payload.action = 'loseHp'
                    break
                }
                case 'xuyou_cheng_kingdom': {
                    // 开局势力：保持魏（烬灭），需要群势力技时由【离叛】在回合末改
                    payload.action = 'wei'
                    break
                }
                case 'huban_huiyun': {
                    // 晖云：优先让目标摸牌，其次手牌选项，最后展示牌重铸
                    const hyOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                        .map((o) => o.action)
                    payload.action = hyOptions.includes('draw') ? 'draw'
                        : hyOptions.includes('hand') ? 'hand'
                            : hyOptions[0]
                    break
                }
                case 'xushao_pingjian': {
                    // 评荐：随机三个技能，优先选已经实现且纯被动收益的
                    const pjOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                        .map((o) => o.action)
                    const pjWanted = ['caocao_jianxiong', 'guojia_yiji', 'simayi_fankui',
                        'sunce_jiang', 'sunce_jie_jiang', 'machao_tieqi', 'zhangfei_paoxiao']
                    payload.action = pjOptions.find((a) => pjWanted.includes(a)) ?? pjOptions[0]
                    break
                }
                case 'lvmeng_jie_botu': {
                    // 博图：额外回合是纯收益，有次数就直接发动
                    payload.action = 'confirm'
                    break
                }
                case 'caomao_juetao': {
                    // 决讨：体力为1时依次使用牌堆底的牌，选体力最低的敌方为目标
                    const jtCandidates = (ctx.juetaoCandidates as number[]) ?? []
                    const jtEnemies = jtCandidates.filter((idx) =>
                        state.generals[idx]?.alive && isEnemy(state, state.generals[idx], playerId))
                    const jtPool = jtEnemies.length > 0 ? jtEnemies : jtCandidates
                    if (jtPool.length === 0) break
                    payload.action = 'confirm'
                    payload.targetIndex = [...jtPool]
                        .sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
                    break
                }
                case 'caomao_qianlong': {
                    // 潜龙：已损失体力值换牌，牌堆有牌就是净赚
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'caiwenji_jie_duanchang': {
                    // 断肠：被迫失去一个技能，优先失去列表最后（通常是最不关键的）
                    const dcOptions = (ctx.options as { action: string }[] | undefined) ?? []
                    if (dcOptions.length > 0) payload.action = dcOptions[dcOptions.length - 1].action
                    break
                }
                case 'pangtong_sp_songsang': {
                    // 送丧：限定技，回复体力/加上限并获得展骥，纯收益
                    payload.action = 'confirm'
                    break
                }
                case 'pangtong_sp_guolun_swap': {
                    // 过论：用最不值钱的牌交换，净赚对方一张牌
                    const glMine = self
                        ? [...self.hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
                        : undefined
                    if (glMine) {
                        payload.action = 'confirm'
                        payload.cardId = glMine.id
                    }
                    break
                }
                case 'lusu_jie_haoshi_guard': {
                    // 好施（界鲁肃）：把一张牌交给己方鲁肃，团队内部转移，直接交
                    const hgOwner = state.generals[ctx.haoshiGuardOwnerIndex as number]
                    if (hgOwner && !isEnemy(state, hgOwner, playerId)) payload.action = 'confirm'
                    break
                }
                case 'feiyi_hezhong': {
                    // 和衷（费祎）：展示并摸一张，纯赚
                    payload.action = 'confirm'
                    break
                }
                case 'liyan_duliang_choice': {
                    // 督粮（李严）：牌堆还有牌就翻牌堆顶（基本牌交给目标），否则让其多摸一张
                    payload.action = state.deck.length >= 2 ? 'peek' : 'draw'
                    break
                }
                case 'feiyi_hezhong_mode': {
                    // 和衷（费祎）：挑手里普通锦囊更容易对上的方向，都没有就不选
                    const hzShown = (ctx.hezhongShown as number) ?? 0
                    const hzTricks = self ? self.hand.filter((c) => c.category === CardCategory.TRICK) : []
                    const hzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                        .map((o) => o.action)
                    if (hzOptions.includes('greater') && hzTricks.some((c) => c.value > hzShown)) {
                        payload.action = 'greater'
                    } else if (hzOptions.includes('less') && hzTricks.some((c) => c.value < hzShown)) {
                        payload.action = 'less'
                    } else {
                        payload.action = 'skip'
                    }
                    break
                }
                case 'yuejin_xiaoguo': {
                    if (self && self.hand.length > 0) payload.action = 'confirm'
                    break
                }
                case 'diaochan_biyue': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'zumao_yinbing': {
                    if (self && (self.hand.some((c) => c.category !== CardCategory.BASIC)
                        || equippedCards(self).some((c) => c.category !== CardCategory.BASIC))) payload.action = 'confirm'
                    break
                }
                case 'daqiao_liuli': {
                    // 流离：手里有闪就直接闪，没必要弃牌
                    const attacker = state.generals[ctx.attackerIndex ?? -1]
                    if (!self || self.hand.some(isDodge)) break
                    // 弃掉武器后攻击范围会变为 1，需按弃牌后的范围判断能否转移
                    const canTransfer = (card: Card) => {
                        const range = self.equip.weapon?.id === card.id ? 1 : (self.equip.weapon?.attackRange ?? 1)
                        return state.generals.some(
                            (g) => g.alive && g !== self && g !== attacker &&
                                getAttackRange(self, g, state.generals).distance <= range
                        )
                    }
                    const liuliCard = [...self.hand, ...equippedCards(self)]
                        .sort((a, b) => keepValue(a) - keepValue(b))
                        .find(canTransfer)
                    if (liuliCard) {
                        payload.action = 'confirm'
                        payload.cardId = liuliCard.id
                    }
                    break
                }
                case 'xiaoqiao_tianxiang': {
                    // 天香：弃♥牌把伤害转给敌方（红颜使♠也可弃）
                    if (!self) break
                    const isHeartLike = (c: Card) =>
                        c.suit === CardSuit.HEART ||
                        (c.suit === CardSuit.SPADE && knowsSkill(self, 'xiaoqiao_hongyan'))
                    const heart = [...self.hand].filter(isHeartLike).sort((a, b) => keepValue(a) - keepValue(b))[0]
                    const hasEnemy = aliveEnemies(state, playerId).some(({ index }) => index !== targetIndex)
                    if (heart && hasEnemy) {
                        payload.action = 'confirm'
                        payload.cardId = heart.id
                    }
                    break
                }
                case 'equip_stone_axe': {
                    // 贯石斧：弃2张牌让杀命中，只在能斩杀或打主帅时值得
                    const axeTarget = state.generals[ctx.targetIndex ?? -1]
                    if (!self || !axeTarget?.alive) break
                    const worthIt = axeTarget.hp <= 2 || axeTarget.seatRole === SeatRole.COMMANDER
                    if (!worthIt) break
                    const axeId = self.equip.weapon?.id
                    const cardIds = lowestValueCardsWithEquip(self, 2, axeId ? [axeId] : [])
                    if (cardIds.length === 2) {
                        payload.action = 'confirm'
                        payload.cardIds = cardIds
                    }
                    break
                }
                case 'equip_green_dragon': {
                    // 青龙偃月刀：再出一张杀追杀
                    const slash = self?.hand.find(isSlash)
                    if (slash) {
                        payload.action = 'confirm'
                        payload.cardId = slash.id
                    }
                    break
                }
                case 'equip_ice_sword': {
                    // 寒冰剑：弃目标2张牌代替伤害
                    const iceTarget = state.generals[ctx.targetIndex ?? -1]
                    if (iceTarget?.alive && (iceTarget.hand.length > 0 || equippedCards(iceTarget).length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'equip_kylin_bow': {
                    // 麒麟弓：目标有马才发动（放弃同样造成伤害）。
                    // 注意：confirm 后的 EQUIP_KYLIN_BOW_CHOICE 会先造伤再弹出自身 pending，
                    // 若本次伤害直接打死目标，濒死询问会被误弹出导致卡死，因此致死的伤害一律放弃。
                    const bowTarget = state.generals[ctx.targetIndex ?? -1]
                    const bowDamage = (ctx.killDamage as number) ?? 1
                    const bowNature = (ctx.attackCard as Card | undefined)?.nature
                    const chainRisk = !!bowTarget?.chained && (bowNature === 'fire' || bowNature === 'thunder')
                    if (bowTarget?.alive &&
                        (bowTarget.equip.plus_horse || bowTarget.equip.minus_horse) &&
                        bowTarget.hp > bowDamage &&
                        !chainRisk) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'equip_kylin_bow_auto': {
                    // 只有一匹马：auto 分支会先移除自身再结算，安全；同样避开致死与铁索传导
                    const bowTarget = state.generals[ctx.targetIndex ?? -1]
                    const bowDamage = (ctx.killDamage as number) ?? 1
                    const bowNature = (ctx.attackCard as Card | undefined)?.nature
                    const chainRisk = !!bowTarget?.chained && (bowNature === 'fire' || bowNature === 'thunder')
                    if (bowTarget?.alive && bowTarget.hp > bowDamage && !chainRisk) payload.action = 'confirm'
                    break
                }
                case 'equip_double_swords': {
                    // 雌雄双股剑：有手牌才能逼对方弃牌，否则等于白送对方一张牌
                    if ((self?.hand.length ?? 0) > 0) payload.action = 'confirm'
                    break
                }
                case 'chengong_mingce': {
                    // 明策：受牌者的选择 —— 能对敌方出杀就出杀，否则摸一张牌
                    const mingceIdx = ctx.mingceSlashTargetIndex as number
                    const mingceTarget = typeof mingceIdx === 'number' && mingceIdx >= 0
                        ? state.generals[mingceIdx] : undefined
                    payload.action = mingceTarget?.alive && isEnemy(state, mingceTarget, playerId)
                        ? 'mingce_slash'
                        : 'mingce_draw'
                    break
                }
                case 'fuwan_moukui': {
                    // 谋溃：摸一 / 弃一 / 两项都选（都选才会在杀被抵消时被反弃一张）
                    const moukuiTarget = state.generals[ctx.moukuiTargetIndex ?? -1]
                    const moukuiHasCard = !!moukuiTarget && moukuiTarget.alive &&
                        (moukuiTarget.hand.length > 0 || equippedCards(moukuiTarget).length > 0)
                    const moukuiOptions = (ctx.options as { action: string }[] | undefined) ?? []
                    const has = (action: string) => moukuiOptions.some((o) => o.action === action)
                    if (moukuiHasCard && isEnemy(state, moukuiTarget, playerId)) {
                        // 目标手牌多时拆牌更值；自己手牌少时两项都要（反正被杀抵消要还一张）
                        const self = state.generals[targetIndex]
                        const both = has('moukui_both') && (self?.hand.length ?? 0) <= 2
                            && moukuiTarget.hand.length >= 2
                        payload.action = both ? 'moukui_both' : 'moukui_discard'
                    } else {
                        payload.action = 'moukui_draw'
                    }
                    break
                }
                case 'fuwan_jing_moukui': {
                    // 谋溃（伏完-竞）：摸一 / 弃其一 / 都选；都选未造成伤害会失去1点体力，血量吃紧时不选
                    const mkTarget = state.generals[ctx.moukuiJingTargetIndex ?? -1]
                    const mkSelf = state.generals[targetIndex]
                    const mkOptions = (ctx.options as { action: string }[] | undefined) ?? []
                    const mkHas = (a: string) => mkOptions.some((o) => o.action === a)
                    if (mkTarget?.alive && isEnemy(state, mkTarget, playerId) && mkHas('moukui_jing_discard')) {
                        const mkBoth = mkHas('moukui_jing_both') && (mkSelf?.hp ?? 3) > 2
                            && mkTarget.hand.length >= 2 && (mkSelf?.hand.length ?? 0) <= 2
                        payload.action = mkBoth ? 'moukui_jing_both' : 'moukui_jing_discard'
                    } else {
                        payload.action = 'moukui_jing_draw'
                    }
                    break
                }
                case 'diaochan_jie_qiaoji': {
                    // 巧计：手牌吃紧时取【离魂】换牌，否则取【离间】做控制
                    const qjSelf = state.generals[targetIndex]
                    payload.action = (qjSelf?.hand.length ?? 0) <= 2 ? 'lihun' : 'lijian'
                    break
                }
                case 'xuchu_jie_luoyi': {
                    // 裸衣：亮三张换基本牌/武器/【决斗】，手里有杀或牌太少时都值得
                    const luoyiSelf = state.generals[targetIndex]
                    if (luoyiSelf && (luoyiSelf.hand.some(c => isSlash(c) || c.name === TrickCardName.DUEL) ||
                        luoyiSelf.hand.length <= 2)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'caifuren_xianzhou': {
                    // 献州：己方蔡夫人则回血，敌方则令其造成伤害
                    const xianzhouUser = state.generals[ctx.xianzhouUserIndex ?? -1]
                    if (xianzhouUser && !isEnemy(state, xianzhouUser, playerId)) payload.action = 'confirm'
                    break
                }
                case 'wangping_feijun': {
                    // 飞军：敌方王平且自己有装备时交装备，避免其摸两张
                    const feijunUser = state.generals[ctx.feijunUserIndex ?? -1]
                    const feijunSelf = state.generals[targetIndex]
                    if (feijunUser && feijunSelf && isEnemy(state, feijunUser, playerId)
                        && equippedCards(feijunSelf).length > 0) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'xiahoudun_jing_ganglie': {
                    // 刚烈（竞）：有敌方角色且牌堆非空时发动
                    if (state.deck.length > 0
                        && state.generals.some(g => g.alive && isEnemy(state, g, playerId))) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'wangyi_miji': {
                    // 秘计：已受伤时摸 X 张，总是发动
                    const mijiSelf = state.generals[targetIndex]
                    if (mijiSelf && mijiSelf.hp < mijiSelf.maxHp) payload.action = 'confirm'
                    break
                }
                case 'wangyi_miji_give': {
                    // 秘计交牌：有队友就交
                    const giver = state.generals[targetIndex]
                    if (giver && myGenerals(state, playerId).some(({ g }) => g.alive && g !== giver)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'sunqian_shuomeng': {
                    const speaker = state.generals[targetIndex]
                    if (speaker && speaker.hand.length > 0) payload.action = 'confirm'
                    break
                }
                case 'wangji_qizhi': {
                    const candidates = (ctx.qizhiCandidates as number[]) ?? []
                    if (candidates.length > 0) payload.action = 'confirm'
                    break
                }
                case 'wangji_jinqu': {
                    payload.action = 'confirm'
                    break
                }
                case 'luxun_jie_lianying': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'sunshangxiang_xiaoji': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'dengai_tuntian': {
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'pangde_jianchu': {
                    const jcTarget = state.generals[ctx.jianchuTargetIndex as number]
                    if (jcTarget && (jcTarget.hand.length > 0 || equippedCards(jcTarget).length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'wangping_feijun_option': {
                    const fjTarget = state.generals[ctx.feijunTargetIndex as number]
                    if (fjTarget) payload.action = fjTarget.hand.length > 0 ? 'give' : 'equip'
                    break
                }
                case 'xuyou_shicai': {
                    if (state.deck.length > 0 || state.discard.length > 0) payload.action = 'confirm'
                    break
                }
                case 'guotu_jigong': {
                    if (self && self.hand.length <= 2) payload.action = 'confirm'
                    break
                }
                case 'luji_zhenglun': {
                    if (self && self.hand.length >= 2) payload.action = 'confirm'
                    break
                }
                case 'fazheng_xuanhuo': {
                    if (self && self.hand.length <= 2) payload.action = 'confirm'
                    break
                }
                case 'xiahoushi_qiaoshi': {
                    payload.action = 'confirm'
                    break
                }
                case 'masu_zhiman': {
                    const zhimanVictim = state.generals[ctx.zhimanTargetIndex as number]
                    if (zhimanVictim && isEnemy(state, zhimanVictim, playerId)
                        && (zhimanVictim.hand.length > 0 || equippedCards(zhimanVictim).length > 0)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                // ══ 洛书版扩展（五）：新增武将（确认类） ══
                case 'zhonghui_quanji': {
                    // 权计：摸一张牌并把一张手牌变成“权”，只有收益
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'zhangchunhua_shangshi': {
                    // 伤逝：手牌补至已损体力，无代价
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'zhangsong_qiangshi': {
                    // 强识：有人有手牌就观看
                    if (state.generals.some((g) => g.alive && g.hand.length > 0 && g !== self)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'fuhuanghou_zhuikong': {
                    // 惴恐：赢则封锁对方本回合的目标；输则给一张牌并挨一刀
                    const ckFoe = state.generals[ctx.chuikongOpponentIndex as number]
                    const ckCards = self?.hand ?? []
                    const ckFoeCards = ckFoe?.hand ?? []
                    if (ckFoe && ckCards.length > 0 && ckFoeCards.length > 0) {
                        const myBig = Math.max(...ckCards.map((c) => c.value))
                        const foeBig = Math.max(...ckFoeCards.map((c) => c.value))
                        // 己方血少时更值得赌；对方可能有大牌时收敛
                        if (myBig >= foeBig - 2 || (self?.hp ?? 3) <= 1) payload.action = 'confirm'
                    }
                    break
                }
                case 'caochong_renxin': {
                    // 仁心：翻面+弃装备牌救濒死队友
                    const rxTarget = state.generals[ctx.renxinTargetIndex as number]
                    const rxSelf = state.generals[targetIndex]
                    const rxHasEquip = !!rxSelf && (equippedCards(rxSelf).length > 0
                        || rxSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT))
                    if (rxTarget && rxHasEquip && !isEnemy(state, rxTarget, playerId)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'caochong_chengxiang': {
                    // 称象：亮牌后获得点数之和≤13的任意张，纯收益
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'caorui_huituo': {
                    // 恢拓：令一名角色判定（红回血/黑摸牌），总有收益
                    if (state.deck.length > 0) payload.action = 'confirm'
                    break
                }
                case 'liufeng_xiansi': {
                    // 陷嗣①：取其他角色各一张牌变成“逆”
                    if (state.generals.some((g) => g.alive && g !== self
                        && (g.hand.length > 0 || equippedCards(g).length > 0))) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'liufeng_xiansi_use': {
                    // 陷嗣②：移去两张“逆”，视为对刘封使用【杀】
                    const xsOwner = state.generals[ctx.xiansiOwnerIndex as number]
                    if (xsOwner && xsOwner.alive && isEnemy(state, xsOwner, playerId)) {
                        payload.action = 'confirm'
                    }
                    break
                }
                case 'zhanghe_qiaobian': {
                    // 巧变：弃一张手牌跳过本阶段，按阶段判断收益
                    if (!self || self.hand.length === 0) break
                    const zbPhase = (ctx.qiaobianPhase as string) ?? ''
                    const zbJunk = self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c)).length
                    if (zbPhase === 'judge') {
                        // 判定阶段：判定区有自己的延时锦囊时跳过等于躲开
                        if (self.judgeZone.length > 0) payload.action = 'confirm'
                        break
                    }
                    if (zbPhase === 'draw') {
                        // 摸牌阶段：换成两次偷手牌，手牌够付代价才做
                        const zbVictims = state.generals.filter((g) => g.alive
                            && isEnemy(state, g, playerId) && g.hand.length > 0).length
                        if (zbVictims > 0 && self.hand.length >= 2) payload.action = 'confirm'
                        break
                    }
                    if (zbPhase === 'action') {
                        // 出牌阶段：只在敌方有关键装备牌时跳过
                        const zbFoeEquip = state.generals.some((g) => g.alive
                            && isEnemy(state, g, playerId) && equippedCards(g).length > 0)
                        if (zbFoeEquip && zbJunk > 0) payload.action = 'confirm'
                        break
                    }
                    if (zbPhase === 'discard') {
                        // 弃牌阶段：反正要弃，不如弃一张直接跳过整个弃牌阶段
                        if (self.hand.length > self.hp) payload.action = 'confirm'
                        break
                    }
                    break
                }
                default:
                    break
            }
            break
        }
        case ResponseType.SKILL_GANGLIE_CHOICE: {
            // 刚烈：手牌够2张就弃最没用的两张，否则宁可受1点伤害
            const hand = state.generals[targetIndex]?.hand ?? []
            if (hand.length >= 2) {
                payload.cardId = 'discard'
                payload.cardIds = lowestValueCards(hand, 2)
            }
            break
        }
        case ResponseType.SKILL_FANJIAN_CHOICE: {
            // 反间：同花色牌少就弃牌，牌多且体力吃紧时宁可失去1点体力
            const self = state.generals[targetIndex]
            const suit = ctx.fanjianSuit as CardSuit
            const sameSuit = self?.hand.filter(c => c.suit === suit).length ?? 0
            if (!self) break
            payload.action = sameSuit < 2 ? 'loseHp'
                : (sameSuit <= 2 || self.hp <= 2 ? 'discard' : 'loseHp')
            break
        }
        case ResponseType.SKILL_QIANXI_PICK: {
            // 潜袭：弃最没用的牌，指定最近的敌方角色
            const self = state.generals[targetIndex]
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const enemyIdx = candidates.find(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))
            if (!self || !self.hand.length || enemyIdx === undefined) {
                payload.cardId = 'decline'
                break
            }
            const cardId = lowestValueCards(self.hand, 1)[0]
            payload.cardId = cardId
            payload.cardIds = [cardId]
            payload.targetIndex = enemyIdx
            break
        }
        case ResponseType.SKILL_GANGLIE_TARGET: {
            // 刚烈：优先让手牌最少的敌方角色判定
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            payload.targetIndex = pick?.i
            break
        }
        case ResponseType.SKILL_DIANHU_TARGET: {
            // 点虎：优先指定敌方角色
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const enemy = candidates.find(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))
            payload.targetIndex = enemy ?? candidates[0]
            break
        }
        case ResponseType.SKILL_SHUOMENG_TARGET: {
            // 说盟：优先与敌方手牌多的角色拼点
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && g.alive && g.hand.length > 0)
                .sort((a, b) => Number(isEnemy(state, b.g, playerId)) - Number(isEnemy(state, a.g, playerId))
                    || b.g.hand.length - a.g.hand.length)[0]
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_SHUOMENG_CARD: {
            // 说盟拼点：出点数最大的手牌
            const hand = state.generals[targetIndex]?.hand ?? []
            const best = [...hand].sort((a, b) => b.value - a.value)[0]
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_MIJI_GIVE: {
            if (ctx.phase === 'target') {
                // 秘计：优先交给手牌最少的队友
                const giver = state.generals[targetIndex]
                const candidates = ((ctx.candidateIndices as number[]) ?? [])
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g && g.alive && g !== giver)
                const ally = candidates
                    .filter(({ g }) => !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                const pick = ally ?? [...candidates].sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            const count = Math.max(0, (ctx.count as number) ?? 0)
            const hand = state.generals[targetIndex]?.hand ?? []
            if (count > 0 && hand.length >= count) {
                payload.cardIds = [...hand]
                    .sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, count)
                    .map(c => c.id)
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_QIZHI_TARGET: {
            // 奇制：敌方有装备/判定牌时拆敌；否则弃“失去牌能触发技能”的队友
            // （旋风 / 枭姬 / 连营 / 屯田），这类联动比对敌人随机弃一张更值
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const enemy = rankEnemies(state, playerId)
                .find(({ index, g }) => candidates.includes(index) &&
                    (equippedCards(g).length > 0 || g.judgeZone.length > 0))
            if (enemy) {
                payload.targetIndex = enemy.index
                break
            }
            const combo = candidates
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => g && !isEnemy(state, g, playerId) &&
                    (g.hand.length > 0 || equippedCards(g).length > 0))
                .sort((a, b) => lossBenefit(b.g) - lossBenefit(a.g))[0]
            const fallback = rankEnemies(state, playerId).find(({ index }) => candidates.includes(index))
            payload.targetIndex = combo && lossBenefit(combo.g) > 0
                ? combo.index
                : fallback?.index ?? candidates[0]
            if (payload.targetIndex === undefined) payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_CHOOSE_TARGET: {
            const skillId = ctx.skillId as string
            const candidates = (ctx.candidateIndices as number[]) ?? []
            // 金烬 / 十计：虚拟锦囊的目标与持刀者
            if (skillId === 'xizhicai_mou_jinjin_target' || skillId === 'zhoubuyi_shiji_target') {
                const vtName = String(ctx.jinjinName ?? ctx.shijiName ?? '')
                if (ctx.multi === true) {
                    const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                    const unchained = candidates
                        .filter((i) => state.generals[i] && isEnemy(state, state.generals[i], playerId)
                            && !state.generals[i].chained)
                    payload.targetIndices = (unchained.length > 0 ? unchained : candidates).slice(0, max)
                    if (payload.targetIndices.length === 0) payload.action = 'decline'
                    break
                }
                const foes = candidates.filter((i) => state.generals[i] && isEnemy(state, state.generals[i], playerId))
                const pool = foes.length > 0 ? foes : candidates
                if (pool.length === 0) {
                    payload.action = 'decline'
                    break
                }
                payload.targetIndex = (vtName === TrickCardName.DISMANTLE || vtName === TrickCardName.STEAL)
                    ? pool.slice().sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)[0]
                    : pool.slice().sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
                break
            }
            if (skillId === 'xizhicai_mou_jinjin_holder' || skillId === 'zhoubuyi_shiji_holder') {
                const foes = candidates.filter((i) => state.generals[i] && isEnemy(state, state.generals[i], playerId))
                const pick = (foes.length > 0 ? foes : candidates)[0]
                if (pick !== undefined) payload.targetIndex = pick
                else payload.action = 'decline'
                break
            }
            // 四论（周不疑）：装备交给己方，延时锦囊丢给敌人
            if (skillId === 'zhoubuyi_silun_field') {
                const isEquip = ctx.silunFieldEquip === true
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const pick = isEquip
                    ? (pool.filter(({ i, g }) => i === targetIndex && !isEnemy(state, g, playerId))[0]
                        ?? pool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => a.g.hp - b.g.hp)[0]
                        ?? pool[0])
                    : (pool.filter(({ g }) => isEnemy(state, g, playerId)).sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                        ?? pool[0])
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 金烬归还：自己先拿回技能，其次手牌最少的队友
            if (skillId === 'xizhicai_mou_jinjin_return') {
                const mates = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                const pick = mates.find(({ i }) => i === targetIndex)
                    ?? mates.sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 捷谏（族钟毓）：优先给自己人补牌
            if (skillId === 'zhongyu_zu_jiejian') {
                const jjPick = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive)
                    .sort((a, b) => Number(isEnemy(state, a.g, playerId)) - Number(isEnemy(state, b.g, playerId))
                        || a.g.hand.length - b.g.hand.length)[0]
                if (jjPick) payload.targetIndex = jjPick.i
                else payload.action = 'decline'
                break
            }
            // 佐军（谋沮授）：自己或手牌最少的队友，给敌方摸三张是纯亏
            if (skillId === 'jushou_mou_zuojun') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
                const pick = pool.find(({ i }) => i === targetIndex)
                    ?? pool.sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 诫厉（族钟繇）：看手牌最多的自己人
            if (skillId === 'zhongyao_zu_jieli_target') {
                const jlPick = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                if (jlPick) payload.targetIndex = jlPick.i
                else payload.action = 'decline'
                break
            }
            // 承启（族钟繇）：按牌名挑目标
            if (skillId === 'zhongyao_zu_chengqi_target') {
                const cqName = String(ctx.chengqiName ?? '')
                const cqEnemy = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                if (cqEnemy) payload.targetIndex = cqEnemy.i
                else if (candidates.length > 0) payload.targetIndex = candidates[0]
                else payload.action = 'decline'
                break
            }
            // 极略·放逐（神司马懿）：把摸牌+翻面给自己人只会翻面，手牌极少的队友才值得
            if (skillId === 'simayi_shen_fangzhu') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId) && g !== state.generals[targetIndex])
                const poor = pool
                    .filter(({ g }) => g.hand.length <= 1)
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (poor) payload.targetIndex = poor.i
                else payload.action = 'decline'
                break
            }
            // 求心（族王沦）/ 抚循转化杀：都指向敌人
            if (skillId === 'wanglun_zu_qiuxin_target' || skillId === 'wanghun_zu_fuxun_slash_target') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const pick = (pool.filter(({ g }) => isEnemy(state, g, playerId)).length > 0
                    ? pool.filter(({ g }) => isEnemy(state, g, playerId))
                    : pool).sort((a, b) => a.g.hp - b.g.hp)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 抚循（族王浑）：获得手牌最多的敌人；交牌给手牌最少的队友
            if (skillId === 'wanghun_zu_fuxun_target') {
                const mode = ctx.fuxunMode as string
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const pick = mode === 'gain'
                    ? pool.filter(({ g }) => isEnemy(state, g, playerId))
                        .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                    : pool.filter(({ g }) => !isEnemy(state, g, playerId))
                        .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 穆荫（族吴苋）：优先自己，否则选需要补上限的队友
            if (skillId === 'wuxian_zu_muyin_target') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const pick = pool.find(({ i }) => i === targetIndex)
                    ?? pool.filter(({ g }) => !isEnemy(state, g, playerId)).sort((a, b) => a.g.hp - b.g.hp)[0]
                    ?? pool[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 烈誓（族荀采）：挑手里【闪】/【杀】多的敌人，逼其多弃牌
            if (skillId === 'xuncai_zu_lieshi_target') {
                const cost = (g: GeneralView) => g.hand.filter(c => c.name === BasicCardName.DODGE || isSlash(c)).length
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const enemyPick = pool
                    .filter(({ g }) => isEnemy(state, g, playerId))
                    .sort((a, b) => cost(b.g) - cost(a.g))[0]
                const pick = enemyPick ?? pool[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 驱虎（荀彧）：让拼点对象去打人，优先挑残血的敌人收掉
            if (skillId === 'xunyu_quhu_damage') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const foe = pool
                    .filter(({ g }) => isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                const pick = foe ?? pool[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 三恇（族荀谌）：让手牌最多的敌人交牌
            if (skillId === 'xunchen_zu_sankuang_target') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const enemyPick = pool
                    .filter(({ g }) => isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                const pick = enemyPick ?? pool[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 渐专（谋曹爽）：第1项令敌方弃牌，优先手牌最多的敌人
            if (skillId === 'caoshuang_mou_jianzhuan_target') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const foe = pool
                    .filter(({ g }) => isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                const pick = foe ?? pool[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 素俭（邓芝）：逐张交给手牌最少的队友
            if (skillId === 'dengzhi_sujian_give') {
                const allies = candidates
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)
                const sjPick = allies[0]?.i ?? candidates[0]
                if (sjPick !== undefined) payload.targetIndex = sjPick
                else payload.action = 'decline'
                break
            }
            if (skillId === 'dongyun_sheyan') {
                // 舍宴：让使用者的同阵营角色也吃到这张锦囊（若是自己人则放弃）
                const casterIdx = ctx.sheyanCasterIndex as number | undefined
                const caster = casterIdx === undefined ? undefined : state.generals[casterIdx]
                const casterSide = caster
                    ? candidates.filter((idx) => {
                        const g = state.generals[idx]
                        return g?.alive && g.faction === caster.faction
                    })
                    : []
                if (casterSide.length > 0) payload.targetIndex = casterSide[0]
                else payload.action = 'decline'
                break
            }
            // 洛书版扩展（十）
            if (skillId === 'qiaozhou_xingbu_target') {
                const mode = ctx.xingbuMode as 'three' | 'two' | 'low'
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const allies = pool.filter(({ g }) => !isEnemy(state, g, playerId))
                const foes = pool.filter(({ g }) => isEnemy(state, g, playerId))
                if (mode === 'low') {
                    if (foes.length > 0) payload.targetIndex = foes[0].i
                    else if (pool.length > 0) payload.targetIndex = pool[0].i
                    else payload.action = 'decline'
                } else {
                    const pick = (allies.length > 0 ? allies : pool)
                        .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                    if (pick) payload.targetIndex = pick.i
                    else payload.action = 'decline'
                }
                break
            }
            // 利驭（界吕布）：由受伤者指定另一名角色；优先选吕布的队友与其决斗
            if (skillId === 'lvbu_jie_liyu_duel') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const foesOfMine = pool.filter(({ g }) => isEnemy(state, g, playerId))
                const nonFoes = pool.filter(({ g }) => !isEnemy(state, g, playerId))
                const pick = (nonFoes.length > 0 ? nonFoes : foesOfMine)
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 洛书版扩展（九）
            if (skillId === 'chenlin_bifa') {
                const foes = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)
                if (foes.length > 0) payload.targetIndex = foes[0].i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'shenlusu_tamo') {
                payload.action = 'decline'
                break
            }
            if (skillId === 'shenlusu_zhimeng') {
                // 智盟：优先平分手牌最多的敌人，平手时也取手牌最多者
                const ownHand = state.generals[targetIndex]?.hand.length ?? 0
                const richest = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && g.hand.length > ownHand)
                    .sort((a, b) => {
                        const ea = isEnemy(state, a.g, playerId) ? 1 : 0
                        const eb = isEnemy(state, b.g, playerId) ? 1 : 0
                        return eb - ea || b.g.hand.length - a.g.hand.length
                    })[0]
                if (richest) payload.targetIndex = richest.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'xizhicai_xianfu') {
                const allies = candidates.filter((i) => state.generals[i]?.alive
                    && !isEnemy(state, state.generals[i], playerId) && i !== targetIndex)
                const pickAlly = allies[0] ?? candidates[0]
                if (pickAlly !== undefined) payload.targetIndex = pickAlly
                else payload.action = 'decline'
                break
            }
            if (skillId === 'caochun_shanjia_slash') {
                const foes = candidates.filter((i) => state.generals[i]?.alive
                    && isEnemy(state, state.generals[i], playerId))
                if (foes.length > 0) payload.targetIndex = foes[0]
                else payload.action = 'decline'
                break
            }
            if (skillId === 'caiwenji_sp_chenqing') {
                const allies = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)
                if (allies.length > 0) payload.targetIndex = allies[0].i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'baoxin_yimou_give') {
                const allies = candidates.filter((i) => state.generals[i]?.alive
                    && !isEnemy(state, state.generals[i], playerId))
                if (allies.length > 0) payload.targetIndex = allies[0]
                else payload.action = 'decline'
                break
            }
            if (skillId === 'xizhicai_chouce_red') {
                const pickRed = candidates.includes(targetIndex) ? targetIndex : candidates[0]
                if (pickRed !== undefined) payload.targetIndex = pickRed
                break
            }
            if (skillId === 'xizhicai_chouce_black') {
                const foes = candidates.filter((i) => state.generals[i]?.alive
                    && isEnemy(state, state.generals[i], playerId))
                if (foes.length > 0) payload.targetIndex = foes[0]
                else payload.action = 'decline'
                break
            }
            if (skillId === 'caiwenji_sp_moshi_use') {
                const foes = candidates.filter((i) => state.generals[i]?.alive
                    && isEnemy(state, state.generals[i], playerId))
                if (foes.length > 0) payload.targetIndex = foes[0]
                else payload.action = 'decline'
                break
            }
            if (skillId === 'guanqiujian_zhengrong') {
                const enemies = candidates
                    .filter((idx) => {
                        const g = state.generals[idx]
                        return g?.alive && isEnemy(state, g, playerId)
                    })
                    .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)
                // 征荣的候选是「手牌数不小于你的目标角色」，常常只剩队友或已无敌人；
                // 此时既不该拿队友的牌，也不能发空包——引擎会回「请选择一名目标角色」，
                // 只能靠兜底改发放弃（brawl 150 局里 5 次）。这里显式放弃。
                if (enemies.length > 0) payload.targetIndex = enemies[0]
                else payload.action = 'decline'
                break
            }
            if (skillId === 'guanqiujian_qingce') {
                const enemies = candidates
                    .filter((idx) => {
                        const g = state.generals[idx]
                        return g?.alive && isEnemy(state, g, playerId)
                    })
                if (enemies.length > 0) payload.targetIndex = enemies[0]
                break
            }
            // 洛书版扩展（七）
            if (skillId === 'hanhaosihuan_shenduan') {
                const foes = candidates
                    .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
                    .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)
                if (foes.length > 0) payload.targetIndex = foes[0]
                break
            }
            if (skillId === 'kanze_kuanshi') {
                const friend = candidates
                    .filter(idx => { const g = state.generals[idx]; return g?.alive && !isEnemy(state, g, playerId) })
                    .sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
                if (friend !== undefined) payload.targetIndex = friend
                break
            }
            if (skillId === 'caocao_jie_qingzheng') {
                const foes = candidates
                    .filter(idx => { const g = state.generals[idx]; return g?.alive && isEnemy(state, g, playerId) })
                    .sort((a, b) => state.generals[b].hand.length - state.generals[a].hand.length)[0]
                // 只有队友可选时宁可不发动，避免弃掉己方手牌（空负载会让这一步无法推进）
                if (foes !== undefined) payload.targetIndex = foes
                else payload.action = 'decline'
                break
            }
            if (skillId === 'kanze_xiashu') {
                const foe = candidates.find(idx => isEnemy(state, state.generals[idx], playerId))
                if (foe !== undefined) payload.targetIndex = foe
                else if (candidates.length > 0) payload.targetIndex = candidates[0]
                break
            }
            if (skillId === 'caoren_lizhan') {
                payload.targetIndices = candidates.filter(idx => {
                    const g = state.generals[idx]
                    return g?.alive && g.hp < g.maxHp
                })
                break
            }
            if (skillId === 'lusu_haoshi') {
                // 好施：候选都是手牌最少者，优先交给队友
                const ally = candidates
                    .filter(idx => state.generals[idx] && !isEnemy(state, state.generals[idx], playerId))[0]
                const pickIdx = ally ?? candidates[0]
                if (pickIdx !== undefined) payload.targetIndex = pickIdx
                break
            }
            if (skillId === 'xunyu_jieming') {
                // 节命：让自己或手牌最少的队友补牌；摸X再弃至X，牌少的收益最大
                const owner = state.generals[targetIndex]
                const best = candidates
                    .filter(idx => {
                        const g = state.generals[idx]
                        return g?.alive && (idx === targetIndex || !isEnemy(state, g, playerId))
                    })
                    .sort((a, b) => state.generals[a].hand.length - state.generals[b].hand.length)[0]
                if (best !== undefined) payload.targetIndex = best
                else if (owner && candidates.length > 0) payload.targetIndex = candidates[0]
                break
            }
            if (skillId === 'quancong_yaoming') {
                const owner = state.generals[targetIndex]
                if (!owner) break
                let best = -1
                let bestScore = -1e9
                for (const idx of candidates) {
                    const g = state.generals[idx]
                    if (!g?.alive) continue
                    const enemy = isEnemy(state, g, playerId)
                    const diff = g.hand.length - owner.hand.length
                    const score = diff > 0 ? (enemy ? 30 + diff : -20)
                        : diff < 0 ? (enemy ? -10 : 20 - g.hand.length)
                            : (enemy ? 15 : 5)
                    if (score > bestScore) {
                        bestScore = score
                        best = idx
                    }
                }
                if (best >= 0) payload.targetIndex = best
                break
            }
            if (skillId === 'liubei_jie_rende_slash') {
                const foes = candidates
                    .map((idx) => ({ idx, g: state.generals[idx] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)
                const pick = foes[0]?.idx ?? candidates[0]
                if (pick !== undefined) payload.targetIndex = pick
                break
            }
            if (skillId === 'jushou_jie_jianying_target') {
                const foes = candidates
                    .map((idx) => ({ idx, g: state.generals[idx] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)
                const pick = foes[0]?.idx ?? candidates[0]
                if (pick !== undefined) payload.targetIndex = pick
                break
            }
            if (skillId === 'zhugejin_jing_hongyuan') {
                payload.targetIndices = hongyuanPicks(state, playerId, candidates, false)
                break
            }
            if (skillId === 'zhugejin_hongyuan') {
                payload.targetIndices = hongyuanPicks(state, playerId, candidates, true)
                break
            }
            if (skillId === 'guyong_bingyi' || skillId === 'guyong_jie_bingyi') {
                const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                const friends = candidates.filter((idx) => {
                    const g = state.generals[idx]
                    return g?.alive && !isEnemy(state, g, playerId)
                })
                payload.targetIndices = friends.slice(0, max)
                break
            }
            if (skillId === 'yufan_zhiyan' || skillId === 'yufan_jie_zhiyan') {
                const friends = candidates
                    .map((idx) => state.generals[idx])
                    .filter((g) => g?.alive && !isEnemy(state, g, playerId))
                const pick = friends.sort((a, b) => (a.hp - a.maxHp) - (b.hp - b.maxHp))[0]
                if (pick) payload.targetIndex = state.generals.indexOf(pick)
                break
            }
            if (skillId === 'liushan_fangquan') {
                // 放权：把额外回合交给最适合爆发/最缺牌的队友
                const friend = candidates
                    .map((idx) => state.generals[idx])
                    .filter((g) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => (b.hand.length - b.hp) - (a.hand.length - a.hp))[0]
                if (friend) payload.targetIndex = state.generals.indexOf(friend)
                break
            }
            if (skillId === 'sunchen_shi_lulian') {
                // 戮连：优先烧血最少的敌人，没有敌人时只能打自己人
                const foe = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                payload.targetIndex = foe ? foe.i : candidates[0]
                break
            }
            if (skillId === 'zhongyao_zuoding') {
                // 佐定是“令其中一名目标摸一张”：引擎只在候选非空时才发这条询问，
                // 所以 candidates[0] 一定合法。没有队友可选时若留空 payload，
                // 引擎会判“请选择一名合法角色”，整条询问连同摸牌一起作废。
                const ally = candidates.find((idx) => state.generals[idx] && !isEnemy(state, state.generals[idx], playerId))
                const zdPick = ally ?? candidates[0]
                if (zdPick !== undefined) payload.targetIndex = zdPick
                else payload.action = 'decline'
                break
            }
            if (skillId === 'sunjian_wulie') {
                // 烈是挡下一次伤害的护符，只值得给自己人；没有队友就不浪费限定技
                const wlMax = Math.max(1, (ctx.maxTargets as number) ?? 1)
                const mates = candidates.filter((idx) => {
                    const g = state.generals[idx]
                    return g?.alive && !isEnemy(state, g, playerId)
                })
                payload.targetIndices = mates.slice(0, wlMax)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'luji_yili') {
                // 遗礼的“橘”可以给任意其他角色：没有友方时退到第一个候选，
                // 留空 payload 会撞「请选择一名合法角色」再被兜底强制跳过。
                const ally = candidates.find((idx) => state.generals[idx] && !isEnemy(state, state.generals[idx], playerId))
                const yiliPick = ally ?? candidates[0]
                if (yiliPick !== undefined) payload.targetIndex = yiliPick
                else payload.action = 'decline'
                break
            }
            if (skillId === 'haozhao_zhengu') {
                const richest = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                if (richest) payload.targetIndex = richest.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'xiahoushi_yanyu_end') {
                const ally = candidates.find((idx) => state.generals[idx] && !isEnemy(state, state.generals[idx], playerId))
                const target = ally !== undefined ? ally : candidates[0]
                if (target !== undefined) payload.targetIndex = target
                break
            }
            if (skillId === 'gongsunyuan_huaiyi') {
                const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                const self = state.generals[targetIndex]
                // 获得多于一张要失去 1 点体力，换牌净收益为负，始终只取一张
                const want = 1
                const richest = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId)
                        && (g.hand.length > 0 || equippedCards(g).length > 0))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)
                payload.targetIndices = richest.slice(0, want).map((e) => e.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'shanzhangliao_tuwei_target') {
                // 突围：攻击范围内的敌人都拿一张；队友不拿（未受伤会还牌）
                const twFoes = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId)
                        && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
                    .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                        - (a.g.hand.length + equippedCards(a.g).length))
                payload.targetIndices = twFoes.map((e) => e.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'handang_jiefan') {
                const enemy = candidates.find((idx) => state.generals[idx] && isEnemy(state, state.generals[idx], playerId))
                const target = enemy !== undefined ? enemy : candidates[0]
                if (target !== undefined) payload.targetIndex = target
                else payload.action = 'decline'
                break
            }
            if (skillId === 'caifuren_xianzhou_damage') {
                const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                const victims = candidates
                    .filter((idx) => state.generals[idx] && isEnemy(state, state.generals[idx], playerId))
                payload.targetIndices = victims.slice(0, max)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'cenhun_jishe_end') {
                // 极奢：横置敌人。已横置者不在候选里，全场都横置完时
                // 留空 payload / 发 decline 都会撞「请选择至少一名角色」，
                // 再被兜底强制跳过；这里显式放弃可正常生效。
                const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                const unchained = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId) && !g.chained)
                payload.targetIndices = unchained.slice(0, max).map((e) => e.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'fazheng_xuanhuo_drawer') {
                const enemy = candidates.find((idx) => state.generals[idx] && isEnemy(state, state.generals[idx], playerId))
                if (enemy !== undefined) payload.targetIndex = enemy
                break
            }
            if (skillId === 'fazheng_xuanhuo_target') {
                if (candidates[0] !== undefined) payload.targetIndex = candidates[0]
                break
            }
            // 洛书版扩展（四）：新增武将选目标
            if (skillId === 'zhuhuan_pingkou') {
                const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                const victims = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)
                payload.targetIndices = victims.slice(0, max).map((e) => e.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'sunxiu_xingxue') {
                const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                const friends = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))
                payload.targetIndices = friends.slice(0, max).map((e) => e.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'liru_juece') {
                const victim = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                if (victim) payload.targetIndex = victim.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'zhugezhan_zuilun_hp') {
                const victim = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                const target = victim?.i ?? candidates[0]
                if (target !== undefined) payload.targetIndex = target
                break
            }
            if (skillId === 'lisu_xianzhu') {
                // 献珠：锁定技，优先给自己（避免被强制视为出【杀】）
                const selfIdx = candidates.find((i) => i === targetIndex)
                if (selfIdx !== undefined) payload.targetIndex = selfIdx
                else if (candidates[0] !== undefined) payload.targetIndex = candidates[0]
                break
            }
            if (skillId === 'lisu_xianzhu_slash') {
                const victim = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                if (victim) payload.targetIndex = victim.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'zhangxiu_congjian') {
                const ally = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                const pick = ally ?? candidates.map((i) => ({ i }))[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // ══ 洛书版扩展（五）：新增武将选目标 ══
            if (skillId === 'zhangsong_qiangshi') {
                // 强识：优先观看敌方手牌最多者
                const victim = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                    .sort((a, b) => (Number(isEnemy(state, b.g, playerId)) - Number(isEnemy(state, a.g, playerId)))
                        || b.g.hand.length - a.g.hand.length)[0]
                if (victim) payload.targetIndex = victim.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'fuhuanghou_xuanqiu') {
                // 求援：优先把敌方角色拖成额外目标。
                // 排除超出使用者攻击范围的人：选了也只会被判“距离太远”，结算会反复回到这一步。
                const xqUserIdx = ctx.xuanqiuUserIndex as number | undefined
                const xqUser = xqUserIdx === undefined ? undefined : state.generals[xqUserIdx]
                const victim = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId)
                        && (!xqUser || getAttackRange(xqUser, g, state.generals).inRange))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                if (victim) payload.targetIndex = victim.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'caorui_huituo') {
                // 恢拓：判定给自己或伤最重的队友（红色回复体力）
                const ally = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
                const htIdx = ally?.i ?? (candidates.includes(targetIndex) ? targetIndex : candidates[0])
                if (htIdx !== undefined) payload.targetIndex = htIdx
                else payload.action = 'decline'
                break
            }
            if (skillId === 'liufeng_xiansi') {
                // 陷嗣：取至多两名敌方角色的各一张牌
                const max = Math.max(1, (ctx.maxPicks as number) ?? 2)
                const victims = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)
                payload.targetIndices = victims.slice(0, max).map((v) => v.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'zhanghe_qiaobian_draw') {
                // 巧变（跳过摸牌阶段）：获得至多两名敌方角色的各一张手牌
                const max = Math.max(1, (ctx.maxPicks as number) ?? 2)
                const victims = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId) && g.hand.length > 0)
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)
                payload.targetIndices = victims.slice(0, max).map((v) => v.i)
                if (payload.targetIndices.length === 0) payload.action = 'decline'
                break
            }
            if (skillId === 'zhanghe_qiaobian_move') {
                // 巧变（跳过出牌阶段）：先选敌方装备牌最多的来源
                const src = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => equippedCards(b.g).length - equippedCards(a.g).length)[0]
                if (src) payload.targetIndex = src.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'zhanghe_qiaobian_move_to') {
                // 巧变：装备牌给自己或队友
                const dest = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => Number(b.i === targetIndex) - Number(a.i === targetIndex))[0]
                if (dest) payload.targetIndex = dest.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'cuiyan_zundi_move_dst') {
                // 尊嫡：移动来的装备留在自己装备区（自己可能在候选里，否则给最近的队友）
                const dest = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => Number(b.i === targetIndex) - Number(a.i === targetIndex))[0]
                if (dest) payload.targetIndex = dest.i
                else payload.action = 'decline'
                break
            }
            // 调度（吕范）：来源优先敌方装备多的角色；接收方交给手牌最少的队友
            if (skillId === 'lvfan_diaodu') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                if (ctx.diaoduStage === 'recipient') {
                    const dest = pool
                        .filter(({ g }) => !isEnemy(state, g, playerId))
                        .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                    const pickDest = dest ?? pool[0]
                    if (pickDest) payload.targetIndex = pickDest.i
                    else payload.action = 'decline'
                } else {
                    const byEquip = [...pool].sort((a, b) => equippedCards(b.g).length - equippedCards(a.g).length)
                    const enemySrc = byEquip.filter(({ g }) => isEnemy(state, g, playerId))[0]
                    const pickSrc = enemySrc ?? byEquip[0]
                    if (pickSrc) payload.targetIndex = pickSrc.i
                    else payload.action = 'decline'
                }
                break
            }
            // 弼政（孙邵）：给手牌最少的队友补牌
            if (skillId === 'sunshao_bizheng') {
                const dest = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                    .sort((a, b) => Number(isEnemy(state, a.g, playerId)) - Number(isEnemy(state, b.g, playerId))
                        || a.g.hand.length - b.g.hand.length)[0]
                if (dest) payload.targetIndex = dest.i
                else payload.action = 'decline'
                break
            }
            // 佚典（孙邵）：增益锦囊加给队友，其余加给敌人
            if (skillId === 'sunshao_yidian') {
                const yidianName = String(ctx.yidianCardName ?? '')
                const yidianGood = yidianName === BasicCardName.PEACH
                    || yidianName === TrickCardName.PEACH_GARDEN
                    || yidianName === TrickCardName.DRAW_TWO
                    || yidianName === TrickCardName.HARVEST
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const pickYidian = yidianGood
                    ? (pool.filter(({ g }) => !isEnemy(state, g, playerId))
                        .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                        ?? pool[0])
                    : (pool.filter(({ g }) => isEnemy(state, g, playerId))
                        .sort((a, b) => a.g.hp - b.g.hp)[0]
                        ?? pool[0])
                if (pickYidian) payload.targetIndex = pickYidian.i
                else payload.action = 'decline'
                break
            }
            // 澜疆（吾彦）：伤害挑最脆的敌人；补牌给手牌最少的队友
            if (skillId === 'wuyan_lanjiang_damage') {
                const foe = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                if (foe) payload.targetIndex = foe.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'wuyan_lanjiang_draw') {
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g?.alive)
                const ally = pool
                    .filter(({ g }) => !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                const pickDraw = ally ?? pool[0]
                if (pickDraw) payload.targetIndex = pickDraw.i
                else payload.action = 'decline'
                break
            }
            // 怀远（羊祜）/ 卫戍①：都是己方受益，给手牌最少的自己人
            if (skillId === 'yanghu_huaiyuan_target' || skillId === 'yanghu_huaiyuan_die'
                || skillId === 'yanghu_weishu_draw') {
                const allies = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)
                if (allies.length > 0) payload.targetIndex = allies[0].i
                // 卫戍是锁定技，不给自己人也要给一个合法目标
                else if (skillId === 'yanghu_weishu_draw') payload.targetIndex = candidates[0]
                else payload.action = 'decline'
                break
            }
            // 卫戍②：拆敌方区域里牌最多的角色
            if (skillId === 'yanghu_weishu_discard') {
                const foe = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length + b.g.judgeZone.length)
                        - (a.g.hand.length + equippedCards(a.g).length + a.g.judgeZone.length))[0]
                if (foe) payload.targetIndex = foe.i
                else payload.action = 'decline'
                break
            }
            // 死谏①：标记手牌最多的敌人
            if (skillId === 'tianfeng_shi_sijian_target') {
                const foe = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                if (foe) payload.targetIndex = foe.i
                else payload.action = 'decline'
                break
            }
            // 明访①（谋蒋干）：把“受伤+1”标记挂到手牌最多的敌人身上
            if (skillId === 'jianggan_mou_mingfang_choose') {
                const foe = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId) && g.hand.length > 0)
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                if (foe) payload.targetIndex = foe.i
                else payload.action = 'decline'
                break
            }
            // 明访②（谋蒋干）：手里有足够大的拼点牌才找人拼，挑手牌最少的敌人
            if (skillId === 'jianggan_mou_mingfang_target' || skillId === 'jianggan_mou_mingfang_end') {
                const selfG = state.generals[targetIndex]
                const maxVal = (selfG?.hand ?? []).reduce((m, c) => Math.max(m, c.value), 0)
                const foe = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (foe && maxVal >= 7) payload.targetIndex = foe.i
                else payload.action = 'decline'
                break
            }
            // 盗书（蒋干）：优先选已亮出目标花色手牌的敌人，否则手牌最多的敌人
            if (skillId === 'jianggan_daoshu_target') {
                const wantSuit = String(ctx.daoshuSuit ?? '')
                const foes = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                const hit = foes.find(({ g }) => g.hand.some((c) => String(c.suit) === wantSuit
                    && (g.revealedCardIds ?? []).includes(c.id)))
                const pickFoe = hit
                    ?? foes.sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                if (pickFoe) payload.targetIndex = pickFoe.i
                else payload.action = 'decline'
                break
            }
            // 同协（赵俨）：只给己方发“协”，优先手里有【杀】的队友（跟杀收益更高）
            if (skillId === 'zhaoyan_tongxie_targets') {
                const allies = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.filter(isSlash).length - a.g.hand.filter(isSlash).length)
                if (allies.length > 0) payload.targetIndices = allies.slice(0, 2).map((x) => x.i)
                else payload.action = 'decline'
                break
            }
            // 秉纪（赵俨-竞）：【桃】给最残的队友，【杀】打最脆的敌人
            if (skillId === 'zhaoyan_jing_bingji_target') {
                const asPeach = ctx.bingjiAs === 'peach'
                const pool = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive)
                    .sort((a, b) => a.g.hp - b.g.hp)
                const pickBj = asPeach
                    ? pool.filter(({ g }) => !isEnemy(state, g, playerId))[0]
                    : pool.filter(({ g }) => isEnemy(state, g, playerId))[0]
                if (pickBj) payload.targetIndex = pickBj.i
                else payload.action = 'decline'
                break
            }
            // 嚣翻（彭羕）·借刀：优先让队友持刀（砍敌人），没有队友再挑敌人
            if (skillId === 'pengyang_xiaofan_holder') {
                const holders = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive)
                const allyHolder = holders.find(({ g }) => !isEnemy(state, g, playerId))
                const pickHolder = allyHolder ?? holders[0]
                if (pickHolder) payload.targetIndex = pickHolder.i
                else payload.action = 'decline'
                break
            }
            // 嚣翻（彭羕）：按看到的牌类型选目标
            if (skillId === 'pengyang_xiaofan_target') {
                const picked = state.deck.find((c) => c.id === ctx.xiaofanPickedId)
                const holderIdx = ctx.xiaofanHolderIndex as number | undefined
                const foes = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ i, g }) => !!g?.alive && isEnemy(state, g, playerId) && i !== holderIdx)
                if (ctx.multi === true && picked?.name === TrickCardName.IRON_CHAIN) {
                    const max = Math.max(1, (ctx.maxPicks as number) ?? 1)
                    const unchained = foes.filter(({ g }) => !g.chained)
                    const picks = (unchained.length > 0 ? unchained : foes).slice(0, max)
                    if (picks.length > 0) payload.targetIndices = picks.map((x) => x.i)
                    else payload.action = 'decline'
                    break
                }
                const richest = picked && (picked.name === TrickCardName.DISMANTLE || picked.name === TrickCardName.STEAL)
                const pickXf = richest
                    ? foes.sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
                    : foes.sort((a, b) => a.g.hp - b.g.hp)[0]
                if (pickXf) payload.targetIndex = pickXf.i
                else payload.action = 'decline'
                break
            }
            if (skillId === 'xizheng_wenkan_targets') {
                // 文灿：挑两名体力值不同的敌人
                const foes = candidates
                    .map((i) => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length)
                const picks: number[] = []
                const hps = new Set<number>()
                for (const { i, g } of foes) {
                    if (picks.length >= 2) break
                    if (hps.has(g.hp)) continue
                    hps.add(g.hp)
                    picks.push(i)
                }
                if (picks.length > 0) payload.targetIndices = picks
                else payload.action = 'decline'
                break
            }
            const enemies = candidates.filter((idx) => isEnemy(state, state.generals[idx], playerId))
            const pick = (enemies.length > 0 ? enemies : candidates)[0]
            if (pick !== undefined) payload.targetIndex = pick
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_GIVE_CARDS: {
            const self = state.generals[targetIndex]
            const need = Math.max(1, (ctx.count as number) ?? 0)
            // 逆固（孙綝）：手牌紧张时不交，让对手伤害+1
            if ((ctx.skillId as string) === 'sunchen_shi_nigu_give' && (self?.hand.length ?? 0) <= 2) {
                payload.action = 'decline'
                break
            }
            if (self && self.hand.length > 0) {
                payload.cardIds = lowestValueCards(self.hand, Math.min(need, self.hand.length))
            }
            break
        }
        case ResponseType.LANDLORD_REWARD: {
            const rewardSelf = state.generals[targetIndex]
            if (rewardSelf) {
                // 残血回体力更赚，否则摸两张
                payload.action = rewardSelf.hp < rewardSelf.maxHp ? 'recover' : 'draw'
            }
            break
        }
        case ResponseType.SKILL_PICK_CARD: {
            const self = state.generals[targetIndex]
            const skillId_pick = (ctx.skillId as string) ?? ''
            if (!self) break
            const candidates = (ctx.candidateCardIds as string[]) ?? []
            const pool = candidates.length > 0
                ? self.hand.filter((c) => candidates.includes(c.id))
                : self.hand
            const pickCount = (ctx.count as number) ?? 1
            // 离叛反噬：只对敌方许攸出【决斗】，队友发动的离叛不去挑衅
            if (skillId_pick === 'xuyou_cheng_lipan_backfire') {
                const xy = state.generals[(ctx.lipanXuyouIndex as number) ?? -1]
                if (!xy?.alive || !isEnemy(state, xy, playerId)) {
                    payload.action = 'decline'
                    break
                }
                const own = [...self.hand, ...equippedCards(self)]
                    .filter((c) => candidates.length === 0 || candidates.includes(c.id))
                    .sort((a, b) => keepValue(a) - keepValue(b))
                if (own.length > 0) payload.cardIds = [own[0].id]
                else payload.action = 'decline'
                break
            }
            // 尊嫡 / 巧变：移动场上一张牌，优先搬走价值最高的装备（判定区牌兜底）
            if (skillId_pick === 'cuiyan_zundi_move_card' || skillId_pick === 'zhanghe_qiaobian_move_card') {
                const moveSrc = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
                if (!moveSrc) break
                const movable = [
                    ...Object.values(moveSrc.equip).filter((c): c is Card => !!c),
                    ...moveSrc.judgeZone,
                ].filter((c) => candidates.includes(c.id))
                const bestMove = movable
                    .sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
                if (bestMove) payload.cardIds = [bestMove.id]
                break
            }
            if (skillId_pick === 'jiangwan_jing_shengxi') {
                const victim = state.generals[(ctx.shengxiTargetIndex as number) ?? -1]
                if (!victim) break
                const victimCards = [
                    ...victim.hand,
                    ...Object.values(victim.equip).filter((c): c is Card => !!c),
                ].filter(c => candidates.includes(c.id))
                payload.cardIds = lowestValueCards(victimCards, Math.max(1, pickCount))
                break
            }
            if (skillId_pick === 'qiaozhou_zhiming_top') {
                // 知命：把最没用的手牌置于牌堆顶
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'qiaozhou_xingbu_discard') {
                // 星卜：弃置最没用的手牌
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'pindian_pick') {
                // 拼点：点数决定胜负，手牌价值决定代价，按“点数×6 − 保留价值×0.8”取期望最高者
                const pindianBest = [...pool].sort((a, b) =>
                    (b.value * 6 - keepValue(b) * 0.8) - (a.value * 6 - keepValue(a) * 0.8))[0]
                if (pindianBest) payload.cardIds = [pindianBest.id]
                else payload.action = 'decline'
                break
            }
            // 雅俊②（崔琰）：从手牌里挑点数期望最高的一张拼点
            if (ctx.mode === 'pindian' && state.pindian?.skillId === 'cuiyan_yajun') {
                const yjPick = [...pool].sort((a, b) =>
                    (b.value * 6 - keepValue(b) * 0.8) - (a.value * 6 - keepValue(a) * 0.8))[0]
                if (yjPick) payload.cardIds = [yjPick.id]
                else payload.action = 'decline'
                break
            }
            // 峻攻（高览）：弃置 X 张牌，优先废牌（手牌与装备区都算）
            if (skillId_pick === 'gaolan_jungong_discard') {
                const jgCost = Math.max(1, (ctx.jungongCost as number) ?? 1)
                const jgAll = [...self.hand, ...equippedCards(self)]
                    .filter((c) => candidates.length === 0 || candidates.includes(c.id))
                    .sort((a, b) => keepValue(a) - keepValue(b))
                payload.cardIds = jgAll.slice(0, Math.min(jgCost, jgAll.length)).map((c) => c.id)
                if (payload.cardIds.length < jgCost) payload.action = 'decline'
                break
            }
            if (skillId_pick === 'xunchen_zu_sankuang_give') {
                // 三恇：只有下限是强制的，交出保留价值最低的牌
                const skCount = Math.max(0, Number(ctx.minCount ?? 0))
                payload.cardIds = lowestValueCards(pool, Math.min(skCount, pool.length))
                if (payload.cardIds.length === 0) payload.action = 'decline'
                break
            }
            if (skillId_pick === 'doudizhu_feiyang') {
                // 飞扬：弃两张最没用的手牌。手牌在确认之后可能已被前面的结算
                // 用掉，凑不满两张时只能放弃——给不足张数的负载会被引擎整条拒绝。
                if (pool.length < 2) {
                    payload.action = 'decline'
                    break
                }
                payload.cardIds = lowestValueCards(pool, 2)
                break
            }
            if (skillId_pick === 'machao_jie_tieqi_keep') {
                // 铁骑：同花色牌都已由 candidateCardIds 过滤，弃价值最低的一张保住出闪机会
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'lusu_haoshi_give') {
                // 好施：须交出固定张数的牌，挑最没用的给
                payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
                break
            }
            if (skillId_pick === 'pangtong_sp_guolun') {
                // 过论：出点数最小的牌，交换前点数小的一方摸一张
                const glPick = [...pool].sort((a, b) => a.value - b.value)[0]
                if (glPick) payload.cardIds = [glPick.id]
                else payload.action = 'decline'
                break
            }
            if (skillId_pick === 'feiyi_yanru_discard') {
                // 晏如：只需弃到下限，挑最没用的
                const yanruMin = Math.max(1, (ctx.yanruMin as number) ?? 1)
                payload.cardIds = lowestValueCards(pool, Math.min(pool.length, yanruMin))
                break
            }
            if (skillId_pick === 'wujing_heji') {
                // 合击：使用一张【杀】或【决斗】，挑价值最低的那张
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'zhanghe_sp_zhouxuan') {
                // 周旋：手牌充足且回合外还能打出（闪/杀/桃/酒/无懈）时，置 3-5 张换后续摸牌；
                // 优先把回合外用不出去的牌置上，保住防御牌
                const outdoorUseful = (c: Card) => isDodge(c) || isSlash(c) || isPeach(c)
                    || c.name === 'wine' || c.name === 'negate'
                const spare = pool.filter((c) => !outdoorUseful(c))
                const useful = pool.filter((c) => outdoorUseful(c))
                const wantCount = pool.length >= 5 && useful.length >= 2
                    ? Math.min(5, Math.max(3, pool.length - useful.length))
                    : Math.max(1, Math.min(2, pool.length))
                const picked = lowestValueCards(spare, Math.min(wantCount, spare.length))
                if (picked.length < wantCount) {
                    picked.push(...lowestValueCards(useful, wantCount - picked.length))
                }
                payload.cardIds = picked.slice(0, Math.min(pickCount > 0 ? pickCount : 5, picked.length))
                break
            }
            if (skillId_pick === 'wenyang_quedi_discard') {
                // 却敌：弃最没用的一张基本牌换伤害+1
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'xunyu_jieming') {
                // 节命：手牌弃置至 X 张，挑最没用的弃
                payload.cardIds = lowestValueCards(pool, Math.min(pickCount, pool.length))
                break
            }
            if (skillId_pick === 'guanqiujian_hongju') {
                // 鸿举：用最没用的手牌换“荣”，觉醒优先
                payload.cardIds = lowestValueCards(pool, Math.min(pickCount, pool.length))
                break
            }
            if (skillId_pick === 'guanqiujian_qingce') {
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'fazheng_xuanhuo_gain') {
                // 眩惑：同阵营明牌，直接取其中价值最高的牌
                payload.cardIds = [...pool]
                    .sort((a, b) => keepValue(b) - keepValue(a))
                    .slice(0, Math.max(1, pickCount))
                    .map((c) => c.id)
                break
            }
            if (skillId_pick === 'bulianshi_anxu_give') {
                // 安恤：展示获得的牌交给手牌较少者——给队友留好牌，给对手丢废牌
                const receiver = state.generals[(ctx.anxuReceiverIndex as number) ?? -1]
                const sorted = [...pool].sort((a, b) => keepValue(a) - keepValue(b))
                const chosen = receiver && !isEnemy(state, receiver, playerId)
                    ? sorted[sorted.length - 1]
                    : sorted[0]
                if (chosen) payload.cardIds = [chosen.id]
                else payload.action = 'decline'
                break
            }
            if (skillId_pick === 'sundeng_kuangbi') {
                payload.cardIds = lowestValueCards(pool, Math.min(3, Math.max(1, pickCount)))
                break
            }
            if (skillId_pick === 'chengpu_chunlao') {
                const slashes = pool.filter((c) => isSlash(c))
                if (slashes.length > 0) payload.cardIds = lowestValueCards(slashes, Math.min(2, slashes.length))
                break
            }
            if (skillId_pick === 'caoxiu_jie_qingxi') {
                payload.cardIds = lowestValueCards(pool, Math.max(1, pickCount))
                break
            }
            // 洛书版扩展（四）：新增武将选牌
            if (skillId_pick === 'liru_fencheng_discard') {
                // 焚城：弃最少但要满足下限
                const need = Math.max(1, (ctx.fenchengNeed as number) ?? 1)
                payload.cardIds = lowestValueCards(pool, Math.min(pool.length, need))
                break
            }
            if (skillId_pick === 'sunxiu_xingxue') {
                // 兴学：把最没用的手牌置于牌堆顶
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'zhangxiu_congjian_give') {
                const giveIds = lowestValueCards(pool, 1)
                payload.cardIds = giveIds
                break
            }
            if (skillId_pick === 'liru_mieji_give') {
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'liru_mieji_extra') {
                payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
                break
            }
            if (skillId_pick === 'liru_mieji' || skillId_pick === 'sunxiu_yanzhu'
                || skillId_pick === 'xujing_shijian' || skillId_pick === 'xujing_yuxu_penalty') {
                payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
                break
            }
            // ══ 洛书版扩展（五）：新增武将选牌 ══
            if (skillId_pick === 'zhangsong_xiantu_give') {
                // 献图：按数交出等量牌（优先废牌）
                payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
                break
            }
            if (skillId_pick === 'zhuran_danshou_cost') {
                // 胆守可用装备凑数：手牌不足时必须把候选里的装备一并计入，
                // 否则引擎按 exactCount 要求满额，AI 给不够张数会被整条拒绝
                const dsAll = [...self.hand, ...equippedCards(self)]
                const dsPool = candidates.length > 0
                    ? dsAll.filter((c) => candidates.includes(c.id))
                    : dsAll
                payload.cardIds = [...dsPool]
                    .sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, Math.max(1, pickCount))
                    .map((c) => c.id)
                break
            }
            if (skillId_pick === 'caozhang_jiangchi_recast') {
                // 将驰：重铸最没用的牌
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'zhonghui_quanji') {
                // 权计：把最没用的手牌置于钟会的武将牌上
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'fuhuanghou_xuanqiu_give') {
                // 求援：交出一张同类别不同名的牌（挑最便宜的）
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            if (skillId_pick === 'caochong_renxin') {
                // 仁心：优先弃置手牌里的装备牌，其次装备区最不值钱的那张
                const rxHandEquip = pool.filter((c) => c.category === CardCategory.EQUIPMENT)
                if (rxHandEquip.length > 0) {
                    payload.cardIds = lowestValueCards(rxHandEquip, 1)
                    break
                }
                const rxEquipped = [...equippedCards(self)].sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (rxEquipped) payload.cardIds = [rxEquipped.id]
                break
            }
            if (skillId_pick === 'mizhu_ziyuan') {
                // 资援：找出一组点数之和恰为 13 的牌（保留大牌，优先丢小点）
                const zySorted = [...pool].sort((a, b) => a.value - b.value)
                const zyTargetSum = 13
                let bestPick: Card[] = []
                let bestScore = Number.POSITIVE_INFINITY
                const walk = (start: number, sum: number, acc: Card[]) => {
                    if (sum === zyTargetSum) {
                        const score = acc.reduce((s, c) => s + keepValue(c), 0)
                        if (score < bestScore) {
                            bestScore = score
                            bestPick = [...acc]
                        }
                        return
                    }
                    for (let i = start; i < zySorted.length; i++) {
                        if (sum + zySorted[i].value > zyTargetSum) break
                        acc.push(zySorted[i])
                        walk(i + 1, sum + zySorted[i].value, acc)
                        acc.pop()
                    }
                }
                walk(0, 0, [])
                if (bestPick.length > 0) payload.cardIds = bestPick.map((c) => c.id)
                else payload.action = 'decline'
                break
            }
            if (skillId_pick === 'yufan_zongxuan' || skillId_pick === 'yufan_jie_zongxuan') {
                // 纵玄：置回牌堆顶的牌随后由自己摸到，优先放回价值最高的
                const zxCards = state.discard.filter((c) => candidates.includes(c.id))
                payload.cardIds = [...zxCards]
                    .sort((a, b) => keepValue(b) - keepValue(a))
                    .map((c) => c.id)
                if (payload.cardIds.length === 0) payload.action = 'decline'
                break
            }
            if (skillId_pick === 'wangguang_zu_lilun_pick') {
                // 离论：候选已排除本回合重铸过的牌名，挑同名两张里总价值最低的
                const byName = new Map<string, Card[]>()
                for (const card of pool) {
                    const key = String(card.name)
                    const arr = byName.get(key) ?? []
                    if (!arr.includes(card)) arr.push(card)
                    byName.set(key, arr)
                }
                const pair = [...byName.values()]
                    .filter((arr) => arr.length >= 2)
                    .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))[0]
                if (pair) payload.cardIds = pair.slice(0, 2).map((c) => c.id)
                else payload.action = 'decline'
                break
            }
            // 调度（吕范）：从目标装备区挑价值最高的一张
            if (skillId_pick === 'lvfan_diaodu') {
                const src = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
                const equips = src
                    ? Object.values(src.equip)
                        .filter((c): c is Card => !!c && candidates.includes(c.id))
                    : []
                const best = [...equips].sort((a, b) => keepValue(b) - keepValue(a))[0]
                if (best) payload.cardIds = [best.id]
                else payload.action = 'decline'
                break
            }
            // 驭衡（神孙权）：每种花色各弃一张最没用的牌，尽量多换技能
            if (skillId_pick === 'sunquan_shen_yuheng') {
                const bySuit = new Map<CardSuit, Card>()
                for (const card of pool) {
                    const prev = bySuit.get(card.suit)
                    if (!prev || keepValue(card) < keepValue(prev)) bySuit.set(card.suit, card)
                }
                const picks = [...bySuit.values()].map((card) => card.id)
                if (picks.length > 0) payload.cardIds = picks
                else payload.action = 'decline'
                break
            }
            // 玄注（陆凯）：把手牌里最没用的置为“玄注”
            if (skillId_pick === 'lukai_xuanzhu_place') {
                payload.cardIds = lowestValueCards(pool, 1)
                break
            }
            // 文灿（郤正）：弃置时要两张花色不同，挑最没用的两种花色
            if (skillId_pick === 'xizheng_wenkan_discard') {
                const all = [...self.hand, ...equippedCards(self)]
                    .filter((c) => candidates.length === 0 || candidates.includes(c.id))
                    .sort((a, b) => keepValue(a) - keepValue(b))
                const picks: Card[] = []
                for (const card of all) {
                    if (picks.length >= 2) break
                    if (picks.length === 0) {
                        picks.push(card)
                        continue
                    }
                    if (card.suit !== picks[0].suit) picks.push(card)
                }
                if (picks.length === 2) payload.cardIds = picks.map((c) => c.id)
                else payload.action = 'decline'
                break
            }
            // 弼政（孙邵）：弃两张最没用的牌（手牌、装备都算）
            if (skillId_pick === 'sunshao_bizheng_discard') {
                const ownCards = [...self.hand, ...equippedCards(self)]
                    .filter(c => candidates.length === 0 || candidates.includes(c.id))
                    .sort((a, b) => keepValue(a) - keepValue(b))
                const need = Math.min(Math.max(1, pickCount), ownCards.length)
                payload.cardIds = ownCards.slice(0, need).map(c => c.id)
                if (payload.cardIds.length < need) payload.action = 'decline'
                break
            }
            // 三陈（杜预）：弃三张；优先类别各异的废牌，触发摸牌并把本阶段次数上限+1
            if (skillId_pick === 'duyu_sanchen_discard') {
                const need = Math.min(3, pool.length)
                const byCat = new Map<CardCategory, Card>()
                for (const card of pool) {
                    const prev = byCat.get(card.category)
                    if (!prev || keepValue(card) < keepValue(prev)) byCat.set(card.category, card)
                }
                const picks = [...byCat.values()]
                    .sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, need)
                if (picks.length < need) {
                    const rest = pool
                        .filter((c) => !picks.includes(c))
                        .sort((a, b) => keepValue(a) - keepValue(b))
                    picks.push(...rest.slice(0, need - picks.length))
                }
                payload.cardIds = picks.map((c) => c.id)
                break
            }
            // 贤膺（秦朗）：本轮不能重复弃牌数，挑最小的未用张数并丢最没用的牌
            if (skillId_pick === 'qinlang_xianying_discard') {
                const used = (ctx.xianyingDiscardCounts as number[] | undefined) ?? []
                let take = 0
                for (let n = 0; n <= self.hand.length; n++) {
                    if (!used.includes(n)) { take = n; break }
                    take = n
                }
                payload.cardIds = lowestValueCards(pool, Math.min(take, pool.length))
                break
            }
            // 抚宁（赵俨-竞）：须弃满 X 张，优先丢手牌和装备里最没用的
            if (skillId_pick === 'zhaoyan_jing_funing_discard') {
                const need = Math.max(1, (ctx.funingDiscardCount as number) ?? 1)
                const all = [...self.hand, ...equippedCards(self)]
                const picks = [...all].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, need)
                if (picks.length >= need) payload.cardIds = picks.map((c) => c.id)
                else payload.action = 'decline'
                break
            }
            const ids = lowestValueCards(pool, 1)
            if (ids.length > 0) {
                payload.cardIds = ids
            } else {
                // 候选牌在询问入队与响应之间可能已被用掉（骁果的候选是基本牌快照，
                // 换过牌就空了）。装备区不在候选里时不能拿来凑数，引擎只会回「该牌不可选」，
                // 自对弈 800 局里这一类占 34 次。交不出牌就放弃。
                const equip = equippedCards(self)
                    .find((c) => candidates.length === 0 || candidates.includes(c.id))
                if (equip) payload.cardIds = [equip.id]
                else payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_JINQU_DISCARD: {
            const count = Math.max(0, (ctx.discardCount as number) ?? 0)
            const hand = state.generals[targetIndex]?.hand ?? []
            if (count > 0 && hand.length >= count) payload.cardIds = lowestValueCards(hand, count)
            break
        }
        case ResponseType.SKILL_DUFENG_CHOICE: {
            // 独锋：体力充裕时失去体力，否则废除最不重要的装备栏
            const self = state.generals[targetIndex]
            const slots = (ctx.candidateSlots as EquipSlot[]) ?? []
            if (self && self.hp > 2) {
                payload.action = 'loseHp'
            } else if (slots.length > 0) {
                payload.action = 'abolish'
                payload.slot = slots[slots.length - 1]
            } else {
                payload.action = 'loseHp'
            }
            break
        }
        case ResponseType.SKILL_ZHONGYONG_GIVE: {
            // 界周仓：整批交出，交给手牌最少的队友
            if (ctx.zhongyongAll) {
                const allSelf = state.generals[targetIndex]
                const allRecipient = myGenerals(state, playerId)
                    .filter(({ g }) => g.alive && g !== allSelf)
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                payload.action = allRecipient ? 'confirm' : 'decline'
                if (allRecipient) payload.targetIndex = allRecipient.index
                break
            }
            // 忠勇：把牌交给手牌最少的队友，优先给红色牌（可触发追杀）
            const self = state.generals[targetIndex]
            const recipient = myGenerals(state, playerId)
                .filter(({ g }) => g.alive && g !== self)
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            if (!recipient) {
                payload.action = 'decline'
                break
            }
            // 可交出的牌是发动时记下的那几张，可能已经不在了（被用掉/被拆）。
            // 之前两个分支都不成立时仍默认发 give_dodge，引擎只会回「没有可交出的牌」。
            const attackCard = ctx.attackCardId
                ? state.discard.find(c => c.id === ctx.attackCardId)
                : undefined
            const dodgeCardId = (ctx.dodgeCardIds as string[] | undefined)?.[0]
            const dodgeCard = dodgeCardId ? state.discard.find(c => c.id === dodgeCardId) : undefined
            if (dodgeCard && isRedCard(dodgeCard)) {
                payload.action = 'give_dodge'
                payload.targetIndex = recipient.index
            } else if (attackCard) {
                payload.action = 'give_slash'
                payload.targetIndex = recipient.index
            } else if (dodgeCard) {
                payload.action = 'give_dodge'
                payload.targetIndex = recipient.index
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_ZHONGYONG_SLASH: {
            // 忠勇：有杀且攻击范围内有敌人时出杀
            const self = state.generals[targetIndex]
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const slash = self?.hand.find(c => isSlash(c))
            const target = candidates.find(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))
            if (slash && target !== undefined) {
                payload.action = 'slash'
                payload.cardId = slash.id
                payload.targetIndex = target
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_GUANXING_ARRANGE: {
            const cards: Card[] = ctx.guanxingCards ?? []
            if (ctx.mode === 'xunxun') {
                // 恂恂：必须恰好两张置顶，牌堆不足时才减少
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const xunTop = ranked.slice(0, Math.min(2, ranked.length))
                payload.topCardIds = xunTop.map((c) => c.id)
                payload.bottomCardIds = cards.filter((c) => !xunTop.includes(c)).map((c) => c.id)
                break
            }
            if (ctx.mode === 'zuilun') {
                // 罪论：左栏为获得的牌（数量必须为 X），右栏为放回牌堆顶的牌
                const gainLimit = Math.min((ctx.zuilunGainCount as number) ?? 0, cards.length)
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const gained = ranked.slice(0, gainLimit).map((c) => c.id)
                payload.topCardIds = gained
                payload.bottomCardIds = cards.filter((c) => !gained.includes(c.id)).map((c) => c.id)
                break
            }
            if (ctx.mode === 'chengxiang') {
                // 称象：左栏为获得的牌（点数之和≤13，刚好 13 下次多亮一张），右栏进弃牌堆
                const sumLimit = (ctx.chengxiangSumLimit as number) ?? 13
                let bestIds: string[] = []
                let bestScore = -1
                const total = cards.length
                for (let mask = 0; mask < (1 << total); mask++) {
                    const picked = cards.filter((_, i) => (mask & (1 << i)) !== 0)
                    const sum = picked.reduce((s, c) => s + c.value, 0)
                    if (sum > sumLimit) continue
                    const score = picked.reduce((s, c) => s + keepValue(c), 0)
                        + (sum === sumLimit ? 400 : 0)
                    if (score > bestScore) {
                        bestScore = score
                        bestIds = picked.map((c) => c.id)
                    }
                }
                payload.topCardIds = bestIds
                payload.bottomCardIds = cards.filter((c) => !bestIds.includes(c.id)).map((c) => c.id)
                break
            }
            const plan = planGuanxing({
                state,
                selfIndex: targetIndex,
                cards,
                score: (c) => keepValue(c),
                drawScore: (c) => guanxingDrawValue(state, targetIndex, c),
                endPhase: !!ctx.guanxingEndPhase,
            })
            payload.topCardIds = plan.top.map((c) => c.id)
            payload.bottomCardIds = plan.bottom.map((c) => c.id)
            break
        }
        case ResponseType.SKILL_TUXI_CHOOSE: {
            // 该 pending 会多次询问，必须排除已选过的角色；无新目标时传空数组结束选择
            const max = ctx.remainingPicks ?? 2
            const picked: number[] = ctx.pickedIndices ?? []
            payload.targetIndices = aliveEnemies(state, playerId)
                .filter(({ g, index }) => g.hand.length > 0 && index !== targetIndex && !picked.includes(index))
                .slice(0, max)
                .map(({ index }) => index)
            break
        }
        case ResponseType.SKILL_FANKUI_PICK: {
            const source = state.generals[ctx.sourceGeneralIndex ?? -1]
            if (ctx.liyu) {
                // 利驭：优先拿非装备牌（避免触发决斗），没有则拿价值最高的装备
                const safe = [
                    ...(source?.hand ?? []),
                    ...(source?.judgeZone ?? []),
                ].filter((c) => c.category !== CardCategory.EQUIPMENT)
                    .sort((a, b) => keepValue(b) - keepValue(a))[0]
                const equipCard = source
                    ? Object.values(source.equip).filter((c): c is Card => !!c)
                        .sort((a, b) => keepValue(b) - keepValue(a))[0]
                    : undefined
                if (safe) payload.cardId = safe.id
                else if (equipCard) payload.cardId = equipCard.id
            } else if (source && source.hand.length > 0) {
                payload.cardId = '__random_hand__'
            } else {
                const equipCard = source ? Object.values(source.equip).find((c) => !!c) : undefined
                if (equipCard) payload.cardId = equipCard.id
            }
            break
        }
        case ResponseType.SKILL_SHANGYI_PICK: {
            const victim = state.generals[ctx.shangyiTargetIndex as number]
            const best = victim && victim.hand.length > 0
                ? [...victim.hand].sort((a, b) => keepValue(b) - keepValue(a))[0]
                : undefined
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_QICE_PICK: {
            // 奇策：默认视为【决斗】，目标已在发动时选定
            payload.action = 'duel'
            break
        }
        case ResponseType.SKILL_FANJIAN_SUIT:
            payload.suit = [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.SPADE, CardSuit.CLUB][randomInt(4)]
            break
        case ResponseType.SKILL_YIJI_DISTRIBUTE: {
            const cards: string[] = ctx.yijiCardIds ?? []
            const myFaction = state.players[playerId]?.faction
            const useNeedGift = experimentOn(myFaction, 'gift_need_model', true)
            const receiver = useNeedGift
                ? pickYijiReceiverByNeed(state, targetIndex, myFaction, cards)
                : pickYijiReceiver(state.generals, targetIndex, myFaction)
            if (cards.length > 0 && receiver >= 0) {
                if (useNeedGift) noteExperiment('gift_need_model')
                payload.targetIndex = receiver
                payload.cardIds = cards
            }
            break
        }
        case ResponseType.SKILL_YINGHUN_CHOOSE: {
            // 英魂：给己方（非自己）一张牌多的队友用模式A（摸X弃1），否则放弃
            const self = state.generals[targetIndex]
            const ally = myGenerals(state, playerId)
                .filter(({ g }) => g.alive && g !== self)
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
            const lostHp = (ctx.lostHp as number) ?? 0
            if (ally && lostHp >= 1) {
                payload.action = 'modeA'
                payload.targetIndex = ally.index
            } else {
                payload.action = 'skip'
            }
            break
        }
        case ResponseType.SKILL_YINGHUN_DISCARD: {
            const g = state.generals[targetIndex]
            const need = ctx.discardCount ?? 0
            const hand = g?.hand ?? []
            const cardIds = lowestValueCards(hand, Math.min(need, hand.length))
            payload.cardIds = cardIds
            let remain = need - cardIds.length
            const equipSlots: string[] = []
            for (const slot of EQUIP_SLOTS) {
                if (remain <= 0) break
                if (g?.equip[slot]) {
                    equipSlots.push(slot)
                    remain--
                }
            }
            if (equipSlots.length > 0) payload.equipSlots = equipSlots
            break
        }
        case ResponseType.SKILL_TIAOXIN_RESPONSE:
        case ResponseType.BORROW_SWORD_RESPONSE: {
            // 同协跟杀：目标是队友时不跟
            if (ctx.skillId === 'zhaoyan_tongxie_slash') {
                const txVictim = state.generals[(ctx.killTargetIndex as number) ?? -1]
                if (txVictim && !isEnemy(state, txVictim, playerId)) break
            }
            const cardId = pickSlash(state, targetIndex)
            if (cardId) payload.cardId = cardId
            else if (ctx.tiaoxinCanSlash !== false
                && knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
                && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
                payload.action = 'xiaofan'
            }
            break
        }
        case ResponseType.SKILL_LUANWU_RESPONSE: {
            const cardId = pickSlash(state, targetIndex)
            if (cardId) payload.cardId = cardId
            else if (knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
                && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
                payload.action = 'xiaofan'
            }
            break
        }
        case ResponseType.SKILL_LUANWU_PICK_TARGET:
        case ResponseType.SKILL_LUANWU_EXTRA_SLASH:
        case ResponseType.SKILL_LIULI_REDIRECT: {
            // 优先把杀/伤害导向敌方，其次低血、少牌
            const candidates: number[] = ctx.candidateIndices ?? []
            const scored = candidates
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => !!g?.alive)
                .sort((a, b) => {
                    const enemyA = isEnemy(state, a.g, playerId) ? 0 : 1
                    const enemyB = isEnemy(state, b.g, playerId) ? 0 : 1
                    return enemyA - enemyB || a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index
                })
            if (scored.length > 0) payload.targetIndex = scored[0].index
            break
        }
        case ResponseType.SKILL_TIANXIANG_CHOOSE: {
            // 洛书版天香：优先把伤害/失血转给敌方
            const luoshuCtx = pendingCtx(pending)
            if (luoshuCtx?.variant === 'luoshu') {
                const enemyPick = rankEnemies(state, playerId).filter(({ index }) => index !== targetIndex)[0]
                if (enemyPick) {
                    payload.targetIndex = enemyPick.index
                    break
                }
            }
            const target = otherAliveIndex(state, targetIndex, playerId)
            if (target !== undefined) payload.targetIndex = target
            break
        }
        case ResponseType.SKILL_SHENSU_TARGET: {
            const target = otherAliveIndex(state, targetIndex, playerId)
            if (target !== undefined) payload.targetIndex = target
            break
        }
        case ResponseType.SKILL_TIANXIANG_LUOSHU_OPTION: {
            // 天香（洛书版）：目标是敌方走伤害选项，否则让其失去体力换回弃牌
            const chosen = state.generals[ctx.chosenIndex as number]
            payload.action = chosen && isEnemy(state, chosen, playerId) ? 'damage' : 'lose'
            break
        }
        case ResponseType.SKILL_KUANGGU_CHOICE: {
            const self = state.generals[targetIndex]
            payload.action = self && self.hp < self.maxHp ? 'heal' : 'draw'
            break
        }
        case ResponseType.SKILL_QIMOU_HP: {
            const maxLoss = ctx.maxHpLoss as number
            const self = state.generals[targetIndex]
            const want = self && self.hp >= 3 ? Math.min(2, maxLoss) : 1
            payload.amount = Math.max(1, want)
            break
        }
        case ResponseType.SKILL_SHENSU_EQUIP: {
            const g = state.generals[targetIndex]
            const handEquip = firstHandEquipCard(g)
            const slot = firstFilledSlot(g)
            if (handEquip) payload.cardId = handEquip
            else if (slot) payload.action = slot
            break
        }
        case ResponseType.TRICK_TARGET_CARD_PICK: {
            // 选备（杨艳）：从目标区域内挑价值最高的牌
            if (ctx.trickType === 'xuanbei') {
                const xbVictim = state.generals[(ctx.targetIndex as number | undefined) ?? -1]
                if (xbVictim) {
                    const slot = stealSlotOf(state, playerId, xbVictim)
                    if (slot) payload.action = slot
                    else if (xbVictim.hand.length > 0) payload.action = 'hand'
                    else if (xbVictim.judgeZone.length > 0) {
                        payload.action = 'judge'
                        payload.cardId = xbVictim.judgeZone[0].id
                    }
                }
                break
            }
            const victim = state.generals[ctx.targetIndex ?? -1]
            if (victim) {
                const isAllyVictim = !isEnemy(state, victim, playerId)
                const delayed = victim.judgeZone.filter(isDelayedTrickInJudgeZone)
                // 队友：先处理判定区的乐/兵粮（拆掉、顺走都是在帮他）
                if (isAllyVictim) {
                    if (delayed.length > 0) {
                        payload.action = 'judge'
                        payload.cardId = delayed[0].id
                        break
                    }
                    // 队友丢牌要付代价，只有能触发枭姬/连营这类技能时才拿走装备
                    if (lossBenefit(victim) > 0) {
                        const slot = stealableEquipSlots(victim)[0]
                        if (slot) {
                            payload.action = slot
                            break
                        }
                    }
                    // 兜底：必须给出一个合法选择，否则响应会被判无效
                    payload.action = 'hand'
                    break
                }
                // 敌方：判定区的乐/兵粮通常是己方放的，不应主动拆掉；无其他牌时才处理。
                // 装备位只取技能取消不了的那些：奇才②（界黄月英）会取消对手拆其防具，
                // 选它会被引擎判为无效，整张锦囊白费（自对弈 300 局命中 12 次）。
                // 牌位按价值挑最高的：八卦阵比 1 点攻击范围的武器更值得拆。
                const slots = stealableEquipSlots(victim)
                const slot = stealSlotOf(state, playerId, victim)
                const hasOtherCards = victim.hand.length > 0 || slots.length > 0
                if (!hasOtherCards && delayed.length > 0) {
                    payload.action = 'judge'
                    payload.cardId = delayed[0].id
                } else if (slot) {
                    payload.action = slot
                } else if (victim.hand.length > 0) {
                    // 只能拿手牌（敌方手牌本就是随机，交给服务端处理）
                    payload.action = 'hand'
                } else if (delayed.length > 0) {
                    // 只有被技能保护的防具：退而处理判定区，避免给出非法选择
                    payload.action = 'judge'
                    payload.cardId = delayed[0].id
                }
            }
            break
        }
        case ResponseType.EQUIP_ICE_SWORD_PICK: {
            const victim = state.generals[ctx.iceTargetIndex ?? -1]
            if (victim) {
                // 先拆关键装备，再拆手牌；奇才②保护的防具不可选
                const slot = stealSlotOf(state, playerId, victim)
                if (slot) payload.action = slot
                else if (victim.hand.length > 0) payload.action = 'hand'
            }
            break
        }
        case ResponseType.FIRE_ATTACK_SHOW: {
            const hand = state.generals[targetIndex]?.hand ?? []
            if (ctx.stage === 'show') {
                // 被火攻：展示最没用的手牌
                const showCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (showCard) payload.cardId = showCard.id
                break
            }
            // 自己发动火攻：弃同花色牌造成1点火焰伤害
            const victim = ctx.victimIndex !== undefined ? state.generals[ctx.victimIndex] : undefined
            const shownSuit = ctx.shownCard?.suit
            if (!victim?.alive) break
            const sameSuit = [...hand]
                .filter((c) => c.suit === shownSuit)
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (!sameSuit) break
            // 弃桃/闪去换1点伤害并不划算，除非能直接斩杀
            if (keepValue(sameSuit) <= 70 || victim.hp <= 1) payload.cardId = sameSuit.id
            break
        }
        case ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE: {
            // 雌雄双股剑：有手牌就弃一张最没用的，否则让攻击者摸牌
            const hand = state.generals[targetIndex]?.hand ?? []
            if (hand.length > 0) {
                payload.action = 'discard'
                payload.cardId = lowestValueCards(hand, 1)[0]
            } else {
                payload.action = 'draw'
            }
            break
        }
        case ResponseType.EQUIP_KYLIN_BOW_CHOICE: {
            // 麒麟弓：优先弃对方的 -1 马（影响其进攻），其次 +1 马；加强版可弃任意装备
            const victim = state.generals[ctx.targetIndex ?? -1]
            if (ctx.anyEquip) {
                if (victim?.equip.weapon) payload.action = 'weapon'
                else if (victim?.equip.armor) payload.action = 'armor'
                else if (victim?.equip.minus_horse) payload.action = 'minus_horse'
                else if (victim?.equip.plus_horse) payload.action = 'plus_horse'
                break
            }
            if (victim?.equip.minus_horse) payload.action = 'minus'
            else if (victim?.equip.plus_horse) payload.action = 'plus'
            break
        }
        case ResponseType.HARVEST_PICK: {
            // 五谷丰登：按自身需求取牌，并照顾下家队友/敌人的需求
            const best = pickHarvestCard(state, targetIndex)
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_LEIJI_TARGET: {
            // 雷击（张角）：优先敌方主帅/低血；无合适敌方且自己已受伤时可选自己
            const zhangjiao = state.generals[targetIndex]
            const candidates: number[] = Array.isArray(ctx.candidateIndices) ? ctx.candidateIndices : []
            const enemy = rankEnemies(state, playerId)
                .find(({ index }) => candidates.length === 0 || candidates.includes(index))
            if (enemy) {
                payload.targetIndex = enemy.index
                break
            }
            if (zhangjiao?.alive && zhangjiao.hp < zhangjiao.maxHp) {
                payload.targetIndex = targetIndex
                break
            }
            payload.action = 'decline'
            break
        }
        case ResponseType.JUDGE_INTERVENE: {
            // 鬼才 / 缓释 / 鬼道：只在改判对己方有利时出手
            const judging = state.generals[ctx.judgingGeneralIndex ?? -1]
            const asker = state.generals[targetIndex]
            if (!judging || !asker) break
            const judgeType = ctx.judgeType as string | undefined
            const leijiTarget = judgeType === 'leiji'
                ? state.generals[(typeof ctx.leijiTargetIndex === 'number' ? ctx.leijiTargetIndex : ctx.judgingGeneralIndex) ?? -1]
                : undefined
            // 延时锦囊可能有多张，优先用结算上下文里正在判的那张
            const delayedName = (ctx.delayedTrickName as string | undefined)
                ?? judging.judgeZone.find(isDelayedTrickInJudgeZone)?.name
            /** 判到这个花色（点数）是否就对己方有利 */
            const wantSuit = (suit: CardSuit, value?: number): boolean => {
                if (!judgeType) {
                    // 延时锦囊判定：乐不思蜀判♥解除、兵粮寸断判♣解除、闪电只有♠2~9 中雷
                    if (delayedName === TrickCardName.SUPPLY_SHORTAGE) return suit === CardSuit.CLUB
                    if (delayedName === TrickCardName.LIGHTNING) {
                        return !(suit === CardSuit.SPADE && (value ?? 0) >= 2 && (value ?? 0) <= 9)
                    }
                    return suit === CardSuit.HEART
                }
                switch (judgeType) {
                    case 'ganglie':
                        return suit !== CardSuit.HEART
                    case 'tieqi':
                    case 'eight_trigrams':
                        return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
                    case 'luoshen':
                        return suit === CardSuit.SPADE || suit === CardSuit.CLUB
                    case 'leiji': {
                        // 黑色：张角对判定目标造成1点雷电伤害（并回复1点体力）
                        if (!leijiTarget) return false
                        const isBlackSuit = suit === CardSuit.SPADE || suit === CardSuit.CLUB
                        return isEnemy(state, leijiTarget, playerId) ? isBlackSuit : !isBlackSuit
                    }
                    default:
                        return false
                }
            }

            traceMeta.judgeType = judgeType ?? null
            traceMeta.delayed = delayedName ?? null
            traceMeta.critical = !judgeType && (!!delayedName || judging.hp <= 1)
            // 判定牌已经对己方有利就不再改判，免得白赔一张牌（QSanguosha 的 needRetrial）
            const currentJudge = ctx.judgeCard as Card | undefined
            if (currentJudge && wantSuit(currentJudge.suit, currentJudge.value)) {
                traceCandidates.push({ key: `${pending.type}:decline`, score: 85, note: '判定已有利' })
                break
            }

            const huanshiOwner = typeof ctx.huanshiOwnerIndex === 'number'
                ? state.generals[ctx.huanshiOwnerIndex] : undefined
            const isHuanshi = !!huanshiOwner?.alive
            const isJingGuicai = knowsSkill(asker, 'simayi_jing_guicai')
            const isGuicai = knowsSkill(asker, 'simayi_guicai') || isJingGuicai
            const isGuidao = knowsSkill(asker, 'zhangjiao_guidao') || knowsSkill(asker, 'zhangjiao_jie_guidao')
            // AI 策略：鬼才 / 缓释不为敌方改判；鬼道可改任意角色的判定。
            // 按“发问者”所在阵营判断，而不是 AI 自己的阵营——本地对战时两者可能不同。
            if (!isGuidao && judging.faction !== asker.faction) {
                traceCandidates.push({ key: `${pending.type}:decline`, score: 80, note: '不改敌方判定' })
                break
            }
            // 明哲：回合外失去红牌会补摸一张，红牌改判的实际代价更低
            const ownerHasMingzhe = isHuanshi && !!huanshiOwner
                && (knowsSkill(huanshiOwner, 'zhugejin_mingzhe') || knowsSkill(huanshiOwner, 'zhugejin_jing_mingzhe'))
            const cardCost = (card: Card): number =>
                keepValue(card) - (ownerHasMingzhe && state.activeGeneralIndex !== ctx.huanshiOwnerIndex
                    && isRedCard(card) && !isPeach(card) ? 10 : 0)

            // 延时锦囊、或判定角色濒死时，值得付出的牌更贵一档（但仍不动【桃】）
            const critical = !judgeType && (!!delayedName || judging.hp <= 1)
            const maxKeep = critical ? 90 : 80
            if (isHuanshi || isGuicai) {
                const equipCards = (g: typeof asker) => Object.values(g.equip)
                    .filter((c): c is Card => !!c)
                const pool: Card[] = isHuanshi
                    ? [...huanshiOwner!.hand, ...equipCards(huanshiOwner!)]
                    : isJingGuicai
                        ? [...asker.hand, ...equipCards(asker)]
                        : [...asker.hand]
                const substitute = pool
                    .filter((c) => wantSuit(c.suit, c.value) && cardCost(c) <= maxKeep)
                    .sort((a, b) => cardCost(a) - cardCost(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
                break
            }
            if (isGuidao) {
                // 鬼道：只能打出黑色牌（手牌或装备区）
                const substitute = [...asker.hand, ...equippedCards(asker)]
                    .filter((c) => isBlackCard(c) && keepValue(c) <= maxKeep && wantSuit(c.suit, c.value))
                    .sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
            }
            break
        }
        default:
            break
    }

    const dc = beginDecision(state, playerId, 'respond', {
        my_hp: state.generals[targetIndex]?.hp ?? 0,
    })
    const rolloutKey = maybeRolloutCardResponse(
        state, playerId, pending.type, targetIndex, payload)
    if (rolloutKey) traceChosenKey = rolloutKey
    // 响应阶段的补丁层：把「这一步可以怎么响应」摊成候选，交给 veto/guard/priority 处理。
    // 只覆盖有明确备选的场景；其余 pending 的 payload 由上面各分支自行决定。
    applyRespondPatches(dc, pending.type, payload, state, targetIndex)
    const respondKey = respondKeyOf(pending.type, payload)
    endDecision(dc, 'respond', respondKey, [], {
        pendingType: pending.type,
        action: payload.action ?? null,
        hasCard: typeof payload.cardId === 'string',
    })
    if (traceCandidates.length > 0) {
        lastRespondTrace = {
            pendingType: pending.type,
            targetIndex,
            chosen: traceChosenKey ?? respondKey,
            candidates: traceCandidates,
            meta: traceMeta,
        }
    }
    return finishRespond(state, playerId, payload)
}

/**
 * 响应决策的规则标签。除 cardId/skillId/action 外，还有只带排列或目标数组的 pending
 * （观星/恂恂/称象的 topCardIds、突袭的 targetIndices 等）：这些同样是“执行了技能”，
 * 不能落进 decline，否则筛选与 A/B 统计会把真实技能使用算成放弃。
 */
function respondKeyOf(pendingType: string, payload: Record<string, unknown>): string {
    if (typeof payload.cardId === 'string') return `${pendingType}:card`
    if (typeof payload.skillId === 'string') return `${pendingType}:skill:${payload.skillId}`
    if (typeof payload.action === 'string') return `${pendingType}:${payload.action}`
    const ranks = payload.topCardIds as unknown
    if (Array.isArray(ranks) && ranks.length > 0) return `${pendingType}:arrange`
    const multi = payload.targetIndices as unknown
    if (Array.isArray(multi) && multi.length > 0) return `${pendingType}:targets`
    if (payload.targetIndex !== undefined) return `${pendingType}:target`
    const picked = payload.cardIds as unknown
    if (Array.isArray(picked) && picked.length > 0) return `${pendingType}:card`
    return `${pendingType}:decline`
}

/**
 * 响应阶段的补丁接入点。
 *
 * 只有「规则 AI 已经选定一个动作，还允许改掉」的场景才暴露成候选：
 * 出闪 / 用杀响应 / 救人。每个场景给出当前选择与放弃两个候选，
 * 补丁可以否决或改分。
 *
 * 没有响应的补丁时原样返回，payload 一字不动 —— 这是等价性要求：
 * 不带补丁跑出来的对局必须与扩展前逐局一致。
 */
function applyRespondPatches(
    dc: ReturnType<typeof beginDecision>,
    pendingType: string,
    payload: Record<string, unknown>,
    state: GameState,
    targetIndex: number,
): void {
    if (!dc) return
    if (!hasHookRules(dc, 'respond')) return
    const current = respondKeyOf(pendingType, payload)
    const declineKey = `${pendingType}:decline`
    const choices: Choice[] = [
        { ruleId: current, score: 60 },
        { ruleId: declineKey, score: 50 },
    ]
    const g = state.generals[targetIndex]
    const patched = applyChoicePatches(dc, 'respond', choices)
    const best = pickBestChoice(patched)
    if (!best || best.ruleId === current) return
    // 补丁把结论改成放弃：清掉当前动作
    if (best.ruleId === declineKey) {
        for (const key of ['cardId', 'skillId', 'action', 'topCardIds', 'targetIndices', 'targetIndex', 'cardIds']) {
            delete payload[key]
        }
        if (g && (pendingType === ResponseType.DODGE || pendingType === ResponseType.AOE_DODGE
            || pendingType === ResponseType.PEACH_SAVE_ASK)) {
            payload.action = 'decline'
        }
        return
    }
    // 补丁把结论改成另一个具名动作（例如放弃 → 出闪），只处理能直接映射到 cardId 的情形
    if (current.endsWith(':decline') && !best.ruleId.endsWith(':decline')) {
        const cardId = best.ruleId.endsWith(':card')
            ? pickDodge(state, targetIndex) ?? g?.hand[0]?.id
            : undefined
        if (cardId) {
            delete payload.action
            payload.cardId = cardId
        }
    }
}

/**
 * 拆/顺/寒冰剑该拿走哪个牌位。
 *
 * 旧行为固定取「武器→防具→坐骑」里第一个存在的牌位；开实验后改按保留价值挑最高的一张。
 * 两套实现都保持在这里，A/B 期间才能让同一个种子只在一方改变决策。
 */
function stealSlotOf(
    state: GameState,
    playerId: string,
    victim: GeneralView,
): EquipSlot | undefined {
    const legacy = stealableEquipSlots(victim)[0]
    if (!experimentOn(state.players[playerId]?.faction, 'steal_slot_by_value')) return legacy
    const byValue = bestStealSlot(victim, keepValue)
    if (byValue !== legacy) noteExperiment('steal_slot_by_value')
    return byValue
}

function finishRespond(state: GameState, playerId: string, payload: Record<string, unknown>): boolean {
    const pending = state.pendingResponseQueue[0]
    const before = stateDigest(state)
    let result = handleRespond(state, playerId, payload)
    if (result && 'error' in result) {
        const ctx = pending?.context as Record<string, unknown> | undefined
        console.warn('[local-ai] 首个负载被拒绝，改发放弃', {
            type: pending?.type,
            skillId: ctx?.skillId,
            count: ctx?.count,
            error: result.error,
            payload,
        })
        result = handleRespond(state, playerId, { action: 'decline' })
        if (result && 'error' in result) {
            console.warn('[local-ai] 放弃也被拒绝，强制跳过以避免卡死', { type: pending?.type, error: result.error })
            if (state.pendingResponseQueue[0] === pending) state.pendingResponseQueue.shift()
            return true
        }
    }
    // 兜底：响应未推进任何状态（引擎侧异常分支）时强制跳过该 pending，避免单机卡死
    if (pending && state.pendingResponseQueue[0] === pending && stateDigest(state) === before) {
        console.warn('[local-ai] 响应未推进状态，强制跳过以避免卡死', { type: pending.type })
        state.pendingResponseQueue.shift()
    }
    return true
}

/** 状态摘要：用于判断一次响应是否真的推进了对局（不参与决策，仅兜底） */
function stateDigest(state: GameState): string {
    const pending = state.pendingResponseQueue[0]
    return [
        state.turnPhase,
        state.activeGeneralIndex,
        state.pendingResponseQueue.length,
        pending ? `${pending.type}:${pending.targetGeneralIndex}` : '-',
        state.deck.length,
        state.discard.length,
        state.log.length,
        state.generals
            .map((g) => `${g.hp}/${g.hand.length}/${g.alive ? 1 : 0}/${equippedCards(g).length}/${g.judgeZone.length}`)
            .join(','),
    ].join('|')
}

/** 行动单元选择 */
function aiChooseUnitRaw(state: GameState, playerId: string): boolean {
    const rs = state.roundState
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false
    const secondMover = rs.firstMover === Faction.WARM ? Faction.COOL : Faction.WARM

    const flanksAlive = state.generals.some(
        (g) => g.faction === aiFaction && g.seatRole !== SeatRole.COMMANDER && g.alive
    )
    // 自对弈统计：边锋先行动（第 1 大回合先手方只能选主帅）胜率高出约 8%
    if (rs.currentActionStep === 0 && aiFaction === rs.firstMover) {
        const unit = flanksAlive && rs.roundNumber > 1 ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
        return chooseActionUnit(state, playerId, unit, flankOrder(state, aiFaction)) === undefined
    }
    if (rs.currentActionStep === 2 && aiFaction === secondMover) {
        const unit = flanksAlive ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
        return chooseActionUnit(state, playerId, unit, flankOrder(state, aiFaction)) === undefined
    }
    if ((rs.currentActionStep === 4 || rs.currentActionStep === 5) && state.activeGeneralIndex < 0) {
        const expected = rs.currentActionStep === 4 ? rs.firstMover : secondMover
        if (aiFaction !== expected) return false
        // 第一个单元选过边锋后，剩下的是主帅
        const usedFlanks = rs.currentActionStep === 4 ? rs.firstMoverChoice : rs.secondMoverChoice
        const unit = usedFlanks === ActionUnitType.FLANKS ? ActionUnitType.COMMANDER : ActionUnitType.FLANKS
        return chooseActionUnit(state, playerId, unit, flankOrder(state, aiFaction)) === undefined
    }
    return false
}

function aiChooseUnit(state: GameState, playerId: string): boolean {
    const dc = beginDecision(state, playerId, 'unit')
    const progressed = aiChooseUnitRaw(state, playerId)
    if (progressed) {
        endDecision(dc, 'unit', `unit:${state.currentActionUnit ?? 'unknown'}`, [], {
            round: state.roundState?.roundNumber ?? 0,
            actionStep: state.roundState?.currentActionStep ?? 0,
            firstMover: state.roundState?.firstMover ?? null,
        })
    }
    return progressed
}

function flankOrder(state: GameState, faction: Faction): number[] {
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.faction === faction && g.alive && g.seatRole !== SeatRole.COMMANDER)
        .map(({ index }) => index)
}

function distanceTo(state: GameState, from: GeneralView, to: GeneralView): number {
    return getAttackRange(from, to, state.generals).distance
}

function enemyIndices(state: GameState, playerId: string): number[] {
    return state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && isEnemy(state, g, playerId))
        .map(({ index }) => index)
}

/** 结算方向：从施放者出发，让指定一方紧接其后先结算 */
function pickDirection(state: GameState, casterIndex: number, allyFirst: boolean): 'clockwise' | 'counterclockwise' {
    const alive = state.generals.filter((g) => g.alive)
    const caster = state.generals[casterIndex]
    const i = alive.indexOf(caster)
    if (!caster || i < 0 || alive.length < 2) return 'clockwise'
    const nextIsAlly = alive[(i + 1) % alive.length].faction === caster.faction
    return nextIsAlly === allyFirst ? 'clockwise' : 'counterclockwise'
}


/**
 * 牌堆与弃牌堆里还剩多少张牌可摸。
 *
 * 摸牌类动作会先把自身放进弃牌堆再摸牌；两堆都空时 ensureDeck 会把它洗回牌堆
 * 并当场摸回手里 —— 净收益为 0，却仍按“摸到 N 张”估值，AI 于是在同一出牌阶段
 * 里无限重复（seed 3370 的【无中生有】循环了 2.8 万次，一局拖到 60000 步）。
 */
function spareDraws(state: GameState): number {
    return state.deck.length + state.discard.length
}

// ─────────────────────────────────────────────────────────────
// 轻量前瞻：只给“规则分看不出高下”的高影响候选推演几步
// ─────────────────────────────────────────────────────────────

export type PlayAction =
    | { kind: 'card'; cardId: string; targetIndices: number[]; extra?: Record<string, unknown> }
    | { kind: 'skill'; skillId: string; targetIndices?: number[]; cardIds?: string[] }

const ROLLOUT_PLIES = 2
const ROLLOUT_SAMPLES = 6
const ROLLOUT_TIE_WINDOW = 6
const ROLLOUT_MAX_CANDIDATES = 3
/** 价值先验只在规则分接近时改排序；胜率差达到阈值才换人 */
const VALUE_TIE_WINDOW = 6
const VALUE_MAX_CANDIDATES = 3
const VALUE_SWAP_MARGIN = 0.002
/** 推演内部不再继续前瞻，否则候选数按指数增长 */
let rolloutDepth = 0
/** 观测用：最近一段推演实际推进了多少个决策步（不参与决策） */
let rolloutSteps = 0
/** 观测用：最近一段搜索里局面克隆的耗时与次数（不参与决策） */
let rolloutCloneMs = 0
let rolloutCloneCount = 0

/**
 * 局面只由普通对象、数组与原始值组成，手写递归克隆比 structuredClone 快 2–5 倍。
 * 非普通对象（Date/Map 等）交给 structuredClone，保证与原先语义一致。
 */
function clonePlain<T>(value: T): T {
    if (value === null || typeof value !== 'object') return value
    if (Array.isArray(value)) {
        const out = new Array(value.length)
        for (let i = 0; i < value.length; i++) {
            if (i in value) out[i] = clonePlain(value[i])
        }
        return out as unknown as T
    }
    const proto = Object.getPrototypeOf(value)
    if (proto === Object.prototype || proto === null) {
        const out: Record<string, unknown> = {}
        const keys = Object.keys(value)
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i]
            out[key] = clonePlain((value as Record<string, unknown>)[key])
        }
        return out as T
    }
    const fallback = (globalThis as { structuredClone?: <U>(v: U) => U }).structuredClone
    if (!fallback) throw new Error('unsupported clone target')
    return fallback(value)
}

export function cloneGameState(state: GameState): GameState | null {
    try {
        return clonePlain(state)
    } catch {
        return null
    }
}

function localRandom(seed: number): () => number {
    let cursor = seed | 0
    return () => {
        cursor = (cursor + 0x6d2b79f5) | 0
        let t = Math.imul(cursor ^ (cursor >>> 15), 1 | cursor)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

/**
 * 采样未知世界：己方手牌与公开明牌保持不动，把敌方暗牌和牌堆合在一起重洗后重新发牌。
 * 牌池的构成只来自“没见过的牌”这一公开事实，具体归属与牌堆顺序仍是暗的。
 *
 * 开启 belief_determinize 后，发牌权重按该武将的留牌倾向调整：
 * 菜刀将手里的暗牌更可能是杀，卖血将更可能留闪桃。权重只作用于“发到谁手里”，
 * 不改变牌池构成，因此仍然只使用公开信息。
 */
function determinizeUnknown(
    state: GameState,
    perspective: string,
    knownIds: Set<string>[],
    seed: number,
    forceBelief = false,
): void {
    const ownFaction = state.players[perspective]?.faction
    if (!ownFaction) return
    const evidenceEnabled = experimentOn(ownFaction, 'decline_determinize', true)
    const pool: Card[] = [...state.deck]
    const refill: Array<{ index: number; count: number; evidence: DeclineEvidence }> = []
    state.generals.forEach((g, index) => {
        if (!g.alive || g.faction === ownFaction) return
        const handSize = g.hand.length
        const known = knownIds[index] ?? new Set<string>()
        const hidden = g.hand.filter((c) => !known.has(c.id))
        g.hand = g.hand.filter((c) => known.has(c.id))
        pool.push(...hidden)
        refill.push({
            index,
            count: hidden.length,
            evidence: evidenceEnabled
                ? declineEvidenceOf(state, index, handSize)
                : NEUTRAL_DECLINE_EVIDENCE,
        })
    })
    const rand = localRandom(seed)
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        const tmp = pool[i]
        pool[i] = pool[j]
        pool[j] = tmp
    }
    const belief = forceBelief || experimentOn(ownFaction, 'belief_determinize')
    if (belief) {
        for (const { index, count, evidence } of refill) {
            const tendency = handTendencyOf(state.generals[index])
            for (let n = 0; n < count && pool.length > 0; n++) {
                state.generals[index].hand.push(drawByTendency(pool, tendency, evidence, rand))
            }
        }
        state.deck = pool
        return
    }
    if (refill.some(({ evidence }) => hasDeclineEvidence(evidence))) {
        for (const { index, count, evidence } of refill) {
            if (!hasDeclineEvidence(evidence)) {
                state.generals[index].hand.push(...pool.splice(0, count))
                continue
            }
            for (let n = 0; n < count && pool.length > 0; n++) {
                state.generals[index].hand.push(
                    drawByTendency(pool, NEUTRAL_HAND_TENDENCY, evidence, rand))
            }
        }
        state.deck = pool
        return
    }
    let at = 0
    for (const { index, count } of refill) {
        const cards = pool.slice(at, at + count)
        state.generals[index].hand.push(...cards)
        at += cards.length
    }
    state.deck = pool.slice(at)
}

type DeclineEvidence = { slash: number; dodge: number; peach: number }

const NEUTRAL_DECLINE_EVIDENCE: DeclineEvidence = { slash: 1, dodge: 1, peach: 1 }

const NEUTRAL_HAND_TENDENCY: HandTendency = {
    slash: 1, dodge: 1, peach: 1, negate: 1, other: 1,
}

function hasDeclineEvidence(evidence: DeclineEvidence): boolean {
    return evidence.slash < 1 || evidence.dodge < 1 || evidence.peach < 1
}

/**
 * 公开的“没出闪/杀/桃”会折减对应牌的发牌权重。
 * 只在该回合内、且手牌没有变多时有效；与 guessHand 的失效规则保持一致。
 */
function declineEvidenceOf(state: GameState, index: number, handSize: number): DeclineEvidence {
    const round = state.roundState?.roundNumber ?? 0
    const factorOf = (kind: keyof DeclineEvidence): number => {
        const event = declineOf(state, index, kind)
        if (!event || event.round !== round || handSize > event.handSize) return 1
        return Math.max(0.05, 1 - Math.max(0, Math.min(1, event.weight)))
    }
    return { slash: factorOf('slash'), dodge: factorOf('dodge'), peach: factorOf('peach') }
}

function declineKindOf(card: Card): keyof DeclineEvidence | null {
    const name = card.originalName ?? card.name
    if (SLASH_NAMES.includes(name)) return 'slash'
    if (name === BasicCardName.DODGE) return 'dodge'
    if (name === BasicCardName.PEACH) return 'peach'
    return null
}

/** 按留牌倾向与公开响应证据从未知牌池里抽一张；权重只影响归属，不改变牌池构成 */
function drawByTendency(
    pool: Card[],
    tendency: HandTendency,
    evidence: DeclineEvidence,
    rand: () => number,
): Card {
    const weights = pool.map((card) => {
        const weight = tendencyWeightOf(card, tendency)
        const kind = declineKindOf(card)
        return kind ? weight * evidence[kind] : weight
    })
    let total = 0
    for (const weight of weights) total += weight
    let roll = rand() * total
    let at = pool.length - 1
    for (let i = 0; i < pool.length; i++) {
        if (roll < weights[i]) {
            at = i
            break
        }
        roll -= weights[i]
    }
    return pool.splice(at, 1)[0]
}

function tendencyWeightOf(card: Card, tendency: HandTendency): number {
    const name = card.originalName ?? card.name
    if (name === BasicCardName.ATTACK || name === BasicCardName.FIRE_SLASH
        || name === BasicCardName.THUNDER_SLASH) return tendency.slash
    if (name === BasicCardName.DODGE) return tendency.dodge
    if (name === BasicCardName.PEACH) return tendency.peach
    if (name === TrickCardName.NEGATE) return tendency.negate
    return tendency.other
}

function evaluateRollout(state: GameState, faction: Faction): number {
    const over = checkGameOver(state)
    if (over.over) return over.winnerFaction === faction ? 10000 : -10000
    let score = 0
    for (const g of state.generals) {
        const ally = g.faction === faction
        if (!g.alive) {
            score += ally ? -140 : 140
            continue
        }
        const sign = ally ? 1 : -1
        score += sign * g.hp * 12
        score += sign * Math.min(g.hand.length, 8) * 4
        // 只数张数会把「留杀」和「留决斗」视为等价；按保留价值给手牌质量一点权重
        score += sign * g.hand.reduce((sum, card) => sum + keepValue(card), 0) * 0.12
        // 装备按实际牌值计价：八卦/仁王明显比一匹普通坐骑更值得持有
        for (const slot of Object.values(EquipSlot)) {
            const card = g.equip[slot]
            if (card) score += sign * equipCardValue(card) * 0.06
        }
        // 残血角色既是对手的斩杀窗口，也是己方随时会掉人的风险点
        if (g.hp <= 1) score += ally ? -8 : 8
        if (g.seatRole === SeatRole.COMMANDER) {
            score += sign * g.hp * 10
            // 主帅的手牌就是下一轮的保命资源；裸装主帅更脆弱
            score += sign * Math.min(g.hand.length, 8) * 2
            if (!g.equip.armor) score -= sign * 3
        }
        score -= sign * g.judgeZone.filter(isDelayedTrickInJudgeZone).length * 12
    }
    return score
}

/** 用真实 AI 在采样局面上推进若干步；与自对弈主循环保持同样的顺序 */
function advanceRollout(state: GameState, maxPlies: number): void {
    const players = [...new Set(state.generals.map((g) => g.playerId))]
    for (let ply = 0; ply < maxPlies; ply++) {
        if (state.phase === GamePhase.GAME_OVER || checkGameOver(state).over) return
        rolloutSteps++
        processAutoExecutePending(state)
        checkAndOpenNegateWindow(state)
        if (state.negateWindow) {
            let acted = false
            for (const id of players) {
                if (aiAct(state, id)) {
                    acted = true
                    break
                }
            }
            if (!acted) negateWindowTimeout(state)
            continue
        }
        const pending = state.pendingResponseQueue[0]
        if (pending) {
            const owner = state.generals[pending.targetGeneralIndex]?.playerId
            if (!owner) return
            aiRespond(state, owner)
            continue
        }
        let progressed = false
        for (const id of players) {
            if (aiAct(state, id)) {
                progressed = true
                break
            }
        }
        if (!progressed) return
    }
}

function applyPlayAction(state: GameState, playerId: string, action: PlayAction): boolean {
    const result = action.kind === 'card'
        ? handleUseCard(state, playerId, {
            cardId: action.cardId,
            targetIndices: action.targetIndices,
            extra: action.extra,
        })
        : handleUseSkill(state, playerId, {
            skillId: action.skillId,
            targetIndices: action.targetIndices,
            cardIds: action.cardIds,
        })
    return !(result && 'error' in result)
}

function timedClone(state: GameState): GameState | null {
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const clone = cloneGameState(state)
    rolloutCloneMs += (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started
    rolloutCloneCount++
    return clone
}

/**
 * 采样一个未知世界：克隆局面并把敌方暗牌与牌堆重洗。
 * 同一采样下标只做一次，供多条宏线共用，避免每条线重复洗牌。
 */
function sampleWorld(
    state: GameState,
    playerId: string,
    knownIds: Set<string>[],
    seed: number,
    belief: boolean,
): GameState | null {
    const world = timedClone(state)
    if (!world) return null
    importDeclines(world, exportDeclines(state))
    determinizeUnknown(world, playerId, knownIds, seed, belief)
    return world
}

/**
 * 在采样世界里执行一个候选动作，再推进若干步后打分。
 *
 * 推演期间必须隔离所有模块级副作用：审计录制、补丁命中、拒绝计数、决策快照、
 * 以及全局随机游标。否则一次“假装出牌”会污染真实对局的复盘与随机序列。
 *
 * 传入 `world` 时只克隆该采样世界、不再重新洗牌：多条宏线共享同一批世界，
 * 分数差异只来自动作本身。
 */
function withSampledWorld(
    state: GameState,
    playerId: string,
    knownIds: Set<string>[],
    seed: number,
    act: (clone: GameState) => boolean,
    options: {
        plies?: number
        belief?: boolean
        /** 已洗好牌的共享采样世界 */
        world?: GameState
        /** 直接消耗 world（最后一条线用），省掉一次克隆 */
        consumeWorld?: boolean
        /** 覆盖默认的局面评分（价值先验用它读取公开特征概率） */
        evaluate?: (clone: GameState) => number
    } = {},
): number | null {
    const faction = state.players[playerId]?.faction
    if (!faction) return null
    const clone = options.world && options.consumeWorld ? options.world : timedClone(options.world ?? state)
    if (!clone) return null
    const savedPlay = lastPlayTrace
    const savedSkill = lastSkillTrace
    const savedRespond = lastRespondTrace
    const savedDraft = draftTraces
    const savedCollected = collectedPlayOptions
    const savedCursor = getRandomCursor()
    lastPlayTrace = null
    lastSkillTrace = null
    lastRespondTrace = null
    draftTraces = []
    collectedPlayOptions = null
    rolloutDepth++
    setAuditMuted(true)
    setVariantMuted(true)
    setRejectedActionsMuted(true)
    try {
        importMemory(clone, exportMemory(state))
        importDeclines(clone, exportDeclines(state))
        if (!options.world) {
            determinizeUnknown(clone, playerId, knownIds, seed, options.belief === true)
        }
        setRandomCursor(seed)
        if (!act(clone)) return null
        advanceRollout(clone, options.plies ?? ROLLOUT_PLIES)
        return options.evaluate ? options.evaluate(clone) : evaluateRollout(clone, faction)
    } catch (err) {
        console.warn('[local-ai] 前瞻推演失败', err)
        return null
    } finally {
        rolloutDepth--
        setRandomCursor(savedCursor)
        setAuditMuted(false)
        setVariantMuted(false)
        setRejectedActionsMuted(false)
        lastPlayTrace = savedPlay
        lastSkillTrace = savedSkill
        lastRespondTrace = savedRespond
        draftTraces = savedDraft
        collectedPlayOptions = savedCollected
    }
}

function rolloutAction(
    state: GameState,
    playerId: string,
    action: PlayAction,
    knownIds: Set<string>[],
    seed: number,
    options: { plies?: number; belief?: boolean; world?: GameState; consumeWorld?: boolean } = {},
): number | null {
    return withSampledWorld(state, playerId, knownIds, seed,
        (clone) => applyPlayAction(clone, playerId, action), options)
}

/** 响应/无懈候选在一个采样世界里的推演结果 */
function rolloutRespond(
    state: GameState,
    playerId: string,
    payload: Record<string, unknown>,
    knownIds: Set<string>[],
    seed: number,
    options: { plies?: number } = {},
): number | null {
    return withSampledWorld(state, playerId, knownIds, seed, (clone) => {
        const result = handleRespond(clone, playerId, payload)
        return !(result && 'error' in result)
    }, options)
}

function rolloutNegate(
    state: GameState,
    playerId: string,
    payload: { cardId?: string; generalIndex: number },
    knownIds: Set<string>[],
    seed: number,
    options: { plies?: number } = {},
): number | null {
    return withSampledWorld(state, playerId, knownIds, seed, (clone) => {
        const result = handleNegateRespond(clone, playerId, payload)
        return !(result && 'error' in result)
    }, options)
}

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
    // 濒危、主帅、或手牌见底时才值得为一张响应牌做推演；
    // 手里有牌可换时，规则分已经足够稳定。
    const critical = g.hp <= 2 || g.seatRole === SeatRole.COMMANDER || g.hand.length <= 2
    if (!critical) return null
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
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
    if (declineValue > cardValue + RESPOND_ROLLOUT_MARGIN) {
        noteExperiment('respond_rollout')
        for (const key of Object.keys(payload)) delete payload[key]
        Object.assign(payload, { action: 'decline' })
        return `${pendingType}:decline`
    }
    return null
}

/**
 * 无懈窗口的前瞻：只在启发式分数贴近门槛时比较「打出 / 保留」，
 * 避免每次锦囊询问都付出采样成本。
 */
function maybeRolloutNegate(
    state: GameState,
    playerId: string,
    payload: { cardId?: string; generalIndex: number },
    current: boolean,
    nearThreshold: boolean,
): boolean {
    if (rolloutDepth !== 0 || !nearThreshold || !payload.cardId) return current
    const faction = state.players[playerId]?.faction
    if (!experimentOn(faction, 'negate_rollout', true)) return current
    const knownIds = state.generals.map((_, index) =>
        new Set(knownHand(state, index).map((c) => c.id)))
    const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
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
    const preferPlay = playValue > passValue + RESPOND_ROLLOUT_MARGIN
    if (preferPlay !== current) noteExperiment('negate_rollout')
    return preferPlay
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
        if (active.hand.some((c) => c.id === card.id)) {
            const info = cardUseInfo(state, playerId, card.id)
            if (!info.usable && !info.responseOnly) return false
            if (info.targets.length > 0 && targetIndices.some((i) => !info.targets.includes(i))) return false
        }
        return handleUseCard(state, playerId, { cardId: card.id, targetIndices, extra }) === undefined
    }

    const useSkill = (skillId: string, targetIndices: number[] = [], cardIds: string[] = []): boolean => {
        return handleUseSkill(state, playerId, { skillId, targetIndices, cardIds }) === undefined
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
        key: string, score: number, plans: PlanKind[], run: () => unknown, value?: ActionEstimate,
        act?: PlayAction,
    ): void => {
        const preset = presetPriority(key)
        const at = objective ? objective.sequence.indexOf(key) : -1
        const boost = objective && at >= 0
            ? Math.round(objective.priority * 0.25 * Math.max(0.4, 1 - at * 0.1))
            : 0
        const estimate = value
            ? { ...value, strategic: value.strategic + boost, immediate: value.immediate + boost }
            : estimateAction({ preset, gain: 0, risk: 0, strategic: score - preset + boost })
        options.push({ key, score: estimate.immediate, plans, value: estimate, run, act })
    }

    const slashesInHand = hand.filter(isSlash)
    // 濒死时的【酒】救不了命，且禁酒持有者的酒只能当杀打（且必须选目标），
    // 若当作「喝一口酒加伤」直接出，引擎会报「请选择【杀】的目标」并整回合空过。
    const wineCard = jinjiuTurnsWineIntoSlash(active) ? undefined : hand.find((c) => c.name === BasicCardName.WINE)
    // 一回合只能用一次酒：酒杀会清空 wineDrunk，光看它会重复报价并被引擎拒绝
    const wineUsedThisTurn = (active.basicUsedThisTurn ?? []).includes(BasicCardName.WINE)
    const wineReady = !!wineCard && !active.wineDrunk && !wineUsedThisTurn
    // 用配额判定而不是「首张杀」：连弩第 5 张、天义落败后的杀都会被引擎拒绝，
    // 一次被拒就整回合空过（配额口径与引擎、界面提示共用 legal-actions.ts）
    const canAttack = state.attackUsedThisTurn < slashQuota(state, active)
    const inRangeFoes = enemies.filter(
        ({ g, index }) => !blockedByKongcheng(g) && index !== juzhanBlocked
            && getAttackRange(active, g, state.generals).inRange
    )
    // 陷阵（界高顺）拼点没赢：本回合不能对该角色使用【杀】。
    // 引擎在 handleBasicCard 的杀分支里整张拒绝，而求援会在结算时追加目标，
    // 只要原目标里有这个人这张杀就永远出不去 —— seed 6246 因此把同一张杀
    // 重复选了近 3 万次，一局停在 5 位武将的第 84 大回合。
    const slashFoes = inRangeFoes.filter(({ index }) => index !== active.xianzhenLoseIndex)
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
    const useTeamAoe = experimentOn(aiFaction, 'aoe_team_value')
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
    // 闪的风险：明牌里有闪就是 1，其余按剩余牌池里闪的密度折算
    const dodgeRisk = (target: GeneralView) =>
        handDodgeChance(state, playerId, state.generals.indexOf(target))
    // 集火加权：所有伤害动作优先压同一个目标
    const focusBias = (index: number) => (index === strategy.focusIndex ? 12 : 0)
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
    if (ironChain) {
        if (wantsChainFirst) {
            // 铁索在属性伤害前：两人传导的溢出才是主要的 +40
            const chainTargets = unchainedFoes.slice(0, 2).map(({ index }) => index)
            offer('iron_chain', BASE_SCORE.iron_chain_ready + 40 + tempo.burst, ['burst'],
                () => use(ironChain, chainTargets), undefined,
                { kind: 'card', cardId: ironChain.id, targetIndices: chainTargets })
        } else if (spareDraws(state) > 0) {
            // 没有属性伤害（或连不到两人）时重铸本身就是过一张未知牌，
            // 重铸不消耗出杀次数，所以在出杀之前先过掉
            offer('iron_chain_recast', BASE_SCORE.iron_chain_recast +
                (slashesInHand.length > 0 ? 10 : 0), ['value'],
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
                        () => useSkill('huanggai_kurou', [], [fodder.id]))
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
    // 青囊（华佗）：弃一张手牌给已受伤的角色回复 1 点，敌方只在濒死边缘才救
    const qingnangPlan = pickQingnangPlan(active, self, state.generals, aiFaction, state.turnSerial)
    if (qingnangPlan) {
        const qnTarget = state.generals[qingnangPlan.targetIndex]
        const qnHeal = (qnTarget.faction === aiFaction ? 30 : 0) +
            (qnTarget.seatRole === SeatRole.COMMANDER ? 16 : 0) +
            (qnTarget.maxHp - qnTarget.hp) * 4 + tempo.defense
        offer('skill:qingnang', qnHeal, ['defense', 'value'],
            () => useSkill('huatuo_qingnang', [qingnangPlan.targetIndex], [qingnangPlan.cardId]))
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
        const jwTarget = aliveEnemies(state, playerId)[0]?.g
        if (jwTarget) {
            offer('skill:yangxiu_zu_jiewu', 30, ['value'],
                () => useSkill('yangxiu_zu_jiewu', [state.generals.indexOf(jwTarget)]))
        }
    }
    // 驳龙（族王凌）：交给其一张牌后视为雷【杀】
    if (knowsSkill(active, 'wangling_zu_bolong') && !onceUsed('wangling_zu_bolong') && hand.length >= 1
        && active.bolongPhaseKey !== `${state.turnSerial}:${state.turnPhase}`) {
        const blTarget = aliveEnemies(state, playerId)[0]?.g
        if (blTarget) {
            offer('skill:wangling_zu_bolong', 34, ['value'],
                () => useSkill('wangling_zu_bolong', [state.generals.indexOf(blTarget)]))
        }
    }
    // 评鉴（界许劭）：访客技能是白拿的收益，有访客就评鉴
    if (knowsSkill(active, 'xushao_jie_pingjian') && !onceUsed('xushao_jie_pingjian')
        && (active.yingmenVisitors?.length ?? 0) > 0) {
        offer('skill:xushao_jie_pingjian', 46, ['value'],
            () => useSkill('xushao_jie_pingjian'))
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
                () => useSkill('jiangwei_tiaoxin', [tiaoxinTarget.index]))
        }
    }
    // 离间：弃一张废牌，令两名男性敌人决斗
    if (knowsSkill(active, 'diaochan_lijian') && !onceUsed('diaochan_lijian')) {
        const males = enemies.filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male')
        const junkCard = [...hand].filter((c) => keepValue(c) <= 70).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (males.length >= 2 && junkCard) {
            offer('skill:lijian', 60, ['control'],
                () => useSkill('diaochan_lijian', [males[0].index, males[1].index], [junkCard.id]))
        }
    }
    // 侵凌（界刘封）：弃一张废牌视为使用【杀】；造成伤害则摸一张，否则弃置的牌置为“逆”
    if (knowsSkill(active, 'liufeng_qinling') && active.qinlingTurn !== state.turnSerial) {
        const qlFoe = inRangeFoes[0]
        const qlJunk = [...hand].filter((c) => keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (qlFoe && qlJunk && canAttack && !blockedByKongcheng(qlFoe.g)) {
            offer('skill:qinling', 56 + terms(qlFoe.g, { defense: 0.4 }), ['burst'],
                () => useSkill('liufeng_qinling', [qlFoe.index], [qlJunk.id]))
        }
    }
    // 渐营②（界沮授）：弃一张废牌当基本牌使用，优先补一刀
    if (knowsSkill(active, 'jushou_jie_jianying')
        && active.jianyingUsePhase !== `${state.turnSerial}:${state.turnPhase}`) {
        const jyFoe = slashFoes[0]
        const jyJunk = [...hand].filter((c) => keepValue(c) <= 60)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (jyFoe && jyJunk && canAttack) {
            offer('skill:jianying_use', 44 + terms(jyFoe.g, { defense: 0.4 }), ['burst'],
                () => useSkill('jushou_jie_jianying', [], [jyJunk.id]))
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
                () => useSkill('diaochan_jie_lihun', [lhFoe.index], [lhJunk.id]))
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
    // 乱武：敌方普遍没牌且我方总血量占优才发动
    if (knowsSkill(active, 'jiaxu_luanwu') && !limitedUsed('jiaxu_luanwu')) {
        const enemyCards = enemies.reduce((sum, { g }) => sum + g.hand.length, 0)
        const myHp = allies.reduce((sum, { g }) => sum + g.hp, 0)
        const enemyHp = enemies.reduce((sum, { g }) => sum + g.hp, 0)
        if (enemies.length > 0 && enemyCards <= enemies.length && myHp >= enemyHp) {
            offer('skill:luanwu', 62, ['control'], () => useSkill('jiaxu_luanwu'))
        }
    }
    // 忠义（关羽）：红线牌置顶到本轮结束，全队【杀】伤害+1；只有队友确实能出杀时才值得用掉限定技
    if (knowsSkill(active, 'guanyu_zhongyi') && !limitedUsed('guanyu_zhongyi')) {
        const redCost = hand
            .filter((c) => isRedCard(c) && !isPeach(c) && c.name !== TrickCardName.DRAW_TWO)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 该角色这一轮大概能打出几次杀（连弩/咆哮按两张封顶，转化技按可用牌数估）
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
        const readyDamage = allies.reduce((sum, { g }) => {
            const power = slashPower(g)
            if (power <= 0) return sum
            const inRange = enemies.some(({ g: foe }) =>
                !blockedByKongcheng(foe) && getAttackRange(g, foe, state.generals).inRange)
            return inRange ? sum + power * 0.7 : sum
        }, 0)
        if (redCost && readyDamage >= 1.2) {
            offer('skill:zhongyi', 46 + Math.round(readyDamage * 10), ['burst'],
                () => useSkill('guanyu_zhongyi', [], [redCost.id]))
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
                    () => useSkill('ganning_qixi', [target.index], [blackJunk.id]))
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
        const target = enemies.find(({ g }) => !g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
        if (target) {
            offer('skill:guose', 60 + terms(target.g, { defense: 0.3 }), ['control'],
                () => useSkill('daqiao_guose', [target.index], [diamondJunk.id]))
        }
    }
    // 国色（界大乔）：♦牌当【乐不思蜀】，或弃♦牌拆场上的【乐不思蜀】；结算后摸一张
    if (knowsSkill(active, 'daqiao_jie_guose') && !onceUsed('daqiao_jie_guose') && diamondJunk) {
        const ourLe = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.alive && g.faction === active.faction
                && g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
        const jieGuoseTarget = enemies
            .find(({ g }) => !g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
        if (ourLe.length > 0) {
            offer('skill:guose_jie_discard', 70, ['control'],
                () => useSkill('daqiao_jie_guose_discard', [ourLe[0].index], [diamondJunk.id]))
        } else if (jieGuoseTarget) {
            offer('skill:guose_jie', 58 + terms(jieGuoseTarget.g, { defense: 0.3 }), ['control'],
                () => useSkill('daqiao_jie_guose', [jieGuoseTarget.index], [diamondJunk.id]))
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
                () => useSkill('sunshangxiang_jie_jieyin', [jyMale.index], [jyCard.id]))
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
    if (knowsSkill(active, 'xuhuang_jie_duanliang')) {
        const blackBasic = [...hand]
            .filter((c) => isBlackCard(c) && keepValue(c) <= 70 &&
                (c.category === CardCategory.BASIC || c.category === CardCategory.EQUIPMENT))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const target = enemies.find(({ g }) =>
            duanliangTargetLegal(active, g, getAttackRange(active, g, state.generals).distance))
        if (blackBasic && target) {
            offer('skill:duanliang', 56 + (target.g.hand.length <= 2 ? 8 : 0), ['control'],
                () => useSkill('xuhuang_jie_duanliang', [target.index], [blackBasic.id]))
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
                () => useSkill('doudizhu_qiangyi', [qyVictim.index]))
        }
    }
    // 立牧（刘焉）：判定区没有牌时，用一张废牌换回复与“无距离/次数限制”
    if (knowsSkill(active, 'liuyan_limu') && !active.limuUsedPhase
        && active.judgeZone.length === 0 && !active.abolishedJudgeZone && hand.length >= 2
        && (active.hp < active.maxHp || hand.some(isSlash))) {
        const limuJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (limuJunk) {
            offer('skill:limu', active.hp < active.maxHp ? 58 : 46, ['value', 'burst'],
                () => useSkill('liuyan_limu', [], [limuJunk.id]))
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
                () => useSkill('liuchen_zhanjue', [zhanjueTarget.index]))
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
                () => useSkill('huaxiong_shizhan', [shizhanTarget.index]))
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
                () => useSkill('wenyang_zhuifeng', [zhuifengTarget.index]))
        }
    }
    // 奇谋（魏延限定技）：血量充足时用体力换距离与杀次数
    if (knowsSkill(active, 'weiyan_qimou') && !limitedUsed('weiyan_qimou')
        && active.hp >= 3 && enemies.length > 0) {
        offer('skill:qimou', 52, ['burst'], () => useSkill('weiyan_qimou', []))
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
                () => useSkill('gaolan_jungong', []))
        }
    }
    // 尊嫡（崔琰）：弃一张废牌判定，黑则目标摸三张、红则移装备
    if (knowsSkill(active, 'cuiyan_zundi') && !active.zundiUsedPhase && hand.length >= 2) {
        const zundiCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (zundiCost) {
            offer('skill:zundi', 44, ['value'], () => useSkill('cuiyan_zundi', [self], [zundiCost.id]))
        }
    }
    // 玄注（陆凯）：置一张废牌，视为使用一张【杀】或单目标锦囊
    if (knowsSkill(active, 'lukai_xuanzhu') && active.xuanzhuTurn !== state.turnSerial
        && hand.length >= 2 && enemies.length > 0 && lukaiXuanzhuUsable(state, active)) {
        offer('skill:xuanzhu', 48 + (active.xuanzhuYang === false ? 2 : 0), ['burst', 'value'],
            () => useSkill('lukai_xuanzhu', []))
    }
    // 文灿（郤正）：令敌人弃牌，或换掉对其的距离与次数限制
    if (knowsSkill(active, 'xizheng_wenkan') && !active.wenkanUsedPhase && enemies.length > 0) {
        offer('skill:wenkan', 46, ['control'], () => useSkill('xizheng_wenkan', []))
    }
    // 佐军（谋沮授）：给自己摸三张，随后由自己决定标记蓄牌或失去体力用牌
    if (knowsSkill(active, 'jushou_mou_zuojun')
        && !active.skillsUsedThisTurn.includes('jushou_mou_zuojun')) {
        offer('skill:zuojun', 46, ['value'], () => useSkill('jushou_mou_zuojun', [self]))
    }
    // 烬灭（承许攸）：魏势力时对手牌多于自己的敌人使用无限制火【杀】
    if (knowsSkill(active, 'xuyou_cheng_jinmie') && kingdomOf(active) === 'wei'
        && !active.skillsUsedThisTurn.includes('xuyou_cheng_jinmie')
        && enemies.some(({ g }) => g.hand.length > active.hand.length)) {
        const jinmieFoe = enemies
            .filter(({ g }) => g.hand.length > active.hand.length)
            .sort((a, b) => (b.g.hand.length - b.g.hp) - (a.g.hand.length - a.g.hp))[0]
        if (jinmieFoe) {
            offer('skill:jinmie', 54, ['burst'], () => useSkill('xuyou_cheng_jinmie', [jinmieFoe.index]))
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
            offer('skill:qingxi', 50, ['burst'], () => useSkill('xuyou_cheng_qingxi', [qingxiFoe.index]))
        }
    }
    // 飞军（王平）：弃废牌，令敌方交牌或弃其装备
    if (knowsSkill(active, 'wangping_feijun') && !onceUsed('wangping_feijun') && hand.length >= 2) {
        const feijunCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const feijunTarget = enemies.find(({ g }) =>
            g.alive && (g.hand.length > active.hand.length
                || equippedCards(g).length > equippedCards(active).length))
        if (feijunTarget) {
            const score = equippedCards(feijunTarget.g).length > 0 ? 60 : 48
            offer('skill:feijun', score, ['control'],
                () => useSkill('wangping_feijun', [feijunTarget.index], [feijunCard.id]))
        }
    }
    // ── 洛书版第十批主动技 ──
    // 峻刑（满宠）：弃废牌，令手牌最多的敌人弃等量牌并失血或翻面
    if (knowsSkill(active, 'manchong_junxing') && !onceUsed('manchong_junxing')
        && hand.length >= 2 && enemies.length > 0) {
        const junxingTarget = [...enemies].sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        offer('skill:junxing', 56, ['control'],
            () => useSkill('manchong_junxing', [junxingTarget.index]))
    }
    // 抚蛮（马忠）：把废牌交给队友，令其视为使用【杀】
    if (knowsSkill(active, 'mazhong_fuman') && hand.length >= 1 && alliesButSelf.length > 0) {
        const fumanCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const fumanTarget = [...alliesButSelf]
            .filter(({ index }) => !(active.fumanTargetsPhase ?? []).includes(index))
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (fumanTarget) {
            offer('skill:fuman', 44, ['value'],
                () => useSkill('mazhong_fuman', [fumanTarget.index], [fumanCard.id]))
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
                () => useSkill('zhenghun_qiangzhi', [qiangzhiTarget.index]))
        }
    }
    // 移荣（族吴苋）：手牌偏离上限时调整
    if (knowsSkill(active, 'wuxian_zu_yirong') && (active.yirongUsesPhase ?? 0) < 2
        && hand.length !== getHandLimit(active)) {
        offer('skill:yirong', 40, ['value'], () => useSkill('wuxian_zu_yirong', []))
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
                () => useSkill('huangquan_jianji', [jianjiTarget.index]))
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
                () => useSkill('jiangqin_shangyi', [shangyiTarget.index], [shangyiCard.id]))
        }
    }
    // 反间（界周瑜）：把最没用的牌塞给敌方，逼迫其弃牌或失血
    if (knowsSkill(active, 'zhouyu_jie_fanjian') && !onceUsed('zhouyu_jie_fanjian')
        && hand.length >= 1 && enemies.length > 0) {
        const fanjianCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        offer('skill:fanjian', 58, ['control'],
            () => useSkill('zhouyu_jie_fanjian', [enemies[0].index], [fanjianCard.id]))
    }
    // 奋迅（丁奉）：弃废牌拉近与远处敌人的距离
    // 奋迅：只有手上还有【杀】、本回合还能杀时才值得弃牌拉近距离
    if (knowsSkill(active, 'dingfeng_fenxun') && !onceUsed('dingfeng_fenxun') && hand.length >= 2
        && hand.some(isSlash) && state.attackUsedThisTurn === 0) {
        const fenxunCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const fenxunTarget = enemies.find(({ g }) => g.alive && distanceTo(state, active, g) > 1)
        if (fenxunTarget) {
            offer('skill:fenxun', 44, ['control'],
                () => useSkill('dingfeng_fenxun', [fenxunTarget.index], [fenxunCard.id]))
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
                () => useSkill('caifuren_xianzhou', [xianzhouAlly.index]))
        }
    }
    // 急袭（邓艾）：用“田”当顺手牵羊，优先顺有装备/判定区牌的敌人
    if (knowsSkill(active, 'dengai_jixi') && (active.generalPile?.length ?? 0) > 0) {
        const jixiTarget = enemies
            .filter(({ g }) => g.alive && distanceTo(state, active, g) <= 1 &&
                (g.hand.length > 0 || equippedCards(g).length > 0)
                // 急袭视为【顺手牵羊】：贾诩的帷幕会让引擎直接拒绝整个技能
                && !knowsSkill(g, 'jiaxu_weimu'))
            .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
        if (jixiTarget) {
            offer('skill:jixi', 56, ['control'], () => useSkill('dengai_jixi', [jixiTarget.index]))
        }
    }
    // 奇策（荀攸）：视为【决斗】，拼点资源够才用
    if (knowsSkill(active, 'xunyou_qice') && !onceUsed('xunyou_qice')
        && hand.length >= 2 && enemies.length > 0) {
        const qiceTarget = enemies
            .find(({ g }) => g.alive && !blockedByKongcheng(g) && !knowsSkill(g, 'jiaxu_weimu') &&
                hand.filter(isSlash).length >= Math.ceil(expectedSlashes(g.hand.length) + 1))
        if (qiceTarget) {
            offer('skill:qice', 60, ['burst'], () => useSkill('xunyou_qice', [qiceTarget.index]))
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
                () => useSkill('wanghun_zu_fuxun', [fuxunTarget.index]))
        }
    }
    // 求心（族王沦）：有敌人就声明，后续视为锦囊/杀
    if (knowsSkill(active, 'wanglun_zu_qiuxin') && !onceUsed('wanglun_zu_qiuxin') && enemies.length > 0) {
        const qiuxinTarget = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (qiuxinTarget) {
            offer('skill:qiuxin', 43, ['control'],
                () => useSkill('wanglun_zu_qiuxin', [qiuxinTarget.index]))
        }
    }
    // 离论（族王广）：手里有本回合未重铸过的同名牌才发动
    if (knowsSkill(active, 'wangguang_zu_lilun') && !onceUsed('wangguang_zu_lilun') && hand.length >= 2) {
        const lilunUsed = active.lilunTurn === state.turnSerial
            ? new Set(active.lilunNames ?? [])
            : new Set<string>()
        const nameCounts = new Map<string, number>()
        for (const card of hand) {
            const key = String(card.name)
            nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
        }
        const hasPair = [...nameCounts.entries()].some(([name, count]) => count >= 2 && !lilunUsed.has(name))
        if (hasPair) offer('skill:lilun', 40, ['value'], () => useSkill('wangguang_zu_lilun', []))
    }
    // 烈誓（族荀采）：有零代价选项就发动；否则在体力充足且判定区未废除时先废除判定区
    if (knowsSkill(active, 'xuncai_zu_lieshi') && !onceUsed('xuncai_zu_lieshi')) {
        const ownDodge = hand.filter(c => c.name === BasicCardName.DODGE).length
        const ownSlash = hand.filter(isSlash).length
        if (ownDodge === 0 || ownSlash === 0) {
            offer('skill:lieshi', 44, ['control'], () => useSkill('xuncai_zu_lieshi', []))
        } else if (active.hp >= 3 && !active.abolishedJudgeZone) {
            offer('skill:lieshi', 32, ['control'], () => useSkill('xuncai_zu_lieshi', []))
        }
    }
    // 奇策（族荀攸·百出授予）：所有手牌当【决斗】，手里杀够多才用
    if (knowsSkill(active, 'xunyou_zu_qice') && !onceUsed('xunyou_zu_qice')
        && hand.length >= 2 && enemies.length > 0) {
        const zqTarget = enemies
            .find(({ g }) => g.alive && !blockedByKongcheng(g) && !knowsSkill(g, 'jiaxu_weimu') &&
                hand.filter(isSlash).length >= Math.ceil(expectedSlashes(g.hand.length) + 1))
        if (zqTarget) {
            offer('skill:qice_zu', 58, ['burst'], () => useSkill('xunyou_zu_qice', [zqTarget.index]))
        }
    }

    // ── 洛书版新增主动技能 ──
    if (knowsSkill(active, 'xuyou_chenglue') && !onceUsed('xuyou_chenglue') && hand.length >= 2
        && junkCardIds(hand, 1).length > 0) {
        offer('skill:chenglue', 50, ['value'], () => useSkill('xuyou_chenglue', []))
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
                () => useSkill('handang_jiefan', [jiefanPlan.targetIndex]))
        }
    }
    if (knowsSkill(active, 'masu_sanyao') && enemies.length > 0) {
        const sanyaoJunk = junkCardIds(hand, 1)
        const aliveGenerals = state.generals.filter((g) => g.alive)
        const topHp = Math.max(...aliveGenerals.map((g) => g.hp))
        const topHand = Math.max(...aliveGenerals.map((g) => g.hand.length))
        if (sanyaoJunk.length > 0) {
            const hpVictim = enemies.find(({ g }) => g.alive && g.hp === topHp)
            if (hpVictim && !active.skillsUsedThisTurn.includes('masu_sanyao_hp')) {
                offer('skill:sanyao_hp', 56, ['burst'],
                    () => useSkill('masu_sanyao', [hpVictim.index], sanyaoJunk))
            }
            const handVictim = enemies.find(({ g }) => g.alive && g.hand.length === topHand)
            if (handVictim && !active.skillsUsedThisTurn.includes('masu_sanyao_hand')) {
                offer('skill:sanyao_hand', 52, ['burst'],
                    () => useSkill('masu_sanyao', [handVictim.index], sanyaoJunk))
            }
        }
    }
    if (knowsSkill(active, 'cenhun_jishe') && active.hp > 1 && hand.length <= active.hp
        && getHandLimit(active) > 0) {
        offer('skill:jishe', 30, ['value'], () => useSkill('cenhun_jishe', []))
    }
    if (knowsSkill(active, 'sundeng_kuangbi') && !onceUsed('sundeng_kuangbi')) {
        const kuangbiAlly = myGenerals(state, playerId)
            .filter(({ g }) => g.alive && g !== active && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (kuangbiAlly) {
            offer('skill:kuangbi', 38, ['value'], () => useSkill('sundeng_kuangbi', [kuangbiAlly.index]))
        }
    }
    if (knowsSkill(active, 'xiahoushi_yanyu') && (active.yanyuRecast ?? 0) < 2
        && hand.filter(isSlash).length >= 2) {
        const spareSlash = [...hand].filter(isSlash).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (spareSlash) {
            offer('skill:yanyu', 44, ['value'], () => useSkill('xiahoushi_yanyu', [], [spareSlash.id]))
        }
    }
    if (knowsSkill(active, 'gongsunyuan_huaiyi') && !onceUsed('gongsunyuan_huaiyi') && hand.length >= 2) {
        const huaiyiRed = hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        if (huaiyiRed > 0 && huaiyiRed < hand.length) {
            offer('skill:huaiyi', 47, ['value'], () => useSkill('gongsunyuan_huaiyi', []))
        }
    }

    // ── 洛书版扩展（五）：新增武将主动技 ──
    // 排异（界钟会）：移去一张“权”，敌方受1点伤害（手牌多则再执行另一项）
    if (knowsSkill(active, 'zhonghui_paiyi')
        && (active.generalPile?.length ?? 0) > 0
        && (active.paiyiUsesPhase ?? 0) < (active.paiyiLimitPhase ?? 1)) {
        const pyTarget = enemies[0]
        if (pyTarget) {
            const pyLethal = pyTarget.g.hp <= 1
            offer('skill:paiyi', 56 + (pyLethal ? 30 : 0) + focusBias(pyTarget.index), ['burst', 'control'],
                () => useSkill('zhonghui_paiyi', [pyTarget.index]))
        }
    }
    // 翦灭（界张春华）：与敌方各弃一种颜色的手牌
    if (knowsSkill(active, 'zhangchunhua_jianmie') && !onceUsed('zhangchunhua_jianmie')) {
        const jmTarget = enemies
            .filter(({ g }) => g.hand.length >= 2)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (jmTarget) {
            offer('skill:zhangchunhua_jianmie', 46 + Math.min(12, jmTarget.g.hand.length * 2), ['control'],
                () => useSkill('zhangchunhua_jianmie', [jmTarget.index]))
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
                () => useSkill('zhuran_danshou', [dsFoe.index]))
        } else {
            offer('skill:danshou', 34, ['value'], () => useSkill('zhuran_danshou', [self]))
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
                () => useSkill('mizhu_ziyuan', [zyAlly.index]))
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
                () => useSkill('caorui_mingjian', [mjAlly.index]))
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
    if (duel && mySlashes >= 1) {
        // 对手手里已知的杀直接算数：明牌没杀时这一决斗几乎白拿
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
            const killChance = duelTarget.g.hp <= 1 ? outlook.winChance : 0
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
        if (aoe.net < 0) return null
        if (aoe.net === 0 && !(enemies.length > otherAllies.length && hand.length >= 3)) return null
        return estimateAction({
            preset: kind === 'barbarians' ? BASE_SCORE.barbarians : BASE_SCORE.arrows,
            gain: Math.round(aoe.net * 14),
            risk: Math.round(negateRisk(state, playerId) * 6),
            strategic: aggressive ? 3 : 0,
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

    // 层 2：斩杀准备——酒只在下一张杀值得加伤时喝，分数高于杀以保证先喝。
    // 集火目标且酒杀大概率命中时不再限制对方体力；手牌溢出时酒本来也要弃，喝掉换伤害。
    const handLimit = getHandLimit(active)
    const wineWorthTarget = (g: GeneralView): boolean => {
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
    if (wineReady && canAttack && slashesInHand.length > 0) {
        const worthWine = inRangeFoes.some(({ g }) => wineWorthTarget(g))
        if (worthWine) {
            offer('wine', BASE_SCORE.wine + 60 + tempo.burst, ['burst'], () => use(wineCard, [self]))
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
        if (slash && slashTarget) {
            const odds = slashOdds(slashTarget.g, slash)
            const targetDamage = damageOf(slashTarget.g, slash)
            // 斩杀概率按“不被闪”折算；主帅被杀直接获胜，边锋被杀顺带摸牌
            const lethalChance = slashTarget.g.hp <= targetDamage ? odds.hitChance : 0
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
        // 龙怒（神刘备）：阳→红色手牌当火【杀】（无距离限制，但仍计次数）；阴→锦囊牌当雷【杀】（无次数限制）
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

    // ── 洛书版扩展（二）：主动技按“牌换收益”的顺序进入候选表
    // 雪恨：弃一张红牌，横置至多X名敌人并造成1点火焰伤害
    if (knowsSkill(active, 'guanyinping_xuehen') && !onceUsed('guanyinping_xuehen')) {
        const xhRed = [...hand]
            .filter((c) => (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) && keepValue(c) <= 4)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const xhPool = enemies.filter(({ g }) => !g.chained).slice(0, Math.max(1, active.maxHp - active.hp))
        if (xhRed && xhPool.length > 0) {
            offer('guanyinping_xuehen', 62, ['burst'], () =>
                useSkill('guanyinping_xuehen', xhPool.map(({ index }) => index), [xhRed.id]))
        }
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
    // 拼点系列：手上有牌就值得一试
    if (hand.length > 0) {
        const pindianFoe = enemies.filter(({ g }) => g.hand.length > 0)[0]
        if (pindianFoe) {
            if (knowsSkill(active, 'taishici_tianyi') && !onceUsed('taishici_tianyi')) {
                offer('taishici_tianyi', 56, ['burst'], () => useSkill('taishici_tianyi', [pindianFoe.index]))
            }
            if (knowsSkill(active, 'gaoshun_xianzhen') && !onceUsed('gaoshun_xianzhen')) {
                offer('gaoshun_xianzhen', 54, ['burst'], () => useSkill('gaoshun_xianzhen', [pindianFoe.index]))
            }
            const quhuFoe = enemies.filter(({ g }) => g.hp > active.hp && g.hand.length > 0)[0]
            if (knowsSkill(active, 'xunyu_quhu') && !onceUsed('xunyu_quhu') && quhuFoe) {
                offer('xunyu_quhu', 52, ['burst'], () => useSkill('xunyu_quhu', [quhuFoe.index]))
            }
        }
    }
    // 缔盟：把队友的牌换成敌人的牌
    if (knowsSkill(active, 'lusu_dimeng') && !onceUsed('lusu_dimeng') && hand.length >= 2) {
        const dmAlly = allies.filter(({ g, index }) => index !== self && g.hand.length <= 1)[0]
        const dmFoe = enemies.filter(({ g }) => g.hand.length >= 3)[0]
        if (dmAlly && dmFoe) {
            offer('lusu_dimeng', 48, ['control'], () => useSkill('lusu_dimeng', [dmAlly.index, dmFoe.index]))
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
                () => useSkill('jianyong_qiaoshuo', [qsFoe.index]))
        }
    }
    // 过论（SP庞统）：换走对手一张手牌，自己出点数最小的牌（交换前点数小者摸牌）
    if (knowsSkill(active, 'pangtong_sp_guolun') && !onceUsed('pangtong_sp_guolun') && hand.length > 0) {
        const glFoe = enemies.filter(({ g }) => g.hand.length > 0)[0]
        if (glFoe) {
            offer('pangtong_sp_guolun', 38, ['value'],
                () => useSkill('pangtong_sp_guolun', [glFoe.index]))
        }
    }
    // 督粮（李严）：抢敌方一张牌，再决定给牌堆顶基本牌还是让其多摸
    if (knowsSkill(active, 'liyan_duliang') && !onceUsed('liyan_duliang')) {
        const dlFoe = enemies.filter(({ g }) => hasCard(g))[0]
        if (dlFoe) offer('liyan_duliang', 46, ['value'], () => useSkill('liyan_duliang', [dlFoe.index]))
    }
    // 治严（星徐晃）：补到体力上限优先，其次把手牌压回体力值
    if (knowsSkill(active, 'xuhuang_xing_zhiyan')) {
        if (!onceUsed('xuhuang_xing_zhiyan_fill') && hand.length < active.maxHp) {
            offer('xuhuang_xing_zhiyan', 44, ['value'], () => useSkill('xuhuang_xing_zhiyan', []))
        } else if (!onceUsed('xuhuang_xing_zhiyan_give') && hand.length > active.hp) {
            const zyAlly = allies.filter(({ g, index }) => index !== self && g.alive)[0]
            if (zyAlly) {
                offer('xuhuang_xing_zhiyan', 30, ['value'],
                    () => useSkill('xuhuang_xing_zhiyan', [zyAlly.index]))
            }
        }
    }
    // 晏如（费祎）：奇偶两种形态各限一次，手牌足够时等于净赚三张
    if (knowsSkill(active, 'feiyi_yanru') && hand.length >= 3) {
        const yanruKey = hand.length % 2 === 1 ? 'feiyi_yanru_odd' : 'feiyi_yanru_even'
        if (!onceUsed(yanruKey)) {
            offer('feiyi_yanru', 42, ['value'], () => useSkill('feiyi_yanru', []))
        }
    }
    // 缔盟（界鲁肃）：代价延后到本阶段结束时弃置，条件更宽松
    if (knowsSkill(active, 'lusu_jie_dimeng') && !onceUsed('lusu_jie_dimeng') && hand.length >= 2) {
        const dmjAlly = allies.filter(({ g, index }) => index !== self && g.hand.length <= 1)[0]
        const dmjFoe = enemies.filter(({ g }) => g.hand.length >= 3)[0]
        if (dmjAlly && dmjFoe) {
            offer('lusu_jie_dimeng', 48, ['control'], () => useSkill('lusu_jie_dimeng', [dmjAlly.index, dmjFoe.index]))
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
            offer('zhangzhao_zhijian', 34, ['value'], () => useSkill('zhangzhao_zhijian', [zjReceiver.index], [zjEquip.id]))
        }
    }
    // 审时（阳）：给最富的敌人一张废牌，顺手打1点
    if (knowsSkill(active, 'kuailiang_shenshi') && !onceUsed('kuailiang_shenshi')
        && !active.shenshiYin && hand.length > 0) {
        const ssVictim = enemies.filter(({ g }) => !g.chained).sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const ssCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (ssVictim && ssCard) {
            offer('kuailiang_shenshi', 45, ['burst'], () => useSkill('kuailiang_shenshi', [ssVictim.index], [ssCard.id]))
        }
    }
    // 断发：黑色废牌过牌
    if (knowsSkill(active, 'zhoufang_duanfa')) {
        const dfBlack = hand.filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 3)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const dfLeft = Math.max(0, active.maxHp - (active.duanfaCount ?? 0))
        if (dfBlack && dfLeft > 0) {
            offer('zhoufang_duanfa', 40, ['value'], () => useSkill('zhoufang_duanfa', [], [dfBlack.id]))
        }
    }
    // 火计：红牌当火攻
    if (knowsSkill(active, 'wolong_huoji') && inRangeFoes.length > 0) {
        const hjRed = hand.filter((c) => (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) && keepValue(c) <= 3)[0]
        if (hjRed) {
            offer('wolong_huoji', 42, ['burst'], () => useSkill('wolong_huoji', [inRangeFoes[0].index], [hjRed.id]))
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
    // 先著（闪张郃·魏）：弃非伤害牌视为无次数限制的【杀】，每个类型限一次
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
                () => useSkill('shanzhanghe_xianzhu', [xzFoe.index], [xzCard.id]))
        }
    }
    // 整兵（闪张辽·群）：重铸废牌，按牌名换手牌上限 / 摸牌 / 额外出牌阶段
    if (knowsSkill(active, 'shanzhangliao_zhengbing') && skillKingdomAllowed(active, 'shanzhangliao_zhengbing')
        && (active.zhengbinCount ?? 0) < 3 && hand.length >= 3) {
        const zbJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (zbJunk && keepValue(zbJunk) <= 60) {
            offer('skill:zhengbing', 36, ['value'],
                () => useSkill('shanzhangliao_zhengbing', [], [zbJunk.id]))
        }
    }
    // 选备（杨艳）：令目标用区域内一张牌当【杀】杀自己，未受伤摸1张、受伤摸2张
    const xbPhaseKey = `${state.turnSerial}:${state.turnPhase}`
    if (knowsSkill(active, 'yangyan_xuanbei') && active.xuanbeiPhaseKey !== xbPhaseKey
        && (active.hp >= 2 || hand.some(isDodge))) {
        const xbFoe = [...enemies]
            .filter(({ g }) => g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0)
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length))[0]
        if (xbFoe) {
            offer('skill:xuanbei', 44, ['value'], () => useSkill('yangyan_xuanbei', [xbFoe.index]))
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
        && active.ganggengPhaseKey !== `${state.turnSerial ?? 0}:${state.turnPhase}`) {
        const ggJunk = junkCardIds(hand, 2, active)
        const ggAlly = [...alliesButSelf].sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (ggJunk.length === 2 && ggAlly) {
            offer('skill:ganggeng', 30, ['value'],
                () => useSkill('tianfeng_shi_ganggeng', [ggAlly.index], ggJunk))
        }
    }
    // 崇信（羊祜）：各重铸一张废牌，纯换牌
    if (knowsSkill(active, 'yanghu_chongxin')
        && active.chongxinPhaseKey !== `${state.turnSerial ?? 0}:${state.turnPhase}`) {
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
        const scKey = `${state.turnSerial ?? 0}:${state.turnPhase}`
        const scSamePhase = active.sanchenPhaseKey === scKey
        const scUsed = scSamePhase ? (active.sanchenUsed ?? 0) : 0
        const scLimit = 1 + (scSamePhase ? (active.sanchenBonus ?? 0) : 0)
        const scForbidden = scSamePhase ? (active.sanchenForbidden ?? []) : []
        const scJunk = junkCardIds(hand, 3, active)
        if (scUsed < scLimit && scJunk.length === 3 && !scForbidden.includes(self)) {
            offer('skill:sanchen', 36, ['value'], () => useSkill('duyu_sanchen', [self]))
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
                            () => useSkill('duyu_pozhou', [pzTarget.index], [pzCard.id]))
                    }
                }
            }
        }
    }

    // 秉纪（赵俨-竞）：手牌同花色时，有敌人可杀就杀，否则治疗受伤队友
    if (knowsSkill(active, 'zhaoyan_jing_bingji') && hand.length > 0) {
        const bjSuit = hand[0].suit
        const bjSameSuit = hand.every((c) => c.suit === bjSuit)
        const bjKey = `${state.turnSerial ?? 0}:${state.turnPhase}`
        const bjUsed = active.bingjiPhaseKey === bjKey ? (active.bingjiSuits ?? []) : []
        if (bjSameSuit && !bjUsed.some((s) => String(s) === String(bjSuit))) {
            const bjFoe = inRangeFoes[0]
            const bjHurtAlly = [...alliesButSelf]
                .filter(({ g }) => g.hp < g.maxHp)
                .sort((a, b) => a.g.hp - b.g.hp)[0]
            if (bjFoe) {
                offer('skill:bingji_sha', 44, ['burst'], () => useSkill('zhaoyan_jing_bingji'))
            } else if (bjHurtAlly) {
                offer('skill:bingji_peach', 28, ['defense'], () => useSkill('zhaoyan_jing_bingji'))
            }
        }
    }
    // 盗书（蒋干）：本阶段未发动时，从手牌最多的敌人手里偷一张并赌花色
    if (knowsSkill(active, 'jianggan_daoshu')) {
        const dsKey = `${state.turnSerial ?? 0}:${state.turnPhase}`
        const dsFoe = [...enemies]
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (active.daoshuPhaseKey !== dsKey && dsFoe) {
            offer('skill:daoshu', 38, ['control'], () => useSkill('jianggan_daoshu'))
        }
    }
    // 嚣翻（彭羕）：X≤1 时惩罚只有弃判定区（或没有），牌堆底有可用牌就翻
    if (knowsSkill(active, 'pengyang_xiaofan')
        && active.xiaofanDisabledTurn !== (state.turnSerial ?? 0)
        && countTuishiFailures(state, active) < 3) {
        const xfX = xiaofanCategoryCount(state, active)
        const xfView = Math.min(xfX + 1, state.deck.length)
        const xfUsable = state.deck.slice(-xfView).some((c) => xiaofanCardUsable(state, active, c))
        if (xfX <= 1 && xfUsable) {
            offer('skill:xiaofan', 40, ['value'], () => useSkill('pengyang_xiaofan'))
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
    const viable = candidates.filter((option) => option.score > 0)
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
    // 门槛真正改变结论时才算「生效」：最高分够过门槛却被拦下，
    // 或者最高分本不够而过门槛后被放行。单纯读一次阈值不算改动。
    const bestFinal = ranked[0]?.final ?? -Infinity
    if (dc && passScore !== basePass
        && (bestFinal < basePass) !== (bestFinal < passScore)) {
        noteThresholdDecision('PASS_SCORE')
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
        const reps = pickMacroReps(
            ranked.map((entry) => ({
                item: entry,
                key: entry.option.key,
                final: entry.final,
                plans: entry.option.plans,
            })).filter((entry) => !!entry.item.option.act),
            passScore,
            topK ? 4 : 3,
            topK ? { perMacro: 2, spread: MACRO_REP_SPREAD } : {},
        )
        if (reps.length >= 2) {
            const tier = experimentOn(aiFaction, 'macro_pimc_deep')
                ? 'deep'
                : killWindow || underThreat ? 'critical' : 'normal'
            const budget = macroBudget(reps.length, tier)
            const plan = macroSearchPlan(reps.length, tier, experimentOn(aiFaction, 'macro_focus', true))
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
                    const value = rolloutAction(state, playerId, reps[index].entry.item.option.act!,
                        knownIds, seed, {
                            plies: budget.plies,
                            belief: true,
                            world,
                            consumeWorld: at === targets.length - 1,
                        })
                    if (value !== null) {
                        samplesByRep[index].push(value)
                        evaluated++
                    }
                }
            }
            const allTargets = reps.map((_, index) => index)
            for (let sample = 0; sample < plan.probeSamples; sample++) runSample(sample, allTargets)
            let targets = allTargets
            if (plan.focus > 0 && plan.focus < reps.length) {
                const coarse = reps
                    .map((rep, index) => ({
                        index,
                        score: macroScore(rep.entry.final, medianOf(samplesByRep[index])),
                    }))
                    .sort((a, b) => b.score - a.score || a.index - b.index)
                targets = coarse.slice(0, plan.focus).map((entry) => entry.index)
            }
            for (let sample = plan.probeSamples; sample < plan.samples; sample++) runSample(sample, targets)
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
            if (best.rep.entry.item.option !== baseTop.option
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
                plies: budget.plies,
                probe: plan.probeSamples,
                focus: plan.focus,
                samples: plan.samples,
                evaluated,
                steps: rolloutSteps,
                cloneCount: rolloutCloneCount,
                cloneMs: Math.round(rolloutCloneMs * 10) / 10,
                elapsedMs: Date.now() - searchStarted,
                baseKey: baseTop.option.key,
                bestKey: best.rep.entry.key,
                chosenKey: chosenOption.key,
                swapped,
                margin: Math.round(best.score - second.score),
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
                    return value === undefined ? 0 : Math.max(-20, Math.min(20, value / 10))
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
    for (const { option, final } of ranked) {
        if (final < passScore && option.key !== appliedForce) break
        if (option.run()) {
            // 只有强制规则真的被执行才算「干预生效」，run() 失败后落到别的动作不能计入
            const forceApplied = appliedForce === option.key ? appliedForce : null
            endDecision(dc, 'play', option.key, candidateRecords.map((record) => ({
                ...record,
                chosen: record.ruleId === option.key,
                final: record.ruleId === option.key ? Math.round(final) : undefined,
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
                    final: candidate === option ? Math.round(final) : undefined,
                    chosen: candidate === option,
                })),
                search: searchMeta,
            }
            return true
        }
    }
    endDecision(dc, 'play', 'PASS', candidateRecords, { plan, forced: null })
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
        /** 第一名与第二名的搜索分差 */
        margin: number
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
}

export interface DraftTrace {
    phase: 'pick' | 'deploy'
    candidates: Array<{ id: string; score: number; chosen?: boolean }>
    chosenId: string
}

let lastPlayTrace: PlayTrace | null = null
let lastSkillTrace: SkillTrace | null = null
let lastRespondTrace: RespondTrace | null = null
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

interface CollectedPlayOption {
    key: string
    score: number
    plans: PlanKind[]
    value: ActionEstimate
    run: () => unknown
}

let collectedPlayOptions: CollectedPlayOption[] | null = null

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
    // 花色偏好（急救的红牌、倾国的黑牌等）计入保留价值，先弃自己用不上的牌
    const scored = (c: Card) => keepValue(c) + suitAffinity(active, c)
    // 弃牌阶段的补丁层：每张手牌是一个候选，分数沿用保留价值（越低越先弃）。
    // 补丁可以按牌名 veto 某类牌（例如「保留全部【闪】」），或用 priority 改写价值。
    const dc = beginDecision(state, playerId, 'discard')
    const usePatch = dc ? hasHookRules(dc, 'discard') : false
    const ordered = [...active.hand].sort((a, b) => scored(a) - scored(b))
    const picked = usePatch && dc
        ? pickDiscardWithPatch(dc, ordered, excess, scored)
        : ordered.slice(0, excess)
    const ids = picked.map((c) => c.id)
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
function aiDraftRaw(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false

    if (state.phase === GamePhase.GENERAL_PICK) {
        if (state.pickState?.waitingForPickYield) {
            // 暖色方决定选将顺序：AI 总是选择先选
            if (aiFaction === Faction.WARM) {
                handlePickYield(state, Faction.WARM, false)
                return true
            }
            return false
        }
        if (currentPickFaction(state) !== aiFaction) return false
        const pick = state.pickState
        if (!pick) return false
        const taken = new Set([...pick.warmPicked, ...pick.coolPicked].map((g) => g.id))
        const candidates = pick.pool.filter((g) => !taken.has(g.id))
        if (candidates.length === 0) return false

        // 我方已选（用于补齐组合）与对手已选（用于抢人）
        const myPicked = aiFaction === Faction.WARM ? pick.warmPicked : pick.coolPicked
        const rivalPicked = aiFaction === Faction.WARM ? pick.coolPicked : pick.warmPicked

        let best = candidates[0]
        let bestScore = -Infinity
        const graded: Array<{ id: string; score: number }> = []
        for (const def of candidates) {
            // 武将本身强度 + 位置价值 + 己方配合 + 拆对方配合 + 阵容缺口
            const score = draftScore(def, myPicked, rivalPicked, {
                faction: aiFaction,
                pickStep: pick.pickStep,
            }).total
            graded.push({ id: def.id, score: Math.round(score) })
            if (score > bestScore) {
                bestScore = score
                best = def
            }
        }
        setDraftTrace({
            phase: 'pick',
            candidates: graded.map((g) => ({ ...g, chosen: g.id === best.id })),
            chosenId: best.id,
        })
        return !('error' in localPickGeneral(state, aiFaction, best.id))
    }

    if (state.phase === GamePhase.DEPLOY) {
        const deployed = state.generals.some((g) => g.playerId === playerId)
        if (deployed) return false
        const pick = state.pickState
        if (!pick) return false
        const picked = aiFaction === Faction.WARM ? pick.warmPicked : pick.coolPicked
        if (picked.length < 3) return false

        const rivalPicked = aiFaction === Faction.WARM ? pick.coolPicked : pick.warmPicked
        const ctx = { faction: aiFaction, pickStep: 16, team: picked, rival: rivalPicked }
        // 阵容按位置选：三人与座次一起枚举，只按位置适配取最优。
        // 先加武将强度会把“选哪三人”退化成先挑三个最强的、再排主帅和边锋。
        const ranked = rankDeployments(picked, ctx, (def, position, groupCtx) =>
            positionScore(def, position, groupCtx).total)
        const best = ranked[0]
        if (!best) return false
        const { commander, flankA, flankB } = best.assignment
        if (!commander || !flankA || !flankB) return false
        const seatScore = (id: string) => {
            const seat = best.positions.find((p) => best.assignment[p.position]?.id === id)
            return seat ? Math.round(seat.total) : 0
        }
        setDraftTrace({
            phase: 'deploy',
            candidates: picked.map((g) => ({
                id: g.id,
                score: seatScore(g.id),
                chosen: g.id === commander.id,
            })),
            chosenId: commander.id,
        })
        return !('error' in localDeployGenerals(state, aiFaction, commander.id, flankA.id, flankB.id))
    }

    return false
}

/**
 * AI 推进一步。返回是否真的执行了动作，供本地驱动循环判断是否继续。
 */

/** 选将/部署阶段的 AI 行为 */
export function aiDraft(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const dc = beginDecision(state, playerId, 'draft')
    const progressed = aiDraftRaw(state, playerId)
    if (progressed && dc) {
        const pick = state.pickState
        endDecision(dc, 'draft', 'draft', [], {
            phase: String(state.phase),
            picked: pick ? [...pick.warmPicked, ...pick.coolPicked].map((g) => g.id) : [],
        })
    }
    return progressed
}

/** 带选项的技能提示：按收益挑选选项 action */
function pickSkillOption(
    state: GameState,
    self: GeneralView | undefined,
    playerId: string,
    skillId: string,
    options: { action: string; label: string }[],
    ctx: Record<string, any>,
): string {
    const chosen = pickSkillOptionRaw(state, self, playerId, skillId, options, ctx)
    lastSkillTrace = { skillId, options: options.map((o) => o.action), chosen }
    const dc = beginDecision(state, playerId, 'skill')
    endDecision(dc, 'skill', `skill:${skillId}:${chosen}`,
        options.map((option) => ({ ruleId: option.action })),
        { skillId })
    return chosen
}

/**
 * 技能选项的兜底：能放弃就放弃。
 *
 * 选项顺序由引擎侧给出，AI 无从预知，旧实现直接取第一个 —— 遇到「把牌交给对手」
 * 「替敌方目标发动」这类排在第一位的选项就会主动送收益。放弃永远不会自伤，所以只在
 * 没有任何可放弃项时才退回第一个选项。
 */
function safeSkillFallback(
    options: { action: string; label: string }[],
    fallback = 'decline',
): string {
    const decline = options.find((o) => o.action === 'decline' || o.action === 'cancel')
    return decline?.action ?? options[0]?.action ?? fallback
}

function pickSkillOptionRaw(
    state: GameState,
    self: GeneralView | undefined,
    playerId: string,
    skillId: string,
    options: { action: string; label: string }[],
    ctx: Record<string, any>,
): string {
    const has = (a: string) => options.some((o) => o.action === a)
    // 帝力（神孙权）：尽量多失去技能（引擎优先失去驭衡的临时技能），换取圣质/权道/持纲
    if (skillId === 'sunquan_shen_dianli') {
        for (const pick of ['dianli_3', 'dianli_2', 'dianli_1']) {
            if (has(pick)) return pick
        }
        return 'dianli_0'
    }
    // 十计（周不疑）：优先声明伤害类锦囊，其余按收益排序
    if (skillId === 'zhoubuyi_shiji') {
        for (const name of [
            TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.DUEL,
            TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD, TrickCardName.DISMANTLE,
            TrickCardName.STEAL, TrickCardName.IRON_CHAIN, TrickCardName.HARVEST,
            TrickCardName.PEACH_GARDEN,
        ]) {
            if (has(name)) return name
        }
        return 'decline'
    }
    // 四论（周不疑）：能置于场上就置于场上，否则沉底避免资敌
    if (skillId === 'zhoubuyi_silun_place') {
        if (has('field')) return 'field'
        if (has('bottom')) return 'bottom'
        return has('top') ? 'top' : safeSkillFallback(options)
    }
    // 离叛（承许攸）：变更到同势力角色最多的势力，摸牌数与后续反噬人数都由它决定
    if (skillId === 'xuyou_cheng_lipan') {
        let best = 'decline'
        let bestCount = -1
        for (const opt of options) {
            if (opt.action === 'decline') continue
            const count = state.generals.filter(g => g.alive && kingdomOf(g) === opt.action).length
            if (count > bestCount) {
                bestCount = count
                best = opt.action
            }
        }
        return best
    }
    // 玄注（陆凯）：优先伤害与控制，其次补牌，最后才是回复手段
    if (skillId === 'lukai_xuanzhu_name') {
        if (self && self.hp <= 1 && has(BasicCardName.PEACH)) return BasicCardName.PEACH
        const order: string[] = [
            BasicCardName.ATTACK, TrickCardName.DUEL, TrickCardName.STEAL, TrickCardName.DISMANTLE,
            TrickCardName.FIRE_ATTACK, TrickCardName.DRAW_TWO, TrickCardName.BORROW_SWORD,
            BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH, BasicCardName.PEACH, BasicCardName.WINE,
        ]
        for (const name of order) {
            if (has(name)) return name
        }
        return safeSkillFallback(options)
    }
    // 文灿（郤正）：被点名者手牌富余时弃两张，否则直接放行（只让郤正打得更远）
    if (skillId === 'xizheng_wenkan') {
        const spare = (self?.hand.length ?? 0) - (self?.hp ?? 0)
        if (has('discard') && spare >= 2) return 'discard'
        if (has('allow')) return 'allow'
        return safeSkillFallback(options)
    }
    // 佐军（谋沮授）：体力充裕时失去1点体力强行用牌，否则标记蓄牌
    if (skillId === 'jushou_mou_zuojun_choose') {
        return self && self.hp >= 3 ? 'use' : 'tag'
    }
    if (skillId === 'lvbu_jing_zhanshen') {
        // 战神：优先伤害与多目标，其次多摸牌，最后才是多出一杀
        for (const pick of ['2', '3', '4', '1']) {
            if (has(pick)) return pick
        }
        return 'decline'
    }
    if (skillId === 'ganning_jing_fenwei' || skillId === 'ganning_jie_fenwei') {
        // 伤害锦囊保住己方；桃园/五谷让敌方拿不到增益；其余多目标锦囊也按保护己方处理
        const fenweiTrick = ctx.fenweiTrickName as string | undefined
        const beneficial = fenweiTrick === TrickCardName.PEACH_GARDEN || fenweiTrick === TrickCardName.HARVEST
        for (const opt of options) {
            if (opt.action === 'decline') continue
            const g = state.generals[Number(opt.action)]
            if (!g) continue
            const friendly = !isEnemy(state, g, playerId)
            if (beneficial ? !friendly : friendly) return opt.action
        }
        return 'decline'
    }
    // 善刀（田畴）：取牌时优先搬走目标的关键装备，没有再随机取手牌
    if (skillId === 'tianchou_shandao_pick') {
        const sdTarget = state.generals[((ctx.shandaoQueue as number[] | undefined)?.[0]) ?? -1]
        if (sdTarget) {
            const sdEquips = options
                .filter((o) => o.action.startsWith('equip:'))
                .map((o) => ({ o, card: Object.values(sdTarget.equip).find((c) => c?.id === o.action.slice(6)) }))
                .filter((x): x is { o: { action: string; label: string }; card: Card } => !!x.card)
                .sort((a, b) => equipCardValue(b.card) - equipCardValue(a.card))
            if (sdEquips.length > 0) return sdEquips[0].o.action
        }
        return has('hand') ? 'hand' : options[0]?.action ?? 'decline'
    }
    // 执义（张翼）：结束阶段优先受伤时【桃】，其次对敌人视为【杀】；【酒】在此阶段没有出杀机会，改摸牌
    if (skillId === 'zhangyi_yiyi') {
        if (has('use:peach') && self && self.hp < self.maxHp) return 'use:peach'
        const yiyiFoeInRange = self && virtualSlashTargetIndices(state, self)
            .some(i => isEnemy(state, state.generals[i], playerId)
                && getAttackRange(self, state.generals[i], state.generals).inRange)
        if (yiyiFoeInRange) {
            for (const slashName of ['use:fire_slash', 'use:thunder_slash', 'use:attack']) {
                if (has(slashName)) return slashName
            }
        }
        return has('draw') ? 'draw' : safeSkillFallback(options, 'draw')
    }
    const slack = options.length > 0 && options[options.length - 1].action === 'draw'
    // 渐专（谋曹爽）：能拆到牌就先拆敌人，否则摸牌
    if (skillId === 'caoshuang_mou_jianzhuan') {
        const jzX = Math.max(1, (ctx.jianzhuanX as number) ?? 1)
        const richestFoe = state.generals
            .filter(g => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.hand.length - a.hand.length)[0]
        if (has('jianzhuan_1') && richestFoe && richestFoe.hand.length >= jzX) return 'jianzhuan_1'
        if (has('jianzhuan_2')) return 'jianzhuan_2'
        if (has('jianzhuan_3')) return 'jianzhuan_3'
        if (has('jianzhuan_4')) return 'jianzhuan_4'
        return 'decline'
    }
    // 覆斗（谋曹爽）：摸牌项直接发动；失去体力项只在体力充足时做
    if (skillId === 'caoshuang_mou_fudou') {
        if (!has('confirm')) return safeSkillFallback(options)
        if ((ctx.fudouMode as string) === 'loseHp' && self && self.hp <= 1) return 'decline'
        return 'confirm'
    }
    // 百出（族荀攸）：受伤时回复体力，否则摸一张
    if (skillId === 'xunyou_zu_baichu_choice') {
        if (has('heal') && self && self.hp < self.maxHp) return 'heal'
        return has('draw') ? 'draw' : safeSkillFallback(options)
    }
    // 蹈节（族荀攸 / 族荀采 / 族荀谌）：高血线先崩血保住【蹈节】；1-2 血时优先失去【蹈节】，避免丢掉主技能
    if (skillId === 'xunyou_zu_daojie' || skillId === 'xuncai_zu_daojie' || skillId === 'xunchen_zu_daojie') {
        if (self && self.hp <= 2 && has('loseSkill')) return 'loseSkill'
        if (has('loseHp')) return 'loseHp'
        return safeSkillFallback(options)
    }
    // 烈誓（族荀采）：优先执行没有损失的项；都不免费时在体力充足时废除判定区
    if (skillId === 'xuncai_zu_lieshi' || skillId === 'xuncai_zu_lieshi_choice') {
        const dodgeCount = (self?.hand ?? []).filter(c => c.name === BasicCardName.DODGE).length
        const slashCount = (self?.hand ?? []).filter(isSlash).length
        if (has('lieshi_dodge') && dodgeCount === 0) return 'lieshi_dodge'
        if (has('lieshi_slash') && slashCount === 0) return 'lieshi_slash'
        if (has('lieshi_dodge') && has('lieshi_slash')) {
            return dodgeCount <= slashCount ? 'lieshi_dodge' : 'lieshi_slash'
        }
        if (has('lieshi_judge') && self && self.hp > 1) return 'lieshi_judge'
        return safeSkillFallback(options)
    }
    // 追命（转马超）：二选一声明颜色，默认声明红色（引擎按展示牌颜色判定是否命中）
    if (skillId === 'machao_zhuan_zhuiming') {
        if (has('red')) return 'red'
        if (has('black')) return 'black'
        return 'decline'
    }
    // 镇卫（文聘）：默认“转移并摸一张”，仅在自身可能被打穿或此牌不宜接手时改为无效。
    // 条件表对齐上游 QSanguosha sp-ai.lua 的 ai_skill_choice.spzhenwei。
    if (skillId === 'wenpin_zhenwei') {
        const zwCaster = state.generals[(ctx.zhenweiCasterIndex as number) ?? -1]
        const zwTarget = state.generals[(ctx.zhenweiTargetIndex as number) ?? -1]
        if (!self || !zwCaster?.alive || !zwTarget?.alive) return 'decline'
        if (!isEnemy(state, zwCaster, playerId) || isEnemy(state, zwTarget, playerId)) return 'decline'
        const zwCard = zwCaster.hand.find((c) => c.id === ctx.zhenweiCardId)
        const zwSlash = !!zwCard && isSlash(zwCard)
        const zwJink = self.hand.some(isDodge) || knowsSkill(self, 'zhaoyun_longdan')
        const zwBurstCaster = (getGeneralById(zwCaster.generalId)?.skills ?? [])
            .some((s) => /tieqi|wushuang|yijue|liegong|mengjin|qianxi/.test(s.id))
            && zwCaster.equip.weapon?.name !== EquipmentCardName.CROSSBOW
        const zwLethal = zwSlash && !zwJink && (zwBurstCaster || self.maxHp - self.hp > 0)
        const zwHandLock = zwCard?.name === TrickCardName.SUPPLY_SHORTAGE
            || (zwCard?.name === TrickCardName.OVERINDULGENCE && self.hand.length + 1 > self.hp)
        if (isWeak(self) || self.hand.length < 2 || zwLethal || zwHandLock) {
            return has('negate') ? 'negate' : 'decline'
        }
        return has('transfer') ? 'transfer' : has('negate') ? 'negate' : 'decline'
    }
    // 却敌（文鸯）：能打伤害时优先加伤；两项都选只在体力上限充足时做
    if (skillId === 'wenyang_quedi') {
        const qdTarget = state.generals[(ctx.quediTargetIndex as number) ?? -1]
        if (!qdTarget?.alive) return 'decline'
        const basics = self?.hand.filter(c => c.category === CardCategory.BASIC).length ?? 0
        if (has('both') && (self?.maxHp ?? 0) > 3 && basics > 0) return 'both'
        if (has('bonus') && basics > 0 && (qdTarget.hp <= 2 || qdTarget.hand.length <= 1)) return 'bonus'
        if (has('gain')) return 'gain'
        if (has('bonus')) return 'bonus'
        return 'decline'
    }
    // 义绝（界关羽）：令目标回复体力是代价，只对己方发动
    if (skillId === 'guanyu_jie_yijue_heal') {
        const yjHeal = state.generals[(ctx.yijueHealIndex as number) ?? -1]
        if (yjHeal?.alive && !isEnemy(state, yjHeal, playerId)) return 'heal'
        return 'decline'
    }
    // 素俭（邓芝）：超出手牌上限时才把本回合未获得的牌分给队友
    if (skillId === 'dengzhi_sujian') {
        if (!self) return 'decline'
        const sjEligible = (ctx.sujianEligibleIds as string[]) ?? []
        const overLimit = self.hand.length > self.hp
        const hasAlly = state.generals.some(g => g.alive && g !== self && !isEnemy(state, g, playerId))
        return sjEligible.length > 0 && overLimit && hasAlly ? 'sujian_give' : 'decline'
    }
    // 极略·集智（神司马懿）：1 枚“忍”换一张牌，直接选
    if (skillId === 'simayi_shen_jizhi') {
        return has('jizhi') ? 'jizhi' : 'decline'
    }
    // 评鉴（界许劭）：优先拿锁定技（自动生效），实在没有就选第一个访客技能
    if (skillId === 'xushao_jie_pingjian') {
        const pjjWanted = ['zhangfei_paoxiao', 'lvbu_wushuang', 'machao_mashu', 'pangde_mashu',
            'jiaxu_weimu', 'zhugeliang_kongcheng', 'caocao_jianxiong', 'zhaoyun_longdan']
        for (const want of pjjWanted) {
            const hit = options.find((o) => o.action.endsWith(`:${want}`))
            if (hit) return hit.action
        }
        return safeSkillFallback(options)
    }
    // 评鉴（界许劭）：移去该访客还能顺手摸一张，默认选它
    if (skillId === 'xushao_jie_pingjian_remove') {
        return has('removeSelf') ? 'removeSelf' : safeSkillFallback(options)
    }
    // 洛书版扩展（九）：新增武将的选项决策
    if (skillId === 'sunluyu_mumu') {
        if (has('discard') && self
            && state.generals.some(g => g.alive && g !== self && isEnemy(state, g, playerId) && equippedCards(g).length > 0)) {
            return 'discard'
        }
        if (has('gainArmor') && self && self.hand.filter(c => isSlash(c)).length <= 1) return 'gainArmor'
        return 'decline'
    }
    if (skillId === 'baoxin_yimou') {
        if (has('gainSlash')) return 'gainSlash'
        return 'decline'
    }
    if (skillId === 'chengyu_shefu') {
        const order = ['attack', 'dodge', 'peach', 'negate', 'duel', 'draw_two', 'steal', 'dismantle']
        for (const nm of order) {
            if (has(nm)) return nm
        }
        return safeSkillFallback(options)
    }
    if (skillId === 'shenlusu_tamo') {
        if (has('decline')) return 'decline'
        return safeSkillFallback(options)
    }
    if (skillId === 'sunchen_shi_nigu_give') {
        if ((self?.hand.length ?? 0) <= 2 && has('decline')) return 'decline'
        return has('give') ? 'give' : 'decline'
    }
    if (skillId === 'xunyu_jieming') {
        // 节命：选项1补牌幅度大时选1（目标手牌离体力上限越远越值），否则选2换自己摸一张
        const jmAllies = ((ctx.jiemingCandidates as number[]) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => g?.alive && !isEnemy(state, g, playerId))
        const jmGain = jmAllies.reduce((m, g) => Math.max(m, Math.min(g.maxHp, 5) - g.hand.length), 0)
        if (jmGain >= 2 && has('mode1')) return 'mode1'
        if (has('mode2')) return 'mode2'
        return safeSkillFallback(options)
    }
    if (skillId === 'chengyu_shefu_negate') {
        if ((self?.hand.length ?? 0) >= 1) return 'confirm'
        return 'decline'
    }
    // 急辩（谋蒋干）：手牌点数小才多摸；点数已经很大时只摸一张少减点
    if (skillId === 'jianggan_mou_jibian') {
        const maxVal = (self?.hand ?? []).reduce((m, c) => Math.max(m, c.value), 0)
        const pick = maxVal <= 5 ? '3' : maxVal <= 9 ? '2' : '1'
        return has(pick) ? pick : options[0]?.action ?? 'decline'
    }
    // 盗书（蒋干）：优先选其他角色明牌中最多花色的那张，猜中直接造成伤害
    if (skillId === 'jianggan_daoshu_suit') {
        const counts = new Map<string, number>()
        for (const idx of ((ctx.daoshuCandidates as number[]) ?? [])) {
            const g = state.generals[idx]
            if (!g?.alive) continue
            for (const c of g.hand) {
                if (!(g.revealedCardIds ?? []).includes(c.id)) continue
                counts.set(String(c.suit), (counts.get(String(c.suit)) ?? 0) + 1)
            }
        }
        let bestSuit = ''
        let bestCount = 0
        for (const [suit, n] of counts) {
            if (n > bestCount) { bestCount = n; bestSuit = suit }
        }
        if (bestSuit && has(bestSuit)) return bestSuit
        return options.find((o) => o.action === String(CardSuit.SPADE))?.action
            ?? options[0]?.action ?? 'decline'
    }
    // 秉纪（赵俨-竞）：有敌人可杀就选【杀】，否则治疗受伤队友
    if (skillId === 'zhaoyan_jing_bingji_choose') {
        const foeInRange = !!self && virtualSlashTargetIndices(state, self)
            .some((i) => isEnemy(state, state.generals[i], playerId)
                && getAttackRange(self, state.generals[i], state.generals).inRange)
        if (foeInRange && has('slash')) return 'slash'
        const hurtAlly = state.generals.some((g) => g.alive && g !== self
            && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
        if (hurtAlly && has('peach')) return 'peach'
        return safeSkillFallback(options)
    }
    // 嚣翻（彭羕）：X≤1 时只有弃判定区/无惩罚，选价值最高的一张；之后代价过大直接放弃
    if (skillId === 'pengyang_xiaofan_choose') {
        const x = (ctx.xiaofanX as number) ?? 0
        if (x > 1) return has('decline') ? 'decline' : safeSkillFallback(options)
        let best = 'decline'
        let bestScore = -1
        for (const opt of options) {
            if (opt.action === 'decline') continue
            const card = state.deck.find((c) => c.id === opt.action)
            if (!card) continue
            const score = keepValue(card)
            if (score > bestScore) { bestScore = score; best = opt.action }
        }
        return best
    }
    // 嚣翻（彭羕）响应：选项都已通过响应可用性筛选，挑价值最低的一张，保住更贵的牌
    if (skillId === 'pengyang_xiaofan_respond') {
        const ids = ((ctx.xiaofanCardIds as string[]) ?? []).filter(id => has(id))
        if (ids.length === 0) return has('decline') ? 'decline' : safeSkillFallback(options)
        let best = ids[0]
        let bestScore = Infinity
        for (const id of ids) {
            const card = state.deck.find(c => c.id === id)
            const score = card ? keepValue(card) : 0
            if (score < bestScore) { bestScore = score; best = id }
        }
        return best
    }
    switch (skillId) {
        // 灭计（李儒）：能交锦囊牌就交锦囊牌，否则弃两张
        case 'liru_mieji': {
            if (has('give_trick') && self) {
                const cheapTrick = self.hand.find((c) => c.category === CardCategory.TRICK
                    && c.name !== TrickCardName.NEGATE)
                if (cheapTrick) return 'give_trick'
            }
            if (has('discard_two')) return 'discard_two'
            return safeSkillFallback(options)
        }
        // 镇胆（闪赵云）：优先当【杀】，其次【桃】、【酒】
        case 'shanzhaoyun_zhendan_declare': {
            if (has('attack')) {
                const foeInRange = state.generals.some((g) =>
                    g.alive && g !== self && isEnemy(state, g, playerId)
                    && self && getAttackRange(self, g, state.generals).inRange)
                if (foeInRange) return 'attack'
            }
            if (has('peach') && self && self.hp < self.maxHp) return 'peach'
            return safeSkillFallback(options, 'attack')
        }
        // 述志（界曹操）：手牌够多且场上有可观看的目标时改【清正】，否则保留【奸雄】
        case 'caocao_jie_shuzhi': {
            const qzReady = !!self && self.hand.length >= 2
                && state.generals.some(g => g.alive && g !== self && g.hand.length > 0)
            if (has('qingzheng') && qzReady) return 'qingzheng'
            return has('jianxiong') ? 'jianxiong' : safeSkillFallback(options, 'jianxiong')
        }
        // 清正（界曹操）：弃自己最多的花色
        case 'caocao_jie_qingzheng': {
            if (!self) return safeSkillFallback(options)
            let best = safeSkillFallback(options)
            let bestCount = -1
            for (const o of options) {
                const count = self.hand.filter(c => c.suit === o.action).length
                if (count > bestCount) { bestCount = count; best = o.action }
            }
            return best
        }
        // 清正：弃对手最多的花色
        case 'caocao_jie_qingzheng_pick': {
            const qzOther = state.generals[(ctx.qingzhengTargetIndex as number) ?? -1]
            if (!qzOther) return safeSkillFallback(options)
            let best = safeSkillFallback(options)
            let bestCount = -1
            for (const o of options) {
                const count = qzOther.hand.filter(c => c.suit === o.action).length
                if (count > bestCount) { bestCount = count; best = o.action }
            }
            return best
        }
        // 下书（阚泽）：拿更多的一张
        case 'kanze_xiashu_gain': {
            const xsTarget = state.generals[(ctx.xiashuTargetIndex as number) ?? -1]
            if (!xsTarget) return safeSkillFallback(options)
            const shown = new Set((ctx.xiashuShownIds as string[]) ?? [])
            const shownCount = xsTarget.hand.filter(c => shown.has(c.id)).length
            const hiddenCount = xsTarget.hand.length - shownCount
            if (has('hidden') && hiddenCount > shownCount) return 'hidden'
            return has('shown') ? 'shown' : safeSkillFallback(options)
        }
        case 'caoxiu_qingxi': {
            const need = Math.max(1, (ctx.qingxiCount as number) ?? 1)
            const junk = self ? self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c)).length : 0
            if (has('discard') && junk >= need) return 'discard'
            return has('damage') ? 'damage' : 'discard'
        }
        case 'fazheng_enyuan': {
            if (has('give') && self && self.hand.length > 0) return 'give'
            return has('loseHp') ? 'loseHp' : 'give'
        }
        case 'quancong_yaoming_equal': {
            const equalTarget = state.generals[(ctx.yaomingTargetIndex as number) ?? -1]
            if (has('discard') && equalTarget && isEnemy(state, equalTarget, playerId)) return 'discard'
            return has('draw') ? 'draw' : 'discard'
        }
        case 'quancong_yaoming_free':
            return has('yaoming') ? 'yaoming' : safeSkillFallback(options)
        case 'luji_yili': {
            if (has('orange')) return 'orange'
            return has('loseHp') ? 'loseHp' : 'orange'
        }
        case 'handang_jiefan': {
            const target = state.generals[(ctx.jiefanTargetIndex as number) ?? -1]
            const enemy = !!target && isEnemy(state, target, playerId)
            if (has('discard') && enemy && target?.equip?.weapon) return 'discard'
            return has('draw') ? 'draw' : 'discard'
        }
        case 'haozhao_zhengu': {
            const owner = state.generals[(ctx.zhenguOwnerIndex as number) ?? -1]
            if (!self || !owner) return has('draw') ? 'draw' : 'discard'
            return self.hand.length <= owner.hand.length ? 'draw' : 'discard'
        }
        case 'liubei_jie_rende_use': {
            const foeInRange = !!self && state.generals.some((g) =>
                g.alive && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            if (has('peach') && self && self.hp < self.maxHp) return 'peach'
            if (has('attack') && foeInRange) return 'attack'
            if (has('wine') && self && self.hand.some((c) => isSlash(c))) return 'wine'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'jushou_jie_jianying_use': {
            const jyFoeInRange = !!self && state.generals.some((g) =>
                g.alive && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            const jyChainedFoe = !!self && state.generals.some((g) => g.alive && g.chained
                && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            const jyVineFoe = !!self && state.generals.some((g) => g.alive && isEnemy(state, g, playerId)
                && g.equip?.armor?.name === EquipmentCardName.VINE
                && getAttackRange(self, g, state.generals).inRange)
            if (has('fire_slash') && (jyChainedFoe || jyVineFoe)) return 'fire_slash'
            if (has('thunder_slash') && jyChainedFoe) return 'thunder_slash'
            if (has('attack') && jyFoeInRange) return 'attack'
            if (has('peach') && self && self.hp <= 2) return 'peach'
            if (has('wine') && self && self.hand.some((c) => isSlash(c))) return 'wine'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'zumao_juedi': {
            return has('draw') ? 'draw' : safeSkillFallback(options, 'draw')
        }
        case 'jiangwan_jing_shengxi': {
            const sxTarget = state.generals[(ctx.shengxiTargetIndex as number) ?? -1]
            const sxLost = (ctx.shengxiCount as number) ?? 0
            if (sxTarget?.alive && !isEnemy(state, sxTarget, playerId)
                && (sxTarget.hp <= 2 || sxLost <= 2)) return 'confirm'
            return 'decline'
        }
        case 'jiangwan_jing_shoucheng': {
            const scTarget = state.generals[(ctx.shouchengTargetIndex as number) ?? -1]
            return scTarget?.alive && !isEnemy(state, scTarget, playerId) ? 'confirm' : 'decline'
        }

        case 'jiaozhao_declare': {
            const owner = state.generals[(ctx.jiaozhaoOwnerIndex as number) ?? -1]
            const friendly = !!owner && !isEnemy(state, owner, playerId)
            // 界郭皇后：由自己声明，按手牌与场面挑最合用的牌名
            if (owner && owner === self) {
                const lostHp = owner.maxHp - owner.hp
                const foeInRange = state.generals.some((g) =>
                    g.alive && isEnemy(state, g, playerId)
                    && getAttackRange(owner, g, state.generals).inRange)
                const chainedFoe = state.generals.some(g => g.alive && g.chained
                    && isEnemy(state, g, playerId))
                const vineFoe = state.generals.some(g => g.alive && isEnemy(state, g, playerId)
                    && g.equip?.armor?.name === EquipmentCardName.VINE)
                if (lostHp > 0 && has('peach') && !owner.hand.some(isPeach)) return 'peach'
                if (has('fire_slash') && (vineFoe || chainedFoe)) return 'fire_slash'
                if (has('thunder_slash') && chainedFoe) return 'thunder_slash'
                if (foeInRange && has('attack')) return 'attack'
                if (has('draw_two')) return 'draw_two'
                if (foeInRange && has('dismantle')) return 'dismantle'
                if (has('wine') && owner.hand.some(isSlash)) return 'wine'
                if (lostHp > 0 && has('peach')) return 'peach'
                if (foeInRange && has('duel')) return 'duel'
                return has('decline') ? 'decline' : (options[0]?.action ?? 'attack')
            }
            if (friendly) {
                if (has('dodge')) return 'dodge'
                if (has('peach')) return 'peach'
            }
            if (has('wine')) return 'wine'
            return options[0]?.action ?? 'dodge'
        }
        case 'chengpu_jie_lihuo_cost': {
            const junk = self ? self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c)).length : 0
            if (has('discard') && junk > 0) return 'discard'
            if (has('loseHp') && (self?.hp ?? 1) > 1) return 'loseHp'
            return has('discard') ? 'discard' : 'loseHp'
        }
        case 'caoxiu_jie_qingxi_use': {
            const qxIdx = (ctx.qingxiTargetIndices as number[]) ?? []
            const qxFoes = qxIdx.map(i => state.generals[i]).filter(g => g?.alive && isEnemy(state, g, playerId))
            if (qxFoes.length === 0) return 'decline'
            if (!ctx.qingxiHasWeapon) return 'activate'
            // 有武器：两项都执行，代价是弃置武器
            const weapon = self?.equip?.weapon
            const weakWeapon = !weapon || keepValue(weapon) <= 60
            const lethal = qxFoes.some(g => g.hp <= 1)
            return weakWeapon || lethal ? 'activate' : 'decline'
        }
        case 'caoxiu_jie_qingxi': {
            const qxTarget = state.generals[(ctx.qingxiJieTargetIndex as number) ?? -1]
            if (has('both')) return 'both'
            const need = Math.max(1, (ctx.qingxiCount as number) ?? 1)
            const canDiscard = !!qxTarget && qxTarget.hand.length >= need
            const lethal = !!qxTarget && qxTarget.hp <= 1
            if (has('damage') && (lethal || !canDiscard)) return 'damage'
            return has('discard') ? 'discard' : 'damage'
        }
        case 'caifuren_jie_qieting': {
            const jqEnding = state.generals[(ctx.endingIndex as number) ?? -1]
            if (has('both')) return 'both'
            if (has('equip') && jqEnding && equippedCards(jqEnding).length > 0
                && isEnemy(state, jqEnding, playerId)) return 'equip'
            return has('draw') ? 'draw' : 'equip'
        }
        case 'wangyi_jie_zhenlie_choice': {
            const zlSrc = state.generals[(ctx.zhenlieSourceIndex as number) ?? -1]
            const canGain = !!zlSrc && isEnemy(state, zlSrc, playerId)
                && (zlSrc.hand.length > 0 || equippedCards(zlSrc).length > 0)
            if (has('gain') && canGain) return 'gain'
            return has('miji') ? 'miji' : 'gain'
        }
        case 'gongsunyuan_huaiyi': {
            const red = (ctx.hyRed as number) ?? 0
            const black = (ctx.hyBlack as number) ?? 0
            if (red === 0 && has('black')) return 'black'
            if (black === 0 && has('red')) return 'red'
            if (red === 1 && has('red')) return 'red'
            if (black === 1 && has('black')) return 'black'
            return red <= black ? 'red' : 'black'
        }
        case 'caifuren_qieting': {
            const ending = state.generals[(ctx.endingIndex as number) ?? -1]
            if (has('equip') && ending && equippedCards(ending).length > 0) return 'equip'
            return has('draw') ? 'draw' : 'equip'
        }
        case 'caifuren_xianzhou': {
            const chooser = state.generals[(ctx.xianzhouChooserIndex as number) ?? -1]
            const hasEnemyInRange = !!chooser && state.generals.some((g) =>
                g.alive && isEnemy(state, g, playerId) && getAttackRange(chooser, g, state.generals).inRange)
            if (has('damage') && hasEnemyInRange) return 'damage'
            return has('heal') ? 'heal' : 'damage'
        }
        case 'fazheng_xuanhuo': {
            if (slack && has('gain')) return 'gain'
            if (has('slash') && self && self.hand.some((c) => isSlash(c))) return 'slash'
            return has('gain') ? 'gain' : 'slash'
        }
        case 'xiahouyuan_shensu_jie': {
            if (has('all') && !self?.equip?.armor) return 'one_two'
            if (has('one')) return 'one'
            return safeSkillFallback(options)
        }
        case 'dongzhuo_banghuai': {
            const next = self ? pickBanghuaiChoice(self.hp, self.maxHp) : 'loseHp'
            return has(next) ? next : safeSkillFallback(options)
        }
        case 'sunxiu_yanzhu': {
            // 宴诛：优先弃一张手牌，没有手牌时才交出装备区
            if (has('discard') && (self?.hand.length ?? 0) > 0) return 'discard'
            return has('equip') ? 'equip' : safeSkillFallback(options)
        }
        case 'huangzhong_liegong': {
            return has('liegong') ? 'liegong' : safeSkillFallback(options)
        }
        case 'sp_sunshangxiang_liangzhu': {
            // 良助：回复者是己方就让它摸两张，否则自己摸一张
            const lzHealer = state.generals[(ctx.healerIndex as number) ?? -1]
            return lzHealer && !isEnemy(state, lzHealer, playerId)
                ? (has('target') ? 'target' : 'self')
                : (has('self') ? 'self' : 'target')
        }
        case 'liru_fencheng': {
            const need = Math.max(1, (ctx.fenchengNeed as number) ?? 1)
            const hand = self?.hand.length ?? 0
            if (has('discard') && hand > need) return 'discard'
            return has('damage') ? 'damage' : safeSkillFallback(options)
        }
        case 'xiahouyuan_shensu_jie_placeholder': return 'decline'
        // ══ 洛书版扩展（五）：新增武将选项 ══
        case 'zhonghui_zili': {
            // 自立（觉醒技）：血有缺就回复，否则摸两张牌
            if (has('heal') && self && self.hp < self.maxHp) return 'heal'
            return has('draw') ? 'draw' : (has('heal') ? 'heal' : 'decline')
        }
        case 'caozhang_jiangchi': {
            const next = pickJiangchiChoice(self?.hand ?? [], has('recast'), has('draw'))
            return has(next) ? next : safeSkillFallback(options)
        }
        case 'zhangsong_xiantu': {
            // 献图：只给己方；血够厚就给两张
            const xtTo = state.generals[(ctx.xiantuTargetIndex as number) ?? -1]
            if (!xtTo || !xtTo.alive || isEnemy(state, xtTo, playerId)) return 'decline'
            if (has('two') && (self?.hp ?? 3) >= 2) return 'two'
            return has('one') ? 'one' : 'decline'
        }
        case 'zhuran_danshou': {
            const dsT = state.generals[(ctx.danshouTargetIndex as number) ?? -1]
            return pickDanshouChoice(
                options,
                !!dsT && isEnemy(state, dsT, playerId),
                dsT?.hp ?? 0,
                (self?.hand.length ?? 0) + equippedCards(self).length,
            )
        }
        case 'zhangchunhua_jianmie': {
            const jmRed = self ? self.hand.filter(isRedCard).length : 0
            const jmBlack = self ? self.hand.filter(isBlackCard).length : 0
            const jmHasSlash = (self?.hand ?? []).some(isSlash)
            const jmMore = jmRed >= jmBlack ? 'red' : 'black'
            const jmFewer = jmRed <= jmBlack ? 'red' : 'black'
            // 手里有【杀】时尽量弃得多（弃牌多的一方发起【决斗】）
            return jmHasSlash ? jmMore : jmFewer
        }
        case 'zhangchunhua_jianmie_opp': {
            // 同时选色：看不到张春华选了什么，只按自己手牌决定弃多还是弃少
            const jmMyRed = self ? self.hand.filter(isRedCard).length : 0
            const jmMyBlack = self ? self.hand.filter(isBlackCard).length : 0
            const jmMySlash = (self?.hand ?? []).some(isSlash)
            if (jmMySlash) return jmMyRed >= jmMyBlack ? 'red' : 'black'
            return jmMyRed <= jmMyBlack ? 'red' : 'black'
        }
        case 'zhonghui_paiyi': {
            const pyT = state.generals[(ctx.paiyiTargetIndex as number) ?? -1]
            if (pyT && isEnemy(state, pyT, playerId)) return has('damage') ? 'damage' : 'draw'
            return has('draw') ? 'draw' : 'damage'
        }
        case 'zhangzhao_guzheng': {
            // 固政：交还点数最低的一张给对方，自己留下更好的牌
            const gzOrder = (ctx.guzhengOrderedIds as string[]) ?? []
            for (const id of gzOrder) {
                const gzHit = options.find((o) => o.action === `return:${id}`)
                if (gzHit) return gzHit.action
            }
            return safeSkillFallback(options)
        }
        // ══ 新增武将（田畴 / 高览 / 崔琰 / 张翼）══
        case 'gaolan_jungong': {
            // 峻攻：手里废牌多于代价 +2 时弃牌，否则体力充足就失去体力
            const jgCost = (ctx.jungongCost as number) ?? 1
            const jgPool = self ? [...self.hand, ...equippedCards(self)] : []
            if (has('discard') && jgPool.length > jgCost + 2) return 'discard'
            if (has('loseHp') && (self?.hp ?? 0) > jgCost + 1) return 'loseHp'
            if (has('discard')) return 'discard'
            return has('loseHp') ? 'loseHp' : 'decline'
        }
        case 'zhangyi_yiyi': {
            // 执义：能斩杀就用【杀】；受伤就用【桃】；否则摸一张牌
            const slashOpt = options.find((o) => o.action === 'use:attack'
                || o.action === 'use:fire_slash' || o.action === 'use:thunder_slash')
            const killable = !!slashOpt && !!self && state.generals.some((g) =>
                g.alive && g !== self && isEnemy(state, g, playerId) && g.hp <= 1
                && getAttackRange(self, g, state.generals).inRange)
            if (killable && slashOpt) return slashOpt.action
            if (has('use:peach') && self && self.hp < self.maxHp) return 'use:peach'
            return has('draw') ? 'draw' : safeSkillFallback(options)
        }
        case 'cuiyan_yajun_place': {
            // 雅俊：把点数更大的那张拼点牌放到牌堆顶（下一步自己摸到）
            let bestAction: string | undefined
            let bestValue = -1
            for (const opt of options) {
                if (!opt.action.startsWith('place:')) continue
                const card = state.discard.find((c) => c.id === opt.action.slice(6))
                if (card && card.value > bestValue) {
                    bestAction = opt.action
                    bestValue = card.value
                }
            }
            return bestAction ?? (has('decline') ? 'decline' : safeSkillFallback(options))
        }
        // ══ 族陈群 / 族陈泰 ══
        case 'chenqun_zu_gezhi_give': {
            // 革制分配：手牌没超上限就留给自己，否则给手牌最少的队友
            const ownIdx = self ? state.generals.findIndex((g) => g.generalId === self.generalId) : -1
            const gzAllies = state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g, idx }) => g.alive && g.playerId === playerId && idx !== ownIdx)
                .sort((a, b) => a.g.hand.length - b.g.hand.length)
            if (ownIdx >= 0 && has(`give_${ownIdx}`)
                && (self?.hand.length ?? 0) <= (self?.hp ?? 3)) return `give_${ownIdx}`
            const gzPick = gzAllies.find(({ idx }) => has(`give_${idx}`))
            if (gzPick) return `give_${gzPick.idx}`
            return has('give_none') ? 'give_none' : safeSkillFallback(options)
        }
        case 'chen_zu_shize': {
            // 士则：优先给有【杀】的己方角色，其次给自己
            const szOwn = self ? state.generals.findIndex((g) => g.generalId === self.generalId) : -1
            const szAllies = options
                .map((o) => ({ o, idx: Number(o.action.replace('shize_', '')) }))
                .filter(({ idx }) => Number.isInteger(idx) && state.generals[idx]?.alive
                    && state.generals[idx].playerId === playerId)
            const szBlade = szAllies.find(({ idx }) => (state.generals[idx].hand ?? []).some((c) => isSlash(c)))
            if (szBlade) return szBlade.o.action
            const szSelf = szAllies.find(({ idx }) => idx === szOwn)
            if (szSelf) return szSelf.o.action
            return szAllies[0]?.o.action ?? safeSkillFallback(options)
        }
        case 'chentai_zu_dongxu_choice': {
            // 动虚：手里有【杀】就令被抵消的【杀】依然造成伤害，否则视为使用【闪】
            if ((self?.hand ?? []).some((c) => isSlash(c)) && has('pierce')) return 'pierce'
            return has('dodge') ? 'dodge' : safeSkillFallback(options)
        }
        // ══ 乱斗池：张翼-竞 / 成济 / 钟琰 ══
        case 'zhangyi_jing_kangrui': {
            // 亢锐：己方（含自己）受伤就回复，敌人受伤只赚一张牌时宁可放弃
            const krTarget = state.generals[(ctx.kangruiTargetIndex as number) ?? -1]
            if (!krTarget?.alive) return 'decline'
            if (isEnemy(state, krTarget, playerId)) return 'decline'
            if (krTarget.hp < krTarget.maxHp && has('heal')) return 'heal'
            return has('bonus') ? 'bonus' : 'decline'
        }
        case 'chengji_chuming_end': {
            // 畜鸣：优先当过河拆桥拆掉伤害来源的牌，避免把【杀】送回去
            return has('guohe') ? 'guohe' : safeSkillFallback(options)
        }
        case 'zhongyan_bolan_pick': {
            // 博览：优先能直接变现（换牌/偷牌/拆牌）的技能
            for (const pick of ['sunquan_zhiheng', 'liubei_rende', 'zhangliao_tuxi',
                'ganning_qixi', 'xunyu_quhu', 'caorui_mingjian', 'zhouyu_fanjian',
                'taishici_tianyi', 'jiangwei_tiaoxin']) {
                if (has(pick)) return pick
            }
            return options[0]?.action ?? 'decline'
        }
        // ══ 乱斗池（2026-11-16）：周处 / 羊祜 / 势田丰 ══
        case 'zhouchu_shanduan_draw':
        case 'zhouchu_shanduan_range':
        case 'zhouchu_shanduan_sha':
        case 'zhouchu_shanduan_limit':
            // 善断：本阶段数值总取可选池里最大的一项
            return options[options.length - 1]?.action ?? safeSkillFallback(options)
        case 'zhouchu_yilie_pick': {
            // 义烈：受伤先当【桃】，其次当【杀】，最后才当【酒】
            if (self && self.hp < self.maxHp && has('peach')) return 'peach'
            if (has('sha')) return 'sha'
            return has('wine') ? 'wine' : safeSkillFallback(options)
        }
        case 'yanghu_huaiyuan_option': {
            // 怀远：目标手牌已经很多时加手牌上限，否则直接摸一张
            const hyTarget = state.generals[(ctx.huaiyuanTargetIndex as number) ?? -1]
            if (has('limit') && hyTarget?.alive && hyTarget.hand.length >= 5) return 'limit'
            if (has('draw')) return 'draw'
            return safeSkillFallback(options, 'limit')
        }
        case 'tianfeng_shi_sijian': {
            // 死谏：己方回合摸两张；敌方回合给敌人挂“用牌后弃牌”的标记。
            // “背水”要失去体力且只在无濒死角色时可选，AI 不选。
            const current = state.generals[state.activeGeneralIndex]
            const friendlyTurn = !!current && !isEnemy(state, current, playerId)
            if (friendlyTurn) return has('opt2') ? 'opt2' : safeSkillFallback(options)
            const markable = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
            if (has('opt1') && markable) return 'opt1'
            return has('opt2') ? 'opt2' : safeSkillFallback(options)
        }
        default:
            return safeSkillFallback(options)
    }
}

export function aiAct(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false
    lastRespondTrace = null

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
        // 分级响应：保护关键控制 > 挡致死一击 > 保关键牌 > 保主帅 > 抢节奏。
        // 己方使用的锦囊不主动无懈，只有被敌方无懈后才反制。
        const negateValue = negateScore({
            ownTrick,
            allyTarget,
            isCurrentlyNegated: !!nw.isCurrentlyNegated,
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
                { cardId: negateCard.id, generalIndex: negateOwner.index },
                negateValue >= negateThreshold,
                Math.abs(negateValue - negateThreshold) <= 12,
            )
            : false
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
                    isCurrentlyNegated: !!nw.isCurrentlyNegated,
                    negateValue,
                    threshold: negateThreshold,
                    teamNegates: myNegates,
                    owner: negateOwner?.index ?? null,
                    card: negateCard?.id ?? null,
                    savingNegate: commanderLow || myNegates <= 1,
                },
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

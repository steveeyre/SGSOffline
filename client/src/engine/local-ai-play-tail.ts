/**
 * aiPlayOne 的尾段：候选排序、加权、执行与决策记账。
 * 从 local-ai-play.ts 整段搬出，候选生成部分留在 aiPlayOne，逻辑一字未改。
 */
import { xiaofanCardUsable } from './game-actions/xiaofan-usable'
import { tuweiCandidates } from './game-actions/zhangliao-shan-skills'
import { aiState } from './local-ai-state'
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
import { getAttackRange, getHandLimit, isSlashLikeCard } from './game-state'
import './generals'
import { isDodgeCard, isPeachCard, isSlashCard } from './card-utils'
import { cardNameLength } from './card-name-length'
import { targetedThisTurn } from './game-actions/target-registry'
import { canResetChainTarget, getCentralCards, hasCardInArea, hasWeimu, slashQuota } from './game-actions/base'
import { fenjianDuelCard } from './game-actions/xiahourong-skills'
import './turn-manager'
import './game-actions/skill-core'
import { countTuishiFailures } from './game-actions/card-play-tail'
import { xiaofanCategoryCount } from './game-actions/respond-tail'
import './game-actions/skill-resolve'
import './game-actions/skill-use'
import { currentPhaseKey } from './game-actions/base'
import './game-actions/respond'
import './local-match'
import './game-actions/card-play'
import { getRandomCursor } from './rng'
import './general-meta'
import './position-score'
import './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateCounterDirection, negateScore, presetPriority, targetScore, enemyRankScore,
    reachableFocus, viableActions,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import { type ObjectivePlan } from './ai-objective'
import './ai-objective-hint'
import './ai-skill'
import './ai-taunt'
import './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import './ai-forecast'
import './ai-damage'
import './ai-guanxing'
import {
    duplicateEquipPenalty, duplicateKeepDelta, equipKeepValue, keepBaseOf, keepTieBreak,
    skillKeepDelta, situationalKeepDelta, trickKeepValue,
} from './ai-keep'
import { macroBudget, macroBlendScores, macroEvidenceScores, macroPairedScores, macroScore, macroSearchPlan, pickMacroReps, sequentialStop, medianStandardError, MACRO_MARGIN, MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, expectimaxBudget, ismctsBudget, DECISION_NODE_CAP, decisionClassOf, type MacroRepFunnel, type OpponentModel } from './ai-pimc'
import { ismcts } from './ai-ismcts'
import { actionFeaturesOf, actionLogit, actionSnapshot, logistic, valueLogit, valueOf } from './ai-value'
import { enemyPlans, knownHand, guessHand } from './ai-memory'
import './public-events'
import './hand-tendency'
import './lethal'
import './ai-determinize'
import './ai-draft'
import './ai-draft'
import { keepValue } from './ai-keep-context'
import './ai-keep-context'
import {
    ROLLOUT_MAX_CANDIDATES, ROLLOUT_PLIES, ROLLOUT_SAMPLES, ROLLOUT_TIE_WINDOW,
    VALUE_MAX_CANDIDATES, VALUE_SWAP_MARGIN, VALUE_TIE_WINDOW,
    aiChooseUnit, applyPlayAction, applyRespondPatches, distanceTo, expectimaxRollout, finishRespond,
    initAiMcts, ismctsSearch, pickDirection, respondKeyOf, rolloutAction, rolloutNegate, rolloutRespond,
    sampleWorld, spareDraws, stealSlotOf, withSampledWorld,
} from './ai-sim'
import type { PlayAction } from './ai-sim'
import { quoteVirtualUse } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill, skillBlockedReason, skillKingdomAllowed } from './skill-state'
import './pending-context'
import { beginDecision, endDecision } from './ai-audit'
import { activeTeachTable, isTeachComplex, teachAdjustment } from './ai-teach'
import { applyPatchToOptions, experimentOn, forcedPlayRule, noteExperiment, noteThresholdDecision, thresholdFor, thresholdVerdictChanged } from './ai-variant'
import { applyLockedSkillPlayAdjustments } from './ai-locked-play'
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
import './ai-skill-option'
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
import './general-playbook'
import { isDamageCardLike, isEnemy, myGenerals, equippedCards, junkCardIds, medianOf, skillAction, getPlayPlanBias, xianzhuCandidateCard } from './local-ai'
import { ganggengPayCards, jiusiSlashTarget, slashDamageBonus } from './general-playbook'
import type { PlayOption, PlayTrace } from './local-ai-play'
import type { GeneralInstance } from 'sgsoffline-shared'

/**
 * 尾段（候选排序 → 执行 → 记账）需要的入参。
 * 全部来自 aiPlayOne 里已建好的局面快照与闭包，尾段只读不写（objective 的改写发生在其之前）。
 */
export interface PlayTailDeps {
    state: GameState
    playerId: string
    collectOnly: boolean
    active: GeneralInstance
    hand: Card[]
    self: number
    useSkill: (skillId: string, targetIndices?: number[], cardIds?: string[], extra?: Record<string, unknown>) => boolean
    strategy: ReturnType<typeof analyzeStrategy>
    plans: ReturnType<typeof enemyPlans>
    enemies: ReturnType<typeof rankEnemies>
    allies: ReturnType<typeof myGenerals>
    hasCard: (g: GeneralView) => boolean
    onceUsed: (skillId: string) => boolean
    objective: ObjectivePlan | null
    options: PlayOption[]
    offer: (
        key: string,
        score: number,
        plans: PlanKind[],
        run: () => unknown,
        value?: ActionEstimate | PlayAction,
        act?: PlayAction,
        actSearchEligible?: boolean,
    ) => void
    inRangeFoes: ReturnType<typeof rankEnemies>
    canAttack: boolean
    slashFoes: ReturnType<typeof rankEnemies>
    killWindow: boolean
    aiFaction: Faction | undefined
    aggressive: boolean
    useOpponentExpectimax: boolean
    opponentModel: OpponentModel
    useIsmcts: boolean
    useNeedGift: boolean
    underThreat: boolean
    /** 搜索档位用的「关键决策」信号：只看血线压力与斩杀窗口，不看人数差 */
    searchCritical: boolean
    commanderKill: boolean
    deck: ReturnType<typeof deckInfo>
    alliesButSelf: ReturnType<typeof myGenerals>
}

export function playTail(deps: PlayTailDeps): boolean | undefined {
    const {
        state, playerId, collectOnly, active, hand, self, useSkill, strategy, plans, enemies, allies,
        hasCard, onceUsed, objective, options, offer, inRangeFoes, canAttack, slashFoes, killWindow,
        aiFaction, aggressive, useOpponentExpectimax, opponentModel, useIsmcts, useNeedGift,
        underThreat, searchCritical, commanderKill, deck, alliesButSelf,
    } = deps
    // 奋剑（夏侯荣）：视为对一名敌人使用【决斗】；代价是自己本回合受到的伤害+1，残血时不发。
    // 目标用 fenjianDuelCard 造同一张无色虚拟【决斗】去问 quoteVirtualUse，
    // 空城 / 智迟这些与引擎同口径；謇谔另补一刀（无色不是黑色锦囊，帷幕拦不住它）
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
                useSkill('xiahourong_fenjian', [fjFoe.index]),
                undefined, skillAction('xiahourong_fenjian', [fjFoe.index]), false)
        }
    }
    // 定品（SP陈群）：弃本回合未使用/未弃置过的类别，优先给掉血多的己方目标补牌；
    // 目标选敌人会让黑色判定给敌人补牌，故只选己方（无受伤队友时仅在自身已翻面且受伤时可自选，红色反而翻回正面）
    if (knowsSkill(active, 'chenqun_sp_dingpin')) {
        const dpTurn = state.turnSerial ?? 0
        const dpBlocked = active.dingpinSpTurn === dpTurn ? (active.dingpinSpBlocked ?? []) : []
        const dpBanned = new Set<string>([
            ...(active.dingpinSpTurn === dpTurn ? (active.dingpinSpCategories ?? []) : []),
            ...((active.usedCardCategories ?? []) as string[]),
            ...(active.dingpinSpLostTurn === dpTurn ? (active.dingpinSpLostCategories ?? []) : []),
        ])
        const dpCard = [...hand].filter((c) => !dpBanned.has(c.category))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const dpPick = (list: { g: any; index: number }[]) => [...list]
            .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
                || a.g.hp - b.g.hp || a.index - b.index)[0]
        const dpInjuredAlly = dpPick(state.generals.map((g: any, index: number) => ({ g, index }))
            .filter(({ g, index }) => g.alive && g !== active && g.hp < g.maxHp
                && !dpBlocked.includes(index) && !isEnemy(state, g, playerId)))
        const dpSelfIdx = state.generals.indexOf(active)
        const dpSelf = active.alive && active.hp < active.maxHp && active.flipped
            && dpSelfIdx >= 0 && !dpBlocked.includes(dpSelfIdx)
            ? { g: active, index: dpSelfIdx } : undefined
        const dpTarget = dpInjuredAlly ?? dpSelf
        if (dpCard && dpTarget) {
            offer('chenqun_sp_dingpin', dpInjuredAlly ? 46 : 38, ['control'], () =>
                useSkill('chenqun_sp_dingpin', [dpTarget.index], [dpCard.id]),
                undefined, skillAction('chenqun_sp_dingpin', [dpTarget.index], [dpCard.id]), false)
        }
    }
    // 灭害（SP华佗）：两张牌当无距离与次数限制的刺【杀】。
    // 刺【杀】被闪抵消时目标还要弃一张手牌，所以对空手的敌人等于必然命中；残血敌人也值得换。
    // 目标优先手牌少（无闪/少闪）的敌人；牌量富余（≥4 张）时也主动使用，留足防御牌。
    if (knowsSkill(active, 'huatuo_sp_miehai') && hand.length >= 2) {
        const mhFoe = enemies
            .filter(({ g }) => g.alive && (g.hand.length <= 1 || g.hp <= 2)
                // 空城（无手牌）与謇谔②会被引擎直接拒绝，别报价
                && !(g.hand.length === 0 && knowsSkill(g, 'zhugeliang_kongcheng'))
                && g.jianEImmuneThisTurn !== true)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp)[0]
        const mhAfford = mhFoe && (mhFoe.g.hp <= 2 || mhFoe.g.hand.length === 0 || hand.length >= 4)
        if (mhFoe && mhAfford) {
            const mhCards = [...hand]
                .sort((a, b) => {
                    // 闪/桃（keepValue 100/90）留作防御；优先把废牌/多余牌当素材
                    const defensive = (c: Card) => isDodgeCard(c) || c.name === BasicCardName.PEACH ? 1 : 0
                    return defensive(a) - defensive(b) || keepValue(a) - keepValue(b)
                })
                .slice(0, 2)
            offer('huatuo_sp_miehai', 34 + (mhFoe.g.hand.length === 0 ? 8 : 0), ['burst'], () =>
                useSkill('huatuo_sp_miehai', [mhFoe.index], mhCards.map(c => c.id)),
                skillAction('huatuo_sp_miehai', [mhFoe.index], mhCards.map(c => c.id)))
        }
    }
    // 拼点系列：手上有牌就值得一试
    if (hand.length > 0) {
        const pindianFoe = enemies.filter(({ g }) => g.hand.length > 0)[0]
        if (pindianFoe) {
            if (knowsSkill(active, 'taishici_tianyi') && !onceUsed('taishici_tianyi')) {
                // 天义：必须在出【杀】之前拼点（先出杀会浪费次数/距离加成），且手里要有【杀】才值得拼；
                // 优先找手牌少的敌人（好赢），其次低体力核心。拼输则本回合不能出杀，空手/无杀时不发。
                const tySlashReady = hand.some((c) => isSlashCard(c))
                const tyFoe = [...enemies]
                    .filter(({ g }) => g.alive && g.hand.length > 0)
                    .sort((a, b) => a.g.hand.length - b.g.hand.length
                        || a.g.hp - b.g.hp || a.index - b.index)[0]
                if (tySlashReady && tyFoe) {
                    offer('taishici_tianyi', 68, ['burst'], () => useSkill('taishici_tianyi', [tyFoe.index]), skillAction('taishici_tianyi', [tyFoe.index]))
                }
            }
            if (knowsSkill(active, 'gaoshun_xianzhen') && !onceUsed('gaoshun_xianzhen')) {
                // 优先与有防具或攻击范围外的核心敌人拼点（赢后对其无视防具、无距离次数限制）
                const xzFoe = [...enemies]
                    .filter(({ g }) => g.alive && g.hand.length > 0)
                    .sort((a, b) => {
                        const scoreOf = (x: typeof a) => {
                            let sc = 0
                            if (Object.values(x.g.equip ?? {}).some((c) => !!c && c.id !== undefined)) sc += 24
                            if (!getAttackRange(active, x.g, state.generals).inRange) sc += 18
                            sc += Math.max(0, 4 - x.g.hp) * 6
                            return sc
                        }
                        return scoreOf(b) - scoreOf(a) || a.index - b.index
                    })[0] ?? pindianFoe
                offer('gaoshun_xianzhen', 54, ['burst'], () => useSkill('gaoshun_xianzhen', [xzFoe.index]), skillAction('gaoshun_xianzhen', [xzFoe.index]))
            }
            const quhuCandidates = enemies.filter(({ g }) => g.alive && g.hp > active.hp && g.hand.length > 0)
            const quhuScore = (x: typeof quhuCandidates[number]) => {
                let sc = x.g.hand.length * 2 + (x.g.hp - active.hp) * 3
                // 拼赢后由对方对其攻击范围内角色造成伤害：能打到残血敌人/队友的优先
                const reach = state.generals.filter(v => v.alive && v !== x.g
                    && getAttackRange(x.g, v, state.generals).inRange)
                if (reach.some(v => isEnemy(state, v, playerId) && v.hp <= 1)) sc += 40
                if (reach.some(v => isEnemy(state, v, playerId))) sc += 24
                if (reach.some(v => !isEnemy(state, v, playerId))) sc += 8
                return sc
            }
            const quhuFoe = [...quhuCandidates].sort((a, b) => quhuScore(b) - quhuScore(a) || a.index - b.index)[0]
            if (knowsSkill(active, 'xunyu_quhu') && !onceUsed('xunyu_quhu') && quhuFoe) {
                offer('xunyu_quhu', 52, ['burst'], () => useSkill('xunyu_quhu', [quhuFoe.index]), skillAction('xunyu_quhu', [quhuFoe.index]))
            }
            // 迴策（SP荀彧）：与两名有手牌的敌人依次拼点，赢了各打一次。
            // 攻略：3 血将双输会吃两点伤害；AI 至少保留 2 体力才主动开，否则没底气。
            // 目标优先残血、手牌少（更易拼赢）的敌人，不再按座次取前两个。
            if (knowsSkill(active, 'xunyu_sp_huice') && !onceUsed('xunyu_sp_huice')
                && active.hand.length >= 2 && active.hp >= 2) {
                const hcFoes = [...enemies]
                    .filter(({ g }) => g.hand.length > 0)
                    .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index)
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
        if (xjCount > 0) offer('wenqin_xieju', 30, ['burst'], () => useSkill('wenqin_xieju', []), skillAction('wenqin_xieju', []))
    }
    // 庇族（卞玥）：只令手牌数与自己相同的角色各摸一张——同手牌数的队友多于敌人时才发，
// 否则等于帮对面一起过牌资敌（攻略：发动前核对同手牌数的敌我名单）。
    if (knowsSkill(active, 'bianyue_bizu') && active.biyueDisabledTurn !== state.turnSerial) {
        const bzSame = state.generals.filter((g) => g.alive && g.hand.length === active.hand.length)
        const bzAlly = bzSame.filter((g) => g === active || allies.some((a) => a.g === g)).length
        const bzFoe = bzSame.length - bzAlly
        if (bzAlly > bzFoe) {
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
            // 缔盟必须弃置与两名目标手牌差等量的手牌：选最不值钱的几张一起交给引擎
            const dmX = Math.abs(state.generals[dmPair.ally].hand.length - state.generals[dmPair.foe].hand.length)
            const dmCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, dmX).map((c) => c.id)
            offer('lusu_dimeng', 48, ['control'],
                () => useSkill('lusu_dimeng', [dmPair.ally, dmPair.foe], dmCost),
                skillAction('lusu_dimeng', [dmPair.ally, dmPair.foe], dmCost))
        }
    }
    // 巧说（界简雍）：攻略——手里要用的普通锦囊先出掉再拼点，避免拼输锁锦囊；
    // 拼点目标挑手牌最少（点数大概率小）的敌人，赢后把下一张基本/普通锦囊分叉出去。
    if (!skillBlockedReason(active, 'jianyong_qiaoshuo', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
    }) && !onceUsed('jianyong_qiaoshuo') && hand.length > 0) {
        const qsFoe = enemies.filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        const qsHasActionTrick = hand.some((c) => c.category === CardCategory.TRICK
            && c.name !== TrickCardName.NEGATE)
        if (qsFoe) {
            offer('jianyong_qiaoshuo', qsHasActionTrick ? 18 : 34, ['control'],
                () => useSkill('jianyong_qiaoshuo', [qsFoe.index]), skillAction('jianyong_qiaoshuo', [qsFoe.index]))
        }
    }
    // 诏图（曹芳）：把最不值钱的红色非锦囊手牌当【乐不思蜀】贴给手牌厚的敌人，压其手牌上限并在回合后送额外回合
    if (knowsSkill(active, 'caofang_zhaotu') && (active.zhaotuUsedRound ?? -1) !== (state.roundSerial ?? 0)) {
        const ztCard = hand.filter((c) => c.category !== CardCategory.TRICK
                && (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const ztTarget = enemies.filter(({ g }) => g.alive && g.hand.length >= Math.max(2, g.hp))
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        if (ztCard && ztTarget) {
            offer('caofang_zhaotu', 36, ['control'],
                () => useSkill('caofang_zhaotu', [ztTarget.index], [ztCard.id]),
                skillAction('caofang_zhaotu', [ztTarget.index], [ztCard.id]))
        }
    }
    // 惊惧（曹芳）：优先抢敌人价值最高的蓄谋牌；没有蓄谋牌时挑队友判定区里最危险的延时牌，
    // 而不是固定取列表第一张。目标也按“最需要解控的队友”排序。
    if (knowsSkill(active, 'caofang_jingju')) {
        const jjJudgeDanger = (c: Card) => c.name === TrickCardName.LIGHTNING ? 80
            : c.name === TrickCardName.OVERINDULGENCE ? 60
                : c.name === TrickCardName.SUPPLY_SHORTAGE ? 45 : 20
        const jjFoeOptions = enemies.flatMap(({ g, index }) =>
            (g.xumouCards ?? []).map((c) => ({ index, g, card: c, score: keepValue(c, g) })))
        const jjAllyOptions = allies
            .filter(({ g, index }) => index !== self && g.alive && (g.judgeZone?.length ?? 0) > 0)
            .flatMap(({ g, index }) =>
                (g.judgeZone ?? []).map((c) => ({ index, g, card: c, score: jjJudgeDanger(c) })))
        const jjFoeBest = jjFoeOptions.sort((a, b) => b.score - a.score || a.index - b.index)[0]
        const jjAllyBest = jjAllyOptions.sort((a, b) => b.score - a.score || a.index - b.index)[0]
        const cjBest = jjFoeBest ?? jjAllyBest
        if (cjBest) {
            offer('caofang_jingju', 32, ['control'],
                () => useSkill('caofang_jingju', [cjBest.index], [cjBest.card.id]),
                skillAction('caofang_jingju', [cjBest.index], [cjBest.card.id]))
        }
    }
    // 过论（SP庞统）：换走对手一张手牌，自己出点数最小的牌（交换前点数小者摸牌）
    if (knowsSkill(active, 'pangtong_sp_guolun') && !onceUsed('pangtong_sp_guolun') && hand.length > 0) {
        const glFoe = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length)
                - (a.g.hand.length + equippedCards(a.g).length) || a.index - b.index)[0]
        if (glFoe) {
            offer('pangtong_sp_guolun', 38, ['value'],
                () => useSkill('pangtong_sp_guolun', [glFoe.index]), skillAction('pangtong_sp_guolun', [glFoe.index]))
        }
    }
    // 督粮（李严）：抢敌方一张牌，再决定给牌堆顶基本牌还是让其多摸；挑牌最多的敌人
    if (knowsSkill(active, 'liyan_duliang') && !onceUsed('liyan_duliang')) {
        const dlRiches = (g: GeneralView) => g.hand.length + equippedCards(g).length + g.judgeZone.length
        const dlFoe = enemies
            .filter(({ g }) => hasCard(g))
            .sort((a, b) => dlRiches(b.g) - dlRiches(a.g) || a.index - b.index)[0]
        if (dlFoe) offer('liyan_duliang', 46, ['value'], () => useSkill('liyan_duliang', [dlFoe.index]), skillAction('liyan_duliang', [dlFoe.index]))
    }
    // 治严（星徐晃）：攻略口径——交牌优先把超过体力值的差额交给缺牌队友，
    // 补至体力上限只作清不掉冗余牌后的兜底；避免先补牌再把手牌送出去。
    if (knowsSkill(active, 'xuhuang_xing_zhiyan')) {
        const zyGiveReady = !onceUsed('xuhuang_xing_zhiyan_give') && hand.length > active.hp
        const zyAlly = zyGiveReady
            ? allies.filter(({ g, index }) => index !== self && g.alive)
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
            : undefined
        if (zyAlly) {
            offer('xuhuang_xing_zhiyan', 36, ['value'],
                () => useSkill('xuhuang_xing_zhiyan', [zyAlly.index]), skillAction('xuhuang_xing_zhiyan', [zyAlly.index]))
        } else if (!onceUsed('xuhuang_xing_zhiyan_fill') && hand.length < active.maxHp) {
            offer('xuhuang_xing_zhiyan', 30, ['value'], () => useSkill('xuhuang_xing_zhiyan', []), skillAction('xuhuang_xing_zhiyan', []))
        }
    }
    // 晏如（费祎）：奇偶两种形态各限一次，手牌足够时等于净赚三张；1/2 张手牌也不能错过
    if (knowsSkill(active, 'feiyi_yanru') && hand.length >= 1) {
        const yanruKey = hand.length % 2 === 1 ? 'feiyi_yanru_odd' : 'feiyi_yanru_even'
        if (!onceUsed(yanruKey)) {
            offer('feiyi_yanru', 42, ['value'], () => useSkill('feiyi_yanru', []), skillAction('feiyi_yanru', []))
        }
    }
    // 缔盟（界鲁肃）：代价延后到本阶段结束时弃置，条件更宽松
    if (knowsSkill(active, 'lusu_jie_dimeng') && !onceUsed('lusu_jie_dimeng') && hand.length >= 2) {
        // 界缔盟代价延后到本阶段结束弃 X 张：只用非防御废牌/冗余牌付代价，别把桃/闪/无懈剥光
        const dmjJunk = hand.filter(c => !isPeachCard(c) && !isDodgeCard(c) && c.name !== TrickCardName.NEGATE)
        const dmjPair = dmjJunk.length > 0 ? pickDimengPair(allies, enemies, self, dmjJunk.length) : undefined
        if (dmjPair) {
            const dmjX = Math.abs(state.generals[dmjPair.ally].hand.length - state.generals[dmjPair.foe].hand.length)
            const dmjCost = [...dmjJunk].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, dmjX).map(c => c.id)
            offer('lusu_jie_dimeng', 48, ['control'], () => useSkill('lusu_jie_dimeng', [dmjPair.ally, dmjPair.foe], dmjCost), skillAction('lusu_jie_dimeng', [dmjPair.ally, dmjPair.foe], dmjCost))
        }
    }
    // 安恤：从两名有牌的角色各拿一张，再转手给手牌少的。
    // 攻略：优先双敌人（按牌多排序拆核心）；需要辅助时选手牌多的敌人+手牌少的队友；
    // 自己装备区有两张以上牌时可选自己（只取装备区）。
    if (knowsSkill(active, 'bulianshi_anxu') && !onceUsed('bulianshi_anxu')) {
        const axHasGain = (g: any) => g.hand.length > 0 || Object.values(g.equip).some(Boolean)
        const axFoes = [...enemies].filter(({ g }) => g.alive && axHasGain(g))
            .sort((a, b) => cardRiches(b.g) - cardRiches(a.g) || a.index - b.index)
        const axOwnEquip = Object.values(active.equip).filter(Boolean).length
        const axSelfPair = axOwnEquip >= 2 ? { g: active, index: self } : undefined
        let axPool: Array<{ g: any; index: number }> = []
        if (useNeedGift) {
            const foe = axFoes[0]
            const ally = [...alliesButSelf].filter(({ g }) => g.alive && axHasGain(g))
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
            axPool = foe && ally ? [foe, ally] : [...axFoes, ...(axSelfPair ? [axSelfPair] : [])].slice(0, 2)
        } else if (axFoes.length >= 2) {
            axPool = axFoes.slice(0, 2)
        } else if (axFoes.length === 1 && axSelfPair) {
            axPool = [axFoes[0], axSelfPair]
        } else {
            const axMates = [...alliesButSelf].filter(({ g }) => g.alive && axHasGain(g))
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)
            axPool = [...axFoes, ...(axSelfPair ? [axSelfPair] : []), ...axMates].slice(0, 2)
        }
        if (axPool.length >= 2) {
            if (useNeedGift) noteExperiment('gift_need_model')
            offer('bulianshi_anxu', 50, ['value'], () => useSkill('bulianshi_anxu', axPool.map(({ index }) => index)))
        }
    }
    // 直谏：多余的装备换一张手牌；受牌方优先选缺该装备槽的队友，其次手牌薄的队友
    if (knowsSkill(active, 'zhangzhao_zhijian')) {
        const zjEquip = hand.filter((c) => c.category === CardCategory.EQUIPMENT)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const zjSlot = zjEquip?.equipSlot
        const zjReceiver = allies
            .filter(({ index }) => index !== self)
            .sort((a, b) => {
                const aMissing = zjSlot ? !(a.g.equip as Record<string, unknown> | undefined)?.[zjSlot] : false
                const bMissing = zjSlot ? !(b.g.equip as Record<string, unknown> | undefined)?.[zjSlot] : false
                return Number(bMissing) - Number(aMissing)
                    || a.g.hand.length - b.g.hand.length || a.index - b.index
            })[0]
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
            offer('kuailiang_shenshi', 42, ['control'], () => useSkill('kuailiang_shenshi', ssFoes.map(({ index }) => index)),
                skillAction('kuailiang_shenshi', ssFoes.map(({ index }) => index)))
        }
    }
    // 知略（星张郃）：视为使用普通【杀】（不计次数与距离）
    if (knowsSkill(active, 'zhanghe_xing_zhilue')
        && !(active.zhilueUsed ?? []).includes('slash') && enemies.length > 0) {
        offer('zhanghe_xing_zhilue', 52, ['burst'],
            () => useSkill('zhanghe_xing_zhilue', [], [], { mode: 'slash' }),
            undefined, skillAction('zhanghe_xing_zhilue', [], [], { mode: 'slash' }), false)
    }
    // 知略·移动：把敌人的装备/判定牌搬给自己（有合法目标时才发）
    if (knowsSkill(active, 'zhanghe_xing_zhilue')
        && !(active.zhilueUsed ?? []).includes('move')) {
        const zlField = enemies.filter(({ g }) => g.alive && equippedCards(g).length > 0)[0]
        if (zlField) {
            offer('zhanghe_xing_zhilue', 34, ['value'],
                () => useSkill('zhanghe_xing_zhilue', [], [], { mode: 'move' }),
                undefined, skillAction('zhanghe_xing_zhilue', [], [], { mode: 'move' }), false)
        }
    }
    // 枪舞（张星彩）：弃一张废牌，本阶段的【杀】获得无距离/无次数与乘势加伤。
    // 引擎按阶段记（qiangwuPhaseKey），onceUsed 只到回合粒度——本阶段用过之后
    // 技能通道仍会把它报成两条候选（弃手牌、弃牌堆顶），引擎只拒不选，白占一次决策。
    if (knowsSkill(active, 'zhangxingcai_qiangwu') && !onceUsed('zhangxingcai_qiangwu')
        && active.qiangwuPhaseKey !== currentPhaseKey(state) && hand.length > 0) {
        // 枪舞：手里没有可受益的【杀】时不白交牌；弃牌优先非防御低价值牌，保留桃/闪/无懈
        const qwSafe = hand.filter(c => c.name !== BasicCardName.PEACH && !isDodgeCard(c)
            && c.name !== TrickCardName.NEGATE)
        const qwCard = [...qwSafe].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const qwSlashCount = hand.filter(c => isSlashCard(c) && c.id !== qwCard?.id).length
        const qwFoe = enemies.find(({ g }) => g.alive)
        if (qwCard && qwFoe && qwSlashCount > 0) {
            // 枪舞的价值在“让手里的【杀】变成不可响应/无距离的乘势杀”：有可受益的【杀】时，
            // 不能只按固定 50 分和一个慢速决斗比；对手有【闪】时收益更确定。
            const qwPoint = qwCard.value ?? 13
            const enabledSlash = hand.some((c) => c.id !== qwCard.id && isSlashCard(c) && (c.value ?? 13) <= qwPoint)
            const dodgeRisk = enabledSlash && enemies.some(({ g, index }) => g.alive
                && guessHand(state, active.playerId, index).atLeastOne('dodge'))
            const qwScore = 50 + (enabledSlash ? (dodgeRisk ? 22 : 12) : 0)
            offer('zhangxingcai_qiangwu', qwScore, ['burst'],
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
        // 装备差超过已损体力要弃两张手牌：手牌少或血线低时不硬换（攻略：残血/手牌紧张避免强行甘露亏牌）。
        const glMustPay = glDiff > glLost
        const glAffordable = !glMustPay || (hand.length >= 3 && active.hp > 1)
        if (glRich && glPoor && glAffordable) {
            const glScore = glMustPay ? 32 : 42
            offer('skill:ganlu', glScore, ['value'], () => useSkill('wuguotai_jie_ganlu', [glRich.index, glPoor.index]), skillAction('wuguotai_jie_ganlu', [glRich.index, glPoor.index]))
        }
    }
    // 截路（谋朱然）：重置横置的敌人并弃其一张牌，下一张进入弃牌堆的牌更大就追加1点伤害。
    // 目标能不能被重置走 canResetChainTarget（与引擎的 tryResetChain 同一份判据）：
    // 结营（神刘备）会取消重置，选了他只会被引擎拒掉
    if (knowsSkill(active, 'zhuran_mou_jielu')) {
        // 截路可以连续发动多次，但下一次进入弃牌堆只会结算最后一次的目标；
        // 先把被弃牌点数大的目标打掉，把点数小的留到最后，避免最后一次弃牌反而更难被
        // 下一张牌超过（例：先弃藤甲2 再弃方天Q12，手里【桃】12 就追不上）。
        const jlDiscardEstimate = (g: GeneralView): number => {
            const slot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
                .find(s => g.equip[s])
            return (slot ? g.equip[slot]?.value : undefined) ?? 7
        }
        const jlFoe = [...enemies]
            .filter(({ g }) => canResetChainTarget(g)
                && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => jlDiscardEstimate(b.g) - jlDiscardEstimate(a.g)
                || b.g.hand.length - a.g.hand.length)[0]
        if (jlFoe) {
            // 截路弃牌优先装备：有装备时被弃牌的点数确定；否则按手牌均值估计。
            // 若手里有能在本次弃牌前打出的高点数牌（如【桃】12），下一张进入弃牌堆的牌
            // 大概率大于被弃牌，追加伤害值得额外报价；否则只按拆牌/重置计价。
            const discardEstimate = jlDiscardEstimate(jlFoe.g)
            const nextDiscardValue = Math.max(0, ...hand
                .filter((c) => c.category !== CardCategory.EQUIPMENT
                    && c.name !== TrickCardName.LIGHTNING
                    && c.name !== TrickCardName.OVERINDULGENCE
                    && c.name !== TrickCardName.SUPPLY_SHORTAGE)
                .map((c) => c.value))
            const triggerBonus = nextDiscardValue > discardEstimate ? 36 : 12
            offer('skill:jielu', 38 + triggerBonus, ['control'], () => useSkill('zhuran_mou_jielu', [jlFoe.index]), skillAction('zhuran_mou_jielu', [jlFoe.index]))
        }
    }
    // 断发：黑色废牌换牌由 `local-ai-play-candidates.ts` 统一出价（keepValue ≤ 70，一次把本阶段剩余额度换满）。
    // 这里不要再放一份「只换 keepValue ≤ 3」的兜底：keepValue 是 0–100 分，≤ 3 的牌根本不存在，
    // 那段代码永远不会命中，只会让探针误以为「接线存在」。
    // 火计：红牌当火攻；火攻需要目标有手牌，挑手牌最多的敌人（火攻无距离限制）
    // 司马徽授予的基版【火计】一回合限2次；界卧龙版无此限制
    const hjBaseLimited = (active.acquiredSkills ?? []).includes('wolong_huoji')
        && (active.skillUseCountsThisTurn?.['wolong_huoji'] ?? 0) >= 2
    if (knowsSkill(active, 'wolong_huoji') && !hjBaseLimited && enemies.length > 0) {
        const hjRed = hand.filter((c) => (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) && keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const hjTarget = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (hjRed && hjTarget) {
            offer('wolong_huoji', 42, ['burst'], () => useSkill('wolong_huoji', [hjTarget.index], [hjRed.id]), skillAction('wolong_huoji', [hjTarget.index], [hjRed.id]))
        }
    }
    // 连环（司马徽授予的基版主动技）：用废牌重铸；每回合限2次
    if ((active.acquiredSkills ?? []).includes('pangtong_lianhuan')
        && (active.skillUseCountsThisTurn?.['pangtong_lianhuan'] ?? 0) < 2) {
        const lhRecastCard = hand
            .filter((c) => c.name !== TrickCardName.IRON_CHAIN && keepValue(c) <= 35)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (lhRecastCard) {
            offer('pangtong_lianhuan', 8, ['value'], () => useSkill('pangtong_lianhuan', [], [lhRecastCard.id]), skillAction('pangtong_lianhuan', [], [lhRecastCard.id]))
        }
    }

    // 谬焰（王瓘）：黑牌当【火攻】；目标同样挑有手牌且牌多的敌人（火攻无距离限制）
    if (knowsSkill(active, 'wangguan_miaoyan') && enemies.length > 0
        && active.miaoyanDisabledRound === undefined) {
        const myBlack = hand.filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const myTarget = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (myBlack && myTarget) {
            offer('wangguan_miaoyan', 42, ['burst'], () => useSkill('wangguan_miaoyan', [myTarget.index], [myBlack.id]), skillAction('wangguan_miaoyan', [myTarget.index], [myBlack.id]))
        }
    }
    // 解悬（族王允）：限定技，红牌当【顺手牵羊】/ 黑牌当【过河拆桥】；可用手牌或装备区牌，装备牌发动可触发中流
    if (knowsSkill(active, 'wangyun_zu_jiexuan')
        && !active.usedLimitedSkills.includes('wangyun_zu_jiexuan')) {
        const jxYang = active.jiexuanYang !== false
        const jxRed = jxYang
            ? (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
            : (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
        const jxEquipped = equippedCards(active)
        const jxCard = [...hand, ...jxEquipped].filter(jxRed)
            .sort((a, b) => (keepValue(a) - (jxEquipped.includes(a) ? 14 : 0))
                - (keepValue(b) - (jxEquipped.includes(b) ? 14 : 0)))[0]
        const jxFoe = [...enemies]
            .filter(({ g }) => g.alive && hasCardInArea(g)
                && (jxYang ? getAttackRange(active, g, state.generals).distance <= 1 : !hasWeimu(g)))
            .sort((a, b) => (b.g.hand.length + equippedCards(b.g).length + b.g.judgeZone.length)
                - (a.g.hand.length + equippedCards(a.g).length + a.g.judgeZone.length)
                || a.g.hp - b.g.hp)[0]
        if (jxCard && jxFoe) {
            const jxScore = jxEquipped.includes(jxCard) ? 60 : 46
            offer('wangyun_zu_jiexuan', jxScore, ['control'], () => useSkill('wangyun_zu_jiexuan', [jxFoe.index], [jxCard.id]), skillAction('wangyun_zu_jiexuan', [jxFoe.index], [jxCard.id]))
        }
    }
    // 弘仪（羊徽瑜）：先挂敌方输出核心（按目标威胁评分），其次考虑己方输出位；
    // 红判给受伤者摸牌、黑判减伤
    if (knowsSkill(active, 'yanghuiyu_hongyi')
        && !active.skillsUsedThisTurn.includes('yanghuiyu_hongyi')) {
        const hyFoes = [...enemies]
            .filter(({ g }) => g.alive && g.hongyiOwnerIndex === undefined)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || b.g.hand.length - a.g.hand.length)
        const hyAllies = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.alive && g.faction === active.faction && g !== active && g.hongyiOwnerIndex === undefined)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))
        const hyChoose = hyFoes[0] ?? hyAllies[0]
        if (hyChoose) {
            const hyIsFoe = hyFoes.length > 0
            offer('yanghuiyu_hongyi', hyIsFoe ? (hyChoose.g.hand.length >= 3 ? 40 : 28) : 22, ['control'],
                () => useSkill('yanghuiyu_hongyi', [hyChoose.index]), skillAction('yanghuiyu_hongyi', [hyChoose.index]))
        }
    }
    // 刃掣（谋祝融）：弃牌逼敌人弃牌，非【杀】还能补牌
    if (knowsSkill(active, 'zhurong_mou_renche') && hand.length >= 2) {
        const rcSlash = getCentralCards(state).filter((c) => isSlashCard(c)).length
        const rcLimit = Math.max(1, rcSlash)
        const rcUsed = active.renchePhaseKey === currentPhaseKey(state) ? (active.renchePhaseUses ?? 0) : 0
        const rcRiches = (g: GeneralView) => g.hand.length + equippedCards(g).length + g.judgeZone.length
        const rcFoe = [...enemies]
            .filter(({ g }) => g.alive && (g.hand.length > 0 || equippedCards(g).length > 0))
            .sort((a, b) => rcRiches(b.g) - rcRiches(a.g) || a.index - b.index)[0]
        const rcPool = [...hand, ...equippedCards(active)].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
        if (rcUsed < rcLimit && rcFoe && rcPool.length >= rcLimit) {
            const rcIds = rcPool.slice(0, rcLimit).map((c) => c.id)
            offer('zhurong_mou_renche', 32, ['control'], () => useSkill('zhurong_mou_renche', [rcFoe.index], rcIds), skillAction('zhurong_mou_renche', [rcFoe.index], rcIds))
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
                () => useSkill('lusu_mou_yinglue', [ylFoe.index], [], { mode: 'hp' }),
                skillAction('lusu_mou_yinglue', [ylFoe.index], [], { mode: 'hp' }))
        }
        if (!ylUsed.includes('draw') && hand.length <= 3) {
            offer('skill:yinglue_draw', 30, ['value'],
                () => useSkill('lusu_mou_yinglue', [self], [], { mode: 'draw' }),
                skillAction('lusu_mou_yinglue', [self], [], { mode: 'draw' }))
        }
    }
    // 探乱（SP祝融）：白用一张本回合弃置的牌
    if (knowsSkill(active, 'zhurong_sp_tanluan') && !active.tanluanLost
        && !active.skillsUsedThisTurn.includes('zhurong_sp_tanluan')) {
        const tlUsed = active.tanluanTurn === (state.turnSerial ?? 0) ? (active.tanluanUsedIds ?? []) : []
        const tlCands = [...getCentralCards(state)].reverse()
            .filter((c) => !tlUsed.includes(c.id)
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
            () => useSkill('zhurong_sp_manhou', [], [], { count: mhCount }),
            undefined, skillAction('zhurong_sp_manhou', [], [], { count: mhCount }), false)
    }
    // 纠思（刘衿刘佩）：翻面换一张【杀】。翻面等于放弃下一个回合，只有「手里没有杀、却差这一刀」时值得；
    // 旧口径只要求距离内有 1 血敌人，同一次决策里真【杀】分数更高，纠思永远选不中（整局零触发）。
    if (knowsSkill(active, 'liujinliupei_jiusi') && active.jiusiTurn !== (state.turnSerial ?? 0)
        && !active.flipped && canAttack) {
        const jsDamage = 1 + slashDamageBonus(state, active, undefined, 'current').amount
        const jsTarget = jiusiSlashTarget(
            inRangeFoes.map(({ g, index }) => ({ index, hp: g.hp })),
            jsDamage,
            hand.some(isSlashCard))
        if (jsTarget !== undefined) {
            offer('skill:jiusi', 55 + (jsDamage >= 2 ? 4 : 0), ['burst'],
                () => useSkill('liujinliupei_jiusi', [jsTarget]), skillAction('liujinliupei_jiusi', [jsTarget]))
        }
    }
    // 捷思（钟毓）：按牌名字数从牌堆白拿一张，优先装备与锦囊
    if (knowsSkill(active, 'zhongyu_jiesi')) {
        const jiesiKey = currentPhaseKey(state)
        const jsUsed = active.jiesiPhaseKey === jiesiKey ? (active.jiesiUses ?? 0) : 0
        const jsLimit = active.jiesiPhaseKey === jiesiKey ? (active.jiesiLimit ?? 1) : 1
        if (jsUsed < jsLimit) {
            // 只报牌堆里确实存在的字数：原来 4、2 都没有时硬报 3，牌堆里也没有 3 字牌名，
            // 引擎会拒（自对弈 seed 1011「牌堆中没有牌名字数为3的牌」）。1/5 字是兜底。
            const jsWant = [4, 2, 3, 1, 5]
                .find((len) => state.deck.some((c) => cardNameLength(c) === len))
            // 捷思拿到的牌随后要按字数弃回等量张：手牌不足字数时会把刚拿到的牌
            // 连同全部手牌一起弃光（自对弈 seed 4002 step 199：钟毓用闪/桃/雷杀换了一张
            // 立即被弃的牌，手牌清空后仍连发 5 次）。至少留一张牌才值得发动。
            if (jsWant !== undefined && hand.length >= jsWant) {
                offer('skill:jiesi', 30, ['value'],
                    () => useSkill('zhongyu_jiesi', [], [], { count: jsWant }),
                    skillAction('zhongyu_jiesi', [], [], { count: jsWant }))
            }
        }
    }

    // 透髓（成济）：把牌置于牌堆底，视为需要等量张【闪】的【杀】；素材只选非桃/闪/无懈的冗余牌
    // （手牌或装备区），目标手牌越多越可能藏多张【闪】，相应多置底；手牌紧张时少置底保留防御
    if (knowsSkill(active, 'chengji_tousui') && canAttack && slashFoes.length > 0) {
        const tsFoe = [...slashFoes]
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp)
                || a.g.hand.length - b.g.hand.length
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        const tsKey = (c: Card) => c.name === BasicCardName.PEACH || isDodgeCard(c)
            || c.name === TrickCardName.NEGATE
        const tsHandSafe = [...hand].filter((c) => !tsKey(c))
        const tsEquipSafe = equippedCards(active).filter((c) => !tsKey(c))
        const tsSafe = tsHandSafe.length > 0 ? tsHandSafe : tsEquipSafe
        let tsWant = 1
        if (tsFoe.g.hand.length >= 2) tsWant++
        if (tsFoe.g.hand.length >= 4) tsWant++
        if (active.hand.length <= 2 && tsFoe.g.hand.length <= 1) tsWant = 1
        const tsPay = [...tsSafe].sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, Math.min(tsWant, tsSafe.length))
        if (tsPay.length > 0) {
            offer('skill:tousui', tsPay.length >= 2 ? 54 : 44, ['burst'],
                () => useSkill('chengji_tousui', [tsFoe.index], tsPay.map((c) => c.id)),
                undefined, skillAction('chengji_tousui', [tsFoe.index], tsPay.map((c) => c.id)), false)
        }
    }
    // 称贤（闪甄姬）：手牌富余时把低价值手牌当未用过的普通锦囊印出来（每阶段基础2次，济乡还能加次数）
    if (knowsSkill(active, 'zhenji_shan_chengxian') && hand.length >= 2 && inRangeFoes.length + enemies.length > 0) {
        const zjKey = currentPhaseKey(state)
        const zjUsed = active.chengxianPhaseKey === zjKey ? (active.chengxianCount ?? 0) : 0
        const zjBonus = active.chengxianPhaseKey === zjKey ? (active.chengxianBonus ?? 0) : 0
        const zjLimit = 2 + zjBonus
        if (zjUsed < zjLimit) {
            offer('skill:zhenji_chengxian', 38, ['control'],
                () => useSkill('zhenji_shan_chengxian'), skillAction('zhenji_shan_chengxian'))
        }
    }
    // 先著（闪张郃·魏）：弃非伤害牌（手牌或装备区）视为不计入次数限制的【杀】，每个类型限一次；
    // 优先把冗余锦囊/闲置装备转化成杀
    if (knowsSkill(active, 'zhanghe_shan_xianzhu') && skillKingdomAllowed(active, 'zhanghe_shan_xianzhu')
        && inRangeFoes.length > 0) {
        const xzCard = xianzhuCandidateCard(active)
        const xzFoe = [...inRangeFoes]
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
        if (xzCard && xzFoe && keepValue(xzCard) <= 70) {
            offer('skill:xianzhu', 48, ['burst'],
                () => useSkill('zhanghe_shan_xianzhu', [xzFoe.index], [xzCard.id]), skillAction('zhanghe_shan_xianzhu', [xzFoe.index], [xzCard.id]))
        }
    }
    // 突围（闪张辽·魏）：从攻击范围内的角色各拿一张牌，换来下一张牌无次数限制；
    // 拿到的牌要还，但只还本回合没受伤的人，所以打过的目标等于白拿。
    // 候选口径直接取引擎那一份：引擎还会排除「本阶段已经拿过」的人，
    // 自己重写一遍报价条件就会漂移成「报价了、引擎拒」（seed 2065 一局被拒 3 次）。
    if (knowsSkill(active, 'zhangliao_shan_tuwei') && skillKingdomAllowed(active, 'zhangliao_shan_tuwei')) {
        const twCands = tuweiCandidates(state, active)
        const twFoe = twCands.length > 0
            ? enemies.filter(({ index }) => twCands.includes(index))[0]
            : undefined
        if (twFoe) {
            offer('skill:tuwei', 42, ['value'],
                () => useSkill('zhangliao_shan_tuwei'), skillAction('zhangliao_shan_tuwei'))
        }
    }
    // 整兵（闪张辽·群）：重铸废牌，按牌名换手牌上限 / 摸牌 / 额外摸牌；【桃】/【酒】立即结算。
    // 三项齐发会变更为魏（才有突围），所以已经拿过【杀】【闪】之后要专门去凑【桃】/【酒】——
    // 那一支本身就是「视为使用」，不亏牌，比再扔一张废牌换一次空重铸值。
    if (knowsSkill(active, 'zhangliao_shan_zhengbing') && skillKingdomAllowed(active, 'zhangliao_shan_zhengbing')
        && (active.zhengbinCount ?? 0) < 3 && hand.length >= 3) {
        const zbOptions = active.zhengbinOptions ?? []
        // 只挑「还没拿到的选项」对应的牌：三项齐发才变魏（突围的前置），否则永远差一项。
        // 顺序是代价从小到大：【酒】（本身就是加伤，白赚）>【桃】（残血才值）>【闪】>【杀】。
        const zbMissing = (key: string) => !zbOptions.includes(key)
        const zbWine = zbMissing('peach_jiu') ? hand.find((c) => c.name === BasicCardName.WINE) : undefined
        const zbPeach = zbMissing('peach_jiu') && active.hp < active.maxHp
            ? hand.find((c) => c.name === BasicCardName.PEACH)
            : undefined
        const zbDodge = zbMissing('dodge') ? hand.find((c) => c.name === BasicCardName.DODGE) : undefined
        const zbSlash = zbMissing('sha') ? hand.find(isSlashLikeCard) : undefined
        const zbJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const zbPick = zbWine ?? zbPeach ?? zbDodge ?? zbSlash ?? zbJunk
        const zbProgress = zbPick !== undefined && zbPick === (zbWine ?? zbPeach ?? zbDodge ?? zbSlash)
        if (zbPick && (zbProgress || keepValue(zbPick) <= 60)) {
            offer('skill:zhengbing', 36, ['value'],
                () => useSkill('zhangliao_shan_zhengbing', [], [zbPick.id]), skillAction('zhangliao_shan_zhengbing', [], [zbPick.id]))
        }
    }
    // 选备（杨艳）：令目标用区域内一张牌当【杀】杀自己，未受伤摸1张、受伤摸2张
    const xbPhaseKey = currentPhaseKey(state)
    if (knowsSkill(active, 'yangyan_xuanbei') && active.xuanbeiPhaseKey !== xbPhaseKey
        && (active.hp >= 2 || hand.some(isDodgeCard))) {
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
        // 义烈的每轮限次在引擎侧已改用 roundSerial，AI 侧必须同口径
        const ylRound = state.roundSerial ?? 0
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
    // 刚鲠（势田丰）：把两张牌交给手牌最多的队友，回合结束时其仍最多则自己摸一张。
    // 旧口径只肯给「废牌」（keepValue < 60），而 3 血武将手里常常一张废牌都没有，等于整局不发动。
    // 给谁：牌只是从自己手里挪到队友手里，团队总数不变；真正要保证的是「回合结束时该队友手牌最多」，
    // 所以按「给出后仍能保住最多」挑人，牌按 keepValue 从低到高拿两张，关键牌（桃/闪/无懈 ≥80）不碰。
    if (knowsSkill(active, 'tianfeng_shi_ganggeng')
        && active.ganggengPhaseKey !== currentPhaseKey(state)) {
        const ggTopHand = Math.max(0, ...state.generals.filter((g) => g.alive && g !== active)
            .map((g) => g.hand.length))
        const ggAlly = [...alliesButSelf]
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const ggPay = ggAlly
            ? ganggengPayCards(hand, (c) => keepValue(c, active), ggAlly.g.hand.length, ggTopHand)
            : null
        if (ggPay && ggAlly) {
            offer('skill:ganggeng', 36, ['value'],
                () => useSkill('tianfeng_shi_ganggeng', [ggAlly.index], ggPay.map((c) => c.id)))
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
                // 攻略口诀「先黑后红」：黑色花色先手更易在回合外留下防御，略提高优先级
                const bjBlack = bjSuit === CardSuit.SPADE || bjSuit === CardSuit.CLUB
                offer('skill:bingji_sha', bjBlack ? 46 : 42, ['burst'], () => useSkill('zhaoyan_sp_bingji'), skillAction('zhaoyan_sp_bingji'))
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
        if (active.jianggan_daoshu_phaseKey !== dsKey && dsFoe) {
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
    // 行图（裴秀）：出牌顺序按点数链走——下一张是上一张的约数可摸牌，是倍数可免次数。
    // 攻略要求先记住上一张点数再挑约数/倍数牌；否则链条一断就既摸不到也不免次数。
    if (knowsSkill(active, 'peixiu_xingtu') && !killWindow
        && typeof active.xingtuLastPoint === 'number' && active.xingtuLastPoint > 0) {
        const xingtuPrev = active.xingtuLastPoint
        for (const option of options) {
            const act = option.act
            if (!act || act.kind !== 'card') continue
            const card = hand.find((c) => c.id === act.cardId)
            if (!card || !(card.value > 0)) continue
            let bonus = 0
            if (xingtuPrev % card.value === 0) bonus = 16 // 约数：摸一张牌
            else if (card.value % xingtuPrev === 0) bonus = isSlashCard(card) ? 10 : 2 // 倍数：免次数
            if (bonus > 0) {
                option.score += bonus
                option.value = {
                    ...option.value,
                    immediate: option.value.immediate + bonus,
                    strategic: option.value.strategic + bonus,
                }
            }
        }
    }
    // 锁定技的行动选择层：军屯/咆哮/倾鼎/短兵等没有“是否发动”，但出牌顺序与选牌会决定触发或规避。
    applyLockedSkillPlayAdjustments(state, active, options)
    // 计划评分：同一条线的前三步按 1 / 0.85 / 0.7 折算，胜出的计划拿到少量加成，
    // 只用来打破跨计划的同分；执行成功后重新评分。低于门槛就留牌结束阶段。
    // 示教层：玩家亲手打出的出牌决策是无失误范例。只在「复杂局面」里给同名武将的候选
    // 加有界补分（等价于校正这张牌的使用值），斩杀窗口不介入——那时只有一个正确解。
    // 补分同时写进 value.strategic，复盘里能看出这手是规则分还是示教分。
    const teachTable = collectOnly ? null : activeTeachTable()
    if (teachTable && !killWindow && experimentOn(aiFaction, 'teach_values', true)) {
        const viableScores = options.filter((option) => option.score >= PASS_SCORE).map((option) => option.score)
        if (isTeachComplex(viableScores, PASS_SCORE)) {
            for (const option of options) {
                const delta = teachAdjustment(state, self, option.key, true, false)
                if (delta === 0) continue
                option.score += delta
                option.value = {
                    ...option.value,
                    immediate: option.value.immediate + delta,
                    strategic: option.value.strategic + delta,
                }
                noteExperiment('teach_values')
            }
        }
    }
    if (collectOnly) {
        aiState.collectedPlayOptions = options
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
    const handOverflow = Math.max(0, active.hand.length - getHandLimit(active, state.generals))
    // 手牌余量抬门槛（原 hand_pressure_slack）已删除：成对实测 --swing --games 200（400 局，
    // 命中 1916 次）胜率 49.8%、95%CI [44.9%, 54.6%]、p=0.92，看不到效果。
    // 空城：手里只剩一两张时，出掉最后一张就能重新获得空城保护，门槛略降。
    const kongchengPressure = experimentOn(aiFaction, 'keep_skill_model', true)
        && knowsSkill(active, 'zhugeliang_kongcheng')
        && active.hand.length > 0 && active.hand.length <= 2
        ? active.hand.length * 4
        : 0
    if (kongchengPressure > 0) noteExperiment('keep_skill_model')
    const basePass = handOverflow > 0
        ? Math.max(0, PASS_SCORE - handOverflow * 6)
        : PASS_SCORE - kongchengPressure
    const passScore = thresholdFor(dc, 'PASS_SCORE', basePass)
    // 记账必须放在早退之前：抬高门槛时 viableActions 会直接空掉、走不到后面的门槛段，
    // 「提高门槛」于是成为永远记不到命中的结构性盲区（pass-up 实验就是这么被读成「没生效」的）。
    if (dc && passScore !== basePass) {
        const topScore = candidates.reduce((best, option) => Math.max(best, option.score), -Infinity)
        if (thresholdVerdictChanged(basePass, passScore, topScore)) noteThresholdDecision('PASS_SCORE')
    }
    const viable = viableActions(candidates, passScore)
    if (viable.length === 0) {
        endDecision(dc, 'play', 'PASS', candidateRecords, { reason: 'no-viable', plan: null })
        return false
    }
    const plan = choosePlan(viable)
    // 回合总收益期望：本动作 + 同计划后续动作的折算；用它排序，避免孤立高分把整条线拆散。
    const peersOf = (index: number) => viable
        .filter((_, other) => other !== index)
        // 同一张牌被本动作消耗后，后续动作不能再拿它当“后续收益”（例如决斗用掉【决斗】牌后
        // 【枪舞】仍按弃【决斗】计价），否则会把二选一的动作当成能连续打出两次。
        .filter((peer) => {
            const mine = viable[index].act
            const their = peer.act
            const mineIds = mine?.kind === 'card' ? [mine.cardId] : (mine?.cardIds ?? [])
            const theirIds = their?.kind === 'card' ? [their.cardId] : (their?.cardIds ?? [])
            return !mineIds.some((id) => theirIds.includes(id))
        })
        // 装备只按同计划的后续计价，不再借用其它计划的最高分当“后续”，
        // 否则先上 +1 马/防具/武器会凭空吸收拆/杀的收益，抢在进攻动作之前。
        .filter((peer) => !viable[index].key.startsWith('equip_')
            || peer.plans.some((otherPlan) => viable[index].plans.includes(otherPlan)))
        .map((peer) => ({ immediate: peer.score, plans: peer.plans }))
    const ranked = viable
        .map((option, index) => ({
            option,
            final: turnValueOf(option.score, option.plans, peersOf(index)) +
                (option.plans.includes(plan) ? PLAN_BONUS : 0),
        }))
        .sort((a, b) => b.final - a.final)
    // 探针钩子（默认关闭）：把指定宏线里排位最高的一条提到第一位。
    // 只动排序、不绕 PASS_SCORE 门槛——所以「这条线打不出来」仍然会落回规则首选。
    const planBias = getPlayPlanBias()
    if (planBias) {
        const at = ranked.findIndex((entry) => entry.option.plans.includes(planBias))
        if (at > 0) ranked.unshift(...ranked.splice(at, 1))
    }
    // 反事实干预：命中谓词时把指定规则提到最前，并允许它绕过 PASS_SCORE 门槛
    const forced = dc ? forcedPlayRule(dc) : null
    const forcedOption = forced ? candidates.find((option) => option.key === forced) : undefined
    const appliedForce = forcedOption ? forced : null
    if (forcedOption) {
        const at = ranked.findIndex((entry) => entry.option.key === forcedOption.key)
        if (at >= 0) ranked.unshift(...ranked.splice(at, 1))
        else ranked.unshift({ option: forcedOption, final: forcedOption.score })
    }
    // 门槛真正改变结论时才算「生效」——已在上面与 viableActions 同点记账，这里不再重复。
    // 前瞻只在“规则分看不出高下”时介入：对并列的高影响候选采样若干未知世界，
    // 用真实 AI 推进几步后按兵力/手牌/主公血量裁决。分差明显时仍以规则分为准，
    // 避免一次有偏采样推翻整体策略。
    // 阶段 C：从自对弈蒸馏的线性价值先验。只比较规则分接近的候选：
    // 克隆局面执行一步，按公开特征（兵力/手牌/装备/判定区/行动方）估胜率，
    // 胜率差达到 VALUE_SWAP_MARGIN 才改写排序，避免先验压过规则的即时判断。
    // 参与边界可 A/B：窗口 / 边距都是具名阈值（`VALUE_TIE_WINDOW` / `VALUE_SWAP_MARGIN`）。
    // 抽成闭包的原因：它现在有两个入口——搜索关时独占（阶段 C），搜索开时作为
    // 「搜索没改写」之后的复核（`value_guard`）。两处逻辑必须逐字一致。
    const applyValuePrior = () => {
        const valueWindow = thresholdFor(dc, 'VALUE_TIE_WINDOW', VALUE_TIE_WINDOW)
        const valueMargin = thresholdFor(dc, 'VALUE_SWAP_MARGIN', VALUE_SWAP_MARGIN)
        const baseTop = ranked[0]
        const near = ranked
            .filter((entry) => !!entry.option.act && entry.final >= passScore &&
                baseTop.final - entry.final <= valueWindow)
            .slice(0, VALUE_MAX_CANDIDATES)
        const baseEntry = near.find((entry) => entry === baseTop)
        const valueFaction = aiFaction ?? state.generals[state.activeGeneralIndex]?.faction
        if (!valueFaction || near.length < 2 || !baseEntry) return
        if (experimentOn(aiFaction, 'value_guard', false)) noteExperiment('value_guard')
        const before = valueOf(state, valueFaction)
        // 动作条件特征：局面特征看不到「用掉的是一张桃还是一张杀」。权重默认全 0，
        // 训练出来的权重才参与（`_value-train.ts --action`）。
        const beforeSnap = actionSnapshot(state)
        const actorIndex = state.activeGeneralIndex
        const knownIds = state.generals.map((_, index) =>
            new Set(knownHand(state, index).map((c) => c.id)))
        const deltas = near.map((entry) => {
            const targets = entry.option.act?.targetIndices ?? []
            const after = withSampledWorld(state, playerId, knownIds, 0,
                (clone) => applyPlayAction(clone, playerId, entry.option.act!),
                {
                    plies: 0,
                    evaluate: (clone) => logistic(valueLogit(clone, valueFaction)
                        + actionLogit(actionFeaturesOf(beforeSnap, actionSnapshot(clone), actorIndex, targets))),
                })
            return { entry, delta: after === null ? -Infinity : after - before }
        })
        const baseDelta = deltas.find((item) => item.entry === baseEntry)!.delta
        const best = deltas.reduce((a, b) => (b.delta > a.delta ? b : a))
        if (Number.isFinite(baseDelta) && Number.isFinite(best.delta)
            && best.entry !== baseEntry && best.delta - baseDelta >= valueMargin) {
            const at = ranked.indexOf(best.entry)
            if (at > 0) {
                ranked.unshift(...ranked.splice(at, 1))
                noteExperiment('value_prior')
            }
        }
    }
    // 阶段 B：宏动作 PIMC。先把候选压成几条主线（集火/蓄爆/防守/控制/过牌），
    // 每条线只保留先验最高的具象动作，再按信念采样推演几步比较主线收益。
    // 推演只做微调，且必须与第二名拉开 MACRO_MARGIN 才改写排序，避免有偏采样制造抖动。
    let searchMeta: PlayTrace['search'] = null
    if (!appliedForce && aiState.rolloutDepth === 0 && experimentOn(aiFaction, 'macro_pimc', true)) {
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
            // 命中统计：macro_pimc 也走 evaluateRollout，补丁统计必须能看见开关已生效
            if (experimentOn(aiFaction, 'leaf_value_model')) noteExperiment('leaf_value_model')
            // 档位只看「真受威胁」（斩杀窗口 / 残血），不看人数差：斗地主里地主天然 1v2，
            // 用人数差判定会让地主每一次出牌都进 critical 档（plies 40 × samples 96 ≈ 3800 步），
            // 单步 13–27 秒，一回合连续几次就把界面冻住，用户直接当成卡死。
            const tier = experimentOn(aiFaction, 'macro_pimc_deep')
                ? 'deep'
                : killWindow || searchCritical ? 'critical' : 'normal'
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
            aiState.rolloutSteps = 0
            aiState.rolloutCloneMs = 0
            aiState.rolloutCloneCount = 0
            const samplesByRep = reps.map(() => [] as number[])
            // 与 samplesByRep 同步、但保留下标对齐（缺失世界记 null）的逐世界原值，
            // 供 `macro_paired` 计算同一采样世界的配对差（common random numbers）。
            const pairedSamplesByRep = reps.map(() => [] as Array<number | null>)
            const runSample = (sample: number, targets: number[]) => {
                const seed = (seedBase + sample * 0x85ebca6b) >>> 0
                const world = sampleWorld(state, playerId, knownIds, seed, true)
                if (!world) {
                    for (let at = 0; at < targets.length; at++) pairedSamplesByRep[targets[at]].push(null)
                    return
                }
                for (let at = 0; at < targets.length; at++) {
                    const index = targets[at]
                    const action = reps[index].entry.item.option.act!
                    const consumeWorld = at === targets.length - 1
                    const branchesBefore = aiState.respondBranchCount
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
                    if (aiState.respondBranchCount > branchesBefore) noteExperiment('opponent_expectimax')
                    pairedSamplesByRep[index].push(value !== null && Number.isFinite(value) ? value : null)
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
            // `macro_evidence`（默认开）：叶分差按 MACRO_UNIT 折回规则分、且只给统计显著（中位数标准误
            // 门槛）的部分加分；`macro_blend` 的旧行内归一（把噪声级中位差拉满 60 分）只留作回退开关。
            const evidenceSearch = experimentOn(aiFaction, 'macro_evidence', true)
            const pairedSearch = evidenceSearch && experimentOn(aiFaction, 'macro_paired')
            const blendSearch = !evidenceSearch && experimentOn(aiFaction, 'macro_blend', true)
            const scoresOfSamples = () => {
                const medians = reps.map((_, index) => medianOf(samplesByRep[index]))
                const priorScores = reps.map((rep) => rep.entry.final)
                const scores = pairedSearch
                    ? macroPairedScores(priorScores, pairedSamplesByRep)
                    : evidenceSearch
                        ? macroEvidenceScores(priorScores, medians,
                            reps.map((_, index) => medianStandardError(samplesByRep[index])))
                        : blendSearch
                            ? macroBlendScores(priorScores, medians)
                            : reps.map((rep, index) => macroScore(rep.entry.final, medians[index]))
                return { medians, scores }
            }
            const priors = reps.map((rep) => rep.entry.final)
            let stoppedAt: number | null = null
            const allTargets = reps.map((_, index) => index)
            let targets = allTargets
            for (let sample = 0; sample < (ismPlan ? 0 : plan.samples); sample++) {
                runSample(sample, targets)
                // 粗筛跑完后按分数把预算压到前几条线；与原来的两段式顺序一致
                if (sample + 1 === plan.probeSamples && plan.focus > 0 && plan.focus < reps.length) {
                    const coarseScores = scoresOfSamples().scores
                    const coarse = reps
                        .map((_, index) => ({ index, score: coarseScores[index] }))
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
            const finalScores = scoresOfSamples()
            const scored = reps
                .map((rep, index) => ({
                    rep,
                    index,
                    median: finalScores.medians[index],
                    score: finalScores.scores[index],
                }))
                .sort((a, b) => b.score - a.score)
            if (pairedSearch) noteExperiment('macro_paired')
            if (evidenceSearch) noteExperiment('macro_evidence')
            else if (blendSearch) noteExperiment('macro_blend')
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
                steps: aiState.rolloutSteps,
                cloneCount: aiState.rolloutCloneCount,
                cloneMs: Math.round(aiState.rolloutCloneMs * 10) / 10,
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
                    se: medianStandardError(samplesByRep[index]),
                    score: Math.round(score),
                    samples: samplesByRep[index].length,
                    chosen: rep.entry.item.option === chosenOption,
                })),
            }
        }
    } else if (!appliedForce && aiState.rolloutDepth === 0 && experimentOn(aiFaction, 'play_rollout')) {
        const deep = experimentOn(aiFaction, 'play_rollout_deep')
        const tieWindow = deep ? 10 : ROLLOUT_TIE_WINDOW
        const rolloutPlies = deep ? 6 : ROLLOUT_PLIES
        const rolloutSamples = deep ? 12 : ROLLOUT_SAMPLES
        const baseTop = ranked[0]
        const near = ranked
            .filter((entry) => !!entry.option.act && entry.final >= passScore &&
                baseTop.final - entry.final <= tieWindow)
            .slice(0, ROLLOUT_MAX_CANDIDATES)
        if (near.length >= 2) {
            if (experimentOn(aiFaction, 'leaf_value_model')) noteExperiment('leaf_value_model')
            if (deep) noteExperiment('play_rollout_deep')
            const knownIds = state.generals.map((_, index) =>
                new Set(knownHand(state, index).map((c) => c.id)))
            const seedBase = (getRandomCursor() ^ 0x9e3779b9) >>> 0
            const values = new Map<PlayOption, number>()
            for (const entry of near) {
                const samples: number[] = []
                for (let sample = 0; sample < rolloutSamples; sample++) {
                    const value = rolloutAction(state, playerId, entry.option.act!,
                        knownIds, (seedBase + sample * 0x85ebca6b) >>> 0, { plies: rolloutPlies })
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
    } else if (!appliedForce && aiState.rolloutDepth === 0 && experimentOn(aiFaction, 'value_prior', true)) {
        applyValuePrior()
    }
    // 搜索没改写时把决定权交回先验（F-375）。`macro_pimc` 与 `value_prior` 本来是互斥的
    // `else if`，完整档只走前者，先验在真实对局里是死代码；这里让「搜索有把握就听搜索，
    // 没把握（`swapped === false`）就退回先验复核」，两段串起来而不是二选一。
    // 默认关：要先在完整档量出「会推翻多少次、推翻成什么」再谈强弱。
    if (!appliedForce && aiState.rolloutDepth === 0 && experimentOn(aiFaction, 'value_guard', false)
        && experimentOn(aiFaction, 'value_prior', true)
        && searchMeta !== null && !searchMeta.swapped) {
        applyValuePrior()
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
            aiState.lastPlayTrace = {
                plan,
                objective: objective ? {
                    kind: objective.kind,
                    targetIndex: objective.targetIndex,
                    reason: objective.reason,
                    sequence: objective.sequence,
                } : null,
                targetScores: aiState.lastTargetScores ?? undefined,
                candidates: options.map((candidate) => ({
                    key: candidate.key,
                    score: Math.round(candidate.score),
                    gain: Math.round(candidate.value.gain),
                    risk: Math.round(candidate.value.risk),
                    strategic: Math.round(candidate.value.strategic),
                    final: finalByCandidate.get(candidate),
                    chosen: candidate === option,
                    plans: candidate.plans,
                    act: candidate.act ?? candidate.replayAct,
                })),
                search: searchMeta,
            }
            return true
        }
    }
    endDecision(dc, 'play', 'PASS', finalRecords, { plan, forced: null })
    return false
}



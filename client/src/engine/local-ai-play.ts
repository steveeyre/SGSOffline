/**
 * 出牌阶段的 AI 主循环（`aiPlayOne`）：把局面折成候选清单、排序并执行一个动作，同时记录 `PlayTrace`。
 */
import { xiaofanCardUsable } from './game-actions/xiaofan-usable'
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
    GeneralInstance,
    ResponseType,
    SeatRole,
    SkillType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { getActiveGeneral, checkGameOver, getAttackRange, getHandLimit } from './game-state'
import { getGeneralById, getSkillDefById, skillBaseId, skillMatches } from './generals'
import { isLordRole } from './lord-role'
import { canPlayAsNegate, canUseChengqiAsNegate, isBlackCard, isDodgeCard, isPeachCard, isRedCard, isSlashCard } from './card-utils'
import { cardNameLength } from './card-name-length'
import { targetedThisTurn } from './game-actions/target-registry'
import { canResetChainTarget, getCentralCards, getDiscardPileCards, slashIgnoresQuota, wineUsableThisTurn, wukuangMiddleNoLimit } from './game-actions/base'
import { fenjianDuelCard } from './game-actions/xiahourong-skills'
import { wumouConvertsToSlash } from './game-actions/lvbu-shen-skills'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import { checkAndOpenNegateWindow, findNearestTargets, processAutoExecutePending } from './game-actions/skill-core'
import { countTuishiFailures, virtualSlashTargetIndices } from './game-actions/card-play-tail'
import { handleNegateRespond, handleRespond, negateWindowTimeout, xiaofanCategoryCount, xiaofanResponseCandidates } from './game-actions/respond-tail'
import { handleUseCard, lukaiXuanzhuUsable } from './game-actions/skill-resolve'
import { handleUseSkill, pingjianVisitorSkills } from './game-actions/skill-use'
import { kingdomOf, currentPhaseKey } from './game-actions/base'
import { setRejectedActionsMuted } from './game-actions/respond'
import { AI_PLAYER_ID, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { slashMaxTargets } from './game-actions/card-play'
import { getRandomCursor, randomInt, setRandomCursor } from './rng'
import { synergyWeight } from './general-meta'
import { bestDeployment, pickValue, positionScore, rankDeployments } from './position-score'
import { DECK_META_TONGSHUAI161, deckMetaOf, expectedSlashes, type DeckMeta } from './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateCounterDirection, negateScore, presetPriority, targetScore, enemyRankScore,
    reachableFocus, viableActions,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import { OBJECTIVE_TARGET_BONUS, detectObjective, objectiveFocusIndex, type ObjectivePlan } from './ai-objective'
import { aiObjectiveHint } from './ai-objective-hint'
import { decideUnregisteredSkill } from './ai-skill'
import { activeAbility, focusMargin, tauntScore, tauntVector } from './ai-taunt'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire, lossBenefit, suitAffinity } from './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import { chainSplashValue, dodgeHoldValue, delayedSuccessChance, evaluateAoe, aoeImmune, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, slashNature, teamView } from './ai-forecast'
import { damageAppetite, damageSeverity, effectiveDamage } from './ai-damage'
import { planGuanxing } from './ai-guanxing'
import {
    duplicateEquipPenalty, duplicateKeepDelta, equipKeepValue, keepBaseOf, keepTieBreak,
    skillKeepDelta, situationalKeepDelta, trickKeepValue,
} from './ai-keep'
import { macroBudget, macroScore, macroSearchPlan, pickMacroReps, sequentialStop, macroOf, MACRO_MARGIN, MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, expectimaxBudget, opponentWeights, combineBranches, responseBeliefKind, ismctsBudget, DECISION_NODE_CAP, decisionClassOf, type MacroRepFunnel, type OpponentModel } from './ai-pimc'
import { ismcts, type IsmctsResult } from './ai-ismcts'
import { leafScore, valueOf } from './ai-value'
import { enemyPlans, exportDeckTop, exportMemory, guessHand, handDodgeChance, importDeckTop, importMemory, knownDeckTop, knownHand, knownSuits, predictEnemyTurn, rememberDeckTop } from './ai-memory'
import { likelyPeachHolders, saveChance } from './ai-belief'
import { declineOf, exportDeclines, importDeclines } from './public-events'
import { handTendencyOf, type HandTendency } from './hand-tendency'
import { killEndsGame, lethalLine, responseOdds } from './lethal'
import { determinizeUnknown, publicViolations } from './ai-determinize'
import { draftScore, predictRivalPick, scoreGeneral, scoreGeneralForRole, coreScoreOf, decidePickYield, aiDraftRaw, aiDraft } from './ai-draft'
import type { DraftScore, RivalPickPrediction, PickYieldDecision } from './ai-draft'
import { staticKeepValue, buildKeepContext, applyKeepContext, keepValue, contextualKeepValue, keepValueInContext, discardKeepDelta, zhihengPayCards } from './ai-keep-context'
import type { KeepContext } from './ai-keep-context'
import {
    ROLLOUT_MAX_CANDIDATES, ROLLOUT_PLIES, ROLLOUT_SAMPLES, ROLLOUT_TIE_WINDOW,
    VALUE_MAX_CANDIDATES, VALUE_SWAP_MARGIN, VALUE_TIE_WINDOW,
    aiChooseUnit, applyPlayAction, applyRespondPatches, distanceTo, expectimaxRollout, finishRespond,
    initAiMcts, ismctsSearch, pickDirection, respondKeyOf, rolloutAction, rolloutNegate, rolloutRespond,
    sampleWorld, spareDraws, stealSlotOf, withSampledWorld,
} from './ai-sim'
import type { AiTraceSnapshot, CollectedPlayOption, PlayAction } from './ai-sim'
import { playTail } from './local-ai-play-tail'
import { playCandidates, type AllyConduitPlan, type SelfFireConduitPlan } from './local-ai-play-candidates'
import { borrowSwordPairOk, ENGINE_TARGET_TRICKS, cardUseInfo, quoteVirtualUse, skillUseInfo, slashQuota, usableCardIds, zhichiImmuneNow } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill, skillBlockedReason, skillKingdomAllowed } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { beginDecision, endDecision, setAuditMuted } from './ai-audit'
import { activeTeachTable, isTeachComplex, teachAdjustment } from './ai-teach'
import { applyChoicePatches, applyPatchToOptions, experimentOn, forcedPlayRule, hasHookRules, noteExperiment, noteThresholdDecision, pickBestChoice, setVariantMuted, thresholdFor, type Choice } from './ai-variant'
import {
    EQUIP_SLOTS,
    blockedByKongcheng,
    blockedByWeimu,
    canWeijing,
    cardRiches,
    cardRichness,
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
    pickAllyStealCard,
    pickZhenshanPartner,
    pickXiewanDodgePair,
    planPeachSave,
    rankEnemies,
    slashTargetValue,
    takeAoeDamageByChoice,
    deckTopGoesToFriend,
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
import { bestStealSlot, dismantleTargetScore, duanliangTargetLegal, duanliangTargetPriority, isJiaozhaoSealed, jinjiuTurnsWineIntoSlash, juzhanForbiddenIndices, kongchengGiftBlocked, pickBanghuaiChoice, pickBolongTarget, pickDanshouChoice, pickJiefanTarget, pickJieyinPayment, pickQingnangPlan, pickYijiReceiver, rendeOpportunity, selfTargetOnly, shenxingComboPay, stealableEquipSlots } from './general-playbook'
import { xiahuiLocksCard, jileiLocksCard } from './game-actions/legal-gates'
import { fenshiExtraAllowed } from './game-actions/fenshi-predicates'
import { mingfaAvailable } from './game-actions/caozhen-skills'
import { equipCardValue, DAMAGE_TRICK_NAMES, KILL_OFFER_KEYS, KILL_WINDOW_BOOST, isDamageCardLike, isEnemy, myGenerals, slotAlreadyMatches, isDelayedTrickInJudgeZone, equippedCards, surplusCardIds, junkCardIds, medianOf, skillAction, aiAct, enterPlayKeepContext, deepEatPeach } from './local-ai'
import { peachExposure, peachKeepByRule, survivalWorth } from './ai-peach-keep'
import { xiangfuItemOf, xiangfuItemWanted, xiangfuItemUsable, fanceQuoteScore } from './ai-quote-rules'
import { fanceCandleFieldCard } from './game-actions/changxi-skills'

import { offerExtendedSkillCandidates } from './ai-play-skill-offers'
import { aiArmorCard, aiArmorName, aiHasArmor, aiHasHorse, aiHasWeapon, aiWeaponCard, aiWeaponName } from './ai-equip'

export type PlayOption = {
    key: string
    score: number
    plans: PlanKind[]
    value: ActionEstimate
    run: () => unknown
    /** 可供前瞻推演重放的结构化动作；没有标注的候选不参与 rollout */
    act?: PlayAction
    /** 仅用于离线轨迹重放；搜索仍只读取 act，避免补数据扩大搜索候选。 */
    replayAct?: PlayAction
}

/**
 * `belief_peach_guard`（默认关）的两个常量：
 * 1. 敌方阵营「可能有桃」的救回概率门槛（公开后验，`ai-belief.saveChance`）；
 * 2. 先拆桃再斩杀时给拆/顺的战略加分上限（按救回概率折算，概率越高越该先拆）。
 *
 * 加分与斩杀窗口的 `KILL_WINDOW_BOOST`（120）同量级：先拆桃本身就是斩杀路径的一步，
 * 不是一次普通的过牌/控制动。低于这个量级时，规则层的【杀】凭斩杀命中分
 * （`terms.killChance` + `killBonus`）仍会压过拆/顺，顺序就翻不过来。
 */
const PEACH_GUARD_SAVE_CHANCE = 0.4
const PEACH_GUARD_BONUS = 120

/** 出牌阶段执行一个动作；返回 false 表示无牌可出 */
export function aiPlayOne(state: GameState, playerId: string, collectOnly = false): boolean {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    // 陷阵（界高顺）拼点没赢：本回合下一张使用的牌会被取消并令唯一目标摸两张牌。
    // 与其把牌送给敌人，不如直接结束出牌阶段，把取消标记留到回合结束自然清除。
    // 与 game-actions/base.ts 同口径：标记与回合序号都为 undefined 不算同一回合
    // （夹具/未走回合流程的局面 turnSerial 未赋值，undefined === undefined 会误判成陷阵没赢）
    if (!collectOnly && active.xianzhenTurn !== undefined && active.xianzhenTurn === state.turnSerial
        && active.xianzhenCancelTurn === state.turnSerial) return false
    // 矫诏（司马懿-竞）声明过的牌仍留在手里，但只能通过矫诏本身打出：引擎会先拦到矫诏
    // 分支，而该分支拒绝以自己为目标，装备/无中生有这类候选必然整张作废。
    // 黠慧（董白）：带“黠慧”标记的黑牌在持有者体力值减少前不能使用/打出/弃置，
    // 引擎会整张拒绝（一次拒绝就让候选作废），所以手牌闸门里一并排掉。
    const hand = (active.hand ?? [])
        .filter((c) => !isJiaozhaoSealed(active, c.id) && !xiahuiLocksCard(active, c) && !jileiLocksCard(active, c))
    const self = state.activeGeneralIndex
    // 出牌阶段的 keep 上下文（`experiments.keep_ctx_play`）：让「静态底价 + 目标修正」在出牌阶段也生效，
    // 而不是只有对牌/应答路径才看目标。开关关闭时等价于旧行为（keepCtx 保持原样）。
    enterPlayKeepContext(state, playerId, self)
    // 惴恐 / 龙临：本回合（阶段）使用牌只能指定自己为目标。引擎只在使用牌这条
    // 通道上校验（handleUseCardImpl），技能通道不受限，所以技能不套这层拦截。
    // 判据只有「显式指定了他人」：群体锦囊的目标由引擎内部展开，targetIndices 为空时
    // 引擎那侧的 targets 也是空的，some() 恒为假 —— 桃园/五谷/南蛮/万箭/铁索在惴恐下
    // 全部合法，把它们一并拦掉会让整个出牌阶段空过。
    const selfOnly = selfTargetOnly(state, active)
    // 拒战（严颜）：引擎按“显式指定的目标”比对，命中就整张拒绝（可同时有多个目标）
    const juzhanBlocked = juzhanForbiddenIndices(state, active)
    const targetsOthers = (indices: number[]): boolean =>
        indices.some((i) => i !== self)

    const use = (card: Card, targetIndices: number[], extra?: Record<string, unknown>): boolean => {
        // 引擎 handleUseCard 无条件拦截「本回合不能使用手牌」（劝谏/绝忾余波），
        // 包括技能生成的虚拟牌；候选层同口径整类拦掉
        if (active.cannotUseHandTurn === state.activeGeneralIndex) return false
        if (selfOnly && targetsOthers(targetIndices)) return false
        if (juzhanBlocked.length > 0 && targetIndices.some((i) => juzhanBlocked.includes(i))) return false
        if (active.zhouyuShanMieguoForbidden?.length && targetIndices.some((i) => active.zhouyuShanMieguoForbidden!.includes(i))) return false
        // 手牌先过一遍统一口径（legal-actions.ts）：引擎要拒的牌不必真的打到引擎里，
        // 一次拒绝就会让整张作废。闪/无懈在技能转化后仍可用，所以只看非 responseOnly 的原因。
        // 重铸不是「使用」，允许空目标
        const recasting = extra?.recast === true
        // 【杀】与需要目标的锦囊空目标必然被引擎拒绝：无论牌在不在手牌里都先挡住。
        // 但南蛮/万箭这类群体的目标是引擎内部展开的，legal-actions 对它们返回空 targets，
        // 空目标正是正确用法 —— 一并拦掉会让这两张牌永远报得出候选、却永远打不出去。
        const engineTargets = ENGINE_TARGET_TRICKS.has(card.name)
        if (!recasting && targetIndices.length === 0 && !engineTargets
            && (isSlashCard(card) || DAMAGE_TRICK_NAMES.includes(card.name))) return false
        // 龙怒（神刘备）阴形态：普通锦囊视为雷【杀】，只能指定一名攻击范围内的角色
        if (active.longnuThunderPhase && card.category === CardCategory.TRICK
            && card.name !== TrickCardName.NEGATE && targetIndices.length !== 1) return false
        if (active.hand.some((c) => c.id === card.id)) {
            const info = cardUseInfo(state, playerId, card.id)
            if (!info.usable && !info.responseOnly) return false
            // 借刀杀人（含帷幕把黑牌当借刀杀人）：两个目标都要能成为这张牌的目标、且被杀者在
            // 持刀者攻击范围内。流转（刘巴）会让结算层静默剔除目标，剔完只剩一名时引擎
            // 报「需要两名目标」——必须先在这里挡住。
            const borrowLike = card.name === TrickCardName.BORROW_SWORD || extra?.weimu === true
            if (borrowLike) {
                if (targetIndices.length !== 2) return false
                if (!borrowSwordPairOk(state, active, card, targetIndices[0], targetIndices[1])) return false
                return handleUseCard(state, playerId, { cardId: card.id, targetIndices, extra }) === undefined
            }
            // 需要目标的牌（杀 / 决斗 / 火攻 / 铁索…）空目标必然被引擎拒绝，直接不报价
            if (!recasting && info.targets.length > 0 && targetIndices.length === 0) return false
            if (info.targets.length > 0 && targetIndices.some((i) => !info.targets.includes(i))) return false
            return handleUseCard(state, playerId, { cardId: card.id, targetIndices, extra }) === undefined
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
    // 敌方按威胁排序：主帅 > 低血 > 少手牌，集火目标再额外加权。
    // 自己永远不算敌方——叛探（高定）会改自己的势力，改完 `isEnemy(self)` 会为真，
    // 若不过滤，出招候选就会把【杀】指定给自己，引擎判「目标无效」整条作废。
    const enemies = rankEnemies(state, playerId, strategy.focusIndex).filter(({ index }) => index !== self)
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
    const unlimitedSlashes = knowsSkill(active, 'zhangfei_paoxiao') || aiHasWeapon(state, active, EquipmentCardName.CROSSBOW)
    // 出牌决策表：基础分 + 动态修正分（数值见 ai-policy.ts）。
    // 每个候选标注它属于哪条计划，由计划总分决定先走哪条线；
    // 执行成功后 aiAct 会重新进入本函数，用最新状态重新评分。
    let objective: ObjectivePlan | null = null
    const options: PlayOption[] = []
    // 全部候选都收集，负分候选也保留：复盘时要能看到被排除的选项。
    // 传了 value 的动作给出收益/风险/战略分解；目标匹配的动作再按序列位置加分。
    const offer = (
        key: string, score: number, plans: PlanKind[], run: () => unknown,
        value?: ActionEstimate | PlayAction,
        act?: PlayAction,
        actSearchEligible = true,
    ): void => {
        const FENSHI_BONUS_KEYS = ['dismantle', 'steal', 'iron_chain', 'nanman', 'wanjian', 'draw_two', 'duel', 'fire_attack']
        const fenshiBonus = FENSHI_BONUS_KEYS.some(k => key === k || key.startsWith(`${k}_`) || key.startsWith(`${k}:`))
            && fenshiExtraAllowed(state, active) ? 18 : 0
        const adjustedScore = score + fenshiBonus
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
            : estimateAction({ preset, gain: 0, risk: 0, strategic: adjustedScore - preset + totalBoost })
        const replayAct = act ?? actionValue
        options.push({
            key, score: estimate.immediate, plans, value: estimate, run,
            act: actSearchEligible ? replayAct : undefined,
            replayAct,
        })
    }

    const jinjiuWines = jinjiuTurnsWineIntoSlash(active)
        ? hand.filter((c) => c.name === BasicCardName.WINE)
        : []
    const wumouTricks = knowsSkill(active, 'lvbu_shen_wumou')
        ? hand.filter((c) => wumouConvertsToSlash(active, c))
        : []
    // 无谋：普通锦囊只能当【杀】使用；有真【杀】时优先真杀，没有时才把锦囊转杀，
    // 避免把无中生有/顺手等关键单目标锦囊随手烧成杀。
    // 南蛮/万箭转【杀】可同时指定多个目标，即使手里有真【杀】也要作为多刀候选参与比较。
    const wumouMultiTricks = wumouTricks.filter((c) =>
        c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS)
    const slashesInHand = [
        ...hand.filter(isSlashCard),
        ...jinjiuWines,
        ...(hand.some(isSlashCard) || jinjiuWines.length > 0 ? wumouMultiTricks : wumouTricks),
    ]
    // 濒死时的【酒】救不了命，且禁酒持有者的酒只能当杀打（且必须选目标），
    // 若当作「喝一口酒加伤」直接出，引擎会报「请选择【杀】的目标」并整回合空过。
    const wineCard = jinjiuTurnsWineIntoSlash(active) ? undefined : hand.find((c) => c.name === BasicCardName.WINE)
    // 一回合只能用一次酒：酒杀会清空 wineDrunk，光看它会重复报价并被引擎拒绝
    const wineReady = !!wineCard && wineUsableThisTurn(state, active, wineCard)
    const inRangeFoes = enemies.filter(
        ({ g, index }) => !blockedByKongcheng(g) && !zhichiImmuneNow(state, index)
            && !juzhanBlocked.includes(index)
            && getAttackRange(active, g, state.generals).inRange
    )
    // 用配额判定而不是「首张杀」：诸葛连弩第 5 张、天义落败后的杀都会被引擎拒绝，
    // 一次被拒就整回合空过（配额口径与引擎、界面提示共用 legal-actions.ts）。
    // 「不计入次数限制」的【杀】不占额度，但豁免多半看目标（逐北/雄乱/立牧…），
    // 必须逐目标问一遍：拿全体敌人一起问会在「只有一个目标受豁免」时误判为可出杀。
    const canAttack = state.attackUsedThisTurn < slashQuota(state, active)
        || hand.some(c => isSlashCard(c)
            && ((wukuangMiddleNoLimit(state, active, c) && enemies.length > 0)
                || inRangeFoes.some(f => slashIgnoresQuota(state, active, c, [f.g]))))
    // 陷阵（界高顺）拼点没赢：本回合不能对该角色使用【杀】（跨回合不生效）。
    // 引擎在 handleBasicCard 的杀分支里整张拒绝，而求援会在结算时追加目标，
    // 只要原目标里有这个人这张杀就永远出不去 —— seed 6246 因此把同一张杀
    // 重复选了近 3 万次，一局停在 5 位武将的第 84 大回合。
    const xianzhenBlocked = active.xianzhenTurn === state.turnSerial ? active.xianzhenLoseIndex : undefined
    const slashFoes = inRangeFoes.filter(({ index }) => index !== xianzhenBlocked)
    // 关卡目标提示：只在爬塔注册；生擒目标在血量见底时禁止 AI 继续加伤害
    const objectiveHint = aiObjectiveHint(state, state.players[playerId]?.faction ?? active.faction)
    const avoidKillIndex = objectiveHint?.avoidKillIndex
    // 斩杀线：杀/酒之外还算上决斗、南蛮万箭与火攻（口径集中在 lethal.ts）
    const lethalOf = (index: number) => {
        const line = lethalLine(state, playerId, index, {
            wineReady,
            canSlash: canAttack,
        })
        if (index !== avoidKillIndex) return line
        // 生擒目标不能被“斩杀”：把最大伤害压到目标剩余血量以下，killWindow 也就不会打开
        const hp = state.generals[index]?.hp ?? 1
        return { ...line, lethal: false, maxDamage: Math.min(line.maxDamage, Math.max(0, hp - 1)) }
    }
    const killTarget = enemies.find(({ index }) => lethalOf(index).lethal)
    const killWindow = !!killTarget
    // 本回合最大可造成伤害：供复盘与贴延时前的判断使用
    const damagePotential = enemies.reduce((max, { index }) => Math.max(max, lethalOf(index).maxDamage), 0)
    // 先手方拿二连，资源前置更激进；后手方四连，前期收敛保留
    const aiFaction = state.players[playerId]?.faction
    const aggressive = state.roundState?.firstMover === aiFaction
    // 斩杀期望：把“能杀”折成“真能杀掉”（闪/防具 → 桃救 → 无懈），默认关闭
    const useKillExpectimax = experimentOn(aiFaction, 'kill_expectimax')
    const killExpectimaxTarget = (targetIndex: number, block: number): number => {
        noteExperiment('kill_expectimax')
        return responseOdds(state, playerId, targetIndex, { block }).land
    }
    // 对手响应节点：根动作之后显式展开「响应 / 放弃」两支，默认关闭
    const useOpponentExpectimax = experimentOn(aiFaction, 'opponent_expectimax')
    // 对手模型固定用平均（原 opponent_worst / opponent_conservative 两个开关从没有 A/B 证据，已删除）
    const opponentModel: OpponentModel = 'average'
    // ISMCTS 原型：主回合出牌用信息集树代替 PIMC，默认关闭
    const useIsmcts = experimentOn(aiFaction, 'ismcts_root')
    const useNeedGift = experimentOn(aiFaction, 'gift_need_model', true)
    // 受威胁程度：主帅血线优先，其次残血边锋与人数差
    const commander = myGenerals(state, playerId).find(({ g }) => isLordRole(g.seatRole))?.g
    const underThreat = (commander?.hp ?? 9) <= 2 || allies.some(({ g }) => g.hp <= 1) || enemies.length > allies.length
    // 搜索档位（normal/critical）用的信号，和 underThreat 分开：人数劣势在斗地主里是常态
    // （地主天然 1v2），拿它当「关键决策」会让每次出牌都按 critical 预算搜 3800 步。
    const searchCritical = (commander?.hp ?? 9) <= 2 || active.hp <= 2 || allies.some(({ g }) => g.hp <= 1)
    const enemyCommander = enemies.find(({ g }) => isLordRole(g.seatRole))
    const commanderKill = !!enemyCommander && lethalOf(enemyCommander.index).lethal
    // 目标层：先定“这一回合最该达成的一件事”，再让候选围绕它排序
    objective = detectObjective({
        focusIndex: strategy.focusIndex,
        allies,
        enemies,
        plans,
        killWindow,
        commanderKill,
        hints: objectiveHint ? [objectiveHint] : undefined,
    })
    // 目标层落地：detectObjective 选定的座位就是本回合默认的敌方目标。
    // 保护队友/解延时打的是自己人，这两类不参与敌方目标加权，退回战略层集火目标。
    const objectiveTarget = objectiveFocusIndex(objective, enemies)
    const preferredTarget = objectiveTarget >= 0 ? objectiveTarget : strategy.focusIndex
    const tempo = matchTempo(state, playerId, { killWindow, commanderKill })
    // 对手正在针对谁：主帅被压就转防守，自己被压就提前穿防具
    if (strategy.pressureIndex >= 0) {
        const pressed = state.generals[strategy.pressureIndex]
        if (pressed && isLordRole(pressed.seatRole)) tempo.defense += 10
        if (strategy.pressureIndex === self) tempo.defense += 8
    }
    // 对手在攒牌：他们大概率握着杀/无懈，决斗与关键锦囊都要打折
    if (strategy.enemySaving) tempo.hold += 8
    const deck = deckInfo(state, active)
    const peaches = hand.filter(isPeachCard).length
    const dodges = hand.filter(isDodgeCard).length
    const danger = underThreat || active.hp <= 1
    const edgeGain = enemies.length > allies.length ? 1 : 0
    // 目标评分统一入口：防御期望与斩杀概率按动作类型给出，其余项共用
    const terms = (target: GeneralView, extra: { defense?: number; killChance?: number; armorMatch?: boolean; ally?: boolean; allyRisk?: number }) =>
        targetScore(target, { taunt: tauntScore(tauntVector(state, target)), edgeGain, chained: target.chained, ...extra })
            + (state.generals.indexOf(target) === preferredTarget ? OBJECTIVE_TARGET_BONUS : 0)
    // 观测：记录所有敌方目标的基础评分。只写不读，不进决策——
    // 目标在候选生成前就定了，没有备选可比，只能靠这份快照回答「为什么没打残血那个」。
    aiState.lastTargetScores = enemies.map(({ g }) => ({
        index: state.generals.indexOf(g),
        score: Math.round(targetScore(g, { taunt: tauntScore(tauntVector(state, g)), edgeGain, chained: g.chained })),
        hp: g.hp,
    }))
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

    // 桃：出牌阶段只能对自己用。「留一张救队友」还是「现在就吃」是 `PEACH_SAVE` 那个决策——
    // 旧口径只看自己手里有没有第二张，看不到队里还剩几张桃、队友是不是快倒了、
    // 这张留在手里会不会到弃牌阶段白扔、会不会被拆被顺。
    // `peach_keep_team` 打开后按全队净收益判，判不出两可时再交给推演。
    if (active.hp < active.maxHp) {
        const peach = hand.find(isPeachCard)
        const surplusPeach = peaches >= 2
        let eat = surplusPeach || active.hp <= 1
        // 低体力（≤2）且手牌超上限：吃桃 = 体力 +1（手牌上限跟着 +1）且桃离手，
        // 一共少弃至多 2 张。只有「不吃就保不住的那几张」里真有牌（保留值 ≥70，高于废牌线 60）
        // 才值得换；为保住闪电这类废牌吃桃不划算，桃留着还能救自己/队友（考题 2.2）。
        // 高体力（≥3）自保压力小，不为了多留牌吃桃（考题 2）。
        let eatForCards = false
        if (!eat && peach && active.hp <= 2) {
            const excess = hand.length - getHandLimit(active, state.generals)
            if (excess > 0) {
                const saved = hand
                    .filter((c) => c !== peach)
                    .sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, Math.min(2, excess))
                eatForCards = saved.some((c) => keepValue(c) >= 70)
                if (eatForCards) eat = true
            }
        }
        if (peach && experimentOn(aiFaction, 'peach_keep_team')) {
            // 队友里最值得保的那个：主帅优先，其次按 `survivalWorth()` 的同一把尺子比
            const worstAlly = state.generals
                .filter((g, index) => index !== self && g.alive
                    && !isEnemy(state, g, playerId) && g.hp <= 2)
                .map((g) => ({ g, worth: survivalWorth({
                    commander: isLordRole(g.seatRole),
                    hp: g.hp, maxHp: g.maxHp, hand: g.hand.length,
                }) }))
                .sort((a, b) => b.worth - a.worth)[0]
            // `incoming` 上面那个口径是「主帅这一轮要吃的伤害」，拿它判自己吃不吃桃是错位的：
            // 边锋没挨打却以为要挨打、或者主帅在挨打而自己安全。这里按「目标=自己」重算一遍，
            // 只在开关打开且自己已受伤时算，一次决策一次敌人预测。
            const incomingSelf = enemies.reduce((sum, { index }) =>
                sum + predictEnemyTurn(state, playerId, index, self).damage, 0)
            const verdict = peachKeepByRule({
                hp: active.hp,
                maxHp: active.maxHp,
                hand: hand.length,
                handLimit: getHandLimit(active, state.generals),
                teamPeaches: team.peaches,
                allyLowHp: !!worstAlly,
                incoming: incomingSelf,
                selfWorth: survivalWorth({
                    commander: isLordRole(active.seatRole),
                    hp: active.hp, maxHp: active.maxHp, hand: hand.length,
                }),
                allyWorth: worstAlly?.worth ?? 0,
                // 队友手上的桃就是他的自救能力：团队池里的这张桃对他不是「多救一命」而是「多一张余粮」
                allySelfPeaches: worstAlly ? worstAlly.g.hand.filter(isPeachCard).length : 0,
                exposure: peachExposure(enemies.reduce((sum, { g }) => sum + g.hand.length, 0)),
            })
            eat = verdict
                ? verdict.eat
                : (deepEatPeach(state, playerId, self, peach.id) ?? (surplusPeach || active.hp <= 1))
        }
        if (peach && eat) {
            offer('peach', BASE_SCORE.peach + (surplusPeach ? 20 : 0)
                + (active.hp <= 1 ? 15 : 0)
                + (eatForCards ? 12 : 0),
                ['defense'], () => use(peach, []), undefined,
                { kind: 'card', cardId: peach.id, targetIndices: [] })
        }
    }
    // 活墨（钟繇）：手里没有桃时，黑色非基本牌当桃救急。
    // 活墨会把这张黑色牌置于牌堆顶（由下家摸到）：下家是己方给价值最高的，下家是敌人给最没用的
    if (active.hp < active.maxHp && knowsSkill(active, 'zhongyao_huomo')
        && !(active.basicUsedThisTurn ?? []).includes(BasicCardName.PEACH)) {
        const hmActiveIdx = state.generals.indexOf(active)
        const hmToFriend = hmActiveIdx >= 0 && deckTopGoesToFriend(state, hmActiveIdx, playerId)
        const blackForPeach = hand
            .filter((c) => c.category !== CardCategory.BASIC &&
                (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
            .sort((a, b) => hmToFriend ? keepValue(b) - keepValue(a) : keepValue(a) - keepValue(b))[0]
        if (blackForPeach && active.hp <= 1 && !peaches) {
            offer('huomo_peach', BASE_SCORE.peach - 12, ['defense'],
                () => use(blackForPeach, [self], { huomo: 'peach' }), undefined,
                { kind: 'card', cardId: blackForPeach.id, targetIndices: [self], extra: { huomo: 'peach' } })
        }
    }
    const drawTwo = hand.find((c) => c.name === TrickCardName.DRAW_TWO)
    const drawTwoReady = !!drawTwo && spareDraws(state) > 0
    // 免费过牌通常先结算，让后续装备、酒和拆顺都基于真实手牌重新排序；但不能盖过
    // 已经存在的即时斩杀，也不能抢在「拆/顺掉防具或 +1 马后即可斩杀」的必要前置之前。
    // 这里模拟移除公开装备，不读取牌堆顶或敌方暗手牌。
    const removalOpensKill = !killWindow
        && hand.some((c) => c.name === TrickCardName.DISMANTLE || c.name === TrickCardName.STEAL)
        && enemies.some(({ index, g }) => {
            if (index === avoidKillIndex) return false
            return ([EquipSlot.ARMOR, EquipSlot.PLUS_HORSE] as const).some((slot) => {
                if (!g.equip[slot]) return false
                const stripped = { ...g, equip: { ...g.equip, [slot]: undefined } } as typeof g
                const simulated: GameState = {
                    ...state,
                    generals: state.generals.map((general) => general === g ? stripped : general),
                }
                return lethalLine(simulated, playerId, index, { wineReady, canSlash: canAttack }).lethal
            })
        })
    // 敌方明牌握着【无懈可击】且手里有能先打出的拆/顺时，先用低价值锦囊逼无懈，
    // 别让【无中生有】抢在前面被直接抵消（考题26）。
    const foeKnownNegate = enemies.some(({ index }) =>
        (guessByIndex.get(index)?.known ?? []).some((c) => c.name === TrickCardName.NEGATE))
    const hasBaitTrick = foeKnownNegate && hand.some((c) => {
        if (c.name !== TrickCardName.STEAL && c.name !== TrickCardName.DISMANTLE) return false
        const info = cardUseInfo(state, playerId, c.id)
        if (!info.usable) return false
        return enemies.some(({ index, g }) => hasCard(g) && !blockedByWeimu(g, c)
            && !zhichiImmuneNow(state, index)
            && info.targets.includes(index)
            && (c.name === TrickCardName.DISMANTLE || knowsSkill(active, 'huangyueying_qicai')
                || distanceTo(state, active, g) <= 1))
    })
    const cycleFirst = drawTwoReady && !killWindow && !removalOpensKill && !hasBaitTrick
    // 已知敌方有无懈且手里有诱饵锦囊时，过牌让位给诱饵：先拿诱饵换掉无懈，再打无中生有。
    const drawTwoBaitDefer = hasBaitTrick ? 25 : 0
    // 无谋会把普通锦囊强制当【杀】；此处若仍按【无中生有】报价，闭包会指定自己并被引擎拒绝。
    // 该牌已由杀转化分支按敌方目标报价，不重复保留一条必然非法的 draw_two。
    if (drawTwo && drawTwoReady && !knowsSkill(active, 'lvbu_shen_wumou')) {
        offer('draw_two', BASE_SCORE.draw_two + (cycleFirst ? KILL_WINDOW_BOOST : 0) - drawTwoBaitDefer,
            ['value'], () => use(drawTwo, [self]), undefined,
            { kind: 'card', cardId: drawTwo.id, targetIndices: [self] })
    }

    // 铁索：先确认过属性伤害才连；没有属性伤害时重铸本身就是过一张未知牌
    const ironChain = hand.find((c) => c.name === TrickCardName.IRON_CHAIN)
    const hasElemental = hand.some((c) => c.name === BasicCardName.FIRE_SLASH) ||
        hand.some((c) => c.name === BasicCardName.THUNDER_SLASH) ||
        hand.some((c) => c.name === TrickCardName.FIRE_ATTACK)
    // 铁索是为了把属性伤害传下去，连的目标必须真是这回合要打的人。
    // 满血的卖血将（郭嘉遗计、曹操奸雄、司马懿反馈）挨这一下等于替对面攒牌：
    // 满血郭嘉本来就不是集火目标，连上去只会把火力摊薄，不如先连边锋。
    const chainScore = (g: GeneralView) => enemyTargetScore(state, g) - (g.hp <= 1 ? 0 : damageBackfire(g))
    const unchainedFoes = ironChain
        ? enemies
            .filter(({ index, g }) => !g.chained && !blockedByWeimu(g, ironChain) && !zhichiImmuneNow(state, index))
            .filter(({ index, g }) => g.hp <= 1 || lethalOf(index).lethal || damageBackfire(g) === 0)
            .sort((a, b) => chainScore(b.g) - chainScore(a.g) || a.index - b.index)
        : []
    // 铁索自绑 + 火攻自己：对自己用【火攻】时展示牌与是否弃同花色牌都由自己决定，
    // 只要付完【火攻】后还有手牌，就能稳定造成 1 点火焰伤害，再经铁索传给横置敌人。
    const fireAttackCard = hand.find((c) => c.name === TrickCardName.FIRE_ATTACK)
    const selfFireDamage = effectiveDamage(active, { amount: 1, nature: 'fire' })
    const selfFireCost = damageSeverity(active, { state, source: active, amount: 1, nature: 'fire' })
    let selfFireConduit: SelfFireConduitPlan | undefined
    if (fireAttackCard && active.hp > selfFireDamage) {
        const fireTargets = cardUseInfo(state, playerId, fireAttackCard.id).targets
        const existingSplash = chainSplashValue(state, active, self, selfFireDamage, 'fire')
        const chainedFoesNow = enemies.filter(({ g }) => g.alive && g.chained)
        if (fireTargets.includes(self) && active.chained && chainedFoesNow.length > 0
            && hand.length >= 2 && existingSplash - selfFireCost > 0) {
            selfFireConduit = {
                chainTargets: [],
                netSplash: Math.round(existingSplash - selfFireCost),
                lethal: enemies.some(({ g }) => g.alive && g.chained && g.hp <= selfFireDamage),
            }
        } else if (ironChain && hand.length >= 3) {
            const chainInfo = cardUseInfo(state, playerId, ironChain.id)
            const chainLegal = (index: number) => chainInfo.usable && chainInfo.targets.includes(index)
            const needSelfChain = !active.chained
            const maxTargets = active.ironChainAnyTargets ? 99 : 2
            const foeLimit = Math.max(0, maxTargets - (needSelfChain ? 1 : 0))
            const fireSeverity = (g: GeneralView) =>
                damageSeverity(g, { state, source: active, amount: selfFireDamage, nature: 'fire' })
            const chainFoes = selfOnly || foeLimit === 0
                ? []
                : unchainedFoes
                    .filter(({ index, g }) => !juzhanBlocked.includes(index)
                        && !(index === avoidKillIndex && g.hp <= selfFireDamage)
                        && chainLegal(index))
                    .sort((a, b) => fireSeverity(b.g) - fireSeverity(a.g)
                        || chainScore(b.g) - chainScore(a.g) || a.index - b.index)
                    .slice(0, foeLimit)
            const chainTargets = [
                ...(needSelfChain && chainLegal(self) && !juzhanBlocked.includes(self) ? [self] : []),
                ...chainFoes.map(({ index }) => index),
            ]
            const selfChainedAfter = active.chained || chainTargets.includes(self)
            const addedSplash = chainFoes.reduce((sum, { g }) => sum + fireSeverity(g), 0)
            const splash = existingSplash + addedSplash
            const netSplash = Math.round(splash - selfFireCost)
            const lethal = enemies.some(({ index, g }) => g.alive && g.hp <= selfFireDamage
                && (g.chained || chainFoes.some((f) => f.index === index)))
                && !(avoidKillIndex !== undefined
                    && enemies.some(({ index, g }) => index === avoidKillIndex && g.alive
                        && g.hp <= selfFireDamage && (g.chained || chainFoes.some((f) => f.index === index))))
            // 目标展示牌已知且手里有同花色牌时，直接火攻本身就是必中；若连环计划只多杀这一个
            // 残血目标，自绑+火攻自己要额外付铁索和自己 1 点体力，不如直接火攻目标（考题25）。
            // 直接火攻无法必中（如考题12）时仍走铁索传导兜底。
            const myFireSuits = new Set(hand.filter((c) => c.id !== fireAttackCard.id).map((c) => c.suit))
            const directGuaranteedLethal = (entry: { index: number; g: GeneralView }) =>
                hand.length >= 3 && entry.g.hand.length > 0 && !blockedByWeimu(entry.g, fireAttackCard)
                && !zhichiImmuneNow(state, entry.index)
                && fireTargets.includes(entry.index)
                && [...knownSuits(state, entry.index)].some((suit) => myFireSuits.has(suit))
            const lethalTargets = new Map<number, { index: number; g: GeneralView }>()
            for (const entry of [...chainedFoesNow, ...chainFoes]) {
                if (entry.g.alive && entry.g.hp <= selfFireDamage) lethalTargets.set(entry.index, entry)
            }
            const directFireCoversLethal = lethalTargets.size === 1
                && [...lethalTargets.values()].every(directGuaranteedLethal)
            if (!directFireCoversLethal && selfChainedAfter && chainTargets.length > 0
                && netSplash > 0 && (chainedFoesNow.length > 0 || chainFoes.length > 0)) {
                selfFireConduit = { chainTargets, netSplash, lethal }
            }
        }
    }
    // 手里有属性伤害且能连两人时，杀要等铁索结算完再出
    const wantsChainFirst = !!ironChain && hasElemental && unchainedFoes.length >= 2
    const selfFireChainReady = !!selfFireConduit && selfFireConduit.chainTargets.length > 0
    // 队友作为铁索传导点火点：先把队友和残血敌人连成同一连环，再火杀/雷杀队友。
    // 藤甲队友吃火伤 +1；白板队友也能作为传导点，因为对手的【闪】挡不住传导伤害。
    // 白板队友只在该传导能直接击杀敌人时使用，避免无谓消耗队友体力。
    const conduitSlash = canAttack
        ? (hand.find((c) => c.name === BasicCardName.FIRE_SLASH)
            ?? hand.find((c) => c.name === BasicCardName.THUNDER_SLASH))
        : undefined
    let allyConduit: AllyConduitPlan | undefined
    if (conduitSlash) {
        const nature = slashNature(conduitSlash)
        if (nature !== 'normal') {
            const conduitCandidates = otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ index, g }) => !!g?.alive
                    && index !== xianzhenBlocked
                    && !blockedByKongcheng(g)
                    && !zhichiImmuneNow(state, index)
                    && getAttackRange(active, g, state.generals).inRange)
                .map(({ index, g }) => {
                    const isVine = aiHasArmor(state, g, EquipmentCardName.VINE)
                    const damage = slashDamageAgainst(state, active, g, conduitSlash)
                    // 必须能伤到队友且队友吃得下这一下（不能把队友打进濒死）
                    if (damage <= 0 || g.hp <= damage) return undefined
                    const needChain = !g.chained
                    if (needChain && (!ironChain || blockedByWeimu(g, ironChain) || zhichiImmuneNow(state, index))) return undefined
                    const chainedFoes = enemies.filter(({ g: eg }) => eg.alive && eg.chained)
                    const secondFoe = needChain
                        ? unchainedFoes
                            .filter(({ index: foeIndex }) => foeIndex !== index && foeIndex !== avoidKillIndex)
                            .slice()
                            .sort((a, b) =>
                                damageSeverity(b.g, { state, source: active, amount: damage, nature })
                                - damageSeverity(a.g, { state, source: active, amount: damage, nature })
                                || a.index - b.index)[0]
                        : undefined
                    const chainTargets = needChain
                        ? [index, ...(secondFoe ? [secondFoe.index] : [])]
                        : []
                    if (chainedFoes.length === 0 && chainTargets.length < 2) return undefined
                    let splash = chainSplashValue(state, active, index, damage, nature)
                    if (needChain && secondFoe) {
                        splash += damageSeverity(secondFoe.g, { state, source: active, amount: damage, nature })
                    }
                    const lethalTargets = [
                        ...chainedFoes,
                        ...(needChain && secondFoe ? [secondFoe] : []),
                    ].filter(({ index: foeIndex, g: foe }) => foe.alive && foe.hp <= damage
                        && foeIndex !== avoidKillIndex)
                    const lethal = lethalTargets.length > 0
                    // 白板队友只在该传导能直接击杀敌人时使用，避免无谓消耗队友体力；
                    // 郭嘉吃这一刀会触发遗计，卖血收益已经折进 damageSeverity 的 allyCost。
                    const yijiCarrier = knowsSkill(g, 'guojia_yiji') || knowsSkill(g, 'guojia_jie_yiji')
                    if (!isVine && !lethal && !yijiCarrier) return undefined
                    const allyCost = damageSeverity(g, { state, source: active, amount: damage, nature })
                    if (splash <= allyCost) return undefined
                    // 残血敌人在攻击范围外，只能靠传导击杀：优先绑健康队友，
                    // 队友不会出【闪】而敌人回合外可能留【闪】（考题29）。
                    const outOfRangeLethal = lethalTargets.some(({ g: foe }) =>
                        !getAttackRange(active, foe, state.generals).inRange)
                    return {
                        allyIndex: index, slash: conduitSlash, damage,
                        nature: nature as 'fire' | 'thunder',
                        needChain, chainTargets, net: splash - allyCost,
                        preferBeforeFoeChain: !isVine && lethal && outOfRangeLethal,
                    }
                })
                .filter((entry): entry is NonNullable<typeof entry> => !!entry)
                .sort((a, b) => Number(b.preferBeforeFoeChain) - Number(a.preferBeforeFoeChain)
                    || b.net - a.net || a.allyIndex - b.allyIndex)
            const pick = conduitCandidates[0]
            if (pick) {
                allyConduit = {
                    allyIndex: pick.allyIndex, slash: pick.slash, damage: pick.damage,
                    nature: pick.nature, needChain: pick.needChain, chainTargets: pick.chainTargets,
                    preferBeforeFoeChain: pick.preferBeforeFoeChain,
                }
            }
        }
    }
    // 铁索不用于横置时，这一张应当整回合最先过掉：先看摸到什么，再决定杀谁、要不要喝酒。
    const chainRecastPending = !!ironChain && !wantsChainFirst && !selfFireChainReady && spareDraws(state) > 0
    // 「还得先过一手牌」：重铸与无中生有都是零成本的换牌，不占出杀次数、不需要目标。
    // 在这之前喝酒/青囊等于拿未知牌赌——酒喝完摸到的可能是另一张杀或闪，青囊弃掉的
    // 可能是刚从牌堆里换来的关键牌。所以这两个动作都要等过牌结算完再报价。
    const cyclePending = chainRecastPending || drawTwoReady
    if (ironChain) {
        if (selfFireChainReady && selfFireConduit) {
            // 自绑 + 火攻自己：先把自己和目标敌人连进同一连环，再用火攻自己稳定传导
            const chainGain = selfFireConduit.netSplash + (selfFireConduit.lethal ? 60 : 0)
            offer('iron_chain', BASE_SCORE.iron_chain_ready + 40 + tempo.burst + chainGain, ['burst'],
                () => use(ironChain, selfFireConduit.chainTargets), undefined,
                { kind: 'card', cardId: ironChain.id, targetIndices: selfFireConduit.chainTargets })
        } else if (allyConduit?.needChain && (allyConduit.preferBeforeFoeChain || !wantsChainFirst)) {
            // 队友横置是属性传导的前置：即使能重铸，也先把队友连进连环
            offer('iron_chain', BASE_SCORE.iron_chain_ready + 40 + tempo.burst + 18, ['burst'],
                () => use(ironChain, allyConduit.chainTargets), undefined,
                { kind: 'card', cardId: ironChain.id, targetIndices: allyConduit.chainTargets })
        } else if (wantsChainFirst) {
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
    const allyHealed = allies.filter(({ g }) => g.hp < g.maxHp).length
    const enemyHealed = enemies.filter(({ g }) => g.hp < g.maxHp).length
    // 桃园只回 1 点；把集火/本回合可斩杀的 1 血敌人抬到 2 血等于替对面脱离击杀线，
    // 哪怕己方回复人数更多（考题19：留牌等击杀 C 后再开）。
    const enemyLeavesKillLine = enemies.some(({ index, g }) => g.hp < g.maxHp
        && (lethalOf(index).lethal
            || (g.hp <= 1 && (index === preferredTarget || index === strategy.focusIndex))))
    const garden = hand.find((c) => c.name === TrickCardName.PEACH_GARDEN)
    if (garden && allyHealed > enemyHealed && !enemyLeavesKillLine) {
        // run 里的方向在执行时算；act 用 'auto' 让 applyPlayAction 在同一时点求值，
        // 两者口径一致，否则离线重放会把桃园按错的方向结算。
        offer('peach_garden', BASE_SCORE.peach_garden + (allyHealed - enemyHealed) * 6, ['value'],
            () => use(garden, [], { direction: pickDirection(state, self, true) }), undefined,
            { kind: 'card', cardId: garden.id, targetIndices: [], extra: { direction: 'auto' } })
    }
    const harvest = hand.find((c) => c.name === TrickCardName.HARVEST)
    if (harvest) {
        // 五谷要由己方支付 1 张牌：己方净增 allyPicks - 1，敌方净增 enemyPicks。
        // 支付后己方净增必须严格多于敌方才值得用；相等时敌方净多 1 张，且后位己方
        // 可能只能捡敌人挑剩的牌（题21：2v2 各拿 2 张，己方净 +1、敌方净 +2）。
        // 智迟免五谷的角色不参与选牌，按实际能拿牌的人数计。
        const allyPicks = allies.filter(({ index }) => !zhichiImmuneNow(state, index)).length
        const enemyPicks = enemies.filter(({ index }) => !zhichiImmuneNow(state, index)).length
        if (allyPicks - 1 > enemyPicks) {
            const cardEdge = allyPicks - enemyPicks - 1
            const net = cardEdge * 8 + (allyDeficit > enemyDeficit ? 6 : -6)
            offer('harvest', BASE_SCORE.harvest + net, ['value'],
                () => use(harvest, [], { direction: pickDirection(state, self, true) }), undefined,
                { kind: 'card', cardId: harvest.id, targetIndices: [], extra: { direction: 'auto' } })
        }
    }

    // 以逸待劳：己方所有角色各摸两张再弃两张，纯过牌且不损己方牌数，己方人数越多收益越大
    const yiyi = hand.find((c) => c.name === TrickCardName.YIYI_DAILAO)
    if (yiyi && !selfOnly) {
        const yiyiInfo = cardUseInfo(state, playerId, yiyi.id)
        if (yiyiInfo.usable) {
            offer('yiyi_dailao', BASE_SCORE.yiyi_dailao + allyIndices.length * 8, ['value'],
                () => use(yiyi, [], { direction: pickDirection(state, self, true) }), undefined,
                { kind: 'card', cardId: yiyi.id, targetIndices: [], extra: { direction: 'auto' } })
        }
    }
    // 调虎离山：令至多两名敌人暂时离场（不能出牌/不能用牌/不能被指定），自己摸一张。
    // 优先封住手里已知握有【桃】/【无懈可击】的敌人，拆掉对方的救援与反制能力。
    const diaohu = hand.find((c) => c.name === TrickCardName.DIAOHU_LISHAN)
    if (diaohu && !selfOnly) {
        const diaohuInfo = cardUseInfo(state, playerId, diaohu.id)
        if (diaohuInfo.usable) {
            const legalFoes = enemies
                .filter(({ index }) => diaohuInfo.targets.includes(index))
                .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                    || a.index - b.index)
            const chosenFoes = legalFoes.slice(0, 2)
            if (chosenFoes.length > 0) {
                const silenceBonus = chosenFoes.reduce((sum, { index }) => {
                    const known = guessByIndex.get(index)?.known ?? []
                    const hasPeach = known.some((c) => c.name === BasicCardName.PEACH)
                    const hasNegate = known.some((c) => c.name === TrickCardName.NEGATE)
                    return sum + (hasPeach ? 12 : 0) + (hasNegate ? 8 : 0)
                }, 0)
                const chosenIndices = chosenFoes.map(({ index }) => index)
                offer('diaohu_lishan', BASE_SCORE.diaohu_lishan + silenceBonus, ['control'],
                    () => use(diaohu, chosenIndices), undefined,
                    { kind: 'card', cardId: diaohu.id, targetIndices: chosenIndices })
            }
        }
    }

    // ── 技能：每个技能单独进候选池，按“收益 − 代价 − 目标质量”评分 ──
    // 给牌类按 cardFit（这名队友能拿这张牌做什么）与两人配合权重选人。
    const alliesButSelf = allies.filter(({ index }) => index !== self)
    const giftAllies = alliesButSelf.filter(({ index }) => !kongchengGiftBlocked(state, index))
    const giftReceiver = (card: Card | undefined) => {
        if (useNeedGift) {
            noteExperiment('gift_need_model')
            return bestGiftTargetByNeed(giftAllies, card, active.generalId)
        }
        return bestGiftTarget(giftAllies, card, active.generalId)
    }
    // 卖血/反击将：非致死的伤害收益要打折
    const backfire = (g: GeneralView) => (g.hp <= 1 ? 0 : damageBackfire(g))

    // 苦肉（标黄盖 ☆苦肉）：多数时候是打爆发：手里有杀能砍、或已经进斩杀线时用血换牌继续找输出；
    // 只有己方优势时才慢苦（缺牌时 1 血换 2 牌并确保摸完不弃牌），
    // 否则黄盖掉血被集火会整场白板。
    if (knowsSkill(active, 'huanggai_kurou')) {
        const allyHp = allies.reduce((sum, { g }) => sum + g.hp, 0)
        const foeHp = enemies.reduce((sum, { g }) => sum + g.hp, 0)
        const allyAdvantage = allies.length !== enemies.length
            ? allies.length > enemies.length
            : allyHp > foeHp
        const hpAfter = { ...active, hp: active.hp - 1 } as typeof active
        const noDiscardAfter = hand.length + 2 <= getHandLimit(hpAfter, state.generals)
        const burstKurou = killWindow || (canAttack && slashesInHand.length > 0 && slashFoes.length > 0)
        const slowKurou = allyAdvantage && hand.length <= 2 && noDiscardAfter
        const kurouOk = active.hp > 2 && !hand.some(isPeachCard) && (burstKurou || slowKurou)
        if (kurouOk) {
            offer('skill:kurou', 60 + (hand.length === 0 ? 8 : 0), ['value'],
                () => useSkill('huanggai_kurou'))
        }
    }
    // 诈降（标黄盖 ☆诈降）：出牌阶段限一次弃 1 牌失去 1 体力，摸三张并获得本阶段红杀增益
    if (knowsSkill(active, 'huanggai_jiangji_zhaxiang') && !onceUsed('huanggai_jiangji_zhaxiang')
        && active.hp >= 2 && hand.length > 0) {
        const fodder = [...hand].filter((c) => !isPeachCard(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (fodder) {
            const safe = active.hp > 2 || hand.some(isPeachCard)
            offer('skill:huanggai_jiangji_zhaxiang', safe ? 56 : 38, ['value'],
                () => useSkill('huanggai_jiangji_zhaxiang', [], [fodder.id]),
                skillAction('huanggai_jiangji_zhaxiang', [], [fodder.id]))
        }
    }
    // 涅槃（界庞统）：限定技，弃置全部区域牌换 3 点体力、三张牌与【覆火】。
    // 手牌/装备不多（弃得少）或已受伤时发动；拿到的【覆火】能把后续伤害转成火焰。
    if (knowsSkill(active, 'pangtong_jie_niepan') && !limitedUsed('pangtong_jie_niepan')) {
        const npCards = hand.length
            + Object.values(active.equip ?? {}).filter(Boolean).length
            + active.judgeZone.length
        const npGain = 3 + (active.maxHp - active.hp) * 2 - npCards * 2
        if ((active.hp < active.maxHp || npCards <= 2) && npGain >= 0) {
            offer('skill:niepan', 44 + npGain, ['value', 'defense'],
                () => useSkill('pangtong_jie_niepan'), skillAction('pangtong_jie_niepan'))
        }
    }
    // 青囊（华佗）：弃一张手牌给己方已受伤角色回复 1 点；通常不对敌方使用，
    // 只有极个别情况（如敌方孙策 1 血，再加 1 点就阻止他魂姿觉醒）才选敌方目标。
    // 目标顺序（自己爆牌弃牌时优先自己 > 主帅/主公 > 体力最低）见 pickQingnangPlan。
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
        const qnBase = (qnTarget.faction === aiFaction ? 30 : 24) +
            (isLordRole(qnTarget.seatRole) ? 16 : 0) +
            (qnTarget.maxHp - qnTarget.hp) * 4
        const qnHeal = Math.min(qnBase, 74) + Math.min(tempo.defense, 12)
        offer('skill:qingnang', qnHeal,
            ['defense', 'value'],
            () => useSkill('huatuo_qingnang', [qingnangPlan.targetIndex], [qingnangPlan.cardId]),
            undefined,
            skillAction('huatuo_qingnang', [qingnangPlan.targetIndex], [qingnangPlan.cardId]))
    }

    // 制衡（孙权 / 界孙权）：按牌在本回合的价值选支付料。
    // 闪通常换掉；桃、无懈按受压/残血/解判定保留，安全进攻窗口只留一张、多余的换掉；
    // 制衡量大时（至少换两张）也可拿低价值【杀】补位——大过牌再摸到杀的概率高。
    // 废牌与超量核心牌优先；伤害锦囊（决斗/AOE 等）不交。
    const zhihengSkill = knowsSkill(active, 'sunquan_jing_zhiheng') ? 'sunquan_jing_zhiheng' : 'sunquan_zhiheng'
    const zhPile = getCentralCards(state).length
    if (knowsSkill(active, zhihengSkill) && !onceUsed(zhihengSkill) && hand.length !== zhPile) {
        const zctx = buildKeepContext(state, playerId, self)
        const paid = zhihengPayCards(hand, zctx, active)
        if (paid.length > 0) {
            offer('skill:zhiheng', 52 + paid.length * 8, ['value'],
                () => useSkill(zhihengSkill, [], paid), skillAction(zhihengSkill, [], paid))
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
    // 摧坚（张虎）：出牌阶段限一次，挑有【闪】/防具的敌人拿其【闪】与防具（同援①后无【闪】也能摸两张）
    if (knowsSkill(active, 'zhanghu_cuijian') && active.zhanghuCuijianPhaseKey !== currentPhaseKey(state)) {
        const zhPickable = enemies.some(({ g }) => g.alive && g.hand.length > 0 && (
            g.hand.some((c) => String(c.name) === String(BasicCardName.DODGE))
            || !!g.equip[EquipSlot.ARMOR]
            || active.zhanghuTongyuanTrickDone === true
        ))
        if (zhPickable) {
            offer('skill:zhanghu_cuijian', 42, ['control'],
                () => useSkill('zhanghu_cuijian'), skillAction('zhanghu_cuijian'))
        }
    }
    // 捷悟（族杨修）：开局选一名有手牌的敌人作为可见目标（优先手牌最多，再威胁分），之后对其用牌展示手牌
    if (knowsSkill(active, 'yangxiu_zu_jiewu') && !onceUsed('yangxiu_zu_jiewu')
        && active.jiewuTurn !== state.turnSerial) {
        const jwTarget = enemies
            .filter(e => e.g.alive && e.g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || a.index - b.index)[0]?.g
        if (jwTarget) {
            offer('skill:yangxiu_zu_jiewu', 30, ['value'],
                () => useSkill('yangxiu_zu_jiewu', [state.generals.indexOf(jwTarget)]), skillAction('yangxiu_zu_jiewu', [state.generals.indexOf(jwTarget)]))
        }
    }
    // 驳龙（族王凌）：可交出手牌或装备区一张牌（选项一），或让目标交 X 张牌并吃虚拟【酒】（选项二）
    if (knowsSkill(active, 'wangling_zu_bolong') && !onceUsed('wangling_zu_bolong')
        && hand.length + equippedCards(active).length >= 1
        && active.bolongPhaseKey !== currentPhaseKey(state)) {
        const blFoes = enemies.filter(({ g }) => g.alive).map(({ g }) => state.generals.indexOf(g))
        const blIdx = pickBolongTarget(state, self, blFoes)
        if (blIdx !== null) {
            offer('skill:wangling_zu_bolong', 42, ['burst'],
                () => useSkill('wangling_zu_bolong', [blIdx]), skillAction('wangling_zu_bolong', [blIdx]))
        }
    }
    // 评鉴（界许劭）：不限次数，但只有访客里确实存在锁定/被动技时才报价（否则会被引擎拒绝）
    const pjjPickable = (active.yingmenVisitors ?? [])
        .some((id) => pingjianVisitorSkills(id).length > 0)
        && (active.xushaoJieGrants ?? []).length === 0
    if (knowsSkill(active, 'xushao_jie_pingjian') && pjjPickable) {
        offer('skill:xushao_jie_pingjian', 46, ['value'],
            () => useSkill('xushao_jie_pingjian'), skillAction('xushao_jie_pingjian'))
    }
    // 探锋（族陆景）：视为一张不计次数、无视防具的【杀】，命中后按装备差摸牌。
    // 引擎用 tanfengPhaseKey 记「本阶段已发动」，这里同口径读它，避免重复报价被拒。
    // 目标由引擎的 SKILL_CHOOSE_TARGET 询问（lujing_zu_tanfeng_target），AI 侧在
    // respondChooseTarget 里按装备/手牌/血量挑敌人，不交给通用兜底按座位序挑人。
    // 攻略：「残血、无闪时不要对高手牌目标强行发动」——未命中会被其反杀。
    if (knowsSkill(active, 'lujing_zu_tanfeng')
        && active.tanfengPhaseKey !== currentPhaseKey(state)
        && enemies.some(({ g }) => g.alive)) {
        const tfFoeGs = enemies.filter(({ g }) => g.alive).map(({ g }) => g)
        const tfBest = [...tfFoeGs].sort((a, b) =>
            equippedCards(a).length - equippedCards(b).length
            || a.hand.length - b.hand.length
            || a.hp - b.hp || state.generals.indexOf(a) - state.generals.indexOf(b))[0]
        const tfExposed = active.hp <= 1 && !hand.some((c) => c.name === BasicCardName.DODGE)
        if (!(tfExposed && tfBest && tfBest.hand.length >= 2)) {
            offer('skill:lujing_zu_tanfeng', 48, ['burst'],
                () => useSkill('lujing_zu_tanfeng'), skillAction('lujing_zu_tanfeng'))
        }
    }
    // 奋剑（族陈泰）：完整逻辑统一在 local-ai-play-candidates.ts（先真杀后奋剑、三项各一次、优先大范围目标、
    // 连续同目标省弃牌），这里不再重复报价，避免两套口径互相冲突。
    // 颂词（陈琳）：出牌阶段每项限一次。手牌数大于体力的敌方令其弃两张（弃牌项）；
// 手牌数不大于体力的队友（含自己）令其摸两张（摸牌项）——两项各自独立计次。
    if (knowsSkill(active, 'chenlin_songci')) {
        const scSamePhase = active.songciPhaseKey === currentPhaseKey(state)
        const scUsed = scSamePhase ? (active.songciUsedOptions ?? []) : []
        const scEnemy = scUsed.includes('discard')
            ? undefined
            : [...enemies]
                .filter(({ g }) => g.alive && g.hand.length > g.hp)
                .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        const scAlly = scUsed.includes('draw')
            ? undefined
            : [...allies]
                .filter(({ g }) => g.alive && g.hand.length <= g.hp)
                .sort((a, b) => Number(a.index !== self) - Number(b.index !== self)
                    || a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        if (scEnemy) {
            offer('skill:chenlin_songci', 52, ['control'],
                () => useSkill('chenlin_songci', [scEnemy.index]),
                skillAction('chenlin_songci', [scEnemy.index]))
        }
        if (scAlly) {
            offer('skill:chenlin_songci', 44, ['value'],
                () => useSkill('chenlin_songci', [scAlly.index]),
                skillAction('chenlin_songci', [scAlly.index]))
        }
    }
    // 仁善（谋刘璋）：每回合至多 X 次（X = 体力值），把一张牌交给手牌数不大于自己的队友。
    // 引擎按 renshanTurn/renshanCount 记次数，这里同口径读，避免报出必被拒的候选。
    if (knowsSkill(active, 'liuzhang_mou_renshan') && hand.length > 0) {
        const rsUsed = active.renshanTurn === state.turnSerial ? (active.renshanCount ?? 0) : 0
        const rsLimit = Math.max(1, active.hp)
        const rsTarget = alliesButSelf
            .filter(({ g }) => g.alive && g.hand.length <= active.hand.length)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        const rsCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 保留防御底线：自己手牌不富余时，不把闪/桃这类防御牌交出去；1 血绝不交桃
        const rsKeepDefense = active.hand.length > active.hp
            || (!!rsCard && !isPeachCard(rsCard) && !isDodgeCard(rsCard))
        const rsGiveable = rsCard && rsKeepDefense && !(isPeachCard(rsCard) && active.hp <= 1) ? rsCard : undefined
        if (rsUsed < rsLimit && rsTarget && rsGiveable) {
            offer('skill:liuzhang_mou_renshan', 26, ['value'],
                () => useSkill('liuzhang_mou_renshan', [rsTarget.index], [rsGiveable.id]),
                skillAction('liuzhang_mou_renshan', [rsTarget.index], [rsGiveable.id]))
        }
    }
    // 扫奸（阳球）：看一名敌人的手牌，秘密指定一张，其从手牌堆顶一直弃到这张（封顶五张）。
    // 指定越靠后弃得越多，所以挑手牌最多的敌人；本阶段是否发过读 saojianUsed，
    // 这个标记在 beginActionPhase 里重置（原来从不重置，等于整局一次）。
    if (knowsSkill(active, 'yangqiu_saojian') && !active.saojianUsed) {
        const sjFoe = [...enemies]
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (sjFoe) {
            offer('skill:yangqiu_saojian', 52 + Math.min(5, sjFoe.g.hand.length) * 2, ['control'],
                () => useSkill('yangqiu_saojian', [sjFoe.index]),
                skillAction('yangqiu_saojian', [sjFoe.index]))
        }
    }
    // 弼政（孙邵）：出牌阶段限一次，从弃牌堆获得两张普通锦囊牌或装备牌；弃牌堆有两张以上就发给自己
    if (knowsSkill(active, 'sunshao_bizheng') && !onceUsed('sunshao_bizheng')) {
        const bzPool = state.discard.filter((c) => c.category === CardCategory.EQUIPMENT
            || (c.category === CardCategory.TRICK && c.trickType === TrickType.INSTANT))
        if (bzPool.length >= 2) {
            offer('skill:sunshao_bizheng', 44, ['value'],
                () => useSkill('sunshao_bizheng', [self]),
                skillAction('sunshao_bizheng', [self]))
        }
    }
    // 伪溃（SP曹仁）：失去 1 点体力，看一名有手牌敌人的手牌并获得其中一张，然后视为对其出【杀】。
    // 体力 ≤1 时再自伤会直接进濒死，所以只在 hp ≥2 报价。
    if (knowsSkill(active, 'caoren_weikui') && !onceUsed('caoren_weikui') && active.hp >= 2) {
        const wxFoe = [...enemies]
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (wxFoe) {
            offer('skill:caoren_weikui', 38, ['control'],
                () => useSkill('caoren_weikui', [wxFoe.index]),
                skillAction('caoren_weikui', [wxFoe.index]))
        }
    }
    // 秉正（董允）：把一名角色的手牌数往他的体力值上推一次。推成「正好等于体力值」
    // 时董允自己也白摸一张，还能把一张废牌塞给他——所以优先挑恰好差 1 的队友；
    // 对敌人只在「手牌比体力多 1」时用：弃一张正好归位，自己净赚一张。
    if (knowsSkill(active, 'dongyun_bingzheng') && !onceUsed('dongyun_bingzheng')) {
        const bzAlly = alliesButSelf
            .filter(({ g }) => g.alive && g.hand.length !== g.hp && Math.abs(g.hand.length - g.hp) === 1)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        const bzFoe = [...enemies]
            .filter(({ g }) => g.alive && g.hand.length === g.hp + 1)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (bzAlly) {
            offer('skill:dongyun_bingzheng', 50, ['value'],
                () => useSkill('dongyun_bingzheng', [bzAlly.index]),
                skillAction('dongyun_bingzheng', [bzAlly.index]))
        } else if (bzFoe) {
            offer('skill:dongyun_bingzheng', 44, ['control'],
                () => useSkill('dongyun_bingzheng', [bzFoe.index]),
                skillAction('dongyun_bingzheng', [bzFoe.index]))
        }
    }
    // 孤城（族陆康）：本阶段限一次，与一名敌人依次拼点。奖励落在「没赢」上——
    // X=1 时弃对方一张、本回合【杀】不计次数。拼点牌进弃牌堆、收尾按 X 摸回，
    // 净牌差不亏，所以只要自己有牌、对面有手牌就报价；手里有【杀】时更值。
    if (knowsSkill(active, 'lukang_zu_gucheng') && active.guchengPhaseKey !== currentPhaseKey(state)) {
        const gkFoe = [...enemies]
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        if (gkFoe && hand.length > 0) {
            offer('skill:lukang_zu_gucheng', hand.some(isSlashCard) ? 48 : 40, ['control'],
                () => useSkill('lukang_zu_gucheng', [gkFoe.index]),
                skillAction('lukang_zu_gucheng', [gkFoe.index]))
        }
    }
    // 周旋（陈登）：弃一张牌，给一名敌人挂一条记录，他下一次用到匹配的牌就把牌堆顶三张给我。
    // 用最不值钱的非【桃】牌去付成本；挂【闪】最实在（有【杀】时能逼出来），
    // 否则挂【杀】——敌人回合大概率要出。
    if (knowsSkill(active, 'chendeng_zhouxuan') && !onceUsed('chendeng_zhouxuan') && hand.length >= 2) {
        const zxWaste = hand.filter((c) => !isPeachCard(c) && !isDodgeCard(c))
        const zxCost = [...zxWaste].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const zxFoe = [...enemies]
            .filter(({ g }) => g.alive)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (zxCost && zxFoe) {
            offer('skill:chendeng_zhouxuan', 42, ['value'],
                () => useSkill('chendeng_zhouxuan', [zxFoe.index], [zxCost.id]),
                skillAction('chendeng_zhouxuan', [zxFoe.index], [zxCost.id]))
        }
    }
    // 仁德：按需分配。触发看回血 / 溢出 / 保护集火队友 / 连续行动传后发牌；
    // 至少留一张手牌，桃不再被无条件排除。
    const jieRende = knowsSkill(active, 'liubei_jie_rende')
    if ((knowsSkill(active, 'liubei_rende') || jieRende) && hand.length >= 2) {
        const rendeReceived = active.rendeReceivedThisPhase ?? []
        const rendeAllies = (jieRende
            ? alliesButSelf.filter(({ index }) => !rendeReceived.includes(index))
            : alliesButSelf).filter(({ index }) => !kongchengGiftBlocked(state, index))
        if (rendeAllies.length > 0) {
            const rende = rendeOpportunity(active, rendeAllies.map(({ g }) => g), active.rendeHealedThisTurn, {
                state,
                selfIndex: self,
                allyIndices: rendeAllies.map(({ index }) => index),
            })
            if (rende.trigger) {
                // 一般不交空手；但受伤且手里正好两张时，仁德要给出第二张才回血，
                // 此时把手牌交空是值得的，不能一刀切「至少留 1 张」。
                const maxGift = rende.wantHeal && hand.length === 2 ? 2 : Math.min(2, hand.length - 1)
                const focusOf = (index: number, g: GeneralView) =>
                    focusMargin(state, index) > 0 ? Math.max(0, 3 - g.hand.length) * 6 : 0
                const receiverByScore = () => [...rendeAllies].sort((a, b) => {
                    const score = ({ index, g }: { index: number; g: GeneralView }) =>
                        Math.max(0, 3 - g.hand.length) * 6
                        + Math.max(0, g.maxHp - g.hp) * 4
                        + focusOf(index, g)
                        + (index === rende.focusAllyIndex ? 24 : 0)
                        + (g.hp <= 2 ? 8 : 0)
                    return score(b) - score(a) || a.index - b.index
                })[0]
                const deferredSet = new Set(rende.deferCardIds)
                let receiverCandidate = rende.deferAllyIndex !== undefined
                    ? rendeAllies.find(({ index }) => index === rende.deferAllyIndex)
                    : rende.focusAllyIndex !== undefined
                        ? rendeAllies.find(({ index }) => index === rende.focusAllyIndex)
                        : undefined
                if (!receiverCandidate && useNeedGift) receiverCandidate = receiverByScore()
                if (!receiverCandidate && !useNeedGift) receiverCandidate = rendeAllies[0]
                const pickGiftCards = (target: { g: GeneralView; index: number }): Card[] => {
                    if (rende.deferAllyIndex === target.index) {
                        return [...hand].filter((c) => deferredSet.has(c.id))
                            .sort((a, b) => keepValue(a) - keepValue(b)).slice(0, maxGift)
                    }
                    const baseNeed = cardNeedScore(target.g, undefined)
                    const focusBonus = focusOf(target.index, target.g)
                    const missingDodge = !target.g.hand.some(isDodgeCard)
                    const specificNeed = (card: Card) => {
                        let extra = cardNeedScore(target.g, card) - baseNeed
                        if (card.name === BasicCardName.DODGE && missingDodge
                            && (focusMargin(state, target.index) > 0
                                || target.g.hp <= 2 || target.g.hand.length === 0)) {
                            extra += 18
                        }
                        if (card.name === BasicCardName.PEACH && target.g.hp <= 2) extra += 10
                        return extra
                    }
                    const ranked = hand.map((card) => ({
                        card,
                        priority: specificNeed(card) + focusBonus,
                        keep: keepValue(card),
                    }))
                    const needed = ranked.filter((e) => e.priority >= 8)
                        .sort((a, b) => b.priority - a.priority || a.keep - b.keep)
                    const rest = ranked.filter((e) => e.priority < 8)
                        .sort((a, b) => a.keep - b.keep)
                    return [...needed, ...rest].slice(0, maxGift).map((e) => e.card)
                }
                const eligibleReceiver = receiverCandidate
                let giftCards = eligibleReceiver ? pickGiftCards(eligibleReceiver) : []
                if (giftCards.length === 0 && eligibleReceiver) {
                    giftCards = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, maxGift)
                }
                if (giftCards.length > 0 && eligibleReceiver) {
                    const bestGift = giftCards[giftCards.length - 1]
                    const rendeSkill = jieRende ? 'liubei_jie_rende' : 'liubei_rende'
                    const deferring = rende.deferAllyIndex === eligibleReceiver.index
                    // 连续行动时延时锦囊交给下家决定目标，优先于现在直接贴给敌人。
                    offer('skill:rende', (rende.wantHeal ? 66 : 50) + cardFit(eligibleReceiver.g, bestGift) * 4
                        + (deferring ? 100 : 0), ['value'],
                        () => useSkill(rendeSkill, [eligibleReceiver.index], giftCards.map((c) => c.id)),
                        skillAction(rendeSkill, [eligibleReceiver.index], giftCards.map((c) => c.id)))
                }
            }
        }
    }
    // 挑衅：对方有牌就有收益——不出【杀】就得弃一张，出【杀】则是拿一刀换一张牌。
    // 旧条件要求「对方空手且只有装备」，等于把常态挑衅全排除了：20 局经典池里姜维 0 次发动。
    // 对方手里有【杀】会反打的风险交给 backfire 扣分，不再用它当硬门槛。
    // 挑衅：先过牌、装备防具，再挑衅；对方手里杀很多时换一个杀少的目标，全都杀多就放弃。
    if (knowsSkill(active, 'jiangwei_tiaoxin') && !onceUsed('jiangwei_tiaoxin') && !cyclePending) {
        const armorPending = hand.some((c) => c.category === CardCategory.EQUIPMENT
            && c.equipSlot === EquipSlot.ARMOR
            && (!active.equip.armor
                || equipKeepValue(c) - equipKeepValue(active.equip.armor) > 20))
        if (!armorPending) {
            const tiaoxinJieAi = active.generalId === 'jiangwei_jie'
            const tiaoxinTarget = enemies
                .filter(({ g }) => hasCard(g)
                    && (tiaoxinJieAi || getAttackRange(g, active, state.generals).inRange))
                .map((entry) => ({
                    ...entry,
                    slashThreat: Math.max(
                        knownHand(state, entry.index).filter(isSlashCard).length,
                        Math.round(guessByIndex.get(entry.index)?.expected.slash ?? 0),
                    ),
                }))
                .sort((a, b) => (a.slashThreat >= 2 ? 1 : 0) - (b.slashThreat >= 2 ? 1 : 0)
                    || a.slashThreat - b.slashThreat
                    || backfire(a.g) - backfire(b.g)
                    || a.index - b.index)[0]
            if (tiaoxinTarget && tiaoxinTarget.slashThreat < 2) {
                offer('skill:tiaoxin', 58 - backfire(tiaoxinTarget.g) * 0.5, ['control'],
                    () => useSkill('jiangwei_tiaoxin', [tiaoxinTarget.index]), skillAction('jiangwei_tiaoxin', [tiaoxinTarget.index]))
            }
        }
    }
    // 反间：递一张手牌出去，让对方猜花色。四选一，猜错概率 3/4，期望是「一张牌换 1 点伤害」，
    // 和离间同一档收益，优先打残血目标（1 血猜错直接进濒死）。
    // 此前 local-ai-play 里完全没有它的入口——只有被反间者的响应分支，
    // 20 局经典池里周瑜一次都没发动过。
    // 反间是随机交出一张手牌：先把手里还能打出去的好牌（含装备）用掉，别把好牌资敌。
    // 闪/无懈/满血桃这类当前不可用的牌不算「能先用出去」，不会因此永久卡住反间。
    const fjGoodPlayable = hand.some((c) => (
        (keepValue(c, active) >= 70 || c.category === CardCategory.EQUIPMENT)
        && cardUseInfo(state, playerId, c.id).usable
    ))
    if (knowsSkill(active, 'zhouyu_fanjian') && !onceUsed('zhouyu_fanjian') && hand.length > 0
        && !fjGoodPlayable) {
        const fjTarget = enemies
            .filter(({ g }) => g.alive && g.hp > 0)
            .sort((x, y) => (x.g.hp - y.g.hp) || (x.g.hand.length - y.g.hand.length))[0]
        if (fjTarget) {
            offer('skill:fanjian', 54 - backfire(fjTarget.g) * 0.5, ['value'],
                () => useSkill('zhouyu_fanjian', [fjTarget.index]),
                skillAction('zhouyu_fanjian', [fjTarget.index]))
        }
    }
    // 离间：弃一张牌，令 t2 对 t1 使用无色【决斗】。
    // t1 仍要满足【决斗】的目标限制（空城/智迟/謇谔等），但离间是无色决斗，帷幕不拦。
    // 两名男性不限阵营：空城诸葛亮可以当 t2 向有杀的貂蝉队友发起决斗（他先出杀，打自己）。
    if (knowsSkill(active, 'diaochan_lijian') && !onceUsed('diaochan_lijian')) {
        const males = [...allies, ...enemies].filter(({ index, g }) =>
            index !== self && g.alive && getGeneralById(g.generalId)?.gender === 'male')
        const duelTargets = males.filter(({ index, g }) => !blockedByKongcheng(g)
            && !zhichiImmuneNow(state, index)
            && g.jianEImmuneThisTurn !== true
            && !g.wenjiShadow && !g.diaohuShadow)
        // 代价按“能换来一张【决斗】”估值，不再拿手牌保留值当门槛：
        // 旧口径 keepValue<=70 让拆桥(76)/杀(80)/闪(90) 全部出局，有合适目标也永远不发动。
        // 唯一例外是残血时手里只剩最后一张桃——那不是收益问题，是活不活得下去。
        const cheapest = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const spendCard = cheapest && !(isPeachCard(cheapest) && peaches <= 1 && active.hp <= 1)
            ? cheapest : undefined
        const damageWorth = (g: GeneralView, index: number): number => {
            const ally = g.faction === active.faction
            let worth = 1
            if (index === strategy.focusIndex) worth += 0.4
            if (isLordRole(g.seatRole)) worth += 0.25
            if (g.hp <= 1) worth += ally ? 0.8 : 0.6
            return worth
        }
        let bestLijian: { t1: typeof males[number]; t2: typeof males[number]; net: number; dmgT1: number } | undefined
        for (const t1 of duelTargets) {
            for (const t2 of males) {
                if (t2.index === t1.index) continue
                const t2Slashes = Math.max(0, Math.round(guessByIndex.get(t2.index)?.expected.slash ?? 0))
                const outlook = predictDuel(state, playerId, t2Slashes, t1.g)
                const dmgT1 = Math.max(0, Math.min(1, outlook.winChance))
                const dmgT2 = 1 - dmgT1
                const signT1 = t1.g.faction === active.faction ? -1 : 1
                const signT2 = t2.g.faction === active.faction ? -1 : 1
                const net = signT1 * dmgT1 * damageWorth(t1.g, t1.index)
                    + signT2 * dmgT2 * damageWorth(t2.g, t2.index)
                if (net <= 0.05) continue
                if (!bestLijian || net > bestLijian.net + 1e-6
                    || (Math.abs(net - bestLijian.net) <= 1e-6 && t1.index < bestLijian.t1.index)) {
                    bestLijian = { t1, t2, net, dmgT1 }
                }
            }
        }
        if (spendCard && bestLijian) {
            const { t1, t2, net, dmgT1 } = bestLijian
            const value = estimateAction({
                preset: BASE_SCORE.duel,
                gain: Math.max(1, Math.round(net * 6)),
                risk: 0,
                strategic: tempo.output + (t1.g.faction !== active.faction
                    ? terms(t1.g, {
                        defense: (1 - dmgT1) * 0.5,
                        killChance: t1.g.hp <= 1 ? dmgT1 : 0,
                    })
                    : 0),
            })
            offer('skill:lijian', value.immediate, ['control'],
                () => useSkill('diaochan_lijian', [t1.index, t2.index], [spendCard.id]),
                skillAction('diaochan_lijian', [t1.index, t2.index], [spendCard.id]))
        }
    }
    // 无前（神吕布）：移去2枚“暴怒”，令一名角色的防具失效并获得【无双】。
    // 目标有防具时是破防；但“暴怒”是【神愤】的专用资源——快攒够 6 枚且场上还有两个敌人时，
    // 这两枚花在破一件防具上不如换一次全场拆卸，所以留标记给神愤（攒够 8 枚才两边都发得起）。
    if (knowsSkill(active, 'lvbu_shen_wuqian') && (active.fanxinBaoNu ?? 0) >= 2
        && !onceUsed('lvbu_shen_wuqian')) {
        const marks = active.fanxinBaoNu ?? 0
        // 无前只令防具失效，不拆武器/坐骑；优先对有防具的核心目标使用，其次才考虑斩杀目标。
        const wqArmored = enemies
            .filter(({ g }) => !!aiArmorCard(state, g))
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || a.g.hp - b.g.hp)
        const wqLethal = enemies.filter(({ g }) => g.alive && g.hp <= 1)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))
        const shenfenReady = knowsSkill(active, 'lvbu_shen_shenfen')
            && !onceUsed('lvbu_shen_shenfen')
            && enemies.filter(({ g }) => g.alive).length >= 2
        // 暴怒是神愤的资源：凑神愤途中只对带防具/可补刀的要点目标开无前；
        // 攒够 8 枚（神愤后还能剩 2 枚）或神愤已用过，才允许对普通目标破防压血。
        const savingForShenfen = shenfenReady && marks < 8
        const wqFoe = wqArmored[0] ?? wqLethal[0] ?? (marks >= 8 ? enemies[0] : undefined)
        if (wqFoe && (!savingForShenfen || wqArmored.length > 0 || wqLethal.length > 0)) {
            // 防具目标有【杀】可跟时略压过普通杀，保证“先开无前再出杀”的破防顺序。
            const wqArmorBoost = aiArmorCard(state, wqFoe.g) && slashesInHand.length > 0 ? 14 : 0
            offer('skill:wuqian', 44 + wqArmorBoost + terms(wqFoe.g, { defense: 0.3 }), ['burst'],
                () => useSkill('lvbu_shen_wuqian', [wqFoe.index]),
                skillAction('lvbu_shen_wuqian', [wqFoe.index]))
        }
    }
    // 神愤（神吕布）：6枚“暴怒”换全场 1 点伤害 + 拆光装备与四张手牌，然后自己翻面。
    // 文本是「所有其他角色」，队友也一起被拆，所以要按「敌人的损失 − 队友的损失」算净收益，
    // 再扣翻面（少一个回合，约 40 分）的代价；算下来不是正收益就不发，宁可留着标记做无前。
    if (knowsSkill(active, 'lvbu_shen_shenfen') && (active.fanxinBaoNu ?? 0) >= 6
        && !onceUsed('lvbu_shen_shenfen') && enemies.filter(({ g }) => g.alive).length >= 2) {
        const sfLoss = (g: typeof active) => {
            const equips = Object.values(g.equip).filter((c): c is NonNullable<typeof c> => !!c)
            return equips.reduce((sum, c) => sum + equipCardValue(c), 0)
                + Math.min(4, g.hand.length) * 45
                + (g.hp <= 2 ? 35 : 0)
                + (g.hp <= 1 ? 60 : 0)
        }
        const sfEnemyLoss = enemies.filter(({ g }) => g.alive).reduce((sum, { g }) => sum + sfLoss(g), 0)
        // 神愤只影响“其他角色”，神吕布自己不在队友损失的统计里。
        const sfAllyLoss = allies.filter(({ g, index }) => g.alive && index !== self)
            .reduce((sum, { g }) => sum + sfLoss(g), 0)
        const sfScore = 40 + (sfEnemyLoss - sfAllyLoss) / 8
        if (sfEnemyLoss > sfAllyLoss) {
            offer('skill:shenfen', sfScore, ['burst'], () => useSkill('lvbu_shen_shenfen'),
                skillAction('lvbu_shen_shenfen'))
        }
    }
    // 乱武（贾诩 / 界贾诩，限定技）：所有其他角色逆时针逐个「对最近角色出【杀】或失去 1 点体力」。
    // 只看公开信息评估：队友手牌是明的，对手用 guessHand 的杀/闪概率，结合座位距离推每个
    // 人「出杀打最近的人」与「掉 1 血」哪个更伤。旧口径只看手里有没有杀、还忽略出杀目标
    // 可能是队友，等于把乱武当成无差别扣血；这里把杀/闪与最近目标都算进去。
    // 时机上：限定技一局一次，健康时留到收益更明确的回合；自己残血时略微激进。
    // 牌序上：手牌拆/顺能先破敌人手牌时先拆顺；南蛮/决斗会消耗双方的杀，按它们
    // 对后续乱武净收益的影响决定先后。
    let luanwuDeferredCards: Set<string> | undefined
    if ((knowsSkill(active, 'jiaxu_luanwu') || knowsSkill(active, 'jiaxu_jie_luanwu'))
        && !limitedUsed('jiaxu_luanwu') && !limitedUsed('jiaxu_jie_luanwu')
        && state.generals.filter((g) => g.alive).length >= 3) {
        const luanwuAlive = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.alive)
        const luanwuEffort = (g: GeneralView, index: number): number => {
            let worth = 1
            if (index === strategy.focusIndex) worth += 0.25
            if (isLordRole(g.seatRole)) worth += 0.3
            if (g.hp <= 1) worth += 0.5
            return worth
        }
        const luanwuP = (index: number): number =>
            guessByIndex.get(index)?.atLeastOne('slash') ?? 0
        const luanwuAfterSlash = (index: number, used: number): number => {
            const guess = guessByIndex.get(index)
            if (!guess || used <= 0) return guess?.atLeastOne('slash') ?? 0
            const p = guess.atLeastOne('slash')
            if (p <= 0) return 0
            const knownSlash = guess.known.filter(isSlashCard).length
            if (knownSlash > used) return 1
            if (guess.unknown <= 0) return 0
            const remaining = Math.max(0, guess.expected.slash - used)
            if (remaining <= 0) return 0
            return Math.max(0, Math.min(p, (remaining / Math.max(1, guess.expected.slash)) * p))
        }
        // 从己方视角估计乱武的净收益（单位≈牌价值；1 体力约 110，1 张杀约 45）。
        const luanwuNet = (slashProbOf: (index: number) => number): number => {
            let net = 0
            for (const { g, index } of luanwuAlive) {
                if (index === self) continue
                const gIsEnemy = isEnemy(state, g, playerId)
                const nearest = findNearestTargets(state, g)
                const loseHp = -110 * luanwuEffort(g, index)
                let slashOwn = -Infinity
                for (const targetIndex of nearest) {
                    if (targetIndex === index) continue
                    const target = state.generals[targetIndex]
                    if (!target?.alive) continue
                    const targetGuess = guessByIndex.get(targetIndex)
                    const pDodge = targetGuess?.atLeastOne('dodge') ?? 0
                    const wushuang = knowsSkill(g, 'lvbu_wushuang') || knowsSkill(g, 'lvbu_mou_wushuang')
                    const hitChance = 1 - Math.pow(pDodge, wushuang ? 2 : 1)
                    const targetIsEnemy = isEnemy(state, target, playerId)
                    const targetSameTeam = targetIsEnemy === gIsEnemy
                    const damageUtility = hitChance * 110 * luanwuEffort(target, targetIndex)
                    const own = (targetSameTeam ? -damageUtility : damageUtility) - 45
                    if (own > slashOwn) slashOwn = own
                }
                if (slashOwn === -Infinity) slashOwn = loseHp
                const pSlash = Math.max(0, Math.min(1, slashProbOf(index)))
                const ownOutcome = pSlash * Math.max(slashOwn, loseHp) + (1 - pSlash) * loseHp
                net += gIsEnemy ? -ownOutcome : ownOutcome
            }
            return net
        }
        const luanwuNetNow = luanwuNet(luanwuP)
        // 先破坏敌人手牌：拆/顺还有合法手牌目标时，乱武等它们结算完再报价。
        const hasUsableHandDisrupt = hand.some((c) => {
            if (c.name !== TrickCardName.DISMANTLE && c.name !== TrickCardName.STEAL) return false
            return enemies.some(({ g, index }) => g.alive && g.hand.length > 0
                && !blockedByWeimu(g, c) && !zhichiImmuneNow(state, index)
                && (c.name === TrickCardName.DISMANTLE
                    || knowsSkill(active, 'huangyueying_qicai')
                    || distanceTo(state, active, g) <= 1))
        })
        if (!hasUsableHandDisrupt) {
            let deferForCards = false
            const skipCards = new Set<string>()
            // 南蛮：所有人各消耗一张杀。比较先南蛮后乱武与直接乱武的净收益，决定先后。
            if (hand.some((c) => c.name === TrickCardName.BARBARIANS)) {
                const netAfterNanman = luanwuNet((index) => luanwuAfterSlash(index, 1))
                if (netAfterNanman > luanwuNetNow + 8) deferForCards = true
                else if (luanwuNetNow > netAfterNanman + 8) skipCards.add('barbarians')
            }
            // 决斗：胜利会耗光目标的杀；若因此让乱武更赚，就先决斗再乱武。
            // 同名多副本时挑「有合法目标」的那张决斗，不能只看 hand.find 第一张的颜色。
            const duelFoesFor = (card: Card) => enemies.filter(({ g, index }) =>
                g.alive && !blockedByKongcheng(g) && !blockedByWeimu(g, card) && !zhichiImmuneNow(state, index)
                && !(index === avoidKillIndex && g.hp <= 1)
                && predictDuel(state, playerId, slashesInHand.length, g).winChance >= 0.6)
            const duelCard = hand.find((c) => c.name === TrickCardName.DUEL && duelFoesFor(c).length > 0)
            if (duelCard) {
                const duelFoes = duelFoesFor(duelCard)
                const duelNetValues = duelFoes.map(({ index }) => {
                    const duelGuess = guessByIndex.get(index)
                    const used = Math.max(1, Math.round(duelGuess?.expected.slash ?? 1))
                    return luanwuNet((i) => i === index ? luanwuAfterSlash(i, used) : luanwuP(i))
                })
                if (duelNetValues.length > 0) {
                    const netAfterDuel = Math.max(...duelNetValues)
                    if (netAfterDuel > luanwuNetNow + 8) deferForCards = true
                    else if (luanwuNetNow > netAfterDuel + 8) skipCards.add('duel')
                }
            }
            const luanwuThreshold = active.hp <= 1 ? 0 : active.hp <= 2 ? 12 : 30
            if (!deferForCards && luanwuNetNow >= luanwuThreshold) {
                const lwSkill = knowsSkill(active, 'jiaxu_jie_luanwu') ? 'jiaxu_jie_luanwu' : 'jiaxu_luanwu'
                const lwScore = 46 + Math.max(0, luanwuNetNow) / 8
                    + (active.hp <= 2 && luanwuNetNow > 0 ? 6 : 0)
                offer('skill:luanwu', lwScore, ['burst'],
                    () => useSkill(lwSkill), skillAction(lwSkill))
                if (skipCards.size > 0) luanwuDeferredCards = skipCards
            }
        }
    }
    // 侵凌（界刘封）：弃一张废牌视为使用【杀】；造成伤害则摸一张，否则弃置的牌置为“逆”
    if (knowsSkill(active, 'liufeng_qinling') && active.qinlingTurn !== state.turnSerial) {
        const qlFoe = inRangeFoes[0]
        const qlPool = [...hand, ...Object.values(active.equip).filter((c): c is Card => !!c)]
        const qlJunk = [...qlPool].filter((c) => !isPeachCard(c) && !isDodgeCard(c)
            && c.name !== TrickCardName.NEGATE
            && (c.category !== CardCategory.EQUIPMENT || keepValue(c, active) <= 60))
            .sort((a, b) => keepValue(a, active) - keepValue(b, active))[0]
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
        // 阶段结束要交还体力值张牌，净赚 = 手牌 - 体力，按净牌差而不是总手牌数挑目标。
        const lhFoe = enemies
            .filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male' && g.hand.length > g.hp)
            .sort((a, b) => (b.g.hand.length - b.g.hp) - (a.g.hand.length - a.g.hp)
                || b.g.hand.length - a.g.hand.length)[0]
        const lhJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (lhFoe && lhJunk) {
            const lhNet = lhFoe.g.hand.length - lhFoe.g.hp
            offer('skill:lihun', 58 + lhNet * 6, ['value', 'control'],
                () => useSkill('diaochan_jie_lihun', [lhFoe.index], [lhJunk.id]), skillAction('diaochan_jie_lihun', [lhFoe.index], [lhJunk.id]))
        }
    }
    // 明策：给队友一张“他能用出去”的牌，令其视为对敌方出杀
    if (knowsSkill(active, 'chengong_mingce') && !onceUsed('chengong_mingce')) {
        const gift = [...hand]
            .filter((c) => (c.category === CardCategory.EQUIPMENT ? keepValue(c) <= 60 : isSlashCard(c)))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const receiver = gift ? giftReceiver(gift) : undefined
        if (gift && receiver) {
            const slashTarget = enemies
                .filter(({ g, index }) => g.alive && !blockedByKongcheng(g) && !zhichiImmuneNow(state, index)
                    && getAttackRange(receiver.g, g, state.generals).inRange)
                .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g)
                    || a.index - b.index)[0]
            const targetIndices = slashTarget ? [receiver.index, slashTarget.index] : [receiver.index]
            offer('skill:mingce', 54 + cardFit(receiver.g, gift) * 4 + (slashTarget ? 6 : 0), ['value'],
                () => useSkill('chengong_mingce', targetIndices, [gift.id]),
                undefined, skillAction('chengong_mingce', targetIndices, [gift.id]), false)
        }
    }
    // 决讨（SP曹髦）：四个门槛（1 / 5 / 10 / 15）都过了以后，多出来的“决”除了换牌没有别的用处；
    // 技能是随“决”数收回的，门槛没走完之前换牌等于把 ② 的技能换掉，所以只在 15 个以上时动
    if (knowsSkill(active, 'caomao_sp_juetao') && (active.jueMarks ?? 0) > 15
        && active.caomaoSpJuetaoPhase !== currentPhaseKey(state)) {
        offer('skill:juetao', 34, ['value'], () => useSkill('caomao_sp_juetao'),
            skillAction('caomao_sp_juetao'))
    }
    // 去疾（司马朗）：弃两张换「至多体力值名角色各回 1 点」。己方有掉血就值得动（不论敌方有多少伤员，
    // 回血目标由自己挑）；弃到黑牌还要失去 1 点体力，所以 2 血以下不动；装备区牌也可支付。
    if (knowsSkill(active, 'simalang_quji') && active.qujiPhaseKey !== currentPhaseKey(state)
        && active.hp >= 2 && hand.length + equippedCards(active).length >= 3) {
        const qjWounded = allies.filter(({ g }) => g.alive && g.hp < g.maxHp).length
        if (qjWounded > 0) {
            offer('skill:quji', 24 + qjWounded * 6, ['value'], () => useSkill('simalang_quji'),
                skillAction('simalang_quji'))
        }
    }
    // 保京（谋公孙瓒）：出牌阶段限一次，给一名其他角色的攻击范围 ±1。
    // 对敌人减 1（拆掉他对我方攻击范围内的目标）比给队友加 1 更常见，两种局面都给报价。
    if (knowsSkill(active, 'gongsunzan_mou_baojing') && active.baojingPhaseKey !== currentPhaseKey(state)) {
        const bjFoes = enemies.filter(({ g }) => g.alive)
        const bjAllyHurt = allies.filter(({ g }) => g.alive && g.hp < g.maxHp).length
        if (bjFoes.length > 0) {
            offer('skill:baojing', 22 + bjAllyHurt * 2, ['control'], () => useSkill('gongsunzan_mou_baojing'),
                skillAction('gongsunzan_mou_baojing'))
        }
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
    // 忠义（关羽）：通常给己方所有角色各放一张“忠义”牌——
    // 既是把废牌换成等量新牌的牌差，也给这些角色一次无视防具、伤害+1 的【杀】
    if (knowsSkill(active, 'guanyu_zhongyi') && !limitedUsed('guanyu_zhongyi')) {
        // 该角色接下来大概能打出几次杀（诸葛连弩/咆哮按两张封顶，转化技按可用牌数估）
        const slashPower = (g: GeneralView): number => {
            let count = g.hand.filter(isSlashCard).length
            if (knowsSkill(g, 'guanyu_wusheng') || knowsSkill(g, 'zhaoyun_shen_longhun')) {
                count = Math.max(count, g.hand.filter(isRedCard).length)
            }
            if (knowsSkill(g, 'zhaoyun_longdan')) {
                count = g.hand.filter(c => isSlashCard(c) || isDodgeCard(c)).length
            }
            if (count === 0) return 0
            const multi = knowsSkill(g, 'zhangfei_paoxiao')
                || aiHasWeapon(state, g, EquipmentCardName.CROSSBOW)
            return multi ? Math.min(2, count) : 1
        }
        const zyCandidates = allies
            .filter(({ g }) => (g.zhongyiCards?.length ?? 0) === 0)
            .map((entry) => ({ ...entry, power: slashPower(entry.g) }))
            // 手牌不够覆盖全队时优先自己（自己总有杀路），其余按出杀潜力排
            .sort((a, b) => Number(b.index === self) - Number(a.index === self) || b.power - a.power)
        const zyCount = Math.min(zyCandidates.length, hand.length)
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
            // 第一优先：拆队友判定区的乐/兵粮，等于一次免费解控。过河拆桥不能拆自己判定区。
            const trouble = otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .find(({ index, g }) => g.judgeZone.some(isDelayedTrickInJudgeZone)
                && !blockedByWeimu(g, blackJunk) && !zhichiImmuneNow(state, index))
            if (trouble) {
                offer('skill:qixi_ally', 78 + (isLordRole(trouble.g.seatRole) ? 8 : 0), ['control'],
                    () => {
                        const used = useSkill('ganning_qixi', [trouble.index], [blackJunk.id])
                        if (used) noteExperiment('ganning_qixi_targets')
                        return used
                    })
            } else {
                // 敌方只拆实牌：只剩判定区时拆掉等于帮对手解乐/兵粮。
                const target = enemies
                    .filter(({ g, index }) => hasCard(g) && !blockedByWeimu(g, blackJunk)
                    && !zhichiImmuneNow(state, index))
                    .sort((a, b) => dismantleTargetScore(state, self, b.index) - dismantleTargetScore(state, self, a.index)
                        || (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index))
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
                .filter(({ g, index }) => !blockedByWeimu(g, blackJunk) && !zhichiImmuneNow(state, index)
                && (hasCard(g) || g.judgeZone.length > 0))
                .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
            if (target) {
                offer('skill:qixi', 56 + (target.g.judgeZone.length > 0 ? 6 : 0), ['control'],
                    () => useSkill('ganning_qixi', [target.index], [blackJunk.id]), skillAction('ganning_qixi', [target.index], [blackJunk.id]))
            }
        }
    }
    // ── 技能实现：醉锋 / 奇袭（SP甘宁）/ 尊谏 / 振翼 ──
    // 醉锋：弃一张「该花色在手牌中唯一」的牌，观其一张手牌；同花色即造成火焰伤害。
    // 代价是废牌时，情报+伤害+顾曲锁牌一起算，稳赚。
    if (knowsSkill(active, 'zhouyu_mou_zuifeng') && (active.zuifengUsesPhase ?? 0) <
        (typeof active.fixedSkillX?.['zhouyu_mou_zuifeng:x'] === 'number'
            ? active.fixedSkillX['zhouyu_mou_zuifeng:x'] : active.maxHp)
        && !active.skillsUsedThisTurn.includes('__zuifeng_blocked__')) {
        const zfCard = [...hand]
            .filter((c) => hand.filter((x) => x.suit === c.suit).length === 1)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const zfTarget = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (zfCard && zfTarget && keepValue(zfCard) <= 80) {
            offer('skill:zuifeng', 56 + Math.min(10, zfTarget.g.hand.length * 2), ['control'],
                () => useSkill('zhouyu_mou_zuifeng', [zfTarget.index], [zfCard.id]),
                skillAction('zhouyu_mou_zuifeng', [zfTarget.index], [zfCard.id]))
        }
    }
    // 奇袭（SP甘宁）：黑牌当【过河拆桥】；本回合首次发动后，每有一张黑牌进弃牌堆就能再发动一次。
    // 优先拿非杀/闪/桃/无懈的黑色废牌或低价值黑装备，不拆自己的防御牌与进攻杀
    if (knowsSkill(active, 'ganning_sp_qixi')) {
        const darkBonus = active.qixiBaseline === undefined ? 0
            : state.discard.slice(Math.min(active.qixiBaseline, state.discard.length))
                .filter((c) => isBlackCard(c)).length
        if ((active.qixiUsedThisTurn ?? 0) < 1 + darkBonus) {
            const qxKeep = (c: Card) => isPeachCard(c) || isDodgeCard(c) || isSlashCard(c)
                || c.name === TrickCardName.NEGATE
            const qxCard = [...hand, ...equippedCards(active)]
                .filter((c, i, arr) => isBlackCard(c) && !qxKeep(c) && keepValue(c) <= 75
                    && arr.findIndex((x) => x.id === c.id) === i)
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            const qxTarget = enemies
                .filter(({ g }) => hasCard(g) || g.judgeZone.length > 0)
                .sort((a, b) => dismantleTargetScore(state, self, b.index) - dismantleTargetScore(state, self, a.index)
                    || (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index)))[0]
            if (qxCard && qxTarget) {
                offer('skill:qixi_sp', 52 + (qxTarget.g.equip.armor ? 8 : 0) + (qxTarget.g.judgeZone.length > 0 ? 6 : 0),
                    ['control'],
                    () => useSkill('ganning_sp_qixi', [qxTarget.index], [qxCard.id]),
                    skillAction('ganning_sp_qixi', [qxTarget.index], [qxCard.id]))
            }
        }
    }
    // 尊谏（星诸葛瑾）：弃掉一整门花色的手牌，令一名角色摸 X 张（X = 4 − 弃后手牌的花色数）。
    // 旧口径按「34 + 9X − 弃牌价值×0.4 ≥ 45」打分：一张牌底价就有 55~65，扣完永远上不了 45，
    // 12 局一次都报不出来。改按「队伍净赚几张」算：net = X − 弃掉的张数，净赚才动。
    if (knowsSkill(active, 'zhugejin_xing_zunjian')
        && active.zunjianDisabledTurn !== state.turnSerial
        && (active.zunjianSuitsPhase ?? []).length < 4) {
        let bestZj: { suit: CardSuit; cost: Card[]; x: number; target: number; score: number } | undefined
        // 目标挑手牌最少的己方（含自己）：给牌最多的人会撞上「全场唯一最多 → 本回合失效」，
        // 而给手牌最少的那个，摸到的牌立刻变成防御。
        const zjTarget = [...allies].sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        for (const suit of [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]) {
            if ((active.zunjianSuitsPhase ?? []).includes(suit)) continue
            const cost = hand.filter((c) => c.suit === suit)
            if (cost.length === 0) continue
            const remainingSuits = new Set(hand.filter((c) => c.suit !== suit).map((c) => c.suit)).size
            const x = Math.max(0, 4 - remainingSuits)
            const net = x - cost.length
            if (net <= 0) continue
            // 弃完不能把自己打成空手：这套牌的收益是「队伍多几张」，不是「自己一张不留」
            const after = hand.length - cost.length
            if (after < 1 || (after <= 1 && net < 2)) continue
            // 弃掉的牌越值钱扣得越多（交掉一张桃换三张摸牌仍然是亏的）
            const costSum = cost.reduce((sum, c) => sum + keepValue(c), 0)
            const score = 30 + net * 12 - Math.max(0, costSum - cost.length * 65) * 0.25
            if (!bestZj || score > bestZj.score) {
                bestZj = { suit, cost, x, target: zjTarget?.index ?? self, score }
            }
        }
        if (bestZj) {
            offer('skill:zunjian', Math.round(bestZj.score), ['value'],
                () => useSkill('zhugejin_xing_zunjian', [bestZj.target], [bestZj.cost[0].id],
                    { suit: bestZj.suit }),
                skillAction('zhugejin_xing_zunjian', [bestZj.target], [bestZj.cost[0].id]))
        }
    }
    // 振翼：弃一张废牌，从牌堆/弃牌堆换一张“牌名没用过”的基本牌或普通锦囊牌，等于定向检索。
    if (knowsSkill(active, 'zhaoyun_shi_zhenyi') && (active.zhenyiUsesPhase ?? 0) < 1) {
        const zyJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const usedNames = new Set(active.zhanyiUsedNames ?? [])
        const delayedNames: readonly string[] = [TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE, TrickCardName.LIGHTNING]
        const fetchable = [...state.deck, ...getDiscardPileCards(state)]
            .filter((c) => (c.category === CardCategory.BASIC
                || (c.category === CardCategory.TRICK && c.trickType !== TrickType.DELAYED
                    && !delayedNames.includes(c.name)))
                && !usedNames.has(c.name))
            .sort((a, b) => keepValue(b) - keepValue(a))[0]
        if (zyJunk && fetchable && keepValue(fetchable) >= keepValue(zyJunk) + 25) {
            offer('skill:zhenyi', 40 + Math.round(keepValue(fetchable) * 0.25), ['value'],
                () => useSkill('zhaoyun_shi_zhenyi', [], [zyJunk.id]),
                skillAction('zhaoyun_shi_zhenyi', [], [zyJunk.id]))
        }
    }
    const diamondJunk = [...hand]
        .filter((c) => c.suit === CardSuit.DIAMOND && keepValue(c) <= 70
            && !slotAlreadyMatches(active, c, (e) => e.suit === CardSuit.DIAMOND))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    // knowsSkill 按基础 id 匹配，界大乔也会命中基础版；两者结算口径不同（界版限一次且摸牌），
    // 由下面的界版分支接管，这里必须排除，否则会重复报价并被「本回合已使用过此技能」拒绝。
    if (knowsSkill(active, 'daqiao_guose') && !knowsSkill(active, 'daqiao_jie_guose') && diamondJunk) {
        // 乐不思蜀压在敌方高威胁/残血/手牌多的角色身上最赚；已有乐的目标不重复贴，
        // 判定区已被其他延时锦囊压住的目标降权，同分时按座次。
        const guoseTarget = enemies
            .filter(({ g }) => g.alive && !g.abolishedJudgeZone
                && !g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
            .map(({ g, index }) => ({
                g, index,
                score: enemyTargetScore(state, g)
                    + (g.hp <= 1 ? 20 : g.hp <= 2 ? 10 : 0)
                    + g.hand.length * 2
                    - (g.judgeZone ?? []).filter(isDelayedTrickInJudgeZone).length * 15,
            }))
            .sort((a, b) => b.score - a.score || a.index - b.index)[0]
        if (guoseTarget) {
            offer('skill:guose', 60 + terms(guoseTarget.g, { defense: 0.3 }), ['control'],
                () => useSkill('daqiao_guose', [guoseTarget.index], [diamondJunk.id]), skillAction('daqiao_guose', [guoseTarget.index], [diamondJunk.id]))
        }
    }
    // 国色（界大乔）：出牌阶段每项限一次——①♦牌当【乐不思蜀】后摸一张；②弃♦牌拆场上乐后摸一张。
    // 拆己方乐还是贴敌方乐，取决于哪边被废掉出牌阶段的角色价值更高；两项独立计次。
    const canGuosePlay = !onceUsed('daqiao_jie_guose')
    const canGuoseDiscard = !onceUsed('daqiao_jie_guose_discard')
    if (knowsSkill(active, 'daqiao_jie_guose') && diamondJunk && (canGuosePlay || canGuoseDiscard)) {
        const guosePlayValue = (index: number, g: GeneralView) =>
            activeAbility(state, g)
            + (isLordRole(g.seatRole) ? 25 : 0)
            + (index === strategy.focusIndex ? 18 : 0)
            + (index === self ? 3 : 0)
        const ourLe = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.alive && g.faction === active.faction
                && g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
            .sort((a, b) => guosePlayValue(b.index, b.g) - guosePlayValue(a.index, a.g)
                || a.index - b.index)
        const jieGuoseTarget = enemies
            .filter(({ g }) => g.alive && !g.abolishedJudgeZone
                && !g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
            .sort((a, b) => guosePlayValue(b.index, b.g) - guosePlayValue(a.index, a.g)
                || a.index - b.index)[0]
        const bestOurLe = ourLe[0]
        const allyValue = bestOurLe ? guosePlayValue(bestOurLe.index, bestOurLe.g) : -Infinity
        const enemyValue = jieGuoseTarget ? guosePlayValue(jieGuoseTarget.index, jieGuoseTarget.g) : -Infinity
        if (canGuoseDiscard && bestOurLe && (allyValue >= enemyValue || !canGuosePlay || !jieGuoseTarget)) {
            offer('skill:guose_jie_discard', 62 + Math.min(18, Math.round(allyValue * 0.2)), ['control'],
                () => useSkill('daqiao_jie_guose_discard', [bestOurLe.index], [diamondJunk.id]))
        } else if (canGuosePlay && jieGuoseTarget) {
            offer('skill:guose_jie', 58 + terms(jieGuoseTarget.g, { defense: 0.3 }), ['control'],
                () => useSkill('daqiao_jie_guose', [jieGuoseTarget.index], [diamondJunk.id]),
                skillAction('daqiao_jie_guose', [jieGuoseTarget.index], [diamondJunk.id]))
        } else if (canGuoseDiscard && bestOurLe) {
            offer('skill:guose_jie_discard', 62 + Math.min(18, Math.round(allyValue * 0.2)), ['control'],
                () => useSkill('daqiao_jie_guose_discard', [bestOurLe.index], [diamondJunk.id]))
        }
    }
    // 荐言（界徐庶）：类别（基本/锦囊/装备）与颜色（红/黑）各限一次，从牌堆亮出第一张符合要求的牌
    // 交给一名角色。牌堆顺序对 AI 可见（观星/奇才同源），所以按「实际会拿到的那张」估值：
    // 第一张是【桃】【杀】就值得发，第一张是废牌就不发，而不是按类别平均价值拍脑袋。
    if (knowsSkill(active, 'xushu_jianyan')) {
        const jyUsed = active.jianyanUsed ?? []
        const jyMatch = (c: Card, kind: string): boolean => {
            if (kind === 'red' || kind === 'black') {
                return (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) === (kind === 'red')
            }
            if (kind === 'basic') return c.category === CardCategory.BASIC
            if (kind === 'trick') return c.category === CardCategory.TRICK
            return c.category === CardCategory.EQUIPMENT
        }
        const jyBest = (['basic', 'trick', 'equipment', 'red', 'black'] as const)
            .filter((kind) => !jyUsed.includes(kind))
            .map((kind) => ({ kind, c: state.deck.find((c) => jyMatch(c, kind)) }))
            .filter(({ c }) => !!c)
            .sort((a, b) => keepValue(b.c!) - keepValue(a.c!))[0]
        if (jyBest && keepValue(jyBest.c!) >= 55) {
            offer('skill:jianyan', 48 + Math.round(keepValue(jyBest.c!) / 4), ['value'],
                () => useSkill('xushu_jianyan'))
        }
    }
    // 定州（界鲁肃）：交给对方 X 张牌（X = 其场上牌数），然后获得其场上的所有牌。
    // 净手牌数不变，等于用废牌换对方的装备/判定牌，顺手把他的武器、防具拆走；
    // 所以估值只看「对面场上有什么」，并在付出去的那几张太值钱时扣分。
    if (knowsSkill(active, 'lusu_jing_dingzhou') && !onceUsed('lusu_jing_dingzhou') && hand.length >= 2) {
        const dzPick = enemies
            .map(({ index, g }) => ({
                index, g,
                dzCount: equippedCards(g).length + g.judgeZone.length,
                dzField: (g.equip.weapon ? 10 : 0) + (g.equip.armor ? 10 : 0)
                    + (g.equip.plus_horse ? 5 : 0) + (g.equip.minus_horse ? 5 : 0)
                    + g.judgeZone.length * 8,
            }))
            .filter(({ g, dzCount }) => g.alive && dzCount > 0 && hand.length > dzCount)
            .sort((a, b) => b.dzField - a.dzField || b.dzCount - a.dzCount || a.index - b.index)[0]
        if (dzPick) {
            const dzPaid = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, dzPick.dzCount)
            const dzPaidValue = dzPaid.reduce((sum, c) => sum + keepValue(c), 0) / Math.max(1, dzPick.dzCount)
            const dzScore = 46 + dzPick.dzField + Math.min(10, dzPick.dzCount * 2)
                - Math.max(0, Math.round((dzPaidValue - 78) * 0.5))
            if (dzScore >= 58) {
                offer('skill:dingzhou', dzScore, ['value', 'control'],
                    () => useSkill('lusu_jing_dingzhou', [dzPick.index]),
                    skillAction('lusu_jing_dingzhou', [dzPick.index]))
            }
        }
    }
    // 威抚（牵招）：弃一张牌判定，本回合下一张同类别牌无距离且可多指一名。
    // 只有手里还有【杀】才谈得上兑现（判定牌以基本牌居多，落在【杀】上的概率不低）；
    // 已经有标记时不重复发——再发一次会覆盖判定类别，等于白扔一张。
    // 判定「已有标记」的口径必须和消费方 (card-use.ts) 一致：同一 turnSerial 且类别非空。
    if (knowsSkill(active, 'qianzhao_weifu')
        && !(active.weifuTurn === state.turnSerial && active.weifuCategory !== undefined)
        && hand.length >= 3 && slashesInHand.length > 0) {
        // 攻略：弃牌优先废牌/小点数冗余牌，不能丢【闪】【桃】【无懈】这类防御关键牌
        const wfSafe = hand.filter((c) => !isDodgeCard(c) && !isPeachCard(c) && c.name !== TrickCardName.NEGATE)
        // 弃牌与判定牌类别相同会补摸一张：优先用与牌堆顶（本次判定牌）同类别、且最不值钱的小点数牌
        const wfNextJudge = state.deck[0]
        const wfPreferred = wfSafe.filter((c) => wfNextJudge && c.category === wfNextJudge.category)
        const wfCostBase = wfPreferred.length > 0 ? wfPreferred
            : (wfSafe.length > 0 ? wfSafe : hand.filter((c) => !isPeachCard(c)))
        const wfCost = [...wfCostBase]
            .sort((a, b) => keepValue(a) - keepValue(b) || (a.value ?? 0) - (b.value ?? 0))[0]
        if (wfCost) {
            // 够不到人时这项更值钱（无距离是唯一能打开局面的手段）
            const wfOutOfReach = inRangeFoes.length === 0
            // 先开威抚再打关键牌：分值要压过普通出牌，避免先出【杀】把标记吃掉
            offer('skill:weifu', 64 + (wfOutOfReach ? 12 : 0), ['burst'],
                () => useSkill('qianzhao_weifu', [], [wfCost.id]),
                skillAction('qianzhao_weifu', [], [wfCost.id]))
        }
    }
    // 结姻（经典孙尚香）：弃两张手牌，令自己与一名受伤男性各回复1点。
    // 支付按局面保留值取最低两张，不再一律排除【桃】（低价值是相对的）；
    // 但敌方有古锭刀时付完空手、或残血付完空手会被严重削弱防御，见 pickJieyinPayment。
    if (knowsSkill(active, 'sunshangxiang_jieyin') && !knowsSkill(active, 'sunshangxiang_jie_jieyin')
        && !onceUsed('sunshangxiang_jieyin')
        && experimentOn(active.faction, 'ssx_jieyin', true)) {
        const jyTarget = alliesButSelf
            .filter(({ g }) => getGeneralById(g.generalId)?.gender === 'male' && g.hp < g.maxHp)
            .sort((a, b) =>
                Number(isLordRole(b.g.seatRole)) - Number(isLordRole(a.g.seatRole))
                || (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
                || a.g.hp - b.g.hp || a.index - b.index)[0]
        const enemyHasGuding = enemies.some(({ g }) => g.alive
            && aiHasWeapon(state, g, EquipmentCardName.GUDING_BLADE))
        const paid = pickJieyinPayment(hand, (c) => keepValue(c, active), {
            enemyHasGuding,
            selfHp: active.hp,
            selfMaxHp: active.maxHp,
        })
        if (jyTarget && paid) {
            const selfWounded = active.hp < active.maxHp
            const score = 48 + (selfWounded ? 14 : 0)
                + (isLordRole(jyTarget.g.seatRole) ? 8 : 0)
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
                offer('jiaozhao:peach', 58, ['value'], () => use(jzShown, []), undefined,
                    { kind: 'card', cardId: jzShown.id, targetIndices: [] })
            } else if (jzName === 'wine' && wineReady && jzFoe && slashesInHand.length > 0) {
                offer('jiaozhao:wine', 60, ['burst'], () => use(jzShown, []), undefined,
                    { kind: 'card', cardId: jzShown.id, targetIndices: [] })
            } else if (jzName === 'attack' && jzFoe && canAttack) {
                offer('jiaozhao:attack', 56 + terms(jzFoe.g, { defense: 0.4 }), ['burst'],
                    () => use(jzShown, [jzFoe.index]), undefined,
                    { kind: 'card', cardId: jzShown.id, targetIndices: [jzFoe.index] })
            } else if (jzName === 'draw_two') {
                offer('jiaozhao:draw_two', 50, ['value'], () => use(jzShown, []), undefined,
                    { kind: 'card', cardId: jzShown.id, targetIndices: [] })
            } else if (jzName === 'dismantle' || jzName === 'steal' || jzName === 'duel') {
                const jzTarget = enemies.filter(({ g }) => hasCard(g) || g.judgeZone.length > 0)
                    .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
                if (jzTarget) {
                    offer('jiaozhao:trick', 54, ['control'], () => use(jzShown, [jzTarget.index]), undefined,
                        { kind: 'card', cardId: jzShown.id, targetIndices: [jzTarget.index] })
                }
            }
        }
    }
    // 矫诏（司马懿-竞 / 司马懿-竞）：本阶段限一次当基本牌；修改一/二为每轮限一次的额外用法
    const jzJing = knowsSkill(active, 'simayi_jing_jiaozhao')
    if (jzJing) {
        const jzSkill = 'simayi_jing_jiaozhao'
        // 修改一/二是「每轮限一次」：轮 = roundSerial
        const jzRound = state.roundSerial ?? 0
        const jzJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const jzUpgrade = active.jiaozhaoUpgrade ?? 0
        if (!onceUsed(jzSkill) && jzJunk) {
            offer('skill:jiaozhao_jie', 42, ['value'],
                () => useSkill(jzSkill, [], [jzJunk.id]),
                undefined, skillAction(jzSkill, [], [jzJunk.id]), false)
        }
        if (jzUpgrade >= 1 && active.jiaozhaoMod1Round !== jzRound && jzJunk) {
            offer('skill:jiaozhao_jie_mod1', 38, ['value'],
                () => useSkill(`${jzSkill}_mod1`, [], [jzJunk.id]),
                undefined, skillAction(`${jzSkill}_mod1`, [], [jzJunk.id]), false)
        }
        if (jzUpgrade >= 2 && active.jiaozhaoMod2Round !== jzRound && inRangeFoes.length > 0) {
            offer('skill:jiaozhao_jie_mod2', 52 + tempo.output, ['burst'],
                () => useSkill(`${jzSkill}_mod2`),
                undefined, skillAction(`${jzSkill}_mod2`), false)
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
        const target = enemies
            .filter(({ g }) => duanliangTargetLegal(active, g, getAttackRange(active, g, state.generals).distance))
            .slice()
            .sort((a, b) => duanliangTargetPriority(state, b.index) - duanliangTargetPriority(state, a.index)
                || a.index - b.index)[0]
        if (blackBasic && target) {
            offer('skill:duanliang', 56, ['control'],
                () => useSkill(duanliangId, [target.index], [blackBasic.id]),
                skillAction(duanliangId, [target.index], [blackBasic.id]))
        }
    }
    // 厉行（SP于禁）：黑色基本/装备当兵粮寸断，文本没有距离限制、也能对自己用；
    // 目标是手牌最多的敌人，且 3 手牌及以上才给高报价（F-969 决策标尺口径，
    // 压过把同张黑色装备装上顶替武器的报价）。F-1263 曾改成与断粮共用
    // duanliangTargetPriority（少手牌优先），与 F-969 的回归断言直接冲突，已回退。
    if (knowsSkill(active, 'yujin_sp_lixing')) {
        const lxBlack = [...hand]
            .filter((c) => isBlackCard(c) && keepValue(c) <= 70 &&
                (c.category === CardCategory.BASIC || c.category === CardCategory.EQUIPMENT))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const lxTarget = enemies
            .filter(({ g }) => g.alive && !g.abolishedJudgeZone
                && !g.judgeZone.some(c => c.name === TrickCardName.SUPPLY_SHORTAGE))
            .sort((a, b) => (b.g.hand.length - a.g.hand.length) || (a.index - b.index))[0]
        if (lxBlack && lxTarget) {
            offer('skill:lixing', 54 + (lxTarget.g.hand.length >= 3 ? 28 : 0), ['control'],
                () => useSkill('yujin_sp_lixing', [lxTarget.index], [lxBlack.id]),
                skillAction('yujin_sp_lixing', [lxTarget.index], [lxBlack.id]))
        }
    }
    // 问计（SP刘琦）：抢敌人一张牌（或逼其隐身），本回合两次机会，敌人手牌越多越值得
    if (knowsSkill(active, 'liuqi_sp_wenji')) {
        const wjUsed = (active.skillsUsedThisTurn ?? []).filter(id => id === 'liuqi_sp_wenji').length
        const wjTarget = enemies
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => (b.g.hand.length - a.g.hand.length) || (a.index - b.index))[0]
        if (wjUsed < 2 && wjTarget) {
            offer('skill:wenji', 48 + Math.min(12, wjTarget.g.hand.length * 3), ['control'],
                () => useSkill('liuqi_sp_wenji', [wjTarget.index], []),
                skillAction('liuqi_sp_wenji', [wjTarget.index], []))
        }
    }
    // 强袭（界典韦）：弃武器几乎无代价，掉血只在能斩杀时做
    if (knowsSkill(active, 'dianwei_jie_qiangxi') && (active.qiangxiUsesPhase ?? 0) < 2
        && enemies.length > 0) {
        const usedTargets = active.qiangxiTargetsPhase ?? []
        const qiangxiTarget = enemies
            .filter(({ index }) => !usedTargets.includes(index))
            .sort((a, b) => (enemyTargetScore(state, b.g) - backfire(b.g) + (b.g.hp <= 1 ? 50 : 0))
                - (enemyTargetScore(state, a.g) - backfire(a.g) + (a.g.hp <= 1 ? 50 : 0)))[0]
        // 优先弃手里的闲置武器（不挂出防被拆/顺）；受 1 点伤害只在 4 血或 3 血有桃时换输出
        const handWeapon = hand
            .filter((c) => c.equipSlot === EquipSlot.WEAPON)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const junkWeapon = handWeapon
            ?? equippedCards(active).find(c => c.equipSlot === EquipSlot.WEAPON && keepValue(c) <= 70)
        const hasPeach = hand.some(isPeachCard)
        const canLoseHp = active.hp >= 4 || (active.hp >= 3 && hasPeach)
        if (qiangxiTarget && (junkWeapon || canLoseHp)) {
            const paidIds = junkWeapon ? [junkWeapon.id] : []
            const score = junkWeapon ? 62 : (qiangxiTarget.g.hp <= 1 ? 64 : 42)
            offer('skill:qiangxi', score - backfire(qiangxiTarget.g) * 0.5, ['burst', 'control'],
                () => useSkill('dianwei_jie_qiangxi', [qiangxiTarget.index], paidIds),
                skillAction('dianwei_jie_qiangxi', [qiangxiTarget.index], paidIds))
        }
    }
    // 强易（斗地主地主技）：对每名其他角色各一次，换走敌方一张手牌再还一张废牌
    if (knowsSkill(active, 'doudizhu_qiangyi') && state.mode === GameMode.DOUDIZHU) {
        const qyUsedSeats = active.qiangyiUsedSeats ?? []
        const qyVictim = enemies
            .filter(({ g, index }) => g.hand.length > 0 && !qyUsedSeats.includes(index))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const qyGive = [...hand].filter(c => keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 每个目标各限一次：换牌不消耗出【杀】次数，手牌越多的敌人越值得换
        if (qyVictim && qyGive) {
            offer('skill:doudizhu_qiangyi', 64 + (qyVictim.g.hand.length >= 4 ? 4 : 0), ['control', 'value'],
                () => useSkill('doudizhu_qiangyi', [qyVictim.index]), skillAction('doudizhu_qiangyi', [qyVictim.index]))
        }
    }
    // 立牧（刘焉）：判定区没有牌时，用一张废♦牌换回复与“无距离/次数限制”
    if (knowsSkill(active, 'liuyan_limu') && !active.limuUsedPhase
        && active.judgeZone.length === 0 && !active.abolishedJudgeZone && hand.length >= 2
        && (active.hp < active.maxHp || hand.some(isSlashCard))) {
        // 只有♦牌能当【乐不思蜀】，别拿别的花色去撞报错
        const limuJunk = hand.filter((c) => c.suit === CardSuit.DIAMOND)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (limuJunk) {
            offer('skill:limu', active.hp < active.maxHp ? 58 : 46, ['value', 'burst'],
                () => useSkill('liuyan_limu', [], [limuJunk.id]), skillAction('liuyan_limu', [], [limuJunk.id]))
        }
    }
    // 慎行（顾雍）：手牌溢出时弃两张废牌摸一张
    // 旧口径 hand.length >= 5 对 3 血武将几乎不可能成立（手牌上限 3），实测整局零触发。
    // 新口径（实验 `shenxing_combo`，默认关）：界顾雍的慎行净亏一张，只有喂给秉壹才值——
    // 弃两张让剩余手牌同色，界秉壹（每阶段一次）随即令自己与至多手牌数名角色各摸一张。
    const shenxingId = knowsSkill(active, 'guyong_jie_shenxing') ? 'guyong_jie_shenxing'
        : knowsSkill(active, 'guyong_shenxing') ? 'guyong_shenxing' : undefined
    if (shenxingId) {
        const overflow = hand.length >= 5
            ? [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2)
            : []
        const comboOn = experimentOn(aiFaction, 'shenxing_combo', true)
        // 界秉壹按「阶段」限一次，用它将过的阶段键反向判断本阶段还能不能再触发
        const bingyiReady = shenxingId === 'guyong_jie_shenxing'
            ? active.guyong_bingyi_phaseKey !== currentPhaseKey(state)
            : true
        const combo = comboOn && bingyiReady ? shenxingComboPay(hand) : null
        const pay = combo ?? (overflow.length === 2 ? overflow : null)
        if (pay && pay.length === 2) {
            const alliesGain = Math.min(hand.length - 2, allies.length)
            offer('skill:shenxing', combo ? 46 + alliesGain * 8 : 38, ['value'],
                () => useSkill(shenxingId, [], pay.map((c) => c.id)),
                skillAction(shenxingId, [], pay.map((c) => c.id)))
        }
    }
    // 战绝（刘谌）：手牌不多时把全部手牌当【决斗】；本阶段以此法摸过 3 张才失效，
    // 第 3 次（已摸 2 张）仍可发动。目标先筛手牌 ≤2 的最易击杀/无手牌目标。
    if (!skillBlockedReason(active, 'liuchen_zhanjue', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
    })
        && (active.zhanjueDrawnThisPhase ?? 0) < 3
        && hand.length >= 1 && hand.length <= 2 && enemies.length > 0) {
        const zjCandidates = enemies
            .filter(({ g }) => g.hand.length > 0 || !knowsSkill(g, 'zhugeliang_kongcheng'))
            .filter(({ g }) => g.hand.length <= 2)
        const zjUrgent = active.hp <= 2 || zjCandidates.some(({ g }) => g.hp <= 2 || g.hand.length === 0)
        const zjDefOnly = hand.every((c) => isPeachCard(c) || isDodgeCard(c)
            || c.name === TrickCardName.NEGATE)
        const zjScore = ({ g }: { g: typeof active }) => {
            const kill = g.hp <= 1 ? 50 : g.hp === 2 ? 12 : 0
            const emptyHand = g.hand.length === 0 ? 25 : g.hand.length === 1 ? 8 : 0
            return kill + emptyHand + enemyTargetScore(state, g) * 0.35
        }
        const zhanjueTarget = [...zjCandidates]
            .sort((a, b) => zjScore(b) - zjScore(a) || a.index - b.index)[0]
        if (zhanjueTarget && !(zjDefOnly && active.hp >= 3 && !zjUrgent)) {
            offer('skill:zhanjue', 46 + (hand.length <= 1 ? 8 : 0), ['burst'],
                () => useSkill('liuchen_zhanjue', [zhanjueTarget.index]), skillAction('liuchen_zhanjue', [zhanjueTarget.index]))
        }
    }
    // 势斩（界华雄）：让缺杀的敌人对自己发起决斗，每阶段至多两次
    if (knowsSkill(active, 'huaxiong_shizhan')
        && active.skillsUsedThisTurn.filter(id => id === 'huaxiong_shizhan').length < 2
        && active.hp >= 2 && enemies.length > 0) {
        // 目标视为对你出决斗：手里没【杀】的敌人被迫掉血，优先于手里还有杀的；缺额相同再比杀数。
        const shizhanSlashCount = (g: typeof active) => g.hand.filter(isSlashCard).length
        const shizhanTarget = enemies
            .filter(({ g }) => shizhanSlashCount(g) <= 1)
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp)
                || shizhanSlashCount(a.g) - shizhanSlashCount(b.g)
                || a.index - b.index)[0]
        if (shizhanTarget) {
            offer('skill:shizhan', 44, ['burst'],
                () => useSkill('huaxiong_shizhan', [shizhanTarget.index]), skillAction('huaxiong_shizhan', [shizhanTarget.index]))
        }
    }
    // 椎锋（文鸯）：失去1点体力视为使用【决斗】，出牌阶段限一次
    if (!skillBlockedReason(active, 'wenyang_zhuifeng', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
    })
        && active.skillsUsedThisTurn.filter(id => id === 'wenyang_zhuifeng').length < 1
        && active.hp >= 2 && enemies.length > 0) {
        const zhuifengTarget = enemies
            .filter(({ g }) => g.hand.filter(isSlashCard).length <= 1)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (zhuifengTarget) {
            offer('skill:zhuifeng', 40, ['burst'],
                () => useSkill('wenyang_zhuifeng', [zhuifengTarget.index]), skillAction('wenyang_zhuifeng', [zhuifengTarget.index]))
        }
    }
    // 奇谋（魏延限定技）：手里有输出牌（杀/AOE/决斗/火攻）且不会压低到安全线以下才开；
    // 距离够不到或有多张输出牌时最值得用体力换距离与额外杀次数
    if (knowsSkill(active, 'weiyan_qimou') && !limitedUsed('weiyan_qimou')
        && active.hp >= 2 && enemies.length > 0) {
        const qmOutCount = active.hand.filter((c: any) => isSlashCard(c)
            || c.name === TrickCardName.DUEL
            || c.name === TrickCardName.BARBARIANS
            || c.name === TrickCardName.ARROWS
            || c.name === TrickCardName.FIRE_ATTACK).length
        const qmNeedsRange = enemies.some(({ g }: any) => !getAttackRange(active, g, state.generals).inRange)
        if (qmOutCount >= 1 && (qmOutCount >= 2 || qmNeedsRange)) {
            offer('skill:qimou', 52, ['burst'], () => useSkill('weiyan_qimou', []), skillAction('weiyan_qimou', []))
        }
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
    // 峻攻（高览）：X 递增，前几次可反复发动；一旦造成伤害本回合即失效（由 skillBlockedReason 拦截）
    const jungongFoes = virtualSlashTargetIndices(state, active)
        .filter(i => isEnemy(state, state.generals[i], playerId))
    const jungongCount = active.jungongCount ?? 0
    const jungongCost = jungongCount + 1
    const jungongOwn = hand.length + Object.values(active.equip).filter(Boolean).length
    const jungongCanDiscard = jungongOwn >= jungongCost
    const jungongCanPay = jungongCanDiscard || active.hp > jungongCost + 1
    const jungongRepeatWorth = jungongCount === 0
        || jungongFoes.some(i => state.generals[i].hp <= 1)
        || (jungongCanDiscard && hand.filter(c => keepValue(c) <= 45).length >= jungongCost)
    if (jungongFoes.length > 0
        && !skillBlockedReason(active, 'gaolan_jungong', {
            turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
        })
        && jungongCanPay && jungongRepeatWorth) {
        offer('skill:jungong', 50 + (active.hp > 2 ? 4 : 0) - jungongCount * 6, ['burst'],
            () => useSkill('gaolan_jungong', []), skillAction('gaolan_jungong', []))
    }
    // 尊嫡（崔琰）：弃一张废牌判定，黑则目标摸三张、红则移装备
    if (knowsSkill(active, 'cuiyan_zundi') && !active.zundiUsedPhase && hand.length >= 2) {
        const zundiCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (zundiCost) {
            offer('skill:zundi', 44, ['value'], () => useSkill('cuiyan_zundi', [self], [zundiCost.id]), skillAction('cuiyan_zundi', [self], [zundiCost.id]))
        }
    }
    // 玄注（陆凯）：置一张废牌/装备，视为使用一张【杀】或单目标锦囊；
    // 装备可直接置入并移去所有玄注摸牌，所以只要装备区有牌或手牌够付“非装备再弃一张”就报价
    if (knowsSkill(active, 'lukai_xuanzhu') && active.xuanzhuTurn !== state.turnSerial
        && (hand.length >= 2 || equippedCards(active).length > 0) && enemies.length > 0 && lukaiXuanzhuUsable(state, active)) {
        offer('skill:xuanzhu', 48 + (active.xuanzhuYang === false ? 2 : 0), ['burst', 'value'],
            () => useSkill('lukai_xuanzhu', []), skillAction('lukai_xuanzhu', []))
    }
    // 定叛（步骘）：敌方装备区有牌时，逼其二选一（掉装备或收回装备挨1点伤害）
    // 出牌阶段限 X 次，X = 你本回合使用过的类别数（作者 2026-12-08 口径）；上限为 0 时引擎会驳回，这里按同一口径挡住
    const dpKey = currentPhaseKey(state)
    const dpUsed = active.dingpanPhase === dpKey ? (active.dingpanCount ?? 0) : 0
    const dpLimit = (active.usedCardCategories ?? []).length
    if (knowsSkill(active, 'buzhi_dingpan') && dpLimit > 0 && dpUsed < dpLimit) {
        // 定叛逼目标二选一（弃两张 / 收回装备挨 1 点伤害）：优先装备价值高、牌富裕、威胁大的敌人，
        // 而不是取座位序上第一个有装备的。
        const dpEquipValue = (g: GeneralView) =>
            equippedCards(g).reduce((sum, c) => sum + equipCardValue(c), 0)
        const dpTarget = enemies
            .filter(({ g }) => equippedCards(g).length > 0)
            .sort((a, b) => dpEquipValue(b.g) - dpEquipValue(a.g)
                || cardRichness(b.g) - cardRichness(a.g)
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || a.index - b.index)[0]
        if (dpTarget) {
            offer('skill:dingpan', 34 + (dpTarget.g.hp <= 1 ? 8 : 0) + Math.min(12, dpEquipValue(dpTarget.g) * 0.5), ['value'], () =>
                useSkill('buzhi_dingpan', [dpTarget.index], []),
            skillAction('buzhi_dingpan', [dpTarget.index], []))
        }
    }
    // 明伐（曹真）：出牌阶段，对体力>1 的角色造成 1 点伤害；之后失效到其死亡或回复体力，
    // 所以优先挑「残血＋短血量上限」的敌人，一次就能压到濒死。
    if (knowsSkill(active, 'caozhen_mingfa') && mingfaAvailable(state, active)) {
        const mfTarget = enemies
            .filter(({ g }) => g.alive && g.hp > 1)
            .sort((a, b) => (a.g.hp - b.g.hp) || (a.index - b.index))[0]
        if (mfTarget) {
            offer('skill:mingfa', 40 + (mfTarget.g.hp === 2 ? 12 : 0), ['value'], () =>
                useSkill('caozhen_mingfa', [mfTarget.index], []),
            skillAction('caozhen_mingfa', [mfTarget.index], []))
        }
    }
    // 破军（徐盛）：出牌阶段限一次，把敌人区域里的牌压到自己武将牌上当「军」，
    // 回合结束还 X 张（X = 其体力值）：只赚「装备多、牌多、体力低」的目标——拆掉装备后还他几张废手牌。
    const pjKey = currentPhaseKey(state)
    if (knowsSkill(active, 'xusheng_pojun') && active.pojunPhaseKey !== pjKey) {
        const equipNum = (g: { equip?: Record<string, unknown> }) =>
            Object.values(g.equip ?? {}).filter((c) => !!c).length
        const pjTarget = enemies
            .filter(({ g }) => equipNum(g as never) + g.hand.length > g.hp)
            .sort((a, b) => (equipNum(b.g as never) - equipNum(a.g as never))
                || (a.g.hp - b.g.hp)
                || (a.index - b.index))[0]
        if (pjTarget) {
            offer('skill:pojun', 30 + equipNum(pjTarget.g as never) * 8, ['value'], () =>
                useSkill('xusheng_pojun', [pjTarget.index], []),
            skillAction('xusheng_pojun', [pjTarget.index], []))
        }
    }
    // 斩钉（族吴班）：报价在 `local-ai-play-candidates.ts`（外价层），这里不再重复报一遍，
    // 否则同一个技能会在两层各出一条候选、A/B 实验时互相盖住。
    // 竭逐（朱绩）：把手牌弃到「全场唯一手牌数」后换一张多目标【杀】。
    // 弃几张就能指定几个目标：没有足够敌人承接时会白丢牌，要求每张弃牌都换到一个敌方目标。
    if (knowsSkill(active, 'zhuji_jiezhu') && active.jiezhuTurn !== state.turnSerial && enemies.length > 0) {
        const others = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== state.generals.indexOf(active))
            .map(({ g }) => g.hand.length)
        let jzTarget = active.hand.length
        while (jzTarget > 0 && others.includes(jzTarget)) jzTarget--
        const jzDrop = active.hand.length - jzTarget
        const jzFoes = enemies.filter(({ g }) => g.alive).length
        if (jzDrop >= 1 && jzDrop <= jzFoes) {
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
    // 卸尾（管亥）：两张废牌换一张【杀】；优先把黑桃牌放进“饵”激活诱阙
    if (knowsSkill(active, 'guanhai_xiewan') && hand.length >= 3) {
        const xwTarget = enemies
            .filter(({ g }) => getAttackRange(active, g, state.generals).inRange)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g)
                || a.index - b.index)[0]
        const xwPair = pickXiewanDodgePair(active)
        if (xwTarget && xwPair) {
            offer('skill:xiewan', 28, ['burst'], () => useSkill('guanhai_xiewan', [xwTarget.index], xwPair.map(c => c.id)),
                skillAction('guanhai_xiewan', [xwTarget.index], xwPair.map(c => c.id)))
        }
    }
    // 诱阙（管亥）：有♠“饵”时拼点，逼没赢的一方弃掉大牌并反杀；优先手牌最多的敌人
    if (knowsSkill(active, 'guanhai_youque')
        && (active.erCards ?? []).some(c => c.suit === CardSuit.SPADE)) {
        const yqTarget = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        if (yqTarget) offer('skill:youque', 32, ['value'], () => useSkill('guanhai_youque', [], []),
            skillAction('guanhai_youque', [], []))
    }
    // 相谶（张裕）：白拿一个技能（回合结束时失去）；出牌阶段限一次，体力变化后引擎会清阶段键
    if (knowsSkill(active, 'zhangyu_xiangchen')
        && active.zhangyuPhaseKey !== currentPhaseKey(state)) {
        offer('skill:xiangchen', 36, ['value'], () => useSkill('zhangyu_xiangchen', [], []),
            skillAction('zhangyu_xiangchen', [], []))
    }
    // 待劳（闪陆逊）：手里的牌一张都用不出去时，摸两张并结束回合
    if (knowsSkill(active, 'luxun_shan_dailao') && hand.length > 0
        && usableCardIds(state, active.playerId).length === 0) {
        offer('skill:dailao', 45, ['value'], () => useSkill('luxun_shan_dailao', [], []))
    }
    // 据守（谋曹仁）：正面朝上时翻面换护甲；装备区的牌“改为使用”等于白拿护甲；
    // 优先弃废牌/冗余装备，留闪桃做防御
    if (knowsSkill(active, 'caoren_mou_jushou') && !active.flipped
        && !active.skillsUsedThisTurn.includes('caoren_mou_jushou')
        && (active.armorPoints ?? 0) < 3) {
        const jushouCandidates = [
            ...Object.values(active.equip ?? {}).filter((c): c is Card => !!c)
                .sort((a, b) => keepValue(a, active) - keepValue(b, active)),
            ...hand.filter(c => c.category !== CardCategory.EQUIPMENT)
                .sort((a, b) => keepValue(a, active) - keepValue(b, active)),
        ]
        const jushouIds = jushouCandidates.slice(0, 2).map(c => c.id)
        if (jushouIds.length > 0 && (hand.length > active.hp || jushouCandidates.some(c => Object.values(active.equip ?? {}).includes(c)))) {
            offer('skill:jushou', 34, ['defense'], () => useSkill('caoren_mou_jushou', [], jushouIds),
                skillAction('caoren_mou_jushou', [], jushouIds))
        }
    }
    // 领戍（谋淳于琼）：本回合未造成/受到伤害时，把非基本牌当【杀】/【桃】
    if (knowsSkill(active, 'chunyuqiong_mou_lingshu')
        && active.lingshuAiTurn !== state.turnSerial
        && (active.damageDealtThisTurn ?? 0) === 0 && (active.damageTakenThisTurn ?? 0) === 0) {
        const lingshuCard = [...hand]
            .filter(c => c.category !== CardCategory.BASIC)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const lingshuFoe = enemies
            .filter(({ g }) => getAttackRange(active, g, state.generals).inRange)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g)
                || a.index - b.index)[0]
        if (lingshuCard && (lingshuFoe || active.hp < active.maxHp)) {
            offer('skill:lingshu', 44, ['burst', 'value'], () => {
                active.lingshuAiTurn = state.turnSerial
                return useSkill('chunyuqiong_mou_lingshu',
                    lingshuFoe ? [lingshuFoe.index] : [], [lingshuCard.id])
            }, undefined, skillAction('chunyuqiong_mou_lingshu',
                lingshuFoe ? [lingshuFoe.index] : [], [lingshuCard.id]), false)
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
    // 烬灭（SP许攸）：魏势力时对手牌多于自己的敌人使用无限制火【杀】
    if (knowsSkill(active, 'xuyou_sp_jinmie') && kingdomOf(active) === 'wei'
        && !active.skillsUsedThisTurn.includes('xuyou_sp_jinmie')
        && enemies.some(({ g }) => g.hand.length > active.hand.length)) {
        const jinmieFoe = enemies
            .filter(({ g }) => g.hand.length > active.hand.length)
            // 牌差最大（手牌最多）的敌方核心优先，其次才看残血
            .sort((a, b) => (b.g.hand.length - a.g.hand.length) || (a.g.hp - b.g.hp))[0]
        if (jinmieFoe) {
            offer('skill:jinmie', 54, ['burst'], () => useSkill('xuyou_sp_jinmie', [jinmieFoe.index]), skillAction('xuyou_sp_jinmie', [jinmieFoe.index]))
        }
    }
    // 轻袭（SP许攸）：群势力时弃至与敌方手牌数相同，换取无视距离次数的刺【杀】
    if (knowsSkill(active, 'xuyou_sp_qingxi') && kingdomOf(active) === 'qun'
        && hand.length > 1) {
        // 先压手牌较多的角色，再打手牌少的；差额过大/差额牌太贵时不做亏本弃牌
        const qingxiFoe = enemies
            .filter(({ g, index }) => g.hand.length < active.hand.length
                && !(active.qingxiTargets ?? []).includes(index))
            .sort((a, b) => (b.g.hand.length - a.g.hand.length) || (a.g.hp - b.g.hp))[0]
        if (qingxiFoe) {
            const qxGap = hand.length - qingxiFoe.g.hand.length
            const qxCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b))
                .slice(0, qxGap)
                .reduce((sum, c) => sum + keepValue(c), 0)
            if (qxGap <= 3 && qxCost <= 150) {
                offer('skill:qingxi', 50, ['burst'], () => useSkill('xuyou_sp_qingxi', [qingxiFoe.index]), skillAction('xuyou_sp_qingxi', [qingxiFoe.index]))
            }
        }
    }
    // 飞军（王平）：弃废牌，令敌方交牌或弃其装备
    if (knowsSkill(active, 'wangping_feijun') && active.feijunPhaseKey !== currentPhaseKey(state)
        && hand.length >= 2) {
        const feijunCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const feijunTarget = enemies
            .filter(({ g }) =>
                g.alive && (g.hand.length > active.hand.length
                    || equippedCards(g).length > equippedCards(active).length))
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g) || a.index - b.index)[0]
        if (feijunTarget) {
            const score = equippedCards(feijunTarget.g).length > 0 ? 60 : 48
            offer('skill:feijun', score, ['control'],
                () => useSkill('wangping_feijun', [feijunTarget.index], [feijunCard.id]), skillAction('wangping_feijun', [feijunTarget.index], [feijunCard.id]))
        }
    }
    // 峻刑（满宠）：弃废牌，令一名敌人弃等量牌并失血或翻面；跳过已翻面（会被翻回）的目标
    if (knowsSkill(active, 'manchong_junxing') && !onceUsed('manchong_junxing')
        && hand.length >= 2 && enemies.length > 0) {
        // 已翻面的目标被选项2翻回正面等于白送，跳过；有牌可弃的未翻面目标再按富裕度/威胁挑。
        const junxingTarget = enemies
            .filter(({ g }) => !g.flipped && (g.hand.length + equippedCards(g).length) >= 1)
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g)
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || a.index - b.index)[0]
        if (junxingTarget) {
            offer('skill:junxing', 56 + Math.min(12, junxingTarget.g.hand.length * 2), ['control'],
                () => useSkill('manchong_junxing', [junxingTarget.index]), skillAction('manchong_junxing', [junxingTarget.index]))
        }
    }
    // 抚蛮（马忠）：给菜刀/能出杀的队友补刀并过牌；素材避开闪/桃/无懈，自己至少留防御牌
    if (knowsSkill(active, 'mazhong_fuman') && hand.length >= 1 && alliesButSelf.length > 0) {
        const fumanCard = [...hand]
            .sort((a, b) => (isDodgeCard(a) || isPeachCard(a) || a.name === TrickCardName.NEGATE ? 1000 : 0)
                - (isDodgeCard(b) || isPeachCard(b) || b.name === TrickCardName.NEGATE ? 1000 : 0)
                || keepValue(a) - keepValue(b))[0]
        const fumanCardSafe = fumanCard && !(isDodgeCard(fumanCard) || isPeachCard(fumanCard)
            || fumanCard.name === TrickCardName.NEGATE)
        const fumanCands = alliesButSelf
            .filter(({ index }) => !(active.fumanTargetsPhase ?? []).includes(index))
            .map(({ index, g }) => {
                const slashCount = g.hand.filter(c => isSlashCard(c)).length
                return { index, g, score: slashCount * 4 + g.hp + g.maxHp }
            })
            .sort((a, b) => b.score - a.score || a.index - b.index)
        const fumanTarget = fumanCands[0]
        if (fumanCard && fumanCardSafe && fumanTarget) {
            offer('skill:fuman', 58, ['value'],
                () => useSkill('mazhong_fuman', [fumanTarget.index], [fumanCard.id]),
                skillAction('mazhong_fuman', [fumanTarget.index], [fumanCard.id]))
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
            const jianheTarget = enemies
                .filter(({ index }) => !(active.jianheTargetsPhase ?? []).includes(index))
                .sort((a, b) => (a.g.hp - b.g.hp)
                    || (enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))
                    || a.index - b.index)[0]
            if (jianheTarget) {
                const pairIds = jianhePair.map(c => c.id)
                offer('skill:jianhe', 50, ['control'],
                    () => useSkill('zhanghua_jianhe', [jianheTarget.index], pairIds),
                    skillAction('zhanghua_jianhe', [jianheTarget.index], pairIds))
            }
        }
    }
    // 自固（势孙綝）：弃废牌，获得装备
    if (knowsSkill(active, 'sunchen_zigu') && active.ziguTurn !== state.turnSerial
        && hand.length >= 1) {
        const ziguCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const ziguTarget = enemies
            .filter(({ g }) => equippedCards(g).length > 0)
            .sort((a, b) => {
                const va = equippedCards(a.g).reduce((s, c) => s + equipCardValue(c), 0)
                const vb = equippedCards(b.g).reduce((s, c) => s + equipCardValue(c), 0)
                return vb - va || a.index - b.index
            })[0]
        if (ziguTarget || equippedCards(active).length > 0) {
            offer('skill:zigu', 48, ['value'],
                () => useSkill('sunchen_zigu',
                    ziguTarget ? [ziguTarget.index] : [], [ziguCard.id]),
                skillAction('sunchen_zigu', ziguTarget ? [ziguTarget.index] : [], [ziguCard.id]))
        }
    }
    // 强峙（郑浑）：弃置双方共三张牌
    if (knowsSkill(active, 'zhenghun_qiangzhi') && active.qiangzhiTurn !== state.turnSerial
        && enemies.length > 0) {
        const qiangzhiSelfCards = hand.length + equippedCards(active).length
        const qiangzhiTarget = enemies
            .filter(({ g }) => g.alive && qiangzhiSelfCards + g.hand.length + equippedCards(g).length >= 3)
            .sort((a, b) => (a.g.hp - b.g.hp)
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || a.index - b.index)[0]
        if (qiangzhiTarget) {
            // 自己区域不足三张时更容易被迫弃目标的牌而反吃 1 点伤害，压低报价
            const qiangzhiScore = qiangzhiSelfCards >= 3 ? 54 : 40
            offer('skill:qiangzhi', qiangzhiScore, ['control'],
                () => useSkill('zhenghun_qiangzhi', [qiangzhiTarget.index]), skillAction('zhenghun_qiangzhi', [qiangzhiTarget.index]))
        }
    }
    // 移荣（族吴苋）：手牌少于上限→摸至上限再上限-1；多于上限→弃至上限再上限+1。
    // 每个出牌阶段各限两次（贵相转出的额外出牌阶段会重新计数），按当前手牌与上限的余量决定是否发动；
    // 手牌仅比上限多 1 张且最该弃的也是高价值牌时不强行弃牌换上限。
    const yrLimit = getHandLimit(active, state.generals)
    if (knowsSkill(active, 'wuxian_zu_yirong') && (active.yirongUsesPhase ?? 0) < 2
        && hand.length !== yrLimit) {
        const yrExcess = hand.length - yrLimit
        const yrWorth = yrExcess <= 0
            ? yrLimit - hand.length >= 1
            : yrExcess >= 2
                || [...hand].sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, yrExcess).some((c) => keepValue(c) <= 70)
        if (yrWorth) {
            offer('skill:yirong', 40, ['value'], () => useSkill('wuxian_zu_yirong', []), skillAction('wuxian_zu_yirong', []))
        }
    }
    // 蛮王（孟获）：无次数限制，但每次置 X 张只换回前 X 项（第 2/4 项才摸牌，净手牌只会减少）。
    // 缺【叛侵】时置 1 张就够；已有【叛侵】时只有能走到第 4 项（两张牌 + 回血）才值得发动。
    if (knowsSkill(active, 'menghuo_manwang') && (active.mangCards ?? []).length === 0
        && hand.length >= 2) {
        const mwItems = active.manwangItems ?? [1, 2, 3, 4]
        const mwMax = Math.min(hand.length, mwItems.length)
        const mwHasPanqin = knowsSkill(active, 'menghuo_panqin')
        const mwX = !mwHasPanqin ? 1 : (mwItems[mwMax - 1] === 4 ? mwMax : 0)
        if (mwX > 0) {
            const manCards = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, mwX)
            offer('skill:manwang', 52, ['value'],
                () => useSkill('menghuo_manwang', [], manCards.map(c => c.id)),
                skillAction('menghuo_manwang', [], manCards.map(c => c.id)))
        }
    }
    // 叛侵（孟获）：有“蛮”且对面不止一人时，全体【南蛮入侵】+ 可能补执行最后一项
    if (knowsSkill(active, 'menghuo_panqin') && (active.mangCards ?? []).length > 0
        && enemies.length >= 2 && active.panqinUsedTurn !== state.turnSerial) {
        offer('skill:panqin', 58, ['burst'],
            () => useSkill('menghuo_panqin', []), skillAction('menghuo_panqin', []))
    }
    // 观骨（族钟琰）：每回合一次，阳面白看牌堆顶四张并取一张
    if (knowsSkill(active, 'zhongyan_zu_guangu') && active.guanguUsedTurn !== state.turnSerial) {
        offer('skill:guangu', 70, ['value'],
            () => useSkill('zhongyan_zu_guangu', []), skillAction('zhongyan_zu_guangu', []))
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
                () => useSkill('menghuo_sp_manwang', [], mwIds),
                skillAction('menghuo_sp_manwang', [], mwIds))
        }
    }
    // 谏计（黄权）：令缺牌/受伤的队友摸一张并尝试使用（攻略：目标选缺牌核心队友，
    // 或需要即时用牌的人；自己仍保留回合外防御）
    if (knowsSkill(active, 'huangquan_jianji') && !onceUsed('huangquan_jianji')) {
        const jianjiScore = (g: any) => Math.max(0, 3 - g.hand.length) * 5
            + (g.maxHp - g.hp) * 4 + (g.hand.length === 0 ? 6 : 0)
        const jianjiTarget = [...alliesButSelf].filter(({ g }) => g.alive).sort(
            (a, b) => jianjiScore(b.g) - jianjiScore(a.g) || a.index - b.index)[0]
        if (jianjiTarget) {
            offer('skill:jianji', 52, ['value'],
                () => useSkill('huangquan_jianji', [jianjiTarget.index]), skillAction('huangquan_jianji', [jianjiTarget.index]))
        }
    }
    // 尚义（蒋钦）：用最没用的牌换敌方一张手牌，并看清其手牌。
    // 目标按攻略优先握有桃/防具/连弩/关键锦囊的敌人，而不是只挑手牌最多的。
    if (knowsSkill(active, 'jiangqin_shangyi') && !onceUsed('jiangqin_shangyi') && hand.length >= 2) {
        const shangyiCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const shangyiTargetScore = (g: (typeof enemies)[number]['g']) => {
            let score = g.hand.length * 2
            for (const c of g.hand) {
                if (c.name === BasicCardName.PEACH) score += 14
                else if (c.name === EquipmentCardName.CROSSBOW) score += 12
                else if (c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.ARMOR) score += 10
                else if (c.category === CardCategory.TRICK && (
                    c.name === TrickCardName.NEGATE || c.name === TrickCardName.DRAW_TWO
                    || c.name === TrickCardName.STEAL || c.name === TrickCardName.DISMANTLE)) score += 8
                else if (c.name === BasicCardName.DODGE) score += 3
            }
            return score
        }
        const shangyiTarget = [...enemies]
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => shangyiTargetScore(b.g) - shangyiTargetScore(a.g) || a.index - b.index)[0]
        if (shangyiTarget && shangyiCard) {
            offer('skill:shangyi', 54, ['control'],
                () => useSkill('jiangqin_shangyi', [shangyiTarget.index], [shangyiCard.id]), skillAction('jiangqin_shangyi', [shangyiTarget.index], [shangyiCard.id]))
        }
    }
    // 反间（界周瑜）：把最没用的牌塞给敌方，逼迫其弃牌或失血
    if (knowsSkill(active, 'zhouyu_jie_fanjian') && !onceUsed('zhouyu_jie_fanjian')
        && hand.length >= 1 && enemies.length > 0) {
        const fanjianCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const fjTarget = enemies
            .filter(({ g }) => g.alive && g.hp > 0)
            .sort((x, y) => (x.g.hp - y.g.hp) || (x.g.hand.length - y.g.hand.length) || x.index - y.index)[0]
        if (fjTarget) {
            offer('skill:fanjian', 58 - backfire(fjTarget.g) * 0.5, ['control'],
                () => useSkill('zhouyu_jie_fanjian', [fjTarget.index], [fanjianCard.id]),
                skillAction('zhouyu_jie_fanjian', [fjTarget.index], [fanjianCard.id]))
        }
    }
    // 奋迅（丁奉 / 界丁奉）：拉近与远处敌人的距离；界版没有「未造成伤害则弃牌」的代价
    const fenxunId = knowsSkill(active, 'dingfeng_jie_fenxun') ? 'dingfeng_jie_fenxun'
        : knowsSkill(active, 'dingfeng_fenxun') ? 'dingfeng_fenxun' : undefined
    if (fenxunId && !onceUsed(fenxunId) && hand.some(isSlashCard) && state.attackUsedThisTurn === 0
        && (fenxunId === 'dingfeng_jie_fenxun' || hand.length >= 2)) {
        const fenxunTarget = enemies
            .filter(({ g }) => g.alive && distanceTo(state, active, g) > 1)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g)
                || a.index - b.index)[0]
        if (fenxunTarget) {
            const fenxunCost = fenxunId === 'dingfeng_jie_fenxun'
                ? []
                : [[...hand].sort((a, b) => keepValue(a) - keepValue(b))[0].id]
            offer('skill:fenxun', 44, ['control'],
                () => useSkill(fenxunId, [fenxunTarget.index], fenxunCost), skillAction(fenxunId, [fenxunTarget.index], fenxunCost))
        }
    }
    // 黩武（诸葛恪 / 界诸葛恪）：按目标体力付牌换 1 点伤害，只在能斩杀或目标极残时划算
    const duwuSkillId = knowsSkill(active, 'zhugeke_jie_duwu') ? 'zhugeke_jie_duwu' : 'zhugeke_duwu'
    if (knowsSkill(active, duwuSkillId) && !skillBlockedReason(active, duwuSkillId, {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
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
                () => useSkill(duwuSkillId, [duwuTarget.index], duwuCards),
                undefined, skillAction(duwuSkillId, [duwuTarget.index], duwuCards), false)
        }
    }
    // 献州（蔡夫人限定技）：把装备区牌交给一名队友，由该队友选择回血 X 或对其攻击范围内至多 X 人各造成 1 点伤害。
    // 攻略：优先交给攻击范围大、自保能力强的己方核心；伤害能否补刀以受牌队友的攻击范围为准，不是蔡夫人的；
    // 装备只有 1 件且不能补刀时收益有限，尽量攒到 2 件以上再开。
    if (knowsSkill(active, 'caifuren_xianzhou') && !limitedUsed('caifuren_xianzhou')
        && equippedCards(active).length > 0) {
        const xzCards = equippedCards(active)
        const xzWound = active.maxHp - active.hp
        const xianzhouAlly = [...giftAllies]
            .filter(({ g }) => g.alive)
            .map(({ g, index }) => {
                const reach = enemies.filter(({ g: foe }) =>
                    foe.alive && getAttackRange(g, foe, state.generals).inRange).length
                const lethalReach = enemies.filter(({ g: foe }) =>
                    foe.alive && foe.hp <= 1 && getAttackRange(g, foe, state.generals).inRange).length
                const defenses = g.hand.filter((c) =>
                    c.name === BasicCardName.DODGE || c.name === BasicCardName.PEACH).length
                const sustain = (g.hp / Math.max(1, g.maxHp)) * 6 + defenses * 2 + (aiWeaponCard(state, g) ? 2 : 0)
                return { g, index, score: lethalReach * 12 + reach * 5 + sustain }
            })
            .sort((a, b) => b.score - a.score || a.index - b.index)[0]
        if (xianzhouAlly) {
            const xzLethal = enemies.some(({ g: foe }) =>
                foe.alive && foe.hp <= 1 && getAttackRange(xianzhouAlly.g, foe, state.generals).inRange)
            // 每名目标只受 1 点伤害，不能把 X 件装备当成对单个敌人造成 X 点伤害
            if ((xzCards.length >= 2 && (xzWound > 0 || xzLethal)) || xzLethal) {
                offer('skill:xianzhou', 42, ['value'],
                    () => useSkill('caifuren_xianzhou', [xianzhouAlly.index]),
                    skillAction('caifuren_xianzhou', [xianzhouAlly.index]))
            }
        }
    }
    // 长袖（SP孙鲁班限定技）：固定所有角色当前的X；存活越少，党伐的X越容易凑满，优先早开
    if (knowsSkill(active, 'sunluban_sp_changxiu') && !limitedUsed('sunluban_sp_changxiu')) {
        const changxiuAlive = state.generals.filter((g) => g.alive).length
        if (changxiuAlive <= 6) {
            offer('skill:changxiu', changxiuAlive <= 4 ? 40 : 24, ['control'],
                () => useSkill('sunluban_sp_changxiu'), skillAction('sunluban_sp_changxiu'))
        }
    }
    // 急袭（邓艾）：用“田”当顺手牵羊，优先顺有装备/判定区牌的敌人
    if (knowsSkill(active, 'dengai_jixi') && (active.generalPile?.length ?? 0) > 0) {
        const jixiTarget = enemies
            .filter(({ g }) => g.alive && distanceTo(state, active, g) <= 1 &&
                (g.hand.length > 0 || equippedCards(g).length > 0)
                // 急袭视为【顺手牵羊】：贾诩的帷幕会让引擎直接拒绝整个技能
                && !(knowsSkill(g, 'jiaxu_weimu') || knowsSkill(g, 'jiaxu_jie_weimu') || knowsSkill(g, 'jiaxu_sp_weimu')))
            .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
        if (jixiTarget) {
            offer('skill:jixi', 56, ['control'], () => useSkill('dengai_jixi', [jixiTarget.index]), skillAction('dengai_jixi', [jixiTarget.index]))
        }
    }
    // 妙弦②（阮瑀）：手里只剩最后一张黑色牌时，把它当【无中生有】用（选锦囊的面板固定选无中）
    if (knowsSkill(active, 'ruanyu_miaoxian') && !onceUsed('ruanyu_miaoxian')) {
        const mxBlack = hand.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        if (mxBlack.length === 1) {
            offer('skill:miaoxian', 46, ['value'],
                () => useSkill('ruanyu_miaoxian', [], [mxBlack[0].id]))
        }
    }

    // 才鉴（辛宪英）：猜中即拿双方扣置牌并摸两张（简化实现下必中），优先挑手牌多的敌人。
    if (knowsSkill(active, 'xinxianying_caijian') && !onceUsed('xinxianying_caijian') && hand.length > 0) {
        const cjTarget = enemies
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        if (cjTarget) {
            offer('skill:caijian', 62 + Math.min(4, cjTarget.g.hand.length), ['value', 'control'],
                () => useSkill('xinxianying_caijian', [cjTarget.index]),
                skillAction('xinxianying_caijian', [cjTarget.index]))
        }
    }
    // 诫节（辛宪英）：对高伤害威胁的敌人绑定“造成伤害后弃两张”，对残血/缺牌队友绑定“受伤后摸两张”。
    if (knowsSkill(active, 'xinxianying_jieji') && !onceUsed('xinxianying_jieji')) {
        const jjThreat = (g: GeneralInstance): number =>
            g.hand.filter((c) => isSlashCard(c) || c.name === TrickCardName.DUEL
                || c.name === TrickCardName.FIRE_ATTACK || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS).length * 10
            + (aiWeaponCard(state, g) ? 5 : 0)
        const jjNeed = (g: GeneralInstance): number =>
            (g.maxHp - g.hp) * 8 + (g.hp <= 2 ? 14 : 0) + (g.hand.length <= 2 ? 3 : 0)
        const jjEnemy = enemies
            .filter(({ g }) => g.alive && jjThreat(g) > 0)
            .map(({ index, g }) => ({ index, g, score: jjThreat(g) }))
            .sort((a, b) => b.score - a.score || a.g.hp - b.g.hp || a.index - b.index)[0]
        const jjAlly = allies
            .filter(({ g }) => g.alive)
            .map(({ index, g }) => ({ index, g, score: jjNeed(g) }))
            .sort((a, b) => b.score - a.score || a.g.hp - b.g.hp || a.index - b.index)[0]
        if (jjEnemy && jjEnemy.score >= (jjAlly?.score ?? 0) && jjEnemy.score >= 10) {
            offer('skill:jieji:deal', 42 + jjEnemy.score, ['control'],
                () => useSkill('xinxianying_jieji', [jjEnemy.index]),
                skillAction('xinxianying_jieji', [jjEnemy.index]))
        } else if (jjAlly && jjAlly.score >= 14) {
            offer('skill:jieji:take', 40 + jjAlly.score, ['defense'],
                () => useSkill('xinxianying_jieji', [jjAlly.index]),
                skillAction('xinxianying_jieji', [jjAlly.index]))
        }
    }

    offerExtendedSkillCandidates({
        state, playerId, active, allies, allyDeficit, allyHealed, enemies, enemyDeficit, enemyHealed, enemyLeavesKillLine, focusBias, giftReceiver, hand, knownRich, limitedUsed, offer, onceUsed, otherAllies, plans, self, strategy, useNeedGift, useSkill,
    })

    // 装备按收益窗口穿：防御装在集火窗口前，武器只在扩到新目标或进入爆发时提前。
    // 顶替规则：新装备比旧装备高 20 分以上才换，不因为“新装备更好”就换。
    const equipCards = hand.filter((c) => c.category === CardCategory.EQUIPMENT && c.equipSlot)
    const needFire = hand.some((c) => c.name === BasicCardName.FIRE_SLASH || c.name === TrickCardName.FIRE_ATTACK)
    const enemyFire = state.discard.some((c) =>
        c.name === BasicCardName.FIRE_SLASH || c.name === TrickCardName.FIRE_ATTACK)
    const aoeHeavy = enemies.filter(({ g }) => g.hand.length >= 3).length >= 2
    const equipCtx = (card: Card) => {
        const slot = card.equipSlot!
        const equipped = { ...active, equip: { ...active.equip, [slot]: card } } as typeof active
        // 距离函数按对象在阵容数组里的位置取座位：模拟装备后的自己必须替换进数组，
        // 否则 indexOf 找不到返回 999，reachGain 恒为假（武器/–1 马的扩距加分永远拿不到）。
        const withEquipped = state.generals.map((g) => (g === active ? equipped : g))
        return {
            active,
            tempo,
            slashes: slashesInHand.length,
            reachGain: enemies.some(({ g }) => {
                const before = getAttackRange(active, g, state.generals).inRange
                const after = getAttackRange(equipped, g, withEquipped).inRange
                return !before && after
            }),
            burst: killWindow || wantsChainFirst,
            enemyFire,
            aoeHeavy,
            needFire,
            targetArmor: enemies.some(({ g }) => !!aiArmorCard(state, g)),
            targetHorse: enemies.some(({ g }) => aiHasHorse(state, g, 'plus') || aiHasHorse(state, g, 'minus')),
            targetBare: enemies.some(({ g }) => g.hand.length === 0),
            targetOppositeGender: enemies.some(({ g }) =>
                getGeneralById(g.generalId)?.gender !== getGeneralById(active.generalId)?.gender),
        }
    }
    // 当前 lethalLine 只看已装备的武器，看不见「先装武器、再出杀」的两步斩杀。
    // 仅在已有即时斩杀时不介入；否则逐目标验证装备后确实新增一条杀斩杀路径，
    // 给这条武器候选与即时斩杀相同的优先级，而不是整体抬高武器分。
    const slashQuotaLeft = () => Math.max(0, slashQuota(state, active) - state.attackUsedThisTurn)
    const crossbowExtraSlashes = (card: Card): number => {
        if (card.name !== EquipmentCardName.CROSSBOW) return 0
        // 自己已装连弩，或同裳伙伴的连弩已生效时，再装一张不会多出杀次数
        if (aiHasWeapon(state, active, EquipmentCardName.CROSSBOW)) return 0
        if (slashesInHand.length === 0) return 0
        return Math.max(0, slashesInHand.length - slashQuotaLeft())
    }
    const weaponUnlocksLethal = (card: Card): boolean => {
        if (card.equipSlot !== EquipSlot.WEAPON || killWindow || slashesInHand.length === 0) return false
        const equipped = {
            ...active,
            equip: { ...active.equip, weapon: card },
        } as typeof active
        const simulated: GameState = {
            ...state,
            generals: state.generals.map((general) => general === active ? equipped : general),
        }
        // 诸葛连弩：杀配额已用完（或手里杀多于配额）时，装弩能立刻多出可用杀；
        // 既可能直接构成多刀斩杀，也可能只是多一次压血。旧逻辑只看「扩距离」，
        // 导致已出过杀后宁可先过牌/偷牌，把本回合的连弩斩杀/压血拖没。
        if (card.name === EquipmentCardName.CROSSBOW && crossbowExtraSlashes(card) > 0) {
            return enemies.some(({ index, g }) => {
                if (index === avoidKillIndex || !g.alive) return false
                if (!getAttackRange(equipped, g, simulated.generals).inRange) return false
                let totalDamage = 0
                for (const slash of slashesInHand) {
                    if (!canUseSlashOn(slash, g)) continue
                    totalDamage += slashDamageAgainst(simulated, equipped, g, slash)
                }
                return totalDamage >= g.hp
            })
        }
        if (!canAttack) return false
        return enemies.some(({ index, g }) => {
            if (index === avoidKillIndex) return false
            if (getAttackRange(active, g, state.generals).inRange) return false
            // 距离函数按对象在阵容中的位置取座位，必须使用模拟后的数组。
            if (!getAttackRange(equipped, g, simulated.generals).inRange) return false
            return lethalLine(simulated, playerId, index, { wineReady, canSlash: true }).sources.includes('杀')
        })
    }
    const canUseSlashOn = (slash: Card, target: GeneralView): boolean => {
        const armor = aiArmorName(state, target)
        if (armor === EquipmentCardName.NIOH_SHIELD && isBlackCard(slash)) return false
        if (armor === EquipmentCardName.VINE && slashNature(slash) === 'normal') return false
        return true
    }
    // 武器把攻击范围扩到新的敌人后，若手里的【杀】本来就能多指定目标（战神③、方天画戟等），
    // 先装武器再出杀能多打一刀；只按 reachGain +20 算会输给先出的单目标【杀】。
    const EQUIP_EXTRA_SLASH_TARGET_BOOST = 40
    const equipUnlocksExtraSlashTarget = (card: Card): boolean => {
        if (card.equipSlot !== EquipSlot.WEAPON || !canAttack || slashesInHand.length === 0) return false
        const equipped = {
            ...active,
            hand: active.hand.filter((c) => c.id !== card.id),
            equip: { ...active.equip, weapon: card },
        } as typeof active
        const simulated: GameState = {
            ...state,
            generals: state.generals.map((general) => general === active ? equipped : general),
        }
        const reachable = (g: GeneralView, generals: typeof state.generals) => enemies
            .filter(({ index, g: foe }) => foe.alive && index !== avoidKillIndex
                && getAttackRange(g, foe, generals).inRange).length
        const beforeCount = reachable(active, state.generals)
        const afterCount = reachable(equipped, simulated.generals)
        if (afterCount <= beforeCount) return false
        const bestTargetValue = (g: GeneralView, generals: typeof state.generals) => {
            const inRange = enemies.filter(({ index, g: foe }) => foe.alive && index !== avoidKillIndex
                && getAttackRange(g, foe, generals).inRange).map(({ g: foe }) => foe)
            if (inRange.length === 0) return -Infinity
            return Math.max(...inRange.flatMap((foe) =>
                slashesInHand.map((slash) => slashTargetValue(state, foe, slash,
                    slashDamageAgainst(state, g, foe, slash),
                    (g === active ? aiWeaponName(state, active) : g.equip.weapon?.name) === EquipmentCardName.QINGGANG_SWORD))))
        }
        const beforeBest = bestTargetValue(active, state.generals)
        const afterBest = bestTargetValue(equipped, simulated.generals)
        // 空武器位、原来够不到（或只能摸到几乎不值得杀）的目标，装完能稳定杀到高价值目标才先装；
        // 已有武器时不换装抢节奏，留给出杀/锦囊。
        if (!aiWeaponCard(state, active) && beforeBest < 15 && afterBest >= 30) return true
        return slashesInHand.some((slash) => {
            const capBefore = slashMaxTargets(state, active, slash)
            const capAfter = slashMaxTargets(simulated, equipped, slash)
            if (capAfter < 2) return false
            return Math.min(capAfter, afterCount) > Math.min(capBefore, beforeCount)
        })
    }
    // 考题32：手里只剩一张【杀】时，先装备【诸葛连弩】作为“后面还有酒杀/连杀”的信号，
    // 诱使可能握着【闪】的目标留住闪硬吃这一刀。至少还要留两张其它手牌，信号才可信。
    const CROSSBOW_SIGNAL_BOOST = 50
        const crossbowSignal = (card: Card): boolean =>
        card.name === EquipmentCardName.CROSSBOW
        && !active.equip.weapon
        && !aiHasWeapon(state, active, EquipmentCardName.CROSSBOW)
        && slashesInHand.length === 1
        && canAttack
        && hand.length >= 4
        && slashFoes.some(({ index, g }) => g.hand.length > 0
            && handDodgeChance(state, playerId, index) >= 0.1)
    for (const card of equipCards) {
        const slot = card.equipSlot!
        const crossbowExtra = crossbowExtraSlashes(card)
        const crossbowReach = crossbowExtra > 0 && (() => {
            const equipped = { ...active, equip: { ...active.equip, weapon: card } } as typeof active
            const generals = state.generals.map((g) => (g === active ? equipped : g))
            return enemies.some(({ index, g }) => {
                if (index === avoidKillIndex || !g.alive) return false
                return getAttackRange(equipped, g, generals).inRange
            })
        })()
        // 非斩杀场景只在杀配额已经用完时补分：配额还在时先按既有排序（诱闪、酒杀、过牌），
        // 不能因为手里多一张杀就抢在诱敌之前装弩（考题31）。
        const crossbowBonus = crossbowReach && slashQuotaLeft() === 0
            ? 45 + Math.min(2, crossbowExtra - 1) * 15
            : 0
        const score = equipmentScore(card, equipCtx(card))
            + (weaponUnlocksLethal(card) ? KILL_WINDOW_BOOST : crossbowBonus)
            + (crossbowSignal(card) ? CROSSBOW_SIGNAL_BOOST : 0)
            + (equipUnlocksExtraSlashTarget(card) ? EQUIP_EXTRA_SLASH_TARGET_BOOST : 0)
        const current = active.equip[slot]
        // 换装至少要有 20 分以上的提升才值得占一次出牌；恰好 20 分（例如连弩换长手武器只多
        // reachGain +20）也要换，否则会被旧武器永久卡住。原先的 `<= 20` 把等号一起挡掉了。
        if (current && score - equipmentScore(current, equipCtx(current)) < 20) continue
        // 张飞有咆哮不靠武器补攻击次数：武器不扩距离、不解锁斩杀、也不是连弩时先留在手里，
        // 避免装上后被拆或被借刀杀人利用。其他武将照常穿。
        const zhangfeiHoldWeapon = slot === EquipSlot.WEAPON && !current
            && knowsSkill(active, 'zhangfei_paoxiao')
            && !equipCtx(card).reachGain
            && !weaponUnlocksLethal(card)
            && card.name !== EquipmentCardName.CROSSBOW
            && !killWindow
        if (zhangfeiHoldWeapon) continue
        // 蒺藜（沙摩柯）：当前攻击范围 R 的触发点还没走到时，先出冗余牌再升级武器；
        // 提前把高范围武器顶上去会让本回合“第 R 张牌”失去 R 张摸牌（只剩新范围的触发点）。
        const jiliHoldWeapon = slot === EquipSlot.WEAPON
            && knowsSkill(active, 'shamoke_jili')
            && (active.cardsUsedTurnCount ?? 0) < Math.max(1, Number(aiWeaponCard(state, active)?.attackRange ?? 1))
            && hand.some((c) => c.id !== card.id
                && !(c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.WEAPON)
                && cardUseInfo(state, playerId, c.id).usable)
        if (jiliHoldWeapon) continue
        const plans: PlanKind[] = slot === EquipSlot.WEAPON ? ['burst'] : ['defense']
        const key = slot === EquipSlot.WEAPON ? 'equip_weapon'
            : slot === EquipSlot.ARMOR ? 'equip_armor'
                : slot === EquipSlot.PLUS_HORSE ? 'equip_plus_horse'
                    : slot === EquipSlot.MINUS_HORSE ? 'equip_minus_horse' : 'equip_treasure'
        // act 是给离线重放用的可执行形态：run 是闭包，出局即失，决策 A/B 只能靠它
        offer(key, score, plans, () => use(card, []), undefined,
            { kind: 'card', cardId: card.id, targetIndices: [] })
    }

    // 破坏手牌：目标是集火对象且手里还有牌时，先用杀逼闪/掉血，再跟拆/顺收掉剩下的关键牌。
    // 拆/顺仍保留给非集火目标，避免为了“先杀”把控制打偏。
    const hasHandDisrupt = hand.some((c) => c.name === TrickCardName.DISMANTLE || c.name === TrickCardName.STEAL)
    const wanshaTurn = knowsSkill(active, 'jiaxu_wansha') || knowsSkill(active, 'jiaxu_sp_wansha')
    // 信念层显式输入（`belief_peach_guard`，默认关）：
    // 斩杀线 lethalOf 只算伤害、不算【桃】救；而对方手里「可能有桃」不是明牌，是公开信息下的后验
    // （`saveChance` 按同一未知牌池做无放回联合估计）。若本回合能打死某人、对方阵营救回概率
    // 又过了门槛，就先用拆/顺去赌掉那颗桃（拆/顺打背面手牌，中不中看运气），再动手打伤害；
    // 否则直接打伤害会被桃救回。最可能的桃持有者由 `likelyPeachHolders` 按后验排队。
    const peachRescue = experimentOn(aiFaction, 'belief_peach_guard') && !wanshaTurn && hasHandDisrupt
        ? enemies
            .filter(({ g }) => g.alive)
            .map((foe) => ({ foe, chance: saveChance(state, playerId, foe.index, guessByIndex) }))
            .find(({ foe, chance }) => lethalOf(foe.index).lethal && chance >= PEACH_GUARD_SAVE_CHANCE)
        : undefined
    // 触发（后验过门槛且本回合可斩杀）才记一次命中：开关补丁的「命中」= 真的改了这一手，
    // 而不是只读过 experimentOn。
    if (peachRescue) noteExperiment('belief_peach_guard')
    /** 若触发先拆桃：最可能握桃的敌人（含明牌=1），拆/顺优先去找他 */
    const peachRescueHolder = peachRescue ? likelyPeachHolders(state, playerId, guessByIndex)[0] : undefined
    // 触发先拆桃时不再给【杀】“先杀逼闪”的加分：那一手的前提是没人能用桃把伤害救回来。
    const disruptFoe = hasHandDisrupt && strategy.focusIndex >= 0 && !peachRescue
        ? enemies.find(({ index, g }) => index === strategy.focusIndex
            && (g.hand.length >= (wanshaTurn ? 1 : 2) || !!g.equip.armor || !!g.equip.plus_horse))
        : undefined
    // 没有完杀时，集火目标濒死可以被队友的桃救回来；明牌看到队友握桃就先去拆那个队友。
    const peachGuardFoe = !wanshaTurn && strategy.focusIndex >= 0
        ? enemies.find(({ index, g }) => index !== strategy.focusIndex && g.alive && g.hand.length > 0
            && (guessByIndex.get(index)?.known.some(isPeachCard) ?? false))
        : undefined

    // 层 1：即时的拆顺手跟在延时控制之后——拆桥不受距离限制，通常先打
    // 保护主帅：主帅残血（≤2）时，能打到主帅的敌方武器（尤其诸葛连弩）比拆手牌/防具更紧急，
    // 拆掉它直接消除下一回合的连续杀威胁（题 8）。
    const commanderSeat = allies.find(({ g }) => isLordRole(g.seatRole))
    const commanderWeaponThreat = (g: GeneralView): number => {
        if (!commanderSeat || commanderSeat.g.hp > 2 || !g.equip.weapon) return 0
        if (!getAttackRange(g, commanderSeat.g, state.generals).inRange) return 0
        return g.equip.weapon.name === EquipmentCardName.CROSSBOW ? 2 : 1
    }
    // 拆牌收益：先拆最影响后续集火的那张（+1 马 > 防具 > 判定区 > 手牌）
    const dismantleGain = (target: GeneralView, index: number): number => {
        let gain = 0
        const threat = commanderWeaponThreat(target)
        if (threat > 0) gain += threat === 2 ? 24 : 12
        if (target.equip.plus_horse) gain += index === strategy.focusIndex ? 10 : 6
        if (target.equip.armor) gain += 6
        if (target.judgeZone.some(isDelayedTrickInJudgeZone)) gain += 8
        gain += Math.min(4, Math.max(0, 3 - target.hand.length))
        return gain
    }
    const dismantles = hand.filter((c) => c.name === TrickCardName.DISMANTLE)
    if (dismantles.length > 0) {
        const legalDismantleFor = (g: GeneralView): Card | undefined =>
            dismantles.find((c) => !blockedByWeimu(g, c)
                && !zhichiImmuneNow(state, state.generals.indexOf(g)))
        const allyTrouble = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .find(({ g }) => g.judgeZone.some(isDelayedTrickInJudgeZone) && !!legalDismantleFor(g))
        if (allyTrouble) {
            const allyCard = legalDismantleFor(allyTrouble.g)!
            offer('dismantle_ally', BASE_SCORE.dismantle + 30, ['control'],
                () => use(allyCard, [allyTrouble.index]),
                { kind: 'card', cardId: allyCard.id, targetIndices: [allyTrouble.index] })
        }
        // 不选只剩判定区牌的敌人：拆掉敌方判定区的乐/兵粮等于帮了对手
        const dismantleTargets = enemies
            .filter(({ g }) => hasCard(g) && !!legalDismantleFor(g))
            .sort((a, b) => dismantleTargetScore(state, self, b.index) - dismantleTargetScore(state, self, a.index) ||
                commanderWeaponThreat(b.g) - commanderWeaponThreat(a.g) ||
                (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index)) ||
                a.index - b.index)
        const threatPick = dismantleTargets.find(({ g }) => commanderWeaponThreat(g) > 0)
        const wanshaFocusPick = wanshaTurn && disruptFoe
            ? dismantleTargets.find(({ index }) => index === disruptFoe.index)
            : undefined
        const peachGuardPick = peachGuardFoe
            ? dismantleTargets.find(({ index }) => index === peachGuardFoe.index)
            : undefined
        // 信念层：敌营「可能有桃」时，拆/顺去找最可能握桃的那个人（含目标本人与他的队友）
        const beliefPeachPick = peachRescueHolder
            ? dismantleTargets.find(({ index }) => index === peachRescueHolder.index)
            : undefined
        const dismantlePick = wanshaFocusPick ?? beliefPeachPick ?? threatPick ?? peachGuardPick
            ?? (disruptFoe
                ? dismantleTargets.find(({ index }) => index === disruptFoe.index)
                : undefined) ?? dismantleTargets[0]
        if (dismantlePick) {
            const dismantle = legalDismantleFor(dismantlePick.g)!
            const peachGuardBonus = peachRescue && peachRescueHolder
                && dismantlePick.index === peachRescueHolder.index
                ? Math.round(PEACH_GUARD_BONUS * peachRescue.chance)
                : 0
            const value = estimateAction({
                preset: BASE_SCORE.dismantle,
                gain: dismantleGain(dismantlePick.g, dismantlePick.index),
                risk: disruptFoe && dismantlePick.index === disruptFoe.index ? 10 : 0,
                strategic: (hand.some((c) => c.name === TrickCardName.STEAL) ? 8 : 0) +
                    (slashesInHand.length > 0 ? 6 : 0) +
                    peachGuardBonus +
                    terms(dismantlePick.g, { defense: dodgeRisk(dismantlePick.g) * 0.4 }),
            })
            offer('dismantle', value.immediate, ['control'],
                () => use(dismantle, [dismantlePick.index]), value,
                { kind: 'card', cardId: dismantle.id, targetIndices: [dismantlePick.index] })
        }
    }
    const steals = hand.filter((c) => c.name === TrickCardName.STEAL)
    if (steals.length > 0) {
        const legalStealFor = (g: GeneralView): Card | undefined =>
            steals.find((c) => !blockedByWeimu(g, c)
                && !zhichiImmuneNow(state, state.generals.indexOf(g)))
        const stealTargets = enemies
            .filter(({ g }) => hasCard(g) && !!legalStealFor(g) &&
                (knowsSkill(active, 'huangyueying_qicai') || distanceTo(state, active, g) <= 1))
            .sort((a, b) => (cardRiches(b.g) + knownRich(b.index)) - (cardRiches(a.g) + knownRich(a.index)) ||
                a.index - b.index)
        const stealPeachPick = peachGuardFoe
            ? stealTargets.find(({ index }) => index === peachGuardFoe.index)
            : undefined
        // 信念层：同拆桥——最可能握桃的敌人（顺手要够得着才在 stealTargets 里）
        const stealBeliefPeachPick = peachRescueHolder
            ? stealTargets.find(({ index }) => index === peachRescueHolder.index)
            : undefined
        const stealPick = (wanshaTurn && disruptFoe
            ? stealTargets.find(({ index }) => index === disruptFoe.index)
            : undefined) ?? stealBeliefPeachPick ?? stealPeachPick
            ?? (disruptFoe
                ? stealTargets.find(({ index }) => index === disruptFoe.index)
                : undefined) ?? stealTargets[0]
        if (stealPick) {
            const steal = legalStealFor(stealPick.g)!
            // 收益：偷到一张的平均价值；明牌多、手牌少的目标更容易偷到关键牌
            const averageValue = cardRiches(stealPick.g) / Math.max(1, stealPick.g.hand.length)
            const stolenSlot = stealSlotOf(state, playerId, stealPick.g)
            // 手里同时有【过河拆桥】且顺手够得着目标装备时，先顺装备再拆手牌：
            // 拆掉只是销毁，顺手能把防具/坐骑拿过来归己方（例：先顺 C 的【八卦阵】再拆手牌）。
            // 目标没有可偷装备时保持默认的拆先于顺：敌人手握【无懈可击】时先拆有几率拆掉无懈后顺走余牌；
            // 先顺会被无懈再拆，敌人同样空手但我方少拿一张。
            const stealEquipBonus = stolenSlot && dismantles.length > 0
                ? (stolenSlot === EquipSlot.ARMOR ? 12 : 6)
                : 0
            const peachGuardBonus = peachRescue && peachRescueHolder
                && stealPick.index === peachRescueHolder.index
                ? Math.round(PEACH_GUARD_BONUS * peachRescue.chance)
                : 0
            const value = estimateAction({
                preset: BASE_SCORE.steal,
                gain: Math.min(14, 4 + Math.round(averageValue)),
                risk: disruptFoe && stealPick.index === disruptFoe.index ? 10 : 0,
                strategic: (slashesInHand.length > 0 ? 6 : 0) +
                    stealEquipBonus +
                    peachGuardBonus +
                    terms(stealPick.g, { defense: dodgeRisk(stealPick.g) * 0.4 }),
            })
            offer('steal', value.immediate, ['control'], () => use(steal, [stealPick.index]), value,
                { kind: 'card', cardId: steal.id, targetIndices: [stealPick.index] })
        }
        // 顺队友通常只用来替他拆判定区的乐/兵粮；关键群体锦囊的例外见下
        const allyTrouble = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => knowsSkill(active, 'huangyueying_qicai') || distanceTo(state, active, g) <= 1)
            .find(({ g }) => !!legalStealFor(g) &&
                g.judgeZone.some(isDelayedTrickInJudgeZone))
        if (allyTrouble) {
            const allyCard = legalStealFor(allyTrouble.g)!
            offer('steal_ally', BASE_SCORE.steal + 30, ['control'], () => use(allyCard, [allyTrouble.index]),
                undefined, { kind: 'card', cardId: allyCard.id, targetIndices: [allyTrouble.index] })
        } else {
            // 例外：队友手里的群体锦囊由更健康的己方角色来放，可以少让残血队友再挨一下
            const transfer = otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => knowsSkill(active, 'huangyueying_qicai') || distanceTo(state, active, g) <= 1)
                .map(({ index, g }) => {
                    const steal = legalStealFor(g)
                    if (!steal) return undefined
                    const pick = pickAllyStealCard(state, playerId, self, index)
                    return pick ? { index, steal, ...pick } : undefined
                })
                .filter((x): x is NonNullable<typeof x> => !!x)
                .sort((a, b) => b.gain - a.gain || a.index - b.index)[0]
            if (transfer) {
                const value = estimateAction({
                    preset: BASE_SCORE.steal,
                    gain: Math.min(14, Math.max(4, Math.round(transfer.gain / 2))),
                    risk: 0,
                    strategic: 0,
                })
                offer('steal_ally', value.immediate, ['control'],
                    () => use(transfer.steal, [transfer.index]), value,
                    { kind: 'card', cardId: transfer.steal.id, targetIndices: [transfer.index] })
            }
        }
    }

    // 神君（族荀淑）：已改为任意阶段结束时询问，不再作为出牌阶段主动技报价。
    // 反侧（昌豨）：本阶段限一次。只报算下来确定为正收益的两种用法——
    // 体力满且队友带伤时换【桃园结义】；手牌堆到上限时换【出其不意】打 1 点伤害。
    // 报价与 ai-skill-option 的评分必须同一口径，否则「报价 → 选项放弃」会把回合卡死。
    if (knowsSkill(active, 'changxi_fance') && active.fancePhase !== currentPhaseKey(state)) {
        const zrWounded = alliesButSelf.filter(({ g }) => g.hp < g.maxHp).length
            + (active.hp < active.maxHp ? 1 : 0)
        if (fanceQuoteScore(active, zrWounded, enemies.map(({ g }) => g),
            getHandLimit(active, state.generals), fanceCandleFieldCard(state, active)) > 0) {
            offer('skill:changxi_fance', 50, ['value'],
                () => useSkill('changxi_fance'), skillAction('changxi_fance'))
        }
    }
    // 相赴（刘兰芝）：每回合四项各限一次，和一名其他异性角色调整一张手牌换一张基本牌。
    // 三类牌里【杀】【酒】【桃】才是收益，【闪】只是记录；猜得到会落到【闪】或已用项就不报，
    // 否则「换一张、只记一笔」会无限重复成死循环。每回合至多报 4 次兜底。
    const xfTurnUsed = active.xiangfuTurn === state.turnSerial ? (active.xiangfuUsed ?? []) : []
    if (knowsSkill(active, 'liulanzhi_xiangfu') && xfTurnUsed.length < 4) {
        // 相赴由【一心】复制给唯一目标后，持有者可能是男性（此时合法目标是女性），
        // 不能写死成“找其他男性”，否则报价会被引擎以「没有其他异性角色」拒绝。
        const xfMyGender = getGeneralById(active.generalId)?.gender
        const xfOpposite = [...alliesButSelf, ...enemies]
            .filter(({ g }) => g.alive && getGeneralById(g.generalId)?.gender !== xfMyGender)
        const xfWounded = active.hp < active.maxHp
        const xfUsed = xfTurnUsed
        // 与 ai-respond-targets 的选目标顺序一致：先筛掉「换到也接不上」的男性（手里已有杀时再换杀、
        // 没杀时换酒都是白换），再按兑现价值挑，多个同分时优先手牌多的。
        const xfHasSlash = slashesInHand.length > 0
        const xfPick = xfOpposite
            .map(({ g, index }) => ({ g, index, item: xiangfuItemOf(active.hand.length - g.hand.length) }))
            .filter(({ item }) => xiangfuItemWanted(item, xfWounded) && !xfUsed.includes(item)
                && xiangfuItemUsable(item, xfHasSlash, canAttack, slashFoes.length > 0, xfWounded))
            .map((c) => {
                const ally = alliesButSelf.some(({ index }) => index === c.index)
                // 相赴换来的是不耗手牌的基本牌：桃按已损体力计价（1 血时近似保命牌）；
                // 酒只有在和队友换牌（不把牌递给敌人）且手上有杀可接时才按普通酒收益再补一份“不占手牌”；
                // 其余情况维持低优先兜底，避免把稳定装备/铁索的节奏让给一次换牌。
                let score = 46
                if (c.item === 4) score = 76 + Math.min(3, active.maxHp - active.hp) * 10
                else if (c.item === 2 && ally) score = BASE_SCORE.wine + 60 + tempo.burst + 130
                else if (c.item === 1) score = BASE_SCORE.slash + 20
                return { ...c, score }
            })
            .sort((a, b) => b.score - a.score || b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (xfPick && active.hand.length > 0) {
            offer('skill:liulanzhi_xiangfu', xfPick.score, ['value'],
                () => useSkill('liulanzhi_xiangfu'), skillAction('liulanzhi_xiangfu'))
        }
    }

    // 辟奇（闪邓艾）：出牌阶段限两次，视为对一名其他角色使用【顺手牵羊】（两次目标不同）。
    // 只挑距离 1 以内、手里/装备区有牌的角色；顺到一张就是纯牌差，两次都打满最划算。
    // 候选先按拆/顺价值（牌富度 → 威胁）排序，再保留最多两个候选（与两次次数、目标互不相同对齐）。
    if (knowsSkill(active, 'dengai_shan_piqi') && !onceUsed('dengai_shan_piqi')
        && state.pendingResponseQueue.length === 0
        && (active.piqiPhaseKey !== currentPhaseKey(state) || (active.piqiCount ?? 0) < 2)) {
        const piqiFoes = enemies
            .filter(({ g, index }) => g.alive && hasCard(g)
                && !(active.piqiTargets ?? []).includes(index)
                && (getAttackRange(active, g, state.generals).distance <= 1
                    || knowsSkill(active, 'huangyueying_qicai')))
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g)
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)
                || a.index - b.index)
            .slice(0, 2)
        for (const foe of piqiFoes) {
            offer(`skill:piqi:${foe.index}`, 46, ['control'],
                () => useSkill('dengai_shan_piqi', [foe.index]),
                skillAction('dengai_shan_piqi', [foe.index]))
        }
    }

    // 尊位（闪郭照）：出牌阶段限一次，摸至队友手牌数 / 搬装备 / 回体力，三项各只能用一次。
    // 手牌明显落后时值 40，否则交给装备或体力项。
    if (knowsSkill(active, 'guozhao_shan_zunwei') && !onceUsed('guozhao_shan_zunwei')
        && state.pendingResponseQueue.length === 0
        && active.zunweiPhaseKey !== currentPhaseKey(state)) {
        const zunweiAlly = [...allies]
            .filter(({ index }) => index !== self)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (zunweiAlly && zunweiAlly.g.hand.length - hand.length >= 2) {
            offer('skill:zunwei', 40, ['value'],
                () => useSkill('guozhao_shan_zunwei', [zunweiAlly.index]),
                skillAction('guozhao_shan_zunwei', [zunweiAlly.index]))
        } else if (active.hp < active.maxHp) {
            const healthyAlly = [...allies]
                .filter(({ index, g }) => index !== self && g.hp > active.hp)
                .sort((a, b) => b.g.hp - a.g.hp)[0]
            if (healthyAlly) {
                offer('skill:zunwei:hp', 36, ['defense'],
                    () => useSkill('guozhao_shan_zunwei', [healthyAlly.index]),
                    skillAction('guozhao_shan_zunwei', [healthyAlly.index]))
            }
        }
        // 装备劣势：搬敌方装备（选项②，未被移除时）。目标分支会优先挑最值得的敌方装备角色。
        const zunweiEqCount = (g: any) => Object.values(g.equip ?? {}).filter(Boolean).length
        const zunweiEquipFoe = [...enemies]
            .filter(({ g }) => g.alive && !((active.zunweiRemoved ?? []).includes(2))
                && zunweiEqCount(g) > zunweiEqCount(active))
            .sort((a, b) => zunweiEqCount(b.g) - zunweiEqCount(a.g)
                || enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (zunweiEquipFoe) {
            offer('skill:zunwei:equip', 34, ['value'],
                () => useSkill('guozhao_shan_zunwei', [zunweiEquipFoe.index]),
                skillAction('guozhao_shan_zunwei', [zunweiEquipFoe.index]))
        }
    }

    // 移势（谋董昭）：保留每个花色各一张、弃其余并移动场上牌；未弃牌时获得同花色用牌摸牌。
    // 只在场上有可移动牌且弃牌代价可控时报价，避免把好牌白白铺掉。
    if (knowsSkill(active, 'dongzhao_mou_yishi') && hand.length > 0
        && state.pendingResponseQueue.length === 0
        && active.dongzhaoMouYishiPhaseKey !== currentPhaseKey(state)) {
        const yishiFieldFoe = [
            ...enemies,
            ...allies.filter(({ index }) => index !== self),
        ].some(({ g }) => g.alive && (
            Object.values(g.equip ?? {}).some(Boolean) || (g.judgeZone?.length ?? 0) > 0
        ))
        const yishiSuits = new Set(hand.map((c) => c.suit).filter((s) => s !== CardSuit.NONE)).size
        const yishiDiscard = Math.max(0, hand.length - Math.max(1, yishiSuits))
        if (yishiFieldFoe && (yishiDiscard === 0 || hand.length >= 4)) {
            offer('skill:yishi', yishiDiscard === 0 ? 58 : 32, ['value'],
                () => useSkill('dongzhao_mou_yishi', []),
                skillAction('dongzhao_mou_yishi', []))
        }
    }

    // 趋势（郭图）：摸一张后把一张手牌扣置于一名其他角色的武将牌上，称“趋”；
    // 其本回合使用同类型牌时结束阶段按目标数摸牌。出牌阶段限一次。
    if (knowsSkill(active, 'guotu_qushi') && hand.length > 0
        && state.pendingResponseQueue.length === 0
        && active.guotuQushiPhaseKey !== currentPhaseKey(state)) {
        const qushiTarget = [...enemies, ...allies.filter(({ index }) => index !== self)]
            .filter(({ g }) => g.alive)
            .sort((a, b) => (isEnemy(state, a.g, playerId) ? 0 : 1) - (isEnemy(state, b.g, playerId) ? 0 : 1)
                || b.g.hand.length - a.g.hand.length)[0]
        if (qushiTarget) {
            const qushiCard = [...hand].sort((a, b) => keepValue(a, active) - keepValue(b, active))[0]
            if (qushiCard) {
                offer('skill:qushi', 30, ['value'],
                    () => useSkill('guotu_qushi', [qushiTarget.index], [qushiCard.id]),
                    skillAction('guotu_qushi', [qushiTarget.index], [qushiCard.id]))
            }
        }
    }

    // 执谏（谋田丰）：摸 3-X 张并交给一名其他角色一张“谏”；本阶段首次或目标上张牌非“谏”时可再发动。
    if (knowsSkill(active, 'tianfeng_mou_zhijian')
        && state.pendingResponseQueue.length === 0
        && (active.tianfengMouZhijianPhaseKey !== currentPhaseKey(state)
            || (active.tianfengMouZhijianRepeatIdx !== undefined && active.tianfengMouZhijianRepeatIdx >= 0))) {
        const zhijianRepeat = active.tianfengMouZhijianRepeatIdx
        const zhijianCands = zhijianRepeat !== undefined && zhijianRepeat >= 0
            ? [{ index: zhijianRepeat, g: state.generals[zhijianRepeat] }]
            : [...enemies, ...allies.filter(({ index }) => index !== self)]
        const zhijianTarget = zhijianCands.filter(({ g }) => g?.alive)
            .sort((a, b) => (isEnemy(state, a.g, playerId) ? 0 : 1) - (isEnemy(state, b.g, playerId) ? 0 : 1)
                || b.g.hand.length - a.g.hand.length)[0]
        if (zhijianTarget) {
            const zhijianX = active.tianfengMouZhijianTurn === state.turnSerial
                ? (active.tianfengMouZhijianCount ?? 0) : 0
            const zhijianDraw = Math.max(0, 3 - zhijianX)
            if (zhijianDraw > 0 || hand.length > 0) {
                offer('skill:zhijian', zhijianDraw >= 2 ? 46 : 34, ['value'],
                    () => useSkill('tianfeng_mou_zhijian', [zhijianTarget.index]),
                    skillAction('tianfeng_mou_zhijian', [zhijianTarget.index]))
            }
        }
    }

    // 龙魂（神赵云）：双♥当【桃】回复值 +1，双♦当火【杀】伤害 +1。
    // 主动使用只在多付一张牌能换到额外收益时报价：濒死/受伤 ≥2 用双♥，射程内有敌人时用双♦（能击杀优先）。
    if (knowsSkill(active, 'zhaoyun_shen_longhun')) {
        const lhLost = active.maxHp - active.hp
        const lhHearts = [...hand].filter((c) => c.suit === CardSuit.HEART)
            .sort((a, b) => keepValue(a) - keepValue(b))
        if (lhLost >= 1 && lhHearts.length > 0) {
            if (lhLost >= 2 && lhHearts.length >= 2) {
                const pairIds = lhHearts.slice(0, 2).map((c) => c.id)
                offer('skill:longhun:peach', 52, ['defense', 'value'],
                    () => useSkill('zhaoyun_shen_longhun', [], pairIds),
                    skillAction('zhaoyun_shen_longhun', [], pairIds))
            } else {
                const single = lhHearts.find((c) => c.name !== BasicCardName.PEACH)
                if (single) {
                    offer('skill:longhun:peach', 38, ['defense'],
                        () => useSkill('zhaoyun_shen_longhun', [], [single.id]),
                        skillAction('zhaoyun_shen_longhun', [], [single.id]))
                }
            }
        }
        const lhDiamonds = [...hand].filter((c) => c.suit === CardSuit.DIAMOND)
            .sort((a, b) => keepValue(a) - keepValue(b))
        if (canAttack && slashFoes.length > 0 && lhDiamonds.length >= 2
            && (keepValue(lhDiamonds[1]) <= 55 || slashFoes.some(({ g }) => g.hp <= 2))) {
            const pairIds = lhDiamonds.slice(0, 2).map((c) => c.id)
            const lhTarget = slashFoes.find(({ g }) => g.hp <= 2) ?? slashFoes[0]
            const lhScore = lhTarget.g.hp <= 2 ? 90 : 64
            offer('skill:longhun:slash', lhScore, ['value', 'burst'],
                () => useSkill('zhaoyun_shen_longhun', [lhTarget.index], pairIds),
                skillAction('zhaoyun_shen_longhun', [lhTarget.index], pairIds))
        }
    }

    // 中段候选（杀/决斗收尾、群体锦囊、爬塔锦囊…）在 local-ai-play-candidates.ts
    const candResult = playCandidates({
        state, playerId, collectOnly, active,
        hand, self, use, useSkill,
        strategy, planOf, enemies, allies,
        otherAllies, hasCard, guessByIndex, onceUsed,
        offer, slashesInHand, wineCard: wineCard!, wineReady,
        inRangeFoes, canAttack, xianzhenBlocked, slashFoes,
        avoidKillIndex, lethalOf, killTarget, aggressive,
        useKillExpectimax, killExpectimaxTarget,
        tempo, peaches, dodges, danger,
        terms, dodgeRisk, focusBias, wantsChainFirst,
        chainRecastPending, cyclePending, backfire, disruptFoe,
        allyConduit, selfFireConduit,
        deferForLuanwu: luanwuDeferredCards,
    })
    if (candResult !== undefined) return candResult

    const tailResult = playTail({
        state, playerId, collectOnly, active, hand, self, useSkill, strategy, plans, enemies, allies,
        hasCard, onceUsed, objective, options, offer, inRangeFoes, canAttack, slashFoes, killWindow,
        aiFaction, aggressive, useOpponentExpectimax, opponentModel, useIsmcts, useNeedGift,
        underThreat, searchCritical, commanderKill, deck, alliesButSelf,
    })
    return tailResult === undefined ? false : tailResult
}

export type { PlayTrace, SkillTrace, RespondTrace, RespondSearch, DiscardTrace, DraftTrace } from './ai-play-trace'
export { takePlayTrace } from './ai-play-trace'



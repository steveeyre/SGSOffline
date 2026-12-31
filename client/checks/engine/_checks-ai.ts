/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, GENERALS, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending,
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed
} from '../../src/engine/game-actions'
import { hasBaguaArmor } from '../../src/engine/card-utils'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { createLocalMatch, localDeployGenerals, pickSequenceFor, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { cardUseInfo, skillUseInfo, borrowSwordPairOk } from '../../src/engine/legal-actions'
import { aiAct, aiDraft, aiRespond, decideNegateByValue, decidePickYield, discardKeepDelta, discardKeepScore, draftScore, deepEatPeach, keepValueInContext, listPlayOptions, optionKeyOfCard, predictRivalPick, publicViolations, runPlayOption, takeDiscardTrace, takeDraftTraces, takePlayTrace, takeRespondTrace, DEFAULT_SKILL_SCORE, SKILL_SCORE, skillScoreOf, clearKeepContext, enterPlayKeepContext, keepCtx } from '../../src/engine/local-ai'
import { peachExposure, peachKeepByRule, survivalWorth } from '../../src/engine/ai-peach-keep'
import { applyKeepContext, keepBaseValue, keepObjectiveDelta, kongchengFocusDelta, payCostList, zhihengPayCards, type KeepContext } from '../../src/engine/ai-keep-context'
import { positionScore, rankDeployments } from '../../src/engine/position-score'
import { determinizeUnknown, takeBeliefAudit } from '../../src/engine/ai-determinize'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { getRandomCursor } from '../../src/engine/rng'
import { buildKeepContext } from '../../src/engine/ai-keep-context'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire, suitAffinity } from '../../src/engine/ai-synergy'
import { duanliangTargetPriority, drawPhaseDrawEstimate, pickDinganFollowUpChoice, pickDinganPartner, pickDunjiTarget, pickFuningCards, pickFuningPlan, pickFushenMode, pickFushenTarget, pickJieyinPayment, pickLieshiChoice, pickLieshiTarget, pickQingjueCardIds, pickQingjueReceiver, pickQingnangPlan, pickSankuangTarget, pickYijiReceiver, pickYinghunPlan, planLieshi, rendeOpportunity, rennengEquipScore, sunceSlashColorBonus } from '../../src/engine/general-playbook'
import { bestSaveMethod, pickYijiReceiverByNeed } from '../../src/engine/ai-respond-helpers'
import { pendingCtx } from '../../src/engine/pending-context'
import { analyzeStrategy } from '../../src/engine/ai-strategy'
import { chainSplashValue, delayedSuccessChance, dodgeHoldValue, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, teamView, wineSlashFace } from '../../src/engine/ai-forecast'
import { damageAppetite, damageSeverity, damageTriggerValue, effectiveDamage } from '../../src/engine/ai-damage'
import { duplicateEquipPenalty, duplicateKeepDelta, keepBaseOf, keepTieBreak, longdanTheftDelta, skillKeepDelta, spendCostOf, useValueOf } from '../../src/engine/ai-keep'
import { handTendencyOf } from '../../src/engine/hand-tendency'
import { applyChoicePatches, experimentOn, loadPatchBank, takePatchChanges, thresholdVerdictChanged } from '../../src/engine/ai-variant'
import { extractFeatures } from '../../src/engine/ai-audit'
import { TENDENCY_RULES, ROLE_TENDENCY, roleTendencyOf, cardConcentrationWeight, cardNameLenWeight, cardSuitWeight, cardTendencyWeight, NEUTRAL_HAND_TENDENCY, TENDENCY_KEYS } from '../../src/engine/hand-tendency'
import { enemyRankScore, equipmentScore, estimateAction, negateCounterDirection, negateScore, NEGATE_THRESHOLD, presetPriority, reachableFocus, turnValueOf, viableActions } from '../../src/engine/ai-policy'
import { detectObjective, objectiveFocusIndex } from '../../src/engine/ai-objective'
import {
    enemyPlans, exportDeckTop, guessHand, handDodgeChance, importDeckTop, knownDeckTop, knownHand,
    poolView, predictEnemyTurn, rememberCards, rememberDeckTop, teamResource, groupAtLeastOne,
} from '../../src/engine/ai-memory'
import {
    activeAbility, focusMargin, healthState, identityValue, passiveAbility, tauntPresetOf, tauntScore, tauntVector,
} from '../../src/engine/ai-taunt'
import { noteDecline, noteSurplusDiscard, surplusWeightOf } from '../../src/engine/public-events'
import { buildMatch as build, card, check, finishChecks, findPending, queue } from '../harness'
import { emptyFunnelStat, emptyPhaseStats, noteDecision, noteFunnel, noteMacros, phaseOfDecision, type MacroStats } from '../../src/engine/search-stats'
import { LEAF_SCALE, VALUE_WEIGHTS, leafScore, logistic, scoreToWinProb, valueOf, winProbToScore } from '../../src/engine/ai-value'
import {
    pickMacroReps, sequentialStop, macroScore, MACRO_UNIT, MACRO_CLAMP, MACRO_SEQUENTIAL_FLOOR, type MacroRepFunnel,
    DECISION_CLASS_MS, DECISION_NODE_CAP, decisionClassOf, expectimaxBudget, ismctsBudget,
    opponentWeights, combineBranches, responseBeliefKind,
} from '../../src/engine/ai-pimc'
import { ismcts } from '../../src/engine/ai-ismcts'
import { enemyNegateChance, killEndsGame, landChance, rescueChance, responseOdds } from '../../src/engine/lethal'

console.log('[乱斗池武将]')

const tableCardCount = (s: any): number => {
    let n = s.deck.length + s.discard.length + (s.harvestPool?.length ?? 0)
    for (const g of s.generals) {
        n += g.hand.length + g.judgeZone.length
        n += Object.values(g.equip ?? {}).filter(Boolean).length
        n += g.generalPile?.length ?? 0
    }
    return n
}

console.log('[选将]')
{
    const picks = (list: string[]) => list.map((id) => getGeneralById(id)!)
    const pickState = (pool: string[], mine: string[], rival: string[]) => {
        const s = createLocalMatch(Faction.COOL, 21)
        s.phase = GamePhase.GENERAL_PICK
        s.pickState = {
            pool: picks(pool),
            pickStep: 0,
            warmPicked: picks(mine),
            coolPicked: picks(rival),
            waitingForPickYield: false,
            yieldedPick: false,
        }
        return s
    }
    const chosen = (s: any, mine: string[]) => {
        aiDraft(s, AI_PLAYER_ID)
        return s.pickState.warmPicked.filter((g: any) => !mine.includes(g.id)).map((g: any) => g.id)[0]
    }

    check('首抓按强度拿郭嘉', chosen(pickState(['guojia', 'huatuo', 'huangyueying', 'zhangfei'], [], []), []) === 'guojia')
    check('已有两输出时补辅助',
        chosen(pickState(['machao', 'sunshangxiang'], ['zhangfei', 'huanggai'], []), ['zhangfei', 'huanggai']) === 'sunshangxiang')
    check('抢对手的郭嘉搭档', chosen(pickState(['huangyueying', 'xuhuang'], [], ['guojia']), []) === 'huangyueying')

    // 让先：池里只有一个核心时先选（否则白送），两个以上时让先（1-2-2 序列让己方连拿两个）
    // 夹具改用「一强三弱」的池：被动技补齐评分后，多个中上武将的分数差被压到 CORE_GAP 内，
    // 会被算成并列核心（这本身是合理的让先），不再适合当「唯一核心」的样例。
    check('唯一核心时先选',
        decidePickYield(picks(['dengai', 'zhangliao', 'wenpin', 'sunqian'])).yield === false)
    check('两个以上核心时让先',
        decidePickYield(picks(['guojia', 'liubei', 'huatuo', 'huangyueying'])).yield === true)
    // 评分类改用标签表口径后（郭嘉 46.8，华佗/张飞/马超 25–30），池里只有郭嘉一个明显核心 → 先选；
    // 旧技能加权口径下这四人核心分 74/70/71/64 全在 CORE_GAP 内，曾判让先（把郭嘉白送对手）。
    check('表评分下单一强核心先选',
        decidePickYield(picks(['guojia', 'huatuo', 'zhangfei', 'machao'])).yield === false)
    check('让先后暖方连拿第2、3抓',
        pickSequenceFor({ pickState: { yieldedPick: true } }).slice(0, 3).join()
            === [Faction.COOL, Faction.WARM, Faction.WARM].join())

    const yieldState = (pool: string[]) => {
        const s = createLocalMatch(Faction.COOL, 23)
        s.phase = GamePhase.GENERAL_PICK
        s.pickState = {
            pool: picks(pool),
            pickStep: 0,
            warmPicked: [],
            coolPicked: [],
            waitingForPickYield: true,
            yieldedPick: false,
        }
        aiDraft(s, AI_PLAYER_ID)
        return s
    }
    const yielded = yieldState(['guojia', 'liubei', 'huatuo', 'huangyueying'])
    check('选将入口执行让先', yielded.pickState!.yieldedPick === true,
        yielded.log.map((l: any) => l.text).join(' || '))
    check('先选池不退让',
        yieldState(['dengai', 'zhangliao', 'wenpin', 'sunqian']).pickState!.yieldedPick === false)

    const deploy = createLocalMatch(Faction.COOL, 22)
    deploy.phase = GamePhase.DEPLOY
    deploy.deployState = { warmDeployed: false, coolDeployed: true }
    deploy.pickState = {
        pool: [],
        pickStep: 16,
        warmPicked: picks(['huatuo', 'lvbu_jing', 'huanggai']),
        coolPicked: [],
        waitingForPickYield: false,
        yieldedPick: false,
    }
    aiDraft(deploy, AI_PLAYER_ID)
    const bySeat = (role: SeatRole) => deploy.generals.find((g) => g.seatRole === role)?.generalId
    check('辅助坐主帅', bySeat(SeatRole.COMMANDER) === 'huatuo', deploy.generals.map((g) => `${g.generalId}/${g.seatRole}`))
    check('两名输出占前锋',
        [bySeat(SeatRole.FLANK_A), bySeat(SeatRole.FLANK_B)].sort().join() === ['huanggai', 'lvbu_jing'].sort().join())

    // 布阵里的角色先验：`deployRoleTerm` 以 ±1.5 分参与排名，只在近似并列时改主帅
    const roleDeploy = createLocalMatch(Faction.COOL, 24)
    roleDeploy.phase = GamePhase.DEPLOY
    roleDeploy.deployState = { warmDeployed: false, coolDeployed: true }
    roleDeploy.pickState = {
        pool: [],
        pickStep: 16,
        warmPicked: picks(['zhanghe_xing', 'wuxian_zu', 'zhonghui_jie']),
        coolPicked: [],
        waitingForPickYield: false,
        yieldedPick: false,
    }
    aiDraft(roleDeploy, AI_PLAYER_ID)
    const roleBySeat = (role: SeatRole) => roleDeploy.generals.find((g) => g.seatRole === role)?.generalId
    check('布阵采纳角色先验（主帅换支援位）', roleBySeat(SeatRole.COMMANDER) === 'zhonghui_jie',
        roleDeploy.generals.map((g) => `${g.generalId}/${g.seatRole}`).join(' '))
    // 同一组人只用标签位置分排名时主帅是张郃-星：证明角色先验确实进了回调，不是空挂
    const plainCtx = {
        faction: Faction.COOL, pickStep: 16,
        team: picks(['zhanghe_xing', 'wuxian_zu', 'zhonghui_jie']), rival: [] as any[],
    }
    const plainBest = rankDeployments(plainCtx.team, plainCtx, (def, position, groupCtx) =>
        positionScore(def, position, { ...groupCtx, matchupModel: 'worst' }).total)[0]
    check('角色先验只做近似并列的取舍',
        plainBest?.assignment.commander?.id === 'zhanghe_xing', String(plainBest?.assignment.commander?.id))
}

console.log('[牌序]')
{
    const actionState = (hand: any[], setup?: (s: any) => void, inspect?: (s: any) => void,
        actor: string = AI_PLAYER_ID) => {
        const s = createLocalMatch(Faction.COOL, 31)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhaoyun_jing', 'zhenji'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['caocao', 'guojia', 'huatuo'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
        }
        s.generals[2].hand = hand
        setup?.(s)
        aiAct(s, actor)
        inspect?.(s)
        return s.log.map((l) => l.text).join(' || ')
    }

    // 反间（周瑜）：好牌还在手里且能打出去时先不出反间，避免随机交出好牌资敌
    check('反间前先把能打出去的好牌用掉', (() => {
        let keys: string[] = []
        actionState([
            card('fj-good', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('fj-junk', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhouyu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('fj-good', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('fj-junk', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key === 'slash') && !keys.some((key) => key.includes('fanjian'))
    })())
    check('反间：手里只剩不能先用的牌时仍会发动', (() => {
        let keys: string[] = []
        actionState([
            card('fj2-junk', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
            card('fj2-borrow', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 8, CardCategory.TRICK),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhouyu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('fj2-junk', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
                card('fj2-borrow', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 8, CardCategory.TRICK),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('fanjian'))
    })())
    check('先摸牌再出杀', actionState([
        card('t1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]).includes('无中生有'))
    check('先拆牌再出杀', actionState([
        card('t2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ], (s) => {
        s.generals[3].hand = [card('h1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    }).includes('过河拆桥'))
    check('火杀前先铁索', actionState([
        card('t3', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('f1', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4),
    ], (s) => {
        s.generals[2].equip.weapon = card('w1', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    }).includes('铁索连环'))
    // 无属性伤害时铁索该重铸过牌：横置只会把一张牌送给对手，不报案。至于重铸与出杀的先后，
    // 两者都不消耗出杀次数，顺序不影响收益，交给统一的 plan 评分决定即可。
    {
        let keys: string[] = []
        actionState([
            card('t4', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
            card('s4', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        ], (s) => {
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        check('无属性伤害时铁索只报重铸、不横置',
            keys.includes('iron_chain_recast') && !keys.includes('iron_chain'), keys)
    }
    check('无属性伤害时铁索会重铸过牌', actionState([
        card('t5', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]).includes('重铸'))
    check('酒紧接在杀之前', actionState([
        card('w1', BasicCardName.WINE, CardSuit.DIAMOND, 9),
        card('s5', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ], (s) => {
        s.generals[3].hp = 1
    }).includes('饮【酒】'))
    // 同一个回合里既有酒又有铁索时，酒不该抢在重铸前面：酒喝完摸到的牌可能让这一刀
    // 根本不该出，先喝就是拿一张未知牌赌。做法是重铸待结算时干脆不挂酒的报价。
    {
        let keys: string[] = []
        const log = actionState([
            card('w2', BasicCardName.WINE, CardSuit.DIAMOND, 9),
            card('t9', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
            card('s9', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ], (s) => {
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        check('铁索待重铸时不报价酒',
            keys.includes('iron_chain_recast') && !keys.includes('wine') && !log.includes('饮【酒】'), { keys, log })
    }
    // 铁索的目标必须真是这回合要打的人：满血郭嘉（遗计）挨属性伤害等于替对面攒牌，
    // 连他只是把火力摊薄，正确打法先连边锋。旧排序只看 enemyTargetScore，主帅 +40 把满血郭嘉顶到第一。
    {
        const s = createLocalMatch(Faction.COOL, 32)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhaoyun_jing', 'zhenji'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['huatuo', 'guojia', 'machao'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('icd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
        s.generals[2].hand = [
            card('ic2', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
            card('ifs2', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4),
        ]
        aiAct(s, AI_PLAYER_ID)
        const chainLog = s.log.map((l: any) => l.text).find((t: string) => t.includes('【铁索连环】')) ?? ''
        const allLog = s.log.map((l: any) => l.text).join(' | ')
        check('铁索不连满血卖血主帅（郭嘉），先连边锋',
            !!chainLog && !chainLog.includes('郭嘉') && (chainLog.includes('华佗') || chainLog.includes('马超')),
            allLog)
    }
    // 例外：敌方已经能寻求击杀郭嘉（酒杀/技能进入斩杀线）时，不再回避铁索连他。
    {
        const s = createLocalMatch(Faction.COOL, 35)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhaoyun_jing', 'zhenji'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['huatuo', 'guojia', 'machao'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('ick' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
        s.generals[4].hp = 2
        s.generals[2].equip.weapon = card('ick-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        s.generals[2].hand = [
            card('ick-ic', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
            card('ick-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4),
            card('ick-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
        ]
        const opts = listPlayOptions(s, AI_PLAYER_ID)
        const chainOption = opts.find((o: any) => o.key === 'iron_chain')
        if (chainOption) runPlayOption(s, AI_PLAYER_ID, chainOption.id)
        const chainLog = s.log.map((l: any) => l.text).find((t: string) => t.includes('【铁索连环】')) ?? ''
        const allLog = s.log.map((l: any) => l.text).join(' | ')
        check('郭嘉进入可击杀局面时，敌方铁索可以连他',
            !!chainOption && chainLog.includes('郭嘉'), allLog)
    }
    // 己方视角反过来：郭嘉可以当己方属性伤害的传导跳板，顺便让他卖血触发遗计。
    {
        const s = createLocalMatch(Faction.COOL, 34)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['sunquan', 'guojia', 'huatuo'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['caocao', 'zhenji', 'xiahoudun'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('yjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
            if (g.faction === Faction.COOL) g.chained = true
        }
        s.generals[0].hand = [
            card('yj-ic', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
            card('yj-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4),
        ]
        aiAct(s, AI_PLAYER_ID)
        const chainLog = s.log.map((l: any) => l.text).find((t: string) => t.includes('【铁索连环】')) ?? ''
        const allLog = s.log.map((l: any) => l.text).join(' | ')
        check('己方会铁索绑郭嘉做属性传导跳板（顺便卖血）',
            !!chainLog && chainLog.includes('郭嘉'), { chainLog, allLog })
    }
    // 火攻的目标排序也要算“打他到底亏不亏”：郭嘉明牌花色正好齐（命中率 1.0）时，
    // 旧排序只看命中率，会把满血郭嘉排到集火目标前面；遗计给的牌比这点伤害值钱。
    {
        const s = createLocalMatch(Faction.COOL, 33)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhaoyun_jing', 'zhenji'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['huatuo', 'guojia', 'machao'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('fad' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
        for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
        // 火攻（方块）+ 黑桃/梅花/红桃闪：手牌覆盖 3/4 花色；郭嘉已知方块不在覆盖内，
        // 按“目标会展示我方配不出的花色”口径，火攻对郭嘉命中率为 0。
        s.generals[2].hand = [
            card('fa2', TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 12, CardCategory.TRICK, { trickType: 'instant' }),
            card('fs2', BasicCardName.DODGE, CardSuit.SPADE, 5),
            card('fs3', BasicCardName.DODGE, CardSuit.CLUB, 7),
            card('fs4', BasicCardName.DODGE, CardSuit.HEART, 9),
        ]
        // 郭嘉：一张已知方块手牌 → 对火攻是“必中”；
        const guojiaCard = card('fagj', BasicCardName.DODGE, CardSuit.DIAMOND, 3)
        s.generals[4].hand = [guojiaCard]
        rememberCards(s, 4, [guojiaCard], 'check')
        s.generals[3].hand = [card('fah', BasicCardName.DODGE, CardSuit.CLUB, 9)]
        s.generals[5].hand = [
            card('fam1', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('fam2', BasicCardName.DODGE, CardSuit.CLUB, 6),
            card('fam3', BasicCardName.DODGE, CardSuit.HEART, 8),
        ]
        aiAct(s, AI_PLAYER_ID)
        const fireLog = s.log.map((l: any) => l.text).find((t: string) => t.includes('【火攻】')) ?? ''
        const allLog = s.log.map((l: any) => l.text).join(' | ')
        check('火攻不优先打满血郭嘉（卖血有收益），先打普通目标',
            !!fireLog && !fireLog.includes('郭嘉'), allLog)
    }
    // 离间：代价牌只看“值不值得弃”，不能因为不是 keepValue<=70 的“废牌”就永远不发动。
    // 拆桥(≈76)/杀(≈80)/无懈 这类常规牌才是实战手牌的主体。
    {
        const s = createLocalMatch(Faction.COOL, 41)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['diaochan', 'huatuo', 'zhenji'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['caocao', 'machao', 'guojia'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('ljd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
        for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
        // 手里只有桃和闪：旧口径（keepValue<=70）没有任何“废牌”，会整回合不发动
        s.generals[0].hand = [
            card('ljt', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('ljdg', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        s.generals[3].hand = [card('lhh1', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[4].hand = [card('lhh2', BasicCardName.DODGE, CardSuit.CLUB, 5)]
        s.generals[5].hand = [card('lhh3', BasicCardName.DODGE, CardSuit.SPADE, 7)]
        for (let i = 0; i < 6 && s.phase === GamePhase.PLAYING; i++) aiAct(s, AI_PLAYER_ID)
        const lijianLog = s.log.map((l: any) => l.text).join(' | ')
        check('貂蝉有合适目标时发动离间（手牌再值钱也换）', lijianLog.includes('离间'), lijianLog)
    }
    // 华佗：青囊要弃一张牌，先【无中生有】把牌补上再弃，否则等于拿关键牌去换血。
    {
        let keys: string[] = []
        const log = actionState([
            card('t10', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
            card('s10', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        ], (s) => {
            s.generals[4].hp = s.generals[4].maxHp - 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        check('无中生有待结算时不报价青囊',
            keys.includes('draw_two') && !keys.includes('skill:qingnang') && !log.includes('青囊'), { keys, log })
    }
    check('延时锦囊先于输出（不能斩杀时）', (() => {
        const log = actionState([
            card('s6', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            card('o1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' }),
        ], (s) => {
            s.generals[3].hp = 3
        })
        return log.includes('乐不思蜀') && !log.includes('【杀】')
    })())
    check('能斩杀的目标不贴延时', (() => {
        const log = actionState([
            card('s7', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            card('o2', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' }),
        ], (s) => {
            for (const i of [3, 4, 5]) s.generals[i].hp = 1
            s.generals[2].equip.weapon = card('w9', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        })
        return log.includes('【杀】') && !log.includes('乐不思蜀')
    })())
    check('未开牌堆优化时朱雀扇普通杀不能穿藤甲', (() => {
        let used = false
        const log = actionState([
            card('s-vine', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ], (s) => {
            s.weaponEnhance = false
            s.generals[2].equip.weapon = card('w-fan', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 4,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
            for (const i of [3, 4, 5]) {
                s.generals[i].equip.armor = card('a-vine' + i, EquipmentCardName.VINE, CardSuit.SPADE, 2,
                    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            }
        }, (s) => {
            used = !s.generals[2].hand.some((c: any) => c.id === 's-vine')
        })
        return !used && !log.includes('使用【杀】')
    })())
    const multiSlashTest = (() => {
        let remaining: string[] = []
        const log = actionState([
            card('s-plain-first', BasicCardName.ATTACK, CardSuit.SPADE, 8),
            card('s-fire-second', BasicCardName.FIRE_SLASH, CardSuit.HEART, 8),
        ], (s) => {
            for (const i of [3, 4, 5]) {
                s.generals[i].equip.armor = card('a-vine2-' + i, EquipmentCardName.VINE, CardSuit.SPADE, 2,
                    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            }
        }, (s) => {
            remaining = s.generals[2].hand.map((c: any) => c.id)
        })
        return { ok: log.includes('火杀') && remaining.includes('s-plain-first')
            && !remaining.includes('s-fire-second'), detail: `log=${log} remaining=${remaining.join(',')}` }
    })()
    check('第一张杀全被藤甲挡时自动改用第二张火杀', multiSlashTest.ok, multiSlashTest.detail)
    const qinggangNiohTest = (() => {
        let remaining: string[] = []
        const log = actionState([
            card('s-black-qg', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        ], (s) => {
            s.generals[2].equip.weapon = card('w-qg', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
            for (const i of [3, 4, 5]) {
                s.generals[i].equip.armor = card('a-nioh-qg-' + i, EquipmentCardName.NIOH_SHIELD,
                    CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            }
        }, (s) => {
            remaining = s.generals[2].hand.map((c: any) => c.id)
        })
        return { ok: log.includes('【杀】') && !remaining.includes('s-black-qg'),
            detail: `log=${log} remaining=${remaining.join(',')}` }
    })()
    check('青釭剑无视仁王盾：黑色杀仍会指定目标', qinggangNiohTest.ok, qinggangNiohTest.detail)
    check('延时后到先判：已有兵粮时贴乐，乐先判', (() => {
        let first = ''
        actionState([
            card('o3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' }),
        ], (s) => {
            for (const foe of s.generals.slice(3)) {
                foe.judgeZone = [
                    card('j-' + foe.generalId, TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'delayed' }),
                ]
            }
        }, (s) => {
            const hit = s.generals.slice(3).find((g: any) =>
                g.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE))
            first = hit ? hit.judgeZone[hit.judgeZone.length - 1].name : ''
        })
        return first === TrickCardName.OVERINDULGENCE
    })())
    // 界甘宁【奇袭】：引擎侧 handler / 复原响应齐全，但候选生成器漏接 ——
    // 只在 SKILL_SCORE 表里给了 14 分，AI 永远不会报价，逐将探针 2 局零次发动。
    // 断言钉住「敌方手上有牌就要报价」，否则这类「有分无候选」的漏接还会被静默放过。
    check('界甘宁的【奇袭】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('qx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('ganning_jie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('qx1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('qx2', BasicCardName.DODGE, CardSuit.HEART, 4),
            ]
            for (const foe of s.generals.slice(3)) {
                foe.hand = [card('qxf-' + foe.generalId, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('ganning_jie_qixi'))
    })())
    // 界李儒【灭计】：结算与对方应答策略都在（skill-use / ai-skill-option），唯独候选层没人报价，
    // 2 局探针同样零触发。断言钉住「手上有黑色锦囊、对面有牌就要报价」。
    check('界李儒的【灭计】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('mj1', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('liru')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('mj1', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK)]
            for (const foe of s.generals.slice(3)) {
                foe.hand = [card('mjf-' + foe.generalId, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('liru_mieji'))
    })())
    // 多副本同名锦囊：黑色副本排在前时不能遮蔽红色副本对【帷幕】目标的合法性
    check('黑色过河拆桥在前时仍能用红色副本拆帷幕目标', (() => {
        const text = actionState([
            card('dm-black', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
            card('dm-red', TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' }),
        ], (s) => {
            const foeRoles = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
            for (let i = 0; i < 3; i++) {
                s.generals[3 + i] = createGeneralInstance(getGeneralById('jiaxu')!, HUMAN_PLAYER_ID, Faction.COOL, foeRoles[i])
                s.generals[3 + i].hand = [card('jx-hand-' + i, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
        })
        return text.includes('过河拆桥')
    })())
    check('黑色决斗在前时仍能用红色副本对帷幕目标出决斗', (() => {
        const text = actionState([
            card('duel-black', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' }),
            card('duel-red', TrickCardName.DUEL, CardSuit.DIAMOND, 1, CardCategory.TRICK, { trickType: 'instant' }),
        ], (s) => {
            const foeRoles = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
            for (let i = 0; i < 3; i++) {
                s.generals[3 + i] = createGeneralInstance(getGeneralById('jiaxu')!, HUMAN_PLAYER_ID, Faction.COOL, foeRoles[i])
                s.generals[3 + i].hand = [card('jx-duel-hand-' + i, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
        })
        return text.includes('决斗')
    })())
    // 界贾诩【帷幕】同样不能被 AI 当作黑色锦囊的合法目标
    check('界贾诩的帷幕同样挡住黑色过河拆桥', (() => {
        const text = actionState([
            card('dm-black-jie', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        ], (s) => {
            const foeRoles = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
            for (let i = 0; i < 3; i++) {
                s.generals[3 + i] = createGeneralInstance(getGeneralById('jiaxu_jie')!, HUMAN_PLAYER_ID, Faction.COOL, foeRoles[i])
                s.generals[3 + i].hand = [card('jxj-hand-' + i, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
        })
        return !text.includes('过河拆桥')
    })())
    // 界关羽【义绝】：弃一牌看对方一张手牌，黑牌直接把对面锁死（非锁定技失效 + 不能用手牌）。
    // 结算与「红牌是否令其回血」的应答都在，唯独候选层没报价，2 局探针零触发。
    check('界关羽的【义绝】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('yj1', BasicCardName.ATTACK, CardSuit.HEART, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('guanyu_jie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('yj1', BasicCardName.ATTACK, CardSuit.HEART, 7),
                card('yj2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
            ]
            for (const foe of s.generals.slice(3)) {
                foe.hand = [
                    card('yjf-a-' + foe.generalId, BasicCardName.PEACH, CardSuit.DIAMOND, 3),
                    card('yjf-b-' + foe.generalId, BasicCardName.DODGE, CardSuit.CLUB, 8),
                ]
            }
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('guanyu_jie_yijue'))
    })())
    // 界孙休【宴诛】：让对方在「弃一张牌 + 吃“诛”」和「交出全部装备」之间选，两边都是净赚。
    // 结算与对方的选择策略都在，候选层同样没报价。
    check('界孙休的【宴诛】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('yz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('sunxiu_jie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('yz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            for (const foe of s.generals.slice(3)) {
                foe.hand = [card('yzf-' + foe.generalId, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('sunxiu_yanzhu'))
    })())
    // SP孙权【制衡】「摸向」每阶段各限一次：发过之后弃牌堆张数没变，旧报价会一直报 → 引擎拒绝。
    check('SP孙权制衡摸向发过之后不再报价', (() => {
        let keys: string[] = []
        actionState([card('spa', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('sunquan_sp')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('sp1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('sp2', BasicCardName.DODGE, CardSuit.HEART, 4),
            ]
            ;(s.generals[2] as { spZhihengUp?: boolean }).spZhihengUp = true
            s.discard = [1, 2, 3, 4].map((n) =>
                card(`spd${n}`, BasicCardName.ATTACK, CardSuit.CLUB, n))
            s.discard.forEach((c: (typeof s.discard)[number]) => { (c as { discardTurn?: number }).discardTurn = s.turnSerial })
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('sunquan_sp_zhiheng'))
    })())
    // 制衡（孙权 / 界孙权）的支付表：多余防守牌可交，能造成伤害的牌永不交。
    check('制衡在进攻窗口下交多余的桃、但绝不交杀与决斗', (() => {
        const zctx = {
            hpPressure: 0, killWindow: true, teamPeaches: 0, skillModel: false,
            duplicateModel: false, allyJudgeNeedsNegate: false, qianxiPressure: false,
            teamFocus: 0,
        } as KeepContext
        const hand = [
            card('zh1', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('zh2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
            card('zh3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('zh4', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK),
            card('zh5', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 6, CardCategory.TRICK),
            card('zh6', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 8, CardCategory.TRICK),
        ]
        const paid = zhihengPayCards(hand, zctx, undefined as any)
        return paid.includes('zh2') && !paid.includes('zh3') && !paid.includes('zh4')
    })())
    // 制衡：闪通常换掉；受压/残血时保留闪，桃/无懈则按团队需要保留
    check('制衡：安全时换掉闪、保留桃；受压时连闪一起留', (() => {
        const mkCtx = (hpPressure: number, extra: Partial<KeepContext> = {}) => ({
            hpPressure, killWindow: false, teamPeaches: 0, skillModel: false,
            duplicateModel: false, allyJudgeNeedsNegate: false, qianxiPressure: false,
            teamFocus: 0, payIntent: false, junkLine: 60, ...extra,
        }) as KeepContext
        const hand = [
            card('zhd-d', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('zhd-p', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('zhd-l', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
        ]
        const self = { hp: 4, maxHp: 4, hand } as never
        const calm = zhihengPayCards(hand, mkCtx(0), self)
        const pressured = zhihengPayCards(hand, mkCtx(1), self)
        return calm.includes('zhd-d') && !calm.includes('zhd-p')
            && !pressured.includes('zhd-d') && !pressured.includes('zhd-p')
    })())
    // 制衡：制衡量大时可用低价值【杀】补足；张数少时保留【杀】
    check('制衡：大制衡可以不留杀，小制衡保留杀', (() => {
        const ctx = {
            hpPressure: 0, killWindow: true, teamPeaches: 0, skillModel: false,
            duplicateModel: false, allyJudgeNeedsNegate: false, qianxiPressure: false,
            teamFocus: 0, payIntent: false, junkLine: 60,
        } as KeepContext
        const bigHand = [
            card('zhb-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('zhb-p2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
            card('zhb-d', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('zhb-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ]
        const smallHand = [
            card('zhs-p', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('zhs-l', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
            card('zhs-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ]
        const big = zhihengPayCards(bigHand, ctx, { hp: 4, maxHp: 4, hand: bigHand } as never)
        const small = zhihengPayCards(smallHand, ctx, { hp: 4, maxHp: 4, hand: smallHand } as never)
        return big.includes('zhb-s') && !small.includes('zhs-s')
    })())
    check('制衡：无懈在压力/解判定时保留，安全进攻窗口多余的可换', (() => {
        const base = {
            hpPressure: 0, killWindow: true, teamPeaches: 0, skillModel: false,
            duplicateModel: false, allyJudgeNeedsNegate: false, qianxiPressure: false,
            teamFocus: 0, payIntent: false, junkLine: 60,
        }
        const hand = [
            card('zhn-1', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK),
            card('zhn-2', TrickCardName.NEGATE, CardSuit.CLUB, 4, CardCategory.TRICK),
            card('zhn-l', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
        ]
        const self = { hp: 4, maxHp: 4, hand } as never
        const safe = zhihengPayCards(hand, { ...base } as KeepContext, self)
        const judge = zhihengPayCards(hand, { ...base, allyJudgeNeedsNegate: true } as KeepContext, self)
        return safe.includes('zhn-2') && !safe.includes('zhn-1')
            && !judge.includes('zhn-1') && !judge.includes('zhn-2')
    })())
    // 两层拆分必须是等价的：底价 + 目标修正 === 旧的混合计算，否则只是换了个名字。
    check('牌价值 = 静态底价 + 目标修正（与旧混合计算等价）', (() => {
        const ctxs = [
            { hpPressure: 0, killWindow: false, teamPeaches: 0 },
            { hpPressure: 2, killWindow: false, teamPeaches: 0 },
            { hpPressure: 0, killWindow: true, teamPeaches: 3 },
        ]
        const cards = [
            card('lb1', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('lb2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
            card('lb3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('lb4', BasicCardName.WINE, CardSuit.CLUB, 9),
            card('lb5', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
                { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        ]
        const self = { hp: 3, maxHp: 4, hand: cards } as never
        return ctxs.every((c) => cards.every((cd) =>
            Math.abs(keepBaseValue(cd) + keepObjectiveDelta(cd, self, c)
                - applyKeepContext(keepBaseValue(cd), cd, self, c)) < 1e-9))
    })())
    // 进攻窗口下支付的取舍跟着「本回合目标」走：能砍到残血敌人时，多余的桃先让路，能打出去的杀要留。
    check('进攻窗口下支付会先交多余的桃而不是杀', (() => {
        const pj = (args: Partial<KeepContext>) => (
            {
                hpPressure: 0, killWindow: false, teamPeaches: 0, skillModel: false,
                duplicateModel: false, allyJudgeNeedsNegate: false, qianxiPressure: false,
                teamFocus: 0, ...args,
            } as KeepContext
        )
        const hand = [
            card('pc1', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('pc2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
            card('pc3', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
            card('sc1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('sc2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        ]
        const window = payCostList(hand, pj({ killWindow: true }), 2).map((c) => c.name)
        const calm = payCostList(hand, pj({}), 2).map((c) => c.name)
        // 有窗口：交「多余的」两张桃，留一张桃保命、杀全留着打；没窗口：按静态底价交杀、桃留着
        const windowPeaches = window.filter((n) => n === BasicCardName.PEACH).length
        return windowPeaches === 2
            && calm.every((n) => n === BasicCardName.ATTACK)
    })())
    // 裴秀【爵制】：两牌换一牌（净亏一张），只在超上限且手里有废牌时才报。
    check('裴秀的【爵制】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('pj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('peixiu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('pj1', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 9, CardCategory.TRICK),
                card('pj2', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 8, CardCategory.TRICK),
                card('pj3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('pj4', BasicCardName.ATTACK, CardSuit.HEART, 8),
                card('pj5', BasicCardName.ATTACK, CardSuit.CLUB, 9),
                card('pj6', BasicCardName.ATTACK, CardSuit.DIAMOND, 10),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('peixiu_juezhi'))
    })())
    // 向宠【维律】：废除自己一个空装备栏，换受伤队友一件牌堆装备 + 1 点回复。
    check('向宠的【维律】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('wl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xiangchong')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('wl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            s.generals[0].hp = 1
            s.deck = [card('wl-eq', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('xiangchong_weilv'))
    })())
    // 徐母【严教】：亮 4 张等分、自己和目标各一组，所以只要有队友就报（目标由应答分支挑手牌最少的队友）。
    check('徐母的【严教】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('yj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xumu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('yj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('xumu_yanjiao'))
    })())
    // SP鲁肃【盟谟】：文本是「弃至等量 → 视为使用【无懈可击】 → 交换区域内的牌」，
    // 所以它只在无懈窗口里成立。这里直接造一个无懈窗口，断言三件事：窗口被翻转、手牌被弃到等量、
    // 双方手牌与装备区完成互换。修复前（只在出牌阶段换牌、没有无懈这一半）窗口不会被翻转。
    check('SP鲁肃的【盟谟】能在无懈窗口里当作无懈可击', (() => {
        const s = build(['lusu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
        // build 把第一组放到 3..5（暖色方），第二组放到 0..2，所以 SP鲁肃在 3、曹操在 0。
        const ls = s.generals[3]
        const cc = s.generals[0]
        ls.hand = [
            card('mm1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('mm2', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('mm3', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 4, CardCategory.TRICK),
        ]
        cc.hand = [
            card('mm4', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('mm5', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        cc.equip = { ...cc.equip, weapon: card('mm6', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 }) } as any
        s.negateWindow = {
            trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: 'SP鲁肃',
            isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
            startedAt: 0, anyoneHasNegate: true,
        } as any
        handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'lusu_sp_mengmo', targetIndex: 0, cardIds: ['mm1'] } as any)
        const swapped = ls.hand.length === 2 && cc.hand.length === 2
            && ls.hand.every((c) => ['mm4', 'mm5'].includes(c.id))
            && !!ls.equip.weapon && !cc.equip.weapon
        return s.negateWindow?.isCurrentlyNegated === true && swapped
            && s.log.some((l: any) => (l.text ?? '').includes('盟谟'))
    })())
    // SP钟繇【活墨】：一张黑色牌当同花色基本牌用、再从牌堆底摸一张，牌数不亏。只在缺牌时报价：
    // 这里构造「残血 + 手里没有桃」，走的正是「换成桃」那条。
    check('SP钟繇的【活墨】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('hm1', BasicCardName.ATTACK, CardSuit.HEART, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhongyao_sp')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hp = 1
            s.generals[2].hand = [
                card('hm1', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 9, CardCategory.TRICK),
                card('hm2', BasicCardName.DODGE, CardSuit.CLUB, 6),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('zhongyao_sp_huomo'))
    })())
    // 周鲂【断发】：弃黑色废牌换新牌。断言钉两件事——手里有黑废牌时报价，手里只有好牌（桃/杀）时不报价。
    check('周鲂的【断发】会用黑废牌换牌', (() => {
        let keys: string[] = []
        actionState([card('df1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhoufang')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('df1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('df2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('zhoufang_duanfa'))
    })())
    check('周鲂的【断发】不拿桃和杀去换', (() => {
        let keys: string[] = []
        actionState([card('df3', BasicCardName.PEACH, CardSuit.SPADE, 3)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhoufang')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('df3', BasicCardName.PEACH, CardSuit.SPADE, 3),
                card('df4', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('zhoufang_duanfa'))
    })())
    // 闪孙坚【平讨】：让敌人二选一（交牌 / 我们视为对他出【杀】）。两条对我们都是白赚，所以要报价；
    // 反过来我们被平讨时不能一律「给牌」或一律「接杀」，按手里有没有废牌/闪决定。
    check('闪孙坚的【平讨】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('pt1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('sunjian_shan')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('pt1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            s.generals[5].hand = [card('pt2', BasicCardName.DODGE, CardSuit.HEART, 9)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('sunjian_shan_pingtao'))
    })())
    check('被【平讨】时：手里有废牌就给牌，只有闪才接杀', (() => {
        const opts = [{ action: 'give', label: 'give' }, { action: 'slash', label: 'slash' }]
        let junk: string | undefined
        let onlyDodge: string | undefined
        actionState([card('pt3', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('sunjian_shan')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            // 敌人（0 号位）发动平讨，我们是被问的一方
            junk = pickSkillOption(s, s.generals[2] as never, AI_PLAYER_ID, 'sunjian_shan_pingtao_choice',
                opts, { sunjian_shan_pingtao_ownerIndex: 3 })
        })
        actionState([card('pt4', BasicCardName.DODGE, CardSuit.HEART, 9)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('sunjian_shan')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('pt4', BasicCardName.DODGE, CardSuit.HEART, 9)]
            onlyDodge = pickSkillOption(s, s.generals[2] as never, AI_PLAYER_ID, 'sunjian_shan_pingtao_choice',
                opts, { sunjian_shan_pingtao_ownerIndex: 3 })
        })
        return junk === 'give' && onlyDodge === 'slash'
    })())
    // 步骘【定叛】：可用次数 = 本回合用过的牌的类别数，所以「用过牌」才报价；目标挑装备最肥的敌人。
    // 被问的一方要按「丢两张 vs 收回装备挨 1 点」的真实代价选，不能一律丢牌。
    check('步骘的【定叛】在本回合用过牌后会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('dp1', BasicCardName.DODGE, CardSuit.HEART, 9)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('buzhi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].usedCardCategories = ['basic']
            const foe = s.generals[5]
            foe.equip = { armor: card('dp2', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }) } as never
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('buzhi_dingpan'))
    })())
    check('被【定叛】时：1 血宁可丢牌、掉不了血时宁可收回装备挨一下', (() => {
        const opts = [
            { action: 'dingpan_discard', label: 'discard' },
            { action: 'dingpan_recall', label: 'recall' },
        ]
        let lowHp: string | undefined
        let safeHp: string | undefined
        actionState([card('dp3', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('buzhi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hp = 1
            s.generals[2].hand = [
                card('dp3', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('dp4', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 6, CardCategory.TRICK),
            ]
            lowHp = pickSkillOption(s, s.generals[2] as never, AI_PLAYER_ID, 'buzhi_dingpan_choice', opts,
                { buzhi_dingpan_ownerIndex: 3 })
        })
        actionState([card('dp6', BasicCardName.PEACH, CardSuit.HEART, 3)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('buzhi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            // 手里两张高价值牌（桃 + 无懈）：丢两张比吃 1 点伤害（还剩 3 血）更亏
            s.generals[2].hand = [
                card('dp6', BasicCardName.PEACH, CardSuit.HEART, 3),
                card('dp7', TrickCardName.NEGATE, CardSuit.CLUB, 4, CardCategory.TRICK),
            ]
            safeHp = pickSkillOption(s, s.generals[2] as never, AI_PLAYER_ID, 'buzhi_dingpan_choice', opts,
                { buzhi_dingpan_ownerIndex: 3 })
        })
        return lowHp === 'dingpan_discard' && safeHp === 'dingpan_recall'
    })())
    // 族吴班【斩钉】：手里没有真【杀】、又砍得到人时，把一张 70 分以下的牌当【杀】用；
    // 手里已经有【杀】就不该发动（等于拿牌换掉本来就有的一刀）。
    check('族吴班的【斩钉】在没有【杀】时把废牌当【杀】', (() => {
        let keys: string[] = []
        actionState([card('zd1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('wuban_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('zd1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('wuban_zu_zhanding'))
    })())
    check('族吴班的【斩钉】在手里已有【杀】时不报价', (() => {
        let keys: string[] = []
        actionState([card('zd2', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('wuban_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('zd2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('zd3', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('wuban_zu_zhanding'))
    })())
    // 斩钉命中后占用【杀】次数：次数已用尽时不再报价（只有未造成伤害才不计次数）。
    check('族吴班的【斩钉】在本回合【杀】次数用尽后不报价', (() => {
        let keys: string[] = []
        actionState([card('zd4', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('wuban_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('zd4', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)]
            s.attackUsedThisTurn = 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('wuban_zu_zhanding'))
    })())
    // 手牌富余（多于手牌上限）时，即使手里有真【杀】也可把多余废牌一并压进斩钉倾泻。
    check('族吴班的【斩钉】在手牌富余时会把多张废牌压成【杀】', (() => {
        let keys: string[] = []
        let handLimit = 0
        actionState([card('zd5', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('wuban_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hp = 2
            s.generals[2].hand = [
                card('zd5', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('zd6', TrickCardName.LIGHTNING, CardSuit.CLUB, 6, CardCategory.TRICK),
                card('zd7', TrickCardName.LIGHTNING, CardSuit.HEART, 7, CardCategory.TRICK),
                card('zd8', BasicCardName.ATTACK, CardSuit.SPADE, 8),
            ]
            handLimit = getHandLimit(s.generals[2], s.generals)
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return handLimit === 2 && keys.some((key) => key.includes('wuban_zu_zhanding'))
    })())
    // 界祝融【长标】：任意张手牌当无距离【杀】。断言钉「射程外有敌人 + 手里没有真【杀】」时会报价。
    check('界祝融的【长标】在敌人射程外时把废牌当【杀】', (() => {
        let keys: string[] = []
        actionState([card('cb1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhurong_jie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('cb1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)]
            s.generals[5].hand = [card('cb2', BasicCardName.DODGE, CardSuit.HEART, 9)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('zhurong_changbiao'))
    })())
    console.log('[SP许攸：轻袭在群势力下的出牌报价]')
    // SP许攸【轻袭】：群势力时才可用（默认魏，要靠【离叛】改势力）。这里直接构造群势力，
    // 钉住「手牌比敌人多、差额便宜」时会报价。
    check('SP许攸的【轻袭】在群势力下会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('qx1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xuyou_sp')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].kingdomOverride = 'qun'
            s.generals[2].hand = [
                card('qx1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('qx2', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 6, CardCategory.TRICK),
            ]
            s.generals[5].hand = [card('qx3', BasicCardName.DODGE, CardSuit.HEART, 9)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('xuyou_sp_qingxi'))
    })())
    // 丁奉【奋迅】：手里有【杀】、敌人在射程外时才把距离改成 1（否则等于白挂一个「没打中就弃牌」的赌注）。
    check('丁奉的【奋迅】在敌人射程外时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('fx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('dingfeng')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('fx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('dingfeng_fenxun'))
    })())
    // 徐母的 ☆挑衅：只对「手里没牌（只能白掉装备）」或「手牌少且我们手里有闪」的敌人报价。
    check('徐母的【挑衅】在敌人空手时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('tx1', BasicCardName.DODGE, CardSuit.HEART, 9)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xumu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('tx1', BasicCardName.DODGE, CardSuit.HEART, 9)]
            const foe = s.generals[3]
            foe.hand = []
            foe.equip = {
                armor: card('tx2', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
                    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
            } as never
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key === 'tiaoxin' || key.includes('tiaoxin'))
    })())
    // 同一名武将同时拿到「☆挑衅」（tiaoxin）与姜维「挑衅」（jiangwei_tiaoxin）时，
    // 引擎按 jiangwei_tiaoxin 记「本回合已发动」。AI 若仍按 tiaoxin 查，报价永远放行，
    // 同一回合第二次就被「本回合已使用过此技能」拒（自对弈 seed 2011 两连拒）。
    check('挑衅：本回合已用过时不再报价（两个 id 同一口径）', (() => {        let keys: string[] = []
        actionState([card('tx9', BasicCardName.DODGE, CardSuit.HEART, 9)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xumu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('tx9', BasicCardName.DODGE, CardSuit.HEART, 9)]
            s.generals[2].acquiredSkills = ['jiangwei_tiaoxin']
            s.generals[2].skillsUsedThisTurn = ['jiangwei_tiaoxin']
            const foe = s.generals[3]
            foe.hand = []
            foe.equip = {
                armor: card('tx10', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
                    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
            } as never
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('tiaoxin'))
    })())
    // 挑衅（姜维）：先过牌、装备防具，再挑衅；对方杀很多时换目标或放弃
    check('挑衅：先装备防具再挑衅', (() => {
        let keys: string[] = []
        const armor = card('txa', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        actionState([armor], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('jiangwei')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [armor]
            s.generals[3].hand = [card('txf', BasicCardName.DODGE, CardSuit.HEART, 2)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.includes('equip_armor') && !keys.some((key) => key.includes('tiaoxin'))
    })())
    check('挑衅：有无中生有过牌时先过牌', (() => {
        let keys: string[] = []
        const drawTwo = card('txd', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)
        actionState([drawTwo], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('jiangwei')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [drawTwo]
            s.generals[3].hand = [card('txf2', BasicCardName.DODGE, CardSuit.HEART, 2)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.includes('draw_two') && !keys.some((key) => key.includes('tiaoxin'))
    })())
    check('挑衅：对方杀很多时换杀少的目标', (() => {
        let log = ''
        actionState([], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('jiangwei')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = []
            s.generals[2].equip.weapon = card('txw', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
            s.generals[3].hand = [
                card('txs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('txs2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            ]
            rememberCards(s, 3, s.generals[3].hand, '检查')
            s.generals[4].hand = [card('txj', BasicCardName.DODGE, CardSuit.HEART, 2)]
            s.generals[4].equip.weapon = card('txg-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
            s.generals[5].hand = []
        }, (s) => { log = s.log.map((l: any) => l.text).join(' | ') })
        return log.includes('发动【挑衅】') && log.includes('【郭嘉】') && !log.includes('【曹操】')
    })())
    check('挑衅：所有目标都杀很多时放弃发动', (() => {
        let keys: string[] = []
        actionState([], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('jiangwei')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = []
            s.generals[2].equip.weapon = card('txw2', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
            for (const idx of [3, 4, 5]) {
                s.generals[idx].hand = [
                    card('txm' + idx + 'a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                    card('txm' + idx + 'b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
                ]
                rememberCards(s, idx, s.generals[idx].hand, '检查')
            }
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('tiaoxin'))
    })())
    // 张飞【咆哮】：武器不扩距离/不解锁斩杀时先留在手里，避免被拆被借刀；其他武将照常装备
    check('张飞：武器不扩距离时留在手牌里（防被拆/被借刀）', (() => {
        let keys: string[] = []
        const weapon = card('zf-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        actionState([weapon], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhangfei')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [weapon]
            s.generals[4].alive = false
            s.generals[5].alive = false
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.includes('equip_weapon')
    })())
    check('其他武将：同样局面照常装备武器', (() => {
        let keys: string[] = []
        const weapon = card('nf-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        actionState([weapon], (s) => {
            s.generals[2].hand = [weapon]
            s.generals[4].alive = false
            s.generals[5].alive = false
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.includes('equip_weapon')
    })())
    // 苦肉（黄盖）：有输出机会打爆发；只有己方优势才慢苦（缺牌 + 摸完不弃牌）
    check('苦肉：有杀可砍时打爆发（不要求己方优势）', (() => {
        let keys: string[] = []
        const hgHand = [
            card('hgb-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('hgb-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('hgb-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        ]
        actionState(hgHand, (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('huanggai')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            // 黄盖带的是【将计】，【苦肉】由开局将计二选一授予；夹具绕过了 setup，需手动补上
            s.generals[2].acquiredSkills.push('huanggai_kurou')
            s.generals[2].hand = hgHand
            s.generals[0].hp = 1
            s.generals[1].hp = 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.includes('skill:kurou')
    })())
    check('苦肉：己方优势且缺牌时慢苦，摸完不弃牌', (() => {
        let keys: string[] = []
        const hgHand = [card('hgs-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
        actionState(hgHand, (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('huanggai')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            // 黄盖带的是【将计】，【苦肉】由开局将计二选一授予；夹具绕过了 setup，需手动补上
            s.generals[2].acquiredSkills.push('huanggai_kurou')
            s.generals[2].hand = hgHand
            for (const idx of [3, 4, 5]) s.generals[idx].hp = 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.includes('skill:kurou')
    })())
    check('苦肉：慢苦摸完会弃牌时不发动', (() => {
        let keys: string[] = []
        const hgHand = [
            card('hgnd-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('hgnd-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        ]
        actionState(hgHand, (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('huanggai')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            // 黄盖带的是【将计】，【苦肉】由开局将计二选一授予；夹具绕过了 setup，需手动补上
            s.generals[2].acquiredSkills.push('huanggai_kurou')
            s.generals[2].hand = hgHand
            for (const idx of [3, 4, 5]) s.generals[idx].hp = 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.includes('skill:kurou')
    })())
    check('苦肉：劣势且没有输出机会时不慢苦', (() => {
        let keys: string[] = []
        const hgHand = [card('hgld-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
        actionState(hgHand, (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('huanggai')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            // 黄盖带的是【将计】，【苦肉】由开局将计二选一授予；夹具绕过了 setup，需手动补上
            s.generals[2].acquiredSkills.push('huanggai_kurou')
            s.generals[2].hand = hgHand
            s.generals[0].hp = 1
            s.generals[1].hp = 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.includes('skill:kurou')
    })())
    // 筑围：引擎按 `turnSerial:turnPhase` 记「本阶段已发动」。AI 原来只判「场上有装备」，
    // 同一出牌阶段会反复报价、被「本阶段已发动过【筑围】」拒（seed 2044 两连拒）。
    check('筑围：本阶段已发动过时不再报价', (() => {
        let keys: string[] = []
        actionState([], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('lukang_shan')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('zw1', BasicCardName.DODGE, CardSuit.HEART, 9)]
            // 引擎的阶段键在出牌阶段还带 actionPhaseSerial，用例直接取引擎那份口径，
            // 自己拼 `${turnSerial}:${turnPhase}` 在出牌阶段永远对不上。
            s.generals[2].zhuweiPhaseKey = currentPhaseKey(s)
            s.generals[3].equip = {
                armor: card('zw2', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
                    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
            } as never
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return !keys.some((key) => key.includes('lukang_shan_zhuwei'))
    })())
    // 嚣獚：只有「手牌数 > 体力值」的目标才合法，且挑衅目标挑差额最大的敌人。
    check('徐母的【嚣獚】在敌人手牌多于体力时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('xh1', BasicCardName.DODGE, CardSuit.HEART, 9)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xumu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('xh1', BasicCardName.DODGE, CardSuit.HEART, 9)]
            s.generals[3].hp = 3
            s.generals[3].hand = [
                card('xh2', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('xh3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
                card('xh4', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
                card('xh5', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('xumu_xiaohuang'))
    })())
    check('【嚣獚】挑「手牌 − 体力」差额最大的敌人', (() => {
        const opts = [{ action: 'choose', label: '选目标' }]
        let picked: unknown
        actionState([card('xh6', BasicCardName.DODGE, CardSuit.HEART, 9)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xumu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[3].hp = 4
            s.generals[3].hand = [card('xh7', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('xh8', BasicCardName.DODGE, CardSuit.HEART, 5)]
            s.generals[4].hp = 2
            s.generals[4].hand = [
                card('xh9', BasicCardName.DODGE, CardSuit.HEART, 6),
                card('xh10', BasicCardName.DODGE, CardSuit.HEART, 7),
                card('xh11', BasicCardName.DODGE, CardSuit.HEART, 8),
                card('xh12', BasicCardName.DODGE, CardSuit.HEART, 9),
            ]
            const payload: any = {}
            respondChooseTarget(s, AI_PLAYER_ID,
                { skillId: 'xumu_xiaohuang_target', candidateIndices: [3, 4] } as never, 2, payload)
            picked = payload.targetIndices?.[0]
        })
        return picked === 4
    })())
    // 踏浪（王浚）：摸牌阶段与「手牌多你一张」的角色交换；换队友永远值，跟敌人换只看手牌是否都是废牌。
    check('【踏浪】有队友可换时选择发动（手牌变多）', (() => {
        let grew = false
        actionState([], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('wangjun')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('tl1', BasicCardName.DODGE, CardSuit.HEART, 9)]
            s.generals[0].hand = [
                card('tl2', BasicCardName.DODGE, CardSuit.HEART, 8),
                card('tl3', BasicCardName.DODGE, CardSuit.HEART, 7),
            ]
            s.pendingResponseQueue = [{
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: 2,
                context: {
                    skillId: 'wangjun_talang_use',
                    options: [{ action: 'talang_yes', label: '发动' }, { action: 'decline', label: '不发动' }],
                },
            } as any]
            aiRespond(s, AI_PLAYER_ID)
            for (let i = 0; i < 4 && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET; i++) {
                aiRespond(s, AI_PLAYER_ID)
            }
            grew = s.generals[2].hand.length > 1
        })
        return grew
    })())
    // 攒和（费诗）：三次交换必须真的凑得齐——凑不满时引擎一张基本牌都不给，只是白换一手牌。
    // 这里的座位手牌数按「2 → 3 → 5 → 2」铺好，正好对上 1/2/3 的差值链。
    check('费诗的【攒和】在能凑满三次交换时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([
            card('zh1', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('zh2', BasicCardName.DODGE, CardSuit.HEART, 5),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('feishi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('zh1', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('zh2', BasicCardName.DODGE, CardSuit.HEART, 5),
            ]
            s.generals[2].hp = 2
            s.generals[0].hand = [card('zh3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
                card('zh4', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('zh5', BasicCardName.ATTACK, CardSuit.SPADE, 8),
                card('zh6', BasicCardName.ATTACK, CardSuit.SPADE, 9),
                card('zh7', BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card('zh8', BasicCardName.ATTACK, CardSuit.SPADE, 11)]
            s.generals[1].hand = [card('zh9', BasicCardName.ATTACK, CardSuit.CLUB, 6),
                card('zh10', BasicCardName.ATTACK, CardSuit.CLUB, 7),
                card('zh11', BasicCardName.ATTACK, CardSuit.CLUB, 8),
                card('zh12', BasicCardName.ATTACK, CardSuit.CLUB, 9),
                card('zh13', BasicCardName.ATTACK, CardSuit.CLUB, 10),
                card('zh14', BasicCardName.ATTACK, CardSuit.CLUB, 11),
                card('zh15', BasicCardName.ATTACK, CardSuit.CLUB, 12)]
            s.generals[3].hand = [card('zh16', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
                card('zh17', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
                card('zh18', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
            s.generals[4].hand = [card('zh19', BasicCardName.PEACH, CardSuit.HEART, 3),
                card('zh20', BasicCardName.PEACH, CardSuit.HEART, 4),
                card('zh21', BasicCardName.PEACH, CardSuit.HEART, 5),
                card('zh22', BasicCardName.PEACH, CardSuit.HEART, 6),
                card('zh23', BasicCardName.PEACH, CardSuit.HEART, 7)]
            s.generals[5].hand = [card('zh24', BasicCardName.ATTACK, CardSuit.HEART, 6),
                card('zh25', BasicCardName.ATTACK, CardSuit.HEART, 7)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('feishi_zanhe'))
    })())
    // 攒和凑不满三次（只差 1、差 2 两个候选）时照样报价：换完手牌数没减少（2 → 3），
    // 这一手是净赚一张且不触发「本轮失效」，凑不满三次只是拿不到那张基本牌。
    check('【攒和】凑不满三次但手牌不减少时照样报价', (() => {
        let keys: string[] = []
        actionState([
            card('zh26', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('zh27', BasicCardName.DODGE, CardSuit.HEART, 5),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('feishi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('zh26', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('zh27', BasicCardName.DODGE, CardSuit.HEART, 5),
            ]
            s.generals[2].hp = 2
            // 只有差 1（3 张）与差 2（4 张）的对手，差 3 的第三手不存在
            s.generals[0].hand = []
            s.generals[1].hand = [card('zh28', BasicCardName.ATTACK, CardSuit.CLUB, 6),
                card('zh29', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
            s.generals[3].hand = [card('zh30', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
                card('zh31', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
                card('zh32', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
            s.generals[4].hand = []
            s.generals[5].hand = []
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('feishi_zanhe'))
    })())

    // 攒和换牌对象不按座位顺序定：同一差值（这里都是差 1）有两位候选时挑手牌多的那个。
    // 座位序会先命中 0 号位那 1 张，换完只有 1 张、后两次也接不上；挑 3 张那位则能一路换到 5 张。
    check('【攒和】同差值多个候选时挑手牌最多的角色', (() => {
        let path = ''
        actionState([
            card('zh33', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('zh34', BasicCardName.DODGE, CardSuit.HEART, 5),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('feishi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('zh33', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('zh34', BasicCardName.DODGE, CardSuit.HEART, 5),
            ]
            // 0 号位 1 张（座位序在前，也是差 1）；3 号位 3 张（差 1，手牌更多）
            s.generals[0].hand = [card('zh35', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
            s.generals[1].hand = [card('zh36', BasicCardName.ATTACK, CardSuit.CLUB, 6),
                card('zh37', BasicCardName.ATTACK, CardSuit.CLUB, 7),
                card('zh38', BasicCardName.ATTACK, CardSuit.CLUB, 8),
                card('zh39', BasicCardName.ATTACK, CardSuit.CLUB, 9),
                card('zh40', BasicCardName.ATTACK, CardSuit.CLUB, 10)]
            s.generals[3].hand = [card('zh41', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
                card('zh42', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
                card('zh43', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
            s.generals[4].hand = []
            s.generals[5].hand = []
            const before = s.generals[2].hand.length
            handleUseSkill(s, AI_PLAYER_ID, { skillId: 'feishi_zanhe' })
            path = `${before}->${s.generals[2].hand.length}`
        })
        return path.endsWith('->5')
    })())
    // 营盈（马伦）：手牌低于上限时发动＝白摸到上限再白送一刀，只要场上有敌人就该报。
    check('马伦的【营盈】在手牌不足上限时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('yy1', BasicCardName.ATTACK, CardSuit.SPADE, 6)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('malun')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('yy1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
            s.generals[2].hp = 3
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('malun_yingying'))
    })())
    // 辩眉（马伦）：和「手牌比马伦多一张」的角色拼点，赢了白摸 1~2 张，只要手里有便宜牌就报。
    check('马伦的【辩眉】在有「手牌多一张」的对手时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([
            card('bm1', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 6, CardCategory.TRICK),
            card('bm2', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('malun')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('bm1', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 6, CardCategory.TRICK),
                card('bm2', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
            ]
            s.generals[3].hand = [card('bm3', BasicCardName.DODGE, CardSuit.HEART, 6),
                card('bm4', BasicCardName.DODGE, CardSuit.HEART, 7),
                card('bm5', BasicCardName.DODGE, CardSuit.HEART, 8)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('malun_bianmei'))
    })())
    // 辩眉拼点赢：对方那张拼点牌值钱就选「摸 1」把他扣在弃牌堆，不值钱才选「摸 2」还给他。
    check('【辩眉】拼点赢时按对方拼点牌价值选选项', (() => {
        const picks: string[] = []
        actionState([], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('malun')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            const opts = [{ action: 'bianmei_draw1', label: '摸 1' }, { action: 'bianmei_draw2', label: '摸 2' }]
            s.discard.push(card('bm6', BasicCardName.ATTACK, CardSuit.SPADE, 9))
            picks.push(String(pickSkillOption(s, s.generals[2], AI_PLAYER_ID, 'malun_bianmei_win',
                opts, { malun_bianmei_opponentCardId: 'bm6' } as never)))
            s.discard.length = 0
            s.discard.push(card('bm7', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK))
            picks.push(String(pickSkillOption(s, s.generals[2], AI_PLAYER_ID, 'malun_bianmei_win',
                opts, { malun_bianmei_opponentCardId: 'bm7' } as never)))
        })
        return picks[0] === 'bianmei_draw1' && picks[1] === 'bianmei_draw2'
    })())
    // 神君（族荀淑）：登记同名废牌这一步不花牌，之前没有这个应答分支，标记永远为空 → 技能整条不可用。
    check('族荀淑的同名废牌会被记为【神君】', (() => {
        let marked = 0
        let name = ''
        actionState([
            card('sj1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
            card('sj2', TrickCardName.LIGHTNING, CardSuit.HEART, 6, CardCategory.TRICK),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xunshu_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('sj1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('sj2', TrickCardName.LIGHTNING, CardSuit.HEART, 6, CardCategory.TRICK),
            ]
            s.pendingResponseQueue = [{
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: 2,
                context: { skillId: 'xunshu_zu_shenjun', xunshu_zu_shenjun_ids: ['sj1', 'sj2'], xunshu_zu_shenjun_name: String(TrickCardName.LIGHTNING) },
            } as any]
            aiRespond(s, AI_PLAYER_ID)
            marked = (s.generals[2].shenjunCards ?? []).length
            name = (s.generals[2].shenjunNames ?? [])[0] ?? ''
        })
        return marked === 2 && name === String(TrickCardName.LIGHTNING)
    })())
    // 神君登记的是「好牌」而不是只登记废牌：登记本身不花牌，留着一个好牌名当出口，
    // 什么时候折由出牌阶段报价与选项评分决定。旧口径「平均 ≤62 才登记」会让好牌名永远进不了记录。
    check('族荀淑的同名好牌（【决斗】）也会被记为【神君】', (() => {
        let marked = 0
        let name = ''
        actionState([
            card('sj3', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK),
            card('sj4', TrickCardName.DUEL, CardSuit.HEART, 10, CardCategory.TRICK),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('xunshu_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('sj3', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK),
                card('sj4', TrickCardName.DUEL, CardSuit.HEART, 10, CardCategory.TRICK),
            ]
            s.pendingResponseQueue = [{
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: 2,
                context: { skillId: 'xunshu_zu_shenjun', xunshu_zu_shenjun_ids: ['sj3', 'sj4'], xunshu_zu_shenjun_name: String(TrickCardName.DUEL) },
            } as any]
            aiRespond(s, AI_PLAYER_ID)
            marked = (s.generals[2].shenjunCards ?? []).length
            name = (s.generals[2].shenjunNames ?? [])[0] ?? ''
        })
        return marked === 2 && name === String(TrickCardName.DUEL)
    })())
    // 羊祜【崇信】：双方各重铸一张，收益是「把废牌换掉」，所以只有手里有 60 分以下的牌才报价。
    // 被问重铸的一方也必须用自己的废牌，不能把桃/闪重铸掉。
    check('羊祜的【崇信】在手牌有废牌时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([
            card('cx1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
            card('cx2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('yanghu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('cx1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('cx2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            ]
            s.generals[0].hand = [card('cx3', BasicCardName.DODGE, CardSuit.HEART, 4)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('yanghu_chongxin'))
    })())
    // 队友手上都没牌时不能挑自己（myGenerals 把自己也算在内）——发给「自己」会被引擎判成
    // 「请选择一名有手牌的其他角色」，候选整条作废（seed 3404 连拒）。
    // 这里让手牌只剩一张「打不出去的借刀杀人」（场上没人装备武器），崇信就是唯一可执行候选。
    check('【崇信】不会把目标选成自己', (() => {
        let log = ''
        actionState([
            card('cx6', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 5, CardCategory.TRICK),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('yanghu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('cx6', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 5, CardCategory.TRICK)]
            s.generals[0].hand = []
            s.generals[1].hand = []
            s.generals[3].hand = [card('cx7', BasicCardName.DODGE, CardSuit.HEART, 4)]
            s.generals[4].hand = []
            s.generals[5].hand = []
            aiAct(s, AI_PLAYER_ID)
            log = s.log.map((l: { text: string }) => l.text).join('|')
        })
        return log.includes('【崇信】')
    })())
    check('被【崇信】要求在重铸时交废牌（不会重铸桃/闪）', (() => {
        let keptPeach = false
        let recycledJunk = false
        actionState([
            card('cx4', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
            card('cx5', BasicCardName.PEACH, CardSuit.HEART, 3),
        ], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('yanghu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [
                card('cx4', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
                card('cx5', BasicCardName.PEACH, CardSuit.HEART, 3),
            ]
            s.pendingResponseQueue = [{
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: 2,
                context: { skillId: 'yanghu_chongxin_recast', count: 1 },
            } as any]
            aiRespond(s, AI_PLAYER_ID)
            const hand = s.generals[2].hand
            keptPeach = hand.some((c: { id: string }) => c.id === 'cx5')
            recycledJunk = !hand.some((c: { id: string }) => c.id === 'cx4')
        })
        return keptPeach && recycledJunk
    })())
    // 神吕布的【暴怒】是【神愤】的专用资源：快攒够 6 枚、场上又有两个敌人时，宁可留着做神愤，
    // 不能拿 2 枚去破一件防具（把标记花在【无前】上就等于永远攒不到 6 枚）。
    check('暴怒标记快到 6 枚时不再拿去【无前】', (() => {
        const keysOf = (marks: number) => {
            let keys: string[] = []
            actionState([], (s) => {
                s.generals[2] = createGeneralInstance(getGeneralById('lvbu_shen')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
                s.generals[2].fanxinBaoNu = marks
                s.generals[2].hand = [card('sf1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
                s.generals[3].hand = [card('sf2', BasicCardName.DODGE, CardSuit.HEART, 6)]
                keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
            })
            return keys
        }
        const saving = keysOf(4)
        const rich = keysOf(9)
        return !saving.some((k) => k.includes('wuqian')) && rich.some((k) => k.includes('wuqian'))
    })())
    // 神愤：敌人卡片资产明显多于队友时才发（它连队友一起拆），发完自己翻面。
    check('神吕布的【神愤】在敌人资产明显占优时会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('lvbu_shen')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].fanxinBaoNu = 6
            s.generals[2].hand = [card('sf3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            for (const idx of [3, 4, 5]) {
                s.generals[idx].hand = Array.from({ length: 4 }, (_, i) =>
                    card(`sf-h${idx}-${i}`, BasicCardName.DODGE, CardSuit.HEART, 5))
                s.generals[idx].equip = {
                    armor: card(`sf-a${idx}`, EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
                        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
                } as never
            }
            s.generals[0].hand = []
            s.generals[1].hand = []
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('shenfen'))
    })())
    // 族陈泰【奋剑】：每阶段三个比较项各一次，视为一张不计次数的【杀】。首次选目标不收牌，
    // 所以「射程内的敌人在、手里有废牌」时必须报价；被问要选哪个比较项时直接选唯一可用项。
    check('族陈泰的【奋剑】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('fj1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('chentai_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('fj1', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('chentai_zu_fenjian'))
    })())
    check('【奋剑】被问比较项时选可用项，不会一律不选', (() => {
        const opts = [{ action: 'eq', label: '等于你' }]
        let picked: string | undefined
        actionState([card('fj2', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('chentai_zu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            picked = pickSkillOption(s, s.generals[2] as never, AI_PLAYER_ID, 'chentai_zu_fenjian_choice',
                opts, { chentai_zu_fenjian_choice_targetIndex: 5 })
        })
        return picked === 'eq'
    })())
    // 马伦【辩眉】：手牌恰好比对方少 1 张 + 手里有高点牌才报价。真实对局里这个差 1 张很难撞上，
    // 所以断言直接构造「我 1 张、对面 2 张」的局面，钉住接线本身。
    check('马伦的【辩眉】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('bm1', BasicCardName.DODGE, CardSuit.HEART, 12)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('malun')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('bm1', BasicCardName.DODGE, CardSuit.HEART, 12)]
            s.generals[3].hand = [
                card('bm3a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
                card('bm3b', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
            ]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('malun_bianmei'))
    })())
    // 势孙綝【逆固】：弃 1 张牌换本回合下 X 次伤害 +1，攻击范围内有敌人就报价。
    check('势孙綝的【逆固】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('ng1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('sunchen_shi')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('ng1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('sunchen_shi_nigu'))
    })())
    // 鲍信【募讨】：只有在「预期最后一名接伤害的是自己人」时才报价，否则是替对面分发武器。
    check('鲍信的【募讨】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('tt1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('baoxin')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('tt1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            for (const foe of s.generals.slice(3)) foe.hand = []
            // 6 席里目标在 seat5、恰好 1 张【杀】→ 散牌落点是 seat0（暖方自己人）
            s.generals[5].hand = [card('tt5', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('baoxin_taotao'))
    })())
    // 鲍信【募讨】：【杀】按牌名族算——目标手里只有【火杀】也要报价（引擎同口径，见 isSlashName）。
    check('鲍信的【募讨】把【火杀】也算作【杀】', (() => {
        let keys: string[] = []
        actionState([card('tf1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('baoxin')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('tf1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            for (const foe of s.generals.slice(3)) foe.hand = []
            s.generals[5].hand = [card('tf5', BasicCardName.FIRE_SLASH, CardSuit.CLUB, 8)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('baoxin_taotao'))
    })())
    // 蔡瑁【佐练】：无代价地把敌人的随机手牌换成一张【杀】，只对敌人报。
    check('蔡瑁的【佐练】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('zl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('caimao')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('zl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            for (const foe of s.generals.slice(3)) {
                foe.hand = [card('zlf-' + foe.generalId, BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
            }
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('caimao_zuolian'))
    })())
    // 桓阶【谏立】：只有把【杀】塞给「射程里有敌人」的队友才发动，否则受牌者不用牌会反咬自己 1 点。
    // 夹具给两张牌：F-1172 起报价带「不交光手牌」门（hand.length >= 2），只给一张时必然不报价。
    check('桓阶的【谏立】会进入出牌候选', (() => {
        let keys: string[] = []
        const jlHand = [
            card('jl1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('jl2', BasicCardName.DODGE, CardSuit.HEART, 5),
        ]
        actionState(jlHand, (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('huanjie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = jlHand
            s.generals[0].hand = [card('jl0', BasicCardName.DODGE, CardSuit.HEART, 4)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('huanjie_jianli'))
    })())
    // 刘协【密诏】：整手牌交给己方、让他和 1 血的仇家拼点——只在斩杀窗口报价。
    check('刘协的【密诏】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('mz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('liuxie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('mz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            s.generals[3].hp = 1
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('liuxie_mizhao'))
    })())
    // 界朱治【安国】：四项小补任己方挑，选项策略早就写好了，缺的只是这一步报价。
    check('界朱治的【安国】会进入出牌候选', (() => {
        let keys: string[] = []
        actionState([card('ag1', BasicCardName.ATTACK, CardSuit.SPADE, 7)], (s) => {
            s.generals[2] = createGeneralInstance(getGeneralById('zhuzhi_jie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
            s.generals[2].hand = [card('ag1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        })
        return keys.some((key) => key.includes('zhuzhi_anguo'))
    })())
    // 阈值记账两个方向都要算命中。修复前记账写在 viableActions 之后，
    // 抬高门槛会先走 no-viable 早退，于是「提高门槛」永远记不到命中，实验被误读成「没生效」。
    check('阈值补丁抬高门槛也记一次命中', (() => {
        const topOf = (top: number) => thresholdVerdictChanged(20, 30, top)
        return topOf(25) && !topOf(40) && thresholdVerdictChanged(20, 10, 15) && !thresholdVerdictChanged(20, 10, 25)
    })())
    // keep_aggro：弃牌阶段把【杀】的相对保留价值 +10、【闪】−8，次序必须真的翻转
    // （基础分 杀 80 / 闪 90，不开时闪更该留，开了就要反过来），否则实验跑的是空补丁。
    check('keep_aggro 真的翻转了「杀 vs 闪」的留牌次序', (() => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
        const active = s.generals[0]
        const dctx = { enemyRun: 0, reachable: true, allyShort: 0 }
        const slash = card('ka1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const dodge = card('ka2', BasicCardName.DODGE, CardSuit.HEART, 4)
        const off = discardKeepScore(slash, active, dctx, false) < discardKeepScore(dodge, active, dctx, false)
        const on = discardKeepScore(slash, active, dctx, true) > discardKeepScore(dodge, active, dctx, true)
        return off && on
    })())
}

console.log('[目标层]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    const allies = [0, 1, 2].map((index) => ({ g: s.generals[index], index }))
    const enemies = [3, 4, 5].map((index) => ({ g: s.generals[index], index }))
    const when = (fakePlans: any[]) => detectObjective({
        focusIndex: 3, allies, enemies, plans: fakePlans, killWindow: false, commanderKill: false,
    })
    // 威胁更高的敌人马上要动：目标层选他，不再沿用战略层的默认集火目标
    const threatPlan = when([{ index: 4, actsThisRound: true, threat: 2, damage: 0 }])
    check('目标层改选更该限制的敌人',
        threatPlan?.kind === 'limit-enemy-next' && threatPlan.targetIndex === 4,
        `${threatPlan?.kind}/${threatPlan?.targetIndex}`)
    check('目标层座位成为动作目标', objectiveFocusIndex(threatPlan, enemies) === 4)
    // 队友被贴延时：目标是自己人，不能顶成敌方目标
    allies[1].g.judgeZone = [card('jd1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const allyPlan = when([])
    check('解队友延时不算敌方目标',
        allyPlan?.kind === 'break-ally-delayed' && objectiveFocusIndex(allyPlan, enemies) === -1,
        allyPlan?.kind)
    allies[1].g.judgeZone = []
    check('目标座位不在敌方名单时不生效',
        objectiveFocusIndex({ kind: 'focus-core', priority: 55, targetIndex: 2, sequence: [], reason: '' },
            enemies) === -1)
    check('没有目标时不加权', objectiveFocusIndex(null, enemies) === -1)

    // 目标价值：战略集火目标与出牌层选敌人共用 enemyRankScore
    const foeOf = (role: any, hp: number) => {
        const g = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, role)
        g.hp = hp
        g.hand = [card('mk1', BasicCardName.DODGE, CardSuit.HEART, 2)]
        return g
    }
    check('主帅/主公身份分只来自嘲讽值，enemyRankScore 不重复加',
        enemyRankScore(foeOf(SeatRole.COMMANDER, 3), { taunt: 50 })
        === enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 50 }))
    check('嘲讽值直接拉高排序',
        enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 60 })
        > enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 20 }))
    check('集火加权只差 10 分',
        enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 20, focus: true })
        - enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 20 }) === 10)
    check('卖血将的排序被压低',
        enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 20, backfire: 40 })
        < enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { taunt: 20 }))

    // 集火加权只在可达目标上生效：够不着的人继续加权只会把伤害摊薄
    check('够得着时保持首选', reachableFocus(4, [3, 4, 5]) === 4)
    check('够不着时退到可达首位', reachableFocus(4, [3, 5]) === 3)
    check('没有可达目标时不加权', reachableFocus(4, []) === -1)
    check('没有首选时用可达首位', reachableFocus(-1, [3]) === 3)
}

console.log('[技能联动]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    const guojia = s.generals[0]
    const zhangfei = s.generals[1]
    const slash = card('sx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    check('张飞比郭嘉更看重【杀】', cardFit(zhangfei, slash) > cardFit(guojia, slash),
        `${cardFit(zhangfei, slash)} vs ${cardFit(guojia, slash)}`)
    check('郭嘉挨打会触发遗计，收益记为负', damageBackfire(guojia) > 0 && damageBackfire(zhangfei) === 0,
        `${damageBackfire(guojia)} / ${damageBackfire(zhangfei)}`)
    const target = bestGiftTarget([{ g: guojia, index: 0 }, { g: zhangfei, index: 1 }], slash, 'sunquan')
    check('给牌优先给能吃下这张牌的队友', target?.index === 1, target?.g.generalId)

    // 杀系名单唯一来源是 card-utils：冰杀/刺杀在 AI 眼里必须与普通杀等价
    // （以前 ai-policy / ai-audit / ai-synergy 各抄一份三种杀的名单，冰杀刺杀被漏掉）
    const ice = card('bs5', BasicCardName.ICE_SLASH, CardSuit.CLUB, 5)
    const stab = card('cs10', BasicCardName.ASSASSINATE, CardSuit.HEART, 10)
    check('冰杀/刺杀与普通杀在联动价值上等价',
        cardFit(zhangfei, ice) === cardFit(zhangfei, slash) && cardFit(zhangfei, stab) === cardFit(zhangfei, slash),
        `${cardFit(zhangfei, ice)}/${cardFit(zhangfei, stab)}/${cardFit(zhangfei, slash)}`)
    const featState = build(['zhangfei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 918)
    featState.generals[3].hand = [slash, ice, stab]
    check('冰杀/刺杀计入局面特征 slash',
        extractFeatures(featState, HUMAN_PLAYER_ID).slash === 3,
        String(extractFeatures(featState, HUMAN_PLAYER_ID).slash))

    // 遗计选人：行动顺序、主帅生存压力、集火目标手牌厚度、郭嘉自己是否有用牌能力
    {
        const s = build(['guojia', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'xiahoudun'])
        for (const g of s.generals) {
            g.hand = [
                card('yj' + g.generalId + '1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('yj' + g.generalId + '2', BasicCardName.DODGE, CardSuit.HEART, 2),
                card('yj' + g.generalId + '3', BasicCardName.PEACH, CardSuit.HEART, 3),
            ]
            g.hp = g.maxHp
        }
        s.activeGeneralIndex = 5
        check('遗计：优先给正在行动的队友，不因主帅身份无条件优先',
            pickYijiReceiver(s.generals, 3, Faction.WARM, { state: s }) === 5)
        s.generals[4].hp = 1
        check('遗计：主帅面临生存压力时才优先给主帅',
            pickYijiReceiver(s.generals, 3, Faction.WARM, { state: s }) === 4)
    }
    {
        const s = build(['guojia', 'huatuo', 'zhangfei'], ['caocao', 'zhenji', 'xiahoudun'])
        s.generals[3].seatRole = SeatRole.FLANK_A
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[5].seatRole = SeatRole.FLANK_B
        for (const g of s.generals) g.hp = g.maxHp
        s.activeGeneralIndex = 0
        const junk = card('yj-focus-junk', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 3,
            CardCategory.TRICK, { trickType: 'instant' })
        s.generals[3].hand = [
            junk,
            card('yj-focus-a', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('yj-focus-b', BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        s.generals[4].hand = [card('yj-focus-c', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
        s.generals[5].hand = [card('yj-focus-d', BasicCardName.DODGE, CardSuit.CLUB, 2)]
        check('遗计：集火目标手牌厚度不足时，废牌也优先补给他',
            pickYijiReceiverByNeed(s, 3, Faction.WARM, [junk.id]) === 5)
    }
    {
        const guojiaSelf = createGeneralInstance(getGeneralById('guojia')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
        const sunquanAlly = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
        for (const g of [guojiaSelf, sunquanAlly]) {
            g.hand = [
                card('yj-self-' + g.generalId + '1', BasicCardName.DODGE, CardSuit.HEART, 2),
                card('yj-self-' + g.generalId + '2', BasicCardName.PEACH, CardSuit.HEART, 3),
            ]
        }
        const junk = card('yj-self-junk', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 3,
            CardCategory.TRICK, { trickType: 'instant' })
        const slash = card('yj-self-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const horse = card('yj-self-horse', EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
        check('遗计：废牌不留给没有用牌能力的郭嘉自己',
            pickYijiReceiver([guojiaSelf, sunquanAlly], 0, Faction.WARM, { cards: [junk] }) === 1)
        check('遗计：郭嘉能用的杀/距离可以留给自己',
            pickYijiReceiver([guojiaSelf, sunquanAlly], 0, Faction.WARM, { cards: [slash, horse] }) === 0)
        const hurt = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
        const healthy = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
        hurt.hp = 2
        for (const g of [hurt, healthy]) {
            g.hand = [card('yj-dodge-' + g.hp, BasicCardName.ATTACK, CardSuit.SPADE, 6)]
        }
        const dodge = card('yj-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
        check('遗计：缺闪的残血队友优先拿到【闪】',
            pickYijiReceiver([guojiaSelf, hurt, healthy], 0, Faction.WARM, { cards: [dodge] }) === 1)
    }
    const hurt = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    hurt.hp = 1
    const healthy = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    const peach = card('need-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    check('残血队友更需要桃', cardNeedScore(hurt, peach) > cardNeedScore(healthy, peach),
        `${cardNeedScore(hurt, peach)} vs ${cardNeedScore(healthy, peach)}`)

    const kong = createGeneralInstance(getGeneralById('zhugeliang')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    kong.hand = []
    check('空手诸葛亮不接牌（保住空城）', cardNeedScore(kong, peach) < -50)
    check('只有空城队友时宁可不给牌',
        bestGiftTargetByNeed([{ g: kong, index: 0 }], peach, 'sunquan') === undefined)

    const noArmor = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    noArmor.hp = 1
    const armored = createGeneralInstance(getGeneralById('sunquan')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    armored.equip.armor = card('need-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const armorGift = card('need-armor-gift', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('缺防具的残血队友更需要防具',
        cardNeedScore(noArmor, armorGift) > cardNeedScore(armored, armorGift))

    const huatuo = createGeneralInstance(getGeneralById('huatuo')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    check('华佗更想要红牌',
        cardNeedScore(huatuo, card('need-red', BasicCardName.DODGE, CardSuit.HEART, 2))
        > cardNeedScore(huatuo, card('need-black', BasicCardName.DODGE, CardSuit.SPADE, 2)))

    // 单回合演练：指定技能持有者作为行动角色
    const skillTurn = (generalId: string, hand: any[], setup?: (s: any) => void) => {
        const s = createLocalMatch(Faction.COOL, 41)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            createGeneralInstance(getGeneralById(generalId)!, AI_PLAYER_ID, Faction.WARM, roles[1]),
            createGeneralInstance(getGeneralById('caocao')!, AI_PLAYER_ID, Faction.WARM, roles[0]),
            createGeneralInstance(getGeneralById('zhenji')!, AI_PLAYER_ID, Faction.WARM, roles[2]),
            ...['sunquan', 'huatuo', 'zhenji'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('k' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
        }
        s.generals[0].hand = hand
        setup?.(s)
        aiAct(s, AI_PLAYER_ID)
        return s.log.map((l) => l.text).join(' || ')
    }

    check('制衡会先把废牌换掉', skillTurn('sunquan', [
        card('z1', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]).includes('制衡'))
    check('刘备受伤时会用仁德换回血', skillTurn('liubei', [
        card('z2', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('z3', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2, CardCategory.TRICK, { trickType: 'instant' }),
    ], (s) => {
        s.generals[0].hp = 2
    }).includes('仁德'))
}

console.log('[刘备仁德]')
{
    const rendeMatch = (hand: any[], setup?: (s: any) => void) => {
        const s = createLocalMatch(Faction.COOL, 43)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['liubei', 'huatuo', 'machao'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['caocao', 'zhenji', 'xiahoudun'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.attackUsedThisTurn = 0
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('rd-k' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
        s.generals[0].hand = hand
        s.generals[1].hand = [
            card('rd-a1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('rd-a2', BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        s.generals[2].hand = [
            card('rd-b1', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('rd-b2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        ]
        setup?.(s)
        return s
    }
    const rendeLog = (s: any) => s.log.map((l: any) => l.text).join(' | ')
    const junk = (id: string, suit: CardSuit, rank: number) =>
        card(id, TrickCardName.BORROW_SWORD, suit, rank, CardCategory.TRICK, { trickType: 'instant' as any })
    const junk2 = (id: string, suit: CardSuit, rank: number) =>
        card(id, TrickCardName.FIRE_ATTACK, suit, rank, CardCategory.TRICK, { trickType: 'instant' as any })

    {
        const s = rendeMatch([
            card('rd-o1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('rd-o2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
            card('rd-o3', BasicCardName.DODGE, CardSuit.CLUB, 4),
            card('rd-o4', BasicCardName.PEACH, CardSuit.HEART, 5),
            card('rd-o5', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
        ])
        const plan = rendeOpportunity(s.generals[0], [s.generals[1], s.generals[2]], false, {
            state: s, selfIndex: 0, allyIndices: [1, 2],
        })
        check('刘备手牌超过体力（hand>hp）时会触发仁德避免弃牌',
            plan.trigger && plan.wantRelief, JSON.stringify(plan))
        aiAct(s, AI_PLAYER_ID)
        check('刘备因溢出用仁德后不会把牌全部送空',
            rendeLog(s).includes('仁德') && s.generals[0].hand.length >= 1, rendeLog(s))
    }

    {
        const s = rendeMatch([junk('rd-f1', CardSuit.SPADE, 3), junk2('rd-f2', CardSuit.HEART, 4)], (st) => {
            st.generals[1].hp = 2
        })
        const plan = rendeOpportunity(s.generals[0], [s.generals[1], s.generals[2]], false, {
            state: s, selfIndex: 0, allyIndices: [1, 2],
        })
        check('刘备不是集火目标时，会识别被集火且手牌厚度不足的队友',
            plan.trigger && plan.focusAllyIndex === 1, JSON.stringify(plan))
        aiAct(s, AI_PLAYER_ID)
        check('刘备会给被集火且手牌薄的队友补牌，废牌也用于抵挡拆顺',
            rendeLog(s).includes('仁德') && s.generals[1].hand.length === 3,
            `hands=${[0, 1, 2].map((i) => s.generals[i].hand.length).join(',')} log=${rendeLog(s)}`)
    }

    {
        const s = rendeMatch([
            junk('rd-d1', CardSuit.SPADE, 3),
            junk2('rd-d2', CardSuit.HEART, 4),
            card('rd-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        ], (st) => {
            st.generals[1].hand = []
            st.generals[1].hp = 2
        })
        aiAct(s, AI_PLAYER_ID)
        check('刘备会按缺牌需求把【闪】交给缺闪的队友',
            rendeLog(s).includes('仁德') && s.generals[1].hand.some((c: any) => c.id === 'rd-dodge'),
            `receiver=${s.generals[1].hand.map((c: any) => c.id).join(',')} log=${rendeLog(s)}`)
    }

    {
        const s = rendeMatch([
            card('rd-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('rd-p2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        ], (st) => {
            st.generals[1].hand = []
            st.generals[1].hp = 1
        })
        aiAct(s, AI_PLAYER_ID)
        check('刘备按需分配仁德牌，桃不因牌名被特殊排除',
            rendeLog(s).includes('仁德') && s.generals[1].hand.some((c: any) => c.name === BasicCardName.PEACH),
            `receiver=${s.generals[1].hand.map((c: any) => c.name).join(',')} log=${rendeLog(s)}`)
    }

    {
        const s = rendeMatch([
            card('rd-l1', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: 'delayed' as any }),
            card('rd-l2', BasicCardName.DODGE, CardSuit.CLUB, 2),
        ], (st) => {
            st.generals[1].hand = [
                card('rd-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
                card('rd-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
                card('rd-h3', BasicCardName.DODGE, CardSuit.HEART, 4),
            ]
            st.generals[2].hand = [
                card('rd-m1', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
                card('rd-m2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                card('rd-m3', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
            ]
        })
        const plan = rendeOpportunity(s.generals[0], [s.generals[1], s.generals[2]], false, {
            state: s, selfIndex: 0, allyIndices: [1, 2],
        })
        check('刘备识别下一位连续行动的队友并规划交付【乐不思蜀】',
            plan.trigger && plan.deferAllyIndex === 1 && plan.deferCardIds.includes('rd-l1'),
            JSON.stringify(plan))
        aiAct(s, AI_PLAYER_ID)
        check('刘备会把可后发使用的【乐不思蜀】仁德给下一位连续行动的队友',
            rendeLog(s).includes('仁德')
            && s.generals[1].hand.some((c: any) => c.id === 'rd-l1')
            && s.generals[0].hand.some((c: any) => c.id === 'rd-l2'),
            `self=${s.generals[0].hand.map((c: any) => c.id).join(',')} ally=${s.generals[1].hand.map((c: any) => c.id).join(',')} log=${rendeLog(s)}`)
    }
}

console.log('[战略]')
{
    const fresh = () => {
        const s = build(['guojia', 'huatuo', 'xiahoudun'], ['sunquan', 'caocao', 'zhenji'])
        s.log = []
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
        }
        return s
    }
    const s1 = fresh()
    check('集火目标优先敌方主帅', analyzeStrategy(s1, AI_PLAYER_ID).focusIndex === 4,
        `focus=${analyzeStrategy(s1, AI_PLAYER_ID).focusIndex}`)

    const s2 = fresh()
    s2.generals[3].hp = 1
    s2.generals[4].hand = [
        card('h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('h2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('h3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    check('残血目标优先于满血主帅', analyzeStrategy(s2, AI_PLAYER_ID).focusIndex === 3,
        `focus=${analyzeStrategy(s2, AI_PLAYER_ID).focusIndex}`)

    const s3 = fresh()
    const enemyName = getGeneralById(s3.generals[4].generalId)?.name ?? ''
    const allyName = getGeneralById(s3.generals[1].generalId)?.name ?? ''
    s3.log.push({ timestamp: 0, text: `【${enemyName}】对【${allyName}】使用了【杀】` })
    s3.log.push({ timestamp: 0, text: `【${allyName}】受到 1 点伤害，剩余 3/4` })
    const pressed = analyzeStrategy(s3, AI_PLAYER_ID)
    check('能看出对手在针对谁', pressed.pressureIndex === 1 && pressed.pressure[1] >= 3,
        `pressure=${pressed.pressure.join(',')}`)

    const s4 = fresh()
    for (const g of s4.generals.slice(3)) {
        g.hand = [card('x' + g.generalId, BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        g.hand.push(card('y' + g.generalId, BasicCardName.DODGE, CardSuit.HEART, 8))
        g.hand.push(card('z' + g.generalId, BasicCardName.DODGE, CardSuit.HEART, 9))
    }
    check('对手攒牌时判定为保守局面', analyzeStrategy(s4, AI_PLAYER_ID).enemySaving === true,
        `saving=${analyzeStrategy(s4, AI_PLAYER_ID).enemySaving}`)

    // 结构化事件替代中文正则：文案少一个“了”也不会让统计静默失效，
    // 解析口径只剩 log-meta 一处，这里不再自己维护正则
    const foeName = getGeneralById(s3.generals[4].generalId)?.name ?? ''
    const allyNameS = getGeneralById(s3.generals[1].generalId)?.name ?? ''
    const s5 = fresh()
    s5.log.push({ timestamp: 0, text: `【${foeName}】对【${allyNameS}】使用【杀】` })
    check('文案改字后仍能统计（走结构化事件）',
        analyzeStrategy(s5, AI_PLAYER_ID).pressure[1] >= 1,
        analyzeStrategy(s5, AI_PLAYER_ID).pressure.join(','))

    // 窗口按「出手 / 受伤」事件计数：后面堆 200 条结算明细，早先的出手不能被挤掉
    const s6 = fresh()
    s6.log.push({ timestamp: 0, text: `【${foeName}】对【${allyNameS}】使用了【杀】` })
    for (let i = 0; i < 200; i++) s6.log.push({ timestamp: 0, text: `【${allyNameS}】摸了两张牌` })
    check('结算明细再多也不把出手挤出窗口',
        analyzeStrategy(s6, AI_PLAYER_ID).pressure[1] >= 1,
        analyzeStrategy(s6, AI_PLAYER_ID).pressure.join(','))

    // 同名武将无法从日志文本判定归属：宁可这条不算，也不能算到另一个同名的人头上
    const s7 = fresh()
    s7.generals[4].generalId = s7.generals[1].generalId
    const dupName = getGeneralById(s7.generals[4].generalId)?.name ?? ''
    s7.log.push({ timestamp: 0, text: `【${dupName}】对【${allyNameS}】使用了【杀】` })
    check('同名武将的出手不计入任何一方',
        analyzeStrategy(s7, AI_PLAYER_ID).pressure.every((v) => v === 0),
        analyzeStrategy(s7, AI_PLAYER_ID).pressure.join(','))

    // 写日志侧现在直接给座位：引擎知道是谁在出牌，就不该再让读侧靠名字反查。
    // 这条与上一条配对——同样的同名局面，带座位线索时必须算对，不带才丢弃。
    const s8 = fresh()
    s8.generals[4].generalId = s8.generals[1].generalId
    addLog(s8, `【${dupName}】对【${allyNameS}】使用了【杀】`, {
        visual: 'use', actorSeat: 4, targetSeats: [1], cardName: '杀',
    })
    check('带座位线索时同名武将也能正确统计',
        analyzeStrategy(s8, AI_PLAYER_ID).pressure[1] === 1,
        analyzeStrategy(s8, AI_PLAYER_ID).pressure.join(','))

    // 暖二连 / 冷四连的接力账本：上回合的出手不能算成本回合的进度，
    // 否则第二个出手者会一直叠同一个目标而不去补刀
    const s9 = fresh()
    s9.roundState = { ...s9.roundState, roundNumber: 2 }
    const useAt = (round: number, targetSeat: number) => ({
        timestamp: 0,
        text: `【${foeName}】对【${allyNameS}】使用了【杀】`,
        meta: { visual: 'use' as const, actorSeat: 0, targetSeats: [targetSeat], cardName: '杀', round },
    })
    s9.log.push(useAt(1, 4), useAt(1, 4), useAt(2, 3))
    const commit = analyzeStrategy(s9, AI_PLAYER_ID).teamCommitment
    check('接力账本只统计本回合', commit[3] === 1 && commit[4] === 0, commit.join(','))

    // 旧日志没有回合号：退回旧口径，不把接力一刀切掉
    const s10 = fresh()
    s10.log.push({
        timestamp: 0,
        text: `【${foeName}】对【${allyNameS}】使用了【杀】`,
        meta: { visual: 'use' as const, actorSeat: 0, targetSeats: [4], cardName: '杀' },
    })
    check('没有回合号的旧日志仍计入', analyzeStrategy(s10, AI_PLAYER_ID).teamCommitment[4] === 1)
}

console.log('[斩杀期望]')
{
    check('三层响应：任一层必挡就是 0',
        landChance(1, 0, 0) === 0 && landChance(0, 1, 0) === 0 && landChance(0, 0, 1) === 0)
    check('三层响应按独立近似连乘', landChance(0.5, 0.5, 0) === 0.25 && landChance(0.2, 0.1, 0.5) === 0.36,
        `cross=${landChance(0.2, 0.1, 0.5)}`)
    check('越界概率按 0/1 截断', landChance(-1, 2, 0) === 0 && landChance(0, 0, 0) === 1)

    const s = build(['guojia', 'huatuo', 'xiahoudun'], ['sunquan', 'caocao', 'zhenji'])
    for (const g of s.generals) {
        g.hand = []
        g.hp = g.maxHp
    }
    check('空手时桃救与无懈都是 0',
        rescueChance(s, AI_PLAYER_ID, 5) === 0 && enemyNegateChance(s, AI_PLAYER_ID) === 0)
    // 明牌按 1 计：只要有一条必挡的响应，兑现概率就归零
    const peach = card('x-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    s.generals[5].hand = [peach]
    rememberCards(s, 5, [peach], 'checks')
    check('明牌桃让救援概率确定为 1', rescueChance(s, AI_PLAYER_ID, 5) === 1,
        `rescue=${rescueChance(s, AI_PLAYER_ID, 5)}`)
    const negate = card('x-negate', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK, { trickType: 'instant' })
    s.generals[4].hand = [negate]
    rememberCards(s, 4, [negate], 'checks')
    const trick = responseOdds(s, AI_PLAYER_ID, 5, { block: 0, trick: true })
    check('锦囊斩杀被明牌无懈挡下即为 0', trick.land === 0 && trick.negate === 1, JSON.stringify(trick))
    const slash = responseOdds(s, AI_PLAYER_ID, 5, { block: 1 })
    check('杀被闪挡下时斩杀期望为 0', slash.land === 0 && slash.negate === 0, JSON.stringify(slash))
    s.generals[5].hand = []
    check('明牌离手后不再计入', rescueChance(s, AI_PLAYER_ID, 5) === 0,
        `rescue=${rescueChance(s, AI_PLAYER_ID, 5)}`)
}

console.log('[评分]')
{
    const est = estimateAction({ preset: 50, gain: 12, risk: 4, strategic: 6 })
    check('动作评分 = 预设 + 收益 - 风险 + 战略', est.immediate === 64, est)
    check('预设优先级取基础分',
        presetPriority('draw_two') === 90 && presetPriority('slash') === 50,
        `${presetPriority('draw_two')}/${presetPriority('slash')}`)
    check('技能与装备走兜底预设分',
        presetPriority('skill:kurou') === 60 && presetPriority('equip_weapon') === 30)
    const peers = [
        { immediate: 60, plans: ['burst' as const] },
        { immediate: 40, plans: ['burst' as const] },
        { immediate: 30, plans: ['value' as const] },
    ]
    const turn = turnValueOf(50, ['burst'], peers)
    // 只有比自己低的同伴才算后续：60 分那条是前置，在它自己那一轮计价
    check('回合总收益只计更低的同计划后续',
        Math.abs(turn - (50 + 0.35 * (0.85 * 40 + 0.5 * 30))) < 1e-9, turn)
    check('更高分的同伴不当作自己的后续',
        turnValueOf(50, ['burst'], [{ immediate: 60, plans: ['burst'] }]) === 50)
    check('同分同伴不互相抬分',
        turnValueOf(50, ['burst'], [{ immediate: 50, plans: ['burst'] }]) === 50)
    check('低于门槛的动作不参与评分',
        viableActions([{ score: 19 }, { score: 20 }], 20).length === 1)
    check('没有后续动作时回合收益等于即时价值',
        turnValueOf(50, ['burst'], []) === 50)
}

console.log('[目标]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    const allies = s.generals.map((g, index) => ({ g, index })).filter(({ index }) => index < 3)
    const enemies = s.generals.map((g, index) => ({ g, index })).filter(({ index }) => index >= 3)
    s.generals[0].judgeZone.push(card('jm1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' }))
    const breakDelayed = detectObjective({
        focusIndex: 4, allies, enemies, plans: [], killWindow: false, commanderKill: false,
    })
    check('队友被贴乐 → 先解除延时',
        breakDelayed?.kind === 'break-ally-delayed' && breakDelayed.targetIndex === 0, breakDelayed)
    s.generals[0].judgeZone = []
    const kill = detectObjective({
        focusIndex: 4, allies, enemies, plans: [], killWindow: true, commanderKill: true,
    })
    check('敌方主帅可斩杀 → 集火核心',
        kill?.kind === 'focus-core' && kill.priority === 120, kill)
    const limit = detectObjective({
        focusIndex: 3, allies, enemies, killWindow: false, commanderKill: false,
        plans: [{ index: 4, rawDamage: 2, damage: 2, skillDamage: 0, reachesCommander: true,
            actsThisRound: true, threat: 20 }],
    })
    check('高威胁敌人即将行动 → 先限制',
        limit?.kind === 'limit-enemy-next' && limit.targetIndex === 4, limit)
}

console.log('[预测]')
{
    const s = createLocalMatch(Faction.COOL, 41)
    s.phase = GamePhase.PLAYING
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['zhenji', 'guojia', 'caocao'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['zhenji', 'guojia', 'caocao'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    for (const g of s.generals) {
        g.hand = []
        g.hasActed = true
    }
    s.generals[0].hasActed = false
    s.generals[3].hasActed = false
    // 剩余行动数：为后续回合的取舍提供依据
    const view = teamView(s, AI_PLAYER_ID)
    check('统计双方剩余行动数', view.ourRemainingTurns === 1 && view.enemyRemainingTurns === 1, view)
    const slash = card('x1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    // 空手目标：没有闪，必中
    check('空手目标挡不住杀', Math.abs(predictSlash(s.generals[3], slash).hitChance - 1) < 0.001)
    // 八卦阵：仍有一半概率判红
    s.generals[3].equip.armor = card('a1', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const withBagua = predictSlash(s.generals[3], slash)
    check('八卦阵给空手目标一半的防御', Math.abs(withBagua.hitChance - 0.5) < 0.01, withBagua)
    // 青釭剑无视防具
    check('青釭剑无视八卦阵',
        Math.abs(predictSlash(s.generals[3], slash, { ignoresArmor: true }).hitChance - 1) < 0.001)
    // 藤甲挡普通杀
    s.generals[3].equip.armor = card('a2', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('藤甲让普通杀失效', predictSlash(s.generals[3], slash).hitChance === 0)
    // 藤甲同样免疫普通伤害属性的冰杀/刺杀（不能只认牌名 ATTACK）
    const iceSlash = card('x2', BasicCardName.ICE_SLASH, CardSuit.SPADE, 8)
    check('藤甲让普通伤害属性的冰杀失效', predictSlash(s.generals[3], iceSlash).hitChance === 0)
    // 属性杀也必须计入 teamView.slashes（统计的是全部杀牌，不是只有普通杀）
    s.generals[0].hand = [card('fs1', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)]
    check('teamView.slashes 统计属性杀', teamView(s, AI_PLAYER_ID).slashes === 1)
    s.generals[0].hand = []
    s.generals[3].equip.armor = undefined
    // 八卦阵判据只有一份（card-utils.hasBaguaArmor）：装备优先，无防具才看卧龙八阵（界卧龙同样走基础 id 归一）
    const bazhen = createGeneralInstance(getGeneralById('wolong_jie')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    check('八阵：无防具时视为装备八卦阵', hasBaguaArmor(bazhen))
    bazhen.equip[EquipSlot.ARMOR] = card('a3', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('八阵：防具位有别的防具时不视为八卦阵', !hasBaguaArmor(bazhen))
    const plainGeneral = createGeneralInstance(getGeneralById('huatuo')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    check('无八阵无防具：不能靠判定挡闪', !hasBaguaArmor(plainGeneral))

    // 群体锦囊：敌方空手、己方有闪时净收益为正
    // （己方手牌对 AI 是明的，这里必须真的给闪；旧写法靠“队友手牌未知”的近似蒙混过关）
    for (const g of s.generals.slice(3)) g.hand = []
    for (let i = 0; i < 3; i++) {
        s.generals[i].hand.push(card('d' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    }
    const aoe = predictAoe(s, AI_PLAYER_ID, 'arrows')
    check('万箭齐发在敌方空手、己方有闪时净赚', aoe.net > 0.5, aoe)

    // 改判将：同阵营有鬼才时延时锦囊成功率下降
    const before = delayedSuccessChance(s, s.generals[3])
    s.generals[4] = createGeneralInstance(getGeneralById('simayi')!, HUMAN_PLAYER_ID, Faction.COOL, roles[1])
    s.generals[4].hand = [card('g1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    check('同阵营有鬼才时延时更难生效', delayedSuccessChance(s, s.generals[3]) < before,
        `${before} -> ${delayedSuccessChance(s, s.generals[3])}`)

    // 群体锦囊净收益预测必须与 evaluateAoe 共用免疫表（祝融巨象免疫南蛮）
    for (const g of s.generals) g.hand = []
    const barbCard = card('barb', TrickCardName.BARBARIANS, CardSuit.SPADE, 7)
    const plainBarbLoss = predictAoe(s, AI_PLAYER_ID, 'barbarians', barbCard).enemyLoss
    s.generals[3] = createGeneralInstance(getGeneralById('zhurong_jie')!, HUMAN_PLAYER_ID, Faction.COOL, roles[0])
    const zhurongBarbLoss = predictAoe(s, AI_PLAYER_ID, 'barbarians', barbCard).enemyLoss
    check('南蛮净收益预测尊重祝融巨象免疫', zhurongBarbLoss < plainBarbLoss,
        `${plainBarbLoss} -> ${zhurongBarbLoss}`)

    // 施放者本人不是群体锦囊的目标：己方除施放者外都有杀时，不能因为施放者没杀而扣己方 1 点。
    for (const g of s.generals) g.hand = []
    s.activeGeneralIndex = 0
    for (let i = 0; i < s.generals.length; i++) {
        if (i !== 0 && s.generals[i].faction === s.generals[0].faction) {
            s.generals[i].hand.push(card(`sl${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7))
        }
    }
    const selfOnly = predictAoe(s, AI_PLAYER_ID, 'barbarians', barbCard)
    check('群体锦囊不把施放者本人算作己方目标', selfOnly.allyLoss === 0 && selfOnly.net === selfOnly.enemyLoss,
        selfOnly)
}

console.log('[判定概率按未知牌池花色密度（suit_density_judge，取自 noname-ai deckPredict）]')
{
    // ① poolView.suitRate：牌堆四色均分（DECK_SUIT_RATIO）× 大小，扣掉已公开的同花色牌
    const sd = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'machao', 'zhenji'], 421)
    for (const g of sd.generals) g.hand = []
    const basePool = poolView(sd, AI_PLAYER_ID)
    check('花色密度：空手开局四色各约 1/4',
        Math.abs(basePool.suitRate(CardSuit.HEART) - 0.25) < 0.02
        && Math.abs(basePool.suitRate(CardSuit.CLUB) - 0.25) < 0.02,
        `${basePool.suitRate(CardSuit.HEART)} / ${basePool.suitRate(CardSuit.CLUB)}`)

    // 弃牌堆亮出 26 张♥ → 未知牌池里♥密度被压到♣之下，四色剩余之和仍覆盖未知牌池
    sd.discard.push(...Array.from({ length: 26 }, (_, i) =>
        card('sdh' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1)))
    const heartPool = poolView(sd, AI_PLAYER_ID)
    check('花色密度：26 张已见♥把♥密度压到♣之下',
        heartPool.suitRate(CardSuit.HEART) < heartPool.suitRate(CardSuit.CLUB) - 0.1,
        `${heartPool.suitRate(CardSuit.HEART)} vs ${heartPool.suitRate(CardSuit.CLUB)}`)
    const suitSum = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
        .reduce((sum, suit) => sum + heartPool.suitLeft(suit), 0)
    check('花色密度：四色剩余张数之和≈未知牌池张数',
        Math.abs(suitSum - heartPool.unseen) <= 4, `${suitSum} vs ${heartPool.unseen}`)

    const sdTarget = sd.generals[3]  // 暖方孙权：无改判将
    const plain = delayedSuccessChance(sd, sdTarget, { kind: 'overindulgence', playerId: AI_PLAYER_ID })
    check('suit_density_judge 默认关：延时生效率仍按 1/4 解除（=0.75）',
        !experimentOn(Faction.COOL, 'suit_density_judge') && Math.abs(plain - 0.75) < 1e-9, plain)

    loadPatchBank({ cool: { id: 'suit-density-judge', rules: [], experiments: { suit_density_judge: true } } })
    const denseLeo = delayedSuccessChance(sd, sdTarget, { kind: 'overindulgence', playerId: AI_PLAYER_ID })
    const denseSupply = delayedSuccessChance(sd, sdTarget, { kind: 'supply_shortage', playerId: AI_PLAYER_ID })
    check('suit_density_judge：♥被亮空后乐不思蜀更容易生效（= 1 − ♥密度）',
        denseLeo > plain + 0.05 && Math.abs(denseLeo - (1 - heartPool.suitRate(CardSuit.HEART))) < 1e-9,
        `${plain} -> ${denseLeo}`)
    check('suit_density_judge：兵粮寸断看♣，走自己的花色密度（= 1 − ♣密度）',
        Math.abs(denseSupply - (1 - heartPool.suitRate(CardSuit.CLUB))) < 1e-9 && denseSupply < 0.75,
        denseSupply)

    // 改判将：手牌数固定时，解除花色越稀薄 → 鬼才越难拿到♥ → 延时越容易生效
    sd.generals[4] = createGeneralInstance(getGeneralById('simayi')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
    sd.generals[4].hand = Array.from({ length: 4 }, (_, i) =>
        card('sdg' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 13) + 1))
    loadPatchBank(null)
    const helperPlain = delayedSuccessChance(sd, sdTarget, { kind: 'overindulgence', playerId: AI_PLAYER_ID })
    loadPatchBank({ cool: { id: 'suit-density-judge', rules: [], experiments: { suit_density_judge: true } } })
    const helperDense = delayedSuccessChance(sd, sdTarget, { kind: 'overindulgence', playerId: AI_PLAYER_ID })
    check('suit_density_judge：有鬼才时♥越稀薄，改判越难、延时越容易生效',
        helperDense > helperPlain + 0.03, `${helperPlain} -> ${helperDense}`)
    check('suit_density_judge：不给 playerId 的旧调用不受开关影响（仍 0.25 / 0.75^n）',
        Math.abs(delayedSuccessChance(sd, sdTarget) - (1 - (1 - 0.75 * Math.pow(0.75, 4)))) < 1e-9,
        delayedSuccessChance(sd, sdTarget))
    loadPatchBank(null)
}

console.log('[群体锦囊的执行路径]')
{
    // 万箭/南蛮的目标由引擎内部展开，legal-actions 对它们返回空 targets。
    // 曾经 use() 把「空目标」一律当成缺目标拒掉，于是这两张牌能报价、却永远打不出去
    // （51000 起的 60 局里万箭/南蛮各 0 次使用）。这里锁住「报价 → 真正执行」整条链路。
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'machao', 'zhenji'], 412)
    s.generals = s.generals.map((g) => Object.assign(g, { hasActed: true }))
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    for (const g of s.generals) {
        g.hand = []
        g.hp = g.maxHp
    }
    s.generals[1].hasActed = false
    s.generals[1].hand = [card('exe-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)]
    // 敌方主帅 1 体力、空手：这一发万箭就是直接结束对局的一击
    s.generals[4].hp = 1
    s.generals[4].hand = []
    for (const i of [3, 5]) s.generals[i].hand = []

    const info = cardUseInfo(s, AI_PLAYER_ID, 'exe-arrows')
    check('万箭的空目标是合法用法，不是缺目标',
        info.usable && info.targets.length === 0, info)

    check('打死敌方主帅会结束对局，打死边锋不会',
        killEndsGame(s, 4) && !killEndsGame(s, 3))

    const options = listPlayOptions(s, AI_PLAYER_ID)
    const arrowsOption = options.find((o) => o.key === 'arrows')
    check('能斩杀主帅时万箭进入候选', !!arrowsOption,
        options.map((o) => o.key).join('/'))

    // 修复前这里恒为 false：use() 的 DAMAGE_TRICK_NAMES 空目标拦截在引擎之前就返回了
    const played = runPlayOption(s, AI_PLAYER_ID, arrowsOption?.id ?? 'o1')
    check('万箭候选能真正打出（不是永远失败的死候选）', played,
        s.log.map((l) => l.text).join(' || '))
    // 伤害要经过响应队列才结算，这一刻只校验「牌真的出出去了」：离手 + 留下使用记录
    check('打出后牌已离手并留下使用记录',
        !s.generals[1].hand.some((c) => c.id === 'exe-arrows')
            && s.log.some((l) => l.text.includes('万箭齐发')),
        s.log.map((l) => l.text).join(' || '))
}

console.log('[群体锦囊的斩杀门槛]')
{
    // 满血敌方主帅并不构成“这一发结束对局”：旧判定只问 killEndsGame 与“可能没闪”，
    // 不看体力，于是任何 AOE 都能拿到 +120 的斩杀保底分（自对弈 seed 4003 step 42：
    // 敌方主帅 3 血仍被当作可斩杀，万箭打伤两名队友换 1 点敌方伤害）。
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'machao', 'zhenji'], 414)
    s.generals = s.generals.map((g) => Object.assign(g, { hasActed: true }))
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    for (const g of s.generals) {
        g.hand = []
        g.hp = g.maxHp
    }
    s.generals[1].hasActed = false
    s.generals[1].hand = [card('gate-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)]
    // 另外两名敌人有明闪，己方无人有闪：这一发只伤队友
    for (const i of [3, 5]) {
        s.generals[i].hand = [card('gate-dodge' + i, BasicCardName.DODGE, CardSuit.HEART, 2)]
        rememberCards(s, i, s.generals[i].hand, '检查')
    }
    const gateOptions = listPlayOptions(s, AI_PLAYER_ID)
    check('满血敌方主帅不触发 AOE 斩杀保底', !gateOptions.some((o) => o.key === 'arrows'),
        gateOptions.map((o) => `${o.key}:${o.score}`).join('/'))
}

console.log('[伤害价值]')
{
    const arrows = card('damage-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
    const s = build(['guojia', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'caocao'])
    // 卖血将满血时想吃伤害，普通将没有换血动机
    check('满血郭嘉愿意用血换遗计', damageAppetite(s.generals[3]) >= 0.5, damageAppetite(s.generals[3]))
    check('满血甄姬没有换血意愿', damageAppetite(s.generals[4]) === 0)
    s.deck = [card('damage-deck', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const guojia = damageSeverity(s.generals[3], { state: s, source: s.generals[0] })
    const zhenji = damageSeverity(s.generals[4], { state: s, source: s.generals[0] })
    check('卖血将的 1 点伤害价值更低', guojia < zhenji, `${guojia} vs ${zhenji}`)

    for (const g of s.generals.slice(3)) g.hand = []
    for (let i = 0; i < 3; i++) {
        s.generals[i].hand = [card('damage-dodge' + i, BasicCardName.DODGE, CardSuit.HEART, 2)]
    }
    const aoe = evaluateAoe(s, AI_PLAYER_ID, 'arrows', arrows, 0)
    check('AOE 不把施放者自己算成目标', aoe.targets.length === 5, aoe.targets.length)
    check('AOE 敌方全空手、己方有闪时团队净赚', aoe.net === 3 && aoe.score > 0, aoe)
    check('AOE 命中卖血将的收益被折减', aoe.targets.find((t) => t.index === 3)!.severity < 14)

    // 己方主帅可能被打进濒死：必须给 local-ai 一个明确的否决信号
    s.generals[1].hand = []
    s.generals[1].hp = 1
    const risky = evaluateAoe(s, AI_PLAYER_ID, 'arrows', arrows, 0)
    check('己方主帅会被 AOE 打死时给出否决信号', risky.ownCommanderLethal > 0.99, risky.ownCommanderLethal)

    // 藤甲免疫万箭
    const vineState = build(['guojia', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'caocao'])
    for (const g of vineState.generals.slice(3)) g.hand = []
    for (const g of vineState.generals.slice(3)) {
        g.equip.armor = card('vine-' + g.generalId, EquipmentCardName.VINE, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    }
    const vined = evaluateAoe(vineState, AI_PLAYER_ID, 'arrows', arrows, 0)
    check('藤甲目标免疫 AOE', vined.targets.filter((t) => !t.ally).every((t) => t.immune && t.hitChance === 0),
        vined.targets)
    for (const g of vineState.generals) {
        g.equip.armor = card('vine-all-' + g.generalId, EquipmentCardName.VINE, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    }
    check('全员免疫时标记 allImmune',
        evaluateAoe(vineState, AI_PLAYER_ID, 'arrows', arrows, 0).allImmune)

    // 龙胆把【杀】当【闪】：明牌有杀时南蛮必被挡
    const longdanState = build(['zhaoyun_jing', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'caocao'])
    for (const g of longdanState.generals.slice(3)) g.hand = []
    longdanState.generals[3].hand = [card('longdan-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    rememberCards(longdanState, 3, longdanState.generals[3].hand, '检查')
    const barbarians = card('damage-barb', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK)
    const longdan = evaluateAoe(longdanState, AI_PLAYER_ID, 'barbarians', barbarians, 0)
    check('龙胆把杀当闪挡住南蛮',
        longdan.targets.find((t) => t.index === 3)!.hitChance === 0, longdan.targets)

    // 龙胆把雷杀当【闪】：明牌有雷杀时万箭同样必被挡
    const longdanArrowState = build(['zhaoyun_jing', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'caocao'])
    for (const g of longdanArrowState.generals.slice(3)) g.hand = []
    longdanArrowState.generals[3].hand = [card('longdan-thunder', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 7)]
    rememberCards(longdanArrowState, 3, longdanArrowState.generals[3].hand, '检查')
    const arrowsLongdan = card('damage-arrows-ld', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
    const longdanArrow = evaluateAoe(longdanArrowState, AI_PLAYER_ID, 'arrows', arrowsLongdan, 0)
    check('龙胆把雷杀当闪挡住万箭',
        longdanArrow.targets.find((t) => t.index === 3)!.hitChance === 0, longdanArrow.targets)
}

console.log('[伤害点数]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 406)
    s.deck = [card('dmgd', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const guojia = s.generals[3]
    const yiji1 = damageTriggerValue(guojia, { state: s, source: s.generals[0], amount: 1 })
    const yiji2 = damageTriggerValue(guojia, { state: s, source: s.generals[0], amount: 2 })
    check('遗计按伤害点数结算', yiji2 === yiji1 * 2, `${yiji1} -> ${yiji2}`)
    const xiahou = s.generals[5]
    const ganglie1 = damageTriggerValue(xiahou, { state: s, source: s.generals[0], amount: 1 })
    const ganglie2 = damageTriggerValue(xiahou, { state: s, source: s.generals[0], amount: 2 })
    check('刚烈每次伤害只触发一次', ganglie1 === ganglie2 && ganglie1 > 0, `${ganglie1} vs ${ganglie2}`)

    const victim = s.generals[4]
    victim.equip.armor = card('sl-armor', EquipmentCardName.SILVER_LION, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('白银狮子把 2 点伤害压到 1', effectiveDamage(victim, { amount: 2 }) === 1,
        effectiveDamage(victim, { amount: 2 }))
    victim.equip.armor = card('vine-armor', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('藤甲受火焰伤害 +1', effectiveDamage(victim, { amount: 1, nature: 'fire' }) === 2,
        effectiveDamage(victim, { amount: 1, nature: 'fire' }))
    check('青釭剑无视藤甲加成',
        effectiveDamage(victim, { amount: 1, nature: 'fire', ignoresArmor: true }) === 1)
    victim.hp = 2
    check('2 点伤害打 2 体力主帅视为斩杀',
        damageSeverity(victim, { state: s, source: s.generals[0], amount: 2 }) === 500,
        damageSeverity(victim, { state: s, source: s.generals[0], amount: 2 }))

    // 受伤即得利：SP貂蝉【死志】摸二拼点；族荀彧【抚宁】本轮首次掉血可交牌回血，必须抵扣伤害价值。
    const t = build(['sunquan', 'huatuo', 'caocao'], ['diaochan_sp', 'xunyu_zu', 'zhenji'], 408)
    t.deck = [card('dmg-trigger-deck', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const spDiaochan = t.generals[0]
    const xunyuZu = t.generals[1]
    const sizhi = damageTriggerValue(spDiaochan, { state: t, source: t.generals[0], amount: 1 })
    const funing = damageTriggerValue(xunyuZu, { state: t, source: t.generals[0], amount: 1 })
    check('伤害价值：SP貂蝉【死志】与族荀彧【抚宁】计入受伤收益',
        sizhi >= 14 && funing >= 16, { sizhi, funing })
    xunyuZu.funingRound = t.roundSerial ?? 0
    check('伤害价值：族荀彧本轮已发动【抚宁】后不再抵扣',
        damageTriggerValue(xunyuZu, { state: t, source: t.generals[0], amount: 1 }) === 0)
}

{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 407)
    const attacker = s.generals[0]
    const target = s.generals[3]
    target.hand = []
    const plain = card('plain-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    attacker.equip.weapon = card('guding', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    check('古锭刀对空手目标伤害 +1', slashDamageAgainst(s, attacker, target, plain) === 2,
        slashDamageAgainst(s, attacker, target, plain))
    target.equip.armor = card('sl2', EquipmentCardName.SILVER_LION, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('白银狮子把古锭刀酒杀压回 1', slashDamageAgainst(s, attacker, target, plain) === 1,
        slashDamageAgainst(s, attacker, target, plain))
    attacker.equip.weapon = card('qinggang', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    check('青釭剑无视白银狮子', slashDamageAgainst(s, attacker, target, plain, 1) === 2,
        slashDamageAgainst(s, attacker, target, plain, 1))
}

{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 408)
    const source = s.generals[0]
    for (const i of [3, 4, 5]) s.generals[i].chained = true
    const enemyOnly = chainSplashValue(s, source, 3, 1, 'fire')
    s.generals[1].chained = true
    const withAlly = chainSplashValue(s, source, 3, 1, 'fire')
    check('铁索把火焰伤害传给其他横置敌人', enemyOnly > 0, enemyOnly)
    check('铁索连到己方时净收益下降', withAlly < enemyOnly, `${enemyOnly} -> ${withAlly}`)
}

console.log('[五谷与AOE]')
{
    // 自己受伤：五谷先拿桃
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 409)
    const self = s.generals[0]
    self.hp = 2
    self.hand = [card('hb-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.harvestPool = [
        card('hb-light', TrickCardName.LIGHTNING, CardSuit.SPADE, 6, CardCategory.TRICK),
        card('hb-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.pendingResponseQueue = [{ type: ResponseType.HARVEST_PICK, targetGeneralIndex: 0, context: {} } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('五谷：受伤时优先拿桃', self.hand.some((c) => c.id === 'hb-peach'),
        self.hand.map((c) => c.id).join(','))
}

{
    // 下家是队友且自己不需要：留需求牌给他，自己拿废牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 410)
    const self = s.generals[0]
    self.hp = self.maxHp
    self.hand = Array.from({ length: 4 }, (_, i) =>
        card('hb-junk' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const ally = s.generals[1]
    ally.hp = 2
    ally.hand = []
    s.harvestPool = [
        card('hb-light2', TrickCardName.LIGHTNING, CardSuit.SPADE, 6, CardCategory.TRICK),
        card('hb-peach2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.pendingResponseQueue = [{ type: ResponseType.HARVEST_PICK, targetGeneralIndex: 0, context: {} } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('五谷：把桃留给需要它的下家队友',
        self.hand.some((c) => c.id === 'hb-light2') && !self.hand.some((c) => c.id === 'hb-peach2'),
        self.hand.map((c) => c.id).join(','))
}

{
    // 郭嘉满血：宁可吃下万箭，换遗计两张牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 411)
    const guojia = s.generals[0]
    guojia.hp = 3
    const dodge = card('aoe-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    guojia.hand = [dodge]
    const arrows = card('aoe-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
    s.discard = [arrows]
    s.deck = [card('aoe-deck', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_DODGE,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, sourceCardId: arrows.id, trickCardName: TrickCardName.ARROWS },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('卖血将血量安全时硬吃 AOE', guojia.hp === 2 && guojia.hand.some((c) => c.id === 'aoe-dodge'),
        `hp=${guojia.hp} hand=${guojia.hand.map((c) => c.id).join(',')}`)
}

{
    // 普通将只有一张闪：不为一张万箭交光手牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhenji', 'guojia', 'xiahoudun'], 412)
    const zhenji = s.generals[0]
    zhenji.hp = 3
    const dodge = card('aoe-last-jink', BasicCardName.DODGE, CardSuit.HEART, 2)
    zhenji.hand = [dodge]
    const arrows = card('aoe-arrows2', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
    s.discard = [arrows]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_DODGE,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, sourceCardId: arrows.id, trickCardName: TrickCardName.ARROWS },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('最后一张关键牌不为 AOE 交出', zhenji.hp === 2 && zhenji.hand.some((c) => c.id === 'aoe-last-jink'),
        `hp=${zhenji.hp} hand=${zhenji.hand.map((c) => c.id).join(',')}`)
}

{
    // 利熏（李肃）：受到的伤害会被锁定技防止，AI 不交【杀】响应南蛮
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 413)
    const lisu = s.generals[0]
    lisu.hp = 3
    const slash = card('lx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    lisu.hand = [slash, card('lx-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('利熏：南蛮伤害会被防止，AI 不交【杀】',
        lisu.hp === 3 && lisu.hand.some(c => c.id === 'lx-slash')
        && s.pendingResponseQueue.length === 0,
        `hp=${lisu.hp} hand=${lisu.hand.map(c => c.id).join(',')} queue=${s.pendingResponseQueue.length}`)
}

{
    // 响应阶段的引擎支持转化（无谋 / 威临 / 竭勇）：AI 必须与 isCardUsableAsAttack 同步
    loadPatchBank({ cool: { id: 'no-respond-rollout', rules: [], experiments: { respond_rollout: false } } })
    const makeResponder = (id: string, seed: number) => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], seed)
        const g = createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, s.generals[0].seatRole)
        s.generals[0] = g
        g.hand = []
        return { s, g }
    }
    {
        const { s, g } = makeResponder('lvbu_shen', 417)
        g.maxHp = 5
        g.hp = 2
        const trick = card('wumou-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })
        g.hand = [trick, card('wumou-extra', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
        s.pendingResponseQueue = [{
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('神吕布无谋可用普通锦囊当杀响应南蛮', g.hp === 2 && g.hand.length === 1
            && s.pendingResponseQueue.length === 0,
            `hp=${g.hp} hand=${g.hand.map((c) => c.id).join(',')} queue=${s.pendingResponseQueue.length} log=${s.log.map((l: any) => l.text).join('|')}`)
    }
    {
        const { s, g } = makeResponder('guanyu_mou', 418)
        g.hp = 2
        g.maxHp = 4
        g.weilinColor = 'red'
        const peach = card('weilin-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
        g.hand = [peach, card('weilin-extra', BasicCardName.DODGE, CardSuit.SPADE, 4)]
        s.pendingResponseQueue = [{
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('谋关羽威临可用同色手牌当杀响应南蛮', g.hp === 2 && g.hand.length === 1
            && s.pendingResponseQueue.length === 0,
            `hp=${g.hp} hand=${g.hand.map((c) => c.id).join(',')} queue=${s.pendingResponseQueue.length} log=${s.log.map((l: any) => l.text).join('|')}`)
    }
    {
        const { s, g } = makeResponder('guanping_jie', 419)
        g.hp = 2
        g.maxHp = 4
        const red = card('jieyong-red', BasicCardName.PEACH, CardSuit.DIAMOND, 3)
        g.hand = [red, card('jieyong-black', BasicCardName.DODGE, CardSuit.SPADE, 4)]
        s.pendingResponseQueue = [{
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('界关平竭勇可用仅剩红牌当杀响应南蛮', g.hp === 2 && g.hand.length === 1
            && s.pendingResponseQueue.length === 0,
            `hp=${g.hp} hand=${g.hand.map((c) => c.id).join(',')} queue=${s.pendingResponseQueue.length} log=${s.log.map((l: any) => l.text).join('|')}`)
    }
    {
        const { s, g } = makeResponder('guanyu_sp', 421)
        g.hp = 2
        g.maxHp = 4
        const black = card('sp-wusheng-black', BasicCardName.PEACH, CardSuit.SPADE, 3)
        g.hand = [black, card('sp-wusheng-extra', BasicCardName.DODGE, CardSuit.HEART, 4)]
        s.pendingResponseQueue = [{
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('SP关羽武圣可用黑色手牌当杀响应南蛮', g.hp === 2 && g.hand.length === 1
            && s.pendingResponseQueue.length === 0,
            `hp=${g.hp} hand=${g.hand.map((c) => c.id).join(',')} queue=${s.pendingResponseQueue.length} log=${s.log.map((l: any) => l.text).join('|')}`)
    }
    {
        const { s, g } = makeResponder('zhaoyun_shen', 422)
        g.hp = 2
        g.maxHp = 2
        const diamond = card('longhun-diamond', BasicCardName.PEACH, CardSuit.DIAMOND, 3)
        g.hand = [diamond, card('longhun-extra', BasicCardName.DODGE, CardSuit.HEART, 4)]
        s.pendingResponseQueue = [{
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('神赵云龙魂可用方块牌当火杀响应南蛮', g.hp === 2 && g.hand.length === 1
            && s.pendingResponseQueue.length === 0,
            `hp=${g.hp} hand=${g.hand.map((c) => c.id).join(',')} queue=${s.pendingResponseQueue.length} log=${s.log.map((l: any) => l.text).join('|')}`)
    }
    {
        const { s, g } = makeResponder('sunluyu', 420)
        g.hp = 3
        g.maxHp = 3
        g.mumuNoSlashPhase = true
        const slashCard = card('mumu-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)
        g.hand = [slashCard]
        s.pendingResponseQueue = [{
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('穆穆封杀阶段 AI 不会把杀当响应打出', g.hand.some((c) => c.id === slashCard.id),
            `hand=${g.hand.map((c) => c.id).join(',')} queue=${s.pendingResponseQueue.length}`)
    }
}

{
    // 利熏（李肃）：伤害被防止并转化为“珠”
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 414)
    const lisu = s.generals[0]
    const hpBefore = lisu.hp
    dealDamage(s, s.generals[3], lisu, 1)
    check('利熏：受伤改为获得1个“珠”',
        lisu.hp === hpBefore && (lisu.pearlMarks ?? 0) === 1,
        `hp=${lisu.hp} marks=${lisu.pearlMarks}`)
}

{
    // 离间（貂蝉）令两名男性决斗：对手是队友时出【杀】只是把这一刀转给队友、白搭一张牌，
    // 默认放弃、吃 1 点伤害把牌留住（自对弈 seed 3992499368 里周瑜与庞德各出一张杀属浪费）
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 415)
    const me = s.generals[0]
    const ally = s.generals[1]
    me.hp = 4
    ally.hp = 4
    const duelSlash = card('duel-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [
        duelSlash,
        card('duel-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('duel-dodge2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('duel-dodge3', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: { initiatorGeneralIndex: 1, duelTargetIndex: 0, requiredAttacks: 1, attacksReceived: 0 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('离间：决斗对手是队友时放弃出杀、留牌吃 1 点伤害',
        me.hp === 3 && me.hand.some((c) => c.id === 'duel-slash'),
        `hp=${me.hp} hand=${me.hand.map((c) => c.id).join(',')}`)
}

{
    // 离间：自己只剩 2 血、队友满血且队里有桃时，出【杀】把这一刀转给队友
    loadPatchBank({ cool: { id: 'no-respond-rollout', rules: [], experiments: { respond_rollout: false } } })
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 416)
    const me = s.generals[0]
    const ally = s.generals[1]
    me.hp = 2
    ally.hp = 4
    me.hand = [card('duel-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.generals[2].hand = [card('duel-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: { initiatorGeneralIndex: 1, duelTargetIndex: 0, requiredAttacks: 1, attacksReceived: 0 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const nextAsker = s.pendingResponseQueue[0]?.targetGeneralIndex
    check('离间：自己残血、队友健康且队里有桃时出杀，把伤害转给队友',
        me.hp === 2 && !me.hand.some((c) => c.id === 'duel-slash2') && nextAsker === 1,
        `hp=${me.hp} hand=${me.hand.map((c) => c.id).join(',')} next=${nextAsker}`)
    loadPatchBank(null)
}

{
    // 离间：主帅吃这一刀就阵亡时不省牌——主帅阵亡直接判负，一张【杀】换不起
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 417)
    const commander = s.generals[1]
    const ally = s.generals[0]
    commander.seatRole = SeatRole.COMMANDER
    commander.hp = 1
    ally.hp = 4
    commander.hand = [card('duel-cmd-slash', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 1,
        context: { initiatorGeneralIndex: 0, duelTargetIndex: 1, requiredAttacks: 1, attacksReceived: 0 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('离间：主帅 1 血吃这一刀会阵亡时仍然出杀',
        commander.hp === 1 && !commander.hand.some((c) => c.id === 'duel-cmd-slash'),
        `hp=${commander.hp} hand=${commander.hand.map((c) => c.id).join(',')}`)
}

console.log('[记忆]')
{
    // 五谷丰登的选牌是公开的：选完就进记忆，牌离手后记忆自动作废
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    s.harvestPool = [
        card('hp1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('hp2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.pendingResponseQueue = [{ type: ResponseType.HARVEST_PICK, targetGeneralIndex: 0, context: {} } as any]
    handleRespond(s, AI_PLAYER_ID, { cardId: 'hp1' } as any)
    check('五谷丰登选牌被记住', knownHand(s, 0).some((c) => c.id === 'hp1'), knownHand(s, 0))
    s.generals[0].hand = s.generals[0].hand.filter((c) => c.id !== 'hp1')
    check('牌离手后明牌记忆作废', knownHand(s, 0).every((c) => c.id !== 'hp1'))

    // 明牌没有闪：这一杀必中，不必再按手牌数硬猜
    const s2 = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    s2.generals[0].hand = [
        card('k1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('k2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    rememberCards(s2, 0, s2.generals[0].hand, '智愚')
    const guessed = guessHand(s2, HUMAN_PLAYER_ID, 0)
    check('明牌两张杀直接算进估计', guessed.expected.slash >= 2 && guessed.atLeastOne('slash') === 1,
        guessed.expected)
    const certainty = predictSlash(
        s2.generals[0],
        card('x1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        { dodgeChance: handDodgeChance(s2, HUMAN_PLAYER_ID, 0) },
    )
    check('明牌没有闪 → 杀必中', certainty.hitChance === 1, certainty)

    // 弃牌堆里闪越多，未知牌里能摸到的闪就越少
    const s3 = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    s3.discard = Array.from({ length: 22 }, (_, i) =>
        card('dc' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const pool = poolView(s3, HUMAN_PLAYER_ID)
    check('弃牌堆里的闪会压低未知牌池的闪密度',
        pool.rate('dodge') < KEY_CARD_COUNTS.dodge / 156, pool.rate('dodge'))

    // 明牌里有无懈：关键锦囊被无懈的风险不再是概率，而是事实
    const s4 = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    s4.generals[0].hand = [card('n1', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK)]
    rememberCards(s4, 0, s4.generals[0].hand, '五谷丰登')
    check('看到明牌无懈 → 无懈风险拉满', negateRisk(s4, HUMAN_PLAYER_ID) === 1,
        negateRisk(s4, HUMAN_PLAYER_ID))

    // 预测对手下一回合：三张明牌杀能打到主帅，贴乐之后就基本废掉
    const s5 = createLocalMatch(Faction.WARM, 47)
    s5.phase = GamePhase.PLAYING
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s5.generals = [
        ...['guojia', 'zhenji', 'xiahoudun'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...['sunquan', 'huatuo', 'caocao'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
    ]
    // 座位 5 与座位 0 相邻：让 Our 主帅正好落在敌方边锋的攻击范围里
    s5.generals[4].seatRole = SeatRole.FLANK_B
    s5.generals[5].seatRole = SeatRole.COMMANDER
    for (const g of s5.generals) g.hand = []
    s5.generals[0].hand = [
        card('e1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('e2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('e3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    rememberCards(s5, 0, s5.generals[0].hand, '智愚')
    const plan = predictEnemyTurn(s5, HUMAN_PLAYER_ID, 0, 5)
    check('明牌三杀 → 预测到对主帅的伤害', plan.reachesCommander && plan.rawDamage > 0.5, plan)
    s5.generals[0].judgeZone.push(
        card('j1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' }))
    const slowed = predictEnemyTurn(s5, HUMAN_PLAYER_ID, 0, 5)
    check('乐不思蜀把下一回合的伤害压到三成以下', slowed.damage < plan.rawDamage * 0.3, slowed)
    check('威胁最高的敌人排在预测列表首位', enemyPlans(s5, HUMAN_PLAYER_ID)[0].index === 0,
        enemyPlans(s5, HUMAN_PLAYER_ID).map((x) => `${x.index}:${x.threat}`))

    // 咆哮把出杀上限抬到不限；主帅明牌里的每张闪只抵消一刀
    const sPx = build(['sunquan', 'huatuo', 'caocao'], ['zhangfei', 'guojia', 'zhenji'])
    sPx.generals[4].seatRole = SeatRole.FLANK_B
    sPx.generals[5].seatRole = SeatRole.COMMANDER
    for (const g of sPx.generals) g.hand = []
    sPx.generals[0].hand = [
        card('p1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('p2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    rememberCards(sPx, 0, sPx.generals[0].hand, '智愚')
    const pxPlan = predictEnemyTurn(sPx, HUMAN_PLAYER_ID, 0, 5)
    check('咆哮可以连出两张杀', Math.abs(pxPlan.rawDamage - 2) < 1e-9, pxPlan)
    sPx.generals[5].hand = [card('pd', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pxDodged = predictEnemyTurn(sPx, HUMAN_PLAYER_ID, 0, 5)
    check('一张明牌闪只抵消一刀', Math.abs(pxDodged.rawDamage - 1) < 1e-9, pxDodged)

    // 界典韦：没有武器时自损体力换直伤，威胁模型要单独计入（非斩杀窗口只算一次）
    const sQx = build(['sunquan', 'huatuo', 'caocao'], ['dianwei_jie', 'guojia', 'zhenji'])
    for (const g of sQx.generals) g.hand = []
    sQx.generals[0].hp = 3
    const qxPlan = predictEnemyTurn(sQx, HUMAN_PLAYER_ID, 0, 4)
    check('强袭的直伤计入威胁', qxPlan.skillDamage >= 1, qxPlan)
    sQx.generals[4].hp = 2
    const qxKillWindow = predictEnemyTurn(sQx, HUMAN_PLAYER_ID, 0, 4)
    check('主帅濒死窗口内强袭按两次计算', qxKillWindow.skillDamage === 2, qxKillWindow)

    // 决斗胜率按目标手牌里杀的数量分布算，而不是拍脑袋的分档
    const sDuel = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sDuel.generals) g.hand = []
    const duelEmpty = predictDuel(sDuel, AI_PLAYER_ID, 0, sDuel.generals[3])
    check('决斗：目标空手时必胜', duelEmpty.winChance === 1, duelEmpty)
    sDuel.generals[3].hand = [card('ds1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    rememberCards(sDuel, 3, sDuel.generals[3].hand, '智愚')
    const duelArmed = predictDuel(sDuel, AI_PLAYER_ID, 0, sDuel.generals[3])
    check('决斗：我们没杀而目标有杀时必败', duelArmed.winChance === 0, duelArmed)
    // 无双：发起决斗的一方让对方每次需连续打出两张【杀】。目标只有两张明牌杀时，
    // 我们先出 1 张杀、目标打出 2 张后还要再出 2 张，接不上即失败，所以我方必胜。
    const sDuelWs = build(['lvbu_jing', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sDuelWs.generals) g.hand = []
    sDuelWs.generals[0].hand = [
        card('dws1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dws2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    rememberCards(sDuelWs, 0, sDuelWs.generals[0].hand, '智愚')
    const duelWushuang = predictDuel(sDuelWs, AI_PLAYER_ID, 1, sDuelWs.generals[0])
    check('决斗：吕布-竞有无双时，目标明牌两张杀也接不住我方一张杀', duelWushuang.winChance > 0.99, duelWushuang)
    // 反过来：目标有无双时，我方每次响应需两张杀；手里只有 1 张杀会先接不上。
    const sDuelTargetWs = build(['sunquan', 'huatuo', 'caocao'], ['lvbu_jing', 'zhenji', 'xiahoudun'])
    for (const g of sDuelTargetWs.generals) g.hand = []
    sDuelTargetWs.generals[0].hand = [card('dws3', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    rememberCards(sDuelTargetWs, 0, sDuelTargetWs.generals[0].hand, '智愚')
    const duelVsWushuang = predictDuel(sDuelTargetWs, AI_PLAYER_ID, 1, sDuelTargetWs.generals[0])
    check('决斗：目标有无双时，我方一张杀接不住', duelVsWushuang.winChance === 0, duelVsWushuang)

    // 同一张公开牌同时出现在弃牌堆和将牌上，只能扣一次
    const sDedup = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    const dup = card('dup1', BasicCardName.DODGE, CardSuit.HEART, 2)
    sDedup.discard = [dup]
    sDedup.generals[0].generalPile = [dup]
    const sNoDup = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    sNoDup.discard = [dup]
    check('同一张公开牌只扣一次',
        poolView(sDedup, HUMAN_PLAYER_ID).unseen === poolView(sNoDup, HUMAN_PLAYER_ID).unseen,
        `${poolView(sDedup, HUMAN_PLAYER_ID).unseen} vs ${poolView(sNoDup, HUMAN_PLAYER_ID).unseen}`)

    // 国色/断粮等转化牌要按 originalName 扣牌
    const sConvert = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    sConvert.discard = [card('conv1', TrickCardName.OVERINDULGENCE, CardSuit.DIAMOND, 6,
        CardCategory.TRICK, { trickType: 'delayed', originalName: BasicCardName.DODGE })]
    const convPool = poolView(sConvert, HUMAN_PLAYER_ID)
    check('转化牌按原牌名扣除',
        convPool.left('dodge') === KEY_CARD_COUNTS.dodge - 1 &&
        convPool.left('overindulgence') === KEY_CARD_COUNTS.overindulgence,
        { dodge: convPool.left('dodge'), overindulgence: convPool.left('overindulgence') })

    // 至少一张按无放回超几何算（目标武将没有留牌倾向，便于和裸牌池对齐）
    const sOdds = build(['sunquan', 'huatuo', 'caocao'], ['diaochan', 'zhenji', 'xiahoudun'])
    sOdds.discard = Array.from({ length: 20 }, (_, i) =>
        card('od' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    sOdds.generals[0].hand = Array.from({ length: 3 }, (_, i) =>
        card('oh' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    const oddsGuess = guessHand(sOdds, HUMAN_PLAYER_ID, 0)
    const oddsPool = poolView(sOdds, HUMAN_PLAYER_ID)
    check('至少一张闪按无放回计算',
        Math.abs(oddsGuess.atLeastOne('dodge') -
            atLeastOneChance(oddsGuess.unknown, oddsPool.left('dodge'), oddsPool.unseen)) < 0.02,
        { model: oddsGuess.atLeastOne('dodge'), raw: atLeastOneChance(oddsGuess.unknown, oddsPool.left('dodge'), oddsPool.unseen) })

    // 技能留牌：张飞的未知手牌更偏向杀
    const sZhangfei = build(['sunquan', 'huatuo', 'caocao'], ['zhangfei', 'zhenji', 'xiahoudun'])
    const sSunquan = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'zhenji', 'xiahoudun'])
    for (const s of [sZhangfei, sSunquan]) {
        s.generals[0].hand = Array.from({ length: 4 }, (_, i) =>
            card('t' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    }
    const zfGuess = guessHand(sZhangfei, HUMAN_PLAYER_ID, 0)
    const sqGuess = guessHand(sSunquan, HUMAN_PLAYER_ID, 0)
    check('张飞留杀倾向高于孙权', zfGuess.expected.slash > sqGuess.expected.slash,
        `${zfGuess.expected.slash.toFixed(3)} vs ${sqGuess.expected.slash.toFixed(3)}`)

    // 明牌固定，未知部分才按概率
    const sKnown = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    sKnown.generals[0].hand = [
        card('kh1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kh2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    rememberCards(sKnown, 0, [sKnown.generals[0].hand[0]], '智愚')
    const knownGuess = guessHand(sKnown, HUMAN_PLAYER_ID, 0)
    check('明牌有闪则至少一张闪为 1', knownGuess.atLeastOne('dodge') === 1)
    check('明牌比例进入置信度', knownGuess.knownRatio === 0.5 && knownGuess.confidence === 0.5,
        `${knownGuess.knownRatio}/${knownGuess.confidence}`)

    // 弃牌堆里的闪：已使用/已弃置的牌压低剩余手牌期望
    const sPlayed = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    sPlayed.generals[0].hand = Array.from({ length: 3 }, (_, i) =>
        card('ph' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    const beforePlayed = guessHand(sPlayed, HUMAN_PLAYER_ID, 0).expected.dodge
    const playedBefore = poolView(sPlayed, HUMAN_PLAYER_ID).played('dodge')
    sPlayed.discard = [...sPlayed.discard, ...Array.from({ length: 20 }, (_, i) =>
        card('pd' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))]
    const afterPlayed = guessHand(sPlayed, HUMAN_PLAYER_ID, 0).expected.dodge
    check('已弃置的闪压低剩余手牌闪期望', afterPlayed < beforePlayed,
        `${beforePlayed.toFixed(3)} -> ${afterPlayed.toFixed(3)}`)
    check('弃牌堆统计已使用/已弃置的闪',
        poolView(sPlayed, HUMAN_PLAYER_ID).played('dodge') - playedBefore === 20,
        poolView(sPlayed, HUMAN_PLAYER_ID).played('dodge') - playedBefore)

    // 桃与无懈是全队共享：任一存活队友手里有，全队就有一张
    const sTeam = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sTeam.generals) g.hand = []
    const teamPeachCard = card('tm1', BasicCardName.PEACH, CardSuit.HEART, 3)
    const teamNegateCard = card('tm2', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK)
    sTeam.generals[0].hand = [teamPeachCard]
    sTeam.generals[1].hand = [teamNegateCard]
    rememberCards(sTeam, 0, [teamPeachCard], '五谷丰登')
    rememberCards(sTeam, 1, [teamNegateCard], '五谷丰登')
    const teamPeach = teamResource(sTeam, HUMAN_PLAYER_ID, 'peach')
    const teamNegate = teamResource(sTeam, HUMAN_PLAYER_ID, 'negate')
    check('团队桃资源合并队友明牌', teamPeach.known === 1 && teamPeach.atLeastOne === 1, teamPeach)
    check('团队无懈合并队友明牌', teamNegate.known === 1 && teamNegate.atLeastOne === 1, teamNegate)
    check('单人猜牌看不到队友的桃',
        guessHand(sTeam, HUMAN_PLAYER_ID, 2).atLeastOne('peach') === 0)

    // 未知手牌也要按全队合并，不能只取某一个人的概率
    const sTeamU = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sTeamU.generals) g.hand = []
    for (let i = 0; i < 5; i++) {
        sTeamU.generals[0].hand.push(card('tu0' + i, BasicCardName.ATTACK, CardSuit.SPADE, i + 2))
        sTeamU.generals[1].hand.push(card('tu1' + i, BasicCardName.ATTACK, CardSuit.SPADE, i + 2))
    }
    const soloPeachChance = guessHand(sTeamU, HUMAN_PLAYER_ID, 0).atLeastOne('peach')
    const teamPeachChance = teamResource(sTeamU, HUMAN_PLAYER_ID, 'peach').atLeastOne
    check('团队桃概率高于任一单人',
        teamPeachChance > soloPeachChance && teamPeachChance > 0.1,
        `${soloPeachChance.toFixed(3)} -> ${teamPeachChance.toFixed(3)}`)

    // 已使用的桃同样从全队资源里扣
    const beforeUsedPeach = teamResource(sTeamU, HUMAN_PLAYER_ID, 'peach').expected
    sTeamU.discard = Array.from({ length: 10 }, (_, i) =>
        card('ud' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    check('已使用的桃压低全队桃期望',
        teamResource(sTeamU, HUMAN_PLAYER_ID, 'peach').expected < beforeUsedPeach,
        `${beforeUsedPeach.toFixed(3)} -> ${teamResource(sTeamU, HUMAN_PLAYER_ID, 'peach').expected.toFixed(3)}`)

    // 阵亡队友的桃不再计入团队救援
    sTeam.generals[0].alive = false
    const deadPeach = teamResource(sTeam, HUMAN_PLAYER_ID, 'peach')
    check('阵亡队友的桃不计入团队资源', deadPeach.known === 0 && deadPeach.atLeastOne === 0, deadPeach)

    // 公开放弃响应 → 逐人后验折减：只在该回合内、且手牌没有变多时生效
    const sEv = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sEv.generals) g.hand = []
    sEv.generals[0].hand = [card('ev0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sEv.generals[3].hand = [
        card('ev1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ev2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const allyExact = guessHand(sEv, AI_PLAYER_ID, 0)
    check('己方手牌按明牌推断', allyExact.unknown === 0 && allyExact.atLeastOne('dodge') === 1,
        allyExact.expected)
    const dodgePrior = guessHand(sEv, AI_PLAYER_ID, 3).atLeastOne('dodge')
    noteDecline(sEv, 3, 'dodge', 0.85)
    const dodgeAfter = guessHand(sEv, AI_PLAYER_ID, 3).atLeastOne('dodge')
    check('“没出闪”把该角色的闪估计压低', dodgeAfter < dodgePrior * 0.5,
        `${dodgePrior.toFixed(3)} -> ${dodgeAfter.toFixed(3)}`)
    sEv.roundState!.roundNumber = (sEv.roundState?.roundNumber ?? 0) + 1
    check('跨回合后旧证据失效',
        Math.abs(guessHand(sEv, AI_PLAYER_ID, 3).atLeastOne('dodge') - dodgePrior) < 1e-9)
    sEv.generals[3].hand.push(card('ev3', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    check('摸牌后不再沿用旧证据', guessHand(sEv, AI_PLAYER_ID, 3).atLeastOne('dodge') > dodgePrior)
    const slashPrior = guessHand(sEv, AI_PLAYER_ID, 3).expected.slash
    noteDecline(sEv, 3, 'slash', 0.8)
    check('“没出杀”压低该角色的杀估计',
        guessHand(sEv, AI_PLAYER_ID, 3).expected.slash < slashPrior * 0.5)

    // 跨回合沿用旧证据（实验 `evidence_decay`，默认关）：隔一轮不再整体作废，而是按轮减半再乘留存比例。
    // 默认口径下这里回到「无证据」的值，开实验后必须明显低于它，但不能低于当轮证据的作用。
    const grownPlain = guessHand(sEv, AI_PLAYER_ID, 3).atLeastOne('dodge')
    loadPatchBank({ cool: { id: 'evidence-decay', rules: [], experiments: { evidence_decay: true } } })
    const grownDecayed = guessHand(sEv, AI_PLAYER_ID, 3).atLeastOne('dodge')
    loadPatchBank(null)
    check('隔一轮的旧证据按轮减半，仍保留部分作用',
        grownDecayed < grownPlain * 0.95 && grownDecayed > grownPlain * 0.3,
        [grownPlain.toFixed(4), grownDecayed.toFixed(4)])
}

console.log('[牌值与手牌概率模型]')
{
    // 留牌倾向：郭嘉留桃不留闪（遗计要挨打），甄姬留黑牌（只由倾国驱动，与洛神无关）
    const sT = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    const guojia = handTendencyOf(sT.generals[0])
    const zhenji = handTendencyOf(sT.generals[1])
    const normal = handTendencyOf(sT.generals[2])
    check('郭嘉留桃不留闪：桃权重 > 1，闪权重 < 1',
        guojia.peach > 1 && guojia.dodge < 1, guojia)
    check('甄姬留黑牌：黑牌权重 > 1，红牌权重 < 1',
        zhenji.black > 1 && zhenji.red < 1, zhenji)
    check('普通武将没有花色偏好', normal.red === 1 && normal.black === 1, normal)

    // 甄姬的留黑只方便倾国；洛神是准备阶段判定，不改变手牌颜色取舍。
    const onlyLuoshen = handTendencyOf({ ...sT.generals[1], lostSkills: ['zhenji_qingguo'] })
    const onlyQingguo = handTendencyOf({ ...sT.generals[1], lostSkills: ['zhenji_luoshen'] })
    check('甄姬只有洛神时不产生红黑倾向', onlyLuoshen.black === 1 && onlyLuoshen.red === 1, onlyLuoshen)
    check('甄姬只有倾国时仍留黑牌（黑杀/黑锦囊/黑装备可当闪）',
        onlyQingguo.black > 1 && onlyQingguo.red < 1 && onlyQingguo.dodge > 1, onlyQingguo)
    const blackSlash = card('zj-bs', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    const blackTrick = card('zj-bt', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 8, CardCategory.TRICK)
    const zhenjiG = sT.generals[1]
    check('倾国：黑杀兼具杀与闪，适配分高于白杀',
        cardFit(zhenjiG, blackSlash) > cardFit(zhenjiG, card('zj-rs', BasicCardName.ATTACK, CardSuit.HEART, 8)), [])
    check('倾国：黑色锦囊/装备的未来转化价值高于同名牌的红牌版本',
        suitAffinity(zhenjiG, blackTrick) > suitAffinity(zhenjiG, card('zj-rt', TrickCardName.BORROW_SWORD, CardSuit.HEART, 8, CardCategory.TRICK))
        && suitAffinity(zhenjiG, blackTrick) > suitAffinity(zhenjiG, blackSlash), [])

    // 保留值与使用值同量纲：属性杀比普通杀值钱，桃/闪的“留着”高于“打出去”
    const plainSlash = card('pv-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const fireSlash = card('pv-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
    check('属性杀的保留值高于普通杀', keepBaseOf(fireSlash) > keepBaseOf(plainSlash),
        `${keepBaseOf(plainSlash)} vs ${keepBaseOf(fireSlash)}`)
    check('桃与闪的使用值低于保留值',
        useValueOf(card('pv-p', BasicCardName.PEACH, CardSuit.HEART, 3)) < keepBaseOf(card('pv-p2', BasicCardName.PEACH, CardSuit.HEART, 3))
        && useValueOf(card('pv-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2)) === 0)
    // 机会成本 = 保留值 − 使用值：最后一张桃的代价最高，危机时可以折价换收益
    const lastPeach = spendCostOf(card('pv-p3', BasicCardName.PEACH, CardSuit.HEART, 3),
        { peaches: 1, dodges: 1, danger: false })
    const calmPeach = spendCostOf(card('pv-p4', BasicCardName.PEACH, CardSuit.HEART, 4),
        { peaches: 3, dodges: 2, danger: false })
    const dangerPeach = spendCostOf(card('pv-p5', BasicCardName.PEACH, CardSuit.HEART, 5),
        { peaches: 1, dodges: 1, danger: true })
    check('最后一张桃的机会成本最高，危机中折价', lastPeach >= 20 && calmPeach < lastPeach && dangerPeach < lastPeach,
        `${calmPeach} / ${lastPeach} / danger ${dangerPeach}`)

    // 装备同栏冗余：穿着的更强时，手里这件只剩换装价值
    const sEq = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    const spare = card('eq-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.ARMOR })
    check('装备栏为空时不下调', duplicateEquipPenalty(spare, sEq.generals[2]) === 0)
    sEq.generals[2].equip.armor = card('eq-b', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const penalty = duplicateEquipPenalty(spare, sEq.generals[2])
    check('同栏已是同级装备时下调保留值', penalty < 0, penalty)

    // 牌池扣减口径：火杀/雷杀也算杀
    const sPool = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sPool.generals) g.hand = []
    sPool.discard = []
    const beforeFire = poolView(sPool, HUMAN_PLAYER_ID).left('slash')
    sPool.discard = [card('dp-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)]
    const afterFire = poolView(sPool, HUMAN_PLAYER_ID).left('slash')
    check('弃牌堆里的火杀也扣减剩余杀数', afterFire === beforeFire - 1,
        `${beforeFire} -> ${afterFire}`)

    // 弃牌阶段超量弃置：弃过桃 ⇒ 仍有桃的概率上升；两个回合后失效
    const sSurplus = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sSurplus.generals) g.hand = []
    sSurplus.generals[0].hand = Array.from({ length: 4 },
        (_, i) => card('sp' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    sSurplus.generals[1].hand = Array.from({ length: 4 },
        (_, i) => card('sn' + i, BasicCardName.ATTACK, CardSuit.CLUB, 8))
    const peachBefore = guessHand(sSurplus, HUMAN_PLAYER_ID, 0).atLeastOne('peach')
    noteSurplusDiscard(sSurplus, 0, 'peach', 1)
    const peachAfter = guessHand(sSurplus, HUMAN_PLAYER_ID, 0).atLeastOne('peach')
    check('弃过桃抬高“仍有桃”的估计', peachAfter > peachBefore * 1.2,
        `${peachBefore.toFixed(3)} -> ${peachAfter.toFixed(3)}`)
    const negateBefore = guessHand(sSurplus, HUMAN_PLAYER_ID, 1).atLeastOne('dodge')
    noteSurplusDiscard(sSurplus, 1, 'negate', 1)
    check('弃过无懈抬高“牌很好”的闪估计',
        guessHand(sSurplus, HUMAN_PLAYER_ID, 1).atLeastOne('dodge') > negateBefore)
    sSurplus.roundState!.roundNumber = (sSurplus.roundState?.roundNumber ?? 0) + 2
    check('弃牌证据两个回合后失效', surplusWeightOf(sSurplus, 0, 'peach') === 0)

    // 倾国的替代牌：甄姬的闪避估计要明显高于同手牌数的非转化武将
    const sAlias = build(['sunquan', 'huatuo', 'caocao'], ['zhenji', 'guojia', 'xiahoudun'])
    for (const g of sAlias.generals) g.hand = []
    for (let i = 0; i < 3; i++) {
        sAlias.generals[i].hand = Array.from({ length: 4 },
            (_, n) => card(`al${i}${n}`, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    }
    const zhenjiDodge = guessHand(sAlias, HUMAN_PLAYER_ID, 0).atLeastOne('dodge')
    const plainDodge = guessHand(sAlias, HUMAN_PLAYER_ID, 2).atLeastOne('dodge')
    check('倾国让甄姬的闪避估计显著高于普通武将', zhenjiDodge > plainDodge + 0.15,
        `${plainDodge.toFixed(3)} -> ${zhenjiDodge.toFixed(3)}`)

    // 团队联合概率：同一牌池里一次抽 N 张，牌池收缩时高于各自连乘
    const sJoin = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    for (const g of sJoin.generals) g.hand = []
    sJoin.discard = [
        ...Array.from({ length: 120 },
            (_, i) => card(`jd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 13) + 1)),
        ...Array.from({ length: 6 },
            (_, i) => card(`jp${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1)),
    ]
    for (let i = 0; i < 3; i++) {
        sJoin.generals[i].hand = Array.from({ length: 5 },
            (_, n) => card(`jh${i}${n}`, BasicCardName.DODGE, CardSuit.HEART, 2))
    }
    const joint = groupAtLeastOne(sJoin, HUMAN_PLAYER_ID, [0, 1, 2], 'peach')
    let missProduct = 1
    for (let i = 0; i < 3; i++) missProduct *= 1 - guessHand(sJoin, HUMAN_PLAYER_ID, i).atLeastOne('peach')
    check('团队桃概率按同一牌池联合估计，高于各自连乘',
        joint > (1 - missProduct) + 0.02, `${(1 - missProduct).toFixed(3)} vs ${joint.toFixed(3)}`)
    check('团队联合概率仍在 [0,1]', joint > 0 && joint < 1, joint)
}

console.log('[留牌倾向：类型与技能]')
{
    // 类型基线：流派口径（general-archetypes.ts）先定性，技能规则再打补丁。
    // 这几条锁的是「方向」，不是具体数值：改基线时若把菜刀改成留闪、防御改成不留桃，立刻打红。
    const roleKeys = (c: keyof typeof ROLE_TENDENCY) => ROLE_TENDENCY[c]
    check('菜刀类：留【杀】、少留【闪】', roleKeys('菜刀').slash! > 1 && roleKeys('菜刀').dodge! < 1, roleKeys('菜刀'))
    check('防御类：闪桃都要', roleKeys('防御').dodge! > 1 && roleKeys('防御').peach! > 1, roleKeys('防御'))
    check('回复类：桃的边际最高', roleKeys('回复').peach! > roleKeys('辅助').peach!, '回复 vs 辅助')
    check('直伤类：不靠【杀】', roleKeys('直伤').slash! < 1, roleKeys('直伤'))
    check('特殊类不给基线（机制各异，交给技能规则）', Object.keys(ROLE_TENDENCY.特殊).length === 0)
    check('类型基线整体比技能规则保守',
        Object.values(ROLE_TENDENCY).every((w) => Object.values(w).every((v) => v! >= 0.95 && v! <= 1.15)))

    // 端到端：有流派登记的武将吃基线，没登记的仍是中性
    // 按 id 取而不是按下标：build 的座次顺序（AI 方在前）与断言书写的先后无关，
    // 下标写错时断言会静默测到别人身上（这一版就踩过）。
    const tendOf = (s: any, id: string) =>
        handTendencyOf(s.generals.find((g: any) => g.generalId === id))
    const sRole = build(['lidian', 'liubei_jie', 'liubei'], ['zhuji', 'zhaoyun_jie', 'xushao'])
    check('菜刀类武将（朱绩）留杀', tendOf(sRole, 'zhuji').slash > 1, tendOf(sRole, 'zhuji'))
    check('防御类武将（界赵云）留闪', tendOf(sRole, 'zhaoyun_jie').dodge > 1, tendOf(sRole, 'zhaoyun_jie'))
    const xushao = tendOf(sRole, 'xushao')
    check('特殊类武将（许劭）不拿基线', xushao.slash === 1 && xushao.dodge === 1 && xushao.peach === 1, xushao)
    check('牌差类武将（李典）留散牌', tendOf(sRole, 'lidian').other > 1, tendOf(sRole, 'lidian'))
    const liubeiJie = tendOf(sRole, 'liubei_jie')
    check('辅助类武将（界刘备）留桃与可给的牌', liubeiJie.peach > 1 && liubeiJie.other > 1, liubeiJie)
    const liubei = tendOf(sRole, 'liubei')
    // 基础池补齐后，经典版武将自己也吃类型基线；仁德再叠一条「散牌是启动资本」
    check('基础池武将也吃类型基线（刘备=辅助：桃与散牌都高）',
        liubei.peach > 1 && liubei.other > 1, liubei)
    const caocaoState = build(['caocao', 'huatuo', 'lvbu'], ['zhuji', 'zhaoyun_jie', 'xushao'])
    const caocao = tendOf(caocaoState, 'caocao')
    check('基础池武将吃防御基线（曹操：闪高于中性但卖血不再额外抬高）',
        caocao.dodge > 1 && caocao.dodge <= 1.1 && caocao.peach > 1.05, caocao)

    // 空城诸葛亮：留不留无懈取决于「队内谁被集火」，而不是一律自保
    const sKong = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang', 'lvbu', 'zhangfei'])
    const zhugeliang = tendOf(sKong, 'zhugeliang')
    // 张飞的主动能力高于诸葛亮，所以诸葛亮在这套阵容里不是集火对象
    check('focusMargin：诸葛亮排在队友之后（< 0）', focusMargin(sKong, 0) < 0, focusMargin(sKong, 0))
    const kongMargins = [0, 1, 2].map((i) => focusMargin(sKong, i))
    const topFocus = kongMargins.indexOf(Math.max(...kongMargins))
    check('focusMargin：队内只有嘲讽最高者为正', kongMargins[topFocus] > 0
        && kongMargins.every((m, i) => i === topFocus || m < 0), kongMargins)
    check('空城：队友嘲讽更高时留无懈',
        handTendencyOf(sKong.generals[0], { focus: -6 }).negate > 1)
    check('空城：本人被集火时压低无懈、偏向清手牌',
        handTendencyOf(sKong.generals[0], { focus: 6 }).negate < 1)
    check('空城：没有集火上下文时退回中性（不凭空假设他会留无懈）',
        zhugeliang.negate === 1, zhugeliang)
    const kongSheltered = handTendencyOf(sKong.generals[0], { focus: -6 })
    const kongFocused = handTendencyOf(sKong.generals[0], { focus: 6 })
    check('空城：被掩护时桃也留（团队资源）', kongSheltered.peach > 1, kongSheltered)
    check('空城：被掩护时留杀保下回合行动', kongSheltered.slash > 1, kongSheltered)
    check('空城：被集火时散牌比被掩护时更早出，但桃仍不压低（≥1）',
        kongFocused.other < kongSheltered.other && kongFocused.peach >= 1
        && kongFocused.peach <= kongSheltered.peach, kongFocused)

    // 自己的出牌侧：同样的取舍要落到保留值上，否则「模型认为他留无懈」和「他自己选弃无懈」会互相矛盾
    const negateCard = card('k-neg', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK)
    const peachCard = card('k-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const slashCard = card('k-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    check('空城无懈：队友更被集火时更值钱',
        kongchengFocusDelta(negateCard, sKong.generals[0], { teamFocus: -6 }) > 0)
    check('空城无懈：自己是被集火对象时更该打出去',
        kongchengFocusDelta(negateCard, sKong.generals[0], { teamFocus: 6 }) < 0)
    check('空城桃：桃是团队资源，被掩护时更该留',
        kongchengFocusDelta(peachCard, sKong.generals[0], { teamFocus: -6 })
        > kongchengFocusDelta(peachCard, sKong.generals[0], { teamFocus: 6 }))
    check('空城杀：被掩护时留着保下回合行动',
        kongchengFocusDelta(slashCard, sKong.generals[0], { teamFocus: -6 }) > 0)
    check('空城杀：自己挨打时先打出去换空城',
        kongchengFocusDelta(slashCard, sKong.generals[0], { teamFocus: 6 }) < 0)
    check('空城规则不对其他武将生效',
        kongchengFocusDelta(negateCard, sKong.generals[2], { teamFocus: -6 }) === 0)

    // 技能规则（2013 经典版批次）：花色型 / 燃料型 / 弃牌型 / 空手型
    const sSkill = build(['xuhuang', 'xiahouyuan', 'jiangwei'], ['huatuo', 'daqiao', 'ganning'])
    const huatuo = tendOf(sSkill, 'huatuo')
    const daqiao = tendOf(sSkill, 'daqiao')
    const ganning = tendOf(sSkill, 'ganning')
    const xuhuang = tendOf(sSkill, 'xuhuang')
    const xiahouyuan = tendOf(sSkill, 'xiahouyuan')
    const jiangwei = tendOf(sSkill, 'jiangwei')
    check('急救：华佗留红牌', huatuo.red > 1, huatuo)
    check('国色+流离：大乔只留♦（不是所有红牌）与廉价牌',
        daqiao.diamond > 1 && daqiao.diamond > daqiao.heart && daqiao.other > 1, daqiao)
    check('奇袭：甘宁留黑牌', ganning.black > 1 && ganning.black > ganning.red, ganning)
    check('断粮：徐晃只留黑色非锦囊牌（黑锦囊不是断粮燃料）', xuhuang.blackNonTrick > 1 && xuhuang.black === 1, xuhuang)
    check('神速②：夏侯渊留装备类', xiahouyuan.other > 1, xiahouyuan)
    check('挑衅+志继：姜维留闪但更早打空散牌', jiangwei.dodge > 1 && jiangwei.other < 1, jiangwei)

    const sSkill2 = build(['wenpin', 'pangde', 'sunjian'], ['diaochan', 'zhugejin', 'zhouyu'])
    const wenpin = tendOf(sSkill2, 'wenpin')
    const pangde = tendOf(sSkill2, 'pangde')
    const sunjian = tendOf(sSkill2, 'sunjian')
    const diaochan = tendOf(sSkill2, 'diaochan')
    const zhugejin = tendOf(sSkill2, 'zhugejin')
    const zhouyu = tendOf(sSkill2, 'zhouyu')
    check('镇卫：文聘纯距离技，留牌保持中性',
        wenpin.slash === 1 && wenpin.dodge === 1 && wenpin.peach === 1 && wenpin.red === 1, wenpin)
    check('鞬出：庞德归菜刀，留杀', pangde.slash > 1 && pangde.dodge <= 1, pangde)
    check('英魂：孙坚留桃但不再因卖血抬高留闪',
        sunjian.dodge <= 1.1 && sunjian.peach > 1, sunjian)
    check('离间：貂蝉弃牌成本让散牌更早出手', diaochan.other < 1, diaochan)
    check('明哲：诸葛瑾留红牌不因明哲贬值（回合内打出不触发明哲）', zhugejin.red === 1, zhugejin)
    check('反间：周瑜留可喂出的散牌', zhouyu.other > 1, zhouyu)

    const sSkill3 = build(['sunquan', 'huatuo', 'caocao'], ['jiaxu', 'guanyu', 'zhaoyun_jing'])
    const jiaxu = tendOf(sSkill3, 'jiaxu')
    const guanyu = tendOf(sSkill3, 'guanyu')
    const zhaoyunJing = tendOf(sSkill3, 'zhaoyun_jing')
    check('乱武：贾诩仍要留杀跟进', jiaxu.slash > 1, jiaxu)
    check('武圣：关羽红牌也是输出，闪既可当杀也可当闪',
        guanyu.red > 1 && guanyu.slash > 1 && guanyu.dodge > 1, guanyu)
    check('武圣：闪的保留价值额外提高（既能当杀又能当闪）',
        skillKeepDelta(card('gy-d', BasicCardName.DODGE, CardSuit.HEART, 2), sSkill3.generals.find((g) => g.generalId === 'guanyu')) === 5)
    check('龙胆+救主：赵云杀闪互为备份，散牌能救人',
        zhaoyunJing.slash > 1 && zhaoyunJing.dodge > 1 && zhaoyunJing.other > 1, zhaoyunJing)

    // 平衡版：23 名新面孔 + 17 名沿用 2013 规则。先锁新结论的「方向」，
    // 再单独验证「变体 id 归一」——同一技能在 _jie/_jing 形态下应当继续命中基规则。
    const sB3 = build(['huatuo', 'sunquan', 'caocao'], ['zhangjiao', 'chengong', 'simayi_jing'])
    const zhangjiao = tendOf(sB3, 'zhangjiao')
    const chengong = tendOf(sB3, 'chengong')
    const simayiJing = tendOf(sB3, 'simayi_jing')
    check('雷击：张角必须囤闪（直伤里唯一的闪=伤害引擎）', zhangjiao.dodge > 1.2, zhangjiao)
    check('明策：陈宫留杀与装备（都是给牌燃料）',
        chengong.slash > 1 && chengong.other > 1, chengong)
    check('智迟：陈宫第一下不必拿闪硬顶', chengong.dodge < 1, chengong)
    check('矫诏：界司马懿不囤杀（任意牌都能当基本牌用）',
        simayiJing.slash < 1, simayiJing)
    check('界司马懿：控制流派仍留散牌', simayiJing.other > 1, simayiJing)

    // 鬼才（司马懿）：卖血有收益所以桃比闪更该留；改判关心乐不思蜀(♥)与兵粮寸断(♣)
    const sSima = build(['sunquan', 'caocao', 'huatuo'], ['simayi', 'simayi_jing', 'guojia_jie'])
    const simayi = tendOf(sSima, 'simayi')
    check('鬼才：司马懿桃比闪好（卖血有收益）',
        simayi.peach > simayi.dodge && simayi.peach > 1.2 && simayi.dodge < 1, simayi)
    check('鬼才：司马懿更愿意留♥/♣（帮队友过乐/兵粮，也让敌人判定失败）',
        simayi.heart > simayi.spade && simayi.club > simayi.diamond
        && simayi.heart > 1.1 && simayi.club > 1.1,
        `heart=${simayi.heart} club=${simayi.club} spade=${simayi.spade} diamond=${simayi.diamond}`)

    const sB3b = build(['zhangfei', 'guanyu', 'huatuo'], ['liubei_jie', 'guyong', 'dianwei_jie'])
    const liubeiJieB3 = tendOf(sB3b, 'liubei_jie')
    const guyong = tendOf(sB3b, 'guyong')
    const dianweiJie = tendOf(sB3b, 'dianwei_jie')
    check('界刘备：仁德给牌资本仍在（散牌↑），但杀可现造（激将+虚拟基本牌）',
        liubeiJieB3.other > 1 && liubeiJieB3.slash < 1, liubeiJieB3)
    check('慎行：顾雍需要有可弃的牌来换手牌', guyong.other > 1, guyong)
    check('强袭：界典韦留武器牌', dianweiJie.other > 1, dianweiJie)
    check('强袭：界典韦不再吃「有杀才有回合」的菜刀加成（伤害不走【杀】）',
        dianweiJie.slash < tendOf(sB3b, 'zhangfei').slash, dianweiJie)

    const sB3c = build(['caocao', 'huatuo', 'sunquan'], ['daqiao_jie', 'zhouyu_jie', 'guojia_jie'])
    const daqiaoJie = tendOf(sB3c, 'daqiao_jie')
    const zhouyuJie = tendOf(sB3c, 'zhouyu_jie')
    const guojiaJie = tendOf(sB3c, 'guojia_jie')
    // 防御基线本来就把闪抬到 1.1 上，所以「不囤闪」只能相对同类型武将比
    check('界大乔：国色♦牌仍是控制资源（变体 id 归一到基规则）',
        daqiaoJie.diamond > 1 && daqiaoJie.diamond > daqiaoJie.heart, daqiaoJie)
    check('界大乔：流离仍需要廉价燃料', daqiaoJie.other > 1 && daqiaoJie.dodge < 1, daqiaoJie)
    check('界周瑜：反间仍要喂一张散牌', zhouyuJie.other > 1, zhouyuJie)
    check('界郭嘉：遗计沿用「留桃不留闪」', guojiaJie.peach > 1.2 && guojiaJie.dodge < 1, guojiaJie)

    const sB3d = build(['sunquan', 'caocao', 'huatuo'], ['huangquan', 'yufan', 'zhangliao_jie'])
    for (const id of ['huangquan', 'yufan', 'zhangliao_jie']) {
        const t = tendOf(sB3d, id)
        // 点虎/谏计、纵玄/直言、突袭（弃自己手牌换牌）都不改变「留哪一类牌」，
        // 只吃流派基线，跳过技能规则——硬凑一条会把噪声当结论
        check(`${id}：不吃技能规则（技能只改牌的去向，不改牌型意愿）`,
            t.slash === 1 && t.dodge === 1 && t.red === 1 && t.black === 1, t)
    }

    // 平衡拓展版：60 名里 40 名沿用前两批，20 名新面孔中 12 名要新写规则，
    // 其余（丁奉/界马岱/凌操/王基/荀攸/凌统/蔡夫人/界陆逊）由既有规则按技能 id 命中。
    // 「低于同类型基线」用 roleTendencyOf 对比，而不是和 1 比——防御型的闪本来就在 1.1 上。
    const sB4a = build(['huatuo', 'sunquan', 'caocao'], ['sunqian', 'sunshangxiang_sp', 'jushou'])
    const sunqian = tendOf(sB4a, 'sunqian')
    const spSun = tendOf(sB4a, 'sunshangxiang_sp')
    const jushou = tendOf(sB4a, 'jushou')
    check('说盟：孙乾散牌低于辅助基线（每阶段要失去两张才拼点）', sunqian.other < 1, sunqian)
    check('良助：SP孙尚香更看重桃（回血本身能变摸牌）', spSun.peach > 1, spSun)
    check('矢北：沮授第一下伤害不亏，闪的意愿低于常人', jushou.dodge < 1, jushou)

    const sB4b = build(['huatuo', 'sunquan', 'caocao'], ['wangping', 'zumao', 'litong'])
    const wangping = tendOf(sB4b, 'wangping')
    const zumao = tendOf(sB4b, 'zumao')
    const litong = tendOf(sB4b, 'litong')
    check('飞军：王平需要有可弃的牌去换对方的牌', wangping.other > 1, wangping)
    check('引兵：祖茂的非基本牌是缓冲垫兼摸牌引擎', zumao.other > 1, zumao)
    check('推锋：李通留可存的牌，也留杀兑现多刀',
        litong.other > 1 && litong.slash > 1, litong)

    const sB4c = build(['huatuo', 'sunquan', 'caocao'], ['zhugeke', 'yuejin', 'chengpu'])
    const zhugeke = tendOf(sB4c, 'zhugeke')
    const yuejin = tendOf(sB4c, 'yuejin')
    const chengpu = tendOf(sB4c, 'chengpu')
    // 诸葛恪按「肉盾」登记了防御基线（闪 1.1），傲才的压低要相对基线看才成立
    check('傲才+黩武：诸葛恪不囤闪，散牌是直伤燃料',
        zhugeke.dodge < (roleTendencyOf('zhugeke')?.dodge ?? 1) && zhugeke.other > 1, zhugeke)
    check('骁果：乐进弃手牌换对方掉血', yuejin.other > 1, yuejin)
    check('醇醪：程普的杀是团队「酒」，价值远高于普通武将', chengpu.slash > 1.2, chengpu)

    const sB4d = build(['huatuo', 'sunquan', 'caocao'], ['wangyi', 'dengai', 'yanyan'])
    const wangyi = tendOf(sB4d, 'wangyi')
    const dengai = tendOf(sB4d, 'dengai')
    const yanyanT = tendOf(sB4d, 'yanyan')
    check('贞烈+秘计：王异闪与桃都低于防御基线',
        wangyi.dodge < (roleTendencyOf('wangyi')?.dodge ?? 1)
        && wangyi.peach < (roleTendencyOf('wangyi')?.peach ?? 1), wangyi)
    check('屯田：界邓艾可以主动弃杀换「田」，不再囤杀', dengai.slash < 1, dengai)
    check('拒战：严颜挨刀不亏、用杀能拆牌',
        yanyanT.dodge < (roleTendencyOf('yanyan')?.dodge ?? 1) && yanyanT.slash > 1, yanyanT)

    const sB4e = build(['huatuo', 'sunquan', 'caocao'], ['dingfeng', 'xunyou', 'caifuren'])
    check('短兵：丁奉仍按菜刀留杀', tendOf(sB4e, 'dingfeng').slash > 1, tendOf(sB4e, 'dingfeng'))
    check('奇策：荀攸保证锦囊密度（无懈与散牌都高）',
        tendOf(sB4e, 'xunyou').negate > 1, tendOf(sB4e, 'xunyou'))
    check('献州：蔡夫人留装备', tendOf(sB4e, 'caifuren').other > 1.15, tendOf(sB4e, 'caifuren'))

    // 乱斗·牌差类 68 名：这 68 名本来就吃「牌差」基线（散牌 1.05），
    // 只在技能把某一类牌变成硬约束或完全废牌时才加规则——其余 53 名全部记「中性/复用」。
    const sB5a = build(['huatuo', 'sunquan', 'caocao'], ['pengyang', 'guotu_jie', 'lvmeng_jie'])
    check('侻失：彭羕不能用无懈，无懈在手里是废牌',
        tendOf(sB5a, 'pengyang').negate < 1, tendOf(sB5a, 'pengyang'))
    check('饰非：界郭图逢纪可以代打闪，不必常备', tendOf(sB5a, 'guotu_jie').dodge < 1, tendOf(sB5a, 'guotu_jie'))
    check('克己：界吕蒙出杀会丢掉弃牌豁免，比一般牌差更不愿先出杀',
        tendOf(sB5a, 'lvmeng_jie').slash < 1, tendOf(sB5a, 'lvmeng_jie'))

    const sB5b = build(['huatuo', 'sunquan', 'caocao'], ['wuban_zu', 'zhugezhan', 'xingganning'])
    check('斩钉：族吴班任意牌当杀，不必囤杀', tendOf(sB5b, 'wuban_zu').slash < 1, tendOf(sB5b, 'wuban_zu'))
    check('父荫：诸葛瞻每回合第一下【杀】/【决斗】本来就不用闪',
        tendOf(sB5b, 'zhugezhan').dodge < 1, tendOf(sB5b, 'zhugezhan'))
    check('射却：星甘宁多一个用杀窗口，杀更值钱',
        tendOf(sB5b, 'xingganning').slash > 1, tendOf(sB5b, 'xingganning'))

    const sB5c = build(['huatuo', 'sunquan', 'caocao'], ['dongzhuo_xing', 'quancong', 'lukang_zu'])
    check('雄进：星董卓自己回合会弃光非基本牌，推断他手里散牌少',
        tendOf(sB5c, 'dongzhuo_xing').other < 1, tendOf(sB5c, 'dongzhuo_xing'))
    check('赈赡：界全琮可借别人的手牌当基本牌', tendOf(sB5c, 'quancong').dodge < 1, tendOf(sB5c, 'quancong'))
    check('修备：族陆康的装备区牌是拼点资本', tendOf(sB5c, 'lukang_zu').other > 1, tendOf(sB5c, 'lukang_zu'))

    const sB5d = build(['huatuo', 'sunquan', 'caocao'], ['shamoke', 'xunyou_zu', 'liujinliupei'])
    check('蒺藜：沙摩柯的武器牌抬高摸牌上限', tendOf(sB5d, 'shamoke').other > 1, tendOf(sB5d, 'shamoke'))
    check('百出：族荀攸吃花色×类别的组合多样性', tendOf(sB5d, 'xunyou_zu').other > 1, tendOf(sB5d, 'xunyou_zu'))
    check('契心：刘衿刘佩用基本牌就能过牌，杀更有价值',
        tendOf(sB5d, 'liujinliupei').slash > 1, tendOf(sB5d, 'liujinliupei'))

    const sB5e = build(['huatuo', 'sunquan', 'caocao'], ['yangyan', 'zhangzhaozhanghong_jie', 'lifeng'])
    const yangyan = tendOf(sB5e, 'yangyan')
    const zhangzhao = tendOf(sB5e, 'zhangzhaozhanghong_jie')
    check('娴婉：杨艳能靠横置现造杀与闪', yangyan.slash < 1 && yangyan.dodge < 1, yangyan)
    check('直谏：界张昭张纮的装备是过牌引擎', zhangzhao.other > 1.15, zhangzhao)
    check('屯储+输粮：李丰只把牌转成「粮」，不改牌型意愿',
        tendOf(sB5e, 'lifeng').slash === 1 && tendOf(sB5e, 'lifeng').dodge === 1, tendOf(sB5e, 'lifeng'))

    // ── 集中度维度（存疑 10）：成组收益必须「有同伴」才算得出来 ──
    const sC1 = build(['huatuo', 'sunquan', 'caocao'], ['caocao_jie', 'jushou', 'wangping'], 4351)
    const qingzheng = tendOf(sC1, 'caocao_jie')
    const jianying = tendOf(sC1, 'jushou')
    const binglue = tendOf(sC1, 'wangping')
    const spadeSlash = card('c-s1', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    const clubSlash = card('c-s2', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    const clubNegate = card('c-t1', TrickCardName.NEGATE, CardSuit.CLUB, 4, CardCategory.TRICK)
    const heartDodge = card('c-d1', BasicCardName.DODGE, CardSuit.HEART, 3)
    check('集中度：没有同伴时乘子恒为 1（单张牌推不出成组收益）',
        cardConcentrationWeight(spadeSlash, qingzheng, []) === 1, qingzheng)
    check('清正：界曹操偏好某一花色堆量', qingzheng.suitPair > 1, qingzheng)
    check('清正：同花色成对高于异花色',
        cardConcentrationWeight(spadeSlash, qingzheng, [card('c-s3', BasicCardName.ATTACK, CardSuit.SPADE, 4)])
        > cardConcentrationWeight(spadeSlash, qingzheng, [heartDodge]),
        '同花色应更高')
    check('渐营：沮授同时吃同花色与同点数', jianying.suitPair > 1 && jianying.valuePair > 1, jianying)
    check('渐营：同点数成对高于不同点数',
        cardConcentrationWeight(spadeSlash, jianying, [card('c-v1', BasicCardName.DODGE, CardSuit.HEART, 6)])
        > cardConcentrationWeight(spadeSlash, jianying, [card('c-v2', BasicCardName.DODGE, CardSuit.HEART, 2)]),
        '同点数应更高')
    check('兵略：王平要同名成组', binglue.namePair > 1, binglue)
    check('兵略：同名牌成对高于异名牌',
        cardConcentrationWeight(spadeSlash, binglue, [clubSlash])
        > cardConcentrationWeight(spadeSlash, binglue, [clubNegate]),
        '同名牌应更高')

    const sC2 = build(['huatuo', 'sunquan', 'caocao'], ['guyong', 'xunyou', 'sundeng_jie'], 4352)
    const guyongBingyi = tendOf(sC2, 'guyong')
    const zhiyu = tendOf(sC2, 'xunyou')
    const kuangbi = tendOf(sC2, 'sundeng_jie')
    const blackSlash = card('c-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const blackNegate = card('c-b2', TrickCardName.NEGATE, CardSuit.CLUB, 5, CardCategory.TRICK)
    check('秉壹：顾雍要「颜色均相同」的同色成组', guyongBingyi.colorPair > 1, guyongBingyi)
    check('秉壹：同色成对高于异色',
        cardConcentrationWeight(blackSlash, guyongBingyi, [blackNegate])
        > cardConcentrationWeight(blackSlash, guyongBingyi, [heartDodge]),
        '同色应更高')
    check('智愚：荀攸受伤展示手牌也押同色', zhiyu.colorPair > 1, zhiyu)
    check('匡弼：界孙登反而希望自己出牌花色覆盖得开', kuangbi.suitPair < 1, kuangbi)
    check('匡弼：同花色成对反而低于异花色',
        cardConcentrationWeight(blackSlash, kuangbi, [card('c-b3', BasicCardName.ATTACK, CardSuit.SPADE, 2)])
        < cardConcentrationWeight(blackSlash, kuangbi, [heartDodge]),
        '同花色应更低')

    const sC3 = build(['huatuo', 'sunquan', 'caocao'], ['zhongyao_zu', 'wangguang_zu', 'luyusheng_zu'], 4353)
    const chengqi = tendOf(sC3, 'zhongyao_zu')
    const lilun = tendOf(sC3, 'wangguang_zu')
    const jianbai = tendOf(sC3, 'luyusheng_zu')
    const longName = card('c-l1', TrickCardName.NEGATE, CardSuit.SPADE, 8, CardCategory.TRICK)
    check('承启：族钟繇吃牌名字数（素材字数之和决定可转成的牌）', chengqi.nameLen > 1, chengqi)
    check('承启：长名锦囊的权重高于短名基本牌',
        cardNameLenWeight(longName, chengqi) > cardNameLenWeight(spadeSlash, chengqi),
        { long: cardNameLenWeight(longName, chengqi), short: cardNameLenWeight(spadeSlash, chengqi) })
    check('离论：族王广要两张同名牌重铸', lilun.namePair > 1, lilun)
    check('坚白：族陆郁生保留同花色的一组牌', jianbai.suitPair > 1, jianbai)

    const sC4 = build(['huatuo', 'sunquan', 'caocao'], ['lvmeng_mou', 'lvmeng_jie', 'huatuo'], 4354)
    const mouKeji = tendOf(sC4, 'lvmeng_mou')
    check('克己（谋吕蒙）：牌能换护甲、护甲又抬手牌上限，留牌意愿更高',
        mouKeji.other > 1, mouKeji)
    check('克己（谋吕蒙）：护甲先抵伤害，不必像别人那样囤闪',
        mouKeji.dodge < roleTendencyOf('lvmeng_mou')!.dodge!, mouKeji)
    check('克己（谋吕蒙）：与界吕蒙的「不出杀」口径分开登记',
        mouKeji.slash === 1 && tendOf(sC4, 'lvmeng_jie').slash < 1,
        { mou: mouKeji.slash, jie: tendOf(sC4, 'lvmeng_jie').slash })
}

console.log('[搜索观测]')
{
    check('回合阶段归桶',
        phaseOfDecision({ turnPhase: 'action' }) === 'play'
        && phaseOfDecision({ turnPhase: 'judge' }) === 'judge'
        && phaseOfDecision({ turnPhase: 'discard' }) === 'discard'
        && phaseOfDecision({ turnPhase: 'turn_start' }) === 'prepare')
    check('响应与无懈窗口分开成桶',
        phaseOfDecision({ window: 'respond' }) === 'respond'
        && phaseOfDecision({ window: 'negate' }) === 'negate'
        && phaseOfDecision({ window: 'negate', turnPhase: 'action' }) === 'negate')

    const phases = emptyPhaseStats()
    noteDecision(phases, 'play', {
        reps: 3, margin: 9, evaluated: 40, elapsedMs: 120, swapped: true,
        details: [
            { macro: 'burst', prior: 60, median: 12, chosen: true },
            { macro: 'value', prior: 55, median: null, chosen: false },
        ],
    })
    noteDecision(phases, 'play', null)
    noteDecision(phases, 'negate', null)
    check('改写率分母只算进入搜索的决策',
        phases.play.decisions === 2 && phases.play.searches === 1 && phases.play.swaps === 1,
        phases.play)
    check('未进入搜索的决策不污染分差与耗时',
        phases.play.marginSum === 9 && phases.play.elapsedMs === 120 && phases.play.reps === 3)
    check('无懈窗口单独计数', phases.negate.decisions === 1 && phases.negate.searches === 0)

    const macros: MacroStats = {}
    noteMacros(macros, {
        reps: 2, margin: 8, evaluated: 10, elapsedMs: 5, swapped: false,
        details: [
            { macro: 'burst', prior: 60, median: 10, chosen: true },
            { macro: 'defense', prior: 40, median: null, chosen: false },
        ],
    })
    check('宏线统计：选中数与先验累加',
        macros.burst.reps === 1 && macros.burst.chosen === 1 && macros.burst.priorSum === 60
        && macros.defense.chosen === 0 && macros.defense.medianCount === 0,
        macros)

    check('弃牌决策归入弃牌桶', phaseOfDecision({ discard: { excess: 2 } }) === 'discard'
        && phaseOfDecision({ discard: { excess: 2 }, turnPhase: 'discard' }) === 'discard')

    // 响应/无懈的推演与出牌搜索同形，改写率才能用同一口径比较
    noteDecision(phases, 'respond', { reps: 2, margin: 21, evaluated: 192, elapsedMs: 900, swapped: true })
    check('响应窗口的推演进入改写率',
        phases.respond.searches === 1 && phases.respond.swaps === 1 && phases.respond.marginSum === 21,
        phases.respond)

    // 弃牌阶段没有 PlayTrace：轨迹只在真正溢出时产生，且必须能被取走
    const discardState = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    discardState.turnPhase = TurnPhase.DISCARD
    const discardActor = discardState.generals[3]
    discardActor.hp = 1
    discardActor.hand = [
        card('dc1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dc2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('dc3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    discardState.deck = [card('dc0', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    takeDiscardTrace()
    aiAct(discardState, HUMAN_PLAYER_ID)
    const discardTrace = takeDiscardTrace()
    const expectedExcess = discardActor.hand.length + 2 - getHandLimit(discardActor)
    check('弃牌决策留下轨迹与溢出张数',
        !!discardTrace && discardTrace.excess === expectedExcess
        && discardTrace.candidates.filter((c) => c.chosen).length === expectedExcess,
        discardTrace)
    check('弃牌轨迹记录保留价值',
        !!discardTrace && discardTrace.candidates.every((c) => Number.isFinite(c.keep))
        && discardTrace.candidates.some((c) => c.chosen && c.name === BasicCardName.ATTACK),
        discardTrace?.candidates)

    // 叶节点评估统一入口：推演与 value_prior 共用量纲（LEAF_SCALE 分 = 1 logit）
    const leafState = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    for (const g of leafState.generals) g.hp = 3
    const leafCtx = { keepValue: () => 0, equipValue: () => 0 }
    check('叶节点分数左右对称',
        leafScore(leafState, Faction.WARM, leafCtx) + leafScore(leafState, Faction.COOL, leafCtx) === 0,
        `${leafScore(leafState, Faction.WARM, leafCtx)} / ${leafScore(leafState, Faction.COOL, leafCtx)}`)
    const deadCool = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    deadCool.generals[0].alive = false
    deadCool.activePlayerFaction = Faction.WARM
    const baseLeaf = leafScore(deadCool, Faction.WARM, leafCtx)
    const extraLeaf = leafScore(deadCool, Faction.WARM, leafCtx, { endgame: true, tempo: true })
    check('残局与行动方特征只在开启时加分', extraLeaf - baseLeaf === 26, `${baseLeaf} -> ${extraLeaf}`)
    check('叶节点分差可换算胜率差',
        Math.abs(scoreToWinProb(0) - 0.5) < 1e-9
        && Math.abs(scoreToWinProb(LEAF_SCALE) - logistic(1)) < 1e-9
        && Math.abs(winProbToScore(scoreToWinProb(37)) - 37) < 1e-6)

    // 代表选择漏斗：spread 与配额各自统计被丢的候选
    const repEntries = [100, 95, 60, 50, 40].map((final, index) => ({
        item: index, key: `k${index}`, final, plans: ['burst'],
    }))
    const funnel: MacroRepFunnel = {
        candidates: 0, buckets: 0, perMacroDropped: 0,
        spreadDropped: 0, limitDropped: 0, gapSum: 0, gapCount: 0,
    }
    const kept = pickMacroReps(repEntries, 0, 4, { perMacro: 2, spread: 12 }, funnel)
    check('配额只留每线前二', kept.length === 2 && funnel.perMacroDropped === 3, funnel)
    check('保留次选的分差被记录', funnel.gapCount === 1 && funnel.gapSum === 5, funnel)
    const tightFunnel: MacroRepFunnel = {
        candidates: 0, buckets: 0, perMacroDropped: 0,
        spreadDropped: 0, limitDropped: 0, gapSum: 0, gapCount: 0,
    }
    const tight = pickMacroReps(repEntries, 0, 4, { perMacro: 2, spread: 3 }, tightFunnel)
    check('分差超过 spread 的次选被丢掉',
        tight.length === 1 && tightFunnel.spreadDropped === 1 && tightFunnel.gapCount === 0, tightFunnel)

    const funnelStat = emptyFunnelStat()
    noteFunnel(funnelStat, { reps: 2, margin: 8, evaluated: 10, elapsedMs: 5, swapped: false, funnel })
    check('漏斗统计按同名累加',
        funnelStat.candidates === 5 && funnelStat.perMacroDropped === 3 && funnelStat.gapCount === 1,
        funnelStat)

    // 序贯采样：样本不足不停，方差盖过领先不停，领先够大且方差小才停
    const flat = (value: number, count: number) => Array.from({ length: count }, () => value)
    const noisy = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 ? 0 : 200))
    check('序贯采样：样本低于下限时不提前停',
        sequentialStop({
            samples: [flat(200, MACRO_SEQUENTIAL_FLOOR - 1), flat(0, MACRO_SEQUENTIAL_FLOOR)],
            targets: [0, 1], priors: [0, 0], floor: MACRO_SEQUENTIAL_FLOOR, margin: 8,
        }) === 'continue')
    check('序贯采样：领先被方差吃掉时不提前停',
        sequentialStop({
            samples: [noisy, flat(90, 32)],
            targets: [0, 1], priors: [0, 0], floor: MACRO_SEQUENTIAL_FLOOR, margin: 8,
        }) === 'continue')
    check('序贯采样：领先稳定跨过门槛时提前停',
        sequentialStop({
            samples: [flat(200, 32), flat(0, 32)],
            targets: [0, 1], priors: [0, 0], floor: MACRO_SEQUENTIAL_FLOOR, margin: 8,
        }) === 'confident')

    // 已知牌堆顶：观星/恂恂排好的牌在采样世界里必须保持在堆顶与相对顺序
    const topState = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    topState.deck = [
        card('dt1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dt2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dt3', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    rememberDeckTop(topState, ['dt2', 'dt1'])
    check('已知牌堆顶按记录顺序返回',
        knownDeckTop(topState).join(',') === 'dt2,dt1', knownDeckTop(topState))
    topState.deck = topState.deck.filter((c) => c.id !== 'dt2')
    check('牌离开牌堆后不再算已知牌序',
        knownDeckTop(topState).join(',') === 'dt1', knownDeckTop(topState))
    const topClone = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'zhenji'])
    importDeckTop(topClone, exportDeckTop(topState))
    check('已知牌序可跨克隆导出/导入',
        exportDeckTop(topClone).join(',') === 'dt2,dt1', exportDeckTop(topClone))

    // 公开历史一致性：除弃牌证据外，还要覆盖火攻/五谷/反间等亮出的明牌归属
    const elsewhere = new Set(['v2'])
    const violationEvidence = [
        { slash: 1, dodge: 0.2, peach: 1 },
        { slash: 1, dodge: 1, peach: 1 },
    ]
    const violationHands = [
        [card('v1', BasicCardName.DODGE, CardSuit.HEART, 2)],
        [card('v2', BasicCardName.ATTACK, CardSuit.SPADE, 7)],
    ]
    const violations = publicViolations(violationHands, [new Set<string>(), elsewhere], violationEvidence)
    check('弃牌证据违规被计数', violations.decline === 1, violations)
    // 拒绝采样的阈值为 ≤0.3：正好 0.3 仍算矛盾，0.31 不算
    const boundary = (dodge: number) => publicViolations(
        [[card('v9', BasicCardName.DODGE, CardSuit.HEART, 5)], []],
        [new Set<string>(), new Set<string>()],
        [{ slash: 1, dodge, peach: 1 }, { slash: 1, dodge: 1, peach: 1 }]).decline
    check('证据阈值边界：0.3 仍算矛盾', boundary(0.3) === 1, boundary(0.3))
    check('证据阈值边界：0.31 不算矛盾', boundary(0.31) === 0, boundary(0.31))
    check('明牌归属错位被计数（火攻/五谷等亮牌）',
        publicViolations([[card('v6', BasicCardName.ATTACK, CardSuit.SPADE, 8)], []],
            [new Set<string>(), new Set(['v6'])], [{ slash: 1, dodge: 1, peach: 1 }, { slash: 1, dodge: 1, peach: 1 }]).misplaced === 1)
    check('同一张牌发进两手被计数',
        publicViolations([
            [card('v4', BasicCardName.PEACH, CardSuit.HEART, 3)],
            [card('v4', BasicCardName.PEACH, CardSuit.HEART, 3)],
        ], [new Set<string>(), new Set<string>()], []).duplicate === 1)
    check('干净世界没有违规',
        publicViolations([[card('v5', BasicCardName.PEACH, CardSuit.HEART, 4)]],
            [new Set<string>()], [{ slash: 1, dodge: 1, peach: 1 }]).total === 0)

    // P4 门禁（前半）：forceBelief 采样把敌方暗牌与牌堆重洗重发，牌必须不重、不丢。
    // 重了说明牌池被重复计入（同一张牌进了两只手），丢了说明发牌循环少发了；
    // 两者都会让 PIMC 在假世界上推演，且不会报错，只能靠这条端到端断言兜住。
    let beliefBroken = ''
    for (let seed = 1; seed <= 20; seed++) {
        const w = build(['guojia', 'zhangfei', 'zhenji'], ['sunquan', 'huatuo', 'caocao'])
        let n = 0
        for (let g = 3; g < 6; g++) {
            w.generals[g].hand = [0, 1].map(() => {
                const c = card(`b${n}`, [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH][n % 3],
                    CardSuit.HEART, (n % 13) + 1)
                n++
                return c
            })
        }
        w.deck = Array.from({ length: 40 }, (_, i) => card(`bd${i}`,
            [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH][i % 3],
            CardSuit.SPADE, (i % 13) + 1))
        const owner = Object.entries(w.players as Record<string, { faction: Faction }>)
            .find(([, p]) => p.faction === Faction.COOL)?.[0]
        if (!owner) { beliefBroken = '找不到冷方玩家'; break }
        determinizeUnknown(w, owner, [{}, {}, {}, {}, {}, {}].map(() => new Set<string>()), seed, true)
        const ids = [...w.generals.slice(3).flatMap((g) => g.hand), ...w.deck].map((c) => c.id)
        if (ids.length !== 46) { beliefBroken = `seed=${seed} 张数 ${ids.length}/46`; break }
        if (new Set(ids).size !== 46) { beliefBroken = `seed=${seed} 重牌 ${46 - new Set(ids).size} 张`; break }
    }
    check('定牌不重不丢（20 个种子 × forceBelief）', beliefBroken === '', beliefBroken)

    // P4 门禁（后半）：公开证据一致性。给暖方三人各记一条「几乎没闪」的放弃证据（权重 0.9 → 折减到 0.1），
    // 混合牌堆重发 60 局。misplaced / duplicate 是硬约束必须恒 0；
    // decline 是软权重（留牌倾向 + 证据只调「发给谁」，不调牌池），发牌仍可能抽到矛盾牌，只能给上界。
    // 基线（200 局探针）：decline 4.67%、misplaced 0、duplicate 0；全闪牌堆会到 47%（牌池里没有替代品）。
    let beliefMisplaced = 0
    let beliefDuplicate = 0
    let beliefDecline = 0
    let beliefCards = 0
    for (let seed = 1; seed <= 60; seed++) {
        const w = build(['guojia', 'zhangfei', 'zhenji'], ['sunquan', 'huatuo', 'caocao'])
        let n = 0
        for (let g = 3; g < 6; g++) {
            w.generals[g].hand = Array.from({ length: 4 }, () => {
                const c = card(`c${n}`, [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH][n % 3],
                    CardSuit.HEART, (n % 13) + 1)
                n++
                return c
            })
            noteDecline(w, g, 'dodge', 0.9)
        }
        w.deck = Array.from({ length: 40 }, (_, i) => card(`cd${i}`,
            [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH][i % 3],
            CardSuit.SPADE, (i % 13) + 1))
        const owner = Object.entries(w.players as Record<string, { faction: Faction }>)
            .find(([, p]) => p.faction === Faction.COOL)?.[0]
        if (!owner) break
        determinizeUnknown(w, owner, [{}, {}, {}, {}, {}, {}].map(() => new Set<string>()), seed, true)
        const audit = takeBeliefAudit()
        beliefMisplaced += audit.misplaced
        beliefDuplicate += audit.duplicate
        beliefDecline += audit.decline
        beliefCards += audit.cards
    }
    check('定牌不违反明牌归属（60 局 misplaced = 0）', beliefMisplaced === 0, beliefMisplaced)
    check('定牌不重牌（60 局 duplicate = 0）', beliefDuplicate === 0, beliefDuplicate)
    check('公开证据违规率有上界（< 10%）', beliefCards > 0 && beliefDecline / beliefCards < 0.1,
        `${beliefDecline}/${beliefCards} = ${(beliefDecline / Math.max(1, beliefCards) * 100).toFixed(2)}%`)
    // 分层发牌（可行集条件化）之后，这套夹具里牌是够的（40 张混合牌堆 / 需 12 张），违规必须是 0；
    // 只有「整池都被排除」时才会退回发矛盾牌，那属于牌池物理上无解，这条夹具不该出现。
    check('定牌不违反公开证据（60 局 decline = 0）', beliefDecline === 0, beliefDecline)

    // 采样与估计同源：采样世界的手牌构成必须与 handDodgeChance 的点估计同向。
    // 两者本该用同一套留牌倾向 + 同一份证据；一旦采样侧偷偷换了口径，AI 就会按「自己都不信的分布」推演，
    // 而这种漂移不会报错、也不会改变手牌张数，只能靠频率对齐来抓。
    const caseOf = () => {
        const s = build(['guojia', 'zhangfei', 'zhenji'], ['sunquan', 'huatuo', 'caocao'])
        let n = 0
        for (let g = 3; g < 6; g++) {
            s.generals[g].hand = Array.from({ length: 4 }, () => {
                const c = card(`e${n}`, [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH][n % 3],
                    CardSuit.HEART, (n % 13) + 1)
                n++
                return c
            })
        }
        s.deck = Array.from({ length: 40 }, (_, i) => card(`ed${i}`,
            [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH][i % 3],
            CardSuit.SPADE, (i % 13) + 1))
        return s
    }
    const probe = caseOf()
    const probeOwner = Object.entries(probe.players as Record<string, { faction: Faction }>)
        .find(([, p]) => p.faction === Faction.COOL)?.[0]
    const estimated = probeOwner ? handDodgeChance(probe, probeOwner, 3) : 0
    let sawDodge = 0
    for (let r = 0; r < 60; r++) {
        const w = caseOf()
        if (!probeOwner) break
        determinizeUnknown(w, probeOwner, [{}, {}, {}, {}, {}, {}].map(() => new Set<string>()), 5000 + r, true)
        if (w.generals[3].hand.some((c) => c.name === BasicCardName.DODGE)) sawDodge++
    }
    check('采样频率与手牌估计同向（差 < 0.25）', Math.abs(sawDodge / 60 - estimated) < 0.25,
        `采样 ${(sawDodge / 60).toFixed(2)} vs 估计 ${estimated.toFixed(2)}`)
}

console.log('[搜索预算]')
{
    check('决策时限口径：简单 5 秒 / 复杂 20 秒',
        DECISION_CLASS_MS.simple === 5000 && DECISION_CLASS_MS.complex === 20000)
    check('复杂档节点上限不放大总步数', DECISION_NODE_CAP.complex === 3840)
    check('关键档与深档归入复杂决策',
        decisionClassOf('critical') === 'complex' && decisionClassOf('deep') === 'complex'
        && decisionClassOf('normal') === 'simple')
    const simple = expectimaxBudget(2, 'normal')
    const complex = expectimaxBudget(2, 'critical')
    check('常规档预算保持原值', simple.plies === 20 && simple.samples === 12 && simple.branches === 2, simple)
    check('响应节点预算不越节点上限',
        simple.nodes <= DECISION_NODE_CAP.simple && complex.nodes <= DECISION_NODE_CAP.complex,
        `simple=${simple.nodes}/${DECISION_NODE_CAP.simple} complex=${complex.nodes}/${DECISION_NODE_CAP.complex}`)
    check('分支成倍放大时下调采样而不是超时', complex.samples < 96 && complex.plies === 40, complex.samples)
    check('ISMCTS 复杂档更深更宽',
        ismctsBudget('critical').depth > ismctsBudget('normal').depth
        && ismctsBudget('critical').iterations > ismctsBudget('normal').iterations)
}

console.log('[对手响应模型]')
{
    const [act, decline] = opponentWeights(0.4)
    check('平均模型按持牌信念加权', Math.abs(act - 0.4) < 1e-9 && Math.abs(decline - 0.6) < 1e-9)
    check('保守对手更少交牌', opponentWeights(0.5, 'conservative')[0] < 0.5)
    check('激进对手更多交牌', opponentWeights(0.5, 'aggressive')[0] > 0.5)
    check('最坏模型取对我方最不利的一支', combineBranches([100, -40], [1, 0], 'worst') === -40)
    check('加权合成期望', combineBranches([100, 0], [0.25, 0.75]) === 25)
    check('两支都无效时返回 NaN', Number.isNaN(combineBranches([NaN, Infinity], [1, 1])))
    check('权重全为零时退回简单平均', combineBranches([10, 30], [0, 0]) === 20)
    check('响应询问映射到对应的响应牌',
        responseBeliefKind('peach_save') === 'peach'
        && responseBeliefKind('aoe_dodge') === 'dodge'
        && responseBeliefKind('arrows_response') === 'slash'
        && responseBeliefKind('skill_yiji_distribute') === null)
}

console.log('[信息集树]')
{
    const pick = () => ismcts<{ picked: string | null; plies: number }>({
        sample: () => ({ picked: null, plies: 0 }),
        choices: () => [{ key: 'burst', score: 20 }, { key: 'defense', score: 18 }],
        apply: (s, key) => {
            s.picked = key
            s.plies++
            return true
        },
        advance: () => false,
        evaluate: (s) => (s.picked === 'burst' ? 120 : -80),
    }, { iterations: 24, depth: 1 })
    const first = pick()
    const again = pick()
    check('选访问次数最多的根动作', first?.key === 'burst', first?.children)
    check('同一输入的树结论可复现', JSON.stringify(first) === JSON.stringify(again))

    const deep = ismcts<{ chain: string[] }>({
        sample: () => ({ chain: [] }),
        choices: (s) => (s.chain.length === 0
            ? [{ key: 'a', score: 10 }, { key: 'b', score: 9 }]
            : [{ key: 'x', score: 5 }, { key: 'y', score: 4 }]),
        apply: (s, key) => {
            s.chain.push(key)
            return true
        },
        advance: () => true,
        evaluate: (s) => (s.chain[0] === 'a' && s.chain[1] === 'x' ? 200 : -50),
    }, { iterations: 40, depth: 2 })
    check('深层节点参与回传', deep !== null && deep.stats.maxDepth === 2, deep?.stats)
    check('两层路径也能选到高价值动作', deep?.key === 'a', deep?.children)

    const skipped = ismcts<{ ok: boolean }>({
        sample: () => ({ ok: true }),
        choices: () => [{ key: 'a', score: 1 }],
        apply: () => true,
        advance: () => false,
        evaluate: () => NaN,
    }, { iterations: 5, depth: 1 })
    check('叶节点分数无效时不回传', skipped === null)

    const failed = ismcts<{ ok: boolean }>({
        sample: () => null,
        choices: () => [{ key: 'a', score: 1 }],
        apply: () => true,
        advance: () => false,
        evaluate: () => 1,
    }, { iterations: 5, depth: 1 })
    check('采样失败时不返回结论', failed === null)

    // 不同世界里的合法动作集不同（手牌不一样）：按每个世界自己的 choices 展开。
    // 只按第一次看到的世界建一次候选表时，另一个世界的动作永远进不了树。
    let world = 0
    const worlds = ismcts<{ world: number; picked: string[] }>({
        sample: () => {
            world = (world + 1) % 2
            return { world, picked: [] }
        },
        choices: (s) => (s.world === 0
            ? [{ key: 'alpha', score: 10 }]
            : [{ key: 'beta', score: 9 }]),
        apply: (s, key) => {
            if (s.picked.length > 0) return false
            if (s.world === 0 && key !== 'alpha') return false
            if (s.world === 1 && key !== 'beta') return false
            s.picked.push(key)
            return true
        },
        advance: () => false,
        evaluate: (s) => (s.picked[0] === 'beta' ? 150 : 100),
    }, { iterations: 20, depth: 1 })
    const alpha = worlds?.children.find((c) => c.key === 'alpha')
    const beta = worlds?.children.find((c) => c.key === 'beta')
    check('不同世界合法动作不同：两个世界的动作都进树并各自拿到访问（availability-aware 展开）',
        !!alpha && !!beta && alpha.visits === 10 && beta.visits === 10 && Math.abs(beta.value - 150) < 1e-9,
        worlds?.children)
    check('visit 数相同时按均值选 beta', worlds?.key === 'beta', worlds?.key)
}

{
    // 建 keep 上下文必须是「只读估算」：不许消耗随机数，否则同一个种子会因为测量而换轨迹。
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 421)
    const before = getRandomCursor()
    buildKeepContext(s, AI_PLAYER_ID, 1)
    const after = getRandomCursor()
    check('buildKeepContext 不消耗随机数', before === after, `before=${before} after=${after}`)
}

{
    // 出牌入口的 keep 上下文只由开关决定：默认不建（等价旧行为），开关打开才建。
    const s = build(['sunquan', 'huatuo', 'caocao'], ['sunquan', 'huatuo', 'caocao'], 421)
    clearKeepContext()
    enterPlayKeepContext(s, AI_PLAYER_ID, 1)
    const offKeptNull = keepCtx === null
    loadPatchBank({ cool: { id: 'keep-ctx-play', rules: [], experiments: { keep_ctx_play: true } } })
    enterPlayKeepContext(s, AI_PLAYER_ID, 1)
    const onBuilt = !!keepCtx && keepCtx.self === s.generals[1]
    loadPatchBank(null)
    clearKeepContext()
    check('出牌入口的 keep 上下文由 keep_ctx_play 开关控制', offKeptNull && onBuilt,
        `off=${offKeptNull} on=${onBuilt} faction=${s.players[AI_PLAYER_ID]?.faction} selfHp=${keepCtx?.self?.hp ?? 'none'}`)
}

// 我这块用的小脚手架：建一局、把自己的武将换到 2 号位、手牌交给我。
function jwState(generalId: string, hand: any[], setup?: (s: any) => void): any {
    const s = createLocalMatch(Faction.COOL, 31) as any
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhaoyun_jing', 'zhenji'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['caocao', 'guojia', 'huatuo'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.attackUsedThisTurn = 0
    s.log = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
    s.generals[2] = createGeneralInstance(getGeneralById(generalId)!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B)
    s.generals[2].hand = hand
    setup?.(s)
    return s
}

{
    // 捐往（张嶷）：拼点「输」才是收益——输家可以拿拼点牌里的伤害牌直接打对手，并继续拼点。
    // 所以挑牌时反过来求输：点数值最小的伤害牌（这里 3 点【杀】），而不是点数最大的那张。
    check('【捐往】AI 拼点挑点数值最小的伤害牌（主动求输）', (() => {
        let chosen = ''
        const s = jwState('zhangni', [
            card('jw1', BasicCardName.DODGE, CardSuit.HEART, 7),
            card('jw2', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK),
            card('jw3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
            card('jw4', BasicCardName.PEACH, CardSuit.HEART, 12),
        ], (s) => {
            // 拼点对象要给敌人手牌；同一阵营的 0 号位是队友
            s.generals[0].hand = []
            s.generals[3].hand = [card('jw5', BasicCardName.DODGE, CardSuit.SPADE, 5),
                card('jw6', BasicCardName.DODGE, CardSuit.SPADE, 6)]
        })
        handleUseSkill(s, AI_PLAYER_ID, { skillId: 'zhangni_juanwang' } as any)
        handleRespond(s, AI_PLAYER_ID, { targetIndices: [3] } as any)
        aiRespond(s, AI_PLAYER_ID)
        chosen = `${s.pindian?.sunqian_shuomeng_firstCard?.name ?? ''}`
        return chosen === BasicCardName.ATTACK
    })())
    // 捐往：付代价时优先「用拼点牌打出去」，而不是掉 1 点体力——这一刀才是多刀的来源。
    check('【捐往】付代价时优先用拼点牌打出去', (() => {
        const opts = [
            { action: 'juanwang_card', label: '使用拼点牌中的伤害牌' },
            { action: 'juanwang_hp', label: '失去 1 点体力' },
        ]
        let pick = ''
        const s = jwState('zhangni', [card('jw7', BasicCardName.DODGE, CardSuit.HEART, 7)])
        pick = String(pickSkillOption(s, s.generals[2], AI_PLAYER_ID, 'zhangni_juanwang_pay', opts, {} as never))
        return pick === 'juanwang_card'
    })())
    // 捐往：手里有伤害牌、敌人有手牌就该在出牌阶段报价（之前整条技能没有报价点）。
    check('【捐往】手里有伤害牌时进入出牌候选', (() => {
        const s = jwState('zhangni', [
            card('jw8', BasicCardName.ATTACK, CardSuit.CLUB, 3),
            card('jw9', BasicCardName.DODGE, CardSuit.HEART, 8),
        ], (st) => {
            st.generals[2].hp = 4
            st.generals[3].hand = [card('jw10', BasicCardName.DODGE, CardSuit.SPADE, 5)]
        })
        const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        return keys.some((key) => key.includes('zhangni_juanwang'))
    })())
    // 攒和一次都换不成时不报价：0 次交换既不给基本牌、也不触发「本轮失效」，
    // 报价就是一个不消耗次数、反复重发的空动作（seed 3637 的 3000 步死循环）。
    check('【攒和】一次都换不成时不报价', (() => {
        const s = jwState('feishi', [
            card('zh44', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('zh45', BasicCardName.DODGE, CardSuit.HEART, 5),
        ], (st) => {
            // 所有人都只有 2 张：差值链（1/2/3）一步也接不上
            for (const i of [0, 1, 3, 4, 5]) {
                st.generals[i].hand = [card(`zh4${i}`, BasicCardName.ATTACK, CardSuit.CLUB, 6),
                    card(`zh5${i}`, BasicCardName.DODGE, CardSuit.SPADE, 7)]
            }
        })
        const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        return !keys.some((key) => key.includes('feishi_zanhe'))
    })())
    // 神君 + 八龙：折掉的若都是基本/装备，转成锦囊用出去能把手里锦囊抬成最大一类，评分要额外加分。
    check('【神君】带八龙时优先选锦囊出口', (() => {
        let pick = ''
        const s = jwState('xunshu_zu', [card('sj5', BasicCardName.ATTACK, CardSuit.SPADE, 3)], (st) => {
            st.generals[2].shenjunCards = ['sj5']
            st.generals[2].shenjunNames = ['draw_two', 'peach']
            st.generals[2].hp = 3
        })
        pick = String(pickSkillOption(s, s.generals[2], AI_PLAYER_ID, 'xunshu_zu_shenjun_use', [
                { action: 'shenjun_0', label: '当【无中生有】使用' },
                { action: 'shenjun_1', label: '当【桃】使用' },
            ], { xunshu_zu_shenjun_names: ['draw_two', 'peach'] } as never))
        return pick === 'shenjun_0'
    })())
}{
    // 出牌阶段「留桃 / 吃桃」= ResponseType.PEACH_SAVE 的语义：桃只能对自己用，
    // 所以决策不是「有没有 pending」，而是「这一张该不该现在吃掉」。
    // 规则层按净收益比：吃 = 回体力 + 少弃一张 + 躲开被拆顺；留 = 更值得保的那个人。
    type PeachInput = Parameters<typeof peachKeepByRule>[0]
    const keep = (p: Partial<PeachInput> = {}): PeachInput => ({
        hp: 3, maxHp: 4, hand: 3, handLimit: 3, teamPeaches: 1, allyLowHp: false,
        incoming: 0, selfWorth: 72, allyWorth: 0, exposure: 0, ...p,
    })
    const verdictOf = (p: Partial<PeachInput>) => peachKeepByRule(keep(p))?.eat ?? null
    check('满血不主动吃桃', verdictOf({ hp: 4, teamPeaches: 3, allyLowHp: true, incoming: 2 }) === false)
    check('1 血且本轮有伤害先把自己抬起来', verdictOf({ hp: 1, teamPeaches: 1, incoming: 1 }) === true)
    check('队里桃够分（含队友手上的）就吃，别攥着', verdictOf({ hp: 2, teamPeaches: 2, allyLowHp: false }) === true)
    // 队友更值得保：自己 2/4 边锋，主帅 1/4 且手里有牌
    check('队里只剩这一张、主帅更值得保 → 留给主帅',
        verdictOf({ hp: 2, selfWorth: 68, allyLowHp: true, allyWorth: 98, teamPeaches: 1 }) === false)
    // 不吃就要在弃牌阶段白扔：超上限 3 张时「吃」同时回血 + 省弃牌
    check('手牌超上限时先吃，这张桃留着也要弃',
        verdictOf({ hp: 2, hand: 6, handLimit: 3, teamPeaches: 1, allyLowHp: true, allyWorth: 98 }) === true)
    // 敌方手牌多 ⇒ 桃在手里攥不住（`peachExposure` 折算），哪怕队友快倒也得先吃掉
    check('敌方拆/顺暴露度高时先吃，别等被夺走',
        verdictOf({ hp: 2, selfWorth: 68, allyLowHp: true, allyWorth: 98, exposure: peachExposure(30) }) === true)
    check('peachExposure 随敌方手牌单调上升，且 0 张时为 0',
        peachExposure(0) === 0 && peachExposure(6) < peachExposure(12) && peachExposure(12) < peachExposure(30))
    check('survivalWorth 里主帅高于同血量的边锋', survivalWorth({ commander: true, hp: 2, maxHp: 4, hand: 2 })
        > survivalWorth({ commander: false, hp: 2, maxHp: 4, hand: 2 }))
    // 真正的两可：两名队友价值相当、队里只剩一张桃、没人快倒，不猜，交推演。
    check('规则判不出两可时返回 null 交给推演',
        verdictOf({ hp: 3, selfWorth: 76, allyLowHp: true, allyWorth: 70, teamPeaches: 1 }) === null)
    // 团队共享的另一半：队友自己手上就有桃时，他濒死能自救，这张桃的救赎价值要折减，
    // 否则「留桃救人」会变成替一个本来就能自救的人重复囤牌。
    check('队友自己握两张桃时，这张桃不再按「救他一命」的全价留',
        verdictOf({ hp: 2, selfWorth: 68, allyLowHp: true, allyWorth: 98, teamPeaches: 1 }) === false
        && verdictOf({ hp: 2, selfWorth: 68, allyLowHp: true, allyWorth: 98, teamPeaches: 1, allySelfPeaches: 2 }) === true)
    // 推演裁决必须有开关与深度两道闸：默认关着就该直接返回 null，不能悄悄吃采样预算。
    check('deepEatPeach 在 peach_rollout 关闭时不做推演', (() => {
        const s = jwState('caocao', [card('pk1', BasicCardName.PEACH, CardSuit.HEART, 3)])
        loadPatchBank({ cool: { id: 'no-peach-rollout', rules: [], experiments: { peach_rollout: false } } })
        const off = deepEatPeach(s, AI_PLAYER_ID, 2, 'pk1')
        loadPatchBank(null)
        return off === null
    })())
}

console.log('[抓将]')
{
    // 抓将决策要能被审计（`npm run draft:audit`）：拆解必须与候选一一对应，
    // 选中项一定在里面。缺了拆解就只能看到总分，归因不了「是被 base 还是抢人步决定的」。
    const s = createLocalMatch(Faction.WARM, 4321, false, 'brawl')
    const traces: any[] = []
    for (let guard = 0; guard < 200; guard++) {
        if (s.phase !== GamePhase.GENERAL_PICK && s.phase !== GamePhase.DEPLOY) break
        let acted = false
        for (const playerId of [HUMAN_PLAYER_ID, AI_PLAYER_ID]) {
            if (aiAct(s, playerId)) acted = true
            traces.push(...takeDraftTraces())
        }
        if (!acted) break
    }
    const picks = traces.filter((trace) => trace.phase === 'pick')
    check('抓将 trace 记了评分拆解，且选中项必有拆解',
        picks.length > 0 && picks.every((trace) => Array.isArray(trace.pickParts)
            && trace.pickParts.length === trace.candidates.length
            && trace.pickParts.some((entry: any) => entry.id === trace.chosenId)),
        picks.map((trace) => [trace.candidates.length, trace.pickParts?.length]))
}

console.log('[留闪：将面口径]')
{
    // 用户口径：留不留闪看两头——敌方接下来有没有酒杀（界曹植【酒诗】能把手牌转成【酒】），
    // 以及自己是不是被集火的对象（`focusMargin > 0`）。下面用同一套夹具拨这两头。
    const holdOf = (warm: string[], tweak: (s: any) => void) => {
        const s: any = build(warm, ['caozhi_jie', 'zhangfei', 'guojia'], 99)
        for (const g of s.generals) g.hp = 3
        for (const g of s.generals) g.hand = []
        s.generals[3].hp = 2
        s.generals[3].hand = [card('d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
            card('p1', BasicCardName.PEACH, CardSuit.HEART, 3)]
        tweak(s)
        return { ...dodgeHoldValue(s, AI_PLAYER_ID, 3, 0), focus: focusMargin(s, 3), state: s }
    }
    const junk = (s: any) => {
        s.generals[4].hand = [card('s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        s.generals[5].hand = [card('s2', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    }

    loadPatchBank({ warm: { id: 'dodge-hold-face', rules: [], experiments: { dodge_hold_face: true } } })

    // ① 敌方是酒杀将面、牌也够，自己又是队里最该挨打的人 ⇒ 这一刀只掉 1 点，留闪给后面。
    const wineFace = holdOf(['sunquan', 'zhaoyun_jie', 'huatuo'], (s) => {
        junk(s)
        // 嘲讽值已把主帅/主公身份并入；本用例要验证「残血自己被集火」，把队友的主帅位摘下
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[0].hand = [card('w1', BasicCardName.WINE, CardSuit.SPADE, 9),
            card('s3', BasicCardName.ATTACK, CardSuit.SPADE, 10),
            card('d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
        s.generals[1].hand = [card('s4', BasicCardName.ATTACK, CardSuit.HEART, 5)]
        s.generals[2].hand = [card('s5', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    })
    check('酒诗将面 + 被集火 ⇒ 回合外留住这张闪',
        wineFace.focus > 0 && wineFace.hold, [wineFace.focus, wineFace.reason])
    check('留闪的理由写清了是哪张将面在转酒',
        wineFace.reason.includes('caozhi_jie'), wineFace.reason)

    // ② 敌方全队凑不出「酒 + 杀」⇒ 留着只有进回合按上限弃掉的份，不如现在挡掉。
    const thinEnemy = holdOf(['sunquan', 'zhaoyun_jie', 'huatuo'], (s) => {
        junk(s)
        s.generals[0].hand = [card('w1', BasicCardName.WINE, CardSuit.SPADE, 9)]
        s.generals[1].hand = []
        s.generals[2].hand = []
    })
    check('敌方手牌只剩 1 张 ⇒ 不留闪', !thinEnemy.hold, thinEnemy.reason)
    check('薄牌敌方算不出酒杀风险',
        wineSlashFace(thinEnemy.state, AI_PLAYER_ID, 'warm', 3).risk < 0.3,
        wineSlashFace(thinEnemy.state, AI_PLAYER_ID, 'warm', 3))
    // 座位顺序：从 2 号位往后数，3/4/5 号位是暖方，接下来要行动的敌人是 0 号位的界曹植
    check('「接下来要行动」按座位顺序取下一名敌人',
        wineSlashFace(thinEnemy.state, AI_PLAYER_ID, 'warm', 2).nextToAct === 'caozhi_jie',
        wineSlashFace(thinEnemy.state, AI_PLAYER_ID, 'warm', 2).nextToAct)
    // 同一名酒诗敌人：轮到他之前（下一手）比隔着一个队友更该防他那口酒
    const seatState: any = build(['sunquan', 'zhaoyun_jie', 'huatuo'], ['caozhi_jie', 'zhangfei', 'guojia'], 99)
    for (const g of seatState.generals) g.hand = []
    seatState.generals[0].hand = [card('w1', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('s1', BasicCardName.ATTACK, CardSuit.SPADE, 10), card('s2', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    const soonRisk = wineSlashFace(seatState, AI_PLAYER_ID, 'warm', 2).risk
    const laterRisk = wineSlashFace(seatState, AI_PLAYER_ID, 'warm', 0).risk
    check('酒诗将面就在下一手时，酒杀风险高于他排在隔一个座次',
        soonRisk > laterRisk, [soonRisk, laterRisk])

    // ③ 牌够但自己不是集火对象（队友更该挨打）⇒ 不为了「也许有酒」白丢一张闪。
    const notFocus = holdOf(['zhaoyun_jie', 'liubei', 'huatuo'], (s) => {
        junk(s)
        s.generals[0].hand = [card('w1', BasicCardName.WINE, CardSuit.SPADE, 9),
            card('s3', BasicCardName.ATTACK, CardSuit.SPADE, 10),
            card('d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
        s.generals[1].hand = [card('s4', BasicCardName.ATTACK, CardSuit.HEART, 5)]
        s.generals[2].hand = [card('s5', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    })
    check('酒诗将面在手、但自己不是集火对象 ⇒ 正常出闪',
        notFocus.focus <= 0 && !notFocus.hold, [notFocus.focus, notFocus.reason])

    // 实验默认关：同样局面下不得改变既有结论（避免默认口径被悄悄改掉）。
    loadPatchBank(null)
    check('实验默认关时留闪判定不受将面影响',
        !experimentOn('warm', 'dodge_hold_face') && !holdOf(['sunquan', 'zhaoyun_jie', 'huatuo'], (s) => {
            junk(s)
            s.generals[0].hand = [card('w1', BasicCardName.WINE, CardSuit.SPADE, 9),
                card('s3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
            s.generals[1].hand = [card('s4', BasicCardName.ATTACK, CardSuit.HEART, 5)]
            s.generals[2].hand = [card('s5', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
        }).hold, '')
const treasureKeyState = { generals: [{ faction: Faction.WARM }] } as any
    const treasureCard = card('tr1', EquipmentCardName.YUXI, CardSuit.HEART, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.TREASURE })
    check('宝物装备动作键是 equip_treasure，不能误标为 equip_minus_horse',
        optionKeyOfCard(treasureKeyState, 0, treasureCard, []) === 'equip_treasure')
}

console.log('[司马懿反馈：对队友传递所需牌]')
{
    // 缺防御牌：队友有【闪】时拿【闪】，而非随机拆一张
    const s = build(['caocao', 'zhenji', 'machao'], ['simayi', 'sunquan', 'huatuo'], 5301)
    const sima = s.generals[0]
    const ally = s.generals[1]
    sima.hand = []
    ally.hand = [
        card('fb-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('fb-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'simayi_fankui', sourceGeneralIndex: 1 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    aiRespond(s, AI_PLAYER_ID)
    check('反馈：队友有【闪】且自己缺防御时发动并拿到【闪】',
        sima.hand.some((c) => c.id === 'fb-dodge')
        && !sima.hand.some((c) => c.id === 'fb-slash')
        && ally.hand.some((c) => c.id === 'fb-slash'),
        `sima=${sima.hand.map((c) => c.id)} ally=${ally.hand.map((c) => c.id)} ${queue(s)}`)
}
{
    // 既没有【闪】也没有【酒】时，可以拿队友的【酒】补防御
    const s = build(['caocao', 'zhenji', 'machao'], ['simayi', 'sunquan', 'huatuo'], 5302)
    const sima = s.generals[0]
    const ally = s.generals[1]
    sima.hand = []
    ally.hand = [
        card('fb2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('fb2-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'simayi_fankui', sourceGeneralIndex: 1 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    aiRespond(s, AI_PLAYER_ID)
    check('反馈：缺闪也缺酒时从队友处拿【酒】',
        sima.hand.some((c) => c.id === 'fb2-wine') && ally.hand.some((c) => c.id === 'fb2-slash'),
        `sima=${sima.hand.map((c) => c.id)} ally=${ally.hand.map((c) => c.id)} ${queue(s)}`)
}
{
    // 自己有酒但没有闪：缺的是闪，酒不是缺口（队友只有酒时不值得拆队友）
    const s = build(['caocao', 'zhenji', 'machao'], ['simayi', 'sunquan', 'huatuo'], 5303)
    const sima = s.generals[0]
    const ally = s.generals[1]
    sima.hand = [card('fb3-wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
    ally.hand = [card('fb3-wine2', BasicCardName.WINE, CardSuit.SPADE, 8)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'simayi_fankui', sourceGeneralIndex: 1 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('反馈：自己有【酒】、队友也只有【酒】时不拆队友',
        !s.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'simayi_fankui')
        && sima.hand.length === 1 && ally.hand.length === 1,
        `sima=${sima.hand.length} ally=${ally.hand.length} ${queue(s)}`)
}
{
    // 杀多缺连弩：从队友装备区拿【诸葛连弩】
    const s = build(['caocao', 'zhenji', 'machao'], ['simayi', 'sunquan', 'huatuo'], 5304)
    const sima = s.generals[0]
    const ally = s.generals[1]
    sima.hand = [
        card('fb4-slash1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('fb4-slash2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('fb4-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    ally.hand = []
    ally.equip.weapon = card('fb4-crossbow', EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'simayi_fankui', sourceGeneralIndex: 1 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    aiRespond(s, AI_PLAYER_ID)
    check('反馈：杀多缺连弩时从队友处拿【诸葛连弩】',
        sima.hand.some((c) => c.id === 'fb4-crossbow') && !ally.equip.weapon,
        `sima=${sima.hand.map((c) => c.id)} allyWeapon=${ally.equip.weapon?.id} ${queue(s)}`)
}

console.log('[小乔天香：目标选择与界天香后续]')
{
    // 经典天香：优先把伤害转给可击杀的敌人，而不是随便一个敌人
    const s = build(['caocao', 'guojia', 'machao'], ['xiaoqiao', 'sunquan', 'huatuo'], 5311)
    const xq = s.generals[0]
    const machao = s.generals[5]
    s.generals[3].hp = s.generals[3].maxHp
    s.generals[4].hp = s.generals[4].maxHp
    machao.hp = 1
    s.deck = Array.from({ length: 6 }, (_, i) => card('txd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_TIANXIANG_CHOOSE,
        targetGeneralIndex: 0,
        context: {
            skillId: 'xiaoqiao_tianxiang',
            damageAmount: 1,
            attackerIndex: 3,
            xiaoqiao_tianxiang_discardedCardId: 'tx-discard-1',
        },
    } as any]
    s.discard = [card('tx-discard-1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    aiRespond(s, AI_PLAYER_ID)
    check('天香：优先转移给可击杀的敌人',
        machao.hp <= 0 && xq.hp === xq.maxHp,
        `machaoAlive=${machao.alive} hp=${machao.hp} xq=${xq.hp} ${queue(s)}`)
}
{
    // 经典天香：避开卖血郭嘉，转给普通敌人
    const s = build(['machao', 'guojia', 'zhenji'], ['xiaoqiao', 'sunquan', 'huatuo'], 5312)
    const xq = s.generals[0]
    const guojia = s.generals[4]
    const machao = s.generals[3]
    s.generals[5].alive = false
    s.generals[5].hp = 0
    s.deck = Array.from({ length: 6 }, (_, i) => card('txe' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_TIANXIANG_CHOOSE,
        targetGeneralIndex: 0,
        context: {
            skillId: 'xiaoqiao_tianxiang',
            damageAmount: 1,
            attackerIndex: 3,
            xiaoqiao_tianxiang_discardedCardId: 'tx-discard-2',
        },
    } as any]
    s.discard = [card('tx-discard-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    aiRespond(s, AI_PLAYER_ID)
    check('天香：避开卖血郭嘉，选择普通敌人',
        guojia.hp === guojia.maxHp && machao.hp === machao.maxHp - 1 && xq.hp === xq.maxHp,
        `guojia=${guojia.hp} machao=${machao.hp} xq=${xq.hp} ${queue(s)}`)
}
{
    // 经典天香：没有敌人时，可以把伤害转给卖血队友郭嘉（他受伤会摸牌）
    const s = build(['caocao', 'zhenji', 'machao'], ['xiaoqiao', 'guojia', 'huatuo'], 5313)
    const xq = s.generals[0]
    const guojia = s.generals[1]
    xq.hand = [card('tx-own-heart', BasicCardName.ATTACK, CardSuit.HEART, 6)]
    for (const i of [2, 3, 4, 5]) {
        s.generals[i].alive = false
        s.generals[i].hp = 0
    }
    s.deck = Array.from({ length: 8 }, (_, i) => card('txf' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'xiaoqiao_tianxiang', damageAmount: 1, attackerIndex: -1 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('天香：只有卖血队友时也确认发动，并弃掉自己的♥牌',
        s.discard.some((c) => c.id === 'tx-own-heart')
        && s.pendingResponseQueue.some((p) => p.type === ResponseType.SKILL_TIANXIANG_CHOOSE),
        `discard=${s.discard.map((c) => c.id)} ${queue(s)}`)
    aiRespond(s, AI_PLAYER_ID)
    check('天香：把伤害转给卖血队友郭嘉，由其承受伤害并摸牌',
        xq.hp === xq.maxHp && guojia.hp === guojia.maxHp - 1,
        `xq=${xq.hp} guojia=${guojia.hp} ${queue(s)}`)
}
{
    // 界天香后续：对敌人选「失去体力」，让弃牌回到敌人手里且不触发受伤摸牌
    const s = build(['caocao', 'zhenji', 'machao'], ['xiaoqiao_jie', 'guojia', 'huatuo'], 5314)
    const caocao = s.generals[3]
    const txCard = card('tx-opt-enemy', BasicCardName.DODGE, CardSuit.HEART, 2)
    s.discard = [txCard]
    const hpBefore = caocao.hp
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_TIANXIANG_OPTION,
        targetGeneralIndex: 0,
        context: {
            chosenIndex: 3,
            damageAmount: 1,
            attackerIndex: 0,
            xiaoqiao_tianxiang_discardedCardId: 'tx-opt-enemy',
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('界天香：对敌人选择失去体力，弃牌交给敌人',
        caocao.hp === hpBefore - 1 && caocao.hand.some((c) => c.id === 'tx-opt-enemy')
        && !s.discard.some((c) => c.id === 'tx-opt-enemy'),
        `hp=${caocao.hp} hand=${caocao.hand.map((c) => c.id)} discard=${s.discard.map((c) => c.id)}`)
}
{
    // 界天香后续：对卖血队友选「造成伤害」，触发卖血且不把弃牌交给队友
    const s = build(['caocao', 'zhenji', 'machao'], ['xiaoqiao_jie', 'guojia', 'huatuo'], 5315)
    const guojia = s.generals[1]
    const txCard = card('tx-opt-ally', BasicCardName.DODGE, CardSuit.HEART, 4)
    s.discard = [txCard]
    s.deck = Array.from({ length: 5 }, (_, i) => card('tx-ally-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const hpBefore = guojia.hp
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_TIANXIANG_OPTION,
        targetGeneralIndex: 0,
        context: {
            chosenIndex: 1,
            damageAmount: 1,
            attackerIndex: 3,
            xiaoqiao_tianxiang_discardedCardId: 'tx-opt-ally',
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('界天香：对卖血队友选择造成伤害，弃牌不交给队友',
        guojia.hp === hpBefore - 1 && !guojia.hand.some((c) => c.id === 'tx-opt-ally')
        && s.discard.some((c) => c.id === 'tx-opt-ally'),
        `hp=${guojia.hp} hand=${guojia.hand.map((c) => c.id)} discard=${s.discard.map((c) => c.id)}`)
}

console.log('[突袭目标与指定牌]')
{
    {
        const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 9001)
        s.generals[0].hand = []
        s.generals[3].hand = [
            card('txa1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('txa2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        s.generals[3].hasActed = true
        s.generals[4].hand = [
            card('txb1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('txb2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        s.generals[4].hasActed = false
        s.generals[5].hand = []
        rememberCards(s, 3, s.generals[3].hand, '检查')
        rememberCards(s, 4, s.generals[4].hand, '检查')
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_TUXI_CHOOSE,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhangliao_tuxi', remainingPicks: 1, zhangliao_tuxi_cap: 2,
                zhangliao_tuxi_skipAll: true,
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('突袭优先选择尚未行动的敌人',
            s.generals[4].hand.length === 1 && s.generals[3].hand.length === 2,
            `enemy3=${s.generals[3].hand.length} enemy4=${s.generals[4].hand.length}`)
    }
    {
        const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 9002)
        s.generals[0].hand = []
        s.generals[3].hp = 1
        s.generals[3].hand = [card('txf-d', BasicCardName.DODGE, CardSuit.HEART, 4)]
        rememberCards(s, 3, s.generals[3].hand, '检查')
        s.generals[4].hand = [
            card('txf-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('txf-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        rememberCards(s, 4, s.generals[4].hand, '检查')
        s.generals[5].hand = []
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_TUXI_CHOOSE,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhangliao_tuxi', remainingPicks: 1, zhangliao_tuxi_cap: 2,
                zhangliao_tuxi_skipAll: true,
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('突袭优先偷集火目标的防御牌',
            s.generals[3].hand.length === 0 && s.generals[4].hand.length === 2,
            `focus=${s.generals[3].hand.length} other=${s.generals[4].hand.length}`)
    }
    {
        const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 9003)
        s.generals[0].hand = []
        s.generals[2].hand = []
        for (const idx of [3, 4, 5]) s.generals[idx].hand = []
        const keep = card('txg-d', BasicCardName.DODGE, CardSuit.HEART, 4)
        const slash = card('txg-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
        s.generals[1].hand = [keep, slash]
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhangliao_tuxi', skillName: '突袭', skipAction: false,
                zhangliao_tuxi_cap: 2, maxTargets: 2,
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('突袭从队友手里精确拿关键牌（杀）',
            s.generals[0].hand.length === 1 && s.generals[0].hand[0].id === slash.id
            && s.generals[1].hand.length === 1 && s.generals[1].hand[0].id === keep.id,
            `zl=${s.generals[0].hand.map(c => c.id)} ally=${s.generals[1].hand.map(c => c.id)}`)
    }
    {
        const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 9006)
        s.generals[0].hand = []
        for (const idx of [2, 3, 4, 5]) s.generals[idx].hand = []
        const keep = card('txw-d', BasicCardName.DODGE, CardSuit.HEART, 4)
        const bow = card('txw-b', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        s.generals[1].hand = [keep, bow]
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhangliao_tuxi', skillName: '突袭', skipAction: false,
                zhangliao_tuxi_cap: 2, maxTargets: 2,
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('突袭从队友手里精确拿距离武器',
            s.generals[0].hand.length === 1 && s.generals[0].hand[0].id === bow.id
            && s.generals[1].hand.length === 1 && s.generals[1].hand[0].id === keep.id,
            `zl=${s.generals[0].hand.map(c => c.id)} ally=${s.generals[1].hand.map(c => c.id)}`)
    }
    {
        const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 9004)
        s.generals[0].hand = []
        s.generals[3].hand = [
            card('txu-l1', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK),
            card('txu-l2', TrickCardName.LIGHTNING, CardSuit.SPADE, 3, CardCategory.TRICK),
        ]
        rememberCards(s, 3, s.generals[3].hand, '检查')
        s.generals[4].hand = [
            card('txu-u1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('txu-u2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        s.generals[5].hand = []
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_TUXI_CHOOSE,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhangliao_tuxi', remainingPicks: 1, zhangliao_tuxi_cap: 2,
                zhangliao_tuxi_skipAll: true,
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('突袭优先偷补了未知牌的敌人',
            s.generals[4].hand.length === 1 && s.generals[3].hand.length === 2,
            `knownWeak=${s.generals[3].hand.length} unknown=${s.generals[4].hand.length}`)
    }
    {
        const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 9005)
        s.generals[0].hand = []
        s.generals[3].hand = [card('txk-1', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK)]
        rememberCards(s, 3, s.generals[3].hand, '检查')
        s.generals[4].hand = [
            card('txk-2', TrickCardName.LIGHTNING, CardSuit.SPADE, 3, CardCategory.TRICK),
            card('txk-3', TrickCardName.LIGHTNING, CardSuit.SPADE, 4, CardCategory.TRICK),
            card('txk-4', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK),
        ]
        rememberCards(s, 4, s.generals[4].hand, '检查')
        s.generals[5].hand = []
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_TUXI_CHOOSE,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhangliao_tuxi', remainingPicks: 1, zhangliao_tuxi_cap: 2,
                zhangliao_tuxi_skipAll: true,
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('突袭优先削减手牌多的强敌',
            s.generals[4].hand.length === 2 && s.generals[3].hand.length === 1,
            `oneCard=${s.generals[3].hand.length} threeCards=${s.generals[4].hand.length}`)
    }
}

console.log('[操作规则：吕布/马超/庞德/贾诩/貂蝉]')
{
    const fresh = (s: any, idx: number, faction: Faction, deck: any[] = []) => {
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = idx
        s.activePlayerFaction = faction
        s.attackUsedThisTurn = 0
        s.log = []
        s.pendingResponseQueue = []
        s.deck = deck
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
            g.alive = true
        }
    }
    const known = (s: any, idx: number, hand: any[]) => {
        s.generals[idx].hand = hand
        rememberCards(s, idx, hand, 'check')
    }

    // 吕布/马超：集火目标应优先吃【杀】，高防但非集火目标即使挨刀也不赚
    for (const generalId of ['lvbu', 'machao']) {
        const s = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', generalId], 77)
        fresh(s, 2, Faction.COOL, Array.from({ length: 10 }, (_, i) =>
            card(`sf-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, ((i % 9) + 1) as any)))
        s.generals[3].seatRole = SeatRole.FLANK_A
        s.generals[4].seatRole = SeatRole.FLANK_B
        s.generals[5].seatRole = SeatRole.FLANK_A
        s.generals[0].seatRole = SeatRole.FLANK_A
        s.generals[1].seatRole = SeatRole.COMMANDER
        s.generals[2].seatRole = SeatRole.FLANK_B
        known(s, 2, [
            card('sf-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('sf-dg', BasicCardName.DODGE, CardSuit.HEART, 2),
        ])
        s.generals[3].hp = 4
        known(s, 3, [card('sf-f3', BasicCardName.DODGE, CardSuit.HEART, 3)])
        s.generals[4].hp = 4
        s.generals[4].hand = []
        s.generals[4].equip.armor = card('sf-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        s.generals[5].hp = 4
        known(s, 5, [card('sf-f5', BasicCardName.DODGE, CardSuit.CLUB, 4)])
        for (let i = 0; i < 5; i++) {
            addLog(s, '【孙权】对【曹操】使用了♠7【杀】',
                { visual: 'use', actorSeat: 0, targetSeats: [3], round: 1 })
        }
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check(`${generalId}：杀优先打集火目标而非高防非集火目标`,
            log.includes('对【曹操】使用了') && !log.includes('对【甄姬】使用了'), log)
    }

    // 马超铁骑：对敌方发动；被借刀杀人逼着砍队友时不应发动
    {
        const s = build(['machao', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 1 },
        } as any]
        aiAct(s, AI_PLAYER_ID)
        check('铁骑（马超）：被逼砍队友时不发动', !s.pendingResponseQueue.some(
            (p) => pendingCtx(p).skillId === 'machao_tieqi'), queue(s))
    }
    {
        const s = build(['machao', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.deck = [card('tq-d', BasicCardName.PEACH, CardSuit.HEART, 5)]
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3 },
        } as any]
        aiAct(s, AI_PLAYER_ID)
        check('铁骑（马超）：对敌方目标仍会发动', !s.pendingResponseQueue.some(
            (p) => pendingCtx(p).skillId === 'machao_tieqi'), queue(s))
    }

    // 庞德：鞬出优先拆关键装备（八卦阵），不拆弱武器/手牌
    {
        const s = build(['caocao', 'zhenji', 'guojia'], ['pangde', 'sunquan', 'huatuo'], 201)
        fresh(s, 0, Faction.COOL)
        const victim = s.generals[3]
        victim.hand = [card('pdh', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        victim.equip.weapon = card('pdw', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
        victim.equip.armor = card('pda', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        s.pendingResponseQueue = [{
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: 0,
            context: {
                skillId: 'pangde_jianchu', targetIndex: 3, trickType: 'dismantle', label: '鞬出',
                pangde_jianchu_userIndex: 0, attackCardId: 'x',
                attackCard: card('x', BasicCardName.ATTACK, CardSuit.SPADE, 8),
            },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('庞德鞬出：优先拆关键防具而非弱武器/手牌',
            !victim.equip.armor && !!victim.equip.weapon && victim.hand.length === 1,
            `armor=${!!victim.equip.armor} weapon=${!!victim.equip.weapon} hand=${victim.hand.length}`)
    }

    // 贾诩：完杀回合优先破坏集火目标手牌；乱武等拆顺先结算
    {
        const s = build(['caocao', 'zhenji', 'guojia'], ['jiaxu', 'sunquan', 'huatuo'], 301)
        fresh(s, 0, Faction.COOL, Array.from({ length: 10 }, (_, i) =>
            card(`jd${i}`, BasicCardName.PEACH, CardSuit.CLUB, ((i % 9) + 1) as any)))
        known(s, 0, [
            card('jx-dis', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
            card('jx-dg', BasicCardName.DODGE, CardSuit.HEART, 4),
        ])
        for (const i of [1, 2]) known(s, i, [card(`ja${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7)])
        for (const i of [3, 4, 5]) known(s, i, [
            card(`je${i}h1`, BasicCardName.DODGE, CardSuit.HEART, 2),
            card(`je${i}h2`, BasicCardName.DODGE, CardSuit.CLUB, 5),
        ])
        const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
        check('贾诩：有拆时先破手牌、乱武延后报价',
            keys.some((k) => k.startsWith('dismantle')) && !keys.includes('skill:luanwu'),
            keys.join(','))
    }
    for (const victimIdx of [3, 4]) {
        const s = build(['caocao', 'zhenji', 'guojia'], ['jiaxu', 'sunquan', 'huatuo'], 302 + victimIdx)
        fresh(s, 0, Faction.COOL)
        for (const i of [3, 4, 5]) {
            s.generals[i].seatRole = i === 3 ? SeatRole.COMMANDER
                : (i === 4 ? SeatRole.FLANK_A : SeatRole.FLANK_B)
            known(s, i, [card(`vw${i}`, BasicCardName.DODGE, CardSuit.HEART, 2)])
            s.generals[i].equip.armor = card(`va${i}`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        }
        const focus = analyzeStrategy(s, AI_PLAYER_ID).focusIndex
        check(`完杀夹具：集火目标是 3 号位（当前 ${victimIdx}）`, focus === 3,
            `focus=${focus}`)
        s.pendingResponseQueue = [{
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: 0,
            context: { skillId: 'jiaxu_wansha', targetIndex: victimIdx, trickType: 'dismantle', label: '拆' },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        const victim = s.generals[victimIdx]
        if (victimIdx === focus) {
            check('完杀：拆顺优先拆集火目标手牌', victim.hand.length === 0 && !!victim.equip.armor,
                `focus=${focus} hand=${victim.hand.length} armor=${!!victim.equip.armor}`)
        } else {
            check('完杀：拆顺对非集火目标先拆装备', victim.hand.length === 1 && !victim.equip.armor,
                `focus=${focus} hand=${victim.hand.length} armor=${!!victim.equip.armor}`)
        }
    }
    {
        const s = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 311)
        // 牌堆用普通的杀/闪混合：原来 10 张全♣桃时，默认开启的宏动作 PIMC 会认定
        // 【制衡】弃【过河拆桥】必摸回一张桃（median -119 vs 拆 -184），把规则层
        // 已选对的「拆甄姬的已知桃」翻成制衡；这里要考的是拆的目标口径，不是牌堆
        // 全是桃时的推演巧合。
        fresh(s, 0, Faction.COOL, Array.from({ length: 10 }, (_, i) => i < 5
            ? card(`bd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, ((i % 9) + 1) as any)
            : card(`bd${i}`, BasicCardName.DODGE, CardSuit.HEART, ((i % 9) + 1) as any)))
        s.generals[3].seatRole = SeatRole.COMMANDER
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[5].seatRole = SeatRole.FLANK_B
        known(s, 0, [card('bd-dis', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)])
        known(s, 3, [
            card('bh1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('bh2', BasicCardName.DODGE, CardSuit.CLUB, 5),
        ])
        known(s, 4, [
            card('bp', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
            card('bd2', BasicCardName.DODGE, CardSuit.HEART, 4),
        ])
        known(s, 5, [card('b5', BasicCardName.DODGE, CardSuit.SPADE, 6)])
        for (const i of [1, 2]) known(s, i, [card(`ba${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('非完杀：无拆集火手牌时先拆队友的已知桃',
            log.includes('对【甄姬】使用') && log.includes('过河拆桥') && !log.includes('对【曹操】使用'),
            log)
    }

    // 贾诩乱武：与南蛮/决斗的先后、残血时机、敌方杀多不乱武
    {
        const lwState = (hand: any[], setup: (s: any) => void, seed: number, hp = 3) => {
            const s = build(['caocao', 'zhenji', 'guojia'], ['jiaxu', 'sunquan', 'huatuo'], seed)
            fresh(s, 0, Faction.COOL, Array.from({ length: 10 }, (_, i) =>
                card(`lwd${i}`, BasicCardName.PEACH, CardSuit.CLUB, ((i % 9) + 1) as any)))
            s.generals[0].hp = hp
            s.generals[3].seatRole = SeatRole.FLANK_A
            s.generals[4].seatRole = SeatRole.COMMANDER
            s.generals[5].seatRole = SeatRole.FLANK_B
            known(s, 0, hand)
            setup(s)
            return s
        }
        const lwHand = [
            card('lw-nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
            card('lw-dg', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('lw-dg2', BasicCardName.DODGE, CardSuit.HEART, 5),
        ]
        const allSlash = (s: any) => {
            for (const i of [1, 2, 3, 4, 5]) known(s, i, [
                card(`cs${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`cd${i}`, BasicCardName.DODGE, CardSuit.HEART, 2),
            ])
        }
        const c1 = lwState(lwHand, allSlash, 321)
        const c1Keys = listPlayOptions(c1, AI_PLAYER_ID).map((o) => o.key)
        check('乱武牌序：全员有杀时先南蛮入侵',
            c1Keys.includes('barbarians') && !c1Keys.includes('skill:luanwu'), c1Keys.join(','))
        aiAct(c1, AI_PLAYER_ID)
        check('乱武牌序：先南蛮后实际打出南蛮',
            c1.log.some((l) => l.text.includes('南蛮入侵')), c1.log.map((l) => l.text).join(' | '))

        const c2 = lwState(lwHand, (s) => {
            for (const i of [1, 2]) known(s, i, [
                card(`as${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`ad${i}`, BasicCardName.DODGE, CardSuit.HEART, 2),
            ])
            for (const i of [3, 4, 5]) known(s, i, [card(`ed${i}`, BasicCardName.DODGE, CardSuit.HEART, 2)])
        }, 322)
        const c2Keys = listPlayOptions(c2, AI_PLAYER_ID).map((o) => o.key)
        check('乱武牌序：队友有杀、敌人无杀时直接乱武',
            c2Keys.includes('skill:luanwu') && !c2Keys.includes('barbarians'), c2Keys.join(','))
        aiAct(c2, AI_PLAYER_ID)
        check('乱武牌序：直接乱武实际发动乱武',
            c2.log.some((l) => l.text.includes('乱武')), c2.log.map((l) => l.text).join(' | '))

        const timingSetup = (s: any) => {
            known(s, 1, [card('t1d', BasicCardName.DODGE, CardSuit.HEART, 2)])
            known(s, 2, [
                card('t2s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('t2d', BasicCardName.DODGE, CardSuit.HEART, 3),
            ])
            known(s, 3, [
                card('t3s', BasicCardName.ATTACK, CardSuit.SPADE, 8),
                card('t3d', BasicCardName.DODGE, CardSuit.HEART, 4),
            ])
            known(s, 4, [
                card('t4s', BasicCardName.ATTACK, CardSuit.SPADE, 9),
                card('t4d', BasicCardName.DODGE, CardSuit.HEART, 5),
            ])
            known(s, 5, [card('t5d', BasicCardName.DODGE, CardSuit.HEART, 6)])
        }
        const dodgeHand = [
            card('tm-dg', BasicCardName.DODGE, CardSuit.HEART, 4),
            card('tm-dg2', BasicCardName.DODGE, CardSuit.HEART, 5),
        ]
        const t3 = lwState(dodgeHand, timingSetup, 331, 3)
        const t3Keys = listPlayOptions(t3, AI_PLAYER_ID).map((o) => o.key)
        check('乱武时机：满血收益一般时留到下回合', !t3Keys.includes('skill:luanwu'), t3Keys.join(','))
        const t2 = lwState(dodgeHand, timingSetup, 332, 2)
        const t2Keys = listPlayOptions(t2, AI_PLAYER_ID).map((o) => o.key)
        check('乱武时机：残血时略微激进直接发动', t2Keys.includes('skill:luanwu'), t2Keys.join(','))

        const duelHand = [
            card('dl-1', TrickCardName.DUEL, CardSuit.SPADE, 3, CardCategory.TRICK),
            card('dl-2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('dl-3', BasicCardName.ATTACK, CardSuit.SPADE, 8),
            card('dl-4', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        const duelSetup = (s: any) => {
            for (const i of [1, 2]) known(s, i, [
                card(`da${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`dd${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1),
            ])
            for (const i of [3, 4, 5]) known(s, i, [card(`de${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2)])
            known(s, 3, [
                card('d3s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('d3d', BasicCardName.DODGE, CardSuit.HEART, 4),
            ])
        }
        const d1 = lwState(duelHand, duelSetup, 341)
        const d1Keys = listPlayOptions(d1, AI_PLAYER_ID).map((o) => o.key)
        check('乱武牌序：决斗能耗掉唯一杀时先决斗再乱武',
            d1Keys.includes('duel') && !d1Keys.includes('skill:luanwu'), d1Keys.join(','))

        const d2 = lwState(duelHand, (s) => {
            for (const i of [1, 2]) known(s, i, [
                card(`da${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`dd${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1),
            ])
            for (const i of [3, 4, 5]) known(s, i, [
                card(`ds${i}a`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`ds${i}b`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
                card(`de${i}`, BasicCardName.DODGE, CardSuit.HEART, 4),
            ])
        }, 342)
        const d2Keys = listPlayOptions(d2, AI_PLAYER_ID).map((o) => o.key)
        check('乱武牌序：敌方多杀时先决斗、不急着乱武',
            d2Keys.includes('duel') && !d2Keys.includes('skill:luanwu'), d2Keys.join(','))
    }

    // 帷幕：带防具/+1马的贾诩被拆顺时，无懈收益更高；集火目标再加成
    {
        const roleFocus = [SeatRole.COMMANDER, SeatRole.FLANK_A, SeatRole.FLANK_B,
            SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        const roleFlank = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B,
            SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        const negValue = (allyIds: string[], targetIdx: number, roles: SeatRole[], seed: number) => {
            const s = build(['caocao', 'zhenji', 'guojia'], allyIds, seed)
            fresh(s, 3, Faction.WARM)
            s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
            s.generals.forEach((g: any, i: number) => {
                g.seatRole = roles[i]
                g.hand = []
                g.hp = g.maxHp
            })
            s.generals[1].hand = [card('ng-k', TrickCardName.NEGATE, CardSuit.CLUB, 2, CardCategory.TRICK)]
            const target = s.generals[targetIdx]
            target.hand = [
                card('ng-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
                card('ng-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
                card('ng-h3', BasicCardName.DODGE, CardSuit.HEART, 4),
            ]
            target.equip.armor = card('ng-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            target.equip.plus_horse = card('ng-horse', EquipmentCardName.PLUS_HORSE, CardSuit.SPADE, 5,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
            s.generals[3].hand = [card('ng-dis', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
            s.negateWindow = {
                trickCardName: TrickCardName.DISMANTLE,
                trickUserIndex: 3,
                trickTargetIndex: targetIdx,
                trickTargetName: '目标',
                isCurrentlyNegated: false,
                hasFollowUpResponse: true,
                passedPlayerIds: [],
                startedAt: Date.now(),
                anyoneHasNegate: true,
                trickCardId: 'ng-dis',
                negateCount: 0,
            } as any
            const margin = focusMargin(s, targetIdx)
            aiAct(s, AI_PLAYER_ID)
            const trace = takeRespondTrace() as any
            return { margin, raw: Number(trace?.meta?.negateRawValue ?? 0) }
        }
        const weimuFocus = negValue(['jiaxu', 'sunquan', 'huatuo'], 0, roleFocus, 431)
        const weimuFlank = negValue(['jiaxu', 'sunquan', 'huatuo'], 0, roleFlank, 433)
        const normalFocus = negValue(['huatuo', 'sunquan', 'jiaxu'], 0, roleFocus, 434)
        check('帷幕无懈：贾诩带防具/+1马被拆时收益高于非帷幕',
            weimuFocus.margin > 0 && weimuFocus.raw >= normalFocus.raw + 6,
            `weimu=${weimuFocus.raw} normal=${normalFocus.raw} margin=${weimuFocus.margin}`)
        check('帷幕无懈：贾诩是集火目标时收益更高',
            weimuFlank.margin < 0 && weimuFocus.raw >= weimuFlank.raw + 6,
            `focus=${weimuFocus.raw} flank=${weimuFlank.raw}`)
    }

    // 闭月：正常发动；会影响队友缔盟/清忠配合时放弃
    {
        const biyueState = (allyIds: string[], hands: number[], seed: number) => {
            const s = build(['caocao', 'zhenji', 'guojia'], ['diaochan', ...allyIds], seed)
            fresh(s, 0, Faction.COOL, [card('by-d', BasicCardName.PEACH, CardSuit.HEART, 5)])
            s.generals[0].hand = Array.from({ length: hands[0] }, (_, i) =>
                card(`by-dc${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, ((i % 9) + 2) as any))
            s.generals[1].hand = Array.from({ length: hands[1] }, (_, i) =>
                card(`by-a1${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, ((i % 9) + 2) as any))
            s.generals[2].hand = Array.from({ length: hands[2] }, (_, i) =>
                card(`by-a2${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, ((i % 9) + 2) as any))
            for (let i = 0; i < 3; i++) {
                s.generals[3 + i].hand = Array.from({ length: hands[3 + i] }, (_, j) =>
                    card(`by-e${i}-${j}`, BasicCardName.DODGE, CardSuit.DIAMOND, ((j % 9) + 2) as any))
            }
            s.pendingResponseQueue = [{
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: 0,
                context: { skillId: 'diaochan_biyue', skillName: '闭月', description: '结束阶段摸一张牌' },
            } as any]
            return s
        }
        const runBiyue = (allyIds: string[], hands: number[], seed: number) => {
            const s = biyueState(allyIds, hands, seed)
            const before = s.generals[0].hand.length
            aiAct(s, AI_PLAYER_ID)
            return {
                before,
                after: s.generals[0].hand.length,
                log: s.log.map((l) => l.text).join(' | '),
            }
        }
        const normal = runBiyue(['huatuo', 'sunquan'], [1, 2, 2, 2, 2, 2], 411)
        check('闭月：通常发动并摸一张',
            normal.log.includes('发动【闭月】') && normal.after === normal.before + 1,
            `${normal.before}->${normal.after} ${normal.log}`)
        const dimeng = runBiyue(['lusu_jie', 'sunquan'], [1, 5, 5, 6, 4, 4], 412)
        check('闭月：会影响队友缔盟配合时放弃',
            dimeng.log.includes('放弃发动【闭月】') && dimeng.after === dimeng.before,
            `${dimeng.before}->${dimeng.after} ${dimeng.log}`)
        const qingzhong = runBiyue(['luzhi', 'sunquan'], [0, 3, 2, 0, 2, 2], 413)
        check('闭月：会影响队友清忠配合时放弃',
            qingzhong.log.includes('放弃发动【闭月】') && qingzhong.after === qingzhong.before,
            `${qingzhong.before}->${qingzhong.after} ${qingzhong.log}`)
        const qingzhongOk = runBiyue(['huatuo', 'sunquan'], [0, 3, 2, 0, 2, 2], 414)
        check('闭月：没有队友配合冲突时仍发动',
            qingzhongOk.log.includes('发动【闭月】') && qingzhongOk.after === qingzhongOk.before + 1,
            `${qingzhongOk.before}->${qingzhongOk.after} ${qingzhongOk.log}`)
    }

    // 离间：空城诸葛亮可作决斗发起者（t2），贾诩可作决斗目标（t1，无色决斗不受帷幕限制），智迟陈宫不能作目标
    {
        const pairedLog = (lineup: [string[], string[]], handSetup: (s: any) => void, seed: number) => {
            const s = build(lineup[0], lineup[1], seed)
            fresh(s, 0, Faction.COOL)
            s.generals[0].hand = [card(`lj-cost${seed}`, BasicCardName.DODGE, CardSuit.HEART, 2)]
            handSetup(s)
            rememberCards(s, 0, s.generals[0].hand, 'check')
            aiAct(s, AI_PLAYER_ID)
            return s.log.map((l) => l.text).join(' | ')
        }
        const kongFight = pairedLog([['zhugeliang', 'caocao', 'guojia'], ['diaochan', 'sunquan', 'machao']], (s) => {
            s.generals[3].seatRole = SeatRole.COMMANDER
            s.generals[4].seatRole = SeatRole.FLANK_A
            s.generals[5].seatRole = SeatRole.FLANK_B
            known(s, 1, [card('lj-k-sq', BasicCardName.ATTACK, CardSuit.SPADE, 7)])
            known(s, 2, [card('lj-k-mc', BasicCardName.ATTACK, CardSuit.SPADE, 8)])
            s.generals[3].hand = []
            known(s, 4, [card('lj-k-cc', BasicCardName.ATTACK, CardSuit.SPADE, 9)])
            known(s, 5, [card('lj-k-gj', BasicCardName.ATTACK, CardSuit.SPADE, 10)])
        }, 511)
        check('离间：空城诸葛亮可对带杀队友发起决斗',
            kongFight.includes('【诸葛亮】【离间】视为对【孙权】使用一张【决斗】'), kongFight)

        const weimuTarget = pairedLog([['jiaxu', 'caocao', 'guojia'], ['diaochan', 'sunquan', 'machao']], (s) => {
            s.generals[3].seatRole = SeatRole.COMMANDER
            s.generals[4].seatRole = SeatRole.FLANK_A
            s.generals[5].seatRole = SeatRole.FLANK_B
            known(s, 1, [card('lj-w-sq', BasicCardName.ATTACK, CardSuit.SPADE, 7)])
            s.generals[2].hand = []
            known(s, 3, [card('lj-w-jx', BasicCardName.ATTACK, CardSuit.SPADE, 6)])
            known(s, 4, [
                card('lj-w-c1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
                card('lj-w-c2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            ])
            known(s, 5, [
                card('lj-w-g1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card('lj-w-g2', BasicCardName.ATTACK, CardSuit.CLUB, 11),
            ])
        }, 514)
        check('离间：无色决斗可指定帷幕贾诩为目标',
            weimuTarget.includes('【孙权】【离间】视为对【贾诩】使用一张【决斗】'), weimuTarget)

        const zhichiTarget = pairedLog([['chengong', 'caocao', 'guojia'], ['diaochan', 'sunquan', 'machao']], (s) => {
            s.generals[3].seatRole = SeatRole.COMMANDER
            s.generals[4].seatRole = SeatRole.FLANK_A
            s.generals[5].seatRole = SeatRole.FLANK_B
            known(s, 1, [card('lj-z-sq', BasicCardName.ATTACK, CardSuit.SPADE, 7)])
            s.generals[2].hand = []
            s.generals[3].hand = []
            s.generals[3].zhichiImmuneTurn = s.activeGeneralIndex
            known(s, 4, [card('lj-z-cc', BasicCardName.ATTACK, CardSuit.SPADE, 9)])
            known(s, 5, [card('lj-z-gj', BasicCardName.ATTACK, CardSuit.SPADE, 10)])
        }, 513)
        check('离间：智迟陈宫不会被选为决斗目标',
            zhichiTarget.includes('离间') && !zhichiTarget.includes('视为对【陈宫】使用一张【决斗】'),
            zhichiTarget)
    }
}

console.log('[操作规则：大乔/甘宁/诸葛亮]')
{
    const fresh = (s: any, idx: number, faction: Faction) => {
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = idx
        s.activePlayerFaction = faction
        s.attackUsedThisTurn = 0
        s.log = []
        s.pendingResponseQueue = []
        s.deck = []
        s.negateWindow = undefined
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
            g.alive = true
            g.judgeZone = []
            g.equip = {}
        }
    }
    const known = (s: any, idx: number, hand: any[]) => {
        s.generals[idx].hand = hand
        rememberCards(s, idx, hand, 'check')
    }

    // 界大乔国色：先拆己方乐还是先乐对方，取决于谁出牌价值更高
    {
        const s = build(['sunquan', 'caocao', 'machao'], ['daqiao_jie', 'huatuo', 'guojia'], 601)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [
            card('g-d', TrickCardName.LIGHTNING, CardSuit.DIAMOND, 2, CardCategory.TRICK),
            card('g-b', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ]
        s.generals[1].judgeZone = [card('g-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        known(s, 3, [card('g-sq', BasicCardName.ATTACK, CardSuit.SPADE, 8)])
        known(s, 4, [card('g-cc', BasicCardName.ATTACK, CardSuit.SPADE, 9)])
        known(s, 5, [card('g-mc', BasicCardName.ATTACK, CardSuit.SPADE, 10)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('界大乔国色：队友出牌价值更高时先拆队友乐不思蜀',
            log.includes('弃置【华佗】判定区的【乐不思蜀】') && !log.includes('对【孙权】'), log)
    }
    {
        const s = build(['caocao', 'machao', 'guojia'], ['daqiao_jie', 'sunquan', 'huatuo'], 602)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [
            card('g2-d', TrickCardName.LIGHTNING, CardSuit.DIAMOND, 2, CardCategory.TRICK),
            card('g2-b', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ]
        s.generals[1].judgeZone = [card('g2-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        known(s, 1, [card('g2-a', BasicCardName.ATTACK, CardSuit.SPADE, 8)])
        known(s, 2, [card('g2-c', BasicCardName.ATTACK, CardSuit.SPADE, 8)])
        for (const i of [3, 4, 5]) known(s, i, [card('g2-e' + i, BasicCardName.ATTACK, CardSuit.SPADE, 8)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('界大乔国色：对方出牌价值更高时乐对方而非拆队友乐',
            log.includes('对【马超】放置') && !log.includes('并弃置【孙权】判定区'), log)
    }

    // 甘宁奇袭：不能拆自己判定区
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['ganning', 'caocao', 'guojia'], 603)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [card('q-x', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 7, CardCategory.TRICK)]
        s.generals[0].judgeZone = [card('q-selfle', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        known(s, 3, [card('q-e3', BasicCardName.DODGE, CardSuit.HEART, 2)])
        known(s, 4, [card('q-e4', BasicCardName.DODGE, CardSuit.HEART, 3)])
        known(s, 5, [card('q-e5', BasicCardName.DODGE, CardSuit.HEART, 4)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('甘宁奇袭：不拆自己判定区的乐不思蜀',
            log.includes('对【孙权】使用') && s.generals[0].judgeZone.length === 1, log)
    }
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['ganning_jie', 'caocao', 'guojia'], 604)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [card('qj-x', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 7, CardCategory.TRICK)]
        s.generals[0].judgeZone = [card('qj-selfle', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        known(s, 3, [card('qj-e3', BasicCardName.DODGE, CardSuit.HEART, 2)])
        known(s, 4, [card('qj-e4', BasicCardName.DODGE, CardSuit.HEART, 3)])
        known(s, 5, [card('qj-e5', BasicCardName.DODGE, CardSuit.HEART, 4)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('界甘宁奇袭：不拆自己判定区的乐不思蜀',
            log.includes('弃置【孙权】区域内的一张牌') && s.generals[0].judgeZone.length === 1, log)
    }

    // 过河拆桥：队友判定区 > 集火目标防御牌 > 敌方距离 > 敌方用牌能力
    {
        const s = build(['sunquan', 'caocao', 'guojia'], ['ganning', 'huatuo', 'machao'], 811)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [card('al-dis', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
        s.generals[1].judgeZone = [card('al-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        s.generals[4].equip.armor = card('al-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        known(s, 4, [card('al-h4', BasicCardName.DODGE, CardSuit.HEART, 2)])
        known(s, 3, [card('al-h3', BasicCardName.DODGE, CardSuit.HEART, 3)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('过河拆桥：优先拆队友判定区的乐不思蜀',
            log.includes('对【华佗】使用') && !log.includes('对【曹操】使用'), log)
    }
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['ganning', 'caocao', 'guojia'], 605)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [card('dm1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
        for (const i of [3, 4, 5]) {
            known(s, i, [card('dmh' + i, BasicCardName.DODGE, CardSuit.HEART, 2)])
        }
        s.generals[4].equip.armor = card('dma', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        s.generals[3].equip.plus_horse = card('dmh3', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('过河拆桥：优先拆集火目标的防御牌',
            log.includes('对【孙权】使用') && !log.includes('对【貂蝉】使用'), log)
    }
    {
        const s = build(['sunquan', 'caocao', 'machao'], ['ganning', 'huatuo', 'guojia'], 803)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [card('dt-dis', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
        s.generals[2].hp = 1
        s.generals[5].equip.weapon = card('dt-bow', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        known(s, 5, [card('dt-h5', BasicCardName.DODGE, CardSuit.HEART, 2)])
        known(s, 4, [card('dt-h4', BasicCardName.DODGE, CardSuit.HEART, 3)])
        s.generals[3].hand = []
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('过河拆桥：优先拆威胁残血队友的距离装备',
            log.includes('对【马超】使用') && !log.includes('对【曹操】使用'), log)
    }
    {
        const s = build(['caocao', 'sunquan', 'huatuo'], ['ganning', 'guojia', 'machao'], 804)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [card('ha-dis', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
        known(s, 3, [card('ha-h3', BasicCardName.DODGE, CardSuit.HEART, 2)])
        known(s, 5, [card('ha-h5', BasicCardName.DODGE, CardSuit.HEART, 2)])
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('过河拆桥：优先拆用牌能力强的敌人',
            log.includes('对【华佗】使用') && !log.includes('对【曹操】使用'), log)
    }
    {
        const s = build(['caocao', 'zhenji', 'guojia'], ['ganning', 'huatuo', 'machao'], 813)
        fresh(s, 0, Faction.COOL)
        s.generals[3].seatRole = SeatRole.COMMANDER
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[5].seatRole = SeatRole.FLANK_B
        known(s, 3, [card('sf-focus-hand', BasicCardName.DODGE, CardSuit.HEART, 2)])
        s.generals[3].equip.armor = card('sf-focus-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        s.generals[3].equip.weapon = card('sf-focus-weapon', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 3,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
        s.pendingResponseQueue = [{
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: 0,
            context: { targetIndex: 3, trickType: 'dismantle' },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        const v = s.generals[3]
        check('过河拆桥：集火目标先拆防具而非手牌/武器',
            !v.equip.armor && v.hand.length === 1 && !!v.equip.weapon,
            `armor=${!!v.equip.armor} hand=${v.hand.length} weapon=${!!v.equip.weapon}`)
    }
    {
        const s = build(['caocao', 'zhenji', 'guojia'], ['ganning', 'huatuo', 'machao'], 814)
        fresh(s, 0, Faction.COOL)
        s.generals[3].seatRole = SeatRole.COMMANDER
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[5].seatRole = SeatRole.FLANK_B
        known(s, 3, [card('sf2-focus-hand', BasicCardName.DODGE, CardSuit.HEART, 2)])
        s.generals[3].equip.weapon = card('sf2-focus-weapon', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 3,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
        s.pendingResponseQueue = [{
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: 0,
            context: { targetIndex: 3, trickType: 'dismantle' },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        const v = s.generals[3]
        check('过河拆桥：集火目标无防具时先拆手牌而非武器',
            v.hand.length === 0 && !!v.equip.weapon,
            `hand=${v.hand.length} weapon=${!!v.equip.weapon}`)
    }

    // 大乔流离：被集火且范围内只有卖血队友时可转给队友；普通队友不转
    {
        const s = build(['daqiao', 'guojia', 'caocao'], ['sunquan', 'machao', 'zhenji'], 801)
        fresh(s, 3, Faction.WARM)
        s.generals[3].seatRole = SeatRole.COMMANDER
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[5].seatRole = SeatRole.FLANK_B
        s.generals[3].hand = [
            card('ll-j', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('ll-d', BasicCardName.DODGE, CardSuit.HEART, 2),
        ]
        known(s, 4, [card('ll-g', BasicCardName.DODGE, CardSuit.HEART, 3)])
        const slash = card('ll-sl', BasicCardName.ATTACK, CardSuit.SPADE, 8)
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 3,
            context: {
                skillId: 'daqiao_liuli', skillName: '流离',
                description: '弃1张牌，将此杀转移给攻击范围内另一角色',
                attackerIndex: 2, attackCard: slash, requiredDodges: 1,
            },
        } as any]
        aiRespond(s, HUMAN_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('大乔流离：被集火且范围内仅卖血队友时转给队友',
            log.includes('发动【流离】，将杀转移给【郭嘉】') && s.pendingResponseQueue[0]?.targetGeneralIndex === 4,
            `${log}/${queue(s)}`)
    }
    {
        const s = build(['daqiao', 'sunquan', 'guojia'], ['caocao', 'machao', 'zhenji'], 802)
        fresh(s, 3, Faction.WARM)
        s.generals[3].seatRole = SeatRole.COMMANDER
        s.generals[4].seatRole = SeatRole.FLANK_A
        s.generals[5].seatRole = SeatRole.FLANK_B
        s.generals[3].hand = [
            card('l2-j', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('l2-d', BasicCardName.DODGE, CardSuit.HEART, 2),
        ]
        known(s, 4, [card('l2-g', BasicCardName.DODGE, CardSuit.HEART, 3)])
        const slash = card('l2-sl', BasicCardName.ATTACK, CardSuit.SPADE, 8)
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 3,
            context: {
                skillId: 'daqiao_liuli', skillName: '流离',
                description: '弃1张牌，将此杀转移给攻击范围内另一角色',
                attackerIndex: 2, attackCard: slash, requiredDodges: 1,
            },
        } as any]
        aiRespond(s, HUMAN_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('大乔流离：被集火但范围内仅普通队友时放弃',
            log.includes('放弃发动【流离】') && s.generals[3].hand.length === 2,
            `${log}/${s.generals[3].hand.length}`)
    }

    // 空城诸葛亮：非下家时队友不给牌；下家/马上行动时不受限
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['liubei', 'caocao', 'zhugeliang'], 607)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [
            card('r2-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('r2-2', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('r2-3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        ]
        s.generals[0].hp = 3
        known(s, 1, [card('r2-c', BasicCardName.DODGE, CardSuit.HEART, 4)])
        s.generals[2].hand = []
        aiAct(s, AI_PLAYER_ID)
        const log = s.log.map((l) => l.text).join(' | ')
        check('仁德：不把牌给非下家空城诸葛亮',
            log.includes('给了【曹操】') && !log.includes('【诸葛亮】') && s.generals[2].hand.length === 0, log)
    }
    {
        const s = build(['sunquan', 'caocao', 'machao'], ['guojia', 'huatuo', 'zhugeliang'], 620)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [
            card('yj1-self1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('yj1-self2', BasicCardName.DODGE, CardSuit.HEART, 3),
            card('yj1-self3', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        s.generals[1].hand = [
            card('yj1-a1', BasicCardName.DODGE, CardSuit.CLUB, 2),
            card('yj1-a2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        ]
        s.generals[2].hand = []
        check('遗计：不把牌给非下家空城诸葛亮',
            pickYijiReceiver(s.generals, 0, Faction.COOL, { state: s }) === 1,
            `pick=${pickYijiReceiver(s.generals, 0, Faction.COOL, { state: s })}`)
    }
    {
        const s = build(['sunquan', 'caocao', 'machao'], ['guojia', 'zhugeliang', 'huatuo'], 621)
        fresh(s, 0, Faction.COOL)
        s.generals[0].hand = [
            card('yj2-self1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('yj2-self2', BasicCardName.DODGE, CardSuit.HEART, 3),
            card('yj2-self3', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        s.generals[1].hand = []
        s.generals[2].hand = [
            card('yj2-a1', BasicCardName.DODGE, CardSuit.CLUB, 2),
            card('yj2-a2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        ]
        check('遗计：会把牌给马上行动的空城诸葛亮',
            pickYijiReceiver(s.generals, 0, Faction.COOL, { state: s }) === 1,
            `pick=${pickYijiReceiver(s.generals, 0, Faction.COOL, { state: s })}`)
    }
    {
        const s = build(['sunquan', 'caocao', 'machao'], ['diaochan', 'huatuo', 'zhugeliang'], 630)
        fresh(s, 0, Faction.COOL)
        s.generals[1].hand = [
            card('zy-a1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('zy-a2', BasicCardName.DODGE, CardSuit.HEART, 3),
            card('zy-a3', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        s.generals[2].hand = []
        const payload: any = {}
        respondChooseTarget(s, AI_PLAYER_ID,
            { skillId: 'bulianshi_zhuiyi', candidateIndices: [1, 2] } as any, 0, payload)
        check('追忆目标：跳过非下家空城诸葛亮',
            payload.targetIndex === 1, JSON.stringify(payload))
    }

    // 诸葛亮观星：非集火时优先拿团队共享牌；被集火/被迫空城时先拿可用牌，不把已知牌全置底
    {
        const mk = (focused: boolean) => {
            const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang', 'lvbu', 'zhangfei'], 805)
            fresh(s, 0, Faction.COOL)
            if (focused) {
                s.generals[0].seatRole = SeatRole.COMMANDER
                s.generals[1].hand = []
                s.generals[2].hand = []
            }
            const cards = [
                card('ng-n', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK),
                card('ng-p', BasicCardName.PEACH, CardSuit.HEART, 3),
                card('ng-d', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('ng-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card('ng-e', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
            ]
            s.pendingResponseQueue = [{
                type: ResponseType.SKILL_GUANXING_ARRANGE,
                targetGeneralIndex: 0,
                context: { guanxingCards: cards },
            } as any]
            return s
        }
        const sheltered = mk(false)
        aiRespond(sheltered, AI_PLAYER_ID)
        check('观星：非集火时优先保留团队共享牌（无懈）',
            sheltered.deck.slice(0, 2).map((c) => c.id).join(',') === 'ng-p,ng-n',
            sheltered.deck.map((c) => c.id).join(','))
        const focused = mk(true)
        aiRespond(focused, AI_PLAYER_ID)
        check('观星：被集火空城时先拿已知可用牌而非赌未知牌',
            focused.deck.length === 5
                && focused.deck.slice(0, 2).map((c) => c.id).join(',') === 'ng-p,ng-s',
            focused.deck.map((c) => c.id).join(','))
    }
}



console.log('[新校准规则：徐晃 / 孙策 / 曹操 / 夏侯惇]')
{
    // 断粮：留牌只认黑色非锦囊牌；黑锦囊不能当兵粮
    const xhState = build(['caocao', 'sunquan', 'zhenji'], ['xuhuang', 'guanyu', 'machao'])
    const xhTend = handTendencyOf(xhState.generals[0])
    const blackSlash = card('xh-bs', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const blackTrick = card('xh-bt', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK)
    check('断粮：黑色基本牌保留权重上升，黑锦囊保持中性',
        cardTendencyWeight(blackSlash, xhTend) > 1 && cardTendencyWeight(blackTrick, xhTend) === 1,
        `${cardTendencyWeight(blackSlash, xhTend)} / ${cardTendencyWeight(blackTrick, xhTend)}`)

    // 断粮目标：手牌少优先；摸牌阶段有额外收益（英姿）优先
    const dlState = build(['zhouyu', 'caocao', 'zhenji'], ['xuhuang', 'guanyu', 'machao'])
    dlState.generals[3].hand = [card('dl-z1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dlState.generals[4].hand = [
        card('dl-c1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('dl-c2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('dl-c3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    dlState.generals[5].hand = [
        card('dl-m1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('dl-m2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('dl-m3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dl-m4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    check('断粮目标：摸牌阶段有额外收益（英姿）比普通多牌目标优先',
        drawPhaseDrawEstimate(dlState, dlState.generals[3]) > 0
        && duanliangTargetPriority(dlState, 3) > duanliangTargetPriority(dlState, 4)
        && duanliangTargetPriority(dlState, 4) > duanliangTargetPriority(dlState, 5),
        [3, 4, 5].map(i => duanliangTargetPriority(dlState, i)).join(','))

    // 孙策激昂：留牌时红杀、决斗、桃、酒权重上升
    const scState = build(['caocao', 'sunquan', 'zhenji'], ['sunce', 'guanyu', 'machao'])
    const sc = scState.generals[0]
    for (const [label, c] of [
        ['红杀', card('sc-rs', BasicCardName.ATTACK, CardSuit.HEART, 8)],
        ['决斗', card('sc-duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK)],
        ['桃', card('sc-peach', BasicCardName.PEACH, CardSuit.HEART, 3)],
        ['酒', card('sc-wine', BasicCardName.WINE, CardSuit.SPADE, 9)],
    ] as const) {
        check(`激昂：孙策留牌时${label}权重上升`, skillKeepDelta(c as any, sc) > 0, skillKeepDelta(c as any, sc))
    }

    // 激昂：队友杀孙策优先红杀（孙策摸牌），敌人杀孙策优先黑杀（不给摸）
    const scRedSlash = card('sc-red', BasicCardName.ATTACK, CardSuit.HEART, 7)
    const scBlackSlash = card('sc-black', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    check('激昂：队友杀孙策优先红杀',
        sunceSlashColorBonus(scState, 1, 0, scRedSlash) > sunceSlashColorBonus(scState, 1, 0, scBlackSlash))
    check('激昂：敌人杀孙策优先黑杀',
        sunceSlashColorBonus(scState, 3, 0, scBlackSlash) > sunceSlashColorBonus(scState, 3, 0, scRedSlash))

    // 曹操横槊：准备阶段有【杀】且有敌方魏势力角色时发动
    const hsState = build(['zhangliao', 'guanyu', 'machao'], ['caocao', 'xiahoudun', 'sunquan'])
    hsState.generals[0].hand = [card('hs-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    hsState.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'caocao_hengshuo' },
    } as any]
    aiRespond(hsState, AI_PLAYER_ID)
    check('横槊：曹操准备阶段有杀时发动并进入选杀询问', !!findPending(hsState, 'caocao_hengshuo_pick'),
        queue(hsState).join(' '))

    // 曹操奸雄：可拿的伤害牌价值高且自己体力安全时，主动放弃出闪
    const jxState = build(['sunquan', 'guanyu', 'machao'], ['caocao', 'zhangliao', 'xiahoudun'])
    const jxDodge = card('jx-dg', BasicCardName.DODGE, CardSuit.HEART, 2)
    jxState.generals[0].hand = [jxDodge]
    const jxFire = card('jx-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 8)
    jxState.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, attackCard: jxFire, requiredDodges: 1, dodgesReceived: 0 },
    } as any]
    aiRespond(jxState, AI_PLAYER_ID)
    check('奸雄：高价值伤害牌当前且体力安全时放弃出闪拿牌',
        jxState.generals[0].hp < jxState.generals[0].maxHp
        && jxState.generals[0].hand.some(c => c.id === jxDodge.id),
        `hp=${jxState.generals[0].hp} hand=${jxState.generals[0].hand.map(c => c.id).join(',')}`)

    // 夏侯惇刚烈：面对敌方伤害牌且体力安全时主动放弃出闪
    const glState = build(['sunquan', 'guanyu', 'machao'], ['xiahoudun', 'zhangliao', 'caocao'])
    const glDodge = card('gl-dg', BasicCardName.DODGE, CardSuit.HEART, 2)
    glState.generals[0].hand = [glDodge]
    glState.deck = [card('gl-deck', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    const glSlash = card('gl-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    glState.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, attackCard: glSlash, requiredDodges: 1, dodgesReceived: 0 },
    } as any]
    aiRespond(glState, AI_PLAYER_ID)
    check('刚烈：敌方杀且体力安全时放弃出闪发动刚烈',
        glState.generals[0].hp < glState.generals[0].maxHp
        && glState.generals[0].hand.some(c => c.id === glDodge.id),
        `hp=${glState.generals[0].hp} hand=${glState.generals[0].hand.map(c => c.id).join(',')}`)

    // 卖血不抬高留闪：孙策（激昂）也不应因卖血把闪抬到防御基线之上
    check('激昂：孙策的留闪不因卖血额外抬高',
        handTendencyOf(scState.generals[0]).dodge <= 1.1, handTendencyOf(scState.generals[0]))

    // 英魂（孙坚）：优先队友模式A；X=0 给队友模式B；没有队友时 X=2 放弃、X≥3 才给敌人模式B
    const yhState = build(['caocao', 'zhenji', 'xiahoudun'], ['sunjian', 'guanyu', 'machao'])
    yhState.generals[1].hand = [card('yh-a1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    yhState.generals[2].hand = [
        card('yh-b1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('yh-b2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const yhAlly = pickYinghunPlan(yhState, 0, 2)
    check('英魂：X=2 给手牌最少的队友摸2弃1',
        yhAlly.action === 'modeA' && yhAlly.targetIndex === 1, yhAlly)
    const yhZero = pickYinghunPlan(yhState, 0, 0)
    check('英魂：界孙坚满血 X=0 给队友摸1弃0',
        yhZero.action === 'modeB' && yhZero.targetIndex === 1, yhZero)

    const yhAlone = build(['caocao', 'zhenji', 'xiahoudun'], ['sunjian', 'guanyu', 'machao'])
    yhAlone.generals[1].alive = false
    yhAlone.generals[2].alive = false
    yhAlone.generals[3].hand = [card('yh-e1', BasicCardName.DODGE, CardSuit.HEART, 2), card('yh-e2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    yhAlone.generals[4].hand = [
        card('yh-f1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('yh-f2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('yh-f3', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    yhAlone.generals[5].hand = [
        card('yh-g1', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('yh-g2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('yh-g3', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('yh-g4', BasicCardName.DODGE, CardSuit.HEART, 10),
    ]
    const yhTwo = pickYinghunPlan(yhAlone, 0, 2)
    check('英魂：没有队友时 X=2 不给敌人（摸1弃2可弃废牌规避）',
        yhTwo.action === 'skip', yhTwo)
    const yhThree = pickYinghunPlan(yhAlone, 0, 3)
    check('英魂：没有队友时 X≥3 给牌最多的敌人摸1弃3/4',
        yhThree.action === 'modeB' && yhThree.targetIndex === 5, yhThree)

    // 青囊（华佗）：通常不对敌方使用；敌方仅「1 血未觉醒的魂姿将（孙策）」例外
    const qnState = build(['sunce', 'caocao', 'zhenji'], ['huatuo', 'guanyu', 'machao'])
    qnState.generals[0].hand = [card('qn-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    for (const g of qnState.generals) { g.hp = g.maxHp }
    // 己方马超 2/4 受伤，敌方全员满血：选己方
    qnState.generals[2].hp = 2
    const qnAlly = pickQingnangPlan(qnState.generals[0], 0, qnState.generals, qnState.generals[0].faction, 1)
    check('青囊：己方已受伤时选己方', qnAlly?.targetIndex === 2, qnAlly)
    // 己方全员满血、敌方普通角色 1 血：不用青囊救敌人
    qnState.generals[2].hp = qnState.generals[2].maxHp
    qnState.generals[4].hp = 1
    const qnEnemyPlain = pickQingnangPlan(qnState.generals[0], 0, qnState.generals, qnState.generals[0].faction, 1)
    check('青囊：不对普通敌方 1 血角色使用', qnEnemyPlain === null, qnEnemyPlain)
    // 敌方孙策 1 血未觉醒：回血可阻止其魂姿觉醒 → 例外选他
    qnState.generals[4].hp = qnState.generals[4].maxHp
    qnState.generals[3].hp = 1
    qnState.generals[3].awakened = false
    const qnEnemySunce = pickQingnangPlan(qnState.generals[0], 0, qnState.generals, qnState.generals[0].faction, 1)
    check('青囊：敌方 1 血未觉醒孙策例外（回血阻止觉醒）',
        qnEnemySunce?.targetIndex === 3, qnEnemySunce)

    // 青囊：自己不加血就要弃牌时自己优先（即使有更残血的队友）
    const qnSelf = build(['caocao', 'zhenji', 'xiahoudun'], ['huatuo', 'guanyu', 'machao'])
    for (const g of qnSelf.generals) { g.hp = g.maxHp }
    qnSelf.generals[0].hp = 1  // 华佗 1/3，手牌 3 > 体力 1，回合结束要弃 2 张
    qnSelf.generals[0].hand = [
        card('qn-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qn-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('qn-s3', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    qnSelf.generals[2].hp = 1  // 马超 1/4 更残，但华佗不奶自己要爆牌
    const qnSelfOverflow = pickQingnangPlan(qnSelf.generals[0], 0, qnSelf.generals, qnSelf.generals[0].faction, 1)
    check('青囊：自己不加血就要弃牌时自己优先',
        qnSelfOverflow?.targetIndex === 0, qnSelfOverflow)

    // 青囊：主帅/主公优先，其次体力最低
    const qnLord = build(['caocao', 'zhenji', 'xiahoudun'], ['huatuo', 'guanyu', 'machao'])
    for (const g of qnLord.generals) { g.hp = g.maxHp }
    qnLord.generals[0].hand = [card('qn-l1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    qnLord.generals[1].hp = 3  // 关羽（主帅）3/4
    qnLord.generals[2].hp = 1  // 马超（边锋）1/4
    const qnLordPick = pickQingnangPlan(qnLord.generals[0], 0, qnLord.generals, qnLord.generals[0].faction, 1)
    check('青囊：主帅优先于边锋', qnLordPick?.targetIndex === 1, qnLordPick)
    qnLord.generals[1].hp = qnLord.generals[1].maxHp  // 主帅满血，只剩马超受伤
    const qnLowPick = pickQingnangPlan(qnLord.generals[0], 0, qnLord.generals, qnLord.generals[0].faction, 1)
    check('青囊：己方非主帅时选体力最低的受伤角色', qnLowPick?.targetIndex === 2, qnLowPick)

    // 孙尚香：留牌对桃没有特别倾向；枭姬让装备更该留（被乐留牌 / 五谷选牌都吃这一层）
    const ssxState = build(['caocao', 'zhenji', 'xiahoudun'], ['sunshangxiang', 'guanyu', 'machao'])
    const ssx = ssxState.generals[0]
    const ssxTend = handTendencyOf(ssx)
    check('孙尚香：桃不再吃「治疗核心」的额外留牌加分', ssxTend.peach <= 1.15, ssxTend)
    const ssxPeach = card('ssx-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    check('孙尚香：桃没有专属留牌倾向', skillKeepDelta(ssxPeach, ssx) === 0, skillKeepDelta(ssxPeach, ssx))
    const ssxArmor = card('ssx-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('孙尚香：枭姬让装备牌留牌更值钱（被乐留牌）',
        skillKeepDelta(ssxArmor, ssx) > 0, skillKeepDelta(ssxArmor, ssx))

    // 结姻：桃在特定时候也是低价值牌，可作为支付；但古锭刀/残血空手时不发动
    const jySlash = card('jy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const jyDodge = card('jy-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    const jyPeach = card('jy-peach', BasicCardName.PEACH, CardSuit.HEART, 4)
    const jyLowPeach = pickJieyinPayment([jySlash, jyDodge, jyPeach],
        (c) => c.name === BasicCardName.PEACH ? 10 : 80,
        { enemyHasGuding: false, selfHp: 3, selfMaxHp: 3 })
    check('结姻：桃相对低价值时也可作为支付牌',
        !!jyLowPeach && jyLowPeach.some((c) => c.name === BasicCardName.PEACH), jyLowPeach)
    check('结姻：敌方有古锭刀且付完空手时不发动',
        pickJieyinPayment([jySlash, jyDodge], () => 50,
            { enemyHasGuding: true, selfHp: 3, selfMaxHp: 3 }) === null)
    check('结姻：残血付完空手时不发动',
        pickJieyinPayment([jySlash, jyDodge], () => 50,
            { enemyHasGuding: false, selfHp: 2, selfMaxHp: 3 }) === null)
    check('结姻：手里 3 张牌时正常支付最低两张',
        pickJieyinPayment([jySlash, jyDodge, jyPeach], () => 50,
            { enemyHasGuding: true, selfHp: 3, selfMaxHp: 3 })?.length === 2)

    // 爆发：队友给牌时孙尚香同栏换装、黄月英拿锦囊都更值钱
    ssx.equip.armor = ssxArmor
    const ssxArmorGift = card('ssx-armor-gift', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const gyArmored = createGeneralInstance(getGeneralById('guanyu')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    gyArmored.equip.armor = ssxArmor
    check('孙尚香同栏已有防具时仍愿接新防具（换装触发枭姬），普通武将降分',
        cardNeedScore(ssx, ssxArmorGift) > cardNeedScore(gyArmored, ssxArmorGift),
        `${cardNeedScore(ssx, ssxArmorGift)} vs ${cardNeedScore(gyArmored, ssxArmorGift)}`)
    const hyy = createGeneralInstance(getGeneralById('huangyueying')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    const gyPlain = createGeneralInstance(getGeneralById('guanyu')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    const hyyTrick = card('hyy-trick', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK)
    check('黄月英拿到锦囊的需求高于普通武将（集智爆发）',
        cardNeedScore(hyy, hyyTrick) > cardNeedScore(gyPlain, hyyTrick),
        `${cardNeedScore(hyy, hyyTrick)} vs ${cardNeedScore(gyPlain, hyyTrick)}`)

    // 赵云-竞：龙胆杀/闪等价；不想被敌人拿走利用就留另一种；救主值得为核心发动
    const zdState = build(['zhangfei', 'machao', 'xuchu_jie'], ['zhaoyun_jing', 'guanyu', 'liubei'])
    const zd = zdState.generals[0]
    const zdSlash = card('zd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const zdFireSlash = card('zd-fire', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
    const zdDodge = card('zd-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    check('龙胆：普通杀留牌价值抬到与闪同档（+10）',
        skillKeepDelta(zdSlash, zd) === 10 && skillKeepDelta(zdDodge, zd) === 0,
        `${skillKeepDelta(zdSlash, zd)} / ${skillKeepDelta(zdDodge, zd)}`)
    check('龙胆：属性杀同样可当闪，补齐与闪的等价差额（+4）',
        skillKeepDelta(zdFireSlash, zd) === 4, skillKeepDelta(zdFireSlash, zd))
    check('龙胆：属性杀同样参与留牌/偷牌取舍',
        longdanTheftDelta(zdFireSlash, zd, { theftBias: 0.3 }) === -8
        && longdanTheftDelta(zdFireSlash, zd, { theftBias: -0.3 }) === 8)
    check('龙胆：非龙胆武将的普通杀不加成',
        skillKeepDelta(zdSlash, zdState.generals[1]) === 0)
    check('龙胆：敌人更想要杀时压低杀、抬高闪（留另一种）',
        longdanTheftDelta(zdSlash, zd, { theftBias: 0.3 }) === -8
        && longdanTheftDelta(zdDodge, zd, { theftBias: 0.3 }) === 8)
    check('龙胆：敌人更想要闪时压低闪、抬高杀',
        longdanTheftDelta(zdSlash, zd, { theftBias: -0.3 }) === 8
        && longdanTheftDelta(zdDodge, zd, { theftBias: -0.3 }) === -8)
    check('龙胆：非龙胆武将不做偷牌取舍',
        longdanTheftDelta(zdSlash, zdState.generals[1], { theftBias: 0.3 }) === 0)
    const zdCtx = buildKeepContext(zdState, AI_PLAYER_ID, 0)
    check('龙胆：buildKeepContext 按敌方菜刀倾向算出 theftBias > 0', zdCtx.theftBias > 0, zdCtx.theftBias)

    // 救主：亏一张牌但保住己方核心；失去体力不算被击杀，低体力也不重罚
    const jzState = build(['caocao', 'zhenji', 'xiahoudun'], ['zhaoyun_jing', 'guanyu', 'machao'])
    const jzZhao = jzState.generals[0]
    jzZhao.hp = 2
    jzZhao.hand = [
        card('jz-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-b', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    jzState.generals[1].hp = 0 // 主帅关羽濒死
    jzState.generals[2].hp = 0 // 边锋马超濒死
    const jzCore = bestSaveMethod(jzState, 0, 1, AI_PLAYER_ID)
    const jzFlank = bestSaveMethod(jzState, 0, 2, AI_PLAYER_ID)
    check('救主：赵云 2 血也会对濒死核心发动救主',
        jzCore?.action === 'jiuzhu', jzCore)
    check('救主：救主帅的成本低于救边锋（保住核心更值）',
        !!jzCore && !!jzFlank && jzCore.cost < jzFlank.cost,
        `${jzCore?.cost} vs ${jzFlank?.cost}`)

    // 雄乱（张绣）/ 黠慧 / 复难：被封锁的手牌不能进求桃候选（候选层与 respond.ts 的拒绝口径对齐，
    // 否则 AI 报出的 payload 会被引擎整张拒绝并兜底成「放弃」）
    {
        const sv = build(['caocao', 'zhenji', 'xiahoudun'], ['zhangxiu', 'guanyu', 'machao'])
        const zx = sv.generals[0]
        const svPeach = card('sv-peach', BasicCardName.PEACH, CardSuit.HEART, 4)
        const svWine = card('sv-wine', BasicCardName.WINE, CardSuit.SPADE, 9)
        zx.hand = [svPeach, svWine]
        sv.turnSerial = 3 // 夹具未走回合流程，显式给一个回合序号供雄乱/复难比对
        sv.generals[1].hp = 0
        zx.handForbiddenTurn = sv.turnSerial
        check('雄乱：被封手牌时桃/自救酒都不进求桃候选',
            bestSaveMethod(sv, 0, 1, AI_PLAYER_ID) === undefined
            && bestSaveMethod(sv, 0, 0, AI_PLAYER_ID) === undefined,
            `${JSON.stringify(bestSaveMethod(sv, 0, 1, AI_PLAYER_ID))} / ${JSON.stringify(bestSaveMethod(sv, 0, 0, AI_PLAYER_ID))}`)
        zx.handForbiddenTurn = sv.turnSerial - 1 // 上一回合的雄乱已到期
        check('雄乱：封锁到期后桃恢复可用',
            bestSaveMethod(sv, 0, 1, AI_PLAYER_ID)?.cardId === svPeach.id)
        svPeach.xiahuiTagged = true
        svPeach.xiahuiHp = zx.hp
        check('黠慧：打标手牌不能进求桃候选', bestSaveMethod(sv, 0, 1, AI_PLAYER_ID) === undefined)
        svPeach.xiahuiTagged = false
        svPeach.xiahuiHp = undefined
        zx.funanSealedTurn = sv.turnSerial
        zx.funanSealedCards = [svPeach.id]
        check('复难：被封锁的牌不能进求桃候选', bestSaveMethod(sv, 0, 1, AI_PLAYER_ID) === undefined)
        zx.funanSealedTurn = undefined
        zx.funanSealedCards = undefined
        check('封锁全部解除后桃重新可用',
            bestSaveMethod(sv, 0, 1, AI_PLAYER_ID)?.cardId === svPeach.id)
    }

    // 刘备：受伤且手里正好两张时，仁德给出两张才能回血（「至少留 1 张」不能一刀切）
    {
        const s = createLocalMatch(Faction.COOL, 44)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['liubei', 'huatuo', 'machao'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['caocao', 'zhenji', 'xiahoudun'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.log = []
        s.deck = Array.from({ length: 8 }, (_, i) => card('rd2-k' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        for (const g of s.generals) { g.hand = []; g.hp = g.maxHp }
        s.generals[0].hp = 2 // 刘备 2/4 受伤
        s.generals[0].hand = [
            card('rd2-a', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('rd2-b', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        ]
        s.generals[1].hand = [card('rd2-h1', BasicCardName.DODGE, CardSuit.HEART, 4)]
        aiAct(s, AI_PLAYER_ID)
        const logText = s.log.map((l: any) => l.text).join(' | ')
        check('仁德：受伤且只有两张手牌时会把两张都给出换回血',
            logText.includes('仁德') && s.generals[0].hp === 3,
            `hp=${s.generals[0].hp} hand=${s.generals[0].hand.length} log=${logText}`)
    }

    // 小乔天香：只要有♥牌通常都会转移伤害保住血线（目标受伤与摸牌照常都发生）
    {
        const s = build(['caocao', 'guojia', 'zhenji'], ['xiaoqiao', 'sunquan', 'huatuo'], 5316)
        const xq = s.generals[0]
        s.generals[1].hp = s.generals[1].maxHp
        s.generals[2].hp = s.generals[2].maxHp
        xq.hp = 2
        xq.hand = [card('tx2-heart', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[4].hp = 2 // 敌方郭嘉受伤：转给他会因受伤+已损失体力摸牌，旧逻辑可能因此不转
        s.deck = Array.from({ length: 8 }, (_, i) => card('tx2-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'xiaoqiao_tianxiang', damageAmount: 1, attackerIndex: 3 },
        } as any]
        aiRespond(s, AI_PLAYER_ID)
        check('天香：有♥牌就确认转移伤害保住自己血线',
            s.discard.some((c) => c.id === 'tx2-heart')
            && s.pendingResponseQueue.some((p) => p.type === ResponseType.SKILL_TIANXIANG_CHOOSE)
            && xq.hp === 2,
            `discard=${s.discard.map((c) => c.id)} xq=${xq.hp} queue=${queue(s)}`)
    }

    // 缓释：敌人的延时锦囊天过、而诸葛瑾没有能让它通过的牌（全是不合格花色）时，强迫改判
    {
        const huanshiChoice = (zjCards: any[], judgeSuit: CardSuit) => {
            const s = build(['caocao', 'zhenji', 'xiahoudun'], ['zhugejin', 'guanyu', 'machao'], 8801)
            s.generals[0].hand = zjCards
            s.generals[3].judgeZone = [card('hs-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
                CardCategory.TRICK, { trickType: 'delayed' as any })]
            s.pendingResponseQueue = [{
                type: ResponseType.JUDGE_INTERVENE,
                targetGeneralIndex: 0,
                context: {
                    judgingGeneralIndex: 3,
                    judgeCard: card('hs-judge', BasicCardName.ATTACK, judgeSuit, 7),
                    delayedTrickName: TrickCardName.OVERINDULGENCE,
                    zhugejin_huanshi_ownerIndex: 0,
                    zhugejin_huanshi_stage: 'ask',
                    toJudgeCardIds: ['hs-le'],
                    currentJudgeIndex: 0,
                    skipAction: false,
                    skipDraw: false,
                },
            } as any]
            takeRespondTrace()
            aiRespond(s, AI_PLAYER_ID)
            return takeRespondTrace()?.chosen ?? ''
        }
        const force = huanshiChoice([card('hs-spade', BasicCardName.ATTACK, CardSuit.SPADE, 7)], CardSuit.HEART)
        check('缓释：敌方乐不思蜀天过且自己没有能让它过的牌时，发动缓释强迫改判',
            force === `${ResponseType.JUDGE_INTERVENE}:activate`, force)
        const hasPass = huanshiChoice([
            card('hs-spade2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('hs-heart', BasicCardName.DODGE, CardSuit.HEART, 2),
        ], CardSuit.HEART)
        check('缓释：手里有能让敌方乐不思蜀继续通过的牌时不发动',
            hasPass === `${ResponseType.JUDGE_INTERVENE}:decline`, hasPass)
        const already = huanshiChoice([card('hs-spade3', BasicCardName.ATTACK, CardSuit.SPADE, 7)], CardSuit.SPADE)
        check('缓释：敌方乐不思蜀已经生效（判定非♥）时不发动',
            already === `${ResponseType.JUDGE_INTERVENE}:decline`, already)
    }

    // 任能：献州（蔡夫人，群势力）不是「玩装备的吴势力忠臣」，不享受任能装备加分
    {
        const s = build(['caocao', 'zhenji', 'xiahoudun'], ['sunquan', 'caifuren', 'sunshangxiang'], 8802)
        const lord = s.generals[0]
        const eq = card('rn-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        const handBonus = lord.hand.length <= 1 ? 6 : lord.hand.length <= 2 ? 3 : 0
        const base = cardNeedScore(lord, eq) + handBonus
        check('任能：蔡夫人（群势力·献州）不拿「玩装备忠臣」的装备加分',
            rennengEquipScore(s, 1, 0, eq) === base,
            `蔡夫人=${rennengEquipScore(s, 1, 0, eq)} base=${base}`)
        check('任能：孙尚香（枭姬）仍优先送装备',
            rennengEquipScore(s, 2, 0, eq) > base,
            `孙尚香=${rennengEquipScore(s, 2, 0, eq)} base=${base}`)
    }
}

{
    // 出【酒】的唯二例外（作者口径）：①杀不中（无强中且对方有【闪】）；②对方被杀有收益
    // （卖血将、酒杀留 1 血会觉醒/能力更强等）。目标有【桃】、单刀限额本身都不构成不酒杀的理由。
    const mk = (opts: {
        activeId?: string; crossbow?: boolean; foeId?: string; foeHp?: number; foeMaxHp?: number; foeHand?: any[]
        rememberFoe?: boolean
    } = {}) => {
        const s = createLocalMatch(Faction.COOL, 8892)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhenji', 'xiahoudun'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['sunquan', 'caifuren', 'sunshangxiang'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.log = []
        s.deck = [card('wine-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
        s.pendingResponseQueue = []
        if (opts.activeId) {
            s.generals[2] = createGeneralInstance(getGeneralById(opts.activeId)!, AI_PLAYER_ID, Faction.WARM, roles[2])
        }
        if (opts.foeId) {
            s.generals[3] = createGeneralInstance(getGeneralById(opts.foeId)!, HUMAN_PLAYER_ID, Faction.COOL, roles[0])
        }
        const a = s.generals[2]
        const foe = s.generals[3]
        a.hp = 3
        a.hand = [
            card('wine-opt', BasicCardName.WINE, CardSuit.SPADE, 9),
            card('slash-opt', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ]
        if (opts.crossbow) {
            a.equip.weapon = card('wine-crossbow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        }
        foe.hp = opts.foeHp ?? 3
        if (opts.foeMaxHp) foe.maxHp = opts.foeMaxHp
        foe.hand = opts.foeHand ?? []
        if (opts.rememberFoe) rememberCards(s, 3, foe.hand, 'check')
        return listPlayOptions(s, AI_PLAYER_ID)
    }
    const plain = mk()
    check('单刀限额且目标 3 血能杀中时应先酒杀', plain.some((o) => o.key === 'wine'),
        { keys: plain.map((o) => `${o.key}:${o.score}`) })
    const peachTarget = mk({
        foeHp: 2,
        foeHand: [card('wine-foe-peach', BasicCardName.PEACH, CardSuit.HEART, 3)],
    })
    check('目标 2 血有【桃】时能杀中仍先酒杀', peachTarget.some((o) => o.key === 'wine'),
        { keys: peachTarget.map((o) => `${o.key}:${o.score}`) })
    const dodgeTarget = mk({
        foeHp: 3,
        foeHand: [card('wine-foe-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2)],
        rememberFoe: true,
    })
    check('对方有【闪】且自己无强中时不酒杀', !dodgeTarget.some((o) => o.key === 'wine'),
        { keys: dodgeTarget.map((o) => `${o.key}:${o.score}`) })
    const strongHitTarget = mk({
        activeId: 'lvbu',
        foeHp: 3,
        foeHand: [card('wine-foe-dodge2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)],
        rememberFoe: true,
    })
    check('有强中（吕布无双）时对方有【闪】仍酒杀', strongHitTarget.some((o) => o.key === 'wine'),
        { keys: strongHitTarget.map((o) => `${o.key}:${o.score}`) })
    const triggerTarget = mk({ foeId: 'caomao_sp', foeHp: 3 })
    check('对方被杀有收益（SP曹髦酒杀留 1 血）时不酒杀', !triggerTarget.some((o) => o.key === 'wine'),
        { keys: triggerTarget.map((o) => `${o.key}:${o.score}`) })
    const zhenlieTarget = mk({ foeId: 'wangyi_jie', foeHp: 3, foeMaxHp: 4 })
    check('对方有【贞烈】可令杀无效时视为杀不中，不酒杀', !zhenlieTarget.some((o) => o.key === 'wine'),
        { keys: zhenlieTarget.map((o) => `${o.key}:${o.score}`) })
}

{
    // brawl-1034-95：酒是否值得喝要看“这刀实际砍到的人”。SP曹髦空手成为实际杀目标，
    // 受伤会触发【潜龙】攒“决”；不能因为集火目标是另一个敌人就先把酒喝了。
    const s = build(['zhanghu', 'lvbu', 'caomao_sp'], ['chengong_jie', 'liubei', 'sunquan'], 7744)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const a = s.generals[0]
    a.hp = 3
    a.hand = [
        card('wt-w', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('wt-v1', EquipmentCardName.VINE, CardSuit.CLUB, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
        card('wt-atk', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('wt-fire', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 4),
    ]
    a.equip.weapon = card('wt-axe', EquipmentCardName.STONE_AXE, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    const zhanghu = s.generals[3]
    zhanghu.hp = 4
    zhanghu.hand = [
        card('wt-h1', BasicCardName.THUNDER_SLASH, CardSuit.CLUB, 5),
        card('wt-h2', TrickCardName.NEGATE, CardSuit.CLUB, 4, CardCategory.TRICK),
        card('wt-h3', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const lvbu = s.generals[4]
    lvbu.hp = 4
    lvbu.hand = [
        card('wt-z1', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
        card('wt-z2', BasicCardName.WINE, CardSuit.DIAMOND, 9),
    ]
    const caomao = s.generals[5]
    caomao.hp = 3
    caomao.hand = []
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const slashOpt = opts.find((o) => o.key === 'slash')
    check('酒要按实际杀目标判断：实际砍 SP曹髦（潜龙受伤得决）时不给【酒】候选',
        !opts.some((o) => o.key === 'wine') && !!slashOpt,
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // brawl-1049-325：族王沦手里有杀且够得到目标时，先求心再杀（杀结算后再白送一张普通锦囊/杀），
    // 不能因为求心固定 43 分被普通【杀】压过。
    const s = createLocalMatch(Faction.COOL, 8893)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'xiahoudun'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['sunquan', 'caifuren', 'sunshangxiang'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('qx-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = []
    s.generals[2] = createGeneralInstance(getGeneralById('wanglun_zu')!, AI_PLAYER_ID, Faction.WARM, roles[2])
    s.generals[2].hp = 3
    s.generals[2].hand = [
        card('qx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qx-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.generals[3].hp = 3
    s.generals[3].hand = []
    s.generals[4].alive = false
    s.generals[5].alive = false
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const qx = opts.find((o) => o.key === 'skill:qiuxin')
    const sl = opts.find((o) => o.key === 'slash')
    check('族王沦有杀和普通锦囊且够得到目标时先求心后杀', !!qx && !!sl && qx.score > sl.score,
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // brawl-1027-109：吕布-竞已选战神②③（杀伤害+1、杀可多选一个目标），手里有方天画戟和【杀】。
    // 不装武器时只够得到 1 个敌人，出杀只能打 1 人；先装方天画戟扩到 2 个敌人后杀能多指定目标，
    // 所以装备武器报价必须高于直接出【杀】。
    const s = createLocalMatch(Faction.COOL, 8894)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'lvbu_jing'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['sunquan', 'caifuren', 'sunshangxiang'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('eq-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    ;(a as any).zhanshenEffects = [2, 3]
    a.hp = 4
    a.hand = [
        card('eq-halberd', EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 }),
        card('eq-slash', BasicCardName.THUNDER_SLASH, CardSuit.CLUB, 5),
        card('eq-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('eq-attack', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    s.generals[3].hp = 3
    s.generals[3].hand = []
    s.generals[4].hp = 3
    s.generals[4].hand = []
    s.generals[5].alive = false
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const eq = opts.find((o) => o.key === 'equip_weapon')
    const sl = opts.find((o) => o.key === 'slash')
    check('吕布-竞：先装方天画戟扩距，让战神多目标杀能多打一人',
        !!eq && !!sl && eq.score > sl.score,
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // brawl-1019-175：陈直手里只有青釭剑能扩距；不装武器时只够得到手牌多、几乎不值得杀的吕如，
    // 装上后能打到高价值目标孙尚香 SP。空武器位且新目标明显更值得杀时，装备报价应压过直接出杀。
    const s = createLocalMatch(Faction.COOL, 10217)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['chenzhi', 'caocao', 'zhenji'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['xiahouyuan_sp', 'sunshangxiang_sp', 'liru'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('eq-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = []
    const a = s.generals[0]
    a.hp = 1
    a.hand = [
        card('eq-fire-slash', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 4),
        card('eq-qinggang', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        card('eq-thunder-slash', BasicCardName.THUNDER_SLASH, CardSuit.CLUB, 5),
        card('eq-attack', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[4].hp = 3
    s.generals[4].hand = [
        card('eq-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('eq-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('eq-h3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.generals[5].hp = 3
    s.generals[5].hand = [
        card('eq-h4', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('eq-h5', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('eq-h6', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const eq = opts.find((o) => o.key === 'equip_weapon')
    const sl = opts.find((o) => o.key === 'slash')
    check('陈直：空武器位装青釭剑扩距后能杀高价值目标时，先装武器再杀',
        !!eq && !!sl && eq.score > sl.score,
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // brawl-1012-68：目标手牌越多，谋孟获【击虚】换走响应牌/摸二的成功率越高；
    // 3 手牌目标上的击虚报价应明显高于固定 56 分，并压过先装武器/直接出杀。
    const s = createLocalMatch(Faction.COOL, 11268)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['menghuo_mou', 'caocao', 'zhenji'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['zhouyu_jie', 'caochong_jie', 'zhurong_sp'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.turnSerial = 3
    s.log = []
    s.deck = [card('jx-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = []
    const a = s.generals[0]
    a.hp = 4
    a.hand = [
        card('jx-fire-slash', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4),
        card('jx-bow', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        card('jx-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[3].hp = 3
    s.generals[3].hand = [
        card('jx-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jx-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('jx-d3', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s.generals[4].hp = 4
    s.generals[4].hand = [
        card('jx-h1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('jx-h2', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4),
        card('jx-h3', BasicCardName.FIRE_SLASH, CardSuit.HEART, 8),
        card('jx-h4', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const jx = opts.find((o) => o.key === 'menghuo_mou_jixu')
    const eq = opts.find((o) => o.key === 'equip_weapon')
    const sl = opts.find((o) => o.key === 'slash')
    check('谋孟获：目标 3 手牌时【击虚】按换牌/摸二收益抬价并压过装武器与直接杀',
        !!jx && jx.score >= 100 && (!eq || jx.score > eq.score) && (!sl || jx.score > sl.score),
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // 张星彩：弃【决斗】发动【枪舞】后，手里的【杀】本阶段无距离且不可响应；
    // 对手有【闪】时枪舞是确定收益，不能按固定 50 分输给慢速决斗。
    const s = createLocalMatch(Faction.COOL, 9113)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'zhangxingcai'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['zhangxuan', 'caozhang', 'sunce_jie'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('qw-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    a.hp = 3
    a.hand = [
        card('qw-duel', TrickCardName.DUEL, CardSuit.SPADE, 13, CardCategory.TRICK),
        card('qw-attack', BasicCardName.ATTACK, CardSuit.CLUB, 10),
        card('qw-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qw-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const foe = s.generals[3]
    foe.hp = 3
    const foeDodge = card('qw-foe-dodge', BasicCardName.DODGE, CardSuit.HEART, 8)
    foe.hand = [foeDodge]
    rememberCards(s, 3, [foeDodge], '检查')
    s.generals[4].hp = 3
    s.generals[4].hand = []
    s.generals[5].hp = 3
    s.generals[5].hand = []
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const qw = opts.find((o) => o.key === 'zhangxingcai_qiangwu')
    const duel = opts.find((o) => o.key === 'duel')
    check('张星彩：对手有【闪】且手里有杀时，枪舞评分不低于决斗（且已计入乘势收益）',
        !!qw && !!duel && qw.score >= 70 && qw.score >= duel.score,
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // 敌方钟繇存活且本阶段未造成伤害时，♠【决斗】会触发【佐定】给目标补牌，风险必须显著高于普通目标。
    const makeDuelScore = (foeId: string) => {
        const s = createLocalMatch(Faction.COOL, 9114)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhenji', 'sunquan'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...[foeId, 'caozhang', 'sunce_jie'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.log = []
        s.deck = [card('zd-deck', BasicCardName.PEACH, CardSuit.HEART, 3)]
        s.pendingResponseQueue = []
        s.generals[2].hp = 4
        s.generals[2].hand = [
            card('zd-duel', TrickCardName.DUEL, CardSuit.SPADE, 13, CardCategory.TRICK),
            card('zd-attack', BasicCardName.ATTACK, CardSuit.CLUB, 10),
        ]
        for (const i of [3, 4, 5]) {
            s.generals[i].hp = 3
            s.generals[i].hand = []
        }
        return listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === 'duel')?.score ?? -1
    }
    const plain = makeDuelScore('caozhang')
    const zuoding = makeDuelScore('zhongyao')
    check('决斗：敌方钟繇【佐定】会令♠决斗风险明显上升',
        plain > 0 && zuoding > 0 && plain - zuoding >= 30,
        { plain, zuoding })
}

{
    // 双剑与 +1 马都是慢速/条件防御件，裸价值不能压过【南蛮】等即时进攻牌（原 65 分）。
    const ctx: any = {
        active: { hp: 5, hand: [] }, tempo: { aggressive: true, burst: 30, control: 15, output: 5, defense: 20, hold: 0 },
        slashes: 1, reachGain: true, burst: false, targetArmor: false, targetBare: false,
        targetOppositeGender: true, targetHorse: false, needFire: false, aoeHeavy: false, enemyFire: false,
    }
    const swords = equipmentScore(card('ds-weapon', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }), ctx)
    const horse = equipmentScore(card('ds-horse', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE }), ctx)
    check('双剑/加一马：进攻回合裸评分低于伤害锦囊档（<60）', swords < 60 && horse < 60, { swords, horse })
}

{
    // 火攻由目标选择展示哪张手牌：目标只要有一张已知、我方配不出的花色，就会展示它而让火攻落空；
    // 不能因为其余未知牌可能落在覆盖花色内仍按高命中报价。
    const s = createLocalMatch(Faction.COOL, 9121)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'diaochan'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['guojia', 'caozhang', 'sunce_jie'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('fa-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('fa-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    a.hp = 3
    a.hand = [
        card('fa-c', TrickCardName.FIRE_ATTACK, CardSuit.SPADE, 12, CardCategory.TRICK),
        card('fa-club', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('fa-heart', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('fa-diamond', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ]
    const foe = s.generals[3]
    foe.hp = 3
    const knownSpade = card('fa-known', BasicCardName.DODGE, CardSuit.SPADE, 8)
    foe.hand = [knownSpade, card('fa-unknown', BasicCardName.DODGE, CardSuit.CLUB, 9)]
    rememberCards(s, 3, [knownSpade], '检查')
    s.generals[4].hp = 3
    s.generals[4].hand = []
    s.generals[5].hp = 3
    s.generals[5].hand = []
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    // 敌人不知道我方手牌，不会专门展示我方缺的花色；已知有一张未覆盖花色也不能按 0 命中排除。
    check('火攻：命中率按我方花色覆盖估算，不因目标有未覆盖花色就不报价',
        keys.includes('fire_attack'), keys)
}

{
    // 迫切需要打伤害（敌方已 1 血）时，即使我方只覆盖 1/4 花色也会赌【火攻】；
    // 非紧急且命中率不足一半时不浪费两张牌。
    const fireKeys = (foeHp: number) => {
        const s = createLocalMatch(Faction.COOL, 9123)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...['caocao', 'zhenji', 'zhangfei'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
            ...['guojia', 'caozhang', 'sunce_jie'].map((id, i) =>
                createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
        ]
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        s.log = []
        s.deck = [card('fu-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('fu-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
        s.pendingResponseQueue = []
        const a = s.generals[2]
        a.hp = 3
        a.hand = [
            card('fu-fire', TrickCardName.FIRE_ATTACK, CardSuit.SPADE, 12, CardCategory.TRICK),
            card('fu-club1', BasicCardName.DODGE, CardSuit.CLUB, 5),
            card('fu-club2', BasicCardName.DODGE, CardSuit.CLUB, 6),
        ]
        s.generals[3].hp = foeHp
        s.generals[3].hand = [card('fu-foe', BasicCardName.DODGE, CardSuit.HEART, 8)]
        s.generals[4].hp = 3
        s.generals[4].hand = []
        s.generals[5].hp = 3
        s.generals[5].hand = []
        return listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    }
    const urgent = fireKeys(1)
    const normal = fireKeys(3)
    check('火攻：敌方 1 血时低命中仍报价，非紧急低命中不报价',
        urgent.includes('fire_attack') && !normal.includes('fire_attack'), { urgent, normal })
}

{
    // 伍孚：本回合已发动过【忠锷】时，【绝忾】重置出第二次【忠锷】的价值要高于裸贴【闪电】。
    const s = createLocalMatch(Faction.COOL, 9124)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'wufu'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['guojia', 'caozhang', 'sunce_jie'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.attackUsedThisTurn = 1
    s.log = []
    s.deck = [card('wf-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('wf-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    a.hp = 3
    a.skillsUsedThisTurn = ['wufu_zhonge']
    a.hand = [card('wf-l', TrickCardName.LIGHTNING, CardSuit.SPADE, 2, CardCategory.TRICK)]
    s.generals[3].hp = 4
    s.generals[3].hand = []
    s.generals[4].hp = 4
    s.generals[4].hand = []
    s.generals[5].hp = 4
    s.generals[5].hand = []
    aiAct(s, AI_PLAYER_ID)
    const log = s.log.map((l) => l.text).join(' | ')
    check('伍孚：忠锷已发动后，绝忾重置忠锷优先于裸贴闪电',
        log.includes('【绝忾】') && !a.judgeZone.some((c: any) => c.name === TrickCardName.LIGHTNING), log)
}

{
    // 刘兰芝【相赴】：手牌多的敌方男性换到的是已能打出的【杀】（接不上），
    // 不能因此挡住与零手牌队友换【酒】接酒杀。
    const s = createLocalMatch(Faction.COOL, 9125)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['chengyu', 'zhugeliang_shi', 'liulanzhi'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['sunliang_jie', 'liuxie', 'xunyou_jie'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('xf-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('xf-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    a.hp = 3
    a.hand = [
        card('xf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('xf-halberd', EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12),
    ]
    s.generals[0].hand = [card('xf-a1', BasicCardName.DODGE, CardSuit.HEART, 2), card('xf-a2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.generals[1].hand = []
    s.generals[3].hand = [1, 2, 3].map((n) => card(`xf-e3-${n}`, BasicCardName.ATTACK, CardSuit.CLUB, n))
    s.generals[4].hand = []
    s.generals[5].hand = [1, 2, 3, 4, 5].map((n) => card(`xf-e5-${n}`, BasicCardName.DODGE, CardSuit.HEART, n))
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('相赴：敌方男性手牌多但只能换到重复的杀时，仍报价与零手牌队友换酒',
        keys.includes('skill:liulanzhi_xiangfu'), keys)
}

{
    // SP于禁【厉行】：手里青釭剑虽能顶替雌雄双股剑，但把黑色装备当【兵粮寸断】压住 3 手牌敌人更优先。
    const s = createLocalMatch(Faction.COOL, 9126)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'yujin_sp'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['guojia', 'chengyu', 'sunce_jie'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('lx-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('lx-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    a.hp = 3
    a.equip.weapon = card('lx-ds', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    a.hand = [
        card('lx-thunder', BasicCardName.THUNDER_SLASH, CardSuit.CLUB, 8),
        card('lx-negate', TrickCardName.NEGATE, CardSuit.DIAMOND, 12, CardCategory.TRICK),
        card('lx-wine', BasicCardName.WINE, CardSuit.CLUB, 3),
        card('lx-qinggang', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
    ]
    s.generals[3].hand = []
    s.generals[4].hand = [
        card('lx-e-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lx-e-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('lx-e-neg', TrickCardName.NEGATE, CardSuit.CLUB, 11, CardCategory.TRICK),
    ]
    s.generals[4].equip.armor = card('lx-e-armor', EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    s.generals[5].hand = []
    aiAct(s, AI_PLAYER_ID)
    const log = s.log.map((l) => l.text).join(' | ')
    check('厉行：青釭剑装上去之前，先用它当兵粮寸断压 3 手牌敌人',
        log.includes('【厉行】') && log.includes('兵粮寸断') && log.includes('【程昱】')
        && s.generals[4].judgeZone.some((c: any) => c.name === TrickCardName.SUPPLY_SHORTAGE), log)
}

{
    // 界典韦【强袭】：目标排序要优先能直接斩杀的 1 血敌人，而不是按威胁挑一个 2 血敌人。
    const s = createLocalMatch(Faction.COOL, 9129)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['caocao', 'zhenji', 'dianwei_jie'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['lusu_sp', 'zhangliao_jie', 'caoren'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.deck = [card('qx-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('qx-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []
    const a = s.generals[2]
    a.hp = 3
    a.hand = [
        card('qx-peach', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    s.generals[3].hp = 1
    s.generals[3].hand = [card('qx-lusu', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK)]
    s.generals[3].equip.armor = card('qx-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    s.generals[4].hp = 2
    s.generals[4].hand = [card('qx-zl-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[5].hp = 4
    s.generals[5].hand = [card('qx-cr-d', BasicCardName.DODGE, CardSuit.HEART, 3)]
    aiAct(s, AI_PLAYER_ID)
    const log = s.log.map((l) => l.text).join(' | ')
    check('强袭：优先强袭 1 血可斩杀的敌人',
        log.includes('【强袭】') && log.includes('对【SP鲁肃】造成1点伤害'), log)
}

{
    // 族钟琰【观骨】阴面：观看敌方手牌并可使用其中一张，等于一次免费出牌+看牌，不能只按 46 分低估。
    // 修复前 46 分时低于【南蛮入侵】，先放南蛮；抬到 70 分后应压过南蛮，优先看敌手牌找可免费用的牌。
    const s = createLocalMatch(Faction.COOL, 9127)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.turnSerial = 1
    s.attackUsedThisTurn = 0
    s.log = []
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        ...['chengong_jie', 'liuzhang_mou', 'zhongyan_zu'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i])),
        ...['zhanghu', 'zhuran_mou', 'caomao_sp'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i])),
    ]
    s.deck = Array.from({ length: 20 }, (_, i) => card('gg-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, 2 + (i % 10)))
    s.pendingResponseQueue = []
    const [ggA0, ggA1, ggA, ggZ0, ggZ1, ggZ2] = s.generals as any[]
    ggA0.hp = 3
    ggA0.hand = [card('gg-a0h', TrickCardName.HARVEST, CardSuit.HEART, 9, CardCategory.TRICK), card('gg-a0d', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('gg-a0p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    ggA1.hp = 2
    ggA1.hand = [card('gg-a1f', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4), card('gg-a1t', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 8), card('gg-a1n', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK), card('gg-a1p', BasicCardName.PEACH, CardSuit.HEART, 6)]
    ggA.hp = 2
    ggA.hand = [card('gg-ts', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 7), card('gg-p', BasicCardName.PEACH, CardSuit.DIAMOND, 2), card('gg-s1', BasicCardName.ATTACK, CardSuit.SPADE, 8), card('gg-s2', BasicCardName.ATTACK, CardSuit.CLUB, 2), card('gg-b', TrickCardName.BARBARIANS, CardSuit.CLUB, 7, CardCategory.TRICK)]
    ggA.equip.weapon = card('gg-kb', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    ggA.guanguYang = false
    ggA.guanguUsedTurn = 0
    ggZ0.hp = 3
    ggZ0.hand = [card('gg-z0d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('gg-z0l', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK), card('gg-z0d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    ggZ1.hp = 5
    ggZ1.hand = [card('gg-z1b', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK), card('gg-z1f', EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12, CardCategory.EQUIPMENT), card('gg-z1p', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    ggZ1.equip.plus_horse = card('gg-z1m', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    ggZ2.hp = 3
    ggZ2.hand = []
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const guangu = opts.find((o) => o.key === 'skill:guangu')
    const barb = opts.find((o) => o.key === 'barbarians')
    check('族钟琰：阴面【观骨】免费用敌手牌的收益应压过【南蛮入侵】',
        !!guangu && !!barb && guangu.turnValue > barb.turnValue,
        opts.map((o) => `${o.key}=${o.turnValue}`).join(','))
}

{
    // 谋刘璋【据土】①手牌>体力且有红牌时能弃红牌免伤，八阵图/+1马的防御价值被技能替代；
    // 同时火攻目标要计入目标价值（敌方主帅界朱治），不能只按血量集火低血边锋。
    const s = createLocalMatch(Faction.COOL, 9129)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.turnSerial = 1
    s.attackUsedThisTurn = 0
    s.log = []
    s.generals = [
        createGeneralInstance(getGeneralById('xunyu')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A),
        createGeneralInstance(getGeneralById('liuzhang_mou')!, AI_PLAYER_ID, Faction.WARM, SeatRole.COMMANDER),
        createGeneralInstance(getGeneralById('lidian_jie')!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_B),
        createGeneralInstance(getGeneralById('dongzhuo_xing')!, HUMAN_PLAYER_ID, Faction.COOL, SeatRole.FLANK_B),
        createGeneralInstance(getGeneralById('zhuzhi_jie')!, HUMAN_PLAYER_ID, Faction.COOL, SeatRole.COMMANDER),
        createGeneralInstance(getGeneralById('yuejin_jie')!, HUMAN_PLAYER_ID, Faction.COOL, SeatRole.FLANK_A),
    ]
    s.deck = Array.from({ length: 20 }, (_, i) => card('jt-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, 2 + (i % 10)))
    s.pendingResponseQueue = []
    const [juA0, juA, juA2, juE3, juE4, juE5] = s.generals as any[]
    juA0.hp = 3
    juA0.hand = [card('jt-a0a', BasicCardName.ATTACK, CardSuit.CLUB, 7), card('jt-a0d', BasicCardName.DODGE, CardSuit.DIAMOND, 4), card('jt-a0l', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK), card('jt-a0d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    juA.hp = 3
    juA.hand = [
        card('jt-p', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jt-8', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
        card('jt-fa', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2, CardCategory.TRICK),
        card('jt-ph', EquipmentCardName.PLUS_HORSE, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE }),
        card('jt-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('jt-fs', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 4),
    ]
    juA2.hp = 3
    juA2.hand = [card('jt-a2d', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('jt-a2du', TrickCardName.DUEL, CardSuit.CLUB, 1, CardCategory.TRICK), card('jt-qg', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }), card('jt-a2p', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    juE3.hp = 3
    juE3.maxHp = 4
    juE3.hand = [card('jt-e3i', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 12, CardCategory.TRICK), card('jt-e3a1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('jt-e3a2', BasicCardName.ATTACK, CardSuit.CLUB, 2), card('jt-e3dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
    juE4.hp = 5
    juE4.maxHp = 5
    juE4.hand = [card('jt-e4d', BasicCardName.DODGE, CardSuit.HEART, 3), card('jt-e4dm1', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK), card('jt-e4a1', BasicCardName.ATTACK, CardSuit.CLUB, 8), card('jt-e4a2', BasicCardName.ATTACK, CardSuit.DIAMOND, 9), card('jt-e4a3', BasicCardName.ATTACK, CardSuit.CLUB, 10)]
    juE5.hp = 4
    juE5.maxHp = 4
    juE5.hand = [card('jt-e5p1', BasicCardName.PEACH, CardSuit.HEART, 3), card('jt-e5a', BasicCardName.ATTACK, CardSuit.DIAMOND, 7), card('jt-e5p2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    aiAct(s, AI_PLAYER_ID)
    const log = s.log.map((l) => l.text).join(' | ')
    check('谋刘璋：据土有红牌免伤时先火攻敌方主帅，而不是先穿八阵图',
        log.includes('对【界朱治】使用♥2【火攻】'), log)
}

{
    // 晖云（胡班）把黑色牌当【火攻】时，【帷幕】目标不能成为黑色锦囊的目标。
    const s = createLocalMatch(Faction.COOL, 8893)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    s.generals = [
        createGeneralInstance(getGeneralById('huban')!, AI_PLAYER_ID, Faction.WARM, roles[0]),
        ...['caocao', 'zhenji'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.WARM, roles[i + 1])),
        createGeneralInstance(getGeneralById('jiaxu')!, HUMAN_PLAYER_ID, Faction.COOL, roles[0]),
        ...['sunquan', 'sunshangxiang'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.COOL, roles[i + 1])),
    ]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.WARM
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    s.log = []
    s.pendingResponseQueue = []
    const a = s.generals[0]
    const foe = s.generals[3]
    a.hp = 4
    a.hand = [card('hy-black1', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('hy-black2', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    foe.hp = 2
    foe.hand = [card('hy-foe', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('晖云：黑色牌当火攻时不选有帷幕的残血目标', !opts.some((o) => o.key === 'huban_huiyun'),
        { keys: opts.map((o) => `${o.key}:${o.score}`) })
}

{
    // 族荀采·烈誓：自己缺闪时零成本选「弃闪」；目标缺杀只能吃火，优先挑这类目标而不是数杀闪总数。
    const s = build(['xunyu', 'guanyu', 'machao'], ['xuncai_zu', 'caocao', 'zhenji'])
    const self = s.generals[0]
    const foeNoSlash = s.generals[3]
    const foeManySlash = s.generals[4]
    self.hp = 2
    self.hand = [
        card('ls-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('ls-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    ;(self as any).abolishedJudgeZone = true
    foeNoSlash.hp = 3
    foeNoSlash.hand = [card('ls-p', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    foeManySlash.hp = 2
    foeManySlash.hand = [
        card('ls-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ls-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('ls-s3', BasicCardName.ATTACK, CardSuit.DIAMOND, 9),
        card('ls-d4', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const plan = planLieshi(s, 0, [3, 4, 5])
    check('族荀采：烈誓判定区已废除、杀闪都有时仍按目标损失发动', !!plan && plan.action !== 'lieshi_judge' && [3, 4, 5].includes(plan.targetIndex), plan)
    const onlySlash = { ...self, hand: [card('ls-only-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] } as any
    const onlySlashPlan = planLieshi({ ...s, generals: s.generals.map((g: any, i: number) => (i === 0 ? onlySlash : g)) } as any, 0, [3, 4, 5])
    check('族荀采：手里没有闪时不会报价引擎置灰的「弃闪」项', !onlySlashPlan || onlySlashPlan.action !== 'lieshi_dodge', onlySlashPlan)
    const target = pickLieshiTarget(s, [3, 4], ['lieshi_judge', 'lieshi_slash'])
    check('族荀采：烈誓目标按期望损失排序，优先缺【杀】的敌人', target === 3, { target })
    const choice = pickLieshiChoice({ ...self, hp: 1, hand: [card('ls-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('ls-a2', BasicCardName.ATTACK, CardSuit.SPADE, 7)] } as any,
        [{ action: 'lieshi_judge' }, { action: 'lieshi_dodge' }])
    check('族荀采：1 血被烈誓时不选择吃火，宁弃闪', choice === 'lieshi_dodge', { choice })
}
{
    // 族荀谌·三恇：选条件满足多、手牌刚好交完的敌人，而不是单纯手牌最多。
    const s = build(['xunyu', 'guanyu', 'machao'], ['xunchen_zu', 'caocao', 'zhenji'])
    const owner = s.generals[0]
    const e3 = s.generals[3]
    const e4 = s.generals[4]
    owner.hand = [card('sk-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    e3.hp = 2
    e3.maxHp = 3
    e3.hand = [card('sk-e3a', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('sk-e3b', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    ;(e3 as any).equip = { [EquipSlot.WEAPON]: card('sk-e3w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }) }
    e4.hp = 4
    e4.maxHp = 4
    e4.hand = Array.from({ length: 6 }, (_, i) => card('sk-e4' + i, BasicCardName.ATTACK, CardSuit.CLUB, 2 + i))
    const pick = pickSankuangTarget(s, 0, [3, 4, 5])
    check('族荀谌：三恇优先条件多且手牌刚好交空的敌人', pick === 3, { pick })
}
{
    // 族荀彧·定安/抚宁：搭档优先缺牌队友；残血同名牌多时弃牌优于伤害；抚宁优先交给自己回血。
    const s = build(['xunchen_zu', 'guanyu', 'machao'], ['xunyu_zu', 'caocao', 'zhenji'])
    const self = s.generals[0]
    const ally = s.generals[1]
    const foe = s.generals[3]
    ally.hand = [card('da-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = [card('da-7', BasicCardName.ATTACK, CardSuit.CLUB, 8), card('da-8', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('da-9', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    self.hand = [card('da-2', BasicCardName.ATTACK, CardSuit.CLUB, 8), card('da-3', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    foe.hand = [card('da-4', BasicCardName.ATTACK, CardSuit.HEART, 9), card('da-5', BasicCardName.ATTACK, CardSuit.HEART, 10), card('da-6', BasicCardName.ATTACK, CardSuit.HEART, 11)]
    check('族荀彧：定安搭档优先手牌最少的队友', pickDinganPartner(s, 0, [0, 1, 2, 3, 4, 5]) === 1)
    foe.hp = 2
    check('族荀彧：定安残血且同名牌多时选择弃牌', pickDinganFollowUpChoice(foe, [{ action: 'damage' }, { action: 'discard' }]) === 'discard')
    foe.hp = 1
    check('族荀彧：定安能斩杀时选择伤害', pickDinganFollowUpChoice(foe, [{ action: 'damage' }, { action: 'discard' }]) === 'damage')
    self.hp = 2
    self.maxHp = 3
    self.hand = [card('fn-1', BasicCardName.PEACH, CardSuit.HEART, 3), card('fn-2', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('fn-3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const plan = pickFuningPlan(s, 0)
    check('族荀彧：抚宁能同色回血时交给自己', !!plan && plan.targetIndex === 0 && plan.willHeal, plan)
    const opts = [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }]
    check('族荀彧：抚宁可发动时 AI 选发动', pickSkillOption(s, self, AI_PLAYER_ID, 'xunyu_zu_funing', opts, {}) === 'confirm')
}
{
    // 族荀莳·清绝 / 族荀攸·百出：重复花色是清绝燃料；百出留无懈。
    const hand = [
        card('qj-h1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('qj-h2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qj-s', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('qj-c', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('qj-d', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    const picks = pickQingjueCardIds(hand)
    check('族荀莳：清绝只弃重复花色牌（两张红桃）', picks.length === 2 && picks.includes('qj-h1') && picks.includes('qj-h2'), picks)
    const s = build(['xunyou_zu', 'guanyu', 'machao'], ['xunshi_zu', 'caocao', 'zhenji'])
    s.generals[0].hand = hand.slice()
    const recv = pickQingjueReceiver(s, 0, [0, 1, 2, 3, 4, 5])
    check('族荀莳：清绝给牌优先缺牌队友', recv !== null && s.generals[recv].faction === s.generals[0].faction, { recv })
    check('族荀莳：手牌倾向抬高同花色成组权重', handTendencyOf(s.generals[0]).suitPair > 1, handTendencyOf(s.generals[0]).suitPair)
    check('族荀攸：百出留无懈倾向', handTendencyOf(s.generals[3]).negate > 1, handTendencyOf(s.generals[3]).negate)
}
{
    // 族荀爽·佯疾：有可用牌就准备阶段出牌；贴乐只在敌方回合确认。
    const s = build(['xunyu', 'guanyu', 'machao'], ['xunshuang_zu', 'caocao', 'zhenji'])
    const self = s.generals[0]
    const opts = [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }]
    self.hand = [card('yj-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)]
    check('族荀爽：佯疾手里有安全可用牌就发动', pickSkillOption(s, self, AI_PLAYER_ID, 'xunshuang_zu_banji', opts, {}) === 'confirm')
    self.hand = [card('yj-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    check('族荀爽：佯疾下一手是队友且只有杀时不误伤', pickSkillOption(s, self, AI_PLAYER_ID, 'xunshuang_zu_banji', opts, {}) === 'decline')
    self.hand = [card('yj-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    check('族荀爽：佯疾只有闪时不发动', pickSkillOption(s, self, AI_PLAYER_ID, 'xunshuang_zu_banji', opts, {}) === 'decline')
    s.activeGeneralIndex = 3
    check('族荀爽：佯疾敌方回合贴乐确认', pickSkillOption(s, self, AI_PLAYER_ID, 'xunshuang_zu_banji_le', opts, {}) === 'confirm')
    s.activeGeneralIndex = 0
    check('族荀爽：佯疾自己回合不给自己贴乐', pickSkillOption(s, self, AI_PLAYER_ID, 'xunshuang_zu_banji_le', opts, {}) === 'decline')
}
{
    // 族荀粲·熨身：优先给受伤队友回血并让队友冰杀自己；无受伤队友时冰杀敌人。
    const s = build(['xunyu', 'guanyu', 'machao'], ['xuncan_zu', 'caocao', 'zhenji'])
    const self = s.generals[0]
    const ally = s.generals[1]
    const foe = s.generals[3]
    self.hp = 3
    self.maxHp = 3
    self.hand = [card('fs-1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('fs-2', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('fs-3', BasicCardName.ATTACK, CardSuit.CLUB, 8), card('fs-4', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    ally.hp = 2
    ally.maxHp = 4
    foe.hp = 2
    const t = pickFushenTarget(s, 0, [1, 2, 3, 4, 5])
    check('族荀粲：熨身优先残血队友', t === 1, { t })
    check('族荀粲：熨身对队友选让队友冰杀自己', pickFushenMode(s, 0, 1) === 'self')
    ally.hp = 4
    const t2 = pickFushenTarget(s, 0, [1, 2, 3, 4, 5])
    check('族荀粲：无残血队友时熨身优先异性队友挂分钗', t2 === 2, { t2 })
    self.fenchaiSeen = true
    self.fenchaiFirst = 2
    const t2b = pickFushenTarget(s, 0, [1, 2, 3, 4, 5])
    check('族荀粲：已挂分钗后无残血队友时熨身选敌人', t2b === 3, { t2b })
    check('族荀粲：熨身对敌人选冰杀敌人', pickFushenMode(s, 0, 3) === 'other')
    self.fushenTarget = 3
    const modeOpts = [{ action: 'self', label: '其冰杀我' }, { action: 'other', label: '我冰杀其' }]
    check('族荀粲：熨身模式走 AI 选项', pickSkillOption(s, self, AI_PLAYER_ID, 'xuncan_zu_fushen_mode', modeOpts, {}) === 'other')
}
{
    // 族荀灌·遁迹：优先本回合已掉血的敌人，为云影凑齐扣血与失手牌两项。
    const s = build(['xunyu', 'guanyu', 'machao'], ['xunguan_zu', 'caocao', 'zhenji'])
    const e3 = s.generals[3]
    const e4 = s.generals[4]
    e3.hp = 3
    e4.hp = 4
    ;(e3 as any).damageTakenThisTurn = 1
    e3.hand = [card('dj-1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('dj-2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    e4.hand = [card('dj-3', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    check('族荀灌：遁迹优先本回合掉过血的敌人', pickDunjiTarget(s, 0, [3, 4], true) === 3)
}

{
    // 报价接线：族荀采烈誓在「判定区已废除 + 杀闪都有」时仍会出现在出牌候选；族荀粲熨身在受伤队友存在时报价。
    const s = build(['xunyu', 'guanyu', 'machao'], ['xuncai_zu', 'caocao', 'zhenji'])
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const self = s.generals[0]
    self.hp = 2
    self.hand = [card('ls-off-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2), card('ls-off-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    ;(self as any).abolishedJudgeZone = true
    s.generals[3].hand = [card('ls-off-f', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    const sp = listPlayOptions(s, AI_PLAYER_ID)
    check('族荀采：烈誓在判定区已废除时仍进入出牌候选', sp.some((o) => o.key === 'skill:lieshi'), sp.map((o) => o.key))

    const s2 = build(['xunyu', 'guanyu', 'machao'], ['xuncan_zu', 'caocao', 'zhenji'])
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    s2.generals[1].hp = 2
    s2.generals[1].maxHp = 4
    s2.generals[0].hand = [card('fs-off-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const sp2 = listPlayOptions(s2, AI_PLAYER_ID)
    check('族荀粲：熨身在受伤队友存在时进入出牌候选', sp2.some((o) => o.key === 'skill:fushen'), sp2.map((o) => o.key))
}

finishChecks('检查')


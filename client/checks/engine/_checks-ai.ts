/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import { POSITION_ROLE_BY_ID } from '../../src/engine/position-roles'
import { positionScore } from '../../src/engine/position-score'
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
import { cardNameLength } from '../../src/engine/card-name-length'
import { hasBaguaArmor } from '../../src/engine/card-utils'
import { restoreOriginalCard } from '../../src/engine/game-actions/responses/shared'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { ensureBattleStats, noteDeckDraws } from '../../src/engine/combat-stats'
import { createLocalMatch, localDeployGenerals, pickSequenceFor, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import { cardUseInfo, skillUseInfo } from '../../src/engine/legal-actions'
import {
    finishJudgePhaseAndContinue, handleEndTurn, finishTurn, chooseActionUnit, handleYieldChoice, handleDiscard,
    runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase, startJudgePhase, judgeInterveneSkillName,
    continueEndPhase,
} from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiDraft, aiRespond, decideNegateByValue, decidePickYield, discardKeepDelta, draftScore, keepValueInContext, listPlayOptions, predictRivalPick, publicViolations, runPlayOption, takeDiscardTrace, takePlayTrace, takeRespondTrace } from '../../src/engine/local-ai'
import { classifyMistake, classifyTraces } from './_mistakes'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { drawCards, ensureDeck } from '../../src/engine/deck'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire } from '../../src/engine/ai-synergy'
import { analyzeStrategy } from '../../src/engine/ai-strategy'
import { chainSplashValue, delayedSuccessChance, dodgeHoldValue, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, teamView } from '../../src/engine/ai-forecast'
import { judgeFavorable, planGuanxing } from '../../src/engine/ai-guanxing'
import { damageAppetite, damageSeverity, damageTriggerValue, effectiveDamage } from '../../src/engine/ai-damage'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta } from '../../src/engine/ai-keep'
import { applyChoicePatches, experimentOn, loadPatchBank, takePatchChanges } from '../../src/engine/ai-variant'
import { auditGeneralTables } from '../../src/engine/general-tables'
import { extractFeatures } from '../../src/engine/ai-audit'
import { aiConfigEntries, validateAiConfig, type AiConfigEntry } from '../../src/engine/ai-config'
import { TENDENCY_RULES } from '../../src/engine/hand-tendency'
import { enemyRankScore, estimateAction, negateCounterDirection, negateScore, NEGATE_THRESHOLD, presetPriority, reachableFocus, turnValueOf, viableActions } from '../../src/engine/ai-policy'
import { detectObjective, objectiveFocusIndex } from '../../src/engine/ai-objective'
import {
    SKILL_RULES, decideSkill, decideUnregisteredSkill, rankSkillTargets, scoreSkillOption, skillTarget,
} from '../../src/engine/ai-skill'
import {
    enemyPlans, exportDeckTop, guessHand, handDodgeChance, importDeckTop, knownDeckTop, knownHand,
    poolView, predictEnemyTurn, rememberCards, rememberDeckTop, teamResource,
} from '../../src/engine/ai-memory'
import {
    activeAbility, healthState, identityValue, passiveAbility, tauntPresetOf, tauntScore, tauntVector,
} from '../../src/engine/ai-taunt'
import { noteDecline } from '../../src/engine/public-events'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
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
    check('唯一核心时先选',
        decidePickYield(picks(['dengai', 'fazheng_jie', 'xunyu', 'wolong_jie'])).yield === false)
    check('两个以上核心时让先',
        decidePickYield(picks(['guojia', 'liubei', 'huatuo', 'huangyueying'])).yield === true)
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
        yieldState(['dengai', 'fazheng_jie', 'xunyu', 'wolong_jie']).pickState!.yieldedPick === false)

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
    check('主帅优先于同条件边锋',
        enemyRankScore(foeOf(SeatRole.COMMANDER, 3), { threat: 2 })
        > enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 2 }))
    check('威胁度直接拉高排序',
        enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 3 })
        > enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 1 }))
    check('集火加权只差 10 分',
        enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 1, focus: true })
        - enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 1 }) === 10)
    check('卖血将的排序被压低',
        enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 1, backfire: 40 })
        < enemyRankScore(foeOf(SeatRole.FLANK_A, 3), { threat: 1 }))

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
}

console.log('[]技能决策')
{
    const opt = (action: string, label = '') => ({ action, label })
    const ctx = { hp: 3, maxHp: 3 }

    check('未登记技能：能摸牌就发动',
        decideUnregisteredSkill([opt('decline', '放弃'), opt('draw', '摸一张牌')], ctx).option === 'draw')
    check('未登记技能：交牌与失去体力不发动',
        !decideUnregisteredSkill([opt('decline', '放弃'), opt('give', '把牌交给对手'), opt('loseHp', '失去1点体力')], ctx).fire)
    check('未登记技能：体力见底时不为摸牌失去体力',
        !decideUnregisteredSkill([opt('decline', '放弃'), opt('loseHp', '失去1点体力，摸三张牌')], { hp: 1, maxHp: 3 }).fire)
    check('选项语义：伤害高于杀高于加上限',
        scoreSkillOption(opt('damage', '造成伤害'), ctx) > scoreSkillOption(opt('sha', '视为使用杀'), ctx)
        && scoreSkillOption(opt('sha', '视为使用杀'), ctx) > scoreSkillOption(opt('limit', '手牌上限+2'), ctx))

    const tgt = createLocalMatch(Faction.WARM, 41)
    tgt.generals = [
        createGeneralInstance(getGeneralById('caocao')!, AI_PLAYER_ID, Faction.COOL, SeatRole.FLANK_A),
        createGeneralInstance(getGeneralById('guojia')!, AI_PLAYER_ID, Faction.COOL, SeatRole.COMMANDER),
        createGeneralInstance(getGeneralById('huatuo')!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.COMMANDER),
    ]
    tgt.generals[0].hp = 1
    const ranked = rankSkillTargets(tgt, Faction.WARM)
    check('技能目标：残血敌人排在满血主帅之前', ranked.enemies.join() === '0,1', ranked)
    check('技能目标：己方不进入敌方名单', ranked.enemies.length === 2 && ranked.allies.length === 1)
    check('技能目标：可达名单按同一价值排序过滤',
        rankSkillTargets(tgt, Faction.WARM, { inRange: (i) => i === 1 }).inRange.join() === '1')
    check('技能目标：首选够不着时退到可达首位',
        skillTarget(0, { enemies: [0, 1], inRange: [1], allies: [] }, 'in-range') === 1)
    check('技能目标：没有首选时取价值首位', skillTarget(-1, ranked) === 0)
    check('技能目标：无可达目标时不指定',
        skillTarget(0, { enemies: [], inRange: [], allies: [] }) === -1)

    const ruleCtx = {
        playerId: AI_PLAYER_ID, hp: 1, maxHp: 4, handSize: 3, options: [], targets: ranked, killWindow: false,
    }
    check('登记技能 id 唯一', new Set(SKILL_RULES.map((rule) => rule.skillId)).size === SKILL_RULES.length)
    const qiangxi = decideSkill('dianwei_jie_qiangxi', ruleCtx)
    check('强袭：体力不足且无斩杀窗口时等窗口', !qiangxi.fire && qiangxi.timing === 'wait-lethal', qiangxi)
    const shizhan = decideSkill('huaxiong_shizhan', { ...ruleCtx, hp: 2 })
    check('势斩：体力足够时立刻发动并指定价值最高的敌人',
        shizhan.fire && shizhan.targets.join() === '0', shizhan)
    check('未登记技能走同一决策入口',
        decideSkill('__unknown_skill__', { ...ruleCtx, hp: 3, options: [opt('decline'), opt('draw', '摸两张牌')] }).option === 'draw')
}

console.log('[技能预检]')
{
    // 与 cardUseInfo 对称：AI 的 useSkill 先过这一层，引擎要拒的技能不报价——
    // 一次被拒不仅作废这条候选，高价候选被拒还会把整个出牌阶段拉空
    const s = build(['caocao', 'guojia', 'huatuo'], ['zhugeke', 'guojia', 'xiahouyuan'])
    const zg = s.generals[0]
    check('持有且未失效的技能可用', skillUseInfo(s, zg, 'zhugeke_duwu').usable)
    check('合成形态伪 id 不被误杀', skillUseInfo(s, zg, 'zhugeke_duwu_mod1').usable)

    zg.lostSkills = ['zhugeke_duwu']
    const lost = skillUseInfo(s, zg, 'zhugeke_duwu')
    check('已失去的技能不可发动', !lost.usable && lost.reason === '已失去该技能', lost)
    zg.lostSkills = []

    zg.duwuLockedThisPhase = true
    const duwu = skillUseInfo(s, zg, 'zhugeke_duwu')
    check('本阶段失效的技能不可发动', !duwu.usable && /黩武/.test(duwu.reason ?? ''), duwu)
    delete zg.duwuLockedThisPhase
    check('失效标记清除后重新可用', skillUseInfo(s, zg, 'zhugeke_duwu').usable)

    zg.usedLimitedSkills = ['jiaxu_luanwu']
    check('已发动的限定技不可再发动', !skillUseInfo(s, zg, 'jiaxu_luanwu').usable)
    check('限定技标记不牵连其它技能', skillUseInfo(s, zg, 'zhugeke_duwu').usable)
    zg.usedLimitedSkills = []

    s.skillLimitRule = 'limited'
    zg.skillUseCountsThisTurn = { zhugeke_duwu: 5 }
    check('达到回合发动上限后不可发动', !skillUseInfo(s, zg, 'zhugeke_duwu').usable)
    zg.skillUseCountsThisTurn = { zhugeke_duwu: 4 }
    check('未达上限时仍可发动', skillUseInfo(s, zg, 'zhugeke_duwu').usable)
}

console.log('[捷思的发动门槛]')
{
    // 捷思拿一张后要按牌名字数弃回等量张；手牌不足字数时会把刚拿到的牌也弃掉，
    // 等于净丢全部手牌。自对弈 seed 4002 step 199：钟毓用闪/桃/雷杀换了一张立即被弃的牌。
    const s = build(['caocao', 'guojia', 'huatuo'], ['zhongyu', 'sunquan', 'zhenji'], 415)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.deck = []
    for (const g of s.generals) g.hp = g.maxHp
    const zy = s.generals[0]
    const optionsOf = () => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    zy.hand = [
        card('js-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('js-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    check('手牌少于捷思字数时不发动', !optionsOf().includes('skill:jiesi'), optionsOf())
    for (let i = 0; i < 3; i++) {
        zy.hand.push(card('js-slash' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7 + i))
    }
    check('手牌足够时才报价捷思', optionsOf().includes('skill:jiesi'), optionsOf())
}

console.log('[弃牌视角]')
{
    // 弃牌不只看这张牌自己值多少：我之后先动几个敌人（行动顺序）、
    // 现在够不够得到人（距离）、队友缺什么（残血无桃/空手）
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const slash = card('k1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const dodge = card('k2', BasicCardName.DODGE, CardSuit.HEART, 2)
    const peach = card('k3', BasicCardName.PEACH, CardSuit.HEART, 3)

    // 座次 0 与 5 相邻，敌人 3/4/5 里的 5 在攻击范围内；座次 1 的两邻都是自己人
    check('够得到人时【杀】保留价值有加成', discardKeepDelta(s, AI_PLAYER_ID, 0, slash) > 0)
    check('够不到人时【杀】先让路', discardKeepDelta(s, AI_PLAYER_ID, 1, slash) < 0)

    // 0 号之后还有 3 名敌人；换到末位（且属我方）时后面没人了
    check('我之后还有两名以上敌人时闪更该留', discardKeepDelta(s, AI_PLAYER_ID, 0, dodge) > 0)
    s.generals[5].faction = Faction.COOL
    check('敌人都在我之前时不额外留闪', discardKeepDelta(s, AI_PLAYER_ID, 5, dodge) === 0)

    // 初始手牌为空：除自己外的两名队友都算短板
    s.generals[5].faction = Faction.WARM
    check('队友空手无桃时桃更该留', discardKeepDelta(s, AI_PLAYER_ID, 0, peach) > 0)
    for (const i of [1, 2]) {
        s.generals[i].hand = [card('f' + i, BasicCardName.DODGE, CardSuit.HEART, 4)]
        s.generals[i].hp = s.generals[i].maxHp
    }
    check('队友手牌充足时桃不额外加权', discardKeepDelta(s, AI_PLAYER_ID, 0, peach) === 0)
}

console.log('[手牌推断]')
{
    // 公开的“没打无懈”此前不参与推断：evidenceFactor 只认闪/杀/桃
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const foe = s.generals[3]
    foe.hand = [
        card('n1', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('n2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const before = guessHand(s, AI_PLAYER_ID, 3).atLeastOneKey('negate')
    noteDecline(s, 3, 'negate', 0.5)
    const after = guessHand(s, AI_PLAYER_ID, 3).atLeastOneKey('negate')
    check('没打无懈会压低对手无懈估计', before > 0 && after < before, `${before} -> ${after}`)
    foe.hand.push(card('n3', BasicCardName.DODGE, CardSuit.HEART, 2))
    check('手牌变多后证据作废', guessHand(s, AI_PLAYER_ID, 3).atLeastOneKey('negate') > after)
}

console.log('[宏搜索量纲]')
{
    // 推演只做微调：折算系数与轴制上限不再散在 ai-pimc / local-ai 各处写魔法数
    check('推演微调被钳在半格内', macroScore(50, 100000) === 50 + MACRO_CLAMP)
    check('负向微调同样钳制', macroScore(50, -100000) === 50 - MACRO_CLAMP)
    check('未触钳制时按 1:10 折算', macroScore(50, 120) === 62)
    // 轴制上限必须与叶分同量纲：半格 = LEAF_SCALE / 2
    check('钳制与叶分同量纲', MACRO_CLAMP * MACRO_UNIT === LEAF_SCALE / 2,
        `${MACRO_CLAMP * MACRO_UNIT} vs ${LEAF_SCALE / 2}`)
    check('无样本时保持先验', macroScore(50, null) === 50)
}

console.log('[价值先验]')
{
    // 权重由 300 局自对弈拟合，存在自举偏差（commander_hp_diff / equip / delayed 近零，tempo 为负）。
    // 这里不改数值，只守方向：训练跑偏先把这三条断言打红，而不是静默地反过来指导决策。
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const f = Faction.COOL
    const base = valueOf(s, f)

    s.generals[0].alive = false
    check('己方掉人压低胜率', valueOf(s, f) < base)
    s.generals[0].alive = true
    s.generals[3].alive = false
    check('敌方掉人抬高胜率', valueOf(s, f) > base)
    s.generals[3].alive = true

    const commander = s.generals[1]
    const hp = commander.hp
    commander.hp = hp - 1
    check('己方主帅掉血压低胜率', valueOf(s, f) < base)
    commander.hp = hp

    s.generals[1].hand.push(card('v1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    check('己方手牌优势抬高胜率', valueOf(s, f) > base)
    s.generals[1].hand.pop()

    s.generals[1].equip.armor = card('v2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('己方装备优势抬高胜率', valueOf(s, f) >= base)
}

console.log('[对手建模]')
{
    const d = (id: string) => getGeneralById(id)!
    const pool = ['guojia', 'huatuo', 'zhangfei', 'machao'].map(d)
    const baseOf = (def: any) => draftScore(def, [], [], { faction: Faction.COOL, pickStep: 0 }).base
    const strongest = [...pool].sort((a, b) => baseOf(b) - baseOf(a))[0]
    check('预测对手首选＝池内强度最高者', predictRivalPick(pool, [], [])?.def.id === strongest.id)
    check('预测结果只来自候选池',
        pool.some((g) => g.id === predictRivalPick(pool, [], [])?.def.id))

    // 抢走对手的搭档（郭嘉-黄月英）后，对手下一抓只能退而求其次
    const rivalPicked = [d('guojia')]
    const rivalPool = ['huangyueying', 'xuhuang'].map(d)
    const before = predictRivalPick(rivalPool, rivalPicked, [])!
    const after = predictRivalPick(rivalPool.filter((g) => g.id !== 'huangyueying'), rivalPicked, [d('huangyueying')])!
    check('抢走对手搭档后对手下一抓分数下降',
        before.def.id === 'huangyueying' && after.score < before.score,
        `${before.def.id}:${before.score} -> ${after.def.id}:${after.score}`)

    // 布阵按最克我方的一手估算：同一组对手，worst 不高于平均
    const avgCtx = { faction: Faction.COOL, rival: [d('lvbu'), d('huatuo')] }
    const avgFit = positionScore(d('guojia'), 'commander', avgCtx)
    const worstFit = positionScore(d('guojia'), 'commander', { ...avgCtx, matchupModel: 'worst' })
    check('worst 对位不高于平均对位', worstFit.matchup < avgFit.matchup,
        `${avgFit.matchup} vs ${worstFit.matchup}`)
    check('worst 对位影响位置总分', worstFit.total < avgFit.total)
}

console.log('[响应可观测]')
{
    // aiRespond 有 54 个 case，其中约 45 个只产出 payload、不写候选分；
    // 之前 traceCandidates 为空就不落 trace，这些技能类响应在自对弈里完全不可见
    // （统计看不到、回归定位不到）。现在统一兜底落一条，并用 noCandidates 区分
    // 「只有一个可行动作」与「压根没记录」。
    takeRespondTrace()

    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_JINQU_DISCARD,
        targetGeneralIndex: 0,
        context: { discardCount: 0, qizhiTarget: 0 },
    }]
    check('技能类响应能被处理', aiRespond(s, AI_PLAYER_ID))
    const skillTrace = takeRespondTrace()
    check('技能类响应也留下 trace', !!skillTrace && skillTrace.pendingType === ResponseType.SKILL_JINQU_DISCARD,
        skillTrace?.chosen)
    check('无候选的 trace 被显式标注', skillTrace?.meta.noCandidates === true, skillTrace?.meta)
    check('兜底 trace 仍记下真实动作', skillTrace?.chosen === `${ResponseType.SKILL_JINQU_DISCARD}:decline`,
        skillTrace?.chosen)

    // 有候选的分支不应被标成 noCandidates，否则上新排查时会误判「这类决策没法比较」
    const d = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    d.generals[0].hand = [card('q1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    d.pendingResponseQueue = [{ type: ResponseType.DODGE, targetGeneralIndex: 0, context: {} }]
    aiRespond(d, AI_PLAYER_ID)
    const dodgeTrace = takeRespondTrace()
    check('带候选的响应不标 noCandidates',
        !!dodgeTrace && dodgeTrace.meta.noCandidates !== true && dodgeTrace.candidates.length >= 2,
        dodgeTrace?.candidates.map((c) => c.key))

    // 救桃此前是唯一没有任何前瞻的高价值响应：规则层只按固定机会成本排序，
    // 看不到「留着这张桃让队友付」这笔账。新实验默认关闭，必须先过成对 A/B。
    check('救桃前瞻默认关闭', !experimentOn(Faction.WARM, 'peach_rollout'))
    loadPatchBank({ warm: { id: 'check-peach-ab', rules: [], experiments: { peach_rollout: true } } })
    check('补丁可以单独开启救桃前瞻', experimentOn(Faction.WARM, 'peach_rollout'))
    check('另一侧不受影响', !experimentOn(Faction.COOL, 'peach_rollout'))
    loadPatchBank(null)
    check('卸载补丁后回到默认关闭', !experimentOn(Faction.WARM, 'peach_rollout'))

    // 技能分支里也有「两个动作互斥」的场合（独锋：失去体力 vs 废除装备栏）。
    // 这类此前只记一个兜底动作，看不出在权衡什么；补上候选表后可比较、可统计。
    const dufeng = (hp: number) => {
        takeRespondTrace()
        const s2 = build(['caocao', 'guojia', 'huatuo'], ['lingcao', 'zhenji', 'xiahouyuan'])
        s2.generals[0].hp = hp
        s2.pendingResponseQueue = [{
            type: ResponseType.SKILL_DUFENG_CHOICE,
            targetGeneralIndex: 0,
            context: { candidateSlots: [EquipSlot.ARMOR] },
        }]
        aiRespond(s2, AI_PLAYER_ID)
        return takeRespondTrace()
    }
    const rich = dufeng(3)
    check('互斥动作都进候选表', rich?.candidates.length === 2, rich?.candidates.map((c) => c.key))
    check('体力充裕时选失去体力',
        rich?.chosen === `${ResponseType.SKILL_DUFENG_CHOICE}:loseHp`, rich?.chosen)
    const poor = dufeng(2)
    check('体力见底时改废除装备栏',
        poor?.chosen === `${ResponseType.SKILL_DUFENG_CHOICE}:abolish`, poor?.chosen)
    check('候选表与最终动作一致',
        !!poor && poor.candidates.some((c) => c.key === poor.chosen))
}

console.log('[数值配置]')
{
    // 数值散在 6+ 个模块里，调参时最容易犯的是少写一个 0、正负颠倒、
    // 或只改了折算系数没改钳制。登记表把这三类错误变成可检查的：
    // 这里守住「登记表自洽」与「跨模块量纲关系」两件事。
    const entries = aiConfigEntries()
    check('登记表自洽（无越界/重名/非有限数）', validateAiConfig(entries).length === 0, validateAiConfig(entries))
    check('每个价值权重都被单独登记',
        entries.filter((e) => e.name.startsWith('value.weight.')).length === VALUE_WEIGHTS.length)
    // 留牌倾向的权重之前没有导出，只能靠读源码；现在跟随规则表自动登记
    check('留牌倾向的每条规则权重都被登记',
        entries.filter((e) => e.name.startsWith('tendency.')).length
        === TENDENCY_RULES.reduce((n, r) => n + Object.keys(r.weight).length, 0) + 2,
        entries.filter((e) => e.name.startsWith('tendency.')).length)
    // 乘子型权重必须为正：负数会把「更可能留」直接反转成「更可能不留」
    check('留牌倾向下限为正',
        entries.find((e) => e.name === 'tendency.clamp.min')!.value > 0)

    const byName = new Map(entries.map((e) => [e.name, e]))
    const unit = byName.get('macro.unit')!.value
    const clamp = byName.get('macro.clamp')!.value
    const leaf = byName.get('value.leaf_scale')!.value
    check('量纲关系由登记表守住：钳制 = 半格', clamp * unit === leaf / 2, `${clamp} × ${unit} vs ${leaf / 2}`)

    const one = (over: Partial<AiConfigEntry>): AiConfigEntry[] => [
        { name: 'check.entry', value: 1, min: 0, max: 10, owner: 'check', ...over },
    ]
    check('越界值被报出来', validateAiConfig(one({ value: 11 })).length === 1)
    check('非有限数被报出来', validateAiConfig(one({ value: Number.NaN })).some((e) => e.includes('不是有限数')))
    check('区间颠倒被报出来',
        validateAiConfig([{ name: 'check.entry', value: 5, min: 10, max: 0, owner: 'check' }])
            .some((e) => e.includes('区间非法')))
    check('重名被报出来', validateAiConfig([...one({}), ...one({})]).some((e) => e.includes('重名')))
}

console.log('[选将表一致性]')
{
    // 抓将分两处取值：定位 / 布阵。两表各自维护，新增武将很容易只补一处；
    // 而 rolesOf 缺省返回 ['core']，没登记的武将会被静默当成核心——
    // 这里守「不错键」与「缺口不恶化」。
    const audit = auditGeneralTables()
    check('定位表没有错键', audit.roles.extra.length === 0, audit.roles.extra.slice(0, 5))
    check('布阵表没有错键', audit.position.extra.length === 0, audit.position.extra.slice(0, 5))
    // 缺口是待补技术债（这些武将还没有定位数据），守的是不要变多：
    // 新增武将忘了登记会直接把这两条打红
    check('定位表缺口不扩大', audit.roles.missing.length <= 131, audit.roles.missing.length)
    check('布阵表缺口不扩大', audit.position.missing.length === 0, audit.position.missing)
}

console.log('[补丁可追溯]')
{
    // 行为是「代码默认 + 补丁」两层，出问题时必须先分清是哪一层的责任。
    // counters 只回答「命中几次」，这里要求能回答「把谁从多少改成多少」。
    const ctx = { faction: Faction.COOL, feats: {} } as any
    const fresh = () => [{ ruleId: 'a', score: 10 }, { ruleId: 'b', score: 12 }]

    loadPatchBank(null)
    takePatchChanges()
    applyChoicePatches(ctx, 'respond', fresh())
    check('无补丁时不产生改写记录', takePatchChanges().length === 0)

    loadPatchBank({
        cool: { id: 'trace-priority', rules: [{ id: 'p-up', type: 'priority', target: 'a', delta: 5, hook: 'respond' }] },
    })
    takePatchChanges()
    const scored = applyChoicePatches(ctx, 'respond', fresh())
    const priorityLog = takePatchChanges()
    check('优先级改写可追溯到具体规则',
        priorityLog.length === 1 && priorityLog[0].ruleId === 'p-up' && priorityLog[0].kind === 'priority',
        priorityLog)
    check('改写记录含改前改后',
        priorityLog[0]?.before === 10 && priorityLog[0]?.after === 15, priorityLog[0])
    check('候选分真的被改了', scored.find((c) => c.ruleId === 'a')?.score === 15)

    loadPatchBank({
        cool: { id: 'trace-veto', rules: [{ id: 'v-drop', type: 'veto', target: 'a', hook: 'respond' }] },
    })
    takePatchChanges()
    const kept = applyChoicePatches(ctx, 'respond', fresh())
    const vetoLog = takePatchChanges()
    check('否决记录标记为删除',
        vetoLog.length === 1 && vetoLog[0].kind === 'dropped' && vetoLog[0].after === null, vetoLog[0])
    check('被否决的候选确实消失', !kept.some((c) => c.ruleId === 'a'))

    loadPatchBank(null)
    applyChoicePatches(ctx, 'respond', fresh())
    check('卸载补丁后回到零改写', takePatchChanges().length === 0)
}

console.log('[无懈反制方向]')
{
    // isCurrentlyNegated = 「锦囊此刻已被抵消」。此时再打无懈是反制，会让锦囊重新生效，
    // 所以只有「己方锦囊被敌方无懈」才值得反制；敌方锦囊已被挡下时反制是自伤。
    // 16 局自对弈里实测打出过 3 次自伤（dismantle/overindulgence 打在队友身上又被放回）。
    const negated = (ownTrick: boolean, allyTarget: boolean) => negateScore({
        ownTrick, allyTarget, isCurrentlyNegated: true,
        allyKeyDelayed: false, lethalOnAlly: false, allyLosingKeyCard: false,
        mediumOnAlly: false, enemyLowHandDraw: false, enemyGreedyValue: false,
        aoeNonLethal: false, myNegates: 1, savingNegate: false,
    })
    check('锦囊已被抵消时反制己方锦囊值得打', negated(true, true) >= NEGATE_THRESHOLD)
    check('锦囊已被抵消时把敌方锦囊放回是自伤', negated(false, true) < NEGATE_THRESHOLD)

    // 失误判定侧的同一维度：方向由「打出前」的状态推出，两类误判各自独立计数。
    // 这两个类型能发现「规则分算错」以外的方向问题，是 wasted/missed-critical-negate
    // 只看分数与门槛时抓不到的（F-028 就是这么漏掉的）。
    const negateRespond = (chosen: string, ownTrick: boolean, negatedBefore: boolean) => ({
        seed: 1, step: 5, round: 2, faction: Faction.WARM, activeIndex: 0,
        respond: {
            pendingType: 'negate', targetIndex: 1, chosen, candidates: [],
            meta: {
                trick: 'duel', ownTrick, allyTarget: true, negatedBefore,
                counterDirection: negateCounterDirection(ownTrick, negatedBefore),
                negateValue: ownTrick ? 95 : 70, threshold: NEGATE_THRESHOLD, teamNegates: 1,
            },
        },
    })
    check('已抵消却把敌方锦囊放回 → negate-backfire',
        classifyMistake(negateRespond('negate:play', false, true))?.kind === 'negate-backfire')
    check('己方锦囊被无懈却未反制 → negate-counter-missed',
        classifyMistake(negateRespond('negate:pass', true, true))?.kind === 'negate-counter-missed')
    check('己方锦囊被无懈且已反制 → 不算失误',
        classifyMistake(negateRespond('negate:play', true, true)) === null)
    check('未被抵消时不走反制维度',
        classifyMistake(negateRespond('negate:play', false, false))?.kind !== 'negate-backfire')

    // search-swap-missed 依赖 RespondSearch 的 ruleTop / negateValue。这两个字段以前
    // 声明了却从没赋值，该失误类永远命中 0：前瞻把一手好无懈换成过牌时完全静默。
    const withSwap = (chosen: string, top: number | undefined, value: number) => {
        const base = negateRespond(chosen, false, false)
        return {
            ...base,
            respond: {
                ...base.respond,
                meta: { ...base.respond.meta, negateValue: value },
                search: {
                    window: 'negate' as const, reps: 2, plies: 2, samples: 6, evaluated: 12, elapsedMs: 5,
                    baseKey: 'negate:play', chosenKey: chosen, swapped: true, margin: 30,
                    baseValue: 10000, altValue: 10000, ruleTop: top, negateValue: value,
                },
            },
        }
    }
    check('前瞻把高价值无懈换成保留 → search-swap-missed',
        classifyMistake(withSwap('negate:pass', 95, 70))?.kind === 'search-swap-missed')
    check('前瞻把低价值无懈换成保留 → 不算换差',
        classifyMistake(withSwap('negate:pass', 40, 70)) === null)
    check('前瞻改判但确实打了无懈 → 不算换差',
        classifyMistake(withSwap('negate:play', 95, 70)) === null)
    check('search 缺 ruleTop 时不误报',
        classifyMistake(withSwap('negate:pass', undefined, 70)) === null)
}

console.log('[无懈前瞻改判]')
{
    // 采样局常在推演深度内直接分出胜负：两条线的中位数同为 10000 或 -10000，差值 0。
    // 打平说明「这一手在搜索视野里不改变结果」，不是「该保留」的证据，
    // 必须维持规则层结论。旧写法 playValue > passValue + margin 在打平时恒为 false，
    // 规则层的「打出」被系统性改判成「保留」（seed=7001 step=219 队友被拆即此例）。
    check('两条线打平时规则层判打出就打出', decideNegateByValue(true, 10000, 10000))
    check('两条线打平时规则层判保留就保留', !decideNegateByValue(false, 10000, 10000))
    check('保留线反而更低时不改判', decideNegateByValue(true, 10000, -10000))
    check('保留线明显更高才允许改判', !decideNegateByValue(true, 100, 140))
    check('打平或微弱的劣势都不改判：100 vs 112 保持打出', decideNegateByValue(true, 100, 112))
    check('规则层判保留时反制要多挣一个边际', decideNegateByValue(false, 130, 100) &&
        !decideNegateByValue(false, 115, 100))
}

console.log('[失误判定]')
{
    // missed-kill 必须建立在「确实有刀可打」之上。目标层的斩杀线来自 lethal.ts，
    // 它只看手牌、配额与范围；候选池还额外剔除空城、陷阵落败等目标。两者不一致时
    // 会出现「目标层说能斩、一张伤害牌都报不出来」，旧判定照样记一次 missed-kill
    // （seed=3022 step=196：唯一候选是 skill:kurou，手里没有伤害牌）。
    const playTrace = (keys: string[], chosen: string) => ({
        plan: 'burst',
        objective: { kind: 'focus-core', targetIndex: 1, reason: '核心目标已进入斩杀线', sequence: [] },
        candidates: keys.map((key) => ({ key, score: 60, chosen: key === chosen })),
    })
    const trace = (play: any) => ({ seed: 1, step: 2, round: 3, faction: Faction.WARM, activeIndex: 0, play })

    check('斩杀线但无伤害候选不算漏刀',
        classifyMistake(trace(playTrace(['skill:kurou'], 'skill:kurou'))) === null)
    check('斩杀线有伤害候选却摸牌算漏刀',
        classifyMistake(trace(playTrace(['slash', 'draw_two'], 'draw_two')))?.kind === 'missed-kill')
    check('斩杀线有伤害候选且已出杀不算漏刀',
        classifyMistake(trace(playTrace(['slash', 'draw_two'], 'slash'))) === null)

    // 同名候选：一个动作键对应多张牌时（同时持有两件甲就是两条 equip_armor），
    // 取被选中的那条比分数。按 key 找会命中第一条，拿错分数后把「选了最高分的甲」
    // 判成 focus-drift（seed=9213 step=50：打出的甲 final 117 > 火攻 108，却被
    // 另一件 final 50 的甲顶替比较）。
    const dupKey = (candidates: Array<{ key: string; score: number; final?: number; chosen: boolean }>) =>
        classifyMistake({ seed: 1, step: 2, round: 3, faction: Faction.WARM, activeIndex: 0,
            play: {
                plan: 'burst',
                objective: { kind: 'focus-core', targetIndex: 1, reason: '集火敌方核心', sequence: [] },
                candidates,
            } })
    check('选了同名候选里分更高的那条不算走偏',
        dupKey([
            { key: 'equip_armor', score: 30, final: 50, chosen: false },
            { key: 'equip_armor', score: 88, final: 117, chosen: true },
            { key: 'fire_attack', score: 92, final: 108, chosen: false },
        ]) === null)
    check('选了同名候选里分更低的那条算走偏',
        dupKey([
            { key: 'equip_armor', score: 30, final: 50, chosen: true },
            { key: 'equip_armor', score: 88, final: 117, chosen: false },
            { key: 'fire_attack', score: 92, final: 108, chosen: false },
        ])?.kind === 'focus-drift')

    // landlord-passive 判的是「整回合没有任何压制」，不是「第一手不是压制」。
    // 重铸【铁索】不消耗出杀次数，AI 会先过一张牌再出杀；拿第一手当结论会把
    // 「重铸之后连出三张杀」记成消极（自对弈 ddz-landlord seed=8000 step=0）。
    // 这里不复用上面的 playTrace：它带 focus-core 斩杀目标，会先命中 missed-kill 并返回。
    const landlordTurn = (keys: string[]) => keys.map((key, i) => ({
        seed: 1, step: i, round: 1, faction: Faction.WARM, activeIndex: 0,
        play: { plan: 'value', candidates: [{ key, score: 60, chosen: true }] },
    }))
    check('地主首回合先重铸随后出杀不算消极',
        classifyTraces(landlordTurn(['iron_chain_recast', 'slash']))
            .every((hit) => hit.mistake.kind !== 'landlord-passive'))
    check('地主首回合全程摸牌上装备算消极',
        classifyTraces(landlordTurn(['draw_two', 'equip_weapon']))
            .some((hit) => hit.mistake.kind === 'landlord-passive'))

    // commit-before-cycle：酒/青囊这类要花掉一张牌的主动作，排在零成本换牌之前。
    // 正负对照都要成立，否则把正常的酒杀也记成失误。
    const cycleTurn = (...keys: string[]) => keys.map((key, i) => ({
        seed: 1, step: i, round: 1, faction: Faction.WARM, activeIndex: 0,
        play: {
            plan: 'value',
            candidates: keys.map((k) => ({ key: k, score: 60, chosen: k === key })),
        },
    }))
    check('先酒再重铸 → commit-before-cycle',
        classifyTraces(cycleTurn('wine', 'iron_chain_recast'))
            .some((hit) => hit.mistake.kind === 'commit-before-cycle'))
    check('先重铸再酒 → 不算交牌顺序失误',
        classifyTraces(cycleTurn('iron_chain_recast', 'wine'))
            .every((hit) => hit.mistake.kind !== 'commit-before-cycle'))
    check('酒杀之后不再重铸 → 不算交牌顺序失误',
        classifyTraces(cycleTurn('wine', 'slash'))
            .every((hit) => hit.mistake.kind !== 'commit-before-cycle'))
    // 过牌当时不在候选池里（本回合没摸到铁索/无中生有），选酒就是唯一解。
    check('候选池里没有换牌键时选酒不算失误',
        classifyMistake({
            seed: 1, step: 0, round: 1, faction: Faction.WARM, activeIndex: 0,
            play: { plan: 'burst', candidates: [
                { key: 'wine', score: 60, chosen: true },
                { key: 'slash', score: 50, chosen: false },
            ] },
        })?.kind !== 'commit-before-cycle')
}
console.log('[情境牌值]')
{
    const dodgeCard = () => card('kv-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    const slashCard = () => card('kv-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const peachCard = () => card('kv-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const wineCard = () => card('kv-wine', BasicCardName.WINE, CardSuit.DIAMOND, 9)

    const setup = (opts: { hp?: number; enemyHand?: number; crossbow?: boolean; weakFoe?: boolean } = {}) => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 120)
        const me = s.generals[0]
        me.hp = opts.hp ?? me.maxHp
        me.hand = []
        for (const g of s.generals) g.hand = []
        // 相邻座位的敌人（0 号的邻座是 5 号），保证在攻击范围内
        const foe = s.generals[5]
        if (opts.enemyHand) {
            foe.hand = Array.from({ length: opts.enemyHand }, (_, i) =>
                card('kv-eh' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
        }
        if (opts.crossbow) {
            foe.equip.weapon = card('kv-cb', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        }
        if (opts.weakFoe) foe.hp = 1
        return { s, me, foe }
    }
    const value = (s: any, c: any) => keepValueInContext(s, AI_PLAYER_ID, 0, c)

    // 满血、没人打得到：闪可以给杀让路
    {
        const { s } = setup({ hp: 4 })
        check('无威胁时闪低于杀', value(s, dodgeCard()) < value(s, slashCard()),
            `${value(s, dodgeCard())} vs ${value(s, slashCard())}`)
    }
    // 对方连弩压境：闪重新变成硬通货
    {
        const { s } = setup({ hp: 4, enemyHand: 4, crossbow: true })
        check('连弩压境时闪高于杀', value(s, dodgeCard()) > value(s, slashCard()),
            `${value(s, dodgeCard())} vs ${value(s, slashCard())}`)
    }
    // 手里已有的闪会抵消压力：两张闪配一个普通敌人，压力归零
    {
        const { s, me } = setup({ hp: 4, enemyHand: 7 })
        me.hand = [dodgeCard(), card('kv-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
        const withDodges = value(s, dodgeCard())
        me.hand = []
        const withoutDodges = value(s, dodgeCard())
        check('已有闪会抵消敌方压力', withDodges < withoutDodges, `${withDodges} vs ${withoutDodges}`)
    }
    // 斩杀窗口：杀和酒都能终结残血敌人
    {
        const { s } = setup({ hp: 4, weakFoe: true })
        check('斩杀窗口里杀高于闪', value(s, slashCard()) > value(s, dodgeCard()),
            `${value(s, slashCard())} vs ${value(s, dodgeCard())}`)
        check('斩杀窗口里酒跟着升值', value(s, wineCard()) > 60, value(s, wineCard()))
    }
    // 残血且只有一张桃：桃比闪更金贵
    {
        const { s, me } = setup({ hp: 2 })
        me.hand = [peachCard()]
        check('残血独桃优先保留', value(s, peachCard()) > value(s, dodgeCard()),
            `${value(s, peachCard())} vs ${value(s, dodgeCard())}`)
        check('残血时酒可以救命', value(s, wineCard()) > 60, value(s, wineCard()))
    }
    // 满血、队里桃够分：这张桃可以弃
    {
        const { s, me } = setup({ hp: 4 })
        me.hand = [peachCard()]
        s.generals[1].hand = [peachCard()]
        check('满血桃多时桃可以弃', value(s, peachCard()) < 90, value(s, peachCard()))
    }
}


console.log('[留牌模型]')
{
    const trickCard = () => card('kp-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK)
    const slashCard = () => card('kp-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const dodgeCard = (id: string) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
    const peachCard = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
    const negateCard = () => card('kp-negate', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK)

    const skillSetup = (aiId: string, seed: number) => build(
        ['sunquan', 'huatuo', 'caocao'], [aiId, 'guojia', 'zhenji'], seed).generals[0]

    check('集智：锦囊保留价值 +5',
        skillKeepDelta(trickCard(), skillSetup('huangyueying', 121)) === 5,
        skillKeepDelta(trickCard(), skillSetup('huangyueying', 121)))
    check('集智：杀不额外加值',
        skillKeepDelta(slashCard(), skillSetup('huangyueying', 121)) === 0)
    check('苦肉：酒 +7、桃 +3',
        skillKeepDelta(card('kp-wine', BasicCardName.WINE, CardSuit.SPADE, 9), skillSetup('huanggai', 122)) === 7
        && skillKeepDelta(peachCard('kp-peach-hg'), skillSetup('huanggai', 122)) === 3)
    check('龙魂：非基本牌可转化，保留价值 +4',
        skillKeepDelta(trickCard(), skillSetup('shenzhaoyun', 123)) === 4)
    check('火计/看破：红黑散牌都能转化',
        skillKeepDelta(card('kp-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.HEART, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }), skillSetup('wolong_jie', 124)) === 4
        && skillKeepDelta(card('kp-club', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
            CardCategory.TRICK), skillSetup('wolong_jie', 124)) === 4)

    // 重复牌：第二张 -9，第三张 -18，第四张封顶 -24；桃衰减更慢
    const d1 = dodgeCard('kp-d1'), d2 = dodgeCard('kp-d2'), d3 = dodgeCard('kp-d3'), d4 = dodgeCard('kp-d4')
    check('第 2 张闪 -9', duplicateKeepDelta(d2, [d1, d2]) === -9, duplicateKeepDelta(d2, [d1, d2]))
    check('第 3 张闪 -18', duplicateKeepDelta(d3, [d1, d2, d3]) === -18)
    check('第 4 张闪封顶 -24', duplicateKeepDelta(d4, [d1, d2, d3, d4]) === -24,
        duplicateKeepDelta(d4, [d1, d2, d3, d4]))
    const p1 = peachCard('kp-p1'), p2 = peachCard('kp-p2'), p3 = peachCard('kp-p3')
    check('第 3 张桃 -10', duplicateKeepDelta(p3, [p1, p2, p3]) === -10,
        duplicateKeepDelta(p3, [p1, p2, p3]))
    check('不同牌型不互相衰减', duplicateKeepDelta(slashCard(), [d1, d2]) === 0)

    // 稳定排序：同点数红桃比黑桃更值得留
    check('同点数红桃优先于黑桃',
        keepTieBreak(card('kp-h2', BasicCardName.DODGE, CardSuit.HEART, 2))
        > keepTieBreak(card('kp-s2', BasicCardName.DODGE, CardSuit.SPADE, 2)))

    // 集智开关：同一张锦囊在模型开启后保留价值提高
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['huangyueying', 'guojia', 'zhenji'], 125)
        const me = s.generals[0]
        const trick = trickCard()
        me.hand = [trick]
        loadPatchBank({ cool: { id: 'keep-skill-off', rules: [], experiments: { keep_skill_model: false } } })
        const before = keepValueInContext(s, AI_PLAYER_ID, 0, trick)
        loadPatchBank(null)
        const after = keepValueInContext(s, AI_PLAYER_ID, 0, trick)
        check('集智：开关打开后锦囊保留价值提高', after >= before + 4.9, `${before} -> ${after}`)
    }
    // 队友被延时锦囊压着且他手里没有无懈：自己留无懈
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['liubei', 'guojia', 'zhenji'], 126)
        const me = s.generals[0]
        const negate = negateCard()
        me.hand = [negate, dodgeCard('kp-n1'), dodgeCard('kp-n2'), dodgeCard('kp-n3')]
        s.generals[1].hand = []
        s.generals[1].judgeZone = [card('kp-judge', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 3, CardCategory.TRICK)]
        loadPatchBank({ cool: { id: 'keep-skill-off', rules: [], experiments: { keep_skill_model: false } } })
        const before = keepValueInContext(s, AI_PLAYER_ID, 0, negate)
        loadPatchBank(null)
        const after = keepValueInContext(s, AI_PLAYER_ID, 0, negate)
        check('队友被延时锦囊压着时无懈更值得留', after >= before + 11.9, `${before} -> ${after}`)
    }
    // 相邻的界马岱可能发动潜袭：闪的保留价值提高
    {
        const s = build(['sunquan', 'huatuo', 'madai'], ['liubei', 'guojia', 'zhenji'], 127)
        const me = s.generals[0]
        const dodge = dodgeCard('kp-q1')
        me.hand = [dodge]
        loadPatchBank({ cool: { id: 'keep-skill-off', rules: [], experiments: { keep_skill_model: false } } })
        const before = keepValueInContext(s, AI_PLAYER_ID, 0, dodge)
        loadPatchBank(null)
        const after = keepValueInContext(s, AI_PLAYER_ID, 0, dodge)
        check('相邻潜袭威胁下闪更值得留', after >= before + 5.9, `${before} -> ${after}`)
    }
}


console.log('[牌堆估计]')
{
    check('两张未知牌摸到杀约 50%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.slash) - 0.49) < 0.03)
    check('两张未知牌摸到桃约 15%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.peach) - 0.148) < 0.02)
    check('四张手牌期望杀数约 1.1', Math.abs(expectedSlashes(4) - 1.13) < 0.02)
}


console.log('[自对弈]')
{
    // 这里只验证确定性与能否终局，不验证搜索质量：开启搜索后单局数分钟，
    // 整套检查会被拖到半小时以上。与 _selfplay.ts --fast 用同一组开关。
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'checks-fast', rules: [], experiments },
        cool: { id: 'checks-fast', rules: [], experiments },
    })
    const a = runSelfPlayGame(20251023, Faction.WARM)
    const b = runSelfPlayGame(20251023, Faction.WARM)
    const fingerprint = (r: typeof a) => `${r.winner}/${r.steps}/${r.state.log.length}/${r.state.deck.length}`
    check('同种子对局完全一致', fingerprint(a) === fingerprint(b), `${fingerprint(a)} vs ${fingerprint(b)}`)
    check('对局能正常结束', a.ok, `steps=${a.steps}`)
    const c = runSelfPlayGame(1010, Faction.COOL)
    check('换边后对局能正常结束', c.ok, `steps=${c.steps}`)
    loadPatchBank(null)
}


console.log('[嘲讽向量]')
{
    const hand = (n: number) => Array.from({ length: n }, (_, i) =>
        card(`tv-h${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

    // 鲁肃的“无被动防御”要单独测：与张飞同场时，新增的组队配合会把被动拉成负值
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'lusu_jie', 'huatuo'], 120)
    const gj = s.generals[0]
    const lsState = build(['sunquan', 'huatuo', 'caocao'], ['zhenji', 'lusu_jie', 'xiahoudun'], 131)
    const ls = lsState.generals[1]
    const zfState = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'xiahoudun'], 130)
    const zf = zfState.generals[1]
    check('郭嘉：主动低、被动强（负值）', activeAbility(s, gj) < 40 && passiveAbility(s, gj) < -60,
        { active: activeAbility(s, gj), passive: passiveAbility(s, gj) })
    check('鲁肃：主动高、无被动防御', activeAbility(lsState, ls) > 80 && passiveAbility(lsState, ls) === 0,
        { active: activeAbility(lsState, ls), passive: passiveAbility(lsState, ls) })
    check('指定武将近战预设生效',
        tauntPresetOf('lusu_jie').active === 95 && tauntPresetOf('lusu_jie').hand === 9 &&
        tauntPresetOf('lusu_shen').active === 90 && tauntPresetOf('lusu_shen').hand === 9 &&
        tauntPresetOf('lvbu').active === 40 && tauntPresetOf('lvbu_jing').active === 40 &&
        tauntPresetOf('zhangfei').hand === 7 && tauntPresetOf('zhangfei_jie').hand === 7,
        [tauntPresetOf('lusu_jie'), tauntPresetOf('lusu_shen'), tauntPresetOf('lvbu'), tauntPresetOf('zhangfei')])
    check('无防御被动为 0，防御被动为负',
        tauntPresetOf('lusu_jie').passive === 0 && tauntPresetOf('lusu_shen').passive === 0 &&
        tauntPresetOf('guojia').passive < 0 && tauntPresetOf('xiahoudun').passive < 0)

    const zfBase = activeAbility(zfState, zf)
    zf.hand = hand(6)
    check('张飞手牌越多主动能力越高', activeAbility(zfState, zf) > zfBase + 10,
        { before: zfBase, after: activeAbility(zfState, zf) })
    zf.hand = []

    const activeBase = activeAbility(s, gj)
    gj.judgeZone = [card('tv-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const withLe = activeAbility(s, gj)
    gj.judgeZone = [card('tv-bing', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const withBing = activeAbility(s, gj)
    gj.judgeZone = []
    check('乐不思蜀明显降低主动能力', withLe < activeBase - 20, { base: activeBase, withLe })
    check('兵粮寸断降低主动能力但弱于乐', withBing < activeBase && withBing > withLe,
        { withBing, withLe })
    gj.flipped = true
    check('翻面降低主动能力', activeAbility(s, gj) < activeBase - 30, activeAbility(s, gj))
    gj.flipped = false

    const s2 = build(['sunquan', 'huatuo', 'caocao'], ['weiyan', 'lusu_jie', 'zhangfei'], 121)
    const wy = s2.generals[0]
    const wyBase = activeAbility(s2, wy)
    wy.usedLimitedSkills = ['weiyan_qimou']
    check('限定技用掉后主动能力下降', activeAbility(s2, wy) < wyBase - 15,
        { before: wyBase, after: activeAbility(s2, wy) })

    const s3 = build(['sunquan', 'huatuo', 'caocao'], ['sunce', 'lusu_jie', 'zhangfei'], 122)
    const sc = s3.generals[0]
    const scBase = activeAbility(s3, sc)
    sc.awakened = true
    check('觉醒后主动能力提升', activeAbility(s3, sc) > scBase + 10,
        { before: scBase, after: activeAbility(s3, sc) })

    const s4 = build(['sunquan', 'huatuo', 'caocao'], ['zhangfei', 'lusu_jie', 'guojia'], 123)
    const t = s4.generals[0]
    t.hp = t.maxHp
    t.hand = hand(4)
    t.equip.armor = card('tv-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    t.equip.plus_horse = card('tv-horse', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    const healthy = healthState(s4, t)
    t.hp = 1
    t.hand = []
    delete t.equip.armor
    delete t.equip.plus_horse
    const weak = healthState(s4, t)
    check('体力/手牌/防具越差健康状态越低', healthy > weak + 30, { healthy, weak })

    const commander = s4.generals[1]
    check('主帅身份单独计价', identityValue(commander) === 100 && identityValue(t) === 0,
        { commander: identityValue(commander), flank: identityValue(t) })

    // 同一健康状态下，主动高的鲁肃比卖血的郭嘉更该先压
    const gja = s4.generals[2]
    const lsa = s4.generals[1]
    for (const g of [gja, lsa]) {
        g.seatRole = SeatRole.FLANK_A
        g.hp = g.maxHp
        g.hand = hand(2)
        g.equip = {}
    }
    check('主动高的目标嘲讽更高',
        tauntScore(tauntVector(s4, lsa)) > tauntScore(tauntVector(s4, gja)) + 50,
        { lusu: tauntScore(tauntVector(s4, lsa)), guojia: tauntScore(tauntVector(s4, gja)) })

    // 连携：郭嘉 + 小乔比郭嘉 + 无关武将更能放大主动/被动
    const withSynergy = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'xiaoqiao', 'zhangfei'], 124)
    const alone = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'yuejin', 'madai'], 124)
    check('队友连携使郭嘉的被动更负',
        activeAbility(withSynergy, withSynergy.generals[0]) > activeAbility(alone, alone.generals[0]) + 3 &&
        passiveAbility(withSynergy, withSynergy.generals[0]) < passiveAbility(alone, alone.generals[0]) - 2)
}

finishChecks('检查')


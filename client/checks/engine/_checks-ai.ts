/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgs3v3-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import { POSITION_ROLE_BY_ID } from '../../src/engine/position-roles'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending,
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan, triggerShanKingdomChoose, triggerXuyouChengKingdomChoose,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed,
} from '../../src/engine/game-actions'
import { cardNameLength } from '../../src/engine/card-name-length'
import { restoreOriginalCard } from '../../src/engine/game-actions/responses/shared'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { ensureBattleStats, noteDeckDraws } from '../../src/engine/combat-stats'
import { createLocalMatch, localDeployGenerals, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import {
    finishJudgePhaseAndContinue, handleEndTurn, finishTurn, chooseActionUnit, handleYieldChoice, handleDiscard,
    runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase, startJudgePhase, judgeInterveneSkillName,
    continueEndPhase,
} from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiDraft, aiRespond, keepValueInContext, takePlayTrace } from '../../src/engine/local-ai'
import { classifyMistake } from './_mistakes'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { drawCards, ensureDeck } from '../../src/engine/deck'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire } from '../../src/engine/ai-synergy'
import { analyzeStrategy } from '../../src/engine/ai-strategy'
import { chainSplashValue, delayedSuccessChance, dodgeHoldValue, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, teamView } from '../../src/engine/ai-forecast'
import { judgeFavorable, planGuanxing } from '../../src/engine/ai-guanxing'
import { damageAppetite, damageSeverity, damageTriggerValue, effectiveDamage } from '../../src/engine/ai-damage'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta } from '../../src/engine/ai-keep'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { estimateAction, presetPriority, turnValueOf } from '../../src/engine/ai-policy'
import { detectObjective } from '../../src/engine/ai-objective'
import {
    enemyPlans, guessHand, handDodgeChance, knownHand, poolView, predictEnemyTurn, rememberCards,
    teamResource,
} from '../../src/engine/ai-memory'
import {
    activeAbility, healthState, identityValue, passiveAbility, tauntPresetOf, tauntScore, tauntVector,
} from '../../src/engine/ai-taunt'
import { noteDecline } from '../../src/engine/public-events'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { check, finishChecks } from '../harness'

function card(id: string, name: any, suit: CardSuit, value: number, category = CardCategory.BASIC, extra: any = {}) {
    return { id, name, suit, value, category, ...extra } as any
}

function build(humanIds: string[], aiIds: string[], seed = 7) {
    const state = createLocalMatch(Faction.WARM, seed)
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    state.deck = []
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    state.generals = [
        ...aiIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...humanIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
    ]
    state.activeGeneralIndex = aiIds.length
    state.activePlayerFaction = Faction.WARM
    state.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    state.log = []
    return state
}

const queue = (state: any) => state.pendingResponseQueue.map((p: any) => p.type + '/' + (pendingCtx(p).skillId ?? ''))
const findPending = (state: any, skillId: string) =>
    state.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId)

console.log('[洛书池武将]')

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
    check('抢对手的郭嘉搭档', chosen(pickState(['huangyueying', 'zhaoyun_jing'], [], ['guojia']), []) === 'huangyueying')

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
    const actionState = (hand: any[], setup?: (s: any) => void, inspect?: (s: any) => void) => {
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
        aiAct(s, AI_PLAYER_ID)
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
    check('无属性伤害时铁索先重铸', actionState([
        card('t4', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('s4', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]).includes('重铸'))
    check('酒紧接在杀之前', actionState([
        card('w1', BasicCardName.WINE, CardSuit.DIAMOND, 9),
        card('s5', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ], (s) => {
        s.generals[3].hp = 1
    }).includes('饮【酒】'))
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
    check('回合总收益计入同计划后续动作',
        Math.abs(turn - (50 + 0.35 * (0.85 * 60 + 0.7 * 40 + 0.5 * 30))) < 1e-9, turn)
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
    // 巧言（李肃）：回合外没有“珠”时南蛮伤害会被防止，不交【杀】
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 413)
    const lisu = s.generals[0]
    lisu.hp = 3
    lisu.hand = [
        card('qy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('qy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = [card('qy-draw', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('巧言：回合外无珠时南蛮不交【杀】',
        lisu.hp === 3 && (lisu.pearlMarks ?? 0) === 1 && (lisu.generalPile ?? []).length === 1,
        `hp=${lisu.hp} pearl=${lisu.pearlMarks} pile=${lisu.generalPile?.length} hand=${lisu.hand.map(c => c.id).join(',')}`)
}

{
    // 巧言（李肃）：有“珠”时受伤会把珠交给来源，AI 应交【杀】抵挡
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 414)
    const lisu = s.generals[0]
    lisu.hp = 3
    lisu.generalPile = [card('qy-pearl', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    lisu.pearlMarks = 1
    lisu.hand = [
        card('qy-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('qy-peach2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, trickCardName: TrickCardName.BARBARIANS },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('巧言：有珠时交【杀】抵挡南蛮',
        lisu.hp === 3 && (lisu.generalPile ?? []).length === 1
        && !lisu.hand.some(c => c.id === 'qy-slash2'),
        `hp=${lisu.hp} pile=${lisu.generalPile?.length} hand=${lisu.hand.map(c => c.id).join(',')}`)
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

finishChecks('检查')

/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import { POSITION_ROLE_BY_ID } from '../../src/engine/position-roles'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending,
    checkAndOpenNegateWindow,
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge, triggerBifa,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed,
    currentPhaseKey,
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
    continueEndPhase, advanceAfterTurn,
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

console.log('[洛书版第十批]')
{
    // 峻刑：弃牌后目标选择翻面摸牌
{
    // 潜心（觉醒技）：造成伤害后若已受伤 → 减1点体力上限并获得【荐言】
    const s = build(['xushu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'xiahoudun'], 96)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    xs.hp = xs.maxHp - 1
    const qxMaxHp = xs.maxHp
    dealDamage(s, xs, s.generals[2], 1)
    check('潜心：造成伤害后已受伤即觉醒（不必等到目标濒死）',
        xs.awakened === true && xs.maxHp === qxMaxHp - 1, `${xs.awakened}/${xs.maxHp}`)
    check('潜心：觉醒后获得【荐言】', xs.acquiredSkills.includes('xushu_jianyan'), xs.acquiredSkills)
}
console.log('[界徐庶：荐言]')
{
    const s = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 94)
    const xs = s.generals[3]
    xs.acquiredSkills = ['xushu_jianyan']
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = [
        card('jy1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('jy2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('jy3', EquipmentCardName.QINGGANG_SWORD, CardSuit.CLUB, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    ]
    const jyUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const kindAsk = findPending(s, 'xushu_jianyan_kind')
    check('荐言：发动后询问类别或颜色',
        !(jyUse as any)?.error && !!kindAsk && (pendingCtx(kindAsk).options ?? []).length === 5,
        `${JSON.stringify(jyUse)} ${JSON.stringify(pendingCtx(kindAsk).options)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'equipment' } as any)
    const jyAsk = findPending(s, 'xushu_jianyan_target')
    check('荐言：按所选类别亮出牌堆中的牌',
        !!jyAsk && s.log.some((l: any) => l.text.includes('荐言') && l.text.includes('青釭剑')),
        `${queue(s)}${s.log.slice(-2).map((l: any) => l.text)}`)
    const jyCandidates = (pendingCtx(jyAsk).candidateIndices ?? []) as number[]
    // 新文本不再限定男性：任何存活角色都可获得
    check('荐言：可选任意存活角色（不限性别）',
        jyCandidates.includes(0) && jyCandidates.includes(1) && jyCandidates.includes(3), jyCandidates)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('荐言：选定的角色获得亮出的牌',
        s.generals[0].hand.some((c: any) => c.id === 'jy3') && s.generals[0].hand.length === 1,
        s.generals[0].hand.map((c: any) => c.id))
    // 类别与颜色各限一次：用掉装备类别后仍可用颜色，同一类别不可重复
    const jyColor = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyColorAsk = findPending(s, 'xushu_jianyan_kind')
    check('荐言：用掉一个类别后仍可再发动（选颜色）',
        !(jyColor as any)?.error && (pendingCtx(jyColorAsk).options ?? []).some((o: any) => o.action === 'red'),
        `${JSON.stringify(jyColor)} ${JSON.stringify(pendingCtx(jyColorAsk).options)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    const jyRedAsk = findPending(s, 'xushu_jianyan_target')
    if (jyRedAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const jyAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyAgainAsk = findPending(s, 'xushu_jianyan_kind')
    check('荐言：同一类别用过后不可重选（类别各限一次）',
        !(jyAgain as any)?.error
        && !(pendingCtx(jyAgainAsk).options ?? []).some((o: any) => o.action === 'equipment'),
        `${JSON.stringify(jyAgain)} ${JSON.stringify(pendingCtx(jyAgainAsk).options)}`)
    // 牌堆里只剩【过河拆桥】：选「基本牌」无牌可亮，不记入已用项
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'basic' } as any)
    check('荐言：牌堆无符合要求的牌时不占用该类别',
        !findPending(s, 'xushu_jianyan_target') && s.generals[3].jianyanUsed?.includes('basic') !== true,
        `${queue(s)}${s.generals[3].jianyanUsed}`)
    const jyLast = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyLastAsk = findPending(s, 'xushu_jianyan_kind')
    const jyLastOptions = ((pendingCtx(jyLastAsk).options ?? []) as any[]).map((o: any) => o.action).sort()
    check('荐言：已用项不再出现在选项里',
        !(jyLast as any)?.error
        && JSON.stringify(jyLastOptions) === JSON.stringify(['basic', 'black', 'trick']),
        `${JSON.stringify(jyLast)} ${JSON.stringify(jyLastOptions)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'trick' } as any)
    const jyTrickAsk = findPending(s, 'xushu_jianyan_target')
    if (jyTrickAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const jyFinal = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyFinalOptions = ((pendingCtx(findPending(s, 'xushu_jianyan_kind')).options ?? []) as any[])
        .map((o: any) => o.action).sort()
    check('荐言：锦囊用过后仅剩基本牌与黑色',
        !(jyFinal as any)?.error && JSON.stringify(jyFinalOptions) === JSON.stringify(['basic', 'black']),
        `${JSON.stringify(jyFinal)} ${JSON.stringify(jyFinalOptions)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
}
{
    // 荐言：选择颜色时亮出的牌符合该颜色
    const s = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 95)
    const xs = s.generals[3]
    xs.acquiredSkills = ['xushu_jianyan']
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = [
        card('jyb1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('jyb2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    const redAsk = findPending(s, 'xushu_jianyan_target')
    check('荐言：选择颜色时亮出同色牌',
        !!redAsk && s.log.some((l: any) => l.text.includes('荐言') && l.text.includes('桃')),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('荐言：可以把牌交给自己', xs.hand.some((c: any) => c.id === 'jyb2'), xs.hand.map((c: any) => c.id))
}

    const jx = build(['manchong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 108)
    const jxMan = jx.generals[3]
    jx.deck = Array.from({ length: 6 }, (_, i) =>
        card('jxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    jxMan.hand = [
        card('jx1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jx2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const jxTarget = jx.generals[0]
    jxTarget.hand = [card('jxt1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(jx, HUMAN_PLAYER_ID, { skillId: 'manchong_junxing', targetIndices: [0] } as any)
    handleRespond(jx, HUMAN_PLAYER_ID, { cardIds: ['jx1'] } as any)
    check('峻刑询问目标', !!findPending(jx, 'manchong_junxing_choice'), queue(jx))
    handleRespond(jx, AI_PLAYER_ID, { action: 'flip' } as any)
    check('峻刑翻面并摸等量牌', jxTarget.flipped === true && jxTarget.hand.length === 2,
        { flipped: jxTarget.flipped, hand: jxTarget.hand.length })

    // 御策：受伤后来源选择令其回复体力
    const yc = build(['manchong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 109)
    const ycMan = yc.generals[3]
    ycMan.hand = [card('yc1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    dealDamage(yc, yc.generals[0], ycMan, 1)
    const ycAsk = findPending(yc, 'manchong_yuce')
    check('御策受伤后询问来源', !!ycAsk, queue(yc))
    if (ycAsk) {
        yc.pendingResponseQueue = [ycAsk]
        handleRespond(yc, AI_PLAYER_ID, { action: 'heal' } as any)
        check('御策令满宠回复1点体力', ycMan.hp === ycMan.maxHp, `${ycMan.hp}/${ycMan.maxHp}`)
    }

    // 弼昏：手牌数大于上限时，指定他人的牌被取消并由唯一目标获得
    const bh = build(['zhanghua', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 110)
    const bhZhang = bh.generals[3]
    bhZhang.hp = 3
    bhZhang.handLimitDelta = -2
    bhZhang.hand = [
        card('bh-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('bh2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    bh.generals[0].hand = [card('bh-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseCard(bh, HUMAN_PLAYER_ID, { cardId: 'bh-trick', targetIndices: [0] } as any)
    check('弼昏取消并令唯一目标获得此牌',
        bh.generals[0].hand.some((c: any) => c.id === 'bh-trick'), bh.generals[0].hand.map((c: any) => c.id))

    // 辟田：受伤后手牌上限+1
    const pt = build(['zhenghun', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 111)
    const ptZheng = pt.generals[3]
    dealDamage(pt, pt.generals[0], ptZheng, 1)
    check('辟田受伤后手牌上限+1', ptZheng.pitianBonus === 1, ptZheng.pitianBonus)

    // 移荣：摸至手牌上限，然后手牌上限-1
    const yr = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 112)
    const yrWu = yr.generals[3]
    yr.deck = Array.from({ length: 6 }, (_, i) =>
        card('yrd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    yrWu.hand = [card('yr1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseSkill(yr, HUMAN_PLAYER_ID, { skillId: 'wuxian_zu_yirong' } as any)
    handleRespond(yr, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('移荣摸至上限并令上限-1', yrWu.hand.length === 3 && yrWu.handLimitDelta === -1,
        { hand: yrWu.hand.length, delta: yrWu.handLimitDelta })

    // 泥首：装备区的牌进入弃牌堆后，可当【闪电】置于判定区
    const ns = build(['quhuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 115)
    const nsQu = ns.generals[3]
    nsQu.equip.weapon = card('ns-old', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    nsQu.hand = [card('ns-new', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    handleUseCard(ns, HUMAN_PLAYER_ID, { cardId: 'ns-new', targetIndices: [] } as any)
    const nsAsk = findPending(ns, 'quhuang_nishou')
    check('泥首装备牌进弃牌堆后询问', !!nsAsk, queue(ns))
    if (nsAsk) {
        ns.pendingResponseQueue = [nsAsk]
        handleRespond(ns, HUMAN_PLAYER_ID, { action: 'lightning' } as any)
        check('泥首将弃牌当闪电置于判定区',
            nsQu.judgeZone.length === 1 && nsQu.judgeZone[0].name === TrickCardName.LIGHTNING,
            nsQu.judgeZone.map((c: any) => c.name))
    }

    // 冲阵：以【龙胆】将【闪】当【杀】使用后询问
    const cz = build(['zhaoyun_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 116)
    const czZhao = cz.generals[3]
    const czFoe = cz.generals[2]
    czZhao.hand = [card('cz-dodge', BasicCardName.DODGE, CardSuit.HEART, 7), card('cz-keep', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    czFoe.hand = [card('cz-f1', BasicCardName.PEACH, CardSuit.DIAMOND, 3), card('cz-f2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    cz.deck = Array.from({ length: 6 }, (_, i) => card('czd' + i, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(cz, HUMAN_PLAYER_ID, { cardId: 'cz-dodge', targetIndices: [2] } as any)
    const czAsk = findPending(cz, 'zhaoyun_sp_chongzhen')
    check('冲阵龙胆当杀后询问', !!czAsk, queue(cz))
    if (czAsk) {
        const czFoeBefore = czFoe.hand.length
        cz.pendingResponseQueue = [czAsk]
        handleRespond(cz, HUMAN_PLAYER_ID, { action: 'steal' } as any)
        check('冲阵获得对方一张手牌',
            czZhao.hand.length === 2 && czFoe.hand.length === czFoeBefore - 1,
            { own: czZhao.hand.length, foe: czFoe.hand.length })
    }

    // 苟得：同势力角色本回合执行过项后，回合结束时可执行一个未执行过的项
    const gd = build(['mengda', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 117)
    const gdMeng = gd.generals[3]
    gd.turnSerial = 5
    gd.deck = Array.from({ length: 6 }, (_, i) => card('gdd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    gdMeng.goudeTurn = 5
    gdMeng.goudeMask = 1
    triggerGoude(gd, gd.generals[0])
    const gdAsk = findPending(gd, 'mengda_goude')
    check('苟得同势力执行过项后询问', !!gdAsk && (pendingCtx(gdAsk).options ?? []).length === 3, queue(gd))
    if (gdAsk) {
        gd.pendingResponseQueue = [gdAsk]
        handleRespond(gd, HUMAN_PLAYER_ID, { action: '2' } as any)
        check('苟得弃置一名角色一张手牌',
            gdMeng.goudeMask === 3 && gd.generals.slice(0, 3).some((g: any) => g.hand.length === 0),
            { mask: gdMeng.goudeMask, hands: gd.generals.map((g: any) => g.hand.length) })
    }

    // 慨公：对他人造成伤害后，可展示手牌与牌堆底交换
    const kg = build(['lidian_ji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 118)
    const kgOwner = kg.generals[3]
    kgOwner.hand = [
        card('kg1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('kg2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    kg.deck = Array.from({ length: 6 }, (_, i) => card('kgd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    kg.generals[0].hand = []
    dealDamage(kg, kgOwner, kg.generals[0], 1)
    const kgAsk = findPending(kg, 'lidian_ji_kaigong')
    check('慨公对他人造成伤害后询问', !!kgAsk, queue(kg))
    if (kgAsk) {
        kg.pendingResponseQueue = [kgAsk]
        handleRespond(kg, HUMAN_PLAYER_ID, { action: 'self' } as any)
        const kgPick = findPending(kg, 'lidian_ji_kaigong_pick')
        check('慨公可展示自己的手牌', !!kgPick, queue(kg))
        if (kgPick) {
            kg.pendingResponseQueue = [kgPick]
            handleRespond(kg, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['kg1'] } as any)
            check('慨公展示牌与牌堆底交换',
                !kgOwner.hand.some((c: any) => c.id === 'kg1')
                && kg.deck[kg.deck.length - 1]?.id === 'kg1'
                && kgOwner.kaigongTurn === kg.turnSerial,
                { hand: kgOwner.hand.map((c: any) => c.id), bottom: kg.deck[kg.deck.length - 1]?.id })
        }
    }

    // 带砺：手牌被展示时标记，回合结束时偶数张可翻面摸三张并展示
    const dl = build(['luoxian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 119)
    const dlLuo = dl.generals[3]
    dlLuo.hand = [
        card('dl1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('dl2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dl3', BasicCardName.PEACH, CardSuit.CLUB, 5),
    ]
    dl.deck = Array.from({ length: 6 }, (_, i) => card('dld' + i, BasicCardName.PEACH, CardSuit.DIAMOND, (i % 9) + 1))
    markDaili(dl, dlLuo, [dlLuo.hand[0], dlLuo.hand[1]])
    check('带砺标记展示的手牌', (dlLuo.dailiCardIds ?? []).length === 2, { ids: dlLuo.dailiCardIds })
    triggerDaili(dl, dl.generals[0])
    const dlAsk = findPending(dl, 'luoxian_daili')
    check('带砺偶数张回合结束询问', !!dlAsk, queue(dl))
    if (dlAsk) {
        dl.pendingResponseQueue = [dlAsk]
        handleRespond(dl, HUMAN_PLAYER_ID, { action: 'flip' } as any)
        check('带砺翻面摸三张并展示',
            dlLuo.flipped === true && dlLuo.hand.length === 6 && (dlLuo.dailiCardIds ?? []).length === 5,
            { flipped: dlLuo.flipped, hand: dlLuo.hand.length, ids: dlLuo.dailiCardIds })
    }

    // 带砺：奇数张时不询问
    const dl2 = build(['luoxian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 120)
    const dl2Luo = dl2.generals[3]
    dl2Luo.hand = [
        card('dl2a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('dl2b', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    markDaili(dl2, dl2Luo, [dl2Luo.hand[0]])
    triggerDaili(dl2, dl2.generals[0])
    check('带砺奇数张不询问', !findPending(dl2, 'luoxian_daili'), queue(dl2))

    // 贵相：本回合第 X 个阶段（X=手牌上限）改为出牌阶段
    const gx = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 121)
    const gxWu = gx.generals[3]
    gxWu.hp = 2
    gx.activeGeneralIndex = 3
    gx.turnPhase = TurnPhase.TURN_START
    gx.pendingResponseQueue = []
    runTurnStart(gx)
    // 族吴苋的【穆荫】会在准备阶段最前面询问，先放弃以继续推进阶段
    const gxMuyin = findPending(gx, 'wuxian_zu_muyin_target')
    if (gxMuyin) {
        gx.pendingResponseQueue = [gxMuyin]
        handleRespond(gx, HUMAN_PLAYER_ID, {} as any)
    }
    check('贵相将第2个阶段（判定）改为出牌阶段',
        gxWu.guixiangPhases === 2 && (gx.turnPhase as TurnPhase) === TurnPhase.ACTION,
        { phases: gxWu.guixiangPhases, phase: gx.turnPhase, queue: queue(gx) })

    // 逐日：阶段结束时手牌数变化则拼点
    const zr = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 122)
    const zrJw = zr.generals[3]
    zrJw.hand = [card('zr1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    zr.generals[0].hand = [card('zr-f1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    maybeZhuri(zr, zrJw)
    zrJw.hand.push(card('zr2', BasicCardName.ATTACK, CardSuit.HEART, 13))
    zr.turnPhase = TurnPhase.DRAW
    maybeZhuri(zr, zrJw)
    const zrAsk = findPending(zr, 'jiangwei_mou_zhuri')
    check('逐日手牌数变化后询问拼点', !!zrAsk, queue(zr))
    if (zrAsk) {
        zr.pendingResponseQueue = [zrAsk]
        handleRespond(zr, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const zrPick = findPending(zr, 'pindian_pick')
        check('逐日拼点由发起者自选手牌', !!zrPick && zrPick.targetGeneralIndex === 3, queue(zr))
        if (zrPick) {
            zr.pendingResponseQueue = [zrPick]
            handleRespond(zr, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['zr1'] } as any)
            const zrOppPick = findPending(zr, 'pindian_pick')
            check('拼点由对方自选手牌', !!zrOppPick && zrOppPick.targetGeneralIndex === 0, queue(zr))
            if (zrOppPick) {
                zr.pendingResponseQueue = [zrOppPick]
                handleRespond(zr, AI_PLAYER_ID, { action: 'confirm', cardIds: ['zr-f1'] } as any)
            }
            check('逐日拼点赢后可选用拼点牌', !!findPending(zr, 'jiangwei_mou_zhuri_use'), queue(zr))
        }
    }

    // 逐日：同阶段内摸牌又用牌，手牌数回到原值也算「变化过」
    const zr2 = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 124)
    const zr2Jw = zr2.generals[3]
    zr2Jw.hand = [card('zr2a', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    zr2.generals[0].hand = [card('zr2-f1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    maybeZhuri(zr2, zr2Jw)
    zr2Jw.hand = [card('zr2b', BasicCardName.DODGE, CardSuit.HEART, 6)]
    zr2.turnPhase = TurnPhase.DRAW
    maybeZhuri(zr2, zr2Jw)
    check('逐日：手牌数回到原值但牌换过时仍询问',
        !!findPending(zr2, 'jiangwei_mou_zhuri'), queue(zr2))

    // 逐日：手牌数与原值、牌名都没变时不询问
    const zr3 = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 125)
    const zr3Jw = zr3.generals[3]
    zr3Jw.hand = [card('zr3a', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    maybeZhuri(zr3, zr3Jw)
    zr3.turnPhase = TurnPhase.DRAW
    maybeZhuri(zr3, zr3Jw)
    check('逐日：手牌没有任何变化时不询问',
        !findPending(zr3, 'jiangwei_mou_zhuri'), queue(zr3))

    // 燃己：按本回合用牌阶段数获得【困奋】/【诈降】，然后调整手牌或体力
    const rj = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 126)
    const rjJw = rj.generals[3]
    rjJw.hp = rjJw.maxHp - 1
    rjJw.hand = [card('rj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    rj.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'jiangwei_mou_ranji', skillName: '燃己',
            description: '本回合于1个阶段使用过牌，获得一个技能',
            options: [
                { action: 'kunfen', label: '获得【困奋】' },
                { action: 'zhaoxiang', label: '获得【诈降】' },
            ],
        },
    }]
    handleRespond(rj, HUMAN_PLAYER_ID, { action: 'zhaoxiang' } as any)
    check('燃己获得【诈降】并限定技已用',
        rjJw.acquiredSkills.includes('huanggai_zhaxiang')
        && rjJw.usedLimitedSkills.includes('jiangwei_mou_ranji'),
        { acquired: rjJw.acquiredSkills, limited: rjJw.usedLimitedSkills })
    const rjAdjust = findPending(rj, 'jiangwei_mou_ranji_adjust')
    check('燃己随后询问调整手牌或体力', !!rjAdjust, queue(rj))
    if (rjAdjust) {
        rj.pendingResponseQueue = [rjAdjust]
        handleRespond(rj, HUMAN_PLAYER_ID, { action: 'hp' } as any)
    }
    check('燃己调整体力至上限并禁止回复',
        rjJw.hp === rjJw.maxHp && rjJw.noRecoverUntilKill === true,
        { hp: rjJw.hp, maxHp: rjJw.maxHp, noRecover: rjJw.noRecoverUntilKill })

    // 困奋：结束阶段失去1点体力，摸两张牌
    const kf = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 127)
    const kfJw = kf.generals[3]
    kfJw.hp = kfJw.maxHp - 1
    const kfHpBefore = kfJw.hp
    const kfHandBefore = kfJw.hand.length
    for (let i = 0; i < 4; i++) {
        kf.deck.push(card(`kf-deck-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    }
    kf.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'jiangwei_mou_kunfen', skillName: '困奋',
            description: '失去1点体力，摸两张牌',
            options: [
                { action: 'loseHp', label: '失去1点体力，摸两张牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    }]
    handleRespond(kf, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
    check('困奋失去1点体力并摸两张牌',
        kfJw.hp === kfHpBefore - 1 && kfJw.hand.length === kfHandBefore + 2,
        { hp: kfJw.hp, hand: kfJw.hand.length, queue: queue(kf) })

    // 晖云：一张牌当【火攻】，结算后令目标摸牌
    const hy = build(['huban', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 128)
    const hyHuban = hy.generals[3]
    hy.activeGeneralIndex = 3
    hy.turnPhase = TurnPhase.ACTION
    hyHuban.hand = [card('hy1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    hy.generals[0].hand = [card('hy-t', BasicCardName.DODGE, CardSuit.HEART, 2)]
    for (let i = 0; i < 4; i++) {
        hy.deck.push(card(`hy-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    }
    const hyOut = handleUseSkill(hy, HUMAN_PLAYER_ID, { skillId: 'huban_huiyun', cardIds: ['hy1'], targetIndices: [0] } as any)
    for (let i = 0; i < 4 && hy.negateWindow; i++) negateWindowTimeout(hy)
    const hyShow = hy.pendingResponseQueue.find(p => p.type === ResponseType.FIRE_ATTACK_SHOW)
    check('晖云将手牌当【火攻】使用', !!hyShow, { queue: queue(hy), err: hyOut })
    if (hyShow) {
        hy.pendingResponseQueue = [hyShow]
        handleRespond(hy, AI_PLAYER_ID, { cardId: 'hy-t' } as any)
        const hyAsk = findPending(hy, 'huban_huiyun')
        check('晖云火攻结算后询问选项', !!hyAsk, queue(hy))
        if (hyAsk) {
            const hyFoeBefore = hy.generals[0].hand.length
            hy.pendingResponseQueue = [hyAsk]
            handleRespond(hy, HUMAN_PLAYER_ID, { action: 'draw' } as any)
            check('晖云选项令目标摸一张牌', hy.generals[0].hand.length === hyFoeBefore + 1,
                { hand: hy.generals[0].hand.length })
        }
    }

    // 评荐：随机抽取三个技能并获得其中一个
    const pj = build(['xushao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 129)
    const pjXu = pj.generals[3]
    maybePingjian(pj, pjXu)
    const pjAsk = findPending(pj, 'xushao_pingjian')
    const pjOptions = (pendingCtx(pjAsk).options ?? []) as { action: string }[]
    check('评荐随机抽取三个技能', !!pjAsk && pjOptions.length === 3, pjOptions.map(o => o.action))
    if (pjAsk) {
        pj.pendingResponseQueue = [pjAsk]
        handleRespond(pj, HUMAN_PLAYER_ID, { action: pjOptions[0].action } as any)
    }
    check('评荐获得所选技能',
        pjOptions.length > 0 && pjXu.acquiredSkills.includes(pjOptions[0].action)
        && (pjXu.pingjianGained ?? []).includes(pjOptions[0].action),
        { acquired: pjXu.acquiredSkills, gained: pjXu.pingjianGained })

    // 每轮机制：同一角色第二次行动时轮次+1
    const rd = build(['huatuo', 'sunquan', 'caocao'], ['guojia', 'zhenji', 'zhangfei'], 123)
    const rdStartRound = rd.roundSerial ?? 0
    rd.activeGeneralIndex = 3
    runTurnStart(rd)
    check('首轮不推进轮次', (rd.roundSerial ?? 0) === rdStartRound,
        { serial: rd.roundSerial, seen: rd.roundSeen })
    rd.activeGeneralIndex = 3
    runTurnStart(rd)
    check('同一角色再次行动时轮次+1', (rd.roundSerial ?? 0) === rdStartRound + 1,
        { serial: rd.roundSerial, seen: rd.roundSeen })

    // 泥首：交换选项为每阶段限一次
    const ns2 = build(['quhuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 124)
    const ns2Qu = ns2.generals[3]
    ns2Qu.nishouSwapPhase = currentPhaseKey(ns2)
    ns2Qu.equip.weapon = card('ns2-old', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    ns2Qu.hand = [card('ns2-new', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    handleUseCard(ns2, HUMAN_PLAYER_ID, { cardId: 'ns2-new', targetIndices: [] } as any)
    const ns2Ask = findPending(ns2, 'quhuang_nishou')
    const ns2Options = (pendingCtx(ns2Ask).options ?? []) as { action: string }[]
    check('泥首本阶段已交换过则不再提供交换选项',
        !!ns2Ask && !ns2Options.some(o => o.action === 'swap'),
        ns2Options.map(o => o.action))

    // 苟得：变更势力按魏/蜀/吴/群轮换
    const gd2 = build(['mengda', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 125)
    const gd2Meng = gd2.generals[3]
    gd2.generals[0].kingdomOverride = undefined
    gd2Meng.kingdomOverride = undefined
    gd2.turnSerial = 3
    gd2.turnPhase = TurnPhase.TURN_END
    gd2Meng.goudeTurn = 3
    gd2Meng.goudeMask = 1
    const gd2KingdomBefore = kingdomOf(gd2Meng)
    triggerGoude(gd2, gd2Meng)
    const gd2Ask = findPending(gd2, 'mengda_goude')
    check('苟得询问包含变更势力项',
        !!gd2Ask && (pendingCtx(gd2Ask).options ?? []).some((o: any) => o.action === '8'),
        (pendingCtx(gd2Ask).options ?? []).map((o: any) => o.action))
    if (gd2Ask) {
        gd2.pendingResponseQueue = [gd2Ask]
        handleRespond(gd2, HUMAN_PLAYER_ID, { action: '8' } as any)
    }
    check('变更势力后势力随之改变', kingdomOf(gd2Meng) !== gd2KingdomBefore,
        { before: gd2KingdomBefore, after: kingdomOf(gd2Meng) })
}

console.log('[界刘备仁德 / 司马懿-竞]')
{
    const s = build(['liubei_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 431)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const liu = s.generals[3]
    liu.hp = 2
    liu.hand = [
        card('rd1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('rd2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('rd3', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    const allyA = s.generals[4]
    const allyB = s.generals[5]
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liubei_jie_rende',
        targetIndices: [s.generals.indexOf(allyA)],
        cardIds: ['rd1'],
    } as any)
    check('界刘备首张仁德不触发基本牌', !findPending(s, 'liubei_jie_rende_use'), queue(s))
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liubei_jie_rende',
        targetIndices: [s.generals.indexOf(allyB)],
        cardIds: ['rd2'],
    } as any)
    const rdAsk = findPending(s, 'liubei_jie_rende_use')
    check('界刘备第二张仁德触发基本牌选择', !!rdAsk, queue(s))
    if (rdAsk) {
        s.pendingResponseQueue = [rdAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach' } as any)
    }
    check('界刘备仁德选择桃回复1点体力', liu.hp === 3, { hp: liu.hp })
    const rdDup = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liubei_jie_rende',
        targetIndices: [s.generals.indexOf(allyA)],
        cardIds: ['rd3'],
    } as any)
    check('界刘备同一角色本阶段不能重复获得仁德牌', !!rdDup && 'error' in rdDup, rdDup)

    const s2 = build(['simayi_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 432)
    const sim = s2.generals[3]
    const attacker = s2.generals[0]
    attacker.hand = [card('cq1', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    dealDamage(s2, attacker, sim, 1)
    const cqAsk = findPending(s2, 'simayi_fankui')
    check('藏器在受伤后提供反馈/获得牌询问', !!cqAsk, queue(s2))
    if (cqAsk) {
        s2.pendingResponseQueue = [cqAsk]
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('藏器修改一次矫诏', sim.jiaozhaoUpgrade === 1, { upgrade: sim.jiaozhaoUpgrade })
    check('藏器随后进入获得伤害来源牌的询问',
        s2.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_FANKUI_PICK), queue(s2))
}

console.log('[祖茂 / 蒋琬-竞]')
{
    const s = build(['zumao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 433)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const zumao = s.generals[3]
    zumao.hp = 4
    zumao.hand = [
        card('yb1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yb2', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' }),
        card('yb3', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    ]
    enterDiscardPhaseOrSkip(s, zumao)
    check('引兵在出牌阶段结束时询问', !!findPending(s, 'zumao_yinbing'), queue(s))
    const ybAsk = findPending(s, 'zumao_yinbing')
    if (ybAsk) {
        s.pendingResponseQueue = [ybAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const ybPick = findPending(s, 'zumao_yinbing')
        check('引兵进入非基本牌选择', !!ybPick && ybPick.type === ResponseType.SKILL_PICK_CARD, queue(s))
        const ybIds = pendingCtx(ybPick).candidateCardIds ?? []
        check('引兵候选只含非基本牌', ybIds.length === 2
            && !ybIds.includes('yb1') && ybIds.includes('yb2') && ybIds.includes('yb3'), ybIds)
        if (ybPick) {
            s.pendingResponseQueue = [ybPick]
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yb2', 'yb3'] } as any)
        }
        check('引兵将牌置于武将牌上', (zumao.generalPile?.length ?? 0) === 2,
            zumao.generalPile?.map((c: any) => c.id))
    }

    s.deck = Array.from({ length: 5 }, (_, i) =>
        card('ybd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const ybHand = zumao.hand.length
    dealDamage(s, s.generals[0], zumao, 1, 'yb-slash', { fromSlash: true })
    check('引兵受伤后移去一张并摸一张',
        (zumao.generalPile?.length ?? 0) === 1 && zumao.hand.length === ybHand + 1,
        `${zumao.generalPile?.length}/${ybHand}->${zumao.hand.length}`)

    zumao.generalPile = [card('jd1', TrickCardName.DRAW_TWO, CardSuit.HEART, 8,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    const jdAsk = findPending(s, 'zumao_juedi')
    check('绝地在准备阶段提供两个选项', !!jdAsk
        && (pendingCtx(jdAsk).options as any[]).length === 2, queue(s))
    if (jdAsk) {
        s.pendingResponseQueue = [jdAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    }
    check('绝地移去所有引兵并摸至体力上限',
        (zumao.generalPile?.length ?? 0) === 0 && zumao.hand.length >= zumao.maxHp,
        `${zumao.generalPile?.length}/${zumao.hand.length}/${zumao.maxHp}`)

    // 主动发动引兵后，出牌阶段结束不应因剩余非基本牌再次询问
    const yb2 = build(['zumao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 435)
    yb2.activeGeneralIndex = 3
    yb2.turnPhase = TurnPhase.ACTION
    yb2.pendingResponseQueue = []
    const zumao2 = yb2.generals[3]
    zumao2.hand = [
        card('yb2a', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' }),
        card('yb2b', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('yb2c', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    handleUseSkill(yb2, HUMAN_PLAYER_ID, { skillId: 'zumao_yinbing', cardIds: ['yb2a'] } as any)
    check('主动引兵后阶段结束不再二次询问',
        !findPending(yb2, 'zumao_yinbing') && (zumao2.generalPile?.length ?? 0) === 1,
        queue(yb2))

    const sx = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 434)
    sx.activeGeneralIndex = 3
    sx.turnPhase = TurnPhase.ACTION
    const jiangwan = sx.generals[3]
    jiangwan.hp = 2
    jiangwan.hand = [
        card('sx1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('sx2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    handleEndTurn(sx, HUMAN_PLAYER_ID)
    const sxAsk = findPending(sx, 'jiangwan_jing_shengxi')
    check('生息在受伤角色回合结束时询问', !!sxAsk, queue(sx))
    if (sxAsk) {
        sx.pendingResponseQueue = [sxAsk]
        handleRespond(sx, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const sxPick = findPending(sx, 'jiangwan_jing_shengxi')
        check('生息进入弃牌选择', !!sxPick && sxPick.type === ResponseType.SKILL_PICK_CARD, queue(sx))
        if (sxPick) {
            sx.pendingResponseQueue = [sxPick]
            handleRespond(sx, HUMAN_PLAYER_ID, { cardIds: ['sx1', 'sx2'] } as any)
        }
    }
    check('生息弃两张后回复1点体力', jiangwan.hp === 3, jiangwan.hp)

    const sc = build(['sunquan', 'huatuo', 'jiangwan_jing'], ['caocao', 'guojia', 'zhenji'], 435)
    const scVictim = sc.generals[0]
    scVictim.hand = [card('sc1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    sc.activeGeneralIndex = 3
    sc.turnPhase = TurnPhase.DISCARD
    sc.deck = [card('scd1', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    syncCardState(sc, 3)
    scVictim.hand = []
    syncCardState(sc, 3)
    const scAsk = findPending(sc, 'jiangwan_jing_shoucheng')
    check('守成在出牌阶段外失去最后手牌时询问', !!scAsk, queue(sc))
    if (scAsk) {
        sc.pendingResponseQueue = [scAsk]
        handleRespond(sc, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('守成令失去最后手牌的角色摸一张', scVictim.hand.length === 1,
        scVictim.hand.map((c: any) => c.id))
}

console.log('[武将调整：孙权/周仓/张角/孙乾]')
{
    check('徐晃持基础断粮，界徐晃持界版断粮',
        !!getGeneralById('xuhuang')?.skills.some(s => s.id === 'xuhuang_duanliang')
        && !!getGeneralById('xuhuang_jie')?.skills.some(s => s.id === 'xuhuang_jie_duanliang'),
        getGeneralById('xuhuang')?.skills.map(s => s.id))
    check('已删除界司马懿', !getGeneralById('simayi_jie'))
    check('已删除界孙权（由孙权-竞取代）', !getGeneralById('sunquan_jie'))
    check('新增界张角', !!getGeneralById('zhangjiao_jie'))
    check('乱斗版使用孙权-竞/界张角/界徐晃',
        BRAWL_POOL_IDS.includes('sunquan_jing') && !BRAWL_POOL_IDS.includes('sunquan_jie')
        && BRAWL_POOL_IDS.includes('zhangjiao_jie')
        && BRAWL_POOL_IDS.includes('xuhuang_jie') && !BRAWL_POOL_IDS.includes('xuhuang'))
    check('平衡版/平衡扩展版使用界大乔，乱斗版使用谋大乔',
        BALANCE_POOL_IDS.includes('daqiao_jie') && !BALANCE_POOL_IDS.includes('daqiao')
        && BALANCE_EXT_POOL_IDS.includes('daqiao_jie') && !BALANCE_EXT_POOL_IDS.includes('daqiao')
        && CLASSIC_POOL_IDS.includes('daqiao')
        && BRAWL_POOL_IDS.includes('daqiao_mou') && !BRAWL_POOL_IDS.includes('daqiao_jie'))
    check('乱斗版使用甘宁-竞并新增陆抗',
        BRAWL_POOL_IDS.includes('ganning_jing') && !BRAWL_POOL_IDS.includes('ganning_jie')
        && BRAWL_POOL_IDS.includes('lukang')
        && !!getGeneralById('lukang') && !!getGeneralById('ganning_jing'))
    check('经典/平衡池使用徐晃',
        CLASSIC_POOL_IDS.includes('xuhuang') && BALANCE_POOL_IDS.includes('xuhuang')
        && BALANCE_EXT_POOL_IDS.includes('xuhuang'))
}

{
    const b = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'], 502)
    const sqb = b.generals[3]
    sqb.hand = [
        card('zh3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zh4', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    b.deck = Array.from({ length: 6 }, (_, i) => card('zhb' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(b, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhiheng', cardIds: ['zh3', 'zh4'] } as any)
    check('基础孙权制衡不多摸', sqb.hand.length === 2, sqb.hand.length)
}

{
    // 忠勇：交黑牌不再摸牌，交红牌可令受牌者出杀
    const s = build(['zhoucang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 503)
    const zc = s.generals[3]
    const receiver = s.generals[0]
    zc.hand = []
    receiver.hand = []
    s.discard = [card('zyb', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_zhongyong', skillName: '忠勇',
            attackCardId: 'zyb', dodgeCardIds: [], zhongyongTargetIndex: 0,
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_slash', targetIndex: 0 } as any)
    check('周仓忠勇交黑牌不再摸牌', receiver.hand.length === 1,
        receiver.hand.map((c: any) => c.id))

    const s2 = build(['zhoucang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 504)
    const zc2 = s2.generals[3]
    const receiver2 = s2.generals[0]
    zc2.hand = []
    receiver2.hand = []
    s2.discard = [card('zyr', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_zhongyong', skillName: '忠勇',
            attackCardId: 'zyr', dodgeCardIds: [], zhongyongTargetIndex: 0,
        },
    }]
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'give_slash', targetIndex: 0 } as any)
    check('周仓忠勇交红牌后受牌者可出杀',
        s2.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ZHONGYONG_SLASH),
        queue(s2))
}

{
    // 界周仓忠勇：此【杀】与目标使用的【闪】一并交出；红牌可出杀，黑牌摸一张
    const s = build(['zhoucang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5081)
    const zc = s.generals[3]
    const receiver = s.generals[0]
    zc.hand = []
    receiver.hand = []
    s.deck = [card('zyjd', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.discard = [
        card('zyj1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zyj2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_jie_zhongyong', skillName: '忠勇', zhongyongAll: true,
            attackCardId: 'zyj1', dodgeCardIds: ['zyj2'], zhongyongTargetIndex: 0,
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('界周仓忠勇一次交出杀与闪', receiver.hand.some(c => c.id === 'zyj1')
        && receiver.hand.some(c => c.id === 'zyj2'), receiver.hand.map((c: any) => c.id))
    check('界周仓忠勇红牌可出杀、黑牌摸一张',
        s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ZHONGYONG_SLASH)
        && receiver.hand.some(c => c.id === 'zyjd'), queue(s))
}

{
    // 界张角：出闪 → 雷击判定 → 黑色选择角色
    const s = build(['zhangjiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 505)
    const zj = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 4
    zj.hand = [card('zjd', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jdg', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0,
            requiredDodges: 1,
            dodgesReceived: 0,
            attackCard: card('zja', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'zjd' } as any)
    const ask = findPending(s, 'zhangjiao_jie_leiji')
    check('界张角出闪后询问雷击判定', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    const after = findPending(s, 'zhangjiao_jie_leiji_after')
    check('界张角判定黑色后可选择角色',
        !!after && after.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    if (after) {
        s.pendingResponseQueue = [after]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    }
    check('界张角♠判定造成2点雷电伤害', victim.hp === 2, victim.hp)
}

{
    // 孙乾说盟：赢 → 视为使用无中生有，并可触发谦雅
    const s = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 506)
    const sq = s.generals[3]
    const opp = s.generals[0]
    sq.hand = [
        card('sm1', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('sm2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    opp.hand = [card('sm3', BasicCardName.ATTACK, CardSuit.CLUB, 1)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('smd' + i, BasicCardName.PEACH, CardSuit.DIAMOND, 4))
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const targetAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_SHUOMENG_TARGET)
    check('孙乾出牌阶段结束可发动说盟', !!targetAsk, queue(s))
    if (targetAsk) {
        s.pendingResponseQueue = [targetAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sm1' } as any)
        handleRespond(s, AI_PLAYER_ID, { cardId: 'sm3' } as any)
    }
    const qianya = findPending(s, 'sunqian_qianya')
    check('说盟赢后触发谦雅', !!qianya, queue(s))
    if (qianya) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('说盟赢后视为使用无中生有摸两张', sq.hand.length === 3,
        `hand=${sq.hand.length} ${queue(s)}`)
}

{
    // 界张角鬼道：打出♠2~9替换判定后摸一张
    const s = build(['zhangjiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 507)
    const zj = s.generals[3]
    const oldJudge = card('gjudge', BasicCardName.PEACH, CardSuit.HEART, 3)
    zj.hand = [card('gspade', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.discard = [oldJudge]
    s.deck = [card('gdraw', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.pendingResponseQueue = [{
        type: ResponseType.JUDGE_INTERVENE,
        targetGeneralIndex: 3,
        context: {
            judgeType: 'leiji_jie',
            judgingGeneralIndex: 3,
            judgeCardId: 'gjudge',
            judgeCard: oldJudge,
            judgeName: '雷击',
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'gspade' } as any)
    check('界张角鬼道以♠2~9替换判定后摸一张', zj.hand.length === 1,
        zj.hand.map((c: any) => c.id))
}

{
    // 尚义（蒋钦）：弃一张牌，令目标观看你的手牌，然后你观看其手牌并获得其中一张
    const s = build(['jiangqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 508)
    const jq = s.generals[3]
    const opp = s.generals[0]
    jq.hand = [
        card('sy1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sy2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    opp.hand = [card('sy3', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const syRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangqin_shangyi', targetIndices: [0], cardIds: ['sy2'],
    } as any)
    check('尚义弃置一张牌后询问选牌', !(syRes && 'error' in syRes) && jq.hand.length === 1, syRes)
    const syPick = findPending(s, 'jiangqin_shangyi')
    check('尚义进入观看手牌选牌', !!syPick, queue(s))
    if (syPick) {
        s.pendingResponseQueue = [syPick]
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sy3' } as any)
    }
    check('尚义获得目标一张手牌', jq.hand.length === 2 && opp.hand.length === 0,
        `jq=${jq.hand.length} opp=${opp.hand.length}`)
}

{
    // 俭衣（蒋钦）：其他角色回合结束时，获得本回合因弃置置入的防具牌
    const s = build(['jiangqin', 'caocao', 'guojia'], ['sunquan', 'huatuo', 'zhenji'], 509)
    const jq = s.generals[3]
    s.turnSerial = 21
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.TURN_END
    const armor = card('jy1', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR, discardTurn: 21 })
    const usedArmor = card('jy2', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR, discardTurn: 20 })
    s.discard = [armor, usedArmor]
    finishTurn(s)
    const jyPick = findPending(s, 'jiangqin_jianyi')
    check('俭衣只认本回合弃置的防具牌', !!jyPick
        && (pendingCtx(jyPick).jianyiCardIds ?? []).length === 1, queue(s))
    if (jyPick) {
        s.pendingResponseQueue = [jyPick]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'take:jy1' } as any)
    }
    check('俭衣获得该防具牌', jq.hand.some(c => c.id === 'jy1')
        && !s.discard.some(c => c.id === 'jy1'), jq.hand.map(c => c.id))
}

console.log('[酒：每回合限一次]')
{
    const s = build(['huanggai_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 511)
    const hg = s.generals[3]
    hg.hand = [
        card('w1', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('w2', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'w1', targetIndices: [] } as any)
    check('第一口酒可以喝', !(first && 'error' in first), first)
    // 酒杀结算会把 wineDrunk 清掉，这里按“刚喝完酒杀”的状态模拟
    hg.wineDrunk = false
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'w2', targetIndices: [] } as any)
    check('酒杀后同一回合不能再喝', !!second && 'error' in second, second)
    check('第二张酒没有离手', hg.hand.some(c => c.id === 'w2'), hg.hand.map(c => c.id))
}

console.log('[武烈：只标记己方并列出名字]')
{
    const s = build(['sunjian_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 512)
    const sj = s.generals[3]
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'sunjian_wulie', skillName: '武烈', targetSelectOnActivate: true, maxTargets: 3 },
    } as any]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [] } as any)
    const marked = s.generals.filter(g => (g.lieMarks ?? 0) > 0)
    check('武烈自动选中己方角色', marked.length > 0 && marked.every(g => g.faction === sj.faction),
        marked.map(g => `${g.generalId}:${g.faction}`))
    const wlLog = s.log.map(l => l.text).find(text => text.includes('【武烈】')) ?? ''
    check('武烈日志列出获得“烈”的角色',
        marked.length > 0 && marked.every(g => wlLog.includes(getGeneralById(g.generalId)!.name)), wlLog)
}

console.log('[界虞翻：纵玄每回合一次]')
{
    const s = build(['yufan_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 513)
    const yf = s.generals[3]
    s.turnSerial = 7
    const c1 = card('zx1', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    const c2 = card('zx2', BasicCardName.DODGE, CardSuit.HEART, 4)
    s.discard = [c1, c2]
    maybeZongxuan(s, yf, [c1])
    check('纵玄：本回合第一次弃置询问', !!findPending(s, 'yufan_jie_zongxuan'), queue(s))
    s.pendingResponseQueue = []
    maybeZongxuan(s, yf, [c2])
    check('纵玄：同一回合第二次弃置不再询问', !findPending(s, 'yufan_jie_zongxuan'), queue(s))
    s.turnSerial = 8
    maybeZongxuan(s, yf, [c2])
    check('纵玄：下一回合重新可以询问', !!findPending(s, 'yufan_jie_zongxuan'), queue(s))
    s.pendingResponseQueue = []
    maybeZongxuan(s, s.generals[0], [c1])
    check('纵玄：距离之外的角色弃置不询问', !findPending(s, 'yufan_jie_zongxuan'), queue(s))
}

console.log('[开局日志带复盘 ID]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 514)
    s.log = [{ timestamp: 0, text: '随机种子 809170953（出现异常时可用此种子复现本局）' } as any]
    beginMatchLog(s, 809170953, 'classic', {})
    check('开局日志补上本局 ID', s.log[0].matchId === s.matchId && !!s.matchId,
        `${s.log[0].matchId}/${s.matchId}`)
}

console.log('[突袭日志：只在我方看得到时写出牌面]')
{
    const s = build(['huatuo', 'sunquan', 'caocao'], ['zhangliao', 'guojia', 'zhenji'], 515)
    s.generals[0].hand = [card('tx0', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.generals[3].hand = [card('txa', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', targetIndices: [3] } as any)
    const ownLog = s.log.map(l => l.text).join('\n')
    check('突袭拿我方手牌时日志写出牌面', ownLog.includes('♥3【桃】'), ownLog)

    const h = build(['huatuo', 'sunquan', 'caocao'], ['zhangliao', 'guojia', 'zhenji'], 516)
    h.generals[0].hand = [card('tx1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    h.generals[2].hand = [card('txb', BasicCardName.PEACH, CardSuit.HEART, 5)]
    h.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    handleRespond(h, AI_PLAYER_ID, { action: 'confirm', targetIndices: [2] } as any)
    const foeLog = h.log.map(l => l.text).join('\n')
    check('突袭拿敌方手牌时不写牌面',
        foeLog.includes('的一张手牌') && !foeLog.includes('♥5【桃】'), foeLog)
}

console.log('[龙胆：日志说明转化]')
{
    const s = build(['zhaoyun_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 517)
    s.generals[3].hand = [card('ld1', BasicCardName.DODGE, CardSuit.DIAMOND, 11)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld1', targetIndices: [4] } as any)
    const text = s.log.map(l => l.text).join('\n')
    check('龙胆当杀时日志写明转化',
        !(res && 'error' in res) && text.includes('发动【龙胆】') && text.includes('当【杀】使用'),
        text || JSON.stringify(res))
}

console.log('[密诏：拼点赢后视为使用杀]')
{
    const s = build(['liuxie', 'lvbu', 'sunquan'], ['zhaoyun_jing', 'guojia', 'zhenji'], 518)
    s.generals[3].hand = [card('mz1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.generals[4].hand = [card('mz2', BasicCardName.ATTACK, CardSuit.HEART, 12)]
    s.generals[0].hand = [card('mz3', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuxie_mizhao', targetIndices: [4, 0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mz2'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['mz3'] } as any)
    const text = s.log.map(l => l.text).join('\n')
    check('密诏拼点赢视为出杀',
        text.includes('【密诏】拼点赢') && queue(s).some((q: string) => q.startsWith('dodge/')),
        text + ' || ' + queue(s))
}

console.log('[天命：先于出闪询问]')
{
    const s = build(['lvbu_jing', 'liuxie', 'sunquan'], ['zhaoyun_jing', 'guojia', 'zhenji'], 519)
    s.generals[3].hand = [card('tm1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[4].hand = [
        card('tm2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('tm3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'tm1', targetIndices: [4] } as any)
    check('天命询问排在出闪之前',
        queue(s)[0] === 'skill_activate_confirm/liuxie_tianming', queue(s))
}

console.log('[行动单元：缺人时自动改选]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 520)
    // 暖方边锋全灭只剩主帅：客户端只会发 FLANKS，引擎应改选主帅而不是拒绝
    s.generals[3].alive = false
    s.generals[5].alive = false
    s.roundState = { roundNumber: 2, firstMover: Faction.COOL, currentActionStep: 2 }
    s.activePlayerFaction = Faction.WARM
    s.activeGeneralIndex = -1
    const res = chooseActionUnit(s, HUMAN_PLAYER_ID, ActionUnitType.FLANKS)
    check('边锋全灭时改选主帅而不是报错',
        !(res && 'error' in res) && s.roundState.secondMoverChoice === ActionUnitType.COMMANDER,
        `${JSON.stringify(res)}/${s.roundState.secondMoverChoice}`)
}

console.log('[开局技能规则：限五次]')
{
    // 黄盖【苦肉】没有每回合一次的声明，正好用来验证“同一技能至多五次”
    const limited = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 521)
    limited.skillLimitRule = 'limited'
    const kurou = limited.generals[3]
    kurou.hp = 8
    kurou.maxHp = 8
    limited.deck = Array.from({ length: 20 }, (_, i) =>
        card('kr' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    let allowed = 0
    for (let i = 0; i < 6; i++) {
        const res = handleUseSkill(limited, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou' } as any)
        if (!(res && 'error' in res)) allowed++
    }
    check('限五次：同一技能每回合只放行五次', allowed === 5, allowed)

    const free = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 522)
    free.skillLimitRule = 'unlimited'
    const freeKurou = free.generals[3]
    freeKurou.hp = 8
    freeKurou.maxHp = 8
    free.deck = Array.from({ length: 20 }, (_, i) =>
        card('kf' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    let freeAllowed = 0
    for (let i = 0; i < 6; i++) {
        const res = handleUseSkill(free, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou' } as any)
        if (!(res && 'error' in res)) freeAllowed++
    }
    check('无限制：同一技能可以连续发动', freeAllowed === 6, freeAllowed)

    const legacy = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 523)
    legacy.skillLimitRule = undefined
    check('未设置规则的老存档按无限制处理', !skillUseBlocked(legacy, legacy.generals[3], 'huanggai_kurou'))
}

console.log('[武器牌加强]')
{
    // 青釭剑：目标需连续两张闪
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 524)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('qg-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    atk.hand = [card('qg-slash', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s.pendingResponseQueue = []
    const qgRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qg-slash', targetIndices: [2] } as any)
    const qgDodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('加强青釭：需连续两张闪',
        !(qgRes && 'error' in qgRes) && pendingCtx(qgDodge).requiredDodges === 2,
        `${JSON.stringify(qgRes)} ${queue(s)}`)
}

{
    // 连弩：加强版出牌阶段只能额外使用三张杀
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 525)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('cb-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    atk.hand = [
        card('cb-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cb-s2', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    s.attackUsedThisTurn = 3
    s.pendingResponseQueue = []
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cb-s1', targetIndices: [2] } as any)
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cb-s2', targetIndices: [2] } as any)
    check('加强连弩：第 5 张杀被拒',
        !(first && 'error' in first) && !!(second && 'error' in second),
        `${JSON.stringify(first)} / ${JSON.stringify(second)}`)
}

{
    // 雌雄双股剑：加强版不再限制异性
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 526)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('ds-eq2', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2)
    atk.hand = [card('ds-slash', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ds-slash', targetIndices: [2] } as any)
    check('加强雌雄：同性目标也能触发',
        !(res && 'error' in res)
        && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'equip_double_swords'),
        `${JSON.stringify(res)} ${queue(s)}`)
}

{
    // 方天画戟：加强版在敌众我寡时可额外指定两个目标
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 527)
    s.weaponEnhance = true
    s.generals[4].alive = false
    s.generals[5].alive = false
    const atk = s.generals[3]
    atk.equip.weapon = card('ft-eq', EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12, CardCategory.EQUIPMENT, { attackRange: 3 })
    atk.hand = [
        card('ft-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ft-s2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ft-s1', targetIndices: [0, 1, 2] } as any)
    check('加强方天：敌众我寡时可指定三个目标',
        !(res && 'error' in res), `${JSON.stringify(res)} ${queue(s)}`)
}

console.log('[谯周 / 刘焉 / 界吕布]')
{
    // 知命：准备阶段摸一张并询问置顶
    const s = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 601)
    const qz = s.generals[3]
    qz.hand = []
    s.deck = [
        card('zm0', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zm1', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    s.pendingResponseQueue = []
    runTurnStart(s)
    check('知命：准备阶段摸一张并询问置顶',
        qz.hand.length === 1 && queue(s).includes('skill_pick_card/qiaozhou_zhiming_top'), queue(s))

    // 置顶：用一张手牌换到牌堆顶（插入占位响应避免继续推进回合）
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'dummy' },
    } as any)
    const placedId = qz.hand[0].id
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: placedId } as any)
    check('知命：可将一张手牌置于牌堆顶', s.deck[0]?.id === placedId, s.deck[0]?.id)
}

{
    // 星卜：结束阶段亮出三张；2 张红牌 → 杀次数-1、跳过弃牌阶段
    const s = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 602)
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    s.deck = [
        card('xb_r1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('xb_r2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('xb_b1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('xb_b2', BasicCardName.PEACH, CardSuit.CLUB, 10),
    ]
    finishTurn(s)
    check('星卜：结束阶段询问', queue(s).includes('skill_activate_confirm/qiaozhou_xingbu'), queue(s))
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'dummy' },
    } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('星卜：亮出三张后进入选目标',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(s.pendingResponseQueue[0]).skillId === 'qiaozhou_xingbu_target',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('星卜：红色牌为2时设置下回合效果', s.generals[4].xingbuMode === 'two',
        s.generals[4].xingbuMode)
}

{
    // 星卜效果在目标下个回合开始时生效
    const s = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 603)
    const target = s.generals[4]
    target.xingbuMode = 'two'
    s.activeGeneralIndex = 4
    s.activePlayerFaction = target.faction
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('xbd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    check('星卜：目标回合开始时杀次数-1并跳过弃牌',
        target.xingbuMode === undefined && target.slashLimitDelta === -1 && target.skipDiscardPhase === true,
        `mode=${target.xingbuMode} delta=${target.slashLimitDelta} skip=${target.skipDiscardPhase}`)
}

{
    // 图射：使用非装备牌指定目标后，若没有基本牌则摸目标数张
    const s = build(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 604)
    const ly = s.generals[3]
    ly.hp = 2
    ly.hand = [card('ts_peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('ts_draw', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ts_peach', targetIndices: [3] } as any)
    check('图射：使用非装备牌后询问',
        !(res && 'error' in res) && queue(s).some((q: string) => q.startsWith('skill_activate_confirm/liuyan_tushe')),
        `${JSON.stringify(res)} ${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('图射：摸目标数张牌', ly.hand.length === 1, ly.hand.map(c => c.id))
}

{
    // 立牧：将一张牌当乐不思蜀置于自己判定区并回复1点体力
    const s = build(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 605)
    const ly = s.generals[3]
    ly.hp = 2
    ly.hand = [card('lm_junk', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuyan_limu', cardIds: ['lm_junk'] } as any)
    check('立牧：放置乐不思蜀并回复1点体力',
        !(res && 'error' in res)
        && ly.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)
        && ly.hp === 3,
        `${JSON.stringify(res)} hp=${ly.hp} judge=${ly.judgeZone.map(c => c.name)}`)
}

{
    // 立牧②：判定区有牌时，对攻击范围内的其他角色用牌无次数与距离限制
    const s = build(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 606)
    const ly = s.generals[3]
    s.attackUsedThisTurn = 1
    ly.hand = [card('lm_s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lm_s1', targetIndices: [2] } as any)
    check('立牧②：判定区无牌时仍受杀次数限制', !!(blocked && 'error' in blocked),
        JSON.stringify(blocked))

    ly.judgeZone = [{
        id: 'lm_le', name: TrickCardName.OVERINDULGENCE, suit: CardSuit.SPADE,
        value: 1, category: CardCategory.TRICK,
    } as any]
    ly.hand = [card('lm_s2', BasicCardName.ATTACK, CardSuit.HEART, 8)]
    const allowed = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lm_s2', targetIndices: [2] } as any)
    check('立牧②：判定区有牌时无距离与次数限制', !(allowed && 'error' in allowed),
        JSON.stringify(allowed))
}

{
    // 无双：界吕布使用杀需目标出两张闪
    const s = build(['lvbu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 607)
    const lj = s.generals[3]
    lj.hand = [card('lj_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lj_slash', targetIndices: [2] } as any)
    const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('界吕布：无双需两张闪',
        !(res && 'error' in res) && pendingCtx(dodge).requiredDodges === 2,
        `${JSON.stringify(res)} ${queue(s)}`)
}

{
    // 利驭：获得非装备牌 → 目标摸一张
    const s = build(['lvbu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 608)
    const lj = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 3
    victim.hand = [card('ly_hand', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)]
    s.pendingResponseQueue = []
    s.deck = [card('ly_draw', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    dealDamage(s, lj, victim, 1, undefined, { fromSlash: true })
    check('利驭：使用杀造成伤害后询问', queue(s).includes('skill_activate_confirm/lvbu_jie_liyu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('利驭：确认后进入选牌', s.pendingResponseQueue[0]?.type === ResponseType.SKILL_FANKUI_PICK,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ly_hand' } as any)
    check('利驭：获得非装备牌后目标摸一张',
        lj.hand.some(c => c.id === 'ly_hand') && victim.hand.length === 1,
        `lj=${lj.hand.map(c => c.id)} victim=${victim.hand.map(c => c.id)}`)
}

{
    // 利驭：获得装备牌 → 视为对另一名其他角色使用决斗
    const s = build(['lvbu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 609)
    const lj = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 3
    victim.hand = []
    victim.equip.weapon = card('ly_eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.pendingResponseQueue = []
    dealDamage(s, lj, victim, 1, undefined, { fromSlash: true })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ly_eq' } as any)
    const duelPick = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'lvbu_jie_liyu_duel')
    check('利驭：获得装备牌后进入决斗目标选择', !!duelPick, queue(s))
}

console.log('[竞版调整：战神/恪守/孙权-竞]')
{
    // 战神：准备阶段选择一项未获得的效果
    const s = build(['sunquan', 'huatuo', 'lvbu_jing'], ['caocao', 'zhenji', 'guojia'], 700)
    const lv = s.generals[5]
    s.activeGeneralIndex = 5
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    const zsAsk = findPending(s, 'lvbu_jing_zhanshen')
    check('战神准备阶段提供效果选项', !!zsAsk
        && ((pendingCtx(zsAsk).options as any[])?.length ?? 0) >= 3, queue(s))
    if (zsAsk) {
        s.pendingResponseQueue = [zsAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: '2' } as any)
    }
    check('战神记录已获得效果', (lv.zhanshenEffects ?? []).includes(2), lv.zhanshenEffects)
}

{
    // 恪守：受伤时弃两张同色手牌令伤害-1，红色判定摸一张
    const s = build(['huatuo', 'guojia', 'lukang'], ['caocao', 'zhenji', 'sunquan'], 701)
    const lukang = s.generals[5]
    lukang.hp = 4
    lukang.hand = [
        card('ks1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('ks2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.deck = [
        card('ks_judge', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ks_draw', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    const before = lukang.hp
    dealDamage(s, s.generals[0], lukang, 1, undefined, { fromSlash: true })
    const ksAsk = findPending(s, 'lukang_keshou')
    check('恪守受伤时提供发动窗口', !!ksAsk, queue(s))
    if (ksAsk) {
        s.pendingResponseQueue = [ksAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ks1', 'ks2'] } as any)
    }
    check('恪守弃两张同色手牌令伤害-1', lukang.hp === before,
        `${before}->${lukang.hp} ${queue(s)}`)
    check('恪守红色判定摸一张', lukang.hand.length === 1,
        lukang.hand.map(c => c.id))
}

{
    // 孙权-竞制衡：己方阵亡且弃尽手牌时额外摸阵亡数张
    const s = build(['sunquan_jing', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'], 702)
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    sq.hand = [
        card('zhj1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zhj2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[4].alive = false
    s.generals[5].alive = false
    s.deck = Array.from({ length: 8 }, (_, i) => card('zhjd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'sunquan_jing_zhiheng', cardIds: ['zhj1', 'zhj2'],
    } as any)
    check('孙权-竞制衡按阵亡数额外摸牌', sq.hand.length === 4,
        `hand=${sq.hand.length} ${queue(s)}`)
}

console.log('[界荀彧 / 吴景]')
{
    // 节命：受伤后必须先选一项
    const s = build(['xunyu'], ['caocao'])
    const jm = s.generals[1]
    s.turnSerial = 1
    jm.hand = [card('jm1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(s, s.generals[0], jm, 1)
    const jmPrompt: any = findPending(s, 'xunyu_jieming')
    check('节命：受伤后提供两个选项', jmPrompt?.context?.options?.length === 2, queue(s))

    s.deck = [
        card('jmd1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('jmd2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'mode2' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'target', targetIndex: 1 } as any)
    check('节命②：目标摸两张', jm.hand.length === 3, jm.hand.map(c => c.id))

    const s2 = build(['xunyu'], ['caocao'])
    const jm2 = s2.generals[1]
    s2.turnSerial = 1
    jm2.hand = Array.from({ length: 5 }, (_, i) => card('jmh' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    s2.deck = Array.from({ length: 4 }, (_, i) => card('jmb' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    dealDamage(s2, s2.generals[0], jm2, 1)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'mode1' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'target', targetIndex: 1 } as any)
    const jmDiscard: any = findPending(s2, 'xunyu_jieming')
    check('节命①：摸X张后弃至体力上限', jmDiscard?.type === ResponseType.SKILL_PICK_CARD
        && jmDiscard.context.count === 5, queue(s2))
}

{
    // 流兵①：出牌阶段第一张非虚拟杀花色视为♦
    const s = build(['wujing'], ['caocao'])
    const wj = s.generals[1]
    s.turnSerial = 1
    const slash = card('lj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    wj.hand = [slash]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lj1', targetIndices: [0] } as any)
    check('流兵①：第一张杀花色视为♦', (slash as any).suitOverride === CardSuit.DIAMOND, slash)
    check('流兵①：正常进入杀结算', queue(s).some((q: string) => q.startsWith('dodge/')), queue(s))
}

{
    // 流兵②：其他角色黑色杀被闪避后获得之
    const s = build(['wujing'], ['caocao'])
    const cc = s.generals[0]
    const wj = s.generals[1]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    cc.hand = [card('lj2', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    wj.hand = [card('lj3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'lj2', targetIndices: [1] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'lj3' } as any)
    check('流兵②：获得未造成伤害的黑色杀', wj.hand.some(c => c.id === 'lj2'), wj.hand.map(c => c.id))
    check('流兵②：此牌离开弃牌堆', !s.discard.some(c => c.id === 'lj2'))
}

{
    // 合击：红色杀结算结束后，可对原目标再使用一张杀
    const s = build(['wujing'], ['caocao', 'zhangfei'])
    const cc = s.generals[0]
    const zf = s.generals[1]
    const wj = s.generals[2]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    cc.hand = [card('hj1', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    wj.hand = [card('hj2', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'hj1', targetIndices: [1] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('合击：红色杀结算结束后询问', !!findPending(s, 'wujing_heji'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const hjPick: any = findPending(s, 'wujing_heji')
    check('合击：确认后进入选牌', hjPick?.type === ResponseType.SKILL_PICK_CARD, queue(s))
    const zfHpBefore = zf.hp
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hj2'] } as any)
    check('合击：对原目标使用一张【杀】', s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE
        && p.targetGeneralIndex === 1), queue(s))
    check('合击：目标尚未再次结算伤害', zf.hp === zfHpBefore, zf.hp)
}

console.log('[神甘宁开局体力]')
{
    // 魄袭：6 体力上限，起始体力 3
    const s = createLocalMatch(Faction.WARM, 7031)
    s.phase = GamePhase.DEPLOY
    s.deployState = { warmDeployed: false, coolDeployed: false }
    const pick = s.pickState!
    pick.warmPicked = ['huatuo', 'ganning_shen', 'sunquan'].map((id) => getGeneralById(id)!)
    pick.coolPicked = ['guojia', 'zhenji', 'xiahoudun'].map((id) => getGeneralById(id)!)
    pick.pickStep = 6
    localDeployGenerals(s, Faction.WARM, 'huatuo', 'ganning_shen', 'sunquan')
    localDeployGenerals(s, Faction.COOL, 'guojia', 'zhenji', 'xiahoudun')
    const gan = s.generals.find((g) => g.generalId === 'ganning_shen')!
    check('神甘宁开局 3/6（6 上限失去 3 点体力）', gan.hp === 3 && gan.maxHp === 6, `${gan.hp}/${gan.maxHp}`)
}

console.log('[文鸯]')
{
    // 却敌：获得目标一张手牌
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 81)
    const wy = s.generals[3]
    const cc = s.generals[2]
    s.turnSerial = 1
    wy.hand = [
        card('wd1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('wd2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cc.hand = [
        card('wc1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('wc2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wd1', targetIndices: [2] } as any)
    check('却敌：使用【杀】后询问', !!findPending(s, 'wenyang_quedi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    check('却敌：获得目标一张手牌', wy.hand.some(c => c.id === 'wc1' || c.id === 'wc2'),
        wy.hand.map(c => c.id))
    check('却敌：本回合次数已用', wy.quediCount === 1, wy.quediCount)
}

{
    // 却敌：弃基本牌令伤害+1
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 82)
    const wy = s.generals[3]
    const cc = s.generals[2]
    s.turnSerial = 1
    wy.hand = [
        card('we1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('we2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cc.hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'we1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'bonus' } as any)
    const pick = findPending(s, 'wenyang_quedi_discard')
    check('却敌：进入弃基本牌选择', !!pick && pick.type === ResponseType.SKILL_PICK_CARD, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['we2'] } as any)
    check('却敌：已挂上伤害加成', wy.quediBonusCardId === 'we1', wy.quediBonusCardId)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('却敌：此【杀】伤害+1', cc.hp === cc.maxHp - 2, `${cc.hp}/${cc.maxHp}`)
    check('却敌：伤害加成用完即清', wy.quediBonusCardId === undefined, wy.quediBonusCardId)
}

{
    // 却敌：两项都选，减1点体力上限
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 83)
    const wy = s.generals[3]
    const cc = s.generals[2]
    s.turnSerial = 1
    const maxHpBefore = wy.maxHp
    wy.hand = [
        card('wf1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('wf2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cc.hand = [card('wc3', BasicCardName.PEACH, CardSuit.DIAMOND, 4)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wf1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wf2'] } as any)
    check('却敌：两项都选后减1点体力上限', wy.maxHp === maxHpBefore - 1, wy.maxHp)
    check('却敌：两项都选也获得手牌', wy.hand.some(c => c.id === 'wc3'), wy.hand.map(c => c.id))
}

{
    // 仇决：杀死角色后加体力上限、摸两张、却敌上限+1
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 84)
    const wy = s.generals[3]
    const cc = s.generals[0]
    cc.seatRole = SeatRole.COMMANDER
    s.turnSerial = 5
    cc.hp = 1
    wy.maxHp = 4
    wy.quediTurn = 5
    wy.quediCount = 0
    wy.quediExtra = 0
    const handBefore = wy.hand.length
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('qd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(s, wy, cc, 1)
    for (let i = 0; i < 12 && s.pendingResponseQueue.length > 0; i++) {
        const head = s.pendingResponseQueue[0]
        handleRespond(s, s.generals[head.targetGeneralIndex].playerId, { action: 'skip_all' } as any)
    }
    check('仇决：目标阵亡', !cc.alive)
    check('仇决：加1点体力上限', wy.maxHp === 5, wy.maxHp)
    check('仇决：摸两张牌', wy.hand.length === handBefore + 2, wy.hand.length)
    check('仇决：本回合却敌次数上限+1', (wy.quediExtra ?? 0) === 1, wy.quediExtra)
}

{
    // 椎锋：失去1点体力视为使用【决斗】；因掉血时防止并失效
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['zhangfei', 'guojia', 'zhenji'], 85)
    const wy = s.generals[3]
    const zf = s.generals[2]
    s.turnSerial = 1
    wy.hp = 4
    wy.hand = []
    zf.hand = [card('zf1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wenyang_zhuifeng', targetIndices: [2] } as any)
    check('椎锋：失去1点体力', wy.hp === 3, wy.hp)
    check('椎锋：视为使用【决斗】（无懈窗口）', !!s.negateWindow, queue(s))
    negateWindowTimeout(s)
    check('椎锋：决斗进入响应', s.pendingResponseQueue.some(p => p.type === ResponseType.ATTACK_DUEL),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zf1' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('椎锋：防止决斗反伤', wy.hp === 3, wy.hp)
    check('椎锋：本阶段失效', wy.zhuifengDisabledTurn === 1, wy.zhuifengDisabledTurn)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wenyang_zhuifeng', targetIndices: [2] } as any)
    check('椎锋：失效后再用被拒', !!again && 'error' in again, again)
}

console.log('[新增武将：田畴 / 高览 / 崔琰 / 张翼]')

{
    // 善刀（田畴）：取被选角色的各一张牌置顶 → 对这些角色五谷丰登 → 对其余角色万箭齐发
    const s = build(['tianchou', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 910)
    s.turnSerial = 1
    const tc = s.generals[3]
    const xy = s.generals[0]
    const gy = s.generals[1]
    const mc = s.generals[2]
    tc.hand = [card('tc1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    xy.hand = [card('xy1', BasicCardName.DODGE, CardSuit.HEART, 2), card('xy2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    gy.hand = [card('gy1', BasicCardName.WINE, CardSuit.DIAMOND, 9)]
    mc.hand = [card('mc1', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('sd' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const before = tableCardCount(s)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [0] } as any)
    check('善刀：可以发动', !(res && 'error' in res), res)
    check('善刀：本阶段已使用过', tc.shandaoUsedPhase === true, tc.shandaoUsedPhase)
    check('善刀：先逐目标选牌（手牌或装备区）',
        !!findPending(s, 'tianchou_shandao_pick'), queue(s))
    const sdOpts = (pendingCtx(findPending(s, 'tianchou_shandao_pick')).options ?? []) as { action: string }[]
    check('善刀：目标没有装备时只能取手牌', sdOpts.length === 1 && sdOpts[0].action === 'hand',
        sdOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('善刀：被选角色少了一张牌', xy.hand.length === 1, xy.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [1] } as any)
    check('善刀：本阶段再发动被拒', !!(again && 'error' in again), again)
    check('善刀：先结算五谷丰登',
        s.pendingResponseQueue[0]?.type === ResponseType.HARVEST_PICK
        && s.pendingResponseQueue[0].targetGeneralIndex === 0, queue(s))
    const arrows = s.pendingResponseQueue
        .filter(p => p.type === ResponseType.AOE_DODGE)
        .map(p => p.targetGeneralIndex)
        .sort()
    check('善刀：万箭齐发目标为除被选角色外的其他存活角色（不含田畴）',
        JSON.stringify(arrows) === JSON.stringify([1, 2, 4, 5]), arrows)
    check('善刀：牌数守恒', tableCardCount(s) === before, `${before} -> ${tableCardCount(s)}`)
    const harvestId = s.harvestPool?.[0]?.id
    handleRespond(s, AI_PLAYER_ID, { cardId: harvestId } as any)
    check('善刀：五谷丰登的牌进入目标手牌',
        !!harvestId && xy.hand.some(c => c.id === harvestId), xy.hand.map(c => c.id))
    let guard = 0
    while (s.pendingResponseQueue.length > 0 && guard++ < 12) {
        const head = s.pendingResponseQueue[0]
        const who = s.generals[head.targetGeneralIndex]
        handleRespond(s, who.playerId, { action: 'decline' } as any)
    }
    check('善刀：万箭齐发造成伤害', gy.hp === gy.maxHp - 1, `${gy.hp}/${gy.maxHp}`)
    check('善刀：两次结算后牌数仍守恒', tableCardCount(s) === before, `${before} -> ${tableCardCount(s)}`)
}

{
    // 善刀：判定区的牌不属于角色，不能作为目标；装备区的牌可以明确挑选
    const s = build(['tianchou', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 940)
    s.turnSerial = 1
    const tc = s.generals[3]
    const xy = s.generals[0]
    const mc = s.generals[2]
    tc.hand = [card('sdc1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    xy.hand = []
    xy.judgeZone = [card('sd_judge', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    mc.hand = []
    mc.equip.weapon = card('sd_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    s.deck = Array.from({ length: 12 }, (_, i) => card('sd2_' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const bad = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [0] } as any)
    check('善刀：只有判定区有牌的角色不能作为目标', !!(bad && 'error' in bad), bad)
    const ok = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [2] } as any)
    check('善刀：装备区有牌的角色可以作为目标', !(ok && 'error' in ok), ok)
    const pickPend = findPending(s, 'tianchou_shandao_pick')
    const pickOpts = (pendingCtx(pickPend).options ?? []) as { action: string }[]
    check('善刀：可以选择装备区的具体牌',
        pickOpts.some(o => o.action === 'equip:sd_bow'), pickOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'equip:sd_bow' } as any)
    check('善刀：选定的装备牌被取走并翻入五谷丰登',
        !mc.equip.weapon && (s.harvestPool ?? []).some(c => c.id === 'sd_bow'),
        (s.harvestPool ?? []).map(c => c.id))
}

{
    // 峻攻（高览）：X = 本阶段发动次数 + 1；造成伤害后本回合失效
    const s = build(['huatuo', 'sunquan', 'machao'], ['gaolan', 'xiahouyuan', 'guanyu'], 911)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    const gl = s.generals[0]
    gl.hp = 4
    gl.hand = [card('jg1', BasicCardName.DODGE, CardSuit.HEART, 2), card('jg2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const r1 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    check('峻攻：可以发动', !(r1 && 'error' in r1), r1)
    const costPend = findPending(s, 'gaolan_jungong')
    const costOpts = (pendingCtx(costPend).options ?? []) as { action: string }[]
    check('峻攻：X=1 时询问代价',
        pendingCtx(costPend).jungongCost === 1
        && costOpts.some(o => o.action === 'discard') && costOpts.some(o => o.action === 'loseHp'),
        costOpts.map(o => o.action))
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pickPend = findPending(s, 'gaolan_jungong_discard')
    check('峻攻：弃牌分支需要选 1 张', pendingCtx(pickPend).count === 1, queue(s))
    const mixedPay = handleRespond(s, AI_PLAYER_ID, { cardIds: ['jg1', 'jg2'] } as any)
    check('峻攻：不允许弃牌与失去体力混合支付', !!(mixedPay && 'error' in mixedPay), mixedPay)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['jg1'] } as any)
    check('峻攻：弃牌后选择【杀】目标', !!findPending(s, 'gaolan_jungong_target'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    check('峻攻：本阶段发动次数 +1', (gl.jungongCount ?? 0) === 1, gl.jungongCount)
    check('峻攻：造成伤害前技能未失效', gl.jungongDisabledTurn === undefined, gl.jungongDisabledTurn)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('峻攻：此【杀】造成伤害后本回合失效', gl.jungongDisabledTurn === 1, gl.jungongDisabledTurn)
    const r2 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    check('峻攻：失效后再用被拒', !!(r2 && 'error' in r2), r2)
}

{
    // 峻攻：X 递增（出闪则技能不失效，可继续发动）
    const s = build(['huatuo', 'sunquan', 'machao'], ['gaolan', 'xiahouyuan', 'guanyu'], 912)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 2
    const gl = s.generals[0]
    const ht = s.generals[3]
    gl.hp = 4
    gl.hand = [card('jk1', BasicCardName.DODGE, CardSuit.HEART, 4), card('jk2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    ht.hand = [card('jk3', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    ht.hp = 3
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'loseHp' } as any)
    check('峻攻：失去体力分支（X=1）', gl.hp === 3, gl.hp)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'jk3' } as any)
    check('峻攻：出闪则本回合不失效', gl.jungongDisabledTurn === undefined, gl.jungongDisabledTurn)
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    const costPend2 = findPending(s, 'gaolan_jungong')
    check('峻攻：第二次发动 X=2', pendingCtx(costPend2).jungongCost === 2,
        pendingCtx(costPend2).jungongCost)
}

{
    // 等力（高览）：体力值相等时使用【杀】指定目标 / 成为【杀】目标都可摸一张
    const s = build(['gaolan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 913)
    s.turnSerial = 1
    const gl = s.generals[3]
    const xy = s.generals[0]
    gl.hp = 4
    xy.hp = 4
    gl.equip.weapon = card('dl_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    gl.hand = [card('dl1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dl1', targetIndices: [0] } as any)
    check('等力：使用【杀】且体力相等时询问', !!findPending(s, 'gaolan_dengli'), queue(s))
    const dlHandBefore = gl.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('等力：摸一张牌', gl.hand.length === dlHandBefore + 1, gl.hand.length)

    const s2 = build(['gaolan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 914)
    const gl2 = s2.generals[3]
    gl2.hp = 3
    s2.generals[0].hp = 4
    gl2.equip.weapon = card('dl_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    gl2.hand = [card('dl2', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'dl2', targetIndices: [0] } as any)
    check('等力：体力值不相等不询问', !findPending(s2, 'gaolan_dengli'), queue(s2))

    const s3 = build(['gaolan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 915)
    s3.activeGeneralIndex = 0
    s3.activePlayerFaction = Faction.COOL
    const gl3 = s3.generals[3]
    gl3.hp = 4
    s3.generals[0].hp = 4
    s3.generals[0].equip.weapon = card('dl_bow3', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    s3.generals[0].hand = [card('dl3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    handleUseCard(s3, AI_PLAYER_ID, { cardId: 'dl3', targetIndices: [3] } as any)
    const hisSlash = findPending(s3, 'gaolan_dengli')
    check('等力：成为其他角色【杀】的目标时由高览确认',
        !!hisSlash && hisSlash.targetGeneralIndex === 3, queue(s3))
}

{
    // 雅俊①（崔琰）：摸牌阶段多摸一张牌
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 916)
    const cy = s.generals[3]
    cy.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('yj' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishJudgePhaseAndContinue(s, cy, false, false)
    check('雅俊①：摸牌阶段多摸一张（3 张）', cy.hand.length === 3, cy.hand.length)
    const s2 = build(['huatuo', 'sunquan', 'machao'], ['xiahouyuan', 'guanyu', 'zhenji'], 917)
    const ht2 = s2.generals[3]
    ht2.hand = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('yj2_' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishJudgePhaseAndContinue(s2, ht2, false, false)
    check('雅俊①：对照组只摸两张', ht2.hand.length === 2, ht2.hand.length)
}

{
    // 雅俊②：出牌阶段开始时可用任意手牌拼点（不再要求本回合获得的牌）；赢则可把拼点牌置于牌堆顶
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 918)
    s.turnSerial = 3
    const cy = s.generals[3]
    const ht = s.generals[4]
    cy.hand = [card('cy_k', BasicCardName.ATTACK, CardSuit.SPADE, 13), card('cy_2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cy.gainedCardIdsThisTurn = []
    ht.hand = [card('ht_2', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('pin' + i, BasicCardName.DODGE, CardSuit.HEART, 4))
    beginActionPhase(s, cy)
    const yjPend = findPending(s, 'cuiyan_yajun')
    check('雅俊②：没有本回合获得的牌也可询问拼点', !!yjPend, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雅俊②：选择拼点对象', !!findPending(s, 'cuiyan_yajun_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const pinPick = s.pendingResponseQueue[0]
    const pinCandidates = pendingCtx(pinPick).candidateCardIds as string[] | undefined
    check('雅俊②：拼点候选为全部手牌', pinPick?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(pinPick).mode === 'pindian'
        && pinCandidates?.includes('cy_k') === true && pinCandidates?.includes('cy_2') === true,
        pinCandidates)
    const anyPick = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'cy_k' } as any)
    check('雅俊②：可用非本回合获得的牌拼点', !(anyPick && 'error' in anyPick), anyPick)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ht_2' } as any)
    const placePend = findPending(s, 'cuiyan_yajun_place')
    check('雅俊②：拼点赢后可选择一张拼点牌置顶', !!placePend, queue(s))
    const deckBefore = s.deck.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'place:cy_k' } as any)
    check('雅俊②：拼点牌置于牌堆顶', s.deck[0]?.id === 'cy_k' && s.deck.length === deckBefore + 1,
        s.deck[0]?.id)

    // 没赢：本回合手牌上限 -1
    const s2 = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 919)
    s2.turnSerial = 4
    const cy2 = s2.generals[3]
    const ht2 = s2.generals[4]
    cy2.hand = [card('cy2_small', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    cy2.gainedCardIdsThisTurn = []
    ht2.hand = [card('ht2_big', BasicCardName.ATTACK, CardSuit.CLUB, 13)]
    beginActionPhase(s2, cy2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'cy2_small' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'ht2_big' } as any)
    check('雅俊②：拼点没赢则本回合手牌上限-1', (cy2.handLimitDelta ?? 0) === -1, cy2.handLimitDelta)
}

{
    // 尊嫡（崔琰）：判定黑色 → 目标摸三张牌
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 920)
    s.turnSerial = 5
    const cy = s.generals[3]
    const xy = s.generals[0]
    cy.hand = [card('zd1', BasicCardName.DODGE, CardSuit.CLUB, 2), card('zd2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('jd_black', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        ...Array.from({ length: 8 }, (_, i) => card('zd_deck' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    const zres = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zd1'] } as any)
    check('尊嫡：可以发动', !(zres && 'error' in zres), zres)
    check('尊嫡：本阶段已使用过', cy.zundiUsedPhase === true, cy.zundiUsedPhase)
    check('尊嫡：判定黑色时目标摸三张牌', xy.hand.length === 3, xy.hand.length)
    check('尊嫡：判定黑色不产生移动询问', !findPending(s, 'cuiyan_zundi_move'), queue(s))

    // 尊嫡：判定红色 → 目标可以移动场上的一张牌
    const s2 = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 921)
    s2.turnSerial = 6
    const cy2 = s2.generals[3]
    const xy2 = s2.generals[0]
    const mc2 = s2.generals[2]
    cy2.hand = [card('zd3', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    s2.deck = [
        card('jd_red', BasicCardName.PEACH, CardSuit.HEART, 9),
        ...Array.from({ length: 8 }, (_, i) => card('zd_deck2_' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    mc2.equip.weapon = card('zd_eq', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zd3'] } as any)
    const movePend = findPending(s2, 'cuiyan_zundi_move')
    check('尊嫡：判定红色时目标可以移动场上的一张牌',
        !!movePend && movePend.targetGeneralIndex === 0, queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('尊嫡：选择装备来源', !!findPending(s2, 'cuiyan_zundi_move_src'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { targetIndex: 2 } as any)
    check('尊嫡：选择装备获得者', !!findPending(s2, 'cuiyan_zundi_move_dst'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { targetIndex: 0 } as any)
    check('尊嫡：获得者确定后选择要移动的具体牌',
        !!findPending(s2, 'cuiyan_zundi_move_card'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { cardId: 'zd_eq' } as any)
    check('尊嫡：装备牌已移动到目标装备区',
        s2.generals[0].equip.weapon?.id === 'zd_eq' && !mc2.equip.weapon,
        s2.generals[0].equip.weapon?.id)
    check('尊嫡：目标没有额外摸牌', xy2.hand.length === 0, xy2.hand.length)
}

{
    // 尊嫡：判定区的牌也可以被移动
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 922)
    s.turnSerial = 7
    const cy = s.generals[3]
    const mc = s.generals[2]
    cy.hand = [card('zjd1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.deck = [
        card('jd_red2', BasicCardName.PEACH, CardSuit.HEART, 8),
        ...Array.from({ length: 8 }, (_, i) => card('zjd_deck' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    mc.judgeZone = [card('zjd_leo', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zjd1'] } as any)
    check('尊嫡：只有判定区有牌也可以成为移动来源',
        !!findPending(s, 'cuiyan_zundi_move'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 2 } as any)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zjd_leo' } as any)
    check('尊嫡：判定区的牌移动到目标判定区',
        s.generals[1].judgeZone.some(c => c.id === 'zjd_leo') && mc.judgeZone.length === 0,
        s.generals[1].judgeZone.map(c => c.id))
}

{
    // 尊嫡：目标同槽装备已占用时不能作为获得者（装备不替换）
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 923)
    s.turnSerial = 8
    const cy = s.generals[3]
    const xy = s.generals[0]
    const mc = s.generals[2]
    cy.hand = [card('zod1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.deck = [
        card('jd_red3', BasicCardName.PEACH, CardSuit.HEART, 8),
        ...Array.from({ length: 8 }, (_, i) => card('zod_deck' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    mc.equip.weapon = card('zod_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    xy.equip.weapon = card('xy_weapon', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zod1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 2 } as any)
    const dstPend = findPending(s, 'cuiyan_zundi_move_dst')
    const dstCandidates = (pendingCtx(dstPend).candidateIndices ?? []) as number[]
    check('尊嫡：同槽装备已占用的角色不能作为获得者', !dstCandidates.includes(0), dstCandidates)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zod_bow' } as any)
    check('尊嫡：装备移动到空槽位且不覆盖原装备',
        s.generals[1].equip.weapon?.id === 'zod_bow' && xy.equip.weapon?.id === 'xy_weapon',
        s.generals[1].equip.weapon?.id)
}

{
    // 执义（张翼）：结束阶段选择视为使用本回合用过的基本牌
    const s = build(['zhangyi', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 930)
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    const zy = s.generals[3]
    const gy = s.generals[1]
    zy.hand = []
    zy.hp = 4
    zy.equip.weapon = card('zy_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    zy.basicUsedThisTurn = [BasicCardName.ATTACK]
    s.deck = Array.from({ length: 8 }, (_, i) => card('yy' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s)
    const yiyiPend = findPending(s, 'zhangyi_yiyi')
    const yiyiOpts = (pendingCtx(yiyiPend).options ?? []) as { action: string }[]
    check('执义：任意角色结束阶段会询问', !!yiyiPend, queue(s))
    check('执义：选项 1 可选择本回合用过的基本牌',
        yiyiOpts.some(o => o.action === 'use:attack'), yiyiOpts.map(o => o.action))
    check('执义：选项 2 摸一张牌', yiyiOpts.some(o => o.action === 'draw'), yiyiOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:attack' } as any)
    check('执义：视为使用【杀】须选择目标', !!findPending(s, 'zhangyi_yiyi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('执义：视为使用的【杀】进入响应', s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
        queue(s))
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('执义：视为使用的【杀】造成伤害', gy.hp === gy.maxHp - 1, `${gy.hp}/${gy.maxHp}`)

    // 执义：选择摸一张牌
    const s2 = build(['zhangyi', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 931)
    s2.turnPhase = TurnPhase.TURN_END
    s2.pendingResponseQueue = []
    const zy2 = s2.generals[3]
    zy2.hand = []
    zy2.basicUsedThisTurn = [BasicCardName.DODGE]
    s2.deck = Array.from({ length: 8 }, (_, i) => card('yy2_' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s2)
    const yiyiPend2 = findPending(s2, 'zhangyi_yiyi')
    const yiyiOpts2 = (pendingCtx(yiyiPend2).options ?? []) as { action: string }[]
    check('执义：只记录到【闪】时没有可视为使用的基本牌',
        !yiyiOpts2.some(o => o.action.startsWith('use:')), yiyiOpts2.map(o => o.action))
    const zy2HandBefore = zy2.hand.length
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('执义：选择摸一张牌', zy2.hand.length === zy2HandBefore + 1, zy2.hand.length)
}

{
    // 执义：原始牌名区分火杀/雷杀；结束阶段不再提供【酒】；火杀伤害带火属性
    const s = build(['zhangyi', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 932)
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    const zy = s.generals[3]
    const xy = s.generals[0]
    zy.hand = []
    zy.hp = 4
    zy.equip.weapon = card('zy_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    zy.basicUsedThisTurn = [BasicCardName.ATTACK, BasicCardName.WINE]
    zy.basicUsedActualThisTurn = [BasicCardName.FIRE_SLASH, BasicCardName.WINE]
    xy.hand = []
    xy.equip.armor = card('xy_vine', EquipmentCardName.VINE, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    s.deck = Array.from({ length: 8 }, (_, i) => card('yy3_' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s)
    const yiyiPend3 = findPending(s, 'zhangyi_yiyi')
    const yiyiOpts3 = (pendingCtx(yiyiPend3).options ?? []) as { action: string }[]
    check('执义：火杀作为独立选项', yiyiOpts3.some(o => o.action === 'use:fire_slash'),
        yiyiOpts3.map(o => o.action))
    check('执义：只使用过火杀时不提供普通【杀】选项',
        !yiyiOpts3.some(o => o.action === 'use:attack'), yiyiOpts3.map(o => o.action))
    check('执义：已饮酒时不再提供【酒】选项',
        !yiyiOpts3.some(o => o.action === 'use:wine'), yiyiOpts3.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:fire_slash' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('执义：视为使用的火杀对藤甲造成 2 点伤害', xy.hp === xy.maxHp - 2, `${xy.hp}/${xy.maxHp}`)
}

{
    // 巧变（张郃）：跳过出牌阶段 → 来源 → 获得者 → 具体牌；判定区的牌也能移动
    const s = build(['huatuo', 'sunquan', 'machao'], ['zhanghe_jie', 'xiahouyuan', 'guanyu'], 941)
    s.turnSerial = 9
    const zh = s.generals[0]
    const xy = s.generals[1]
    zh.hand = [card('qb1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    xy.judgeZone = [card('qb_leo', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    beginActionPhase(s, zh)
    check('巧变：出牌阶段开始询问跳过', !!findPending(s, 'zhanghe_qiaobian'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['qb1'] } as any)
    check('巧变：弃牌后选择移动来源', !!findPending(s, 'zhanghe_qiaobian_move'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    check('巧变：选择牌的去处', !!findPending(s, 'zhanghe_qiaobian_move_to'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 0 } as any)
    check('巧变：获得者确定后选择具体牌', !!findPending(s, 'zhanghe_qiaobian_move_card'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardId: 'qb_leo' } as any)
    check('巧变：判定区的牌移动到目标判定区',
        zh.judgeZone.some(c => c.id === 'qb_leo') && xy.judgeZone.length === 0,
        zh.judgeZone.map(c => c.id))
}

console.log('[本地对战：欢乐成双 / 斗地主]')
{
    const s = createPairMatch(Faction.WARM, 901, false, false, undefined, undefined, true)
    check('欢乐成双本地对战：双方都是本地玩家',
        !!s.players[HUMAN_PLAYER_ID] && !!s.players[HUMAN2_PLAYER_ID], Object.keys(s.players))
    check('欢乐成双本地对战：冷方为本地玩家', s.coolPlayerId === HUMAN2_PLAYER_ID, s.coolPlayerId)
    check('欢乐成双本地对战：不自动补齐 AI 选将',
        !!s.pairPick?.picked.every((id) => id === null), s.pairPick?.picked)
    for (const seat of [0, 1, 2, 3]) {
        const result = pairPickGeneral(s, seat, s.pairPick!.pools[seat][0].id)
        check(`欢乐成双本地对战：${seat + 1} 号位可选`, !(result && 'error' in result), result)
    }
    check('欢乐成双本地对战：四方选完即开局', s.phase === GamePhase.PLAYING, s.phase)
    check('欢乐成双本地对战：席位归属两名本地玩家',
        s.generals.filter(g => g.faction === Faction.WARM).every(g => g.playerId === HUMAN_PLAYER_ID)
        && s.generals.filter(g => g.faction === Faction.COOL).every(g => g.playerId === HUMAN2_PLAYER_ID))
}

{
    const s = createLandlordMatch('landlord', 902, false, false, undefined, undefined, true)
    check('斗地主本地对战：地主与农民都是本地玩家',
        !!s.players[HUMAN_PLAYER_ID] && !!s.players[HUMAN2_PLAYER_ID], Object.keys(s.players))
    check('斗地主本地对战：农民为本地玩家', s.coolPlayerId === HUMAN2_PLAYER_ID, s.coolPlayerId)
    for (const seat of [0, 1, 2]) {
        const result = landlordPickGeneral(s, seat, s.landlordPick!.pools[seat][0].id)
        check(`斗地主本地对战：${seat === 0 ? '地主' : `农民${seat}`} 可选`,
            !(result && 'error' in result), result)
    }
    check('斗地主本地对战：三方选完即开局', s.phase === GamePhase.PLAYING, s.phase)
    check('斗地主本地对战：地主/农民归属两名本地玩家',
        s.generals[0]?.playerId === HUMAN_PLAYER_ID
        && s.generals.slice(1).every(g => g.playerId === HUMAN2_PLAYER_ID))
}

console.log('[竞版调整：界伏完 / 界刘封 / 界貂蝉 / 张郃-竞]')
{
    check('界伏完 / 界刘封 / 张郃-竞均有定义',
        !!getGeneralById('fuwan_jie') && !!getGeneralById('liufeng_jie') && !!getGeneralById('zhanghe_jie'))
    check('乱斗池含竞版新武将',
        BRAWL_POOL_IDS.includes('fuwan_jie') && BRAWL_POOL_IDS.includes('liufeng_jie')
        && BRAWL_POOL_IDS.includes('zhanghe_jie'))
    check('乱斗池不再含旧版武将',
        !BRAWL_POOL_IDS.includes('fuwan') && !BRAWL_POOL_IDS.includes('liufeng')
        && !BRAWL_POOL_IDS.includes('zhanghe')
        && !getGeneralById('liufeng') && !getGeneralById('zhanghe'))
    check('界貂蝉技能含巧计',
        (getGeneralById('diaochan_jie')?.skills ?? []).some((s) => s.id === 'diaochan_jie_qiaoji'))
    check('界貂蝉不再自带离间',
        !(getGeneralById('diaochan_jie')?.skills ?? []).some((s) => s.id === 'diaochan_lijian'))
}

{
    // 巧计（界貂蝉）：游戏开始时从【离间】【离魂】二选一
    const s = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 940)
    const dc = s.generals[3]
    triggerQiaojiChoose(s)
    const prompt = findPending(s, 'diaochan_jie_qiaoji')
    const opts = (pendingCtx(prompt).options ?? []) as { action: string }[]
    check('开局询问巧计', !!prompt, queue(s))
    check('巧计不可放弃', pendingCtx(prompt).mandatory === true)
    check('巧计选项为【离间】/【离魂】', opts.length === 2
        && opts.some((o) => o.action === 'lijian') && opts.some((o) => o.action === 'lihun'),
        opts.map((o) => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lihun' } as any)
    check('巧计选择离魂后写入 acquiredSkills',
        dc.qiaojiSkill === 'diaochan_jie_lihun' && dc.acquiredSkills.includes('diaochan_jie_lihun'),
        `${dc.qiaojiSkill}/${dc.acquiredSkills}`)
    check('巧计结算后不再询问', !findPending(s, 'diaochan_jie_qiaoji'), queue(s))

    const s2 = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 941)
    const dc2 = s2.generals[3]
    triggerQiaojiChoose(s2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'lijian' } as any)
    check('巧计选择离间后写入 acquiredSkills',
        dc2.qiaojiSkill === 'diaochan_lijian' && dc2.acquiredSkills.includes('diaochan_lijian'),
        `${dc2.qiaojiSkill}/${dc2.acquiredSkills}`)

    // 规则 AI 自动完成巧计，避免开局询问卡住整局
    const s3 = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 943)
    const dc3 = s3.generals[3]
    triggerQiaojiChoose(s3)
    aiAct(s3, HUMAN_PLAYER_ID)
    check('规则 AI 会自动完成巧计',
        !!dc3.qiaojiSkill && !findPending(s3, 'diaochan_jie_qiaoji'), `${dc3.qiaojiSkill} ${queue(s3)}`)
}

{
    // 离魂（界貂蝉）：弃1张牌并翻面，获得一名男性角色的所有手牌；出牌阶段结束时交还其体力值张牌
    const s = build(['diaochan_jie', 'sunquan', 'huatuo'], ['zhangfei', 'guojia', 'zhenji'], 942)
    s.turnSerial = 1
    const dc = s.generals[3]
    const zf = s.generals[0]
    dc.acquiredSkills = ['diaochan_jie_lihun']
    dc.hand = [
        card('lh1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lh2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    zf.hand = [
        card('lh_a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lh_b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    zf.hp = 2
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'diaochan_jie_lihun', cardIds: ['lh1'], targetIndices: [0] } as any)
    check('离魂可以发动', !(res && 'error' in res), res)
    check('离魂弃一张牌并翻面', !dc.hand.some((c) => c.id === 'lh1') && dc.flipped === true,
        `${dc.flipped}/${dc.hand.map((c) => c.id)}`)
    check('离魂获得目标所有手牌',
        zf.hand.length === 0 && dc.hand.some((c) => c.id === 'lh_a') && dc.hand.some((c) => c.id === 'lh_b'),
        dc.hand.map((c) => c.id))
    check('离魂记录交还目标与张数',
        dc.lihunTargetIndex === 0 && dc.lihunDebt === 2, `${dc.lihunTargetIndex}/${dc.lihunDebt}`)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'diaochan_jie_lihun', cardIds: [dc.hand[0].id], targetIndices: [0] } as any)
    check('离魂本回合已发动过', !!(again && 'error' in again), again)
    s.pendingResponseQueue = []
    enterDiscardPhaseOrSkip(s, dc)
    check('离魂在该阶段结束时交还体力值张数', zf.hand.length === 2, zf.hand.map((c) => c.id))
    check('离魂交还后清空记录',
        dc.lihunTargetIndex === undefined && dc.lihunDebt === undefined,
        `${dc.lihunTargetIndex}/${dc.lihunDebt}`)
}

{
    // 张郃-竞：游戏开始时额外摸两张
    const st = createLocalMatch(Faction.WARM, 950)
    st.phase = GamePhase.DEPLOY
    st.deployState = { warmDeployed: false, coolDeployed: false }
    const warmPicked = ['caocao', 'sunquan', 'huatuo'].map((id) => getGeneralById(id)!)
    const coolPicked = ['zhanghe_jie', 'guojia', 'zhenji'].map((id) => getGeneralById(id)!)
    st.pickState!.warmPicked = warmPicked
    st.pickState!.coolPicked = coolPicked
    localDeployGenerals(st, Faction.COOL, 'zhanghe_jie', 'guojia', 'zhenji')
    localDeployGenerals(st, Faction.WARM, 'caocao', 'sunquan', 'huatuo')
    const zh = st.generals.find((g) => g.generalId === 'zhanghe_jie')!
    const zhenji = st.generals.find((g) => g.generalId === 'zhenji')!
    check('张郃-竞开局额外摸两张', zh.hand.length === 6, zh.hand.length)
    check('同阵营边锋只摸四张（对照）', zhenji.hand.length === 4, zhenji.hand.length)
    check('张郃-竞开局不询问巧计', !st.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'diaochan_jie_qiaoji'),
        queue(st))
}

{
    // 巧变（张郃-竞）：本回合有阶段被跳过 → 回合结束摸一张
    const s = build(['zhanghe_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 951)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    const zh = s.generals[3]
    zh.hand = []
    zh.skippedPhasesThisTurn = ['draw']
    s.deck = Array.from({ length: 8 }, (_, i) => card('qb' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s)
    check('巧变：有阶段被跳过时回合结束摸一张', zh.hand.length === 1, zh.hand.length)

    const s2 = build(['zhanghe_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 952)
    s2.activeGeneralIndex = 3
    s2.turnPhase = TurnPhase.TURN_END
    s2.pendingResponseQueue = []
    const zh2 = s2.generals[3]
    zh2.hand = []
    zh2.skippedPhasesThisTurn = []
    s2.deck = Array.from({ length: 8 }, (_, i) => card('qb2_' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s2)
    check('巧变：没有阶段被跳过则不摸牌', zh2.hand.length === 0, zh2.hand.length)
}

{
    // 谋溃（界伏完）：摸一张牌；此【杀】未造成伤害时再弃一张牌
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 960)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    cc.hand = [card('mk_dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk1', targetIndices: [0] } as any)
    const mkPrompt = findPending(s, 'fuwan_jie_moukui')
    const mkOpts = (pendingCtx(mkPrompt).options ?? []) as { action: string }[]
    check('谋溃（竞）：使用【杀】后询问', !!mkPrompt, queue(s))
    check('谋溃（竞）：选项为摸一 / 弃一 / 都选',
        mkOpts.some((o) => o.action === 'moukui_jing_draw')
        && mkOpts.some((o) => o.action === 'moukui_jing_discard')
        && mkOpts.some((o) => o.action === 'moukui_jing_both'), mkOpts.map((o) => o.action))
    const mkHandBefore = fw.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
    check('谋溃（竞）：立刻摸一张牌', fw.hand.length === mkHandBefore + 1, fw.hand.length)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'mk_dodge' } as any)
    const mkBacklash = findPending(s, 'fuwan_jie_moukui')
    check('谋溃（竞）：未造成伤害时询问自己弃哪张牌',
        !!mkBacklash && pendingCtx(mkBacklash).mode === 'discard', queue(s))
    if (mkBacklash) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
    }
    check('谋溃（竞）：自行选择后弃一张牌', fw.hand.length === mkHandBefore, fw.hand.length)
}

{
    // 谋溃（界伏完）：两项都选且未造成伤害 → 失去1点体力
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 961)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk2', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    // 给目标两张【闪】：都选要随机弃其一张，剩下的那张仍能抵消此【杀】
    cc.hand = [
        card('mk_dodge2a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('mk_dodge2b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('mk_wine', BasicCardName.WINE, CardSuit.SPADE, 9),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd2_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const fwHp = fw.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk2', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_both' } as any)
    const pick = s.pendingResponseQueue[0]
    check('谋溃（竞）：都选时先弃其一张牌',
        pick?.type === ResponseType.TRICK_TARGET_CARD_PICK, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    const leftDodge = s.generals[0].hand.find((c) => c.name === BasicCardName.DODGE)
    handleRespond(s, AI_PLAYER_ID, { cardId: leftDodge?.id } as any)
    const mkBothBacklash = findPending(s, 'fuwan_jie_moukui')
    check('谋溃（竞）：都选反噬由自己选牌',
        !!mkBothBacklash && pendingCtx(mkBothBacklash).mode === 'discard', queue(s))
    if (mkBothBacklash) handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
    check('谋溃（竞）：都选且未造成伤害时失去1点体力', fw.hp === fwHp - 1, fw.hp)
}

{
    // 谋溃（伏完）：发动任一项后，此【杀】被【闪】抵消即由目标弃置伏完一张牌
    const s = build(['fuwan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 962)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow3', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    cc.hand = [card('mk_dodge3', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd3_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk3', targetIndices: [0] } as any)
    const mkPrompt = findPending(s, 'fuwan_moukui')
    check('谋溃（伏完）：使用【杀】后询问', !!mkPrompt, queue(s))
    const mkOpts = (pendingCtx(mkPrompt).options ?? []) as { action: string }[]
    check('谋溃（伏完）：只能选摸一或弃一',
        !mkOpts.some((o) => o.action === 'moukui_both') && mkOpts.length === 2,
        mkOpts.map((o) => o.action))
    const fwHandBefore = fw.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_draw' } as any)
    check('谋溃（伏完）：选择摸一张牌', fw.hand.length === fwHandBefore + 1, fw.hand.length)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'mk_dodge3' } as any)
    const penalty = s.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
        && pendingCtx(p).label === '谋溃' && pendingCtx(p).targetIndex === 3)
    check('谋溃（伏完）：被抵消后由目标自己选择弃伏完的牌',
        !!penalty && penalty.targetGeneralIndex === 0, queue(s))
    const fwHandBeforePenalty = fw.hand.length
    if (penalty) handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
    check('谋溃（伏完）：选择后弃置伏完一张牌', fw.hand.length === fwHandBeforePenalty - 1, fw.hand.length)
}

{
    // 谋溃（界伏完）：造成伤害则不再反噬
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 962)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow3', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    cc.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd3_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk3', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
    const afterDraw = fw.hand.length
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('谋溃（竞）：此【杀】造成伤害', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
    check('谋溃（竞）：造成伤害后不再自罚弃牌', fw.hand.length === afterDraw, fw.hand.length)
}

{
    // 谋溃（界伏完）：普通锦囊指定其他角色同样触发，结算后未造成伤害则反噬
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 963)
    s.turnSerial = 1
    const fw = s.generals[3]
    fw.hand = [
        card('mkz1', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' }),
        card('mkz2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.generals[0].hand = [card('mkz_t0', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkzd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mkz1', targetIndices: [0] } as any)
    check('谋溃（竞）：普通锦囊使用成功', !(res && 'error' in res), res)
    negateWindowTimeout(s)
    const mkzAsk = findPending(s, 'fuwan_jie_moukui')
    const mkzSettle = findPending(s, 'fuwan_jie_moukui_settle')
    check('谋溃（竞）：锦囊指定其他角色后询问', !!mkzAsk, queue(s))
    if (mkzAsk) {
        s.pendingResponseQueue = [mkzAsk, mkzSettle].filter(Boolean)
        const before = fw.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
        check('谋溃（竞）：锦囊也立即摸一张牌', fw.hand.length === before + 1, fw.hand.length)
        const settle = findPending(s, 'fuwan_jie_moukui_settle')
        check('谋溃（竞）：锦囊结算后入队检查', !!settle, queue(s))
        if (settle) {
            s.pendingResponseQueue = [settle]
            processAutoExecutePending(s)
            const mkzBacklash = findPending(s, 'fuwan_jie_moukui')
            check('谋溃（竞）：锦囊未造成伤害时询问弃哪张牌',
                !!mkzBacklash && pendingCtx(mkzBacklash).mode === 'discard', queue(s))
            if (mkzBacklash) handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
            check('谋溃（竞）：锦囊未造成伤害时弃一张牌', fw.hand.length === before, fw.hand.length)
            const used = s.discard.find(c => c.id === 'mkz1') as any
            check('谋溃（竞）：结算后清空标记', !used || !used.__moukuiJing?.length, used?.__moukuiJing)
        }
    }
}

{
    // 谋溃（界伏完）：决斗造成伤害 → “未造成过伤害”的自罚不触发
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 964)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.hand = [
        card('mkd_duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' }),
        card('mkd_junk', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    cc.hand = [card('mkd_dodge', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mkd_duel', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    const duelPending = s.pendingResponseQueue.find(p => p.type === ResponseType.ATTACK_DUEL)
    const mkDuelAsk = findPending(s, 'fuwan_jie_moukui')
    const mkDuelSettle = findPending(s, 'fuwan_jie_moukui_settle')
    check('谋溃（竞）：决斗进入出杀响应', !!duelPending, queue(s))
    if (duelPending) {
        s.pendingResponseQueue = [duelPending, mkDuelAsk, mkDuelSettle].filter(Boolean)
        handleRespond(s, AI_PLAYER_ID, {} as any)
        check('谋溃（竞）：决斗目标受到伤害', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
    }
    check('谋溃（竞）：决斗也询问', !!mkDuelAsk, queue(s))
    if (mkDuelAsk) {
        s.pendingResponseQueue = [mkDuelAsk, mkDuelSettle].filter(Boolean)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
        const afterDraw = fw.hand.length
        const settle = mkDuelSettle
        if (settle) {
            s.pendingResponseQueue = [settle]
            processAutoExecutePending(s)
        }
        check('谋溃（竞）：锦囊造成伤害后不再自罚弃牌', fw.hand.length === afterDraw, fw.hand.length)
    }
}

{
    // 谋溃（界伏完）：延时锦囊在判定结算后才检查是否造成伤害
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 965)
    s.turnSerial = 1
    const fw = s.generals[3]
    fw.hand = [
        card('mky1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' }),
        card('mky2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.deck = [
        card('mky_judge', BasicCardName.PEACH, CardSuit.SPADE, 3),
        ...Array.from({ length: 12 }, (_, i) => card('mkyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3)),
    ]
    const put = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mky1', targetIndices: [0] } as any)
    check('谋溃（竞）：延时锦囊放置成功', !(put && 'error' in put), put)
    const mkDelayedAsk = findPending(s, 'fuwan_jie_moukui')
    check('谋溃（竞）：延时锦囊也询问', !!mkDelayedAsk, queue(s))
    if (mkDelayedAsk) {
        s.pendingResponseQueue = [mkDelayedAsk]
        const before = fw.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
        check('谋溃（竞）：延时锦囊立即摸一张牌', fw.hand.length === before + 1, fw.hand.length)
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.JUDGE
        startJudgePhase(s)
        check('延时锦囊判定前打开无懈窗口', !!s.negateWindow)
        negateWindowTimeout(s)
        const mkDelayedBacklash = findPending(s, 'fuwan_jie_moukui')
        check('谋溃（竞）：延时锦囊结算后询问自罚选牌',
            !!mkDelayedBacklash && pendingCtx(mkDelayedBacklash).mode === 'discard', queue(s))
        if (mkDelayedBacklash) handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
        check('谋溃（竞）：延时锦囊结算后检查并自罚', fw.hand.length === before, fw.hand.length)
    }
}

{
    // 谋溃（界伏完）：群体锦囊按引擎展开的目标逐名询问；只指定自己的牌不询问
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 966)
    const fw = s.generals[3]
    fw.hand = [card('mkp1', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hp -= 1
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkpd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mkp1', targetIndices: [] } as any)
    const mkAoeAsks = s.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'fuwan_jie_moukui')
    check('谋溃（竞）：群体锦囊对每名其他角色各询问一次', mkAoeAsks.length === 5, mkAoeAsks.length)

    const s2 = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 967)
    const fw2 = s2.generals[3]
    fw2.hand = [card('mkw1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s2.deck = Array.from({ length: 10 }, (_, i) => card('mkw' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'mkw1', targetIndices: [] } as any)
    check('谋溃（竞）：只指定自己的牌不询问',
        !s2.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'fuwan_jie_moukui'), queue(s2))
}

{
    // 侵凌（界刘封）：弃1张牌视为使用【杀】；造成伤害摸一张，否则弃置的牌成为“逆”
    const s = build(['liufeng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 970)
    s.turnSerial = 1
    const lf = s.generals[3]
    const cc = s.generals[0]
    lf.equip.weapon = card('ql_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    lf.hand = [card('ql1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cc.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('qld' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'liufeng_qinling', cardIds: ['ql1'], targetIndices: [0] } as any)
    check('侵凌可以发动', !(res && 'error' in res), res)
    check('侵凌本回合已发动过', lf.qinlingTurn === 1, lf.qinlingTurn)
    check('侵凌视为使用【杀】', s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), queue(s))
    const lfHand = lf.hand.length
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('侵凌的【杀】造成伤害', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
    check('侵凌结算后清空视为牌记录', lf.qinlingCardId === undefined, lf.qinlingCardId)
    check('侵凌的【杀】造成伤害后摸一张牌', lf.hand.length === lfHand + 1, lf.hand.length)

    const s2 = build(['liufeng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 971)
    s2.turnSerial = 1
    const lf2 = s2.generals[3]
    const cc2 = s2.generals[0]
    lf2.equip.weapon = card('ql_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    lf2.hand = [card('ql2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    cc2.hand = [card('ql_dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    s2.deck = Array.from({ length: 10 }, (_, i) => card('qld2_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'liufeng_qinling', cardIds: ['ql2'], targetIndices: [0] } as any)
    handleRespond(s2, AI_PLAYER_ID, { cardId: 'ql_dodge' } as any)
    check('侵凌未造成伤害时弃置的牌成为“逆”',
        (lf2.generalPile ?? []).some((c) => c.id === 'ql2'), (lf2.generalPile ?? []).map((c) => c.id))
}

console.log('[洛书扩充：界严颜 / 转马超]')
{
    // 拒战①（界严颜）：成为其他角色【杀】的目标后，与其各摸一张牌，然后其本回合不能再对你使用牌
    const s = build(['yanyan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 811)
    const jj = s.generals[3]
    const jjSource = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    jj.hand = []
    jjSource.hand = [
        card('jj_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jj_dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jj_slash', targetIndices: [3] } as any)
    check('界严颜拒战在出闪之前询问', queue(s)[0] === 'skill_activate_confirm/yanyan_jie_juzhan', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('拒战令双方各摸一张牌', jj.hand.length === 1 && jjSource.hand.length === 2,
        `${jj.hand.length}/${jjSource.hand.length}`)
    check('拒战令来源本回合不能再对你使用牌',
        jjSource.forbiddenTargetIndex === 3 && jjSource.forbiddenTargetTurn === 2,
        `${jjSource.forbiddenTargetIndex}/${jjSource.forbiddenTargetTurn}`)
    const jjBlocked = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jj_dismantle', targetIndices: [3] } as any)
    check('拒战后来源对你的用牌被拒绝', !!jjBlocked && 'error' in jjBlocked, jjBlocked)
}

{
    // 拒战②（界严颜）：使用【杀】指定目标后，获得其一张牌，然后本回合不能再对其使用牌
    const s = build(['yanyan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 812)
    const jj = s.generals[3]
    const victim = s.generals[2]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    jj.hand = [card('jy_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim.hand = [card('jy_v1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jy_slash', targetIndices: [2] } as any)
    check('拒战在用【杀】指定目标后询问', queue(s)[0] === 'skill_activate_confirm/yanyan_jie_juzhan', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('拒战令自己本回合不能再对该目标使用牌',
        jj.forbiddenTargetIndex === 2 && jj.forbiddenTargetTurn === 3,
        `${jj.forbiddenTargetIndex}/${jj.forbiddenTargetTurn}`)
    check('拒战可获取目标一张牌', queue(s)[0] === 'trick_target_card_pick/', queue(s))
    const jjHandBefore = jj.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('拒战获得目标一张手牌',
        jj.hand.length === jjHandBefore + 1 && victim.hand.length === 0,
        `${jjHandBefore} -> ${jj.hand.length} / ${victim.hand.length}`)
}

{
    // 马术（转马超）：计算与其他角色的距离-1
    const s = build(['machao_zhuan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 813)
    const mz = s.generals[3]
    const far = getAttackRange(mz, s.generals[0], s.generals)
    check('转马超马术令距离-1', far.modifiers.some((m) => m.label === '马术')
        && far.distance === far.baseDistance - 1, `${far.baseDistance} -> ${far.distance}`)
}

{
    // 追命（转马超）：声明颜色 + 令目标弃牌，展示同色牌后杀不计次数、不可响应、伤害+1
    const s = build(['machao_zhuan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 814)
    const owner = s.generals[3]
    const victim = s.generals[2]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    owner.hand = [card('zm_slash', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    victim.hand = [
        card('zm_junk', BasicCardName.WINE, CardSuit.CLUB, 2),
        card('zm_red', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('zmd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zm_slash', targetIndices: [2] } as any)
    check('追命在用【杀】指定唯一目标后询问',
        queue(s)[0] === 'skill_activate_confirm/machao_zhuan_zhuiming', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    check('追命令目标弃置一张牌', queue(s)[0] === 'skill_pick_card/machao_zhuan_zhuiming_discard', queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zm_junk' } as any)
    check('追命命中后此【杀】不计入次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
    check('追命命中后记录伤害加成', owner.zhuimingBonusCardId === 'zm_slash', owner.zhuimingBonusCardId)
    const zmDodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('追命命中后此【杀】不可被【闪】响应',
        pendingCtx(zmDodge).unavoidable === true, zmDodge?.context)
    const zmHp = victim.hp
    dealDamage(s, owner, victim, 1, 'zm_slash', { fromSlash: true })
    check('追命命中后此【杀】伤害+1', victim.hp === zmHp - 2, `${zmHp} -> ${victim.hp}`)
}

console.log('[洛书扩充：SP张郃 / 族荀攸]')
{
    // 周旋②（SP张郃）：使用牌后按“旋”的数量摸牌，并移去一张“旋”
    const s = build(['zhanghe_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 824)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 6
    // 让别人手牌更多，避免“手牌数全场唯一最多时X=1”
    s.generals[0].hand = [
        card('zz_a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zz_b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    zh.hand = [card('zx_wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
    zh.generalPile = [
        card('zx_p1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zx_p2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('zxd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zx_wine', targetIndices: [] } as any)
    check('周旋按“旋”的数量摸牌', zh.hand.length === 2, zh.hand.length)
    check('周旋移去一张“旋”并置入弃牌堆',
        (zh.generalPile ?? []).length === 1 && s.discard.some((c: any) => c.id === 'zx_p1'),
        (zh.generalPile ?? []).map((c: any) => c.id))
}

{
    // 周旋①：弃牌阶段开始时可将至多五张手牌置于武将牌上，下个出牌阶段结束时收回
    const s = build(['zhanghe_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 825)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    zh.hand = [
        card('zx1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zx2', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('zx3', BasicCardName.PEACH, CardSuit.CLUB, 7),
    ]
    enterDiscardPhaseOrSkip(s, zh)
    check('周旋在弃牌阶段开始时询问', !!findPending(s, 'zhanghe_sp_zhouxuan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('周旋确认后询问放置的张数',
        queue(s)[0] === 'skill_pick_card/zhanghe_sp_zhouxuan', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zx1', 'zx2'] } as any)
    check('周旋将两张手牌置于武将牌上',
        (zh.generalPile ?? []).length === 2 && zh.hand.length === 1,
        `${(zh.generalPile ?? []).length}/${zh.hand.length}`)
    check('周旋记录“旋”的归属回合', zh.zhouxuanTurn === 7, zh.zhouxuanTurn)
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    enterDiscardPhaseOrSkip(s, zh)
    check('周旋在下个出牌阶段结束时收回“旋”',
        (zh.generalPile ?? []).length === 0 && zh.hand.length === 3,
        `${(zh.generalPile ?? []).length}/${zh.hand.length}`)
}

{
    // 百出①（族荀攸）：首次使用的“花色+类别”组合被记录，并随手记录一张普通锦囊牌名
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 826)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 9
    xy.daojieTurn = 9   // 本回合不触发蹈节，单独验证百出
    xy.hand = [card('bc1', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('bcd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc1', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('百出记录“花色+类别”组合', (xy.baichuCombos ?? []).includes('spade:trick'), xy.baichuCombos)
    check('百出记录一张普通锦囊牌名', (xy.baichuNames ?? []).length === 1, xy.baichuNames)
    check('百出首次组合不授予奇策', !(xy.acquiredSkills ?? []).includes('xunyou_zu_qice'), xy.acquiredSkills)
}

{
    // 百出①重复组合：本轮视为拥有【奇策】，并可用它把所有手牌当普通锦囊使用
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 827)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 10
    xy.daojieTurn = 10
    xy.baichuCombos = ['spade:trick']
    xy.baichuNames = []
    xy.hand = [card('bc2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('bcd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    check('百出重复组合后本轮视为拥有奇策',
        (xy.acquiredSkills ?? []).includes('xunyou_zu_qice'), xy.acquiredSkills)
    xy.hand = [
        card('zq1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zq2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.pendingResponseQueue = []
    const zqRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyou_zu_qice', targetIndices: [] } as any)
    check('奇策可以发动', !(zqRes && 'error' in zqRes), zqRes)
    check('奇策进入选择锦囊', queue(s)[0] === 'skill_qice_pick/', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw_two' } as any)
    negateWindowTimeout(s)
    check('奇策视为无中生有摸两张牌', xy.hand.length === 2, xy.hand.length)
}

{
    // 蹈节（族荀攸）：每回合第一次使用非伤害普通锦囊后，失去1点体力或一个锁定技，
    // 然后令一名同族角色获得此牌（同族 = 拥有同一宗族技；当前将池无其他宗族武将，故自己收回）
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 828)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 11
    xy.hand = [card('dj1', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('djd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj1', targetIndices: [] } as any)
    negateWindowTimeout(s)
    const djAsk = findPending(s, 'xunyou_zu_daojie')
    check('蹈节在使用非伤害普通锦囊后询问', !!djAsk, queue(s))
    if (djAsk) {
        s.pendingResponseQueue = [djAsk]
        const djHp = xy.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        check('蹈节失去1点体力', xy.hp === djHp - 1, `${djHp} -> ${xy.hp}`)
        check('蹈节无同族时自己收回此牌', xy.hand.some((c: any) => c.id === 'dj1'),
            xy.hand.map((c: any) => c.id))
        check('蹈节每回合限一次', xy.daojieTurn === 11, xy.daojieTurn)
    }
}

{
    // 蹈节的“失去锁定技”优先放弃【蹈节】自身，而不是【百出】
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 829)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 12
    xy.hand = [card('dj2', TrickCardName.DRAW_TWO, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('djd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj2', targetIndices: [] } as any)
    negateWindowTimeout(s)
    const djAsk2 = findPending(s, 'xunyou_zu_daojie')
    check('蹈节的“失去锁定技”选项指向【蹈节】',
        pendingCtx(djAsk2).daojieLockedSkillId === 'xunyou_zu_daojie',
        pendingCtx(djAsk2).daojieLockedSkillId)
    if (djAsk2) {
        s.pendingResponseQueue = [djAsk2]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseSkill' } as any)
        check('蹈节放弃的是【蹈节】而非【百出】',
            (xy.lostSkills ?? []).includes('xunyou_zu_daojie')
            && !(xy.lostSkills ?? []).includes('xunyou_zu_baichu'),
            xy.lostSkills)
    }
}

console.log('[洛书扩充：谋曹爽 / 神刘备]')
{
    // 渐专①（谋曹爽）：出牌阶段使用牌时询问，选“摸X张牌”，X为本阶段发动次数
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 841)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 21
    cs.hand = [card('jz_wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('jzd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz_wine', targetIndices: [] } as any)
    check('渐专在使用牌后询问', !!findPending(s, 'caoshuang_mou_jianzhuan'), queue(s))
    const jzHandBefore = cs.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianzhuan_2' } as any)
    check('渐专选择摸牌项后摸1张（X=1）', cs.hand.length === jzHandBefore + 1,
        `${jzHandBefore} -> ${cs.hand.length}`)
    check('渐专记录本阶段发动次数与已选项',
        cs.jianzhuanCount === 1 && (cs.jianzhuanUsedOptions ?? []).includes(2),
        `${cs.jianzhuanCount}/${cs.jianzhuanUsedOptions}`)

    // 渐专②：第二次发动 X=2，已用过的选项不再列出
    cs.wineDrunk = false
    cs.basicUsedThisTurn = []
    cs.hand = [
        card('jz_wine2', BasicCardName.WINE, CardSuit.CLUB, 6),
        card('jz_x1', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('jz_x2', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
        card('jz_x3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz_wine2', targetIndices: [] } as any)
    const jzAsk2 = findPending(s, 'caoshuang_mou_jianzhuan')
    const jzOptions2 = (pendingCtx(jzAsk2).options ?? []).map((o: any) => o.action)
    check('渐专每项各限一次：第二次不再提供已用选项',
        !!jzAsk2 && !jzOptions2.includes('jianzhuan_2') && jzOptions2.length === 3, jzOptions2)
    const jzHandBefore2 = cs.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianzhuan_4' } as any)
    check('渐专第二次发动按X=2弃置2张牌', cs.hand.length === jzHandBefore2 - 2,
        `${jzHandBefore2} -> ${cs.hand.length}`)
}

{
    // 渐专②：选项 3「重铸X张牌」的牌可以来自装备区
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 847)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 28
    cs.hand = [card('jzr_hand', BasicCardName.WINE, CardSuit.SPADE, 9)]
    cs.equip = { [EquipSlot.ARMOR]: card('jzr_armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2) }
    s.deck = Array.from({ length: 10 }, (_, i) => card('jzrd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jzr_hand', targetIndices: [] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianzhuan_3' } as any)
    check('渐专选项3可以重铸装备区的牌',
        s.discard.some((c: any) => c.id === 'jzr_armor') && !cs.equip[EquipSlot.ARMOR]
        && cs.hand.length === 1,
        `${cs.hand.map((c: any) => c.id)}/${cs.equip[EquipSlot.ARMOR]?.id}`)
}

{
    // 渐专③：本阶段四个选项都选过后，出牌阶段结束时随机删除一个选项
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 842)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 22
    cs.jianzhuanUsedOptions = [1, 2, 3, 4]
    cs.jianzhuanCount = 4
    cs.hand = []
    enterDiscardPhaseOrSkip(s, cs)
    check('渐专四项用尽后随机删除一个选项',
        (cs.jianzhuanRemovedOptions ?? []).length === 1, cs.jianzhuanRemovedOptions)
    check('渐专删除选项后清空本阶段已选项',
        (cs.jianzhuanUsedOptions ?? []).length === 0 && (cs.jianzhuanCount ?? 0) === 0,
        `${cs.jianzhuanUsedOptions}/${cs.jianzhuanCount}`)
}

{
    // 返势（谋曹爽·觉醒）：结束阶段渐专剩余选项<2 → 执行三次剩余选项、+2体力上限、回复2体力、换技能
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 843)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 23
    cs.jianzhuanRemovedOptions = [1, 2, 3]
    cs.hp = 2
    cs.maxHp = 4
    cs.hand = Array.from({ length: 6 }, (_, i) => card('fs' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    finishTurn(s)
    check('返势觉醒：加2点体力上限并回复2点体力',
        cs.maxHp === 6 && cs.hp === 4, `${cs.hp}/${cs.maxHp}`)
    check('返势觉醒：执行三次剩余选项（弃置3张牌）', cs.hand.length === 3, cs.hand.length)
    check('返势觉醒：失去【渐专】获得【覆斗】',
        (cs.lostSkills ?? []).includes('caoshuang_mou_jianzhuan')
        && (cs.acquiredSkills ?? []).includes('caoshuang_mou_fudou')
        && cs.awakened === true,
        `${cs.lostSkills}/${cs.acquiredSkills}`)
}

{
    // 覆斗（谋曹爽）：红色牌指定未伤害过你的唯一目标 → 各摸一张牌
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 844)
    const cs = s.generals[3]
    const victim = s.generals[2]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 24
    s.attackUsedThisTurn = 0
    cs.lostSkills = ['caoshuang_mou_jianzhuan']
    cs.acquiredSkills = ['caoshuang_mou_fudou']
    cs.hand = [card('fd_red', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    victim.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('fdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fd_red', targetIndices: [2] } as any)
    check('覆斗在红色牌指定唯一目标后询问',
        queue(s)[0] === 'skill_activate_confirm/caoshuang_mou_fudou', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('覆斗令你与其各摸一张牌', cs.hand.length === 1 && victim.hand.length === 1,
        `${cs.hand.length}/${victim.hand.length}`)
}

{
    // 覆斗（谋曹爽）：黑色牌指定已对你造成过伤害的目标 → 各失去1点体力
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 845)
    const cs = s.generals[3]
    const enemy = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 25
    cs.lostSkills = ['caoshuang_mou_jianzhuan']
    cs.acquiredSkills = ['caoshuang_mou_fudou']
    dealDamage(s, enemy, cs, 1)
    check('覆斗记录已对你造成过伤害的角色',
        (cs.fudouDamagedBy ?? []).includes(2), cs.fudouDamagedBy)
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    cs.hand = [card('fd_black', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('fbd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fd_black', targetIndices: [2] } as any)
    check('覆斗在黑色牌指定已伤害过你的目标后询问',
        queue(s)[0] === 'skill_activate_confirm/caoshuang_mou_fudou', queue(s))
    const fdHp = cs.hp
    const fdEnemyHp = enemy.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('覆斗令你与其各失去1点体力',
        cs.hp === fdHp - 1 && enemy.hp === fdEnemyHp - 1, `${cs.hp}/${enemy.hp}`)
}

{
    // 龙怒（神刘备·转换技）：出牌阶段开始时按阳/阴切换并结算摸牌
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 846)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    s.turnSerial = 26
    lb.hp = 3
    lb.maxHp = 6
    lb.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('lnd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    beginActionPhase(s, lb)
    check('龙怒（阳）：失去1点体力并摸已损失体力值张牌',
        lb.hp === 2 && lb.hand.length === 4, `${lb.hp}/${lb.hand.length}`)
    check('龙怒（阳）：本阶段红色手牌视为火【杀】',
        lb.longnuFirePhase === true && lb.longnuThunderPhase === false && lb.longnuYang === false,
        `${lb.longnuFirePhase}/${lb.longnuThunderPhase}/${lb.longnuYang}`)
    // 第二次出牌阶段：切换为阴
    s.turnPhase = TurnPhase.DRAW
    s.turnSerial = 27
    s.pendingResponseQueue = []
    const lbMax = lb.maxHp
    const lbHpBefore = lb.hp
    beginActionPhase(s, lb)
    check('龙怒（阴）：减1点体力上限并摸体力值张牌',
        lb.maxHp === lbMax - 1 && lb.hand.length === 4 + lbHpBefore, `${lb.maxHp}/${lb.hand.length}`)
    check('龙怒（阴）：本阶段锦囊牌视为雷【杀】',
        lb.longnuThunderPhase === true && lb.longnuFirePhase === false && lb.longnuYang === true,
        `${lb.longnuThunderPhase}/${lb.longnuFirePhase}`)
}

{
    // 龙怒转化：红色手牌当火【杀】使用且无距离限制
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 847)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 28
    s.attackUsedThisTurn = 0
    lb.longnuFirePhase = true
    lb.hand = [card('ln_red', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('lncd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const lnRes = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ln_red', targetIndices: [1], extra: { longnu: true } } as any)
    check('龙怒可以把红色手牌当火【杀】使用（远距离无距离限制）',
        !(lnRes && 'error' in lnRes)
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        lnRes ?? queue(s))
}

{
    // 结营（神刘备）：已横置手牌上限+2；即将重置时取消
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 848)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 29
    lb.hp = 4
    lb.maxHp = 4
    lb.chained = true
    lb.jieyingBonus = true
    check('结营令已横置的自己手牌上限+2', getHandLimit(lb) === 6, getHandLimit(lb))
    check('结营取消武将牌的重置', tryResetChain(s, lb, '测试') === false && lb.chained === true,
        lb.chained)
    lb.hp = 4
    dealDamage(s, s.generals[0], lb, 1, undefined, { nature: 'fire' })
    check('结营取消属性伤害后的重置', lb.chained === true, lb.chained)
}

{
    // 结营④：结束阶段横置一名其他角色，已横置的角色各摸一张牌
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 849)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 30
    lb.chained = true
    lb.jieyingBonus = true
    lb.hand = []
    const jyOther = s.generals[0]
    jyOther.chained = false
    jyOther.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    finishTurn(s)
    check('结营在结束阶段横置一名其他角色', !!(jyOther.chained as boolean), jyOther.chained)
    check('结营令已横置的角色各摸一张牌', lb.hand.length === 1 && jyOther.hand.length === 1,
        `${lb.hand.length}/${jyOther.hand.length}`)
}

console.log('[洛书扩充：神司马懿 / 界许劭]')
{
    // 忍戒（神司马懿）：受到伤害后 / 弃牌阶段弃置手牌后获得等量“忍”
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 851)
    const sm = s.generals[3]
    s.turnSerial = 41
    s.deck = Array.from({ length: 20 }, (_, i) => card('rjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    dealDamage(s, s.generals[0], sm, 2)
    check('忍戒受伤后获得2枚“忍”', (sm.renjieMarks ?? 0) === 2, sm.renjieMarks)

    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    sm.hp = 2
    sm.hand = [
        card('rj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('rj2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('rj3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('rj4', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    // 占位一条待响应，避免弃牌后直接 finishTurn 推进到下一回合
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'check_placeholder' },
    } as any]
    handleDiscard(s, HUMAN_PLAYER_ID, ['rj1', 'rj2'])
    check('忍戒弃牌阶段弃置2张手牌后再得2枚“忍”', (sm.renjieMarks ?? 0) === 4, sm.renjieMarks)
}

{
    // 拜印（神司马懿·觉醒）：准备阶段“忍”≥4 → 减1点体力上限，获得【极略】与五个子技能
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 852)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 42
    s.deck = Array.from({ length: 30 }, (_, i) => card('byd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.renjieMarks = 4
    const byMax = sm.maxHp
    runTurnStart(s)
    check('拜印觉醒减1点体力上限', sm.maxHp === byMax - 1 && sm.awakened === true,
        `${byMax} -> ${sm.maxHp} / awakened=${sm.awakened}`)
    const jilue = ['simayi_shen_jilue', 'simayi_shen_guicai', 'simayi_shen_fangzhu',
        'simayi_shen_jizhi', 'simayi_shen_zhiheng', 'simayi_shen_wansha']
    check('拜印觉醒获得【极略】与五个子技能',
        jilue.every((id) => (sm.acquiredSkills ?? []).includes(id)), sm.acquiredSkills)
}

{
    // 极略·制衡（神司马懿）：每发动 1 次消耗 1 枚“忍”，忍不足则不能发动
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 853)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 43
    s.deck = Array.from({ length: 20 }, (_, i) => card('rhd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.acquiredSkills = ['simayi_shen_jilue', 'simayi_shen_zhiheng']
    sm.renjieMarks = 2
    sm.hand = [
        card('rh1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('rh2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'simayi_shen_zhiheng', cardIds: ['rh1', 'rh2'] } as any)
    check('极略·制衡移去1枚“忍”', sm.renjieMarks === 1, sm.renjieMarks)
    check('极略·制衡弃2摸2（弃光手牌再额外摸1张）', sm.hand.length === 3, sm.hand.length)

    sm.skillsUsedThisTurn = []
    sm.hand = [card('rh3', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    sm.renjieMarks = 0
    const noRen = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'simayi_shen_zhiheng', cardIds: ['rh3'] } as any)
    check('“忍”不足时极略·制衡不能发动', !!noRen && 'error' in noRen, noRen)
}

{
    // 极略·集智（神司马懿）：使用非转化锦囊牌结算结束后，可移去1枚“忍”摸一张牌
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 854)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 44
    s.deck = Array.from({ length: 20 }, (_, i) => card('rjd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    sm.acquiredSkills = ['simayi_shen_jilue', 'simayi_shen_jizhi']
    sm.renjieMarks = 1
    sm.hand = [card('rjz', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'rjz', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('极略·集智在使用锦囊结算后询问',
        !!findPending(s, 'simayi_shen_jizhi'), queue(s))
    const jzHand = sm.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jizhi' } as any)
    check('极略·集智移去1枚“忍”并摸一张牌',
        sm.renjieMarks === 0 && sm.hand.length === jzHand + 1,
        `${sm.renjieMarks} / ${jzHand} -> ${sm.hand.length}`)
}

{
    // 连破（神司马懿）：非锁定技，回合结束时询问；确认后才执行额外回合
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 857)
    const sm = s.generals[3]
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.turnSerial = 47
    s.pendingResponseQueue = []
    sm.lianpoKillTurn = 47
    s.deck = Array.from({ length: 20 }, (_, i) => card('lpd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    advanceAfterTurn(s)
    check('连破在回合结束时询问，不再自动执行额外回合',
        !!findPending(s, 'simayi_shen_lianpo') && s.activeGeneralIndex === 4, queue(s))
    const lianpoSerial = s.turnSerial
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('连破确认后由神司马懿执行额外回合',
        s.activeGeneralIndex === 3 && s.turnSerial > lianpoSerial,
        `${s.activeGeneralIndex}/${lianpoSerial}->${s.turnSerial}`)
}

{
    // 连破：放弃时必须接回收尾推进，回合不能停在 TURN_END
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 858)
    const sm = s.generals[3]
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.turnSerial = 48
    s.pendingResponseQueue = []
    sm.lianpoKillTurn = 48
    s.deck = Array.from({ length: 20 }, (_, i) => card('lpe' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    advanceAfterTurn(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('连破放弃后不再询问且回合继续推进',
        !findPending(s, 'simayi_shen_lianpo') && sm.lianpoKillTurn === undefined && s.turnSerial > 48,
        `${queue(s)}/${s.turnSerial}`)
}

{
    // 伏骑（麹义）：描述覆盖普通锦囊牌，距离1的目标不能响应【决斗】
    const s = build(['quyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 859)
    const qy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 49
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    qy.hand = [card('fq_duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('fqd' + i, BasicCardName.ATTACK, CardSuit.CLUB, 3))
    const fqNear = s.generals.findIndex((g, i) => i !== 3 && getAttackRange(qy, g, s.generals).distance === 1)
    check('伏骑：存在与麹义距离1的角色', fqNear >= 0, fqNear)
    if (fqNear >= 0) {
        const fqTarget = s.generals[fqNear]
        const fqHpBefore = fqTarget.hp
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fq_duel', targetIndices: [fqNear] } as any)
        negateWindowTimeout(s)
        processAutoExecutePending(s)
        check('伏骑令距离1的目标不能响应【决斗】，直接受到1点伤害',
            fqTarget.hp === fqHpBefore - 1
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.ATTACK_DUEL),
            `${fqHpBefore}->${fqTarget.hp} ${queue(s)}`)
    }
}

{
    // 伏骑（麹义）：【南蛮入侵】对距离1的目标不再询问出【杀】，直接造成伤害
    const s = build(['quyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 860)
    const qy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 50
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    qy.hand = [card('fq_nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('fqnd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const nmNear = s.generals.findIndex((g, i) => i !== 3 && getAttackRange(qy, g, s.generals).distance === 1)
    if (nmNear >= 0) {
        const nmTarget = s.generals[nmNear]
        const nmHpBefore = nmTarget.hp
        const nmUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fq_nm', targetIndices: [] } as any)
        negateWindowTimeout(s)
        const nmPending = s.pendingResponseQueue.find((p: any) =>
            p.type === ResponseType.AOE_ATTACK && p.targetGeneralIndex === nmNear)
        check('伏骑给距离1的【南蛮入侵】目标标记不可响应',
            !!nmPending && pendingCtx(nmPending).fuqiNoRespond === true,
            `${JSON.stringify(nmUse)} ${queue(s)}`)
        if (nmPending) {
            s.negateWindow = undefined
            s.pendingResponseQueue = [nmPending]
            checkAndOpenNegateWindow(s)
            negateWindowTimeout(s)
            processAutoExecutePending(s)
            check('伏骑目标无需出【杀】，无懈窗口关闭后直接受到1点伤害',
                nmTarget.hp === nmHpBefore - 1 && s.pendingResponseQueue.length === 0,
                `${nmHpBefore}->${nmTarget.hp} ${queue(s)} ${s.log.slice(-2).map((l: any) => l.text)}`)
        }
    } else {
        check('伏骑：【南蛮入侵】测试需要距离1的目标', false, nmNear)
    }
}

{
    // 盈门（界许劭）：回合开始时将“访客”补至四张，且不包含本局已上场的武将
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 855)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 45
    s.deck = Array.from({ length: 30 }, (_, i) => card('ymd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    runTurnStart(s)
    check('盈门回合开始时“访客”补至4张',
        (xs.yingmenVisitors ?? []).length === 4, xs.yingmenVisitors)
    check('盈门“访客”不包含本局已上场的武将',
        (xs.yingmenVisitors ?? []).every((id) => !s.generals.some((g) => g.generalId === id)),
        xs.yingmenVisitors)
}

{
    // 评鉴（界许劭）：获得一名“访客”的锁定技，然后移去该“访客”并摸一张牌
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 856)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 46
    s.deck = Array.from({ length: 20 }, (_, i) => card('pjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xs.yingmenVisitors = ['machao', 'sunquan', 'guojia', 'zhenji']
    xs.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    const pjAsk = findPending(s, 'xushao_jie_pingjian')
    check('评鉴列出“访客”的锁定技/无触发标签技能', !!pjAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pingjian:machao:machao_mashu' } as any)
    check('评鉴获得访客【马超】的锁定技【马术】',
        (xs.acquiredSkills ?? []).includes('machao_mashu'), xs.acquiredSkills)
    check('评鉴之后询问移去哪一张“访客”',
        !!findPending(s, 'xushao_jie_pingjian_remove'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'removeSelf' } as any)
    check('评鉴移去该“访客”并摸一张牌',
        !(xs.yingmenVisitors ?? []).includes('machao') && xs.hand.length === 1,
        `${xs.yingmenVisitors}/${xs.hand.length}`)
    // 回合结束后失去该技能
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.deck = Array.from({ length: 30 }, (_, i) => card('pjd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    runTurnStart(s)
    check('评鉴获得的技能在该回合结束后失效',
        !(xs.acquiredSkills ?? []).includes('machao_mashu'), xs.acquiredSkills)
}

{
    // 评鉴（界许劭）：不限次数，且“移去另一张访客”由玩家选择
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 857)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 47
    s.deck = Array.from({ length: 20 }, (_, i) => card('pjp' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xs.yingmenVisitors = ['machao', 'sunquan', 'guojia', 'zhenji']
    xs.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pingjian:machao:machao_mashu' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'removeSelf' } as any)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    check('评鉴不限次数：同一出牌阶段可再次发动',
        !!findPending(s, 'xushao_jie_pingjian'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pingjian:guojia:guojia_yiji' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'removeOther' } as any)
    const pickAsk = findPending(s, 'xushao_jie_pingjian_remove_pick')
    const pickActions = ((pickAsk?.context?.options ?? []) as { action: string }[]).map(o => o.action)
    check('移去另一张访客改为玩家选择', pickActions.length > 0, queue(s))
    check('选择项不含刚发动的那张访客', !pickActions.includes('remove:guojia'), pickActions)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'remove:zhenji' } as any)
    check('按玩家选择移去指定访客',
        !(xs.yingmenVisitors ?? []).includes('zhenji') && (xs.yingmenVisitors ?? []).includes('guojia'),
        xs.yingmenVisitors)
    check('评鉴：两次评鉴获得的技能并存',
        (xs.acquiredSkills ?? []).includes('machao_mashu') && (xs.acquiredSkills ?? []).includes('guojia_yiji'),
        xs.acquiredSkills)
    dealDamage(s, s.generals[0], xs, 1)
    check('评鉴：受伤触发【遗计】后只失去【遗计】',
        !(xs.acquiredSkills ?? []).includes('guojia_yiji')
        && (xs.acquiredSkills ?? []).includes('machao_mashu'), xs.acquiredSkills)
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.deck = Array.from({ length: 30 }, (_, i) => card('pjp2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    runTurnStart(s)
    check('评鉴：未触发的授予技能在下个回合开始时失效',
        !(xs.acquiredSkills ?? []).includes('machao_mashu'), xs.acquiredSkills)
}

console.log('[陈琳：笔伐 / 颂词]')
{
    // 笔伐：确认发动后先摸一张牌，再扣置一张
    const s = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2111)
    const cl = s.generals[3]
    s.deck = [
        card('cl-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cl-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    cl.hand = [card('cl-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerBifa(s, cl)
    const bifaAsk = findPending(s, 'chenlin_bifa')
    check('笔伐：结束阶段询问发动', !!bifaAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('笔伐：确认发动后先摸一张牌',
        cl.hand.length === 2 && cl.hand.some((c: any) => c.id === 'cl-d1'),
        cl.hand.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cl-h1'] } as any)
    check('笔伐：摸牌后扣置一张手牌到目标武将牌上',
        s.generals[0].bifaCards?.length === 1 && cl.hand.length === 1,
        { onTarget: s.generals[0].bifaCards?.length, own: cl.hand.length })

    // 笔伐：手牌为空也可发动（摸到的牌即为可扣置的牌）
    const s0 = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2112)
    const cl0 = s0.generals[3]
    s0.deck = [card('cl0-d1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    cl0.hand = []
    triggerBifa(s0, cl0)
    check('笔伐：手牌为空时仍可发动', !!findPending(s0, 'chenlin_bifa'), queue(s0))

    // 颂词：每阶段每名角色限一次
    const sc = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2113)
    const scTarget = sc.generals[0]
    sc.turnSerial = 5
    sc.turnPhase = TurnPhase.ACTION
    sc.deck = Array.from({ length: 12 }, (_, i) =>
        card('scd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    scTarget.hp = 4
    scTarget.hand = [card('sc-h1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const sc1 = handleUseSkill(sc, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：手牌少于体力者摸两张',
        !(sc1 as any)?.error && scTarget.hand.length === 3,
        (sc1 as any)?.error ?? scTarget.hand.length)
    const sc2 = handleUseSkill(sc, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：同一阶段不能对同一角色再次发动', !!(sc2 as any)?.error, (sc2 as any)?.error)
    scTarget.hand = [card('sc-h2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    sc.turnSerial = 6
    const sc3 = handleUseSkill(sc, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：阶段变化后可对同一角色再次发动',
        !(sc3 as any)?.error && scTarget.hand.length === 3,
        (sc3 as any)?.error ?? scTarget.hand.length)
}

finishChecks('检查')
